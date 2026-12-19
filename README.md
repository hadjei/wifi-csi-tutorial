# Wi-Fi CSI: From Waves to Sensing

[Published tutorial](https://hadjei.github.io/wifi-csi-tutorial/)

A static learning guide with 14 chapters in five parts and eight deterministic browser labs. Each chapter contains intuition, a worked example, optional technical details, limitations and a checkpoint. Labs include presets, reset controls, ground truth where applicable and CSV exports.

## Develop and verify

Requires Node.js 20 or later; no npm dependencies or installation required.

```sh
npm run build
npm run check
npm test
python -m http.server 8877
```

Open http://localhost:8877/. Rebuild after editing chapter content; reload after code changes. GitHub Pages serves the committed index.html from main at the repository root.

- `content/chapters.js`: curriculum, explanations, equations and glossary.
- `content/resources.json`: hardware tables, illustrative C excerpt and references.
- `scripts/build.mjs`: deterministic static HTML generator.
- `js/dsp.js`: phase projection, harmonic guard and YIN variant.
- `js/models.js`: pure numerical models, including common Fresnel geometry, normalized feature selection and clipped tracking.
- `js/simulations.js`: control definitions, plotting, readouts and CSV export.
- `js/main.js`: theme, math rendering, navigation and copy controls.
- `tests/`: independent numerical checks, regression cases, preset/boundary sweeps and document integrity checks.

The build check in CI rejects stale generated HTML. Numerical tests use direct Fourier summation, a converged Riccati iteration, analytic aliasing and independently recomputed errors as reference checks.

## Manual browser checks

Check mobile and desktop widths, both themes, formula rendering, all presets and resets, sliders, checkboxes and the scenario selector. Open technical/checkpoint panels, follow chapter links and download a CSV. Confirm no console errors or horizontal page overflow. The synthetic CSV contains the current parameters and plotted data; it is not a recorded CSI dataset.

## Scope

The browser labs are educational models, not end-to-end firmware emulators or evidence of medical accuracy. They document single-link ambiguity, calibration information loss, sampling gaps, conditional harmonic correction and tracker latency. The companion [WIFI_CSI firmware](https://github.com/hadjei/WIFI_CSI/tree/0081bd1c6f2f1fe3c74578dae6fa46a4c645f95b) has different harmonic-guard and interval-estimator behavior. Updating this site does not modify or flash that firmware.

KaTeX and fonts load from public CDNs; prose, navigation and numerical models remain local static assets. If KaTeX is unavailable, equations remain readable as TeX source. Font loading falls back to system fonts.

License: Apache-2.0; see LICENSE.
