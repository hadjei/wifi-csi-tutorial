import {
  seededRng,
  gaussNoise,
  sanitizePhase,
  phaseMotionProfile,
  estimateRate,
} from "./dsp.js";
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const rms = (a) => Math.sqrt(mean(a.map((v) => v * v)));
export const center = (a) => {
  const m = mean(a);
  return a.map((v) => v - m);
};
export function power(a, f, fs) {
  const c = 2 * Math.cos((2 * Math.PI * f) / fs);
  let s1 = 0,
    s2 = 0;
  for (const x of a) {
    const s = x + c * s1 - s2;
    s2 = s1;
    s1 = s;
  }
  return Math.max(0, (s1 * s1 + s2 * s2 - c * s1 * s2) / a.length ** 2);
}
export function dominantHarmonic(a, cycles = 4) {
  const energies = [1, 2, 3, 4].map((h) =>
    power(center(a), h * cycles, a.length),
  );
  return energies.indexOf(Math.max(...energies)) + 1;
}
export function iq({ amplitude = 1, angle = 45 } = {}) {
  const p = (angle * Math.PI) / 180;
  return {
    i: amplitude * Math.cos(p),
    q: amplitude * Math.sin(p),
    amplitude,
    angle,
  };
}
export function ofdm({ delay = 120, gain = 0.55, displacement = 6 } = {}) {
  const k = Array.from({ length: 57 }, (_, i) => i - 28).filter((v) => v !== 0);
  const h = k.map((v) => {
    const p =
      -2 *
      Math.PI *
      (2.462e9 + v * 312500) *
      (delay * 1e-9 + (2 * displacement * 0.001) / 3e8);
    return [1 + gain * Math.cos(p), gain * Math.sin(p)];
  });
  const amplitude = h.map(([r, i]) => Math.hypot(r, i)),
    phase = h.map(([r, i]) => Math.atan2(i, r));
  return {
    k,
    amplitude,
    phase,
    rssi: 10 * Math.log10(mean(amplitude.map((v) => v * v))),
    reflectionPhase: (4 * Math.PI * displacement * 0.001) / (3e8 / 2.462e9),
  };
}
export function fresnel({ offset = 0.168, motion = 5, rate = 15 } = {}) {
  const lambda = 3e8 / 2.462e9,
    distance = (y) => 2 * Math.hypot(0.8, y);
  const n = 800,
    time = Array.from({ length: n }, (_, i) => ((i / n) * 4 * 60) / rate);
  const x = time.map(
    (t) => motion * 0.001 * Math.sin(((2 * Math.PI * rate) / 60) * t),
  );
  const path = x.map((v) => distance(offset + v) - 1.6);
  const theta = path.map((v) => (-2 * Math.PI * v) / lambda);
  const real = theta.map((p) => 1 + 0.25 * Math.cos(p)),
    imag = theta.map((p) => 0.25 * Math.sin(p));
  const amplitude = real.map((v, i) => Math.hypot(v, imag[i])),
    phase = real.map((v, i) => Math.atan2(imag[i], v));
  return {
    time,
    x,
    path,
    real,
    imag,
    amplitude,
    phase,
    ampHarmonic: dominantHarmonic(amplitude),
    phaseHarmonic: dominantHarmonic(phase),
    zone: (2 * (distance(offset) - 1.6)) / lambda,
  };
}
export function sanitization({
  common = false,
  apply = true,
  noise = 0.025,
} = {}) {
  const ks = Array.from({ length: 28 }, (_, i) =>
    i < 14 ? -28 + 2 * i : 2 + 2 * (i - 14),
  );
  const profile = phaseMotionProfile(ks, common),
    projected = sanitizePhase(profile, ks),
    rng = seededRng(1337);
  const raw = [],
    clean = [],
    truth = [],
    time = [];
  for (let n = 0; n < 280; n++) {
    const t = n / 20,
      m = Math.sin(2 * Math.PI * 0.25 * t),
      cfo = (rng() * 2 - 1) * Math.PI,
      slope = (rng() * 2 - 1) * 0.14;
    const row = profile.map((v, i) => {
      const p = v * m + cfo + slope * ks[i] + noise * gaussNoise(rng);
      return Math.atan2(Math.sin(p), Math.cos(p));
    });
    time.push(t);
    raw.push(row[6]);
    clean.push(sanitizePhase(row, ks)[6]);
    truth.push(projected[6] * m);
  }
  return {
    time,
    raw,
    active: apply ? clean : raw,
    truth,
    retained: apply ? Math.hypot(...projected) / Math.hypot(...profile) : 1,
    error: rms(clean.map((v, i) => v - truth[i])),
  };
}
export function sampling({
  frequency = 18,
  fs = 20,
  window = 22,
  gap = false,
} = {}) {
  const n = Math.round(fs * 2),
    time = Array.from({ length: n }, (_, i) => i / fs);
  const values = time.map((t) =>
    gap && t >= 0.7 && t < 1.2 ? null : Math.sin(2 * Math.PI * frequency * t),
  );
  const sourceTime = Array.from({ length: 1000 }, (_, i) => (2 * i) / 1000);
  return {
    time,
    values,
    sourceTime,
    source: sourceTime.map((t) => Math.sin(2 * Math.PI * frequency * t)),
    alias: Math.abs(((frequency + fs / 2) % fs) - fs / 2),
    nyquist: fs / 2,
    spacing: 1 / window,
    latency: window,
  };
}
export function firCoefficients(taps = 31, fc = 0.6, fs = 20) {
  const h = Array.from({ length: taps }, (_, i) => {
    const m = i - (taps - 1) / 2;
    return (
      (m === 0
        ? (2 * fc) / fs
        : Math.sin(((2 * Math.PI * fc) / fs) * m) / (Math.PI * m)) *
      (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (taps - 1)))
    );
  });
  const sum = h.reduce((s, v) => s + v, 0);
  return h.map((v) => v / sum);
}
function highpass(a, fc = 0.13, fs = 20) {
  const k = Math.tan((Math.PI * fc) / fs),
    norm = 1 / (1 + Math.SQRT2 * k + k * k),
    b = [norm, -2 * norm, norm],
    c = [2 * (k * k - 1) * norm, (1 - Math.SQRT2 * k + k * k) * norm];
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  return a.map((x) => {
    const y = b[0] * x + b[1] * x1 + b[2] * x2 - c[0] * y1 - c[1] * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  });
}
function lowpass(a) {
  const h = firCoefficients();
  return a.map((_, n) =>
    h.reduce((s, v, i) => s + (n >= i ? v * a[n - i] : 0), 0),
  );
}
export function bandPower(a, lo, hi, fs = 20, step = 0.01) {
  // Equal quadrature spacing in every band; endpoints receive half weight.
  const intervals = Math.ceil((hi - lo) / step),
    df = (hi - lo) / intervals;
  return Array.from(
    { length: intervals + 1 },
    (_, i) =>
      power(a, lo + i * df, fs) * df * (i === 0 || i === intervals ? 0.5 : 1),
  ).reduce((s, v) => s + v, 0);
}
function periodicity(a) {
  let best = 0;
  for (let lag = 37; lag <= 153; lag++) {
    let dot = 0,
      p = 0,
      q = 0;
    for (let i = 0; i < a.length - lag; i++) {
      dot += a[i] * a[i + lag];
      p += a[i] ** 2;
      q += a[i + lag] ** 2;
    }
    best = Math.max(best, dot / Math.sqrt(p * q + 1e-30));
  }
  return best;
}
export function combineFeatures(hp, bp, types) {
  const scores = bp.map((a, j) => {
    const powers = Array.from({ length: 43 }, (_, i) =>
      power(a, 0.13 + 0.01 * i, 20),
    );
    const concentration =
      Math.max(...powers) / (powers.reduce((s, v) => s + v, 0) + 1e-30);
    const ratio =
      bandPower(hp[j], 0.13, 0.55) / (bandPower(hp[j], 0.75, 4.5) + 1e-30);
    return periodicity(a) ** 2 * concentration * Math.min(20, ratio);
  });
  const selected = scores
      .map((_, i) => i)
      .sort((a, b) => scores[b] - scores[a])
      .slice(0, 10),
    anchor = selected[0];
  const weights = scores.map(() => 0);
  for (const j of selected) {
    const dot = bp[j].reduce((s, v, i) => s + v * bp[anchor][i], 0);
    weights[j] =
      ((dot < 0 ? -1 : 1) * Math.sqrt(scores[j])) / (rms(hp[j]) + 1e-12);
  }
  const norm = Math.hypot(...weights);
  if (norm > 0) weights.forEach((v, i) => (weights[i] = v / norm));
  const combined = bp[0].map((_, i) =>
    weights.reduce((s, w, j) => s + w * bp[j][i], 0),
  );
  const ampShare = weights.reduce(
    (s, w, j) => s + (types[j] === "amplitude" ? w * w : 0),
    0,
  );
  return {
    scores,
    selected,
    weights,
    combined,
    ampShare,
    phaseShare: weights.reduce(
      (s, w, j) => s + (types[j] === "phase" ? w * w : 0),
      0,
    ),
  };
}
export function selection({ scenario = "split" } = {}) {
  const rng = seededRng(2026),
    n = 640,
    hp = [],
    bp = [],
    types = [];
  for (let j = 0; j < 56; j++) {
    const isPhase = j >= 28,
      sign = j % 2 ? 1 : -1;
    const a = Array.from({ length: n }, (_, i) => {
      const breath = sign * Math.sin((2 * Math.PI * 0.25 * i) / 20);
      if (scenario === "blind")
        return isPhase
          ? 0.065 * breath + 0.002 * gaussNoise(rng)
          : Math.hypot(1, 0.065 * breath) - 1 + 0.002 * gaussNoise(rng);
      if (scenario === "noisy")
        return isPhase
          ? 0.07 * gaussNoise(rng)
          : 0.008 * breath + 0.0014 * gaussNoise(rng);
      return (
        (isPhase ? 0.03 : 0.04) * breath +
        (isPhase ? 0.025 : 0.015) * gaussNoise(rng)
      );
    });
    const h = highpass(a),
      b = lowpass(h);
    hp.push(center(h.slice(200)));
    bp.push(center(b.slice(200)));
    types.push(isPhase ? "phase" : "amplitude");
  }
  const result = combineFeatures(hp, bp, types),
    naive = bp[0].map(
      (_, i) => bp.slice(0, 28).reduce((s, a) => s + a[i], 0) / 28,
    );
  return {
    ...result,
    naive,
    time: naive.map((_, i) => i / 20),
    ratio:
      bandPower(result.combined, 0.13, 0.55) /
      (bandPower(result.combined, 0.75, 4.5) + 1e-30),
  };
}
export function steadyGain(q, r) {
  return (Math.sqrt(q * q + 4 * q * r) - q) / (2 * r);
}
export function tracking({ q = 0.02, r = 4, spikes = 15 } = {}) {
  const rng = seededRng(42),
    time = [],
    truth = [],
    measurements = [],
    plain = [],
    median = [],
    buffer = [];
  let x = 14,
    y = 14,
    p = 1,
    s = 1;
  for (let i = 0; i < 90; i++) {
    const target = i < 35 ? 14 : 20;
    let m = target + 0.9 * gaussNoise(rng);
    if (rng() < spikes / 100) m += rng() > 0.5 ? 9.5 : -6.5;
    buffer.push(m);
    if (buffer.length > 5) buffer.shift();
    const sorted = [...buffer].sort((a, b) => a - b),
      mid = Math.floor(sorted.length / 2),
      med =
        sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    p += q;
    s += q;
    const k = p / (p + r),
      l = s / (s + r);
    x += k * Math.max(-2, Math.min(2, m - x));
    y += l * Math.max(-2, Math.min(2, med - y));
    p *= 1 - k;
    s *= 1 - l;
    time.push(i * 0.3);
    truth.push(target);
    measurements.push(m);
    plain.push(x);
    median.push(y);
  }
  const gain = steadyGain(q, r);
  return {
    time,
    truth,
    measurements,
    plain,
    median,
    gain,
    tau: -0.3 / Math.log(1 - gain),
    plainRmse: rms(plain.map((v, i) => v - truth[i])),
    medianRmse: rms(median.map((v, i) => v - truth[i])),
  };
}
export const rate = ({ bpm = 15, harmonic = 65, noise = 0.25 } = {}) =>
  estimateRate(bpm, harmonic, noise);
