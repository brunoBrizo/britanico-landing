/* ============================================================
   Instituto Británico de Rivera — landing · "Hello, Rivera"
   Two parts, built from v5/base.js + v5/pregunta/pregunta.js. The comments
   still call them by those names: "base.js" is the first half of this
   file, "pregunta.js" the second ("base.css" / "pregunta.css" likewise
   in styles-v4.css).

   html.ready
     Added by the very first line below. base.css keys every state
     that would strand content without this script off it: the
     see-through header on the wall, the menu sheet, the course
     switch, the hidden "En Kids y Adults" lines and every hidden
     start state of the once-on-enter motion. If the setup throws
     half-way, .ready is taken off again and the page falls back to
     its no-script layout.

   window.BR — a small API for the variant prototypes
     BR.wa(text)       → "https://wa.me/59898139071?text=…" (text is
                         URI-encoded; no text gives the bare number)
     BR.msg            → the standard WhatsApp openers, read-only:
                         general, kids, teens, adults, speaking,
                         business, exams
     BR.select(key)    → picks a course in the Niveles ladder: "kids",
                         "teens", "adults" or "cambridge". Returns false
                         for an unknown key (or a page with no ladder).
     BR.course         → the course on show: { key, label, range }
     BR.enter(el)      → registers an element with the once-on-enter
                         observer (see ONCE ON ENTER below)
     BR.flip(el, side) → makes el (which holds two .face children) a
                         Spanish⇄English flip, resting on side "a"
                         (default) or "b". Returns the flip, or the one
                         already made: { side, show(side, instant),
                         toggle(), settle() }. show() returns how long
                         the roll takes in ms (0 when instant).

   Events
     "br:course" on document whenever the selected course changes
     (once at start-up too): event.detail = { key, label, range }.

   HTML hooks
     [data-wa="general|kids|teens|adults|speaking|business|exams|levels"]
       on every WhatsApp link. The href in the HTML is complete and
       works without the script; only "levels" is rewritten here, to
       follow the course switch. Anything this file writes goes
       through BR.wa().
     [data-enter]      plays once as it comes into view (base.css F).
                       Below the fold at start-up it gets .will-enter,
                       then .is-in when it enters; already on screen
                       (or above) it gets .is-in at once and never moves.
     [data-flip="intro|hover|hero"]
                       intro: a section headword, rolls to English once
                       when it has properly entered, then back; a tap
                       replays it. hover: a nav link (desktop pointer).
                       hero: "Hola," → "Hello," once, after the rise.
     [data-dock-tint]  while the WhatsApp bar is over this element it
                       turns blue (for red grounds). None in the base.
     Ids: #kids #teens #adults #cambridge (course cards), sections
     #inicio #cursos #niveles #sedes #examenes #vida #equipo #pagos
     #empresas #contacto.
   ============================================================ */
document.documentElement.classList.add("ready");
window.BR = window.BR || {};

(() => {
  "use strict";

  const root = document.documentElement;
  const BR = window.BR;
  const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");
  const reduce = () => reduceMq.matches;   // read live: the setting can change while the page is open
  // MediaQueryList.addEventListener is missing in older Safari
  const onMq = (mq, fn) => (mq.addEventListener ? mq.addEventListener("change", fn) : mq.addListener(fn));

  try {
    /* iOS only applies :active (the press feedback) once the page listens for touches */
    document.addEventListener("touchstart", function () {}, { passive: true });

    /* ============================================================
       WHATSAPP — one helper builds every link this file writes
       ============================================================ */
    const WA_NUMBER = "59898139071";
    BR.wa = (text) => "https://wa.me/" + WA_NUMBER + (text ? "?text=" + encodeURIComponent(text) : "");
    BR.msg = Object.freeze({
      general: "Hola, quiero información sobre los cursos de inglés.",
      kids: "Hola, quiero información sobre el curso Kids.",
      teens: "Hola, quiero información sobre el curso Teens.",
      adults: "Hola, quiero información sobre los cursos para adultos.",
      speaking: "Hola, quiero información sobre los talleres de conversación.",
      business: "Hola, quiero una propuesta de inglés para mi empresa.",
      exams: "Hola, quiero información sobre los exámenes de Cambridge.",
    });

    /* ============================================================
       FLIP — a word and its translation trade places, letter by letter
       ============================================================ */
    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

    function split(face) {
      const text = face.textContent.replace(/\s+/g, " ").trim();
      const readable = !face.closest('[aria-hidden="true"]');
      let n = 0;
      const glyphs = text
        .split(" ")
        .map((w) => '<span class="wd">' + [...w].map((ch) => `<span class="ch" style="--i:${n++}">${esc(ch)}</span>`).join("") + "</span>")
        .join(" ");
      face.innerHTML = (readable ? `<span class="sr-only">${esc(text)}</span>` : "") + `<span aria-hidden="true">${glyphs}</span>`;
      return n;
    }

    // The roll's timing lives in base.css, per flip (--flip-ms, --flip-gap,
    // in ms); the settle timer reads the same numbers, so it always matches.
    const cssMs = (el, name, fallback) => {
      const v = parseFloat(getComputedStyle(el).getPropertyValue(name));
      return isFinite(v) ? v : fallback;
    };
    const FADE_MS = 200;     // reduced motion: the words cross-fade instead (base.css)
    const SETTLE_PAD_MS = 80;
    const flips = new WeakMap();

    function makeFlip(el, startSide) {
      if (flips.has(el)) return flips.get(el);
      const [a, b] = el.querySelectorAll(":scope > .face");
      if (!a || !b) throw new Error("flip: needs two .face children");
      const longest = Math.max(split(a), split(b));
      const rollMs = cssMs(el, "--flip-ms", 720);
      const gapMs = cssMs(el, "--flip-gap", 34);
      let cur = startSide === "b" ? b : a;
      let settleTimer = 0;

      // Final state, applied without transitions: the word on show is complete,
      // the other one is gone. Nothing can stay half-rolled after this runs.
      const settle = () => {
        clearTimeout(settleTimer);
        settleTimer = 0;
        el.removeAttribute("data-rev");
        cur.dataset.st = "rest";
        (cur === a ? b : a).dataset.st = "gone";
      };
      settle();
      el.classList.add("is-ready");

      const api = {
        get side() { return cur === a ? "a" : "b"; },
        show(side, instant) {
          const next = side === "b" ? b : a;
          if (next === cur) return 0;
          const prev = cur;
          cur = next;
          if (instant || document.hidden) { settle(); return 0; }
          const st = next.dataset.st;
          if (settleTimer && (st === "out" || st === "back")) {
            // turned back half-way (the pointer left mid-roll): both words
            // retrace their own path from where they are, with no stagger
            el.setAttribute("data-rev", "");
            prev.dataset.st = st === "out" ? "back" : "out";
            next.dataset.st = "in";
          } else {
            el.removeAttribute("data-rev");
            next.dataset.st = "wait";
            void next.offsetWidth; // park the incoming word below the line before it rolls in
            next.dataset.st = "in";
            prev.dataset.st = "out";
          }
          clearTimeout(settleTimer);
          const ms = (reduce() ? FADE_MS : rollMs + longest * gapMs) + SETTLE_PAD_MS;
          settleTimer = setTimeout(settle, ms);
          return ms;
        },
        toggle() { return api.show(api.side === "a" ? "b" : "a"); },
        settle,
      };
      flips.set(el, api);
      return api;
    }
    BR.flip = (el, side) => makeFlip(el, side === "b" ? "b" : "a");

    /* Section headwords: Spanish at rest. Each one rolls to English once,
       when it has properly entered (past the lower third of the screen),
       holds, and rolls back to rest on Spanish. A tap replays the round
       trip. Nothing rolls off-screen: out of view, a word just rests. */
    const HOLD_MS = 1400;
    const trips = new Map();   // flip element → pending return timer
    const inView = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
    function roundTrip(el) {
      const f = flips.get(el);
      if (!f || trips.has(el) || document.hidden || !inView(el)) return false;
      const ms = f.show("b");
      if (!ms) return false;
      trips.set(el, setTimeout(() => {
        trips.delete(el);
        f.show("a", !inView(el) || document.hidden);
      }, ms + HOLD_MS));
      return true;
    }
    const headIO = "IntersectionObserver" in window
      ? new IntersectionObserver((entries) => entries.forEach((en) => {
          if (en.isIntersecting && roundTrip(en.target)) headIO.unobserve(en.target);
        }), { rootMargin: "0px 0px -35% 0px" })
      : null;

    const focusVisible = (el) => { try { return el.matches(":focus-visible"); } catch (e) { return true; } };

    document.querySelectorAll("[data-flip]").forEach((el) => {
      const mode = el.dataset.flip;

      if (mode === "hover") {
        // Nav: Spanish at rest, English under a mouse (a quick roll that turns
        // back cleanly if the pointer leaves half-way). Keyboard focus swaps
        // instantly: no roll on a keyboard action. The link's aria-label keeps
        // its name Spanish whichever face shows.
        const f = makeFlip(el, "a");
        const link = el.closest("a");
        if (!link) return;
        link.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") f.show("b"); });
        link.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") f.show("a"); });
        link.addEventListener("focus", () => { if (focusVisible(link)) f.show("b", true); });
        link.addEventListener("blur", () => { if (!link.matches(":hover")) f.show("a", true); });
        return;
      }

      if (mode === "intro") {
        makeFlip(el, "a");
        if (headIO) headIO.observe(el);
        el.addEventListener("click", () => roundTrip(el));   // a pointer nicety; the word is aria-hidden
        return;
      }

      if (mode === "hero") {
        // "Hello," at rest. The hero code below runs the one "Hola," → "Hello," roll.
        makeFlip(el, "a");
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      trips.forEach((timer, el) => { clearTimeout(timer); flips.get(el).show("a", true); });
      trips.clear();
    });

    /* ============================================================
       ONCE ON ENTER — the teacher's pen (motion in base.css "F")
       Hidden start states exist only for .will-enter elements, and an
       element only becomes one if it starts below the fold while this
       script runs. Safety nets, so a slow or broken webview never
       blanks anything: an element that sits partly in view without
       reaching the threshold plays after PARTIAL_MS; if the observer
       never answers at all, everything plays after ALIVE_MS; whatever
       the observer does, anything whose top has passed SWEEP_AT of the
       screen plays on the next scroll or resize; printing shows all.
       ============================================================ */
    const ENTER_AT = 0.35;
    const PARTIAL_MS = 1000;
    const ALIVE_MS = 2500;
    const SWEEP_AT = 0.6;
    const pending = new Set();
    const partial = new Map();
    let ioAlive = false;
    let aliveCheck = 0;

    function play(el) {
      clearTimeout(partial.get(el));
      partial.delete(el);
      pending.delete(el);
      if (enterIO) enterIO.unobserve(el);
      el.classList.add("is-in");
    }
    const enterIO = "IntersectionObserver" in window
      ? new IntersectionObserver((entries) => {
          ioAlive = true;
          entries.forEach((en) => {
            const el = en.target;
            if (!en.isIntersecting) { clearTimeout(partial.get(el)); partial.delete(el); return; }
            const box = en.boundingClientRect;
            if (en.intersectionRatio >= ENTER_AT - 0.01 || !box.width || !box.height) { play(el); return; }
            if (!partial.has(el)) partial.set(el, setTimeout(() => play(el), PARTIAL_MS));
          });
        }, { threshold: [0, ENTER_AT], rootMargin: "0px 0px -8% 0px" })
      : null;

    function enter(el) {
      if (!el || el.nodeType !== 1 || el.classList.contains("is-in") || pending.has(el)) return;
      // on screen or above it: already in place, nothing to play
      if (!enterIO || el.getBoundingClientRect().top < innerHeight) { el.classList.add("is-in"); return; }
      el.classList.add("will-enter");
      pending.add(el);
      enterIO.observe(el);
      if (!ioAlive && !aliveCheck) {
        aliveCheck = setTimeout(() => { aliveCheck = 0; if (!ioAlive) pending.forEach(play); }, ALIVE_MS);
      }
    }
    BR.enter = enter;
    document.querySelectorAll("[data-enter]").forEach(enter);
    addEventListener("beforeprint", () => pending.forEach(play));

    // the last net: checked at most once a frame, and only while something waits
    let sweepTick = false;
    const sweep = () => {
      sweepTick = false;
      pending.forEach((el) => { if (el.getBoundingClientRect().top < innerHeight * SWEEP_AT) play(el); });
    };
    const onSweep = () => { if (pending.size && !sweepTick) { sweepTick = true; requestAnimationFrame(sweep); } };
    addEventListener("scroll", onSweep, { passive: true });
    addEventListener("resize", onSweep, { passive: true });

    /* ============================================================
       HEADER — hairline once the page moves; mobile menu sheet
       ============================================================ */
    const top = document.getElementById("top");
    if (top) {
      const onScroll = () => top.classList.toggle("is-scrolled", scrollY > 4);
      addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    const menuBtn = document.getElementById("menuBtn");
    const nav = document.getElementById("nav");
    if (menuBtn && nav) {
      const menuLabel = menuBtn.querySelector(".menu-btn-t");
      const deskMq = matchMedia("(min-width: 1180px)");

      const setMenu = (open) => {
        menuBtn.setAttribute("aria-expanded", String(open));
        nav.classList.toggle("is-open", open);
        root.classList.toggle("menu-open", open);
        // the sheet covers the page: keep focus and screen readers out of what's behind it
        document.querySelectorAll("main, .foot, #dock, .skip").forEach((el) => { el.inert = open; });
        if (menuLabel) menuLabel.textContent = open ? "Cerrar" : "Menú";
        if (open) {
          const first = nav.querySelector("a");
          if (first) first.focus({ preventScroll: true });
        }
      };
      menuBtn.addEventListener("click", () => setMenu(menuBtn.getAttribute("aria-expanded") !== "true"));
      nav.addEventListener("click", (e) => { if (e.target.closest("a") && !deskMq.matches) setMenu(false); });
      addEventListener("keydown", (e) => {
        if (e.key === "Escape" && nav.classList.contains("is-open")) { setMenu(false); menuBtn.focus(); }
      });
      onMq(deskMq, () => setMenu(false));
    }

    /* ============================================================
       NIVELES — pick a course, the red "i" bar spans its levels
       ============================================================ */
    let course = null;
    BR.select = () => false;
    Object.defineProperty(BR, "course", { get: () => course, configurable: true, enumerable: true });

    const ladder = document.getElementById("ladder");
    if (ladder) {
      const rows = [...ladder.querySelectorAll(".lv")];
      const bar = document.getElementById("lvBar");
      const barText = document.getElementById("lvBarT");
      const buttons = [...document.querySelectorAll(".lvf-btns button")];
      const now = document.getElementById("lvfNow");
      const names = [...ladder.querySelectorAll(".lv-in span[data-c]")];
      const cta = document.querySelector('[data-wa="levels"]');
      const ctaText = cta && cta.querySelector(".levels-cta-t");

      const courses = {
        kids:      { from: 0, to: 2, label: "Kids",      range: "Pre-A1 a A2", say: "Kids: de Pre-A1 a A2, desde los 4 años.", cta: "Consultar por Kids",     msg: BR.msg.kids },
        teens:     { from: 2, to: 4, label: "Teens",     range: "A2 a B2",     say: "Teens: de A2 a B2, durante el liceo.",     cta: "Consultar por Teens",    msg: BR.msg.teens },
        adults:    { from: 1, to: 6, label: "Adults",    range: "A1 a C2",     say: "Adults: de A1 a C2, desde cero.",          cta: "Consultar por adultos",  msg: BR.msg.adults },
        cambridge: { from: 4, to: 6, label: "Cambridge", range: "B2 a C2",     say: "Cambridge: B2 First, C1 y C2.",            cta: "Consultar por exámenes", msg: BR.msg.exams },
      };
      let current = null;

      const place = (animate) => {
        const c = courses[current];
        if (!c || !bar) return;
        const first = rows[c.from];
        const last = rows[c.to];
        const inset = 14;
        const y = first.offsetTop + inset;
        const h = last.offsetTop + last.offsetHeight - inset - y;
        bar.classList.toggle("no-anim", !animate || reduce());
        bar.style.setProperty("--y", y + "px");
        bar.style.height = h + "px";
        bar.style.setProperty("--h", h);   // the red strip scales to this (styles: .lv-bar::after)
      };

      const select = (key, animate = true) => {
        const c = courses[key];
        if (!c) return false;
        const changed = key !== current;
        current = key;
        rows.forEach((r, i) => r.classList.toggle("is-on", i >= c.from && i <= c.to));
        buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.course === key)));
        names.forEach((s) => s.classList.toggle("is-hl", s.dataset.c === key));
        if (barText) barText.textContent = c.label;
        if (now) now.textContent = c.say;
        // the call to action at the end of Niveles follows the switch
        if (cta) {
          cta.href = BR.wa(c.msg);
          if (ctaText) ctaText.textContent = c.cta;
        }
        place(animate);
        if (changed) {
          course = Object.freeze({ key, label: c.label, range: c.range });
          document.dispatchEvent(new CustomEvent("br:course", { detail: course }));
        }
        return true;
      };
      BR.select = (key) => select(key);

      /* After a choice, bring the first level of that course up to just under the
         sticky switch, so the red bar and the blue bubbles are what you see next.
         `fromCard`: the jump starts far above Niveles, where the switch isn't stuck
         yet, so the landing uses the height it will have once it is stuck. */
      const switcher = document.getElementById("lvf");
      const header = document.getElementById("top");
      const stuckHeight = () => {
        if (switcher.classList.contains("is-stuck")) return switcher.offsetHeight;
        switcher.classList.add("is-stuck");
        const h = switcher.offsetHeight;
        switcher.classList.remove("is-stuck");
        return h;
      };
      const reveal = (key, fromCard) => {
        const row = rows[courses[key].from];
        const under = (header ? header.offsetHeight : 0) + (switcher ? (fromCard ? stuckHeight() : switcher.offsetHeight) : 0) + 10;
        const rowTop = row.getBoundingClientRect().top;
        if (rowTop >= under && rowTop <= innerHeight * 0.45) return; // already in place
        scrollTo({ top: rowTop + scrollY - under, behavior: reduce() ? "instant" : "smooth" });
      };
      buttons.forEach((b) => b.addEventListener("click", () => { select(b.dataset.course); reveal(b.dataset.course); }));

      if (switcher && header) {
        // Stuck under the header? Measured once a frame at most (rAF-throttled).
        // As it sticks, the status line's real height (one line or two) is
        // handed to the CSS that keeps the page from jumping.
        let tick = false;
        const stuck = () => {
          tick = false;
          const on = switcher.getBoundingClientRect().top <= header.offsetHeight + 1;
          if (on === switcher.classList.contains("is-stuck")) return;
          if (on && now) switcher.style.setProperty("--now-h", now.offsetHeight + "px");
          switcher.classList.toggle("is-stuck", on);
        };
        addEventListener("scroll", () => { if (!tick) { tick = true; requestAnimationFrame(stuck); } }, { passive: true });
        stuck();
      }

      /* A course card's level bar picks that course. On phones and tablets it also
         lands on the course's first level under the switch (instead of the Niveles
         heading, with the highlighted rows off-screen); desktop keeps the plain jump. */
      const narrowMq = matchMedia("(max-width: 1023.98px)");
      document.querySelectorAll(".lvscale[data-course]").forEach((a) =>
        a.addEventListener("click", (e) => {
          select(a.dataset.course, false);
          if (!narrowMq.matches || !switcher) return;
          e.preventDefault();
          reveal(a.dataset.course, true);
        })
      );

      select("kids", false);
      if ("ResizeObserver" in window) new ResizeObserver(() => place(false)).observe(ladder);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => place(false));
    }

    /* ============================================================
       VIDA — "deslizá" retires once the strip has been swiped
       ============================================================ */
    const strip = document.querySelector(".strip");
    const swipeNote = document.querySelector(".strip-note");
    if (strip && swipeNote) {
      const retire = () => {
        if (strip.scrollLeft <= 24) return;
        swipeNote.classList.add("is-done");
        strip.removeEventListener("scroll", retire);
      };
      strip.addEventListener("scroll", retire, { passive: true });
    }

    /* ============================================================
       WHATSAPP BAR — full width on phones, once the hero button is
       gone and until the contact block takes over
       ============================================================ */
    const dock = document.getElementById("dock");
    const heroCta = document.getElementById("heroCta");
    const contact = document.getElementById("contacto");
    const tinted = [...document.querySelectorAll("[data-dock-tint]")];
    let tint = () => {};
    if (dock && tinted.length) {
      // over a red ground the red bar would vanish: it turns blue there
      let ticking = false;
      tint = () => {
        ticking = false;
        const y = innerHeight - dock.offsetHeight / 2;
        dock.classList.toggle("on-red", tinted.some((el) => { const r = el.getBoundingClientRect(); return r.top < y && r.bottom > y; }));
      };
      addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(tint); } }, { passive: true });
      tint();
    }
    if (dock && heroCta && contact && "IntersectionObserver" in window) {
      let pastHero = false;
      let atContact = false;
      let atCards = false;
      const update = () => {
        const on = pastHero && !atContact && !atCards;
        dock.classList.toggle("is-on", on);
        tint();
        dock.setAttribute("aria-hidden", String(!on));
        dock.tabIndex = on ? 0 : -1;
      };
      new IntersectionObserver(([en]) => {
        pastHero = !en.isIntersecting && en.boundingClientRect.top < 0;
        update();
      }).observe(heroCta);
      // retire at Contacto and stay retired over the footer
      const ends = new Map();
      const endObserver = new IntersectionObserver((entries) => {
        entries.forEach((en) => ends.set(en.target, en.isIntersecting));
        atContact = [...ends.values()].some(Boolean);
        update();
      }, { rootMargin: "0px 0px -30% 0px" });
      endObserver.observe(contact);
      const foot = document.querySelector(".foot");
      if (foot) endObserver.observe(foot);
      // the course cards carry their own buttons
      const cards = document.querySelector(".cgrid");
      if (cards) new IntersectionObserver(([en]) => { atCards = en.isIntersecting; update(); }).observe(cards);
    }
  } catch (err) {
    // something broke half-way: give the page back its no-script layout
    root.classList.remove("ready");
    throw err;
  }
})();


/* ---- hero: "La pared azul" (merged from hero-1.js) ---- */
/* 1. Header: see-through on the wall, the normal white bar once the wall
      has gone by; the browser's own bar (theme-color) follows it.
   2. Load: the page translates itself, once. "Hola, Rivera." rises from
      behind the group onto the wall, the seal and the tag arrive, and
      "Hola," rolls to "Hello," and stays. CSS holds the final state; this
      only adds a start state inside a frame and always removes it again on
      a timer, so nothing waits on an animation.
   3. Scroll: the photo moves a little, the words less, so the kids rise in
      front of the greeting as the wall scrolls away. No scroll-jacking. */
(() => {
  "use strict";

  const root = document.documentElement;
  const hero = document.getElementById("inicio");
  const top = document.getElementById("top");
  if (!hero || !top || !hero.classList.contains("wall")) return;

  const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");
  const reduce = () => reduceMq.matches;   // read live

  try {
    const tab = hero.querySelector(".wall-tab");
    const head = hero.querySelector(".wall-head");
    const layers = [...hero.querySelectorAll(".wall-ph")];
    const theme = document.querySelector('meta[name="theme-color"]');

    /* ---------- 1. header ---------- */
    // CSS draws the bar on the wall (once .ready is on); it turns back into
    // the white bar once the white tab reaches it
    let off = null;
    function header() {
      const edge = (tab || hero).getBoundingClientRect().top;
      const v = edge <= top.offsetHeight - 2;
      if (v === off) return;
      off = v;
      top.classList.toggle("off-wall", v);
      if (theme) theme.setAttribute("content", v ? "#FFFFFF" : "#00247D");
    }

    /* ---------- 3. scroll response ---------- */
    const K_WORDS = 0.42;
    const K_PHOTO = 0.12;
    // Desktop only, and never with reduced motion. On phones and tablets the
    // words and the photo scroll as one, so the group can never slide over
    // the greeting.
    const wideMq = matchMedia("(min-width: 1024px)");
    let lastY = -1;
    function parallax() {
      if (reduce() || !wideMq.matches) {
        if (lastY !== -2) {
          lastY = -2;
          head.style.transform = "";
          layers.forEach((l) => { l.style.transform = ""; });
        }
        return;
      }
      const h = hero.offsetHeight;
      const y = Math.min(Math.max(scrollY, 0), h);
      if (y === lastY) return;
      lastY = y;
      head.style.transform = y ? `translate3d(0, ${(y * K_WORDS).toFixed(1)}px, 0)` : "";
      const p = y ? `translate3d(0, ${(y * K_PHOTO).toFixed(1)}px, 0)` : "";
      layers.forEach((l) => { l.style.transform = p; });
    }

    let ticking = false;
    function frame() { ticking = false; header(); parallax(); }
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
    addEventListener("resize", () => { lastY = -1; frame(); }, { passive: true });
    frame();

    /* ---------- 2. load: the page translates itself, once ----------
       The words are only ever hidden from inside an animation frame, so a page
       that isn't drawing frames (background tab, throttled browser) never hides
       them. After that, timers run the show: a stalled clock is detected and
       skipped, and the final state ("Hello, Rivera.") is always forced.
       The intro runs only if the display face is there, or arrives within
       FONT_WAIT_MS; otherwise the final page shows at once. Skipped, or with
       reduced motion, the greeting simply reads "Hello," from the start. */
    const flipEl = hero.querySelector('[data-flip="hero"]');
    const hello = flipEl && typeof window.BR.flip === "function" ? window.BR.flip(flipEl) : null;
    const first = hero.querySelector(".hello-ln");
    const FONT = '800 1em "Bricolage Grotesque"';
    const FONT_WAIT_MS = 300;   // longest the hidden words wait for the display face
    const RISE_DONE_MS = 670;   // "Rivera." starts at 110ms and rises for 560ms (base.css)
    const HOLA_MS = 900;        // "Hola," rests this long after the rise, then rolls to "Hello,"

    if (!first || reduce() || document.hidden || scrollY > hero.offsetHeight / 2) return;

    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      root.classList.remove("wall-intro", "wall-go");
    };
    const toHello = (instant) => { if (hello && hello.side !== "a") hello.show("a", instant); };
    const finish = () => { settle(); toHello(true); };
    const lift = () => (new DOMMatrixReadOnly(getComputedStyle(first).transform)).m42;
    document.addEventListener("visibilitychange", () => { if (document.hidden) finish(); });

    const fontsOk = () => !document.fonts || document.fonts.check(FONT);
    const fontsSoon = () => {
      if (fontsOk()) return Promise.resolve(true);
      const late = new Promise((r) => setTimeout(() => r(false), FONT_WAIT_MS));
      const load = document.fonts.load(FONT).then(fontsOk, () => false);
      return Promise.race([load, late]);
    };

    // Phones and tablets: if the first frame comes late, the page wasn't being
    // drawn (a background tab, a preview, a slow in-app browser); the words then
    // simply stay where they are instead of vanishing for the rise.
    const narrow = matchMedia("(max-width: 1023.98px)").matches;
    const t0 = performance.now();
    requestAnimationFrame(() => {
      if (settled || document.hidden) return;
      if (narrow && performance.now() - t0 > 400) { settled = true; return; }
      root.classList.add("wall-intro");
      if (hello) hello.show("b", true);   // "Hola," while the words are still hidden
      fontsSoon().then((ok) => {
        if (settled) return;
        if (!ok) { finish(); return; }   // the display face is late: show the final page now
        const start = lift();
        root.classList.add("wall-go");
        // if the clock isn't moving, don't wait for it
        setTimeout(() => { if (start > 0 && lift() > start * 0.92) finish(); }, 320);
        setTimeout(settle, RISE_DONE_MS + 120);
        // the one roll: "Hola," → "Hello,". Off-screen it simply swaps.
        setTimeout(() => {
          toHello(document.hidden || hero.getBoundingClientRect().bottom <= top.offsetHeight);
        }, RISE_DONE_MS + HOLA_MS);
      });
      // whatever happened above, the page ends on "Hello, Rivera."
      setTimeout(finish, FONT_WAIT_MS + RISE_DONE_MS + HOLA_MS + 600);
    });
  } catch (err) {
    root.classList.remove("ready", "wall-intro", "wall-go");
    throw err;
  }
})();


/* ============================================================
   v5 · "La pregunta" — the page starts from the parent's question.
   Runs after ../base.js and uses its window.BR (see that file's header).

   1  HERO      "¿Cuántos años tiene?" Four age chips (native radios). A
                choice picks the course (BR.select), relabels the hero
                button and its link, and puts the age into every WhatsApp
                message that can carry it. Nothing scrolls.
   2  TU CURSO  On phones and tablets the course switch shows one course
                card at a time (a 200ms cross-fade with a 2px blur); on
                desktop a click on a card picks it. #kids #teens #adults
                #cambridge pick their course and land on #curso.
   3  COMPOSER  The phone WhatsApp bar shows the message it will send;
                its href is always that message. One function writes it:
                draft().

   html.pq — added below, only on a .ready page; pregunta.css keys every
   state that needs this file off `.ready.pq`. If the setup throws, .pq
   comes off again and the page is the base's.

   Two base.js behaviours this file works around:
     · a switch button picks AND scrolls down to the ladder. Here the
       card it picks sits right below the switch, so the switch's clicks
       are taken in the capture phase and base.js's handler never sees
       them (pick() below does the picking);
     · BR.select() rewrites the Niveles call to action's href on every
       call, even when the course stays the same (and then sends no
       "br:course"), so render() runs after every pick.
   ============================================================ */
(() => {
  "use strict";

  const root = document.documentElement;
  const BR = window.BR;
  if (!root.classList.contains("ready") || !BR || !BR.msg || typeof BR.wa !== "function" || typeof BR.select !== "function") return;

  const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");
  const reduce = () => reduceMq.matches;             // read live: the setting can change while the page is open
  const wideMq = matchMedia("(min-width: 1024px)");   // desktop: four cards in a row, no composer
  // MediaQueryList.addEventListener is missing in older Safari
  const onMq = (mq, fn) => (mq.addEventListener ? mq.addEventListener("change", fn) : mq.addListener(fn));
  const SWAP_MS = 200;                                // every cross-fade (--t-fast in pregunta.css)

  try {
    root.classList.add("pq");

    /* ============================================================
       MESSAGES AND STATE
       ============================================================ */
    const MSG_FEES = "Hola, quiero saber el valor de la matrícula y de la cuota mensual.";
    const NAME = { kids: "Kids", teens: "Teens", cambridge: "los exámenes de Cambridge" };

    let age = null;       // the chip chosen: { course, from, to } (from and to are null for "Adulto")
    let picked = false;   // the parent has picked a course: a chip, the switch, a card or a link
    let context = null;   // the message of the section in the middle of the screen, when it has one

    const childAge = (a) => !!a && a.from !== null;

    // One course's message, with the child's age when one was chosen.
    function courseMsg(key, a) {
      if (key === "adults") return BR.msg.adults;   // an adult asks for themselves: no age to carry
      const plain = key === "cambridge" ? BR.msg.exams : BR.msg[key];
      if (!plain || !NAME[key]) return BR.msg.general;
      return childAge(a)
        ? "Hola, quiero información sobre " + NAME[key] + " para mi hijo/a de " + a.from + " a " + a.to + " años."
        : plain;
    }
    // the chip's own message, e.g. "Hola, quiero información sobre Kids para mi hijo/a de 8 a 11 años."
    const ageMsg = () => courseMsg(age.course, age);

    // THE DRAFT: what the composer shows and sends, decided here only.
    //   Exámenes, Pagos or Empresas in the middle of the screen: that section's question
    //   › else, once a chip is chosen: the age message
    //   › else, once a course is picked: that course's standard message
    //   › else the general one
    function draft() {
      if (context) return context;
      if (age) return ageMsg();
      if (picked && BR.course) return courseMsg(BR.course.key, null);
      return BR.msg.general;
    }

    /* ============================================================
       RENDER — every href and label this file owns, from the state
       above. Idempotent: run it after anything that may change one.
       ============================================================ */
    const dock = document.getElementById("dock");
    const heroT = document.getElementById("heroCtaT");
    const linkT = document.getElementById("heroLinkT");
    const levelsCta = document.querySelector('a[data-wa="levels"]');
    // the general links (header, menu, hero, Contacto, footer) carry the age
    // message once a chip is chosen; the composer has its own rule (draft)
    const generalLinks = [...document.querySelectorAll('a[data-wa="general"]')].filter((a) => a !== dock);
    // Kids and Teens carry a child's age; Adults never needs it
    const courseLinks = [...document.querySelectorAll('a[data-wa="kids"], a[data-wa="teens"]')];

    const setHref = (a, text) => {
      const href = BR.wa(text);
      if (a.getAttribute("href") !== href) a.setAttribute("href", href);
    };

    // a .pq-swap shows the child whose data-for matches (pregunta.css cross-fades it)
    function showLabel(swap, key) {
      if (!swap) return;
      const items = [...swap.children];
      const next = items.find((s) => (s.dataset.for || "") === key) || items[0];
      if (!next || next.classList.contains("is-on")) return;
      items.forEach((s) => s.classList.toggle("is-on", s === next));
    }

    function render() {
      const general = age ? ageMsg() : BR.msg.general;
      generalLinks.forEach((a) => setHref(a, general));
      courseLinks.forEach((a) => setHref(a, courseMsg(a.dataset.wa, age)));
      if (levelsCta && BR.course) setHref(levelsCta, courseMsg(BR.course.key, age));
      showLabel(heroT, age ? age.course : "");
      showLabel(linkT, age ? "mine" : "");
      writeDraft(draft());
    }

    /* ============================================================
       COMPOSER — the href is always the draft on show
       ============================================================ */
    const field = dock ? dock.querySelector(".pq-field") : null;
    const drafts = field ? [...field.querySelectorAll(".pq-draft")] : [];
    let shown = drafts.find((d) => d.classList.contains("is-on")) || drafts[0] || null;

    function writeDraft(text) {
      if (!dock) return;
      const href = BR.wa(text);
      if (dock.getAttribute("href") === href) return;
      dock.setAttribute("href", href);
      // the whole message, even when the field has to cut it short (no aria-live)
      dock.setAttribute("aria-label", "Enviar por WhatsApp: " + text);
      if (drafts.length < 2) { if (shown) shown.textContent = text; return; }
      // the two drafts take turns: the new words go into the hidden one, then they trade places
      const next = shown === drafts[0] ? drafts[1] : drafts[0];
      next.textContent = text;
      // while the bar is away the words just change (reduced motion: always, in pregunta.css)
      field.classList.toggle("no-anim", !dock.classList.contains("is-on"));
      next.classList.add("is-on");
      shown.classList.remove("is-on");
      shown = next;
    }

    // While Exámenes, Pagos or Empresas holds the middle of the screen the
    // draft asks that section's question; past it, it goes back to the choice.
    const CONTEXT = { examenes: BR.msg.exams, pagos: MSG_FEES, empresas: BR.msg.business };
    if (dock && "IntersectionObserver" in window) {
      const inBand = new Set();
      const bandIO = new IntersectionObserver((entries) => {
        entries.forEach((en) => (en.isIntersecting ? inBand.add(en.target.id) : inBand.delete(en.target.id)));
        const id = Object.keys(CONTEXT).find((k) => inBand.has(k));   // at a seam, the earlier section
        const next = id ? CONTEXT[id] : null;
        if (next === context) return;
        context = next;
        writeDraft(draft());
      }, { rootMargin: "-47% 0px -47% 0px" });   // a thin band across the middle of the screen
      Object.keys(CONTEXT).forEach((id) => { const el = document.getElementById(id); if (el) bandIO.observe(el); });
    }

    // short screens: one line of draft while the course switch is stuck
    // under the header (base.js sets .is-stuck; pregunta.css does the rest)
    const lvf = document.getElementById("lvf");
    if (dock && lvf && "MutationObserver" in window) {
      const tight = () => dock.classList.toggle("is-tight", lvf.classList.contains("is-stuck"));
      new MutationObserver(tight).observe(lvf, { attributes: true, attributeFilter: ["class"] });
      tight();
    }

    /* ============================================================
       TU CURSO — one card at a time (phones, tablets); four in a row
       with the picked one marked (desktop)
       ============================================================ */
    const section = document.getElementById("curso");
    const stage = document.getElementById("pqStage");
    const cards = stage ? [...stage.querySelectorAll(".course[data-course]")] : [];
    let current = null;
    let fades = [];
    const inView = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };

    const stopFades = () => {
      fades.forEach((f) => f.cancel());
      fades = [];
      cards.forEach((el) => el.classList.remove("is-out"));
    };
    onMq(wideMq, stopFades);

    // The cards' photos are lazy, and a lazy photo in a hidden card never
    // loads: once the section is a screen away, let them all load, so a
    // switch never cross-fades into an empty circle.
    if (stage && "IntersectionObserver" in window) {
      const warm = new IntersectionObserver((entries) => {
        if (!entries.some((en) => en.isIntersecting)) return;
        warm.disconnect();
        stage.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = "eager"; });
      }, { rootMargin: "100% 0px" });
      warm.observe(stage);
    }

    function syncCards(animate) {
      const c = BR.course;
      const next = c ? cards.find((el) => el.dataset.course === c.key) : null;
      if (!next || next === current) return;
      const prev = current;
      current = next;
      stopFades();
      cards.forEach((el) => el.classList.toggle("is-sel", el === next));
      // Desktop shows all four (the red bar under the picked one fades in
      // CSS). On phones and tablets the leaving card lies over the new one
      // and the two cross-fade; the first time, or off-screen, they swap.
      if (!prev || !animate || wideMq.matches || document.hidden || typeof next.animate !== "function" || !inView(stage)) return;
      const blur = !reduce();   // reduced motion: the same fade, without the blur
      const frame = (o, b) => (blur ? { opacity: o, filter: "blur(" + b + "px)" } : { opacity: o });
      prev.classList.add("is-out");
      const out = prev.animate([frame(1, 0), frame(0, 2)], { duration: SWAP_MS, easing: "ease", fill: "forwards" });
      const inn = next.animate([frame(0, 2), frame(1, 0)], { duration: SWAP_MS, easing: "ease" });
      out.onfinish = () => { prev.classList.remove("is-out"); out.cancel(); };
      fades = [out, inn];
    }

    // Every pick goes through here: a chip, the switch, a card, a link.
    function pick(key, animate) {
      picked = true;
      BR.select(key);
      syncCards(animate !== false);
      render();
    }

    // The switch: base.js's buttons, but a pick no longer scrolls down to
    // the ladder (the card it picks is right below). Taken in the capture
    // phase, so base.js's own handler on the button never runs.
    if (lvf) {
      lvf.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-course]");
        if (!b) return;
        e.stopPropagation();
        pick(b.dataset.course);
      }, true);
    }

    // Desktop: a click anywhere on a card picks it (its level bars also
    // jump to the ladder, as in the base).
    if (stage) {
      stage.addEventListener("click", (e) => {
        if (!wideMq.matches) return;
        const card = e.target.closest(".course[data-course]");
        if (card) pick(card.dataset.course);
      });
    }

    // #kids #teens #adults #cambridge (the footer's links): pick that course
    // and land on #curso. On phones three of the four cards are hidden, so
    // a plain jump to the card would go nowhere.
    const CARD = { "#kids": "kids", "#teens": "teens", "#adults": "adults", "#cambridge": "cambridge" };
    function land(instant) {
      if (!section) return;
      // smooth, or instant under reduced motion (base.css sets scroll-behavior)
      if (!instant) { section.scrollIntoView({ block: "start" }); return; }
      const was = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      section.scrollIntoView({ block: "start" });
      root.style.scrollBehavior = was;
    }
    document.addEventListener("click", (e) => {
      const a = e.target.closest ? e.target.closest("a[href]") : null;
      if (!a) return;
      const key = CARD[a.getAttribute("href")];
      if (key) {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // opening a new tab: leave it alone
        e.preventDefault();
        pick(key, false);
        land(false);
        return;
      }
      // a card's level bars: base.js has picked the course (and, on phones,
      // scrolled to the ladder); this brings the messages along
      if (a.matches(".lvscale[data-course]")) { picked = true; render(); }
    });
    addEventListener("hashchange", () => {
      const key = CARD[location.hash];
      if (key) { pick(key, false); land(false); }
    });

    /* ============================================================
       HERO — the question. The chip's data-course is the one place
       where an age becomes a course.
       ============================================================ */
    const chips = document.querySelector(".pq-age");
    const readAge = (input) => {
      const m = /^(\d+)-(\d+)$/.exec(input.value);
      return Object.freeze({ course: input.dataset.course, from: m ? Number(m[1]) : null, to: m ? Number(m[2]) : null });
    };
    if (chips) {
      chips.addEventListener("change", (e) => {
        const input = e.target;
        if (!input || input.type !== "radio" || !input.checked || !input.dataset.course) return;
        age = readAge(input);
        pick(age.course);   // no scroll: the answer shows in the button right below
      });
      // a reload can bring a chip back checked (the browser restores forms): take it as the answer
      const restored = chips.querySelector('input[type="radio"]:checked');
      if (restored && restored.dataset.course) { age = readAge(restored); picked = true; BR.select(age.course); }
    }

    // base.js says when the course changes (the switch, the level bars, BR.select)
    document.addEventListener("br:course", () => { syncCards(true); render(); });

    syncCards(false);   // the course base.js started on (or the restored chip's)
    render();
    if (CARD[location.hash]) requestAnimationFrame(() => { pick(CARD[location.hash], false); land(true); });
  } catch (err) {
    // something broke half-way: give the page back the base's layout
    root.classList.remove("pq");
    throw err;
  }
})();
