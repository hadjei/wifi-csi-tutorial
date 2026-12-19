import * as model from "./models.js";

export const LABS = {
  iq: {
    title: "I/Q: the rotating arrow",
    defaults: { amplitude: 1, angle: 45 },
    controls: [
      ["amplitude", "Amplitude", 0.1, 2, 0.1, ""],
      ["angle", "Phase", -180, 180, 1, "degrees"],
    ],
    presets: { "Quarter turn": { angle: 90 }, "Half turn": { angle: 180 } },
  },
  ofdm: {
    title: "Subcarriers and aggregate power",
    defaults: { delay: 120, gain: 0.55, displacement: 6 },
    controls: [
      ["delay", "Reflection delay", 20, 180, 1, "ns"],
      ["gain", "Reflection gain", 0.05, 0.95, 0.05, ""],
      ["displacement", "Target displacement", 0, 15, 0.5, "mm"],
    ],
    presets: {
      "Weak reflection": { gain: 0.1 },
      "Deep fading": { gain: 0.95 },
    },
  },
  fresnel: {
    title: "One geometry, one channel",
    defaults: { offset: 0.168, motion: 5, rate: 15 },
    controls: [
      ["offset", "Target offset", 0.02, 0.32, 0.001, "m"],
      ["motion", "Motion amplitude", 0.5, 8, 0.5, "mm"],
      ["rate", "Oscillation rate", 8, 24, 1, "cycles/min"],
    ],
    presets: {
      "Phase-sensitive position": { offset: 0.223 },
      "Amplitude-sensitive position": { offset: 0.168 },
    },
  },
  sanitization: {
    title: "What phase cleanup keeps and removes",
    defaults: { common: false, apply: true, noise: 0.025 },
    controls: [
      ["common", "Common phase motion"],
      ["apply", "Apply OLS cleanup"],
      ["noise", "Phase noise", 0, 0.08, 0.005, "rad"],
    ],
    presets: {
      "Noiseless comparison": { noise: 0 },
      "Common motion loss": { common: true, apply: true, noise: 0 },
    },
  },
  sampling: {
    title: "Sampling, aliasing and missing time",
    defaults: { frequency: 18, fs: 20, window: 22, gap: false },
    controls: [
      ["frequency", "Source frequency", 0.5, 40, 0.5, "Hz"],
      ["fs", "Sample rate", 5, 80, 1, "Hz"],
      ["window", "Analysis window", 5, 40, 1, "s"],
      ["gap", "Missing packets"],
    ],
    presets: {
      "Aliased signal": { frequency: 18, fs: 20, gap: false },
      "Adequate sampling": { frequency: 3, fs: 20, gap: false },
      "Packet gap": { gap: true },
    },
  },
  selection: {
    title: "Score, align and combine",
    defaults: { scenario: "split" },
    controls: [
      [
        "scenario",
        "Scenario",
        {
          split: "Synthetic opposite polarities",
          noisy: "Synthetic noisy phase",
          blind: "Synthetic amplitude blind spot",
        },
      ],
    ],
    presets: {},
  },
  rate: {
    title: "Fundamental or harmonic?",
    defaults: { bpm: 15, harmonic: 65, noise: 0.25 },
    controls: [
      ["bpm", "Breathing rate", 8, 26, 0.5, "brpm"],
      ["harmonic", "Second harmonic", 0, 120, 5, "%"],
      ["noise", "Noise level", 0, 0.8, 0.05, ""],
    ],
    presets: {
      "Slow harmonic": { bpm: 9, harmonic: 120, noise: 0.25 },
      "Noisy ambiguity": { bpm: 9, harmonic: 120, noise: 0.8 },
      "Clean tone": { harmonic: 0, noise: 0 },
    },
  },
  tracking: {
    title: "Stability versus response delay",
    defaults: { q: 0.02, r: 4, spikes: 15 },
    controls: [
      ["q", "Process variance Q", 0.005, 0.1, 0.005, "(brpm)²/update"],
      ["r", "Measurement variance R", 1, 10, 0.5, "(brpm)²"],
      ["spikes", "Outlier probability", 0, 25, 5, "%"],
    ],
    presets: {
      "No outliers": { spikes: 0 },
      "Frequent outliers": { spikes: 25 },
      "Faster tracker": { q: 0.1, r: 1 },
    },
  },
};
const fmt = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : "unavailable");
export function presentation(name, p, d) {
  const series = (label, x, y) => ({ label, x, y });
  switch (name) {
    case "iq":
      return {
        metrics: {
          "I (real)": fmt(d.i),
          "Q (imaginary)": fmt(d.q),
          Magnitude: fmt(d.amplitude),
        },
        plots: [
          {
            title: "Complex plane (I horizontally, Q vertically)",
            series: [series("Channel vector", [0, d.i], [0, d.q])],
            range: [-2, 2, -2, 2],
          },
        ],
      };
    case "ofdm":
      return {
        metrics: {
          "Relative aggregate power": fmt(d.rssi) + " dB",
          "Reflected-path phase change": fmt(d.reflectionPhase) + " rad",
        },
        plots: [
          {
            title: "Channel magnitude by subcarrier k",
            series: [series("|H|", d.k, d.amplitude)],
          },
          {
            title: "Wrapped channel phase by subcarrier k (rad)",
            series: [series("angle H", d.k, d.phase)],
          },
        ],
      };
    case "fresnel":
      return {
        metrics: {
          "Ground truth": p.rate + " cycles/min",
          "Amplitude dominant harmonic": d.ampHarmonic + " × f",
          "Phase dominant harmonic": d.phaseHarmonic + " × f",
          "Fresnel index": fmt(d.zone),
        },
        plots: [
          {
            title: "I/Q channel trajectory from the same path length",
            series: [series("H = 1 + 0.25 exp(-j phase)", d.real, d.imag)],
            range: [0.7, 1.3, -0.3, 0.3],
          },
          {
            title: "Amplitude variation (time in seconds)",
            series: [
              series("|H| minus mean", d.time, model.center(d.amplitude)),
            ],
          },
          {
            title: "Phase variation (rad; same time and displacement)",
            series: [
              series("angle H minus mean", d.time, model.center(d.phase)),
            ],
          },
        ],
      };
    case "sanitization":
      return {
        metrics: {
          "Noise-free model motion retained": fmt(100 * d.retained, 1) + "%",
          "Cleaned phase error RMS": fmt(d.error, 4) + " rad",
        },
        plots: [
          {
            title: "Selected subcarrier: raw phase (rad; time in seconds)",
            series: [series("Raw", d.time, d.raw)],
          },
          {
            title: "Processed phase and surviving noise-free motion",
            series: [
              series(
                p.apply ? "OLS output" : "Bypassed output",
                d.time,
                d.active,
              ),
              series("Surviving truth after OLS", d.time, d.truth),
            ],
          },
        ],
      };
    case "sampling":
      return {
        metrics: {
          "Nyquist frequency": fmt(d.nyquist) + " Hz",
          "Uniform-sampling alias": fmt(d.alias) + " Hz",
          "Window spacing scale 1/T": fmt(d.spacing, 4) + " Hz",
          "Equivalent rate spacing": fmt(60 * d.spacing) + " cycles/min",
        },
        plots: [
          {
            title: "Source: first two seconds (known continuous model)",
            series: [series("Source", d.sourceTime, d.source)],
          },
          {
            title: p.gap
              ? "Samples: missing time remains a gap"
              : "Samples connected for illustration (time in seconds)",
            series: [series("Samples", d.time, d.values)],
          },
        ],
      };
    case "selection":
      return {
        metrics: {
          "Amplitude weight energy": fmt(100 * d.ampShare, 1) + "%",
          "Phase weight energy": fmt(100 * d.phaseShare, 1) + "%",
          "Weight norm": fmt(Math.hypot(...d.weights), 3),
          "Ground truth": "15 brpm",
        },
        plots: [
          {
            title: "Naive mean of 28 amplitude channels (time in seconds)",
            series: [series("Mean", d.time, d.naive)],
          },
          {
            title:
              "Combined filtered feature (arbitrary units; time in seconds)",
            series: [series("Combined", d.time, d.combined)],
          },
        ],
      };
    case "rate":
      return {
        metrics: {
          "Ground truth": p.bpm + " brpm",
          "Raw spectral peak": fmt(d.rawRate, 1) + " brpm",
          "Guarded peak": fmt(d.guardedRate, 1) + " brpm",
          "YIN variant": fmt(d.yinRate, 1) + " brpm",
          "Fused estimate": fmt(d.fusedRate, 1) + " brpm",
          "Estimator agreement heuristic": fmt(100 * d.agree, 0) + "%",
          "YIN periodicity heuristic": fmt(d.yinConf),
        },
        plots: [
          {
            title: "Hann spectrum (frequency in Hz; power in arbitrary units)",
            series: [series("Power", d.freqs, d.spec)],
          },
          {
            title: "YIN normalized difference (lag in samples)",
            series: [
              series(
                "Difference",
                Array.from(
                  { length: d.maxLag - d.minLag + 1 },
                  (_, i) => d.minLag + i,
                ),
                d.cmndf.slice(d.minLag),
              ),
            ],
          },
        ],
      };
    case "tracking":
      return {
        metrics: {
          "Steady-state gain": fmt(d.gain, 4),
          "Local small-signal time constant": fmt(d.tau, 2) + " s",
          "Clipped Kalman RMSE": fmt(d.plainRmse, 2) + " brpm",
          "Median + clipped Kalman RMSE": fmt(d.medianRmse, 2) + " brpm",
        },
        plots: [
          {
            title: "All 90 updates, 0–26.7 s; rate in brpm",
            series: [
              series("Ground truth", d.time, d.truth),
              series("Clipped Kalman", d.time, d.plain),
              series("Median + clipped Kalman", d.time, d.median),
            ],
          },
        ],
      };
  }
}
export function csvFor(name, p, d) {
  const quote = (s) => '"' + s.replaceAll('"', '""') + '"';
  const view = presentation(name, p, d),
    rows = ["plot,series,x,y"];
  for (const plot of view.plots)
    for (const s of plot.series)
      s.x.forEach((x, i) =>
        rows.push(
          [quote(plot.title), quote(s.label), x, s.y[i] ?? ""].join(","),
        ),
      );
  return (
    "# Synthetic example; parameters: " +
    JSON.stringify(p) +
    "\n" +
    rows.join("\n")
  );
}
function draw(canvas, view) {
  const width = Math.max(
      220,
      canvas.parentElement.clientWidth -
        parseFloat(getComputedStyle(canvas.parentElement).paddingLeft) -
        parseFloat(getComputedStyle(canvas.parentElement).paddingRight),
    ),
    height = view.plots.length * 220,
    dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.height = height + "px";
  const c = canvas.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const dark = document.documentElement.dataset.theme === "dark",
    ink = dark ? "#e2e8f0" : "#172033",
    grid = dark ? "#334155" : "#dce2ea",
    colors = dark
      ? ["#93c5fd", "#fbbf24", "#6ee7b7"]
      : ["#1d4ed8", "#9a5300", "#047857"];
  c.clearRect(0, 0, width, height);
  view.plots.forEach((plot, pi) => {
    const top = pi * 220,
      h = 128,
      y0 = top + 52;
    const w = plot.range ? h : width - 64,
      pad = plot.range ? (width - w) / 2 : 48;
    let xs = plot.series.flatMap((s) => s.x),
      ys = plot.series
        .flatMap((s) => s.y)
        .filter((v) => v !== null && Number.isFinite(v));
    let [xmin, xmax, ymin, ymax] = plot.range || [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
    ];
    if (ymin === ymax) {
      ymin -= 1;
      ymax += 1;
    }
    if (xmin === xmax) xmax = xmin + 1;
    if (!plot.range) {
      const margin = (ymax - ymin) * 0.1;
      ymin -= margin;
      ymax += margin;
    }
    const X = (v) => pad + ((v - xmin) / (xmax - xmin)) * w,
      Y = (v) => y0 + h - ((v - ymin) / (ymax - ymin)) * h;
    c.fillStyle = ink;
    c.font = "12px system-ui";
    const words = plot.title.split(" ");
    let line = "",
      dy = 16;
    for (const word of words) {
      if (c.measureText(line + word).width > width - 24) {
        c.fillText(line, 12, top + dy);
        line = "";
        dy += 14;
      }
      line += word + " ";
    }
    c.fillText(line, 12, top + dy);
    c.font = "10px system-ui";
    c.strokeStyle = grid;
    c.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const y = ymin + ((ymax - ymin) * i) / 2;
      c.beginPath();
      c.moveTo(pad, Y(y));
      c.lineTo(pad + w, Y(y));
      c.stroke();
      c.fillText(fmt(y, 2), Math.max(2, pad - 45), Y(y) + 3);
    }
    c.fillText(fmt(xmin, 2), pad, y0 + h + 14);
    c.fillText(fmt(xmax, 2), pad + w - 30, y0 + h + 14);
    plot.series.forEach((s, j) => {
      c.strokeStyle = colors[j % colors.length];
      c.lineWidth = 1.7;
      c.beginPath();
      let active = false;
      s.x.forEach((x, i) => {
        const y = s.y[i];
        if (y === null || !Number.isFinite(y)) {
          active = false;
          return;
        }
        if (active) c.lineTo(X(x), Y(y));
        else c.moveTo(X(x), Y(y));
        active = true;
      });
      c.stroke();
    });
  });
}
const mounted = [];
export function initSimulations() {
  for (const root of document.querySelectorAll("[data-lab]")) {
    const name = root.dataset.lab,
      config = LABS[name];
    let params = { ...config.defaults },
      data;
    root.innerHTML =
      '<div class="lab-heading"><span class="badge">Synthetic demonstration</span><h4>' +
      config.title +
      '</h4></div><div class="controls"></div><div class="lab-actions"></div><div class="readouts" aria-live="polite"></div><canvas role="img" aria-label="' +
      config.title +
      ' plots"></canvas><div class="plot-legends"></div>';
    const controls = root.querySelector(".controls");
    for (const [key, label, min, max, step, unit] of config.controls) {
      const id = name + "-" + key,
        node = document.createElement("label");
      node.htmlFor = id;
      const isBool = typeof config.defaults[key] === "boolean",
        isSelect = typeof min === "object";
      node.innerHTML =
        "<span>" +
        label +
        (unit ? " (" + unit + ")" : "") +
        "</span> " +
        (isBool
          ? '<input id="' + id + '" type="checkbox">'
          : isSelect
            ? '<select id="' +
              id +
              '">' +
              Object.entries(min)
                .map(([v, l]) => '<option value="' + v + '">' + l + "</option>")
                .join("") +
              "</select>"
            : '<output for="' +
              id +
              '"></output><input id="' +
              id +
              '" type="range" min="' +
              min +
              '" max="' +
              max +
              '" step="' +
              step +
              '">');
      const input = node.querySelector("input,select");
      input.addEventListener(isBool || isSelect ? "change" : "input", () => {
        params[key] = isBool
          ? input.checked
          : isSelect
            ? input.value
            : Number(input.value);
        render();
      });
      controls.append(node);
    }
    const button = (label, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.addEventListener("click", fn);
      root.querySelector(".lab-actions").append(b);
    };
    for (const [label, values] of Object.entries(config.presets))
      button(label, () => {
        params = { ...config.defaults, ...values };
        render();
      });
    button("Reset", () => {
      params = { ...config.defaults };
      render();
    });
    button("Download synthetic CSV", () => {
      const url = URL.createObjectURL(
        new Blob([csvFor(name, params, data)], { type: "text/csv" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = name + "-synthetic.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    function render() {
      for (const [key] of config.controls) {
        const input = root.querySelector("#" + name + "-" + key);
        if (typeof params[key] === "boolean") input.checked = params[key];
        else input.value = params[key];
        const output = input.parentElement.querySelector("output");
        if (output) output.value = params[key];
      }
      data = model[name](params);
      const view = presentation(name, params, data);
      root.querySelector(".readouts").innerHTML = Object.entries(view.metrics)
        .map(
          ([k, v]) =>
            "<div><span>" + k + "</span><strong>" + v + "</strong></div>",
        )
        .join("");
      root.querySelector(".plot-legends").innerHTML = view.plots
        .map(
          (plot) =>
            "<p><strong>" +
            plot.title +
            ":</strong> " +
            plot.series
              .map((s, i) => ["Blue: ", "Amber: ", "Green: "][i] + s.label)
              .join("; ") +
            ".</p>",
        )
        .join("");
      draw(root.querySelector("canvas"), view);
    }
    render();
    mounted.push(render);
  }
  let timer;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(redrawAllSimulations, 100);
  });
}
export function redrawAllSimulations() {
  mounted.forEach((fn) => fn());
}
