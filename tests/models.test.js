import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as m from "../js/models.js";
import { LABS, presentation, csvFor } from "../js/simulations.js";
import { chapters } from "../content/chapters.js";
const near = (a, b, t = 1e-10) =>
  assert.ok(Math.abs(a - b) < t, `${a} != ${b}`);
test("I/Q quadrants and magnitude follow complex geometry", () => {
  for (const angle of [-180, -90, 0, 45, 90, 180]) {
    const d = m.iq({ amplitude: 2, angle });
    near(Math.hypot(d.i, d.q), 2);
  }
  near(m.iq({ angle: 90 }).i, 0);
  near(m.iq({ angle: 90 }).q, 1);
});
test("OFDM has 56 non-DC tones and aggregate power is independently reproducible", () => {
  const d = m.ofdm();
  assert.equal(d.k.length, 56);
  assert.ok(!d.k.includes(0));
  near(
    d.rssi,
    10 * Math.log10(d.amplitude.reduce((s, v) => s + v * v, 0) / 56),
  );
});
test("Fresnel plots share exact path geometry and harmonics are measured", () => {
  for (const offset of [0.02, 0.168, 0.223, 0.32]) {
    const d = m.fresnel({ offset, motion: 5, rate: 15 });
    for (let i = 0; i < d.time.length; i++) {
      near(
        d.path[i],
        2 *
          Math.hypot(
            0.8,
            offset + 0.005 * Math.sin(2 * Math.PI * 0.25 * d.time[i]),
          ) -
          1.6,
      );
      near(d.amplitude[i], Math.hypot(d.real[i], d.imag[i]));
      near(d.phase[i], Math.atan2(d.imag[i], d.real[i]));
    }
    const directHarmonic = (a) => {
      const energies = [1, 2, 3, 4].map((h) => {
        let re = 0,
          im = 0;
        for (let i = 0; i < a.length; i++) {
          const v = a[i] - m.mean(a),
            p = (2 * Math.PI * 4 * h * i) / a.length;
          re += v * Math.cos(p);
          im += v * Math.sin(p);
        }
        return re * re + im * im;
      });
      return energies.indexOf(Math.max(...energies)) + 1;
    };
    assert.equal(d.ampHarmonic, directHarmonic(d.amplitude));
    assert.equal(d.phaseHarmonic, directHarmonic(d.phase));
  }
});
test("phase cleanup reports information loss and surviving error separately", () => {
  near(m.sanitization({ common: true, noise: 0 }).retained, 0);
  near(m.sanitization({ noise: 0 }).error, 0);
  assert.ok(m.sanitization().retained > 0.9);
  near(m.sanitization({ apply: false }).retained, 1);
});
test("sampling preserves missing timestamps and models the 18 to 2 Hz alias", () => {
  const d = m.sampling();
  near(d.alias, 2);
  d.time.forEach((t, i) => near(d.values[i], -Math.sin(2 * Math.PI * 2 * t)));
  const gap = m.sampling({ gap: true });
  assert.deepEqual(gap.time, d.time);
  gap.time.forEach((t, i) =>
    assert.equal(gap.values[i] === null, t >= 0.7 && t < 1.2),
  );
  near(d.spacing, 1 / 22);
});
test("FIR is symmetric, unit DC gain and 15-sample group delay", () => {
  const h = m.firCoefficients();
  near(
    h.reduce((s, v) => s + v, 0),
    1,
  );
  h.forEach((v, i) => near(v, h[30 - i]));
  near(
    h.reduce((s, v, i) => s + v * i, 0),
    15,
  );
});
test("band integration is stable when the frequency grid is refined", () => {
  const a = Array.from({ length: 440 }, (_, i) =>
    Math.sin((2 * Math.PI * 0.25 * i) / 20),
  );
  near(
    m.bandPower(a, 0.13, 0.55, 20, 0.01),
    m.bandPower(a, 0.13, 0.55, 20, 0.005),
    0.00002,
  );
});
test("selection normalizes weights, aligns polarity and accounts for both families", () => {
  for (const scenario of ["split", "noisy", "blind"]) {
    const d = m.selection({ scenario });
    near(Math.hypot(...d.weights), 1);
    near(d.ampShare + d.phaseShare, 1);
    assert.equal(d.selected.length, 10);
    assert.ok(d.combined.every(Number.isFinite));
    if (scenario === "noisy") assert.ok(d.ampShare > 0.9);
    if (scenario === "blind") assert.ok(d.phaseShare > 0.9);
  }
});
test("combining cancels arbitrary positive common input scale", () => {
  const rows = Array.from({ length: 12 }, (_, j) =>
    Array.from(
      { length: 440 },
      (_, i) => (j % 2 ? 1 : -1) * Math.sin((2 * Math.PI * 0.25 * i) / 20),
    ),
  );
  const d = m.combineFeatures(
      rows,
      rows,
      rows.map(() => "amplitude"),
    ),
    scaled = rows.map((a) => a.map((v) => v * 10)),
    e = m.combineFeatures(
      scaled,
      scaled,
      rows.map(() => "amplitude"),
    );
  d.weights.forEach((w, i) => near(w, e.weights[i]));
  assert.ok(m.rms(d.combined) > 1);
});
test("Kalman gain matches a converged Riccati iteration and RMSE uses every point", () => {
  for (const [q, r] of [
    [0.005, 10],
    [0.02, 4],
    [0.1, 1],
  ]) {
    let p = 1,
      k;
    for (let i = 0; i < 10000; i++) {
      p += q;
      k = p / (p + r);
      p *= 1 - k;
    }
    near(m.steadyGain(q, r), k);
    const d = m.tracking({ q, r });
    near(Math.exp(-0.3 / d.tau), 1 - d.gain);
    near(
      d.plainRmse,
      Math.sqrt(d.plain.reduce((s, v, i) => s + (v - d.truth[i]) ** 2, 0) / 90),
    );
    near(d.time.at(-1), 26.7);
    assert.equal(d.truth[35], 20);
  }
});
test("all presets and slider boundaries produce finite plots and CSV", () => {
  for (const [name, lab] of Object.entries(LABS)) {
    const cases = [
      lab.defaults,
      ...Object.values(lab.presets).map((v) => ({ ...lab.defaults, ...v })),
    ];
    for (const [key, , min, max] of lab.controls)
      if (typeof min === "number")
        for (const v of [min, max]) cases.push({ ...lab.defaults, [key]: v });
    for (const p of cases) {
      const d = m[name](p),
        v = presentation(name, p, d);
      assert.ok(v.plots.length);
      assert.ok(!JSON.stringify(v.metrics).includes("unavailable"));
      for (const plot of v.plots)
        for (const s of plot.series) {
          assert.equal(s.x.length, s.y.length);
          assert.ok(s.x.every(Number.isFinite));
          assert.ok(s.y.every((v) => v === null || Number.isFinite(v)));
        }
      assert.match(csvFor(name, p, d), /^# Synthetic example; parameters:/);
    }
  }
});
test("static curriculum has unique IDs, complete navigation and eight labs", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8"),
    ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  assert.equal(chapters.length, 14);
  assert.equal((html.match(/data-lab=/g) || []).length, 8);
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g))
    assert.ok(ids.includes(id), id);
  for (const c of chapters)
    assert.ok(c.question && c.example && c.quiz && c.answer && c.limit);
});
