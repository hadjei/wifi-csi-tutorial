# Wi-Fi CSI & Contactless Vital Signs Tutorial

An interactive, mathematically complete guide to **Wi-Fi Channel State Information (CSI)** sensing and contactless respiration/heart-rate monitoring using commodity ESP32 hardware.

**Live Site:** [https://hadjei.github.io/wifi-csi-tutorial/](https://hadjei.github.io/wifi-csi-tutorial/)  
**Companion Hardware & Firmware Repo:** [https://github.com/hadjei/WIFI_CSI](https://github.com/hadjei/WIFI_CSI)

## What Is Inside

1. **OFDM Subcarrier Physics (`H(f_k, t)`)** & interactive multipath simulator vs. scalar RSSI
2. **Fresnel Zone Geometry & Blind-Spot Frequency Doubling** with interactive complex I/Q phasor visualizer
3. **Hardware Impairments & Phase Sanitization** (AGC, CFO, SFO, PDD, closed-form OLS unwrapping, and empirical ESP32 `-69 dBm` phase-noise findings)
4. **Conditioning & Dual-Feature Subcarrier Selection** (Hampel despiking, Butterworth/FIR filtering, broadband SNR × periodicity anchor-aligned MRC)
5. **Rate Estimation & Fusion** (Parabolic Goertzel/FFT interpolation, Unbiased YIN CMNDF, continuous confidence-weighted blending)
6. **Temporal Stabilization & Anti-Hallucination Gating** (5-sample rolling median, 1D Kalman tracker, broadband VPR presence gating, motion-before-silence pause logic)
7. **Dual-ESP32 System Architecture & Binary Protocol v2** (Exact `256`-byte HT20 LLTF/HT-LTF byte layout and CRC-16/CCITT framing)
8. **Validation Methodology, Honest Limitations & Academic References**

## Local Preview

This is a zero-build static site (HTML5, CSS3, vanilla ES6 modules, KaTeX CDN). To preview locally:

```bash
python -m http.server 8765
# Open http://localhost:8765
```

## Regression checks

With Node.js 20 or newer, run `npm test` (no dependencies to install). The checks cover phase-motion retention and loss under OLS, harmonic correction for slow breathing without halving genuine faster rates, and the documented HT20 byte/pair map. Browser drawing is stubbed for the lab callback checks.

## License

Licensed under the [Apache License 2.0](LICENSE).
