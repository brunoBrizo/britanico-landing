/* ============================================================
   Instituto Británico de Rivera — v5 prototype 3 · "El cuaderno"
   Runs after ../base.js and uses its window.BR API (read the header
   of base.js). First thing, it adds html.nb, and only if base.js is
   running (html.ready); every state in cuaderno.css that needs this
   script keys off .nb. If the setup throws, .nb comes off again and
   the page falls back to what the base shows without JavaScript.

   1  The ladder is the spine (#curso). One pen bracket per course
      beside the ladder (#rail): its span is read from the ladder's
      own "En Kids y Adults" lines, so it can never disagree with the
      base's course data. A bracket calls BR.select(); "br:course"
      then shows that course's card above the ladder and inks the
      bracket. Links to #kids #teens #adults #cambridge pick the
      course and land on #curso.
   2  The round WhatsApp button (#dock: base.js shows and hides it)
      carries the picked course's message once a course has been
      picked by the reader (not the default Kids at start-up).
   3  Headword underlines: the teacher's red line under each section
      word draws once, after the word has rolled to English and back
      (base.js does the roll), or as it enters if it doesn't roll.
   4  Words you can hear: each vocabulary tag ([data-say] on .tag)
      gets a real <button> pin. say(word) is the only place that
      makes a sound:
        · a recording, only if the tag has data-audio: its value is the
          file, or, left empty, ../../assets/audio/<word>.mp3 with the
          word in lowercase and dashes (umbrella.mp3, chefs-hat.mp3,
          telephone-box.mp3, mock-exam.mp3…);
        · otherwise the browser's own voice, British English if it has
          one (any English voice will do), rate 0.9;
        · otherwise nothing: the ring and the press still answer.
      Nothing is ever said without a tap. One hint per page view: 2.5s
      after the hero has settled, its pin sends one ring; any scroll,
      touch or key cancels it for good.
   ============================================================ */
(() => {
  "use strict";

  const root = document.documentElement;
  const BR = window.BR;
  if (!root.classList.contains("ready") || !BR || typeof BR.select !== "function" || typeof BR.wa !== "function" || !BR.msg) return;
  root.classList.add("nb");

  const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");
  const reduce = () => reduceMq.matches;   // read live

  try {
    /* ============================================================
       1 · THE LADDER IS THE SPINE
       Done first: the right card and bracket are set before anything
       below reads layout, so nothing fades in on load.
       ============================================================ */
    const KEYS = ["kids", "teens", "adults", "cambridge"];
    const MSG = { kids: BR.msg.kids, teens: BR.msg.teens, adults: BR.msg.adults, cambridge: BR.msg.exams };
    const WA_KEY = { kids: "kids", teens: "teens", adults: "adults", cambridge: "exams" };

    const curso = document.getElementById("curso");
    const ladder = document.getElementById("ladder");
    const rail = document.getElementById("rail");
    const fab = document.getElementById("dock");
    const cards = [...document.querySelectorAll("#cstage > .course[data-course]")];
    const brs = rail ? [...rail.querySelectorAll(".br[data-course]")] : [];
    const rows = ladder ? [...ladder.querySelectorAll(".lv")] : [];
    let chosen = false;   // has the reader picked a course yet?

    const show = (key) => {
      if (KEYS.indexOf(key) < 0) return;
      cards.forEach((c) => c.classList.toggle("is-shown", c.dataset.course === key));
      brs.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.course === key)));
      // 2 · the round button follows the reader's choice
      if (fab && chosen) {
        fab.href = BR.wa(MSG[key]);
        fab.setAttribute("data-wa", WA_KEY[key]);
        const label = BR.course && BR.course.key === key ? BR.course.label : key;
        fab.setAttribute("aria-label", "Escribinos por WhatsApp sobre " + label);
      }
    };
    show(BR.course ? BR.course.key : "kids");   // base.js picked Kids before this file ran
    document.addEventListener("br:course", (e) => show(e.detail && e.detail.key));

    const pick = (key) => {
      chosen = true;
      BR.select(key);
      show(key);   // also when it was already the course on show (no event then)
    };

    // each course's first and last level, from the rows' "En …" lines
    const span = {};
    rows.forEach((row, i) => row.querySelectorAll(".lv-in [data-c]").forEach((s) => {
      const k = s.dataset.c;
      if (!span[k]) span[k] = { from: i, to: i };
      span[k].to = i;
    }));
    const code = (i) => {
      const b = rows[i] && rows[i].querySelector(".lv-code b");
      return b ? b.textContent.trim() : "";
    };

    brs.forEach((b) => {
      const s = span[b.dataset.course];
      if (!s) { b.hidden = true; return; }
      const sr = document.createElement("span");
      sr.className = "sr-only";
      sr.textContent = ", " + code(s.from) + " a " + code(s.to);
      b.appendChild(sr);
      b.addEventListener("click", () => pick(b.dataset.course));
    });

    /* Brackets in pixels: each one is a button as tall as its levels,
       holding an svg whose viewBox is its own size, so the pen stroke
       keeps its weight however tall the bracket is. */
    const num = (el, name, fallback) => {
      const v = parseFloat(getComputedStyle(el).getPropertyValue(name));
      return isFinite(v) ? v : fallback;
    };
    const f = (n) => Math.round(n * 10) / 10;
    // top tick, a long stroke with the slightest wobble, bottom tick
    const bracket = (x, k, h) => {
      const t = 1.5;
      const b = h - 1.5;
      const r = Math.min(8, h / 4);
      return `M${f(x + k)} ${t}C${f(x + 2)} ${t} ${x} ${t + 1} ${x} ${f(t + r)}` +
        `C${f(x + 1.1)} ${f(h * 0.36)} ${f(x - 1.1)} ${f(h * 0.64)} ${x} ${f(b - r)}` +
        `C${x} ${f(b - 1)} ${f(x + 2)} ${f(b)} ${f(x + k)} ${f(b)}`;
    };
    const layout = () => {
      if (!rail || !rows.length || !rail.offsetParent) return;   // hidden: nothing to draw
      const lx = num(rail, "--br-x", 3);
      const tk = num(rail, "--br-tick", 7);
      const inset = num(rail, "--br-inset", 14);
      // read every position first, then write
      const boxes = brs.map((b) => {
        const s = span[b.dataset.course];
        if (!s) return null;
        const first = rows[s.from];
        const last = rows[s.to];
        const top = first.offsetTop + inset;
        return { b, top, h: Math.max(48, last.offsetTop + last.offsetHeight - inset - top) };
      }).filter(Boolean);
      boxes.forEach((o) => { o.b.style.top = o.top + "px"; o.b.style.height = o.h + "px"; });
      boxes.forEach((o) => {
        const svg = o.b.querySelector(".br-svg");
        if (!svg) return;
        const w = o.b.offsetWidth;
        svg.setAttribute("width", w);
        svg.setAttribute("height", o.h);
        svg.setAttribute("viewBox", "0 0 " + w + " " + o.h);
        const d = bracket(lx, tk, o.h);
        svg.querySelectorAll("path").forEach((p) => p.setAttribute("d", d));
      });
    };
    let layoutTick = 0;
    const relayout = () => { if (!layoutTick) layoutTick = requestAnimationFrame(() => { layoutTick = 0; layout(); }); };
    layout();
    if ("ResizeObserver" in window && ladder) new ResizeObserver(relayout).observe(ladder);
    else addEventListener("resize", relayout, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);

    /* A tap on the rail where a lane is empty goes to the nearest bracket
       at that height, so the targets are wider than the lanes wherever a
       neighbour leaves room (the whole 72px rail beside Pre-A1). */
    if (rail) rail.addEventListener("click", (e) => {
      if (e.target !== rail) return;
      const box = rail.getBoundingClientRect();
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      let best = null;
      let dist = Infinity;
      brs.forEach((b) => {
        if (b.hidden || y < b.offsetTop || y > b.offsetTop + b.offsetHeight) return;
        const d = Math.abs(x - (b.offsetLeft + b.offsetWidth / 2));
        if (d < dist) { dist = d; best = b; }
      });
      if (best) best.click();
    });

    /* #kids #teens #adults #cambridge: pick that course, land on the page */
    const toCourse = (key) => {
      pick(key);
      if (curso) curso.scrollIntoView({ block: "start", behavior: reduce() ? "auto" : "smooth" });
    };
    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      const key = a.getAttribute("href").slice(1);
      if (KEYS.indexOf(key) < 0) return;
      e.preventDefault();
      toCourse(key);
    });
    addEventListener("hashchange", () => {
      const key = location.hash.slice(1);
      if (KEYS.indexOf(key) >= 0) toCourse(key);
    });
    // arriving with #teens in the address: the browser has jumped to the
    // (hidden) card; pick it and settle on the page's top instead
    const arrived = location.hash.slice(1);
    if (KEYS.indexOf(arrived) >= 0) {
      pick(arrived);
      if (curso) {
        const land = () => curso.scrollIntoView({ block: "start" });
        requestAnimationFrame(land);
        // some browsers make their own jump to the fragment at load: land again after it
        if (document.readyState !== "complete") addEventListener("load", () => requestAnimationFrame(land), { once: true });
      }
    }

    /* ============================================================
       3 · HEADWORD UNDERLINES
       ============================================================ */
    const hws = [...document.querySelectorAll(".hw")];

    // a word that rolls: the line is as long as its Spanish word
    const measure = () => hws.forEach((hw) => {
      const face = hw.querySelector(".flip > .face");
      if (face) hw.style.setProperty("--ul-w", f(face.getBoundingClientRect().width) + "px");
    });
    measure();
    let measureTick = 0;
    const remeasure = () => { if (!measureTick) measureTick = requestAnimationFrame(() => { measureTick = 0; measure(); }); };
    if ("ResizeObserver" in window) { const ro = new ResizeObserver(remeasure); hws.forEach((hw) => ro.observe(hw)); }
    else addEventListener("resize", remeasure, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);

    // Drawing waits on the same line the base's roll waits on (the word
    // past the lower 35% of the screen). Safety nets as in base.js: if
    // the observer never answers, everything draws after ALIVE_MS; past
    // SWEEP_AT of the screen, a waiting word draws on the next scroll.
    const ALIVE_MS = 2500;
    const SWEEP_AT = 0.6;
    const NO_ROLL_MS = 700;      // no roll began by then: draw now
    const LONGEST_MS = 4500;     // never wait longer than a whole round trip
    const pending = new Set();
    let ulAlive = false;

    const draw = (hw) => hw.classList.add("ul-go");
    const afterRoll = (hw) => {
      const face = hw.querySelector(".flip > .face");
      if (!face || typeof MutationObserver !== "function") { draw(hw); return; }
      let rolled = face.dataset.st !== "rest";   // base.js starts the roll in the same moment
      let done = false;
      let t1 = 0;
      let t2 = 0;
      const finish = () => {
        if (done) return;
        done = true;
        mo.disconnect();
        clearTimeout(t1);
        clearTimeout(t2);
        draw(hw);
      };
      const mo = new MutationObserver(() => {
        if (face.dataset.st !== "rest") rolled = true;
        else if (rolled) finish();   // the Spanish word is back, at rest
      });
      mo.observe(face, { attributes: true, attributeFilter: ["data-st"] });
      t1 = setTimeout(() => { if (!rolled) finish(); }, NO_ROLL_MS);
      t2 = setTimeout(finish, LONGEST_MS);
    };
    let ulIO = null;
    const trigger = (hw) => {
      if (!pending.delete(hw)) return;
      if (ulIO) ulIO.unobserve(hw);
      afterRoll(hw);
    };
    if ("IntersectionObserver" in window && !reduce()) {
      ulIO = new IntersectionObserver((entries) => {
        ulAlive = true;
        entries.forEach((en) => { if (en.isIntersecting) trigger(en.target); });
      }, { rootMargin: "0px 0px -35% 0px" });
      hws.forEach((hw) => {
        // on screen or above it: already underlined, nothing to play
        if (hw.getBoundingClientRect().top < innerHeight) return;
        hw.classList.add("ul-wait");
        pending.add(hw);
        ulIO.observe(hw);
      });
      if (pending.size) {
        setTimeout(() => { if (!ulAlive) pending.forEach(trigger); }, ALIVE_MS);
        let sweepTick = false;
        const sweep = () => {
          sweepTick = false;
          pending.forEach((hw) => { if (hw.getBoundingClientRect().top < innerHeight * SWEEP_AT) trigger(hw); });
        };
        addEventListener("scroll", () => { if (pending.size && !sweepTick) { sweepTick = true; requestAnimationFrame(sweep); } }, { passive: true });
        addEventListener("beforeprint", () => hws.forEach(draw));
      }
    }

    /* ============================================================
       4 · WORDS YOU CAN HEAR
       ============================================================ */
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    const canSpeak = !!synth && typeof window.SpeechSynthesisUtterance === "function";
    if (canSpeak) { try { synth.getVoices(); } catch (e) { /* some browsers fill the list later */ } }
    let clip = null;

    const slug = (w) => w.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const englishVoice = () => {
      let list = [];
      try { list = synth.getVoices() || []; } catch (e) { list = []; }
      const gb = list.find((v) => /^en[-_]gb/i.test(v.lang));
      return { known: list.length > 0, voice: gb || list.find((v) => /^en([-_]|$)/i.test(v.lang)) || null };
    };
    const speak = (word) => {
      if (!canSpeak) return;   // no voice here: the picture answers on its own
      const { known, voice } = englishVoice();
      if (known && !voice) return;   // only Spanish voices: they would misread the word
      try {
        if (synth.speaking || synth.pending) synth.cancel();
        const u = new SpeechSynthesisUtterance(word);
        u.lang = voice ? voice.lang : "en-GB";
        if (voice) u.voice = voice;
        u.rate = 0.9;
        synth.speak(u);
      } catch (e) { /* stay silent */ }
    };
    // the one place that makes a sound (see the header for the order)
    function say(word, audio) {
      if (clip) { try { clip.pause(); } catch (e) { /* already gone */ } clip = null; }
      if (canSpeak) { try { if (synth.speaking || synth.pending) synth.cancel(); } catch (e) { /* nothing to stop */ } }
      if (audio !== null && typeof window.Audio === "function") {
        try {
          const a = new Audio(audio || "../../assets/audio/" + slug(word) + ".mp3");
          clip = a;
          const p = a.play();
          if (p && typeof p.catch === "function") p.catch(() => { if (clip === a) { clip = null; speak(word); } });
          return;
        } catch (e) { clip = null; }
      }
      speak(word);
    }

    const ripple = (pin) => {
      pin.classList.remove("rip-go");
      pin.classList.add("rip-set");
      void pin.offsetWidth;   // park the ring on the pin before it leaves
      pin.classList.remove("rip-set");
      pin.classList.add("rip-go");
      clearTimeout(pin._rip);
      pin._rip = setTimeout(() => pin.classList.remove("rip-go"), 560);
    };
    const press = (tag) => {
      tag.classList.remove("was-said");
      tag.classList.add("is-said");
      clearTimeout(tag._press);
      tag._press = setTimeout(() => { tag.classList.remove("is-said"); tag.classList.add("was-said"); }, 120);
    };

    let stopHint = () => {};
    const hear = (tag, pin) => {
      stopHint();
      ripple(pin);
      press(tag);
      say(tag.dataset.say, tag.hasAttribute("data-audio") ? tag.getAttribute("data-audio") : null);
    };

    const spk = '<svg class="tag-spk" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><use href="#i-spk" /></svg>';
    document.querySelectorAll(".tag[data-say]").forEach((tag) => {
      const word = tag.dataset.say;
      const old = tag.querySelector(".tag-pin");
      const card = tag.querySelector(".tag-card");
      if (!word || !old || !card) return;
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = old.className;
      pin.setAttribute("aria-label", "Escuchar: " + word);
      pin.dataset.say = word;
      if (tag.hasAttribute("data-audio")) pin.setAttribute("data-audio", tag.getAttribute("data-audio"));
      old.replaceWith(pin);
      card.setAttribute("aria-hidden", "true");   // the button carries the name
      const en = card.querySelector("b");
      if (en) en.insertAdjacentHTML("beforeend", spk);
      tag.removeAttribute("aria-hidden");
      const layer = tag.closest(".wall-pins[aria-hidden]");   // the hero's photo layer holds only this tag
      if (layer) layer.removeAttribute("aria-hidden");
      tag.classList.add("can-say");
      pin.addEventListener("click", () => hear(tag, pin));
      card.addEventListener("click", () => hear(tag, pin));   // the bigger target, for fingers
    });

    /* The hint: once, on the hero's tag, if it is on screen. "Settled"
       means base.js has finished the load (no .wall-intro / .wall-go)
       and the greeting's "ello," face is back at rest. Checked from
       400ms on, after base.js's first frame has had its chance to
       start the intro. */
    const heroTag = document.querySelector(".wall-pins .tag.can-say");
    if (heroTag) {
      const CANCEL = ["scroll", "wheel", "touchstart", "pointerdown", "keydown"];
      const opts = { capture: true, passive: true };
      const hello = document.querySelector('#inicio [data-flip="hero"] > .face');
      const settled = () => !root.classList.contains("wall-intro") && !root.classList.contains("wall-go") && (!hello || hello.dataset.st === "rest");
      let timer = 0;
      let over = false;
      stopHint = () => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        CANCEL.forEach((t) => removeEventListener(t, stopHint, opts));
      };
      CANCEL.forEach((t) => addEventListener(t, stopHint, opts));
      let tries = 0;
      const wait = () => {
        if (over) return;
        if (!settled() && ++tries < 30) { timer = setTimeout(wait, 150); return; }
        timer = setTimeout(() => {
          if (over) return;
          const pin = heroTag.querySelector(".tag-pin");
          const r = pin ? pin.getBoundingClientRect() : null;
          if (!document.hidden && r && r.width && r.bottom > 0 && r.top < innerHeight) ripple(pin);
          stopHint();
        }, 2500);
      };
      timer = setTimeout(wait, 400);
    }
  } catch (err) {
    // something broke half-way: give the page back its no-script layout
    root.classList.remove("nb");
    throw err;
  }
})();
