import { initSimulations, redrawAllSimulations } from "./simulations.js";

function initTheme() {
  let saved;
  try {
    saved = localStorage.getItem("csi-theme");
  } catch {}
  const initial = saved === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", initial);

  const btn = document.getElementById("themeToggle");
  const sunIcon = document.getElementById("iconSun");
  const moonIcon = document.getElementById("iconMoon");

  const syncIcons = (theme) => {
    btn.textContent = theme === "dark" ? "Light theme" : "Dark theme";
    if (!sunIcon || !moonIcon) return;
    sunIcon.style.display = theme === "dark" ? "block" : "none";
    moonIcon.style.display = theme === "dark" ? "none" : "block";
  };
  syncIcons(initial);

  if (btn) {
    btn.addEventListener("click", () => {
      const cur =
        document.documentElement.getAttribute("data-theme") || "light";
      const next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem("csi-theme", next);
      } catch {}
      syncIcons(next);
      redrawAllSimulations();
    });
  }
}

function initReadingProgress() {
  const bar = document.getElementById("readProgress");
  if (!bar) return;

  const update = () => {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight =
      document.documentElement.scrollHeight - window.innerHeight;
    const pct =
      docHeight > 0
        ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100))
        : 0;
    bar.style.width = `${pct.toFixed(1)}%`;
  };

  window.addEventListener("scroll", update, { passive: true });
  update();
}

function initTocScrollSpy() {
  const links = Array.from(document.querySelectorAll(".contents ol a"));
  if (!links.length) return;

  const map = new Map();
  links.forEach((a) => {
    const id = a.getAttribute("href")?.slice(1);
    const el = id ? document.getElementById(id) : null;
    if (el) map.set(el, a);
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          links.forEach((l) => l.classList.remove("active"));
          const activeLink = map.get(entry.target);
          if (activeLink) activeLink.classList.add("active");
        }
      }
    },
    { rootMargin: "-20% 0px -68% 0px", threshold: 0.01 },
  );

  map.forEach((_, section) => observer.observe(section));
}

function initCopyButtons() {
  document.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const card = btn.closest(".code-card");
      const code = card?.querySelector("pre code")?.textContent || "";
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        const orig = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => {
          btn.textContent = orig;
        }, 1400);
      } catch {
        btn.textContent = "Copy failed";
      }
    });
  });
}

function initMath() {
  if (typeof window.renderMathInElement === "function") {
    window.renderMathInElement(document.body, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
      ],
      throwOnError: false,
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initReadingProgress();
  initTocScrollSpy();
  initCopyButtons();
  initMath();
  initSimulations();
});

const aliases = {
  "#ch6-tracking": "#respiration",
  "#ch4-conditioning": "#ch5-conditioning",
  "#ch5-estimation": "#ch6-estimation",
};
function restoreAnchor() {
  const target = aliases[location.hash];
  if (target) {
    history.replaceState(null, "", target);
    document.querySelector(target)?.scrollIntoView();
  }
}
window.addEventListener("hashchange", restoreAnchor);
window.addEventListener("load", restoreAnchor);
