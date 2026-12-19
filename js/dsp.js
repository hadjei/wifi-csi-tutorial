export function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function gaussNoise(rng) {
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
  const slope =
    unwrapped.reduce((sum, p, i) => sum + (p - meanP) * (ks[i] - meanK), 0) /
    kVar;
  return unwrapped.map((p, i) => p - meanP - slope * (ks[i] - meanK));
}

export function phaseMotionProfile(ks, commonMotion) {
  // An illustrative frequency-dependent response, not a fitted hardware model.
  return ks.map((k) => 0.04 * (commonMotion ? 1 : Math.cos(0.2 * k)));
}

export function guardHarmonicPeak(peakHz, yinHz, yinConfidence, freqs, powers) {
  const halfHz = peakHz / 2;
  // Use the actual search band: slow breaths need the same guard as fast ones.
  if (
    halfHz < freqs[0] ||
    halfHz > freqs[freqs.length - 1] ||
    yinConfidence < 0.6
  )
    return peakHz;
  const halfIdx = freqs.reduce(
    (best, f, i) =>
      Math.abs(f - halfHz) < Math.abs(freqs[best] - halfHz) ? i : best,
    0,
  );
  const peakPower = Math.max(...powers);
  if (
    peakPower > 0 &&
    powers[halfIdx] >= 0.45 * peakPower &&
    Math.abs(yinHz - halfHz) * 60 < 2.5
  ) {
    return halfHz;
  }
  return peakHz;
}

export function estimateRate(fBpm = 15, harmonic = 65, noiseStd = 0.25) {
  const harmFrac = harmonic / 100;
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
    let s1 = 0,
      s2 = 0;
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
    const a0 = spec[bestIdx - 1],
      a1 = spec[bestIdx],
      a2 = spec[bestIdx + 1];
    const den = a0 - 2 * a1 + a2;
    if (Math.abs(den) > 1e-9) {
      fFft += Math.max(-0.5, Math.min(0.5, (0.5 * (a0 - a2)) / den)) * 0.005;
    }
  }

  // Project-specific overlap-normalized YIN variant
  const minLag = Math.ceil(fs / 0.55); // 37
  const maxLag = Math.min(N - 30, Math.floor(fs / 0.13)); // 153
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
    if (
      cmndf[tau] <= cmndf[tau - 1] &&
      cmndf[tau] <= cmndf[tau + 1] &&
      cmndf[tau] <= vThresh
    ) {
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
  const selectedIdx = freqs.reduce(
    (best, f, i) =>
      Math.abs(f - fFft) < Math.abs(freqs[best] - fFft) ? i : best,
    0,
  );
  const selectedPower = spec[selectedIdx];

  // Noise floor & SNR + Gaussian fusion
  let nSum = 1e-9,
    nCnt = 0;
  freqs.forEach((f, idx) => {
    if (Math.abs(f - fFft) > 0.045) {
      nSum += spec[idx];
      nCnt++;
    }
  });
  const rrSnr = Math.max(
    0,
    Math.min(
      1,
      (Math.sqrt(selectedPower / (nSum / Math.max(1, nCnt))) - 1.2) / 3.0,
    ),
  );
  const yinUsable = yinConf >= 0.35;
  const rrErr = Math.abs(rrFft - rrYin);
  const agree = Math.exp(-0.5 * (rrErr / 3.8) ** 2);

  const wFft = Math.max(0.15, rrSnr);
  const wYin = yinUsable
    ? yinConf * Math.exp(-0.5 * ((rrYin - rrFft) / 3.5) ** 2)
    : 0;
  const rrFused = (wFft * rrFft + wYin * rrYin) / (wFft + wYin);

  return {
    wave: Array.from(wave),
    freqs,
    spec,
    rawRate: rawPeakHz * 60,
    guardedRate: rrFft,
    yinRate: rrYin,
    fusedRate: rrFused,
    yinConf,
    agree,
    cmndf: Array.from(cmndf),
    minLag,
    maxLag,
  };
}
