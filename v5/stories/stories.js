/* ============================================================
   Instituto Británico de Rivera — landing v5 · prototype 2
   "Como en Instagram" (loads after ../base.js, before ../picker.js)

   html.st
     Added first thing, and only when base.js is up (.ready, window.BR)
     and the browser has <dialog>. stories.css keys every state that
     needs this file off it. If setup throws, .st is taken off again
     and the page falls back to the base page with a plain WhatsApp bar.

   1 SHEETS     one component (makeSheet), used for the menu and for
                "¿Para quién es?": the open/close motion, and dragging
                the head down to dismiss (phones and tablets)
   2 ASK        every generic WhatsApp call to action (data-wa="general"
                without data-direct) opens the ask sheet; its "Abrir
                WhatsApp" link is recomposed on every change, and a course
                picked on the page (br:course) is preselected
   3 HEADER     phones and tablets: slides away on the way down, back on
                the way up; the sticky course switch follows it (FLIP);
                in-page jumps land under whichever state it will be in
   4 THUMB BAR  the WhatsApp slot grows in once the hero's button has
                gone by, and retires over the course cards and at Contacto
   5 STORIES    progress lines for the Cursos row and for Vida; Vida's
                tap zones and arrow keys
   ============================================================ */
(() => {
  "use strict";

  const root = document.documentElement;
  const BR = window.BR;
  const hasDialog = typeof HTMLDialogElement === "function" && typeof HTMLDialogElement.prototype.showModal === "function";
  if (!root.classList.contains("ready") || !BR || typeof BR.wa !== "function" || !BR.msg || !hasDialog) return;
  root.classList.add("st");

  const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");
  const reduce = () => reduceMq.matches;   // read live
  const onMq = (mq, fn) => (mq.addEventListener ? mq.addEventListener("change", fn) : mq.addListener(fn));
  const narrowMq = matchMedia("(max-width: 1023.98px)");   // thumb bar, hiding header, sheets from the bottom
  const phoneMq = matchMedia("(max-width: 719.98px)");     // story hero, card rows
  const deskMq = matchMedia("(min-width: 1024px)");         // the ask sheet is a centred modal there
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const plainClick = (e) => !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

  try {
    /* ============================================================
       1 · SHEETS
       Motion lives in stories.css (block 1). Here: the state classes,
       close() on transitionend (with a timer behind it), and the drag.
       Drag rules (Vaul's): only from the head (touch-action: none there;
       the list scrolls natively); direction locked after 10px; the
       transform written straight onto the panel on every move, no
       transition; above the resting place it is rubber-banded; the
       scrim's opacity follows the position. On release it dismisses
       past 40% of the sheet's height or faster than 0.5px/ms, otherwise
       it snaps back in 250ms on the same curve. A sheet on its way out
       can be caught and dragged back.
       ============================================================ */
    const STARTING_STYLE = "CSSStartingStyleRule" in window;
    const DISMISS_AT = 0.4;     // of the sheet's height
    const FLICK = 0.5;          // px/ms
    const LOCK_PX = 10;         // movement before the direction is decided
    const RUBBER = 0.55;
    const sheets = [];
    const anyOpen = () => sheets.some((s) => s.isOpen);
    const syncLock = () => root.classList.toggle("sheet-open", anyOpen());   // for browsers without :has()

    const rubber = (o, d) => (o * d * RUBBER) / (d + RUBBER * Math.abs(o));
    // finger speed over the last ~100ms of samples, px/ms (down is positive)
    function velocity(samples, now) {
      const last = samples[samples.length - 1];
      if (!last || now - last.t > 90) return 0;   // the finger had stopped before letting go
      let first = samples[0];
      for (let i = 0; i < samples.length; i++) {
        if (last.t - samples[i].t <= 100) { first = samples[i]; break; }
      }
      const dt = last.t - first.t;
      return dt > 0 ? (last.y - first.y) / dt : 0;
    }

    function makeSheet(dialog) {
      const panel = $(".sheet-panel", dialog);
      const scrim = $(".sheet-scrim", dialog);
      const grab = $("[data-sheet-grab]", dialog);
      let opener = null;      // focus goes back here on close
      let closing = false;
      let after = null;       // run once the sheet is closed
      let focusBack = true;
      let endTimer = 0;
      let onEnd = null;
      let drag = null;

      const clearInline = () => { panel.style.transform = ""; scrim.style.opacity = ""; };
      // what the panel leaves with: a slide on phones and tablets, a fade on desktop or with reduced motion
      const exitProp = () => (deskMq.matches || reduce() ? "opacity" : "transform");
      const stopWaiting = () => {
        clearTimeout(endTimer);
        if (onEnd) panel.removeEventListener("transitionend", onEnd);
        onEnd = null;
      };
      const finish = () => { stopWaiting(); if (dialog.open) dialog.close(); };
      // where the panel is on screen right now (mid-transition included)
      const currentY = () => {
        const t = getComputedStyle(panel).transform;
        if (!t || t === "none") return 0;
        try { return new DOMMatrixReadOnly(t).m42; } catch (err) { return 0; }
      };
      const place = (off, h) => {
        panel.style.transform = "translate3d(0," + off.toFixed(1) + "px,0)";
        scrim.style.opacity = String(clamp(1 - off / h, 0, 1));
      };

      const api = {
        get isOpen() { return dialog.open; },
        open(from) {
          if (dialog.open) return;
          opener = from || document.activeElement;
          closing = false; after = null; focusBack = true; drag = null;
          stopWaiting(); clearInline();
          dialog.classList.remove("is-closing", "is-dragging", "is-settling");
          if (!STARTING_STYLE) dialog.classList.add("is-entering");
          dialog.showModal();   // focus moves to the first control in the sheet
          if (!STARTING_STYLE) { void panel.offsetHeight; dialog.classList.remove("is-entering"); }
          syncLock();
          if (opener && opener.hasAttribute && opener.hasAttribute("aria-expanded")) opener.setAttribute("aria-expanded", "true");
        },
        /* opts: after (fn, once closed), focus (false: don't send focus back
           to the opener), instant (no motion) */
        close(opts) {
          const o = opts || {};
          if (!dialog.open) return;
          if ("after" in o) after = o.after;
          if ("focus" in o) focusBack = o.focus;
          if (o.instant) { finish(); return; }
          if (closing) return;
          closing = true;
          drag = null;   // closed mid-drag (Escape, a link): the finger lets go of it
          const prop = exitProp();
          // it leaves from wherever it is (mid-drag included); a reduced-motion
          // fade keeps the dragged position
          if (prop === "transform") panel.style.transform = "";
          scrim.style.opacity = "";
          dialog.classList.remove("is-dragging", "is-settling");
          dialog.classList.add("is-closing");
          onEnd = (e) => { if (e.target === panel && e.propertyName === prop) finish(); };
          panel.addEventListener("transitionend", onEnd);
          endTimer = setTimeout(finish, 450);
        },
      };

      dialog.addEventListener("close", () => {
        stopWaiting();
        closing = false; drag = null;
        dialog.classList.remove("is-closing", "is-dragging", "is-settling", "is-entering");
        clearInline();
        syncLock();
        const from = opener;
        opener = null;
        if (from && from.hasAttribute && from.hasAttribute("aria-expanded")) from.setAttribute("aria-expanded", "false");
        if (focusBack && from && from.isConnected && typeof from.focus === "function") from.focus({ preventScroll: true });
        const fn = after;
        after = null;
        if (fn) fn();
      });
      // Escape and Android's back gesture: animate out instead of vanishing.
      // (If the browser refuses the preventDefault, the dialog just closes
      // and the close handler above tidies up.)
      dialog.addEventListener("cancel", (e) => { e.preventDefault(); api.close(); });
      $$("[data-sheet-close]", dialog).forEach((el) => el.addEventListener("click", () => api.close()));

      /* ---------- drag to dismiss ---------- */
      function settle() {
        let t = 0;
        const done = (e) => {
          if (e && e.target !== panel) return;
          panel.removeEventListener("transitionend", done);
          clearTimeout(t);
          dialog.classList.remove("is-settling");
        };
        dialog.classList.remove("is-dragging");
        dialog.classList.add("is-settling");
        clearInline();   // back to rest, from where the finger left it
        panel.addEventListener("transitionend", done);
        t = setTimeout(done, 320);
      }
      function release(e, cancelled) {
        const d = drag;
        drag = null;
        if (!d || !dialog.classList.contains("is-dragging")) return;   // never moved: it was a tap
        try { if (grab.hasPointerCapture(d.id)) grab.releasePointerCapture(d.id); } catch (err) { /* already gone */ }
        const v = velocity(d.samples, e.timeStamp);
        if (!cancelled && (d.off > d.h * DISMISS_AT || v > FLICK)) api.close();
        else settle();
      }
      if (grab) {
        grab.addEventListener("pointerdown", (e) => {
          // one finger only; no drag on desktop; controls in the head stay controls
          if (drag || !e.isPrimary || !narrowMq.matches || !dialog.open) return;
          if (e.pointerType === "mouse" && e.button !== 0) return;
          if (e.target.closest("button, a, input, label")) return;
          const h = panel.offsetHeight || 1;
          let y = 0;
          if (closing) {
            // caught on its way out: hold it right there; the release decides again
            y = currentY();
            stopWaiting();
            closing = false; after = null; focusBack = true;
            dialog.classList.remove("is-closing");
            dialog.classList.add("is-dragging");
            place(y, h);
          }
          drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, h, base: y, off: y, locked: false, samples: [] };
        });
        // moves and the release are read on the window: before the direction is
        // locked there is no capture yet, and a mouse can leave the head
        addEventListener("pointermove", (e) => {
          const d = drag;
          if (!d || e.pointerId !== d.id) return;
          if (!d.locked) {
            const dx = e.clientX - d.x0;
            const dy0 = e.clientY - d.y0;
            if (Math.max(Math.abs(dx), Math.abs(dy0)) < LOCK_PX) return;
            if (Math.abs(dx) > Math.abs(dy0)) { release(e, true); return; }   // sideways: not ours
            d.locked = true;
            d.y0 = e.clientY;          // track from here, so the sheet doesn't jump the 10px
            d.base = currentY();       // and from where it is (it may still be rising)
            dialog.classList.remove("is-settling");
            dialog.classList.add("is-dragging");
            try { grab.setPointerCapture(e.pointerId); } catch (err) { /* pointer already up */ }
          }
          let off = d.base + (e.clientY - d.y0);
          if (off < 0) off = rubber(off, d.h);   // past the top: resistance, not a wall
          d.off = off;
          place(off, d.h);
          d.samples.push({ t: e.timeStamp, y: e.clientY });
          if (d.samples.length > 6) d.samples.shift();
        });
        const end = (e) => { if (drag && e.pointerId === drag.id) release(e, e.type !== "pointerup"); };
        addEventListener("pointerup", end);
        addEventListener("pointercancel", end);
        grab.addEventListener("lostpointercapture", end);
      }

      sheets.push(api);
      return api;
    }

    const menuDialog = document.getElementById("menuSheet");
    const askDialog = document.getElementById("askSheet");
    const menu = menuDialog ? makeSheet(menuDialog) : null;
    const ask = askDialog ? makeSheet(askDialog) : null;

    /* ============================================================
       3 · HEADER (declared before the menu, which jumps with goTo)
       ============================================================ */
    const header = document.getElementById("top");
    const lvf = document.getElementById("lvf");
    let up = false;
    let flipT = 0;

    // The course switch sticks at top: 64px under the header, or at 0 once the
    // header has gone (stories.css). When it is stuck and the header moves, it
    // jumps to its new place and is slid there from where it was (FLIP), in
    // step with the header: 200ms away, 300ms back.
    function setUp(v) {
      if (v === up || !header) return;
      const flip = !!lvf && lvf.classList.contains("is-stuck") && !reduce();
      let before = 0;
      if (flip) {
        before = lvf.getBoundingClientRect().top;   // on screen now, a slide in flight included
        clearTimeout(flipT);
        lvf.style.transition = "none";
        lvf.style.transform = "";
      }
      up = v;
      root.classList.toggle("hdr-up", v);
      if (!flip) return;
      const d = before - lvf.getBoundingClientRect().top;
      if (Math.abs(d) < 0.5) { lvf.style.transition = ""; return; }
      lvf.style.transform = "translate3d(0," + d.toFixed(1) + "px,0)";
      void lvf.offsetWidth;
      lvf.style.transition = "transform " + (v ? 200 : 300) + "ms var(--ease-out)";
      lvf.style.transform = "";
      flipT = setTimeout(() => { lvf.style.transition = ""; }, 400);
    }

    // While the page is being moved for the visitor (a jump, the course switch),
    // the header holds its state until the scrolling has settled.
    let locked = false;
    let lockT = 0;
    let lockMax = 0;
    let lastY = scrollY;
    let acc = 0;
    function unlock() { locked = false; clearTimeout(lockT); clearTimeout(lockMax); lastY = scrollY; acc = 0; }
    function lock() {
      locked = true;
      clearTimeout(lockT); clearTimeout(lockMax);
      lockT = setTimeout(unlock, 400);      // no scroll at all (already in place)
      lockMax = setTimeout(unlock, 1600);   // a smooth scroll that never reports its end
    }
    const nearTop = () => (header ? header.offsetHeight : 64) * 2;

    const HIDE_AFTER = 12;   // px of steady downward scroll before it goes
    const SHOW_AFTER = 8;    // px back up before it returns
    let ticking = false;
    function frame() {
      ticking = false;
      const y = scrollY;
      const dy = y - lastY;
      lastY = y;
      if (!narrowMq.matches) { setUp(false); return; }
      if (locked || anyOpen()) return;   // never hidden while a sheet is open
      if (y <= nearTop()) { acc = 0; setUp(false); return; }
      if (y > document.documentElement.scrollHeight - innerHeight) return;   // the bounce at the end
      acc = (dy > 0) === (acc > 0) ? acc + dy : dy;
      if (acc > HIDE_AFTER) setUp(true);
      else if (acc < -SHOW_AFTER) setUp(false);
    }
    addEventListener("scroll", () => {
      if (locked) { clearTimeout(lockT); lockT = setTimeout(unlock, 160); }
      if (!ticking) { ticking = true; requestAnimationFrame(frame); }
    }, { passive: true });
    onMq(narrowMq, () => { if (!narrowMq.matches) setUp(false); });
    if (header) header.addEventListener("focusin", () => setUp(false));   // keyboard focus brings it back

    // The course switch and the cards' level bars scroll to a level (base.js):
    // the header stays put for that, so the switch lands where base.js expects it.
    document.addEventListener("click", (e) => {
      if (narrowMq.matches && e.target.closest && e.target.closest(".lvf-btns button, .lvscale[data-course]")) { setUp(false); lock(); }
    }, true);

    /* In-page jumps on phones and tablets: decide first whether the header
       will be there when we land (down: gone; up: back), then land the
       section 12px under it. Focus follows, as it would after a link. */
    function goTo(target) {
      const y = target.getBoundingClientRect().top + scrollY;
      const hide = y > scrollY + 1 && y > nearTop();
      setUp(hide);
      lock();
      const off = (hide || !header ? 0 : header.offsetHeight) + 12;
      scrollTo({ top: Math.max(0, y - off), behavior: reduce() ? "instant" : "smooth" });
      // the address follows without stacking history entries (Instagram's back
      // button should leave the page, not walk back through its sections)
      if (target.id && location.hash !== "#" + target.id) {
        try { history.replaceState(history.state, "", "#" + target.id); } catch (err) { /* sandboxed */ }
      }
      if (!target.hasAttribute("tabindex")) { target.setAttribute("tabindex", "-1"); target.setAttribute("data-goto", ""); }
      target.focus({ preventScroll: true });
    }
    document.addEventListener("click", (e) => {
      if (!plainClick(e) || !narrowMq.matches) return;
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || a.matches(".skip") || a.closest("dialog")) return;
      let id = "";
      try { id = decodeURIComponent(a.getAttribute("href").slice(1)); } catch (err) { return; }
      const t = id && document.getElementById(id);
      if (!t) return;
      e.preventDefault();
      goTo(t);
    });

    /* ---------- the menu sheet ---------- */
    const menuOpen = document.getElementById("menuOpen");
    if (menu && menuOpen) {
      menuOpen.addEventListener("click", () => menu.open(menuOpen));
      // an entry closes the sheet, then the page goes there (focus with it)
      $$('.sh-nav a[href^="#"]', menuDialog).forEach((a) => a.addEventListener("click", (e) => {
        const t = document.getElementById(a.getAttribute("href").slice(1));
        if (!t || !plainClick(e)) return;
        e.preventDefault();
        menu.close({ focus: false, after: () => requestAnimationFrame(() => goTo(t)) });
      }));
      onMq(deskMq, () => { if (deskMq.matches) menu.close({ instant: true }); });
    }

    /* ============================================================
       2 · ASK — "¿Para quién es?" before WhatsApp
       ============================================================ */
    const askForm = document.getElementById("askForm");
    const askGo = document.getElementById("askGo");
    if (ask && askForm && askGo) {
      const WHO = {
        kids: "Hola, quiero información sobre Kids para mi hija/o.",
        teens: "Hola, quiero información sobre Teens para mi hija/o.",
        adults: BR.msg.adults,
        business: BR.msg.business,
      };
      const SEDE = {
        central: "Me queda mejor la Casa Central.",
        cuaro: "Me queda mejor la Sede Cuaró.",
        any: "Me queda bien cualquiera de las dos sedes.",
      };
      const picked = (name) => {
        const r = askForm.querySelector('input[name="' + name + '"]:checked');
        return r ? r.value : "";
      };
      const compose = () => {
        const who = WHO[picked("who")] || BR.msg.general;
        const sede = SEDE[picked("sede")];
        askGo.href = BR.wa(sede ? who + " " + sede : who);
      };
      askForm.addEventListener("change", compose);
      askForm.addEventListener("submit", (e) => e.preventDefault());
      compose();

      // A course chosen on the page (the Niveles switch, a card's level bar) is
      // preselected. base.js's start-up event fires before this file runs, so
      // only real choices arrive here. Cambridge has no row of its own.
      const FROM_COURSE = { kids: "kids", teens: "teens", adults: "adults" };
      document.addEventListener("br:course", (e) => {
        const key = e.detail && FROM_COURSE[e.detail.key];
        const r = key && askForm.querySelector('input[name="who"][value="' + key + '"]');
        if (r && !ask.isOpen) { r.checked = true; compose(); }
      });
    }

    // Every generic WhatsApp call to action asks first; course-specific ones
    // (and anything marked data-direct) go straight to WhatsApp. A WhatsApp
    // link followed from inside a sheet puts the sheets away behind it.
    document.addEventListener("click", (e) => {
      if (!plainClick(e)) return;
      const a = e.target.closest && e.target.closest("a[data-wa]");
      if (!a) return;
      if (ask && a.getAttribute("data-wa") === "general" && !a.hasAttribute("data-direct")) {
        e.preventDefault();
        ask.open(a);
        return;
      }
      if (a.closest("dialog.sheet")) sheets.forEach((s) => s.close({ focus: false }));
    });

    // back from WhatsApp through the page cache: no sheet left hanging open
    addEventListener("pageshow", (e) => {
      if (e.persisted) sheets.forEach((s) => s.close({ instant: true, focus: false }));
    });

    /* ============================================================
       4 · THUMB BAR — the WhatsApp slot
       ============================================================ */
    const thumb = document.getElementById("thumb");
    const heroCta = document.getElementById("heroCta");
    if (thumb) {
      if (!("IntersectionObserver" in window) || !heroCta) {
        thumb.classList.add("is-on");
      } else {
        let pastHero = false;
        let atEnd = false;
        let atCards = false;
        const update = () => thumb.classList.toggle("is-on", pastHero && !atEnd && !atCards);
        new IntersectionObserver(([en]) => {
          pastHero = !en.isIntersecting && en.boundingClientRect.top < 0;
          update();
        }).observe(heroCta);
        // retire at Contacto (it has the big button) and stay retired over the footer
        const ends = new Map();
        const endIO = new IntersectionObserver((entries) => {
          entries.forEach((en) => ends.set(en.target, en.isIntersecting));
          atEnd = [...ends.values()].some(Boolean);
          update();
        }, { rootMargin: "0px 0px -30% 0px" });
        [document.getElementById("contacto"), $(".foot")].forEach((el) => { if (el) endIO.observe(el); });
        // the course cards carry their own buttons (as with the base dock)
        const cards = $(".cgrid");
        if (cards) new IntersectionObserver(([en]) => { atCards = en.isIntersecting; update(); }).observe(cards);
      }
    }

    /* ============================================================
       5 · STORIES
       ============================================================ */
    // The progress line over a swipeable row: the card that is 60% in view
    // is the current one. Cursos fills only the current segment; Vida fills
    // up to it, as stories do.
    function progress(scroller, items, bar, upTo) {
      if (!scroller || !bar || !items.length || !("IntersectionObserver" in window)) return;
      bar.innerHTML = items.map(() => "<i></i>").join("");
      const segs = [...bar.children];
      const paint = (i) => segs.forEach((s, k) => s.classList.toggle("on", upTo ? k <= i : k === i));
      paint(0);
      let io = null;
      const sync = () => {
        if (phoneMq.matches && !io) {
          io = new IntersectionObserver((entries) => entries.forEach((en) => {
            if (en.isIntersecting && en.intersectionRatio >= 0.6) paint(items.indexOf(en.target));
          }), { root: scroller, threshold: 0.6 });
          items.forEach((it) => io.observe(it));
        } else if (!phoneMq.matches && io) {
          io.disconnect();
          io = null;
        }
      };
      onMq(phoneMq, sync);
      sync();
    }
    const cRow = $(".c-row");
    progress(cRow, cRow ? $$(":scope > .course", cRow) : [], $(".c-segs"), false);

    const strip = $(".strip");
    const stories = strip ? $$(".ev", strip).filter((li) => !li.classList.contains("ev-ig")) : [];
    progress(strip, stories, $(".v-segs"), true);

    if (strip) {
      const list = $(".strip-list", strip);
      const stepWidth = () => {
        const card = $$(".ev", strip).find((li) => li.offsetWidth > 0);
        const gap = list ? parseFloat(getComputedStyle(list).columnGap) || 0 : 0;
        return card ? card.offsetWidth + gap : strip.clientWidth * 0.86;
      };
      // native scrolling stays in charge (momentum, snap, the end bounce);
      // a tap or a key just asks it for one card
      const step = (dir) => strip.scrollBy({ left: dir * stepWidth(), behavior: reduce() ? "instant" : "smooth" });

      // phones: a tap on the left or right 30% goes back or on, as in a story
      strip.addEventListener("click", (e) => {
        if (!phoneMq.matches || !plainClick(e)) return;
        if (e.target.closest("a, button") || !e.target.closest(".ev")) return;
        const r = strip.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        if (x < 0.3) step(-1);
        else if (x > 0.7) step(1);
      });
      // arrow keys move one card while the strip itself has focus
      strip.addEventListener("keydown", (e) => {
        if (e.target !== strip || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        if (strip.scrollWidth <= strip.clientWidth + 1) return;   // desktop: a grid, nothing to move
        e.preventDefault();
        step(e.key === "ArrowRight" ? 1 : -1);
      });
    }

    frame();
  } catch (err) {
    // something broke half-way: give the page back its base behaviour
    root.classList.remove("st", "hdr-up", "sheet-open");
    throw err;
  }
})();
