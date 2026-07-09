/* ============================================================
 * kiwix-dark  v0.2  -  server-side dark mode for kiwix-serve
 * https://github.com/Heretikio/kiwix-dark   (GPL-3.0-or-later)
 *
 * Vanilla IIFE, no dependencies. Injected (via reverse-proxy
 * sub_filter / replace-response) into every text/html page that
 * kiwix-serve emits, INCLUDING the same-origin ZIM content that
 * loads inside #content_iframe.
 *
 * How it works:
 *   - A user preference lives in localStorage['kiwix-theme'] and is
 *     one of: 'auto' | 'light' | 'dark'  (default 'auto').
 *   - The EFFECTIVE theme is resolved here (auto follows the OS via
 *     matchMedia) and stamped on <html> as data-kiwix-theme, which
 *     the gated stylesheet keys off. No prefers-color-scheme media
 *     query lives in the CSS; this script is the single resolver.
 *   - This file runs in BOTH the top page and the content iframe.
 *     Each document self-applies the theme on its own load, so the
 *     initial paint is correct with no flash and no cross-frame
 *     messaging is needed just to render.
 *   - Only the TOP window builds the toggle button; clicking it
 *     cycles auto -> dark -> light, persists the choice, and live-
 *     updates its own label, the top document, and the iframe doc.
 * ============================================================ */
(function () {
  "use strict";

  var STORAGE_KEY = "kiwix-theme";
  var ATTR = "data-kiwix-theme";
  var MODES = ["auto", "dark", "light"]; // toggle cycle order
  var LABELS = { auto: "Auto", dark: "Dark", light: "Light" };
  var mql =
    window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");

  function readMode() {
    try {
      var m = window.localStorage.getItem(STORAGE_KEY);
      if (m === "auto" || m === "light" || m === "dark") return m;
    } catch (e) {}
    return "auto";
  }

  function writeMode(mode) {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch (e) {}
  }

  function osPrefersDark() {
    return !!(mql && mql.matches);
  }

  function effective(mode) {
    if (mode === "auto") return osPrefersDark() ? "dark" : "light";
    return mode;
  }

  // Stamp the resolved theme on a given document's <html>.
  function applyTo(doc, mode) {
    if (!doc || !doc.documentElement) return;
    doc.documentElement.setAttribute(ATTR, effective(mode));
  }

  // The content iframe's document, when reachable (same-origin only).
  function iframeDoc() {
    var f = document.getElementById("content_iframe");
    if (!f) return null;
    try {
      return f.contentDocument || (f.contentWindow && f.contentWindow.document);
    } catch (e) {
      return null; // cross-origin; it self-applies via its own copy anyway
    }
  }

  // --- Initial paint: every frame stamps its OWN document immediately. ---
  applyTo(document, readMode());

  // Everything below is TOP-window only: the toggle button + listeners.
  if (window.self !== window.top) return;

  function buttonLabel(mode) {
    return "Theme: " + (LABELS[mode] || "Auto");
  }

  function apply(mode) {
    applyTo(document, mode); // top document
    var idoc = iframeDoc();
    if (idoc) applyTo(idoc, mode); // live-update the ZIM content
  }

  function mountToggle() {
    if (document.getElementById("kiwix-theme-toggle")) return;
    var host =
      document.getElementById("kiwixtoolbar") ||
      document.querySelector(".kiwixNav") ||
      document.body;
    if (!host) return;

    var mode = readMode();
    var btn = document.createElement("button");
    btn.id = "kiwix-theme-toggle";
    btn.type = "button";
    btn.setAttribute("aria-label", "Toggle color theme");
    btn.title = "Cycle theme: Auto / Dark / Light";
    btn.textContent = buttonLabel(mode);

    btn.addEventListener("click", function () {
      var cur = readMode();
      var next = MODES[(MODES.indexOf(cur) + 1) % MODES.length];
      writeMode(next);
      btn.textContent = buttonLabel(next);
      apply(next);
    });

    host.appendChild(btn);
  }

  function init() {
    apply(readMode()); // ensure iframe (if already present) matches too
    mountToggle();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // Re-apply when the OS scheme flips, but only while in 'auto'.
  if (mql) {
    var onOsChange = function () {
      if (readMode() === "auto") apply("auto");
    };
    if (mql.addEventListener) mql.addEventListener("change", onOsChange);
    else if (mql.addListener) mql.addListener(onOsChange); // older Safari
  }

  // Keep the content iframe in sync when it navigates to a new page.
  // (Its own injected copy also self-applies, so this is belt-and-braces.)
  var frame = document.getElementById("content_iframe");
  if (frame) {
    frame.addEventListener("load", function () {
      var idoc = iframeDoc();
      if (idoc) applyTo(idoc, readMode());
    });
  }
})();
