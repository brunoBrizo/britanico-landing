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
