/* ============================================================
   v5 prototype picker — harness chrome, not part of the design.
   A small dark pill at the top centre, just under the header:
     0 Base · 1 Pregunta · 2 Instagram · 3 Cuaderno
   The current prototype is highlighted (from the URL), keys 0–3
   switch, × hides the pill for this browser session (the keys keep
   working). On phones it shows the digits only.
   Self-contained (injects its own CSS, styled after the shared
   prototype picker: dark glass, system font, not themed). Remove it
   by deleting its one <script> tag.
   ============================================================ */
(() => {
  "use strict";

  const ITEMS = [
    { key: "0", name: "Base", dir: "base" },
    { key: "1", name: "Pregunta", dir: "pregunta" },
    { key: "2", name: "Instagram", dir: "stories" },
    { key: "3", name: "Cuaderno", dir: "cuaderno" },
  ];
  const HIDDEN_KEY = "br-v5-picker-hidden";

  const match = location.pathname.match(/\/(base|pregunta|stories|cuaderno)\/(?:index\.html)?$/);
  const current = match ? match[1] : "";
  // opened straight from the disk, a folder link would show a file listing
  const href = (dir) => "../" + dir + "/" + (location.protocol === "file:" ? "index.html" : "");
  const go = (dir) => { if (dir !== current) location.href = href(dir); };

  const storage = (() => { try { return window.sessionStorage; } catch (e) { return null; } })();
  const isHidden = () => { try { return !!storage && storage.getItem(HIDDEN_KEY) === "1"; } catch (e) { return false; } };

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    const t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    const item = ITEMS.find((it) => it.key === e.key);
    if (item) go(item.dir);
  });

  if (isHidden()) return;

  const css = `
.br-picker {
  position: fixed; top: calc(var(--head, 64px) + 8px); left: 50%; transform: translateX(-50%);
  z-index: 2147483647;
  display: flex; align-items: center; gap: 2px; height: 30px; padding: 3px;
  border-radius: 999px;
  background: rgba(10, 10, 10, 0.82);
  -webkit-backdrop-filter: blur(12px) saturate(1.4); backdrop-filter: blur(12px) saturate(1.4);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08) inset, 0 8px 24px rgba(0, 0, 0, 0.24), 0 2px 6px rgba(0, 0, 0, 0.12);
  font: 400 13px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  -webkit-font-smoothing: antialiased;
  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.br-picker .br-picker-item {
  position: relative; display: flex; align-items: center; gap: 5px;
  height: 24px; padding: 0 10px; margin: 0;
  border: 0; border-radius: 999px; background: transparent;
  color: rgba(255, 255, 255, 0.55); font: inherit; text-decoration: none; cursor: pointer;
  touch-action: manipulation;
  transition: color 150ms ease-out, background-color 150ms ease-out, transform 160ms cubic-bezier(0.23, 1, 0.32, 1);
}
.br-picker .br-picker-item[data-active] { color: #fff; background: rgba(255, 255, 255, 0.12); }
.br-picker .br-picker-k { font-variant-numeric: tabular-nums; }
.br-picker .br-picker-item:not([data-active]) .br-picker-k { opacity: 0.7; }
@media (hover: hover) and (pointer: fine) {
  .br-picker .br-picker-item:hover { color: rgba(255, 255, 255, 0.85); }
}
.br-picker .br-picker-item:active { transform: scale(0.97); }
.br-picker .br-picker-item:focus-visible { outline: 2px solid rgba(255, 255, 255, 0.4); outline-offset: 2px; border-radius: 999px; }
.br-picker .br-picker-div { width: 1px; height: 14px; margin: 0 2px; background: rgba(255, 255, 255, 0.12); }
.br-picker .br-picker-x { padding: 0 8px; font-size: 15px; }
@media (max-width: 719.98px) {
  .br-picker .br-picker-name { display: none; }
  .br-picker .br-picker-item { padding: 0 9px; }
}`;

  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const nav = document.createElement("nav");
  nav.className = "br-picker";
  nav.setAttribute("aria-label", "Prototipos");
  ITEMS.forEach((it) => {
    const a = document.createElement("a");
    a.className = "br-picker-item";
    a.href = href(it.dir);
    a.title = it.key + " · " + it.name;
    a.innerHTML = `<span class="br-picker-k">${it.key}</span><span class="br-picker-name">${it.name}</span>`;
    if (it.dir === current) {
      a.setAttribute("data-active", "");
      a.setAttribute("aria-current", "page");
    }
    nav.appendChild(a);
  });
  const div = document.createElement("span");
  div.className = "br-picker-div";
  div.setAttribute("aria-hidden", "true");
  nav.appendChild(div);
  const close = document.createElement("button");
  close.type = "button";
  close.className = "br-picker-item br-picker-x";
  close.setAttribute("aria-label", "Ocultar el selector de prototipos");
  close.textContent = "×";
  close.addEventListener("click", () => {
    try { if (storage) storage.setItem(HIDDEN_KEY, "1"); } catch (e) { /* private mode: hide for this page only */ }
    nav.remove();
  });
  nav.appendChild(close);
  document.body.appendChild(nav);
})();
