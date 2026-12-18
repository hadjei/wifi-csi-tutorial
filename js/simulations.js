/* ==========================================================================
   Interactive Wi-Fi CSI Physics & Signal Processing Simulations
   Zero-dependency, DPR-scaled HTML5 <canvas> renderers (Light & Dark aware)
   ========================================================================== */

function getThemePalette() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  return {
    dark,
    bg: dark ? "#0d1117" : "#ffffff",
    panelBg: dark ? "#161b22" : "#f9fafb",
    grid: dark ? "rgba(230, 237, 243, 0.08)" : "rgba(17, 24, 39, 0.07)",
    axis: dark ? "rgba(230, 237, 243, 0.30)" : "rgba(17, 24, 39, 0.28)",
    text: dark ? "#e6edf3" : "#111827",
    muted: dark ? "#8b949e" : "#6b7280",
    blue: dark ? "#79c0ff" : "#1d4ed8",
    blueSoft: dark ? "rgba(121, 192, 255, 0.18)" : "rgba(29, 78, 216, 0.14)",
    teal: dark ? "#c9d1d9" : "#334155",
    tealSoft: dark ? "rgba(201, 209, 217, 0.14)" : "rgba(51, 65, 85, 0.12)",
    amber: dark ? "#8b949e" : "#6b7280",
    crimson: dark ? "#f87171" : "#b91c1c",
    emerald: dark ? "#e6edf3" : "#111827",
  };
}

function setupCanvas(canvas, cssHeight) {
  const rect = canvas.parentElement?.getBoundingClientRect();
  const w = Math.max(280, Math.floor(rect?.width || canvas.clientWidth || 640));
  const h = cssHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.height = `${h}px`;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h, p: getThemePalette() };
}

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function gaussNoise(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function unwrapAngles(arr) {
  const out = arr.slice();
  for (let i = 1; i < out.length; i++) {
    let d = out[i] - out[i - 1];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    out[i] = out[i - 1] + d;
  }
  return out;
}

// OLS removes every constant/linear phase component, including physical motion.
export function sanitizePhase(phases, ks) {
  const unwrapped = unwrapAngles(phases);
  const meanP = unwrapped.reduce((sum, p) => sum + p, 0) / ks.length;
  const meanK = ks.reduce((sum, k) => sum + k, 0) / ks.length;
  const kVar = ks.reduce((sum, k) => sum + (k - meanK) ** 2, 0);
  const slope = unwrapped.reduce((sum, p, i) => sum + (p - meanP) * (ks[i] - meanK), 0) / kVar;
  return unwrapped.map((p, i) => p - meanP - slope * (ks[i] - meanK));
}

export function phaseMotionProfile(ks, commonMotion) {
  // An illustrative frequency-dependent response, not a fitted hardware model.
  return ks.map((k) => 0.04 * (commonMotion ? 1 : Math.cos(0.2 * k)));
}

export function guardHarmonicPeak(peakHz, yinHz, yinConfidence, freqs, powers) {
  const halfHz = peakHz / 2;
  // Use the actual search band: slow breaths need the same guard as fast ones.
  if (halfHz < freqs[0] || halfHz > freqs[freqs.length - 1] || yinConfidence < 0.6) return peakHz;
  const halfIdx = freqs.reduce((best, f, i) => Math.abs(f - halfHz) < Math.abs(freqs[best] - halfHz) ? i : best, 0);
  const peakPower = Math.max(...powers);
  if (peakPower > 0 && powers[halfIdx] >= 0.45 * peakPower && Math.abs(yinHz - halfHz) * 60 < 2.5) {
    return halfHz;
  }
  return peakHz;
}

const redrawRegistry = [];

/* ==========================================================================
   HERO CANVAS — Multipath Subcarriers + Respiratory Waveform
   ========================================================================== */
function initHeroCanvas() {
  const canvas = document.getElementById("heroCanvas");
  if (!canvas) return;

  let phase = 0;
  let visible = true;
  let rafId = null;

  const draw = () => {
    const { ctx, w, h, p } = setupCanvas(canvas, 275);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = p.panelBg;
    ctx.fillRect(0, 0, w, h);

    // Top half: 28 HT-LTF subcarriers oscillating smoothly under breathing modulation
    const topH = 122;
    const padX = 20;
    const barAreaW = w - padX * 2;
    const barW = Math.max(4, barAreaW / 32 - 3);
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = p.muted;
    ctx.fillText("HT20 OFDM SUBCARRIER AMPLITUDES |H(k, t)|", padX, 18);

    const nSub = 28;
    for (let i = 0; i < nSub; i++) {
      const k = i < 14 ? -28 + i * 2 : 2 + (i - 14) * 2;
      const staticEnv = 0.52 + 0.28 * Math.sin(i * 0.34 + 0.8) + 0.14 * Math.cos(i * 0.61);
      const breathMod = 0.14 * Math.sin(phase) * Math.sin(k * 0.17);
      const val = Math.max(0.12, Math.min(1.0, staticEnv + breathMod));
      const bx = padX + (i + (i >= 14 ? 1.5 : 0)) * (barAreaW / 30);
      const bh = val * (topH - 36);
      const by = topH - 10 - bh;
      ctx.fillStyle = Math.abs(breathMod) > 0.08 ? p.blue : p.teal;
      ctx.globalAlpha = 0.3 + 0.65 * val;
      ctx.fillRect(bx, by, barW, bh);
    }
    ctx.globalAlpha = 1;

    // Divider
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(padX, topH + 6);
    ctx.lineTo(w - padX, topH + 6);
    ctx.stroke();

    // Bottom half: Dynamic multipath motion envelope
    ctx.fillStyle = p.muted;
    ctx.fillText("EXTRACTED DYNAMIC MOTION ENVELOPE", padX, topH + 24);

    const waveY0 = topH + 86;
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(padX, waveY0);
    ctx.lineTo(w - padX, waveY0);
    ctx.stroke();

    // Resp fill & trace
    ctx.beginPath();
    const pts = 160;
    for (let i = 0; i <= pts; i++) {
      const tNorm = i / pts;
      const x = padX + tNorm * (w - padX * 2);
      const theta = phase - (1 - tNorm) * 4.2 * Math.PI;
      const resp = 34 * (0.82 * Math.sin(theta) + 0.18 * Math.sin(2 * theta - 0.5));
      const bcg = 4.5 * Math.sin(theta * 4.6);
      const y = waveY0 - resp - bcg;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = p.blue;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Glowing cursor head on right edge
    const yHead = waveY0 - (34 * (0.82 * Math.sin(phase) + 0.18 * Math.sin(2 * phase - 0.5)) + 4.5 * Math.sin(phase * 4.6));
    ctx.fillStyle = p.teal;
    ctx.beginPath();
    ctx.arc(w - padX, yHead, 4.5, 0, Math.PI * 2);
    ctx.fill();
  };

  redrawRegistry.push(draw);

  const tick = () => {
    if (visible) {
      phase += 0.032;
      draw();
    }
    rafId = requestAnimationFrame(tick);
  };

  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.05 }
  );
  io.observe(canvas);
  draw();
  tick();
}

/* ==========================================================================
   LAB 1 — OFDM Subcarrier CSI Response vs. Scalar RSSI
   ========================================================================== */
function initLabOfdm() {
  const canvas = document.getElementById("labOfdm");
  if (!canvas) return;

  const sDelay = document.getElementById("ofdmDelay");
  const sAlpha = document.getElementById("ofdmAlpha");
  const sDisp = document.getElementById("ofdmDisp");

  const draw = () => {
    const tauNs = parseFloat(sDelay.value);
    const alpha = parseFloat(sAlpha.value);
    const dispMm = parseFloat(sDisp.value);

    document.getElementById("ofdmDelayVal").textContent = `${tauNs.toFixed(0)} ns`;
    document.getElementById("ofdmAlphaVal").textContent = alpha.toFixed(2);
    document.getElementById("ofdmDispVal").textContent = `${dispMm.toFixed(1)} mm`;

    const c = 3e8;
    const f0 = 2.462e9;
    const df = 312.5e3;
    const ks = [];
    const amps = [];
    const phases = [];
    let powerSum = 0;

    for (let k = -28; k <= 28; k++) {
      if (k === 0) continue;
      const fk = f0 + k * df;
      const tauTotal = tauNs * 1e-9 + (2 * dispMm * 1e-3) / c;
      const phi = -2 * Math.PI * fk * tauTotal;
      const re = 1 + alpha * Math.cos(phi);
      const im = alpha * Math.sin(phi);
      const mag = Math.hypot(re, im);
      ks.push(k);
      amps.push(mag);
      phases.push(Math.atan2(im, re));
      powerSum += mag * mag;
    }

    const unwrapped = unwrapAngles(phases);
    const rssiDb = 10 * Math.log10(powerSum / ks.length);
    const notchDepthDb = 20 * Math.log10(Math.min(...amps) / Math.max(...amps));
    const phaseShift28 = (4 * Math.PI * dispMm * 1e-3) / (c / f0);

    document.getElementById("ofdmRssiOut").textContent = `${rssiDb >= 0 ? "+" : ""}${rssiDb.toFixed(2)} dB`;
    document.getElementById("ofdmNotchOut").textContent = `${notchDepthDb.toFixed(1)} dB`;
    document.getElementById("ofdmPhaseDeltaOut").textContent = `${phaseShift28.toFixed(2)} rad (${((phaseShift28 * 180) / Math.PI).toFixed(0)}°)`;

    const { ctx, w, h, p } = setupCanvas(canvas, 285);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = p.panelBg;
    ctx.fillRect(0, 0, w, h);

    const padL = 52;
    const padR = 54;
    const padT = 30;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    // Gridlines
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const y = padT + (g / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
    }

    // DC subcarrier gap marker (k=0)
    const xDc = padL + 0.5 * plotW;
    ctx.strokeStyle = p.axis;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(xDc, padT);
    ctx.lineTo(xDc, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    // Average RSSI horizontal line
    const avgMag = Math.sqrt(powerSum / ks.length);
    const yRssi = padT + plotH * (1 - avgMag / 2.0);
    ctx.strokeStyle = p.amber;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, yRssi);
    ctx.lineTo(w - padR, yRssi);
    ctx.stroke();
    ctx.setLineDash([]);

    // Amplitude curve |H(f_k)|
    ctx.strokeStyle = p.blue;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ks.forEach((k, idx) => {
      const x = padL + ((k + 28) / 56) * plotW;
      const y = padT + plotH * (1 - Math.min(2.0, amps[idx]) / 2.0);
      if (idx === 0 || k === 1) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Unwrapped Phase curve
    const phMin = Math.min(...unwrapped);
    const phMax = Math.max(...unwrapped);
    const phSpan = Math.max(0.6, phMax - phMin);
    ctx.strokeStyle = p.teal;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ks.forEach((k, idx) => {
      const x = padL + ((k + 28) / 56) * plotW;
      const y = padT + plotH * (1 - (unwrapped[idx] - phMin) / phSpan);
      if (idx === 0 || k === 1) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Labels & legend
    const compact = w < 420;
    ctx.font = compact ? '600 10px "JetBrains Mono", monospace' : '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = p.blue;
    ctx.fillText(compact ? "|H(k)| Amp" : "|H(k)| Amplitude", padL, 18);
    ctx.fillStyle = p.teal;
    ctx.fillText(compact ? "∠H(k)" : "∠H(k) Phase", padL + (compact ? 82 : 135), 18);
    ctx.fillStyle = p.amber;
    ctx.fillText(compact ? "RSSI Avg" : "Flat RSSI Mean", padL + (compact ? 140 : 238), 18);

    ctx.fillStyle = p.muted;
    ctx.fillText("2.0", 14, padT + 6);
    ctx.fillText("1.0", 14, padT + plotH * 0.5 + 4);
    ctx.fillText("0.0", 14, padT + plotH);

    ctx.fillText("k = -28", padL, h - 10);
    ctx.fillText("DC (0)", xDc - 20, h - 10);
    ctx.fillText("k = +28", w - padR - 48, h - 10);
  };

  [sDelay, sAlpha, sDisp].forEach((el) => el.addEventListener("input", draw));
  redrawRegistry.push(draw);
  draw();
}

/* ==========================================================================
   LAB 2 — Fresnel Zones & Blind-Spot Frequency Doubling
   ========================================================================== */
function initLabFresnel() {
  const canvas = document.getElementById("labFresnel");
  if (!canvas) return;

  const sY = document.getElementById("fresnelY");
  const sBpm = document.getElementById("fresnelBpm");
  const playBtn = document.getElementById("fresnelPlayBtn");

  let playing = true;
  let visible = true;
  let tSim = 0;

  playBtn.addEventListener("click", () => {
    playing = !playing;
    playBtn.textContent = playing ? "Pause" : "Play";
  });

  const draw = () => {
    const yPerp = parseFloat(sY.value);
    const bpm = parseFloat(sBpm.value);
    document.getElementById("fresnelYVal").textContent = `${(yPerp * 100).toFixed(1)} cm`;
    document.getElementById("fresnelBpmVal").textContent = `${bpm.toFixed(0)} cpm`;

    // 2.462 GHz -> lambda = 0.1218 m, TX-RX separation d = 1.6 m
    const lambda = 0.1218;
    const dSep = 1.6;
    const halfD = dSep / 2;

    const pathExcess = (y) => 2 * Math.hypot(halfD, y) - dSep;
    const excessM = pathExcess(yPerp);
    const nZone = (2 * excessM) / lambda; // odd -> destructive/constructive extrema; even integer or half-integer -> look at sin(theta)
    const theta0 = (2 * Math.PI * excessM) / lambda;
    // Dynamic sensitivity factor sin(theta0) vs cos(theta0):
    // H_total = Hs + Hd * exp(j*(theta0 + dPhi(t))) -> |H| sensitivity ~ cos(theta0)
    //Wait: if Hd << Hs (with Hs along real axis 1.0):
    // Re(Hd) = alpha * cos(theta0 + dPhi) => at theta0 = 0 or pi (even/odd Fresnel zone boundaries), linear term cancels & 2f dominates!
    // Maximum linear amplitude sensitivity occurs at theta0 = pi/2 + m*pi (constructive/destructive transition slopes).
    const cosT = Math.cos(theta0);
    const sinT = Math.sin(theta0);
    const isBlindSpot = Math.abs(sinT) < 0.38;

    document.getElementById("fresnelZoneOut").textContent = `Q = ${nZone.toFixed(2)} (θ = ${((theta0 * 180) / Math.PI % 360).toFixed(0)}°)`;
    const regimeEl = document.getElementById("fresnelRegimeOut");
    regimeEl.textContent = isBlindSpot ? "QUAD BLIND SPOT (|H| Doubles to 2×f!)" : "LINEAR AMPLITUDE ZONE (Clean f)";
    regimeEl.style.color = isBlindSpot ? "var(--alert)" : "var(--text)";
    document.getElementById("fresnelAmpFreqOut").textContent = isBlindSpot ? `${(bpm * 2).toFixed(0)} cpm (2×f!)` : `${bpm.toFixed(0)} cpm`;
    document.getElementById("fresnelPhFreqOut").textContent = `${bpm.toFixed(0)} cpm`;

    const { ctx, w, h, p } = setupCanvas(canvas, 330);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = p.panelBg;
    ctx.fillRect(0, 0, w, h);

    const splitX = Math.floor(w * 0.43);

    // ---- LEFT PANEL: 2D Fresnel Zone Geometry & Subject Position ----
    const cx = splitX / 2;
    const cy = h * 0.38;
    const scalePx = (splitX - 48) / 2.2;

    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = p.muted;
    ctx.fillText("FRESNEL ZONE ELLIPSES (2.462 GHz)", 14, 18);

    // Ellipses for n = 1..5
    for (let n = 5; n >= 1; n--) {
      const a = (dSep + (n * lambda) / 2) / 2;
      const b = Math.sqrt(Math.max(0, a * a - halfD * halfD));
      ctx.beginPath();
      ctx.ellipse(cx, cy, a * scalePx, b * scalePx * 1.45, 0, 0, Math.PI * 2);
      ctx.strokeStyle = n % 2 === 1 ? p.blue : p.teal;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // TX and RX nodes
    const txX = cx - halfD * scalePx;
    const rxX = cx + halfD * scalePx;
    ctx.strokeStyle = p.axis;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(txX, cy);
    ctx.lineTo(rxX, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = p.text;
    ctx.beginPath();
    ctx.arc(txX, cy, 5, 0, Math.PI * 2);
    ctx.arc(rxX, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText("TX", txX - 7, cy + 18);
    ctx.fillText("RX", rxX - 7, cy + 18);

    // Animated chest motion delta_d = 6 mm along y axis
    const fHz = bpm / 60;
    const dispNow = 0.008 * Math.sin(2 * Math.PI * fHz * tSim);
    const subjY = cy - (yPerp + dispNow * 4.0) * scalePx * 1.45;
    ctx.fillStyle = isBlindSpot ? p.crimson : p.emerald;
    ctx.beginPath();
    ctx.arc(cx, subjY, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.text;
    ctx.fillText("Target", cx + 11, subjY + 4);

    // Bottom-left mini Phasor Diagram (I/Q Plane)
    const phCx = splitX * 0.5;
    const phCy = h * 0.78;
    const phR = 46;
    ctx.fillStyle = p.muted;
    ctx.fillText("I/Q PHASOR (Hs + Hd·e^jθ)", 14, h * 0.62);

    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(phCx - phR - 14, phCy);
    ctx.lineTo(phCx + phR + 14, phCy);
    ctx.moveTo(phCx, phCy - phR - 8);
    ctx.lineTo(phCx, phCy + phR + 8);
    ctx.stroke();

    // Hs arrow from origin to (phCx + 26, phCy)
    const hsX = phCx + 26;
    ctx.strokeStyle = p.axis;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(phCx, phCy);
    ctx.lineTo(hsX, phCy);
    ctx.stroke();

    // Dynamic arc centered on hsX
    const hdLen = 19;
    const thetaNow = theta0 + (4 * Math.PI * 0.015 * Math.sin(2 * Math.PI * fHz * tSim)) / lambda;
    ctx.strokeStyle = p.blueSoft;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(hsX, phCy, hdLen, theta0 - 0.5, theta0 + 0.5);
    ctx.stroke();

    // Current phasor tip
    const tipX = hsX + hdLen * Math.cos(thetaNow);
    const tipY = phCy - hdLen * Math.sin(thetaNow);
    ctx.strokeStyle = p.blue;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(hsX, phCy);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = p.crimson;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 4, 0, Math.PI * 2);
    ctx.fill();

    // Divider
    ctx.strokeStyle = p.border || p.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(splitX, 12);
    ctx.lineTo(splitX, h - 12);
    ctx.stroke();

    // ---- RIGHT PANEL: Synchronized |H(t)| vs Phase(t) Traces ----
    const rx0 = splitX + 18;
    const rw = w - rx0 - 16;
    const winSec = 10.0;
    const pts = 180;

    const ampTrace = [];
    const phTrace = [];
    for (let i = 0; i <= pts; i++) {
      const ts = tSim - winSec + (i / pts) * winSec;
      const dPhi = (4 * Math.PI * 0.016 * Math.sin(2 * Math.PI * fHz * ts)) / lambda;
      const re = 1.0 + 0.25 * Math.cos(theta0 + dPhi);
      const im = 0.25 * Math.sin(theta0 + dPhi);
      ampTrace.push(Math.hypot(re, im));
      phTrace.push(Math.atan2(im, re));
    }
    const meanA = ampTrace.reduce((a, b) => a + b, 0) / ampTrace.length;
    const acA = ampTrace.map((v) => v - meanA);
    const maxA = Math.max(0.02, ...acA.map(Math.abs));

    const meanP = phTrace.reduce((a, b) => a + b, 0) / phTrace.length;
    const acP = phTrace.map((v) => v - meanP);
    const maxP = Math.max(0.02, ...acP.map(Math.abs));

    // Top trace: Amplitude
    const yA0 = 86;
    ctx.fillStyle = isBlindSpot ? p.crimson : p.blue;
    ctx.fillText(`AC AMPLITUDE |H(t)| — ${isBlindSpot ? "2× FREQUENCY DOUBLED!" : "FUNDAMENTAL"}`, rx0, 22);
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(rx0, yA0);
    ctx.lineTo(rx0 + rw, yA0);
    ctx.stroke();

    ctx.strokeStyle = isBlindSpot ? p.crimson : p.blue;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    acA.forEach((v, i) => {
      const x = rx0 + (i / pts) * rw;
      const y = yA0 - (v / maxA) * 44;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Bottom trace: Sanitized Phase
    const yP0 = 236;
    ctx.fillStyle = p.teal;
    ctx.fillText("CORRESPONDING PHASE ∠H(t) — RECOVERS CLEAN f", rx0, 170);
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(rx0, yP0);
    ctx.lineTo(rx0 + rw, yP0);
    ctx.stroke();

    ctx.strokeStyle = p.teal;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    acP.forEach((v, i) => {
      const x = rx0 + (i / pts) * rw;
      const y = yP0 - (v / maxP) * 44;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  redrawRegistry.push(draw);
  [sY, sBpm].forEach((el) => el.addEventListener("input", draw));

  const tick = () => {
    if (playing && visible) {
      tSim += 0.03;
      draw();
    }
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver((e) => { visible = e[0]?.isIntersecting ?? true; }, { threshold: 0.05 });
  io.observe(canvas);
  draw();
  tick();
}

/* ==========================================================================
   LAB 3 — Hardware Impairments & L2 + Linear Phase Sanitization
   ========================================================================== */
function initLabSanitize() {
  const canvas = document.getElementById("labSanitize");
  if (!canvas) return;

  const cbAgc = document.getElementById("sanAgc");
  const cbCfo = document.getElementById("sanCfo");
  const cbSfo = document.getElementById("sanSfo");
  const cbApply = document.getElementById("sanApply");
  const cbCommon = document.getElementById("sanCommonMotion");

  const draw = () => {
    const addAgc = cbAgc.checked;
    const addCfo = cbCfo.checked;
    const addSfo = cbSfo.checked;
    const applySan = cbApply.checked;

    const rng = seededRng(1337);
    const nFrames = 140;
    const nSub = 28;
    const ks = [];
    for (let i = 0; i < nSub; i++) ks.push(i < 14 ? -28 + i * 2 : 2 + (i - 14) * 2);
    const motionProfile = phaseMotionProfile(ks, cbCommon.checked);
    const survivingMotion = sanitizePhase(motionProfile, ks);
    const motionNorm = Math.hypot(...motionProfile);
    const retainedMotion = Math.hypot(...survivingMotion) / motionNorm;

    const rawPhMatrix = [];
    const sanPhMatrix = [];
    const rawAmpTrace = [];
    const cleanAmpTrace = [];

    for (let t = 0; t < nFrames; t++) {
      const ts = t / 10;
      const agcGain = addAgc ? 0.55 + 1.3 * rng() : 1.0;
      const cfo = addCfo ? (rng() * 2 - 1) * Math.PI : 0.0;
      const sfoSlope = addSfo ? (rng() * 2 - 1) * 0.14 : 0.0;

      const amps = [];
      const phWrapped = [];
      let sumSq = 1e-9;

      for (let c = 0; c < nSub; c++) {
        const k = ks[c];
        const resp = 0.05 * Math.sin(2 * Math.PI * 0.25 * ts + (c % 2 ? 0 : Math.PI));
        const trueAmp = 1.0 + 0.1 * Math.cos(0.15 * k) + resp;
        const truePh = 0.06 * Math.sin(0.2 * k) + motionProfile[c] * Math.sin(2 * Math.PI * 0.25 * ts) + 0.025 * gaussNoise(rng);
        const measAmp = agcGain * trueAmp;
        const totalPh = Math.atan2(Math.sin(truePh + cfo + sfoSlope * k), Math.cos(truePh + cfo + sfoSlope * k));
        amps.push(measAmp);
        phWrapped.push(totalPh);
        sumSq += measAmp * measAmp;
      }

      const pSan = sanitizePhase(phWrapped, ks);

      const scaleL2 = Math.sqrt(nSub / sumSq);
      rawPhMatrix.push(phWrapped);
      sanPhMatrix.push(pSan);
      rawAmpTrace.push(amps[6]);
      cleanAmpTrace.push(amps[6] * scaleL2);
    }

    // Total phase variation at one subcarrier includes both motion and noise.
    const stdOf = (arr) => {
      const m = arr.reduce((a, b) => a + b, 0) / arr.length;
      return Math.sqrt(arr.reduce((s, v) => s + (v - m) * (v - m), 0) / arr.length);
    };
    const rawCol = rawPhMatrix.map((row) => row[6]);
    const sanCol = sanPhMatrix.map((row) => row[6]);
    const rawStd = stdOf(rawCol);
    const sanStd = stdOf(sanCol);

    document.getElementById("sanRawJitterOut").textContent = `${rawStd.toFixed(3)} rad`;
    document.getElementById("sanCleanJitterOut").textContent = `${(applySan ? sanStd : rawStd).toFixed(3)} rad`;
    document.getElementById("sanSnrGainOut").textContent = applySan ? `${(rawStd / Math.max(0.01, sanStd)).toFixed(1)}× reduction` : "Bypassed";
    document.getElementById("sanMotionOut").textContent = `${(100 * (applySan ? retainedMotion : 1)).toFixed(1)}%`;

    const { ctx, w, h, p } = setupCanvas(canvas, 285);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = p.panelBg;
    ctx.fillRect(0, 0, w, h);

    const midX = Math.floor(w * 0.46);
    const pad = 22;

    // Left: Subcarrier Phase Profile for 3 sample frames
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = p.muted;
    ctx.fillText(applySan ? "SUBCARRIER PHASE: SANITIZED" : "SUBCARRIER PHASE: CORRUPTED RAW", pad, 20);

    const y0L = 152;
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(pad, y0L);
    ctx.lineTo(midX - 18, y0L);
    ctx.stroke();

    const framesToShow = [12, 54, 98];
    const colors = [p.blue, p.teal, p.amber];
    framesToShow.forEach((fIdx, fi) => {
      const vec = applySan ? sanPhMatrix[fIdx] : rawPhMatrix[fIdx];
      ctx.strokeStyle = colors[fi];
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      vec.forEach((v, c) => {
        const x = pad + (c / (nSub - 1)) * (midX - pad - 20);
        const scale = applySan ? 140 : 28;
        const y = y0L - Math.max(-105, Math.min(105, v * scale));
        if (c === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    ctx.fillStyle = p.muted;
    ctx.fillText("k = -28 … +28 (3 Overlaid Packets)", pad, h - 12);

    // Divider
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(midX, 12);
    ctx.lineTo(midX, h - 12);
    ctx.stroke();

    // Right: Time-domain Amplitude Trace
    const rx0 = midX + 20;
    const rw = w - rx0 - 18;
    const trace = applySan ? cleanAmpTrace : rawAmpTrace;
    const meanT = trace.reduce((a, b) => a + b, 0) / trace.length;
    const ac = trace.map((v) => v - meanT);
    const maxV = Math.max(0.05, ...ac.map(Math.abs));
    const y0R = 152;

    ctx.fillStyle = applySan ? p.teal : p.crimson;
    ctx.fillText(applySan ? "SUBCARRIER AMPLITUDE AFTER L2 NORM" : "RAW SUBCARRIER AMPLITUDE (AGC POLLUTED)", rx0, 20);
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(rx0, y0R);
    ctx.lineTo(rx0 + rw, y0R);
    ctx.stroke();

    ctx.strokeStyle = applySan ? p.teal : p.crimson;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ac.forEach((v, t) => {
      const x = rx0 + (t / (ac.length - 1)) * rw;
      const y = y0R - (v / maxV) * 95;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = p.muted;
    ctx.fillText("14 s Streaming Window", rx0, h - 12);
  };

  [cbAgc, cbCfo, cbSfo, cbApply, cbCommon].forEach((el) => el.addEventListener("change", draw));
  redrawRegistry.push(draw);
  draw();
}

/* ==========================================================================
   LAB 4 — Subcarrier Polarity Cancellation & Broadband Dual-Feature MRC
   ========================================================================== */
function initLabSubcarrier() {
  const canvas = document.getElementById("labSubcarrier");
  if (!canvas) return;
  const sel = document.getElementById("subMode");

  const draw = () => {
    const mode = sel.value;
    const rng = seededRng(2026);
    const nSub = 28;
    const nT = 180; // 18 s @ 10 Hz
    const fTrue = 15.0 / 60.0;

    // Generate 28 amp + 28 phase channels
    const A = Array.from({ length: nT }, () => new Float64Array(nSub));
    const P = Array.from({ length: nT }, () => new Float64Array(nSub));

    for (let c = 0; c < nSub; c++) {
      const sgn = c % 2 === 0 ? 1 : -1;
      for (let t = 0; t < nT; t++) {
        const ts = t / 10;
        const resp = sgn * Math.sin(2 * Math.PI * fTrue * ts);
        if (mode === "split") {
          A[t][c] = 0.04 * resp + 0.015 * gaussNoise(rng);
          P[t][c] = 0.03 * resp + 0.025 * gaussNoise(rng);
        } else if (mode === "noisy_phase") {
          // Real -69 dBm ESP32: clean small amp, 20x higher PLL noise on phase
          A[t][c] = 0.008 * resp + 0.0014 * gaussNoise(rng);
          P[t][c] = 0.070 * gaussNoise(rng);
        } else {
          // Fresnel amplitude blind spot: |H| doubled at 2f, phase stays at 1f!
          const re = 1.0 + 0.06 * resp; // small orthogonal ripple
          const hCpxRe = 1.0 + 0.002 * gaussNoise(rng);
          const hCpxIm = 0.065 * resp + 0.002 * gaussNoise(rng);
          A[t][c] = Math.hypot(hCpxRe, hCpxIm) - 1.0;
          P[t][c] = Math.atan2(hCpxIm, hCpxRe);
        }
      }
    }

    // Naive mean across amplitude channels
    const naiveTrace = [];
    for (let t = 0; t < nT; t++) {
      let s = 0;
      for (let c = 0; c < nSub; c++) s += A[t][c];
      naiveTrace.push(s / nSub);
    }

    // Broadband SNR + Lag-Periodicity scoring across 56 dual features
    const scores = new Float64Array(nSub * 2);
    const traces = [];
    const goertzel = (arr, f) => {
      const w0 = (2 * Math.PI * f) / 10.0;
      const coeff = 2 * Math.cos(w0);
      let s1 = 0, s2 = 0;
      for (let i = 0; i < arr.length; i++) {
        const s0 = arr[i] + coeff * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      return (s1 * s1 + s2 * s2 - coeff * s1 * s2) / arr.length;
    };

    for (let j = 0; j < nSub * 2; j++) {
      const isPh = j >= nSub;
      const c = isPh ? j - nSub : j;
      const col = new Float64Array(nT);
      let mean = 0;
      for (let t = 0; t < nT; t++) {
        const val = isPh ? P[t][c] : A[t][c];
        col[t] = val;
        mean += val;
      }
      mean /= nT;
      for (let t = 0; t < nT; t++) col[t] -= mean;
      traces.push(col);

      let pIn = 1e-12, pOut = 1e-12, pPeak = 0;
      for (let f = 0.14; f <= 0.55; f += 0.03) {
        const pw = goertzel(col, f);
        pIn += pw;
        if (pw > pPeak) pPeak = pw;
      }
      for (let f = 0.80; f <= 4.50; f += 0.18) pOut += goertzel(col, f);
      const snr = Math.min(20, pIn / pOut);
      const conc = pPeak / pIn;
      scores[j] = snr * conc;
    }

    // Rank top 10 and align sign to best anchor
    const idxs = Array.from({ length: nSub * 2 }, (_, i) => i).sort((a, b) => scores[b] - scores[a]);
    const top10 = idxs.slice(0, 10);
    const anchor = top10[0];
    const mrcTrace = new Float64Array(nT);
    let wAmpNorm = 0, wPhNorm = 0;

    top10.forEach((j) => {
      let dot = 0;
      for (let t = 0; t < nT; t++) dot += traces[j][t] * traces[anchor][t];
      const sgn = dot < 0 ? -1 : 1;
      let ss = 1e-9;
      for (let t = 0; t < nT; t++) ss += traces[j][t] * traces[j][t];
      const std = Math.sqrt(ss / nT);
      const wj = (sgn * Math.sqrt(scores[j])) / std;
      if (j < nSub) wAmpNorm += wj * wj;
      else wPhNorm += wj * wj;
      for (let t = 0; t < nT; t++) mrcTrace[t] += wj * traces[j][t];
    });

    const snrOf = (arr) => {
      let pIn = 1e-12, pOut = 1e-12;
      for (let f = 0.22; f <= 0.28; f += 0.02) pIn += goertzel(arr, f);
      for (let f = 0.45; f <= 4.5; f += 0.15) pOut += goertzel(arr, f);
      return pIn / pOut;
    };

    const totW = Math.sqrt(wAmpNorm + wPhNorm) + 1e-9;
    const ampShare = (Math.sqrt(wAmpNorm) / totW) * 100;
    const phShare = (Math.sqrt(wPhNorm) / totW) * 100;

    document.getElementById("subNaiveSnrOut").textContent = `${snrOf(naiveTrace).toFixed(2)}×`;
    document.getElementById("subMrcSnrOut").textContent = `${snrOf(mrcTrace).toFixed(1)}×`;
    document.getElementById("subWeightMixOut").textContent = `${ampShare.toFixed(0)}% Amp / ${phShare.toFixed(0)}% Phase`;

    const { ctx, w, h, p } = setupCanvas(canvas, 285);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = p.panelBg;
    ctx.fillRect(0, 0, w, h);

    const padX = 22;
    const plotW = w - padX * 2;

    // Top row: Naive Mean vs MRC Waveform
    const yNaive = 72;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = p.crimson;
    ctx.fillText("NAIVE SUBCARRIER MEAN (CANCELS OR DOUBLES)", padX, 20);

    const maxNaive = Math.max(0.015, ...naiveTrace.map(Math.abs));
    ctx.strokeStyle = p.crimson;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    naiveTrace.forEach((v, t) => {
      const x = padX + (t / (nT - 1)) * plotW;
      const y = yNaive - (v / maxNaive) * 36;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    const yMrc = 190;
    ctx.fillStyle = p.blue;
    ctx.fillText("TOP-10 BROADBAND DUAL-FEATURE MRC (CONSTRUCTIVE PHASE ALIGNMENT)", padX, 134);
    const maxMrc = Math.max(1e-4, ...Array.from(mrcTrace).map(Math.abs));
    ctx.strokeStyle = p.blue;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    mrcTrace.forEach((v, t) => {
      const x = padX + (t / (nT - 1)) * plotW;
      const y = yMrc - (v / maxMrc) * 44;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Bottom bar strip: Top-10 selected channels
    ctx.fillStyle = p.muted;
    ctx.fillText(`SELECTED CHANNELS: ${ampShare.toFixed(0)}% AMP  |  ${phShare.toFixed(0)}% PHASE`, padX, h - 14);
  };

  sel.addEventListener("change", draw);
  redrawRegistry.push(draw);
  draw();
}

/* ==========================================================================
   LAB 5 — Goertzel/FFT Spectrum + Unbiased YIN CMNDF Sandbox
   ========================================================================== */
function initLabYin() {
  const canvas = document.getElementById("labYin");
  if (!canvas) return;

  const sBpm = document.getElementById("yinBpm");
  const sHarm = document.getElementById("yinHarm");
  const sNoise = document.getElementById("yinNoise");

  const draw = () => {
    const fBpm = parseFloat(sBpm.value);
    const harmFrac = parseFloat(sHarm.value) / 100;
    const noiseStd = parseFloat(sNoise.value);

    document.getElementById("yinBpmVal").textContent = `${fBpm.toFixed(1)} brpm`;
    document.getElementById("yinHarmVal").textContent = `${(harmFrac * 100).toFixed(0)}%`;
    document.getElementById("yinNoiseVal").textContent = noiseStd.toFixed(2);

    const fs = 20.0;
    const N = 440;
    const f0 = fBpm / 60.0;
    const rng = seededRng(909);
    const wave = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const t = i / fs;
      wave[i] =
        Math.sin(2 * Math.PI * f0 * t) +
        harmFrac * Math.sin(2 * Math.PI * 2 * f0 * t + 0.35) +
        noiseStd * gaussNoise(rng);
    }

    // Windowed Goertzel spectrum 0.13..0.55 Hz
    const freqs = [];
    const spec = [];
    let bestIdx = 0;
    let maxP = -1;
    for (let f = 0.13; f <= 0.551; f += 0.005) {
      const w0 = (2 * Math.PI * f) / fs;
      const coeff = 2 * Math.cos(w0);
      let s1 = 0, s2 = 0;
      for (let i = 0; i < N; i++) {
        const win = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
        const s0 = wave[i] * win + coeff * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      const p = (s1 * s1 + s2 * s2 - coeff * s1 * s2) / N;
      freqs.push(f);
      spec.push(p);
      if (p > maxP) {
        maxP = p;
        bestIdx = spec.length - 1;
      }
    }

    let fFft = freqs[bestIdx];
    if (bestIdx > 0 && bestIdx < spec.length - 1) {
      const a0 = spec[bestIdx - 1], a1 = spec[bestIdx], a2 = spec[bestIdx + 1];
      const den = a0 - 2 * a1 + a2;
      if (Math.abs(den) > 1e-9) {
        fFft += Math.max(-0.5, Math.min(0.5, (0.5 * (a0 - a2)) / den)) * 0.005;
      }
    }

    // Unbiased YIN CMNDF
    const minLag = Math.round(fs / 0.55); // 36
    const maxLag = Math.min(N - 30, Math.round(fs / 0.13)); // 154
    const diff = new Float64Array(maxLag + 1);
    const cmndf = new Float64Array(maxLag + 1).fill(1);
    let runSum = 0;
    for (let tau = 1; tau <= maxLag; tau++) {
      let acc = 0;
      const m = N - tau;
      for (let i = 0; i < m; i++) {
        const d = wave[i] - wave[i + tau];
        acc += d * d;
      }
      diff[tau] = acc / m;
      runSum += diff[tau];
      if (runSum > 1e-12) cmndf[tau] = diff[tau] / (runSum / tau);
    }

    let gMin = 10;
    let gLag = minLag;
    for (let tau = minLag; tau <= maxLag; tau++) {
      if (cmndf[tau] < gMin) {
        gMin = cmndf[tau];
        gLag = tau;
      }
    }
    const vThresh = Math.min(0.7, Math.max(0.45, gMin + 0.15));
    let tauBest = -1;
    for (let tau = minLag + 1; tau < maxLag; tau++) {
      if (cmndf[tau] <= cmndf[tau - 1] && cmndf[tau] <= cmndf[tau + 1] && cmndf[tau] <= vThresh) {
        tauBest = tau;
        break;
      }
    }
    if (tauBest < 0) tauBest = gLag;
    const yinConf = Math.max(0, Math.min(1, 1 - cmndf[tauBest]));
    const rrYin = (fs / tauBest) * 60;

    // Resolve supported 2:1 disagreements before anchoring Gaussian fusion.
    const rawPeakHz = fFft;
    fFft = guardHarmonicPeak(rawPeakHz, rrYin / 60, yinConf, freqs, spec);
    const rrFft = fFft * 60;
    const selectedIdx = freqs.reduce((best, f, i) => Math.abs(f - fFft) < Math.abs(freqs[best] - fFft) ? i : best, 0);
    const selectedPower = spec[selectedIdx];

    // Noise floor & SNR + Gaussian fusion
    let nSum = 1e-9, nCnt = 0;
    freqs.forEach((f, idx) => {
      if (Math.abs(f - fFft) > 0.045) {
        nSum += spec[idx];
        nCnt++;
      }
    });
    const rrSnr = Math.max(0, Math.min(1, (Math.sqrt(selectedPower / (nSum / Math.max(1, nCnt))) - 1.2) / 3.0));
    const yinUsable = yinConf >= 0.35;
    const rrErr = yinUsable ? Math.abs(rrFft - rrYin) : 5.0;
    const agree = Math.max(rrSnr > 0.4 || yinConf > 0.55 ? 0.3 : 0, Math.exp(-0.5 * (rrErr / 3.8) ** 2));

    const wFft = Math.max(0.15, rrSnr);
    const wYin = yinUsable ? yinConf * Math.exp(-0.5 * ((rrYin - rrFft) / 3.5) ** 2) : 0;
    const rrFused = (wFft * rrFft + wYin * rrYin) / (wFft + wYin);

    document.getElementById("yinRawPeakOut").textContent = `${(rawPeakHz * 60).toFixed(1)} brpm`;
    document.getElementById("yinFftOut").textContent = `${rrFft.toFixed(1)} brpm`;
    document.getElementById("yinEstOut").textContent = `${rrYin.toFixed(1)} brpm (conf=${yinConf.toFixed(2)})`;
    document.getElementById("yinFusedOut").textContent = `${rrFused.toFixed(1)} brpm`;
    document.getElementById("yinAgreeOut").textContent = `${(agree * 100).toFixed(0)}%`;

    const { ctx, w, h, p } = setupCanvas(canvas, 315);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = p.panelBg;
    ctx.fillRect(0, 0, w, h);

    const padX = 28;
    const plotW = w - padX * 2;

    // Top plot: Spectrum
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = p.blue;
    ctx.fillText("GOERTZEL SPECTRUM (7.8 - 33.0 brpm)", padX, 18);

    const topBase = 128;
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    ctx.moveTo(padX, topBase);
    ctx.lineTo(w - padX, topBase);
    ctx.stroke();

    ctx.strokeStyle = p.blue;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    spec.forEach((v, i) => {
      const x = padX + (i / (spec.length - 1)) * plotW;
      const y = topBase - (v / Math.max(1e-6, maxP)) * 90;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // True rate marker
    const xTrue = padX + ((f0 - 0.13) / 0.42) * plotW;
    ctx.strokeStyle = p.emerald;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(xTrue, 28);
    ctx.lineTo(xTrue, topBase);
    ctx.stroke();
    ctx.setLineDash([]);

    // Bottom plot: YIN CMNDF
    const botBase = 280;
    const botTop = 176;
    ctx.fillStyle = p.teal;
    ctx.fillText("YIN CMNDF d'(τ) WITH EARLIEST-VALLEY SELECTION", padX, 162);

    // Threshold line
    const yTh = botBase - Math.min(1.2, vThresh) / 1.2 * (botBase - botTop);
    ctx.strokeStyle = p.amber;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(padX, yTh);
    ctx.lineTo(w - padX, yTh);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = p.teal;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let tau = minLag; tau <= maxLag; tau++) {
      const x = padX + ((tau - minLag) / (maxLag - minLag)) * plotW;
      const y = botBase - (Math.min(1.2, cmndf[tau]) / 1.2) * (botBase - botTop);
      if (tau === minLag) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Selected lag dot
    const xBest = padX + ((tauBest - minLag) / (maxLag - minLag)) * plotW;
    const yBest = botBase - (Math.min(1.2, cmndf[tauBest]) / 1.2) * (botBase - botTop);
    ctx.fillStyle = p.crimson;
    ctx.beginPath();
    ctx.arc(xBest, yBest, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.muted;
    ctx.fillText("Lag τ: 1.8s (33 brpm)", padX, h - 10);
    ctx.fillText("7.7s (7.8 brpm)", w - padX - 105, h - 10);
  };

  [sBpm, sHarm, sNoise].forEach((el) => el.addEventListener("input", draw));
  redrawRegistry.push(draw);
  draw();
}

/* ==========================================================================
   LAB 6 — 5-Sample Rolling Median + Adaptive 1D Kalman Tracker
   ========================================================================== */
function initLabKalman() {
  const canvas = document.getElementById("labKalman");
  if (!canvas) return;

  const sQ = document.getElementById("kalQ");
  const sR = document.getElementById("kalR");
  const sSpikes = document.getElementById("kalSpikes");
  const btnRegen = document.getElementById("kalRegenBtn");

  let seed = 42;
  btnRegen.addEventListener("click", () => {
    seed += 17;
    draw();
  });

  const draw = () => {
    const q = parseFloat(sQ.value);
    const r = parseFloat(sR.value);
    const spikeRate = parseFloat(sSpikes.value) / 100;

    document.getElementById("kalQVal").textContent = q.toFixed(3);
    document.getElementById("kalRVal").textContent = r.toFixed(1);
    document.getElementById("kalSpikesVal").textContent = `${(spikeRate * 100).toFixed(0)}%`;

    const rng = seededRng(seed);
    const steps = 90; // 27 s @ 0.3 s cadence
    const truth = [];
    const meas = [];
    const rawKal = [];
    const medKal = [];

    let xRaw = 14.0, pRaw = 1.0;
    let xMed = 14.0, pMed = 1.0;
    const medBuf = [];

    for (let i = 0; i < steps; i++) {
      const tr = i < 35 ? 14.0 : 20.0;
      truth.push(tr);
      let m = tr + 0.9 * gaussNoise(rng);
      if (rng() < spikeRate) {
        m += rng() > 0.5 ? 9.5 : -6.5;
      }
      meas.push(m);

      // Unfiltered Kalman (no median)
      pRaw += q;
      const k1 = pRaw / (pRaw + r);
      const innov1 = Math.max(-2.0, Math.min(2.0, m - xRaw));
      xRaw += k1 * innov1;
      pRaw *= 1 - k1;
      rawKal.push(xRaw);

      // 5-sample median + Kalman
      medBuf.push(m);
      if (medBuf.length > 5) medBuf.shift();
      const sorted = medBuf.slice().sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)];
      pMed += q;
      const k2 = pMed / (pMed + r);
      const innov2 = Math.max(-2.0, Math.min(2.0, med - xMed));
      xMed += k2 * innov2;
      pMed *= 1 - k2;
      medKal.push(xMed);
    }

    const kInf = (-q + Math.sqrt(q * q + 4 * q * r)) / (2 * r + q);
    const tauS = 0.3 / Math.max(0.01, kInf);
    const errStd = (arr) => Math.sqrt(arr.slice(55).reduce((s, v) => s + (v - 20.0) ** 2, 0) / (steps - 55));

    document.getElementById("kalGainOut").textContent = kInf.toFixed(3);
    document.getElementById("kalTauOut").textContent = `${tauS.toFixed(1)} s`;
    document.getElementById("kalRawStdOut").textContent = `${errStd(rawKal).toFixed(2)} brpm`;
    document.getElementById("kalFiltStdOut").textContent = `${errStd(medKal).toFixed(2)} brpm`;

    const { ctx, w, h, p } = setupCanvas(canvas, 285);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = p.panelBg;
    ctx.fillRect(0, 0, w, h);

    const padL = 44, padR = 18, padT = 32, padB = 30;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const yMin = 6, yMax = 28;
    const toX = (i) => padL + (i / (steps - 1)) * plotW;
    const toY = (v) => padT + (1 - (Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * plotH;

    // Grid
    ctx.strokeStyle = p.grid;
    [10, 14, 20, 25].forEach((val) => {
      const y = toY(val);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = p.muted;
      ctx.fillText(`${val}`, 12, y + 3);
    });

    // Raw noisy dots
    ctx.fillStyle = p.muted;
    ctx.globalAlpha = 0.55;
    meas.forEach((v, i) => {
      ctx.beginPath();
      ctx.arc(toX(i), toY(v), 2.7, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Truth dotted
    ctx.strokeStyle = p.axis;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    truth.forEach((v, i) => (i === 0 ? ctx.moveTo(toX(i), toY(v)) : ctx.lineTo(toX(i), toY(v))));
    ctx.stroke();
    ctx.setLineDash([]);

    // Raw Kalman dashed amber
    ctx.strokeStyle = p.amber;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    rawKal.forEach((v, i) => (i === 0 ? ctx.moveTo(toX(i), toY(v)) : ctx.lineTo(toX(i), toY(v))));
    ctx.stroke();
    ctx.setLineDash([]);

    // 5-sample Median + Kalman solid blue
    ctx.strokeStyle = p.blue;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    medKal.forEach((v, i) => (i === 0 ? ctx.moveTo(toX(i), toY(v)) : ctx.lineTo(toX(i), toY(v))));
    ctx.stroke();

    // Legend
    const compactK = w < 420;
    ctx.font = compactK ? '600 10px "JetBrains Mono", monospace' : '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = p.blue;
    ctx.fillText(compactK ? "5-Med+Kal" : "5-Med + Kalman", padL, 18);
    ctx.fillStyle = p.amber;
    ctx.fillText(compactK ? "Kal Only" : "Kalman Only", padL + (compactK ? 78 : 130), 18);
    ctx.fillStyle = p.muted;
    ctx.fillText(compactK ? "Spikes (•)" : "Raw Spikes (•)", padL + (compactK ? 148 : 240), 18);
    ctx.fillText(compactK ? "0→27s (Step 14→20 brpm)" : "Time: 0s → 27s (Step Change 14 → 20 brpm at t=10.5s)", padL, h - 8);
  };

  [sQ, sR, sSpikes].forEach((el) => el.addEventListener("input", draw));
  redrawRegistry.push(draw);
  draw();
}

export function redrawAllSimulations() {
  redrawRegistry.forEach((fn) => fn());
}

export function initSimulations() {
  initHeroCanvas();
  initLabOfdm();
  initLabFresnel();
  initLabSanitize();
  initLabSubcarrier();
  initLabYin();
  initLabKalman();

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(redrawAllSimulations, 80);
  });
}
