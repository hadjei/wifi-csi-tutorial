import { readFileSync, writeFileSync } from "node:fs";
import { chapters, parts, glossary } from "../content/chapters.js";
const resources = JSON.parse(
  readFileSync(new URL("../content/resources.json", import.meta.url), "utf8"),
);
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const toc = parts
  .map(
    ([id, title, start, end]) =>
      `<div><a class="part-link" href="#${id}">${title}</a><ol start="${start + 1}">${chapters
        .slice(start, end)
        .map((c) => `<li><a href="#${c.id}">${esc(c.title)}</a></li>`)
        .join("\n")}</ol></div>`,
  )
  .join("\n");
const body = chapters
  .map((c, i) => {
    const part = parts.find((p) => p[2] === i);
    return `${part ? `<div class="part-title" id="${part[0]}">${part[1]}</div>` : ""}
<article class="chapter" id="${c.id}" aria-labelledby="title-${c.id}">
<p class="eyebrow">Chapter ${i + 1} of ${chapters.length}</p><h2 id="title-${c.id}">${esc(c.title)}</h2>
<p class="question">${esc(c.question)}</p>
${c.body}
<aside class="example"><h3>Work through an example</h3><p>${c.example}</p></aside>
<details class="technical"><summary>Equations and implementation details</summary><div>${c.math}${c.hardware ? resources.hardware : ""}</div></details>
${c.lab ? `<section class="lab" data-lab="${c.lab}" aria-label="Interactive ${c.lab} example"><p>Enable JavaScript to explore this synthetic example.</p></section>` : ""}
<aside class="limits"><h3>What this does not establish</h3><p>${c.limit}</p></aside>
<details class="checkpoint"><summary>Check your understanding</summary><p>${c.quiz}</p><details><summary>Reveal a suggested answer</summary><p>${c.answer}</p></details></details>
<a class="next" href="#${chapters[i + 1]?.id || "glossary"}">Next: ${esc(chapters[i + 1]?.title || "Glossary")} →</a>
</article>`;
  })
  .join("\n");
const html = `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Wi-Fi CSI: From Waves to Sensing</title><meta name="description" content="Learn Wi-Fi channel state information through 14 chapters, worked examples and eight interactive simulations, from I/Q and propagation to respiration and validation.">
<link rel="stylesheet" href="css/styles.css"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script><script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script><script type="module" src="js/main.js"></script></head>
<body id="top"><a class="skip" href="#sensing">Skip to the tutorial</a><div id="readProgress" aria-hidden="true"></div>
<header><a class="brand" href="#top">Wi-Fi CSI <span>Learning guide</span></a><nav aria-label="Quick navigation"><a href="#contents">Contents</a><a href="#glossary">Glossary</a><a href="#references">Sources</a><button id="themeToggle" type="button">Dark theme</button></nav></header>
<section class="hero"><p class="eyebrow">14 chapters · 8 interactive labs · From intuition to implementation</p><h1>From radio waves<br>to wireless sensing.</h1><p class="lede">Understand what Wi-Fi CSI measures, how motion changes it, and how to build and evaluate a sensing pipeline.</p><a class="primary" href="#sensing">Start with the basics →</a>
<div class="paths"><div><h2>New to CSI?</h2><p>Read the explanations and examples in order. Try a lab, predict the result, and answer the checkpoint. Basic algebra is enough to begin.</p></div><div><h2>Building a system?</h2><p>Open the equation panels. Focus on <a href="#ch3-sanitize">calibration</a>, <a href="#sampling">sampling</a>, <a href="#ch7-esp32">acquisition</a> and <a href="#ch8-validation">validation</a>. Use the glossary when a term is unfamiliar.</p></div></div>
<p class="scope">All browser labs use synthetic signals. Their ground truth is known by construction; their scores are not clinical evidence or calibrated probabilities. Hardware-specific notes identify the companion firmware version.</p></section>
<div class="layout"><aside class="contents" id="contents"><h2>Learning path</h2><nav aria-label="Chapters">${toc}</nav></aside><main>${body}
<section id="glossary" class="chapter"><p class="eyebrow">Keep this nearby</p><h2>Glossary</h2><dl>${Object.entries(
  glossary,
)
  .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)
  .join("\n")}</dl></section>
<section id="references" class="chapter"><p class="eyebrow">Go deeper</p><h2>Sources and further reading</h2><p>Research papers establish results under their own experimental conditions. They do not validate the synthetic examples on this page.</p>${resources.references}</section></main></div>
<footer><a href="#top">Back to top ↑</a><p>Wi-Fi CSI learning guide · <a href="https://github.com/hadjei/wifi-csi-tutorial">Source and reproducibility instructions</a></p></footer></body></html>\n`;
writeFileSync(new URL("../index.html", import.meta.url), html);
console.log(
  `Built ${chapters.length} chapters and ${chapters.filter((c) => c.lab).length} labs.`,
);
