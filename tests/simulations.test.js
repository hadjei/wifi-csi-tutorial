import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  sanitizePhase,
  phaseMotionProfile,
  guardHarmonicPeak,
  estimateRate,
} from "../js/dsp.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const ks = Array.from({ length: 28 }, (_, i) =>
  i < 14 ? -28 + 2 * i : 2 + 2 * (i - 14),
);

test("OLS retains nonlinear motion through wrapped CFO/SFO corruption", () => {
  const profile = phaseMotionProfile(ks, false);
  const expected = sanitizePhase(profile, ks);
  const retained = Math.hypot(...expected) / Math.hypot(...profile);
  assert.ok(retained > 0.9 && retained <= 1);
  for (const time of [0, 0.7, 1.4, 2.8, 3.6]) {
    const motion = Math.sin(2 * Math.PI * 0.25 * time);
    for (const cfo of [-3, 0, 3]) {
      for (const slope of [-0.14, 0, 0.14]) {
        const wrapped = profile.map((p, i) =>
          Math.atan2(
            Math.sin(p * motion + cfo + slope * ks[i]),
            Math.cos(p * motion + cfo + slope * ks[i]),
          ),
        );
        const clean = sanitizePhase(wrapped, ks);
        clean.forEach((p, i) =>
          assert.ok(Math.abs(p - expected[i] * motion) < 1e-12),
        );
      }
    }
  }
});

test("OLS explicitly loses common and linear physical phase motion", () => {
  const common = phaseMotionProfile(ks, true);
  assert.ok(Math.hypot(...sanitizePhase(common, ks)) < 1e-12);
  assert.ok(
    Math.hypot(
      ...sanitizePhase(
        ks.map((k) => 0.04 + 0.01 * k),
        ks,
      ),
    ) < 1e-12,
  );
});

test("harmonic guard requires in-band, confident, spectrally supported agreement", () => {
  const freqs = [0.13, 0.15, 0.2, 0.3, 0.4, 0.55];
  const powers = [0, 0.7, 0, 1, 0, 0];
  assert.equal(guardHarmonicPeak(0.3, 0.15, 0.95, freqs, powers), 0.15);
  assert.equal(guardHarmonicPeak(0.3, 0.15, 0.59, freqs, powers), 0.3);
  assert.equal(guardHarmonicPeak(0.3, 0.3, 0.95, freqs, powers), 0.3);
  assert.equal(
    guardHarmonicPeak(0.3, 0.15, 0.95, freqs, [0, 0.1, 0, 1, 0, 0]),
    0.3,
  );
  assert.equal(guardHarmonicPeak(0.2, 0.1, 0.95, freqs, powers), 0.2);
  assert.equal(
    guardHarmonicPeak(
      0.3,
      0.15,
      0.95,
      freqs,
      powers.map(() => 0),
    ),
    0.3,
  );
});

test("rate guard corrects supported harmonics without halving fundamentals", () => {
  for (const rate of [8, 9, 10, 13]) {
    const d = estimateRate(rate, 120, 0.25);
    assert.ok(Math.abs(d.rawRate - 2 * rate) < 0.3);
    assert.ok(Math.abs(d.fusedRate - rate) < 0.3);
  }
  for (const rate of [8, 9, 10, 13, 18, 20, 26])
    for (const noise of [0, 0.25, 0.8]) {
      const d = estimateRate(rate, 0, noise);
      assert.equal(d.guardedRate, d.rawRate);
      assert.ok(Math.abs(d.fusedRate - rate) < (noise > 0.25 ? 1.5 : 0.6));
    }
});

test("documented HT20 byte ranges cover each pair exactly once", () => {
  const section = html.slice(
    html.indexOf("ESP32 HT20 CSI Buffer Layout"),
    html.indexOf("<h3>Binary Protocol v2"),
  );
  const ranges = [
    ...section.matchAll(
      /<td><code>(\d+)\.\.(\d+)<\/code><\/td>\s*<td><code>(\d+)\.\.(\d+)<\/code><\/td>/g,
    ),
  ];
  assert.equal(ranges.length, 4);
  let nextByte = 0;
  for (const match of ranges) {
    const [byteStart, byteEnd, pairStart, pairEnd] = match.slice(1).map(Number);
    assert.equal(byteStart, nextByte);
    assert.equal(byteStart, pairStart * 2);
    assert.equal(byteEnd, pairEnd * 2 + 1);
    nextByte = byteEnd + 1;
  }
  assert.equal(nextByte, 256);
  assert.match(
    section,
    /If <code>first_word_invalid<\/code> is true, discard bytes <code>0\.\.3<\/code> \(pairs <code>0\.\.1<\/code>\)/,
  );
});
