/* ==========================================================================
   Alessio Rosano — Portfolio
   Gemeinsames Script für alle Seiten der Website.
   Inhalte (Texte, Projekte, Kontakt) kommen vom CMS über api/data.php.
   ========================================================================== */

/* ── Helpers ($, $$, pad, esc, isLoop, loopPoster, stillOf, projectIds: js/utils.js) ── */
// Kleiner Pfeil für Links nach aussen. Als SVG statt «↗»: Das Zeichen zeigen iPhones sonst als Emoji.
const ARROW_OUT = '<svg class="arr" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M2 8 8 2M3 2h5v5"/></svg>';
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Handy/Tablet: natives Scrollen mit Schwung statt Smooth-Scroll, leichtere Animationen
const TOUCH = matchMedia("(hover: none), (pointer: coarse)").matches;
const hasGsap = !!window.gsap;
const PAGE = document.body.dataset.page || null;
const SUB = PAGE === "discipline" ? new URLSearchParams(location.search).get("d") : null;
let lenis = null;
let introDone = false;

const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch {} },
};

// Loader nur beim allerersten Besuch — danach nur ein kurzer Übergang
const QUICK = store.get("ar-seen") === "1";
if (QUICK) document.documentElement.classList.add("is-quick");

history.scrollRestoration = "manual";
window.scrollTo(0, 0);

// <img> mit srcset: der Browser lädt nur die WebP-Variante, die zur Anzeigegrösse passt
// (Varianten erzeugt der Server, siehe IMAGES aus api/data.php). sizes = ungefähre Anzeigebreite.
const variant = (src, w) => src.replace(/\.\w+$/, `.w${w}.webp`);   // wie variantFile() in api/lib.php

function img(src, alt, sizes, { eager = false } = {}) {
  const v = IMAGES[src];
  const srcset = v ? ` srcset="${v.sizes.map((w) => `${esc(variant(src, w))} ${w}w`).join(", ")}" sizes="${sizes}" width="${v.w}" height="${v.h}"` : "";
  const load = eager ? ` fetchpriority="high"` : ` loading="lazy"`;
  return `<img src="${esc(src)}"${srcset} alt="${esc(alt)}"${load} decoding="async" />`;
}

// Titelbild = erstes Bild (Vorschau im Slider); ohne Bilder wird eine Platzhalter-Grafik generiert.
// Für «Zeig mal» und die Disziplin-Seite kann im CMS ein eigenes Vorschaubild gesetzt sein (Rolle).
// Video-Loops spielen nur auf der Projektseite (play), in Übersichten erscheint ihr Standbild.
const ROLES = ["previewWorks", "previewDiscipline", "previewHome", "keyvisual"];
const imageFor = (p, role) => (role && p[role] && p.images?.includes(p[role]) ? p[role] : p.images?.[0]);

function mediaItem(src, alt, sizes, { play = false, eager = false } = {}) {
  if (!isLoop(src)) return img(src, alt, sizes, { eager });
  if (!play) return `<img src="${esc(loopPoster(src))}" alt="${esc(alt)}" loading="lazy" decoding="async" />`;
  // Wer «Bewegung reduzieren» eingestellt hat, startet den Loop selbst
  const autoplay = reduced ? "controls" : "autoplay muted loop";
  return `<video src="${esc(src)}" poster="${esc(loopPoster(src))}" ${autoplay} playsinline preload="${eager ? "auto" : "metadata"}" aria-label="${esc(alt)}"></video>`;
}

function media(p, W, H, sizes, opts = {}) {
  const src = imageFor(p, opts.role) || p.filmThumb;   // ohne Bilder: Vorschaubild des Films
  if (src) return mediaItem(src, p.title, sizes, opts);
  return makeArt(p.cat, p.art, W, H, p.title);
}

// Filme eines Projekts: Liste «videos»; ältere Inhalte haben noch ein einzelnes Feld «video»
const projectFilms = (p) => (Array.isArray(p.videos) ? p.videos : p.video ? [p.video] : []);

// Textlinks in der Beschreibung: [Wort](https://…). Erst escapen, dann nur https-Links umwandeln.
const LINK_RE = /\[([^\]\n]+)\]\((https:\/\/[^\s()<>"]+)\)/g;
const linkify = (s = "") => esc(s).replace(LINK_RE, '<a href="$2" target="_blank" rel="noopener">$1</a>');
const plainText = (s = "") => s.replace(LINK_RE, "$1");   // für Meta-Beschreibung und strukturierte Daten

// Spiel: nur eigene Ordner unter spiele/ (liegen im Code, nicht im CMS)
const gamePath = (s) => (/^spiele\/[a-z0-9-]+\/$/.test(s || "") ? s : "");

// Film-Link (YouTube/Vimeo) → Adresse des eingebetteten Players, datensparsam (nocookie / dnt)
function filmEmbed(url) {
  try {
    const u = new URL(url);
    if (/(^|\.)youtu(\.be|be\.com)$/.test(u.hostname)) {
      const id = u.hostname === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v") || u.pathname.split("/")[2];
      if (/^[\w-]{11}$/.test(id)) return { name: "YouTube", src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1` };
    }
    const vimeo = /(^|\.)vimeo\.com$/.test(u.hostname) && u.pathname.match(/^\/(?:video\/)?(\d+)(?:\/([a-f0-9]+))?/);
    if (vimeo) return { name: "Vimeo", src: `https://player.vimeo.com/video/${vimeo[1]}?dnt=1${vimeo[2] ? `&h=${vimeo[2]}` : ""}` };
  } catch {}
  return null;
}

// Inhalte aus dem CMS — werden beim Start geladen (siehe Boot)
let CONTACT_EMAIL, NAME, CATS, DISCIPLINES, PROJECTS, SOCIAL, ABOUT, IMAGES, ALL_PROJECTS, IMPRINT_ADDRESS, FOOTER_LOOP;

async function loadContent() {
  const res = await fetch("api/data.php", { cache: "no-store" });
  if (!res.ok) throw new Error(`Inhalte nicht geladen (${res.status})`);
  ({ CONTACT_EMAIL, NAME, CATS, DISCIPLINES, PROJECTS, SOCIAL, ABOUT, IMAGES, IMPRINT_ADDRESS, FOOTER_LOOP } = await res.json());
  SOCIAL ??= [];
  IMAGES ??= {};
  ABOUT ??= {};
  // Adressen kommen vom Server (api/data.php); Entwürfe sind nur dabei, wenn man im CMS angemeldet ist,
  // und erscheinen dann nur auf ihrer eigenen Projektseite, nie in Slider und Übersichten
  const ids = projectIds(PROJECTS);
  PROJECTS.forEach((p, i) => (p.id ??= ids[i]));
  ALL_PROJECTS = PROJECTS;
  PROJECTS = PROJECTS.filter((p) => !p.hidden);
}
const projectUrl = (p) => `projekt.html?p=${p.id}`;
const disciplineUrl = (cat) => `disziplin.html?d=${encodeURIComponent(cat)}`;

// Fotos: farbig, nur im Slider und auf «Zeig mal» schwarz-weiss bis zum Hover (siehe CSS)
const mediaClass = (p) => (p.images?.length || p.filmThumb ? " is-photo" : "");

// Ist das Vorschaubild ein Loop, merkt sich die Karte das Video; geladen wird es erst bei Bedarf (loopVideo)
const loopAttr = (p, role) => {
  const src = imageFor(p, role);
  return src && isLoop(src) && !reduced ? ` data-loop="${esc(src)}"` : "";
};

// «4 Projekte» und «, 2023–2026» (Jahre der Projekte)
const countText = (n) => `${n} ${n === 1 ? "Projekt" : "Projekte"}`;

// Bildlegende wie an einer Ausstellungswand: Disziplin und Jahr
const captionText = (p) => [CATS[p.cat], p.year].filter(Boolean).join(", ");
function yearSpan(list) {
  const years = list.map((p) => p.year).filter(Boolean);
  if (!years.length) return "";
  const [from, to] = [Math.min(...years), Math.max(...years)];
  return from === to ? `, ${from}` : `, ${from}–${to}`;   // gleiches Jahr: «2025» statt «2025–2025»
}

// Steckbrief-Zeilen [Bezeichnung, HTML] für <dl class="specs">
const specRows = (rows) => rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");

// Unterseiten: grosser Titel im Loader und Hero (der Name im Footer bleibt)
function setPageName(name) {
  $$("[data-name]").forEach((el) => { if (!el.closest(".footer")) el.dataset.name = name; });
  $("h1.hero__name").setAttribute("aria-label", name);
}

/* ── Grosse Namen / Titel (Loader, Hero, Footer) ─────────────── */
function buildNames() {
  $$("[data-name]").forEach((el) => {
    const text = el.dataset.name || NAME;
    const inner = document.createElement("span");
    inner.className = "name-inner";
    el.textContent = "";   // Text vom Server (render.php) weicht den animierten Buchstaben
    // Kurze Wörter (1–2 Buchstaben, z. B. «im») hängen am nächsten Wort: am Handy, wo jedes Wort
    // eine eigene Zeile bekommt, steht so kein «IM» allein da
    const words = text.split(/\s+/).filter(Boolean);
    const groups = [];
    for (let i = 0; i < words.length; i++) {
      const g = [words[i]];
      while (g[g.length - 1].length <= 2 && i + 1 < words.length) g.push(words[++i]);
      groups.push(g);
    }
    const letters = (w) => [...w].map((ch) => `<span class="m"><span class="c">${esc(ch)}</span></span>`).join("");
    inner.innerHTML = groups.map((g) => `<span class="word">${g.map(letters).join('<span class="sp"> </span>')}</span>`)
      .join(" ");   // Leerzeichen zwischen den Wörtern: Google und Screenreader lesen «Alessio Rosano»
    // Umlaut oder Akzent ab der zweiten Zeile: am Handy etwas mehr Zeilenabstand, damit die Punkte nicht anstossen
    el.classList.toggle("has-accent", groups.slice(1).some((g) => /[\u0300-\u036f]/.test(g.join("").normalize("NFD"))));
    el.appendChild(inner);
  });
}

/* ── Footer-Name: ein Loop aus den Arbeiten läuft in den Buchstaben ───────────────────
   Das Video liegt genau über dem Namen und wird auf die Form der Buchstaben zugeschnitten (CSS clip-path mit einem
   SVG-Pfad aus Text). Die Lage der Buchstaben misst das Script an den echten HTML-Buchstaben ab, damit beides deckungsgleich ist.
   Am Handy und bei «Bewegung reduzieren» erscheint das Standbild. Ohne Wahl im CMS bleibt der Name weiss. */
let nameLoop = null;   // misst die Buchstaben neu (nach Grössenänderung)

function initNameLoop() {
  const el = $(".footer__name");
  const src = FOOTER_LOOP || "";
  // Nur Bilder aus sichtbaren Projekten (ein Entwurf soll nicht im Footer auftauchen)
  if (!el || !src || !PROJECTS.some((p) => p.images?.includes(src))) return;
  const still = TOUCH || reduced || !isLoop(src);
  const NS = "http://www.w3.org/2000/svg";
  el.insertAdjacentHTML("beforeend", `<svg class="name-clip" aria-hidden="true" focusable="false"><clipPath id="name-clip" clipPathUnits="userSpaceOnUse"></clipPath></svg>`);
  const clip = $("#name-clip");
  const fill = still
    ? Object.assign(document.createElement("img"), { src: isLoop(src) ? loopPoster(src) : src, alt: "", decoding: "async" })
    : Object.assign(document.createElement("video"), { src, muted: true, defaultMuted: true, loop: true, playsInline: true, preload: "auto" });
  fill.className = "name-fill";
  fill.setAttribute("aria-hidden", "true");

  // Lage jedes Buchstabens ohne die Animation (transform): Maske .m plus Abstand der Grundlinie, gemessen an einem Messpunkt
  nameLoop = () => {
    const box = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    Object.assign(clip.style, { fontFamily: cs.fontFamily, fontWeight: cs.fontWeight, fontSize: cs.fontSize });
    clip.replaceChildren(...$$(".c", el).map((c) => {
      const probe = document.createElement("span");
      probe.className = "name-probe";
      c.appendChild(probe);
      const baseInC = probe.getBoundingClientRect().top - c.getBoundingClientRect().top;
      c.removeChild(probe);
      const m = c.parentElement;
      const mr = m.getBoundingClientRect();
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", (mr.left - box.left).toFixed(2));
      t.setAttribute("y", (mr.top + parseFloat(getComputedStyle(m).paddingTop) + baseInC - box.top).toFixed(2));
      t.textContent = c.textContent.toUpperCase();
      return t;
    }));
  };
  nameLoop();

  // Erst laden, wenn der Footer ins Bild kommt; sichtbar wird das Bild, wenn die Buchstaben gelandet sind
  let shown = false;
  const show = () => {
    if (shown) return;
    shown = true;
    el.appendChild(fill);
    const on = () => el.classList.add("has-fill");
    if (still) fill.complete ? on() : fill.addEventListener("load", on, { once: true });
    else { fill.addEventListener("playing", on, { once: true }); fill.play().catch(() => {}); }
  };
  if (!("IntersectionObserver" in window)) { show(); return; }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !shown) setTimeout(show, hasGsap && !reduced ? 900 : 0);
    else if (!still && shown) e.isIntersecting ? fill.play().catch(() => {}) : fill.pause();
  }, { threshold: 0.3 }).observe(el);
}

// Startlage der Buchstaben vor dem Einfliegen: tief genug, dass auch Umlaut-Punkte ganz in der Maske verschwinden
const NAME_HIDDEN = 135;

function fitNames() {
  $$("[data-name]").forEach((el) => {
    const inner = $(".name-inner", el);
    el.style.fontSize = "100px";
    let fs = (100 * el.clientWidth) / inner.scrollWidth;
    const max = parseFloat(el.dataset.max);
    if (max) {
      const h = inner.offsetHeight * (fs / 100);
      if (h > innerHeight * max) fs *= (innerHeight * max) / h;
    }
    // Handy: grosse Namen (zweizeilig) etwas weniger hoch, damit Untertitel und Slider mehr Platz haben
    if (SMALL_MQ.matches && !el.closest(".footer")) fs *= 0.86;
    el.style.fontSize = `${Math.floor(fs * 100) / 100}px`;
  });
}
const SMALL_MQ = matchMedia("(max-width: 640px)");

/* ── Seitenübergang ──────────────────────────────────────────── */
const cover = $(".cover");

// Browser mit Übergängen zwischen Seiten (View Transitions, siehe @view-transition in style.css)
const VT = "onpagereveal" in window && CSS.supports("view-transition-name: a");

// Das Bild, das beim Wechsel ins Keyvisual der Projektseite wächst: das angeklickte Vorschaubild
// (Karte, Disziplin-Seite, «Nächstes Projekt») oder in der Liste das schwebende Bild
function sourceMedia(el) {
  if (!el) return null;
  if (el.matches(".wrow")) return $(`.works__float.is-on [data-for="${CSS.escape(el.dataset.id)}"]`);
  return $(".media", el);
}

function navigate(url, from) {
  if (VT && !reduced) {
    // Das Keyvisual dieser Seite gibt seinen Namen ab, sonst gäbe es ihn doppelt
    document.documentElement.classList.remove("vt-in");
    const m = /projekt\.html/.test(url) && sourceMedia(from);   // nur Projektseiten haben ein Keyvisual als Ziel
    if (m) m.style.viewTransitionName = "pmedia";
    lenis?.stop();
    location.href = url;
    return;
  }
  if (!hasGsap || reduced) { location.href = url; return; }
  lenis?.stop();
  gsap.to(cover, { opacity: 1, duration: 0.35, ease: "power2.out", onComplete: () => (location.href = url) });
}

// Nach einem Übergang (auch zurück aus dem Verlauf): Namen wieder lösen, sonst gälten sie beim nächsten Wechsel doppelt
addEventListener("pagereveal", (e) => {
  const clear = () => $$('[style*="view-transition-name"]').forEach((el) => el.style.removeProperty("view-transition-name"));
  if (e.viewTransition) e.viewTransition.finished.then(clear); else clear();
});

function initLinks() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = a.getAttribute("href");

    // Anker auf derselben Seite → sanft scrollen
    if (href.startsWith("#")) {
      const target = href === "#top" ? 0 : $(href);
      if (target === null) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { duration: 1.6 });
      else window.scrollTo({ top: target === 0 ? 0 : target.offsetTop, behavior: "smooth" });
      return;
    }

    // Interne Seite → mit Übergang
    if (/\.html(\?[^#]*)?(#.*)?$/.test(href) && !/^[a-z]+:/i.test(href)) {
      e.preventDefault();
      navigate(href, a);
    }
  });

  // Zurück-Button (bfcache): Cover wieder öffnen
  addEventListener("pageshow", (e) => {
    if (e.persisted && hasGsap) { gsap.set(cover, { opacity: 0 }); lenis?.start(); }
  });
}

/* ── Hero-Slider (Startseite) ────────────────────────────────── */
const SLIDER_MQ = matchMedia("(max-width: 760px)");
SLIDER_MQ.addEventListener("change", () => buildSlider());
// Projektkarte für Slider und «Zeig mal»: beim Hover farbig, Loop läuft an.
// Slider: Titel erscheint beim Hover im Bild. «Zeig mal»: Titel und Legende stehen immer darunter.
// Als Link (<a>) in Rastern, als <div> im Slider (dort entscheidet das Ziehen, ob ein Klick zählt).
function projectCard(p, { W, H, sizes, link = false, role }) {
  const open = link ? `<a class="card card--work" href="${projectUrl(p)}"` : `<div class="card" data-href="${projectUrl(p)}"`;
  const label = link
    ? `<div class="card__cap"><h3>${esc(p.title)}</h3><p class="serif">${esc(captionText(p))}</p></div>`
    : `<div class="card__title" aria-hidden="true">${esc(p.title)}</div>`;
  return `
      ${open} data-cat="${esc(p.cat)}"${loopAttr(p, role)}>
        <div class="media${mediaClass(p)}">${media(p, W, H, sizes, { role })}</div>
        ${label}
      </${link ? "a" : "div"}>`;
}

function buildSlider() {
  const track = $("[data-track]");
  if (!track || !PROJECTS?.length) return;
  // Desktop: grosse Querformate, Mobile: Hochformat
  const [W, H] = SLIDER_MQ.matches ? [400, 500] : [750, 500];
  const cards = [];
  // Mindestens 8 Karten, damit die Endlos-Reihe den Bildschirm füllt
  for (let i = 0; i < Math.max(8, PROJECTS.length); i++) {
    cards.push(projectCard(PROJECTS[i % PROJECTS.length], { W, H, sizes: "(max-width: 760px) 72vw, 60vw" }));
  }
  track.innerHTML = cards.join("") + cards.join("");
}

function sizeSlider() {
  const hero = $(".hero");
  const slider = $("[data-slider]");
  if (!slider) return;
  if (SLIDER_MQ.matches) { hero.style.removeProperty("--card-h"); return; }
  const meta = $(".hero__meta");
  const foot = $(".hero__foot");
  const top = meta.offsetTop + meta.offsetHeight;          // Layout-Werte, unabhängig von Transforms
  const cs = getComputedStyle(slider);
  const chrome = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const avail = innerHeight - top - foot.offsetHeight - chrome - parseFloat(getComputedStyle(hero).paddingBottom);
  const h = Math.max(320, Math.min(avail, innerWidth * 0.5));
  hero.style.setProperty("--card-h", `${Math.round(h)}px`);
}

function initSlider() {
  const slider = $("[data-slider]");
  if (!slider) return;
  const track = $("[data-track]");
  let x = 0, boost = 0, hover = false, drag = false, lastX = 0, moved = 0, card = null;
  const base = 0.55;

  slider.addEventListener("mouseenter", () => (hover = true));
  slider.addEventListener("mouseleave", () => (hover = false));
  slider.addEventListener("pointerdown", (e) => {
    drag = true; moved = 0; lastX = e.clientX;
    card = e.target.closest(".card");
    slider.classList.add("is-drag");
    slider.setPointerCapture(e.pointerId);
  });
  slider.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const d = e.clientX - lastX;
    lastX = e.clientX; moved += Math.abs(d); x += d;
  });
  slider.addEventListener("pointerup", () => {
    drag = false;
    slider.classList.remove("is-drag");
    if (card && moved < 6) navigate(card.dataset.href, card);
  });
  slider.addEventListener("pointercancel", () => { drag = false; slider.classList.remove("is-drag"); });

  if (lenis) lenis.on("scroll", (l) => { boost = Math.min(Math.abs(l.velocity) * 0.6, 24); });

  // Am Handy gibt es kein Hover: Loops laufen dort immer
  if (TOUCH) playAlways($$(".card[data-loop]", track));

  // Pfeile < >: um genau eine Karte weiter, weich ausgleitend; das automatische Laufen geht weiter
  $$("[data-slide]").forEach((btn) => btn.addEventListener("click", () => {
    const card = $(".card", track);
    const step = card.offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0);
    const move = { v: 0 };
    let last = 0;
    gsap.to(move, {
      v: -btn.dataset.slide * step, duration: 0.9, ease: "expo.out",
      onUpdate: () => { x += move.v - last; last = move.v; },
    });
  }));

  gsap.ticker.add((t, dt) => {
    const half = track.scrollWidth / 2;
    if (!drag) x -= ((hover ? base * 0.3 : base) + boost) * (dt / 16.67);
    boost *= 0.93;
    if (x <= -half) x += half;
    if (x > 0) x -= half;
    track.style.transform = `translate3d(${x}px,0,0)`;
  });
}

/* ── Menü am Handy: Burger öffnet ein Vollbild mit den Menüpunkten ── */
function initMenu() {
  const btn = $("[data-menu-toggle]");
  if (!btn) return;
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.id = "menu";
  menu.inert = true;
  // Gleiche Links wie in der Navigation (eine Quelle, keine doppelte Pflege)
  menu.innerHTML = `<nav class="menu__links" aria-label="Menü">${$$(".nav__links a").map((a) =>
    `<a href="${esc(a.getAttribute("href"))}"${a.hasAttribute("aria-current") ? ' aria-current="page"' : ""}>${a.innerHTML}</a>`).join("")}</nav>
    <p class="menu__foot small"><span>St.Gallen, CH</span><span class="clock" data-clock></span></p>`;
  document.body.appendChild(menu);

  const setOpen = (open) => {
    document.body.classList.toggle("menu-open", open);
    menu.inert = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "Menü schliessen" : "Menü öffnen");
    if (open) lenis?.stop(); else lenis?.start();
  };
  btn.addEventListener("click", () => setOpen(!document.body.classList.contains("menu-open")));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });   // schliesst vor dem Scrollen/Wechseln
  addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
  matchMedia("(min-width: 861px)").addEventListener("change", (e) => e.matches && setOpen(false));
}

/* ── Video-Loops in Karten (data-loop): das Video kommt erst in die Karte, wenn es gebraucht wird ── */
function loopVideo(c) {
  let video = $("video", c);
  if (!video) {
    video = Object.assign(document.createElement("video"), { src: c.dataset.loop, muted: true, defaultMuted: true, loop: true, playsInline: true, autoplay: true, preload: "auto" });
    $(".media", c).appendChild(video);
  }
  return video;
}

// Am Handy laufen Loops immer, egal ob sie gerade im Bild sind (es gibt kein Hover, das sie startet)
function playAlways(items) {
  if (reduced) return;
  items.forEach((c) => {
    c.classList.add("is-playing");
    loopVideo(c).play().catch(() => {});
  });
}

// Laufen, solange die Karte im Bild ist, und pausieren ausserhalb
function playInView(items) {
  if (reduced || !items.length || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => entries.forEach(({ target: c, isIntersecting }) => {
    const video = isIntersecting ? loopVideo(c) : $("video", c);
    if (!video) return;
    c.classList.toggle("is-playing", isIntersecting);
    if (isIntersecting) video.play().catch(() => {}); else video.pause();
  }), { threshold: 0.2 });
  items.forEach((c) => io.observe(c));
}

// Beim Hover laden und abspielen, beim Verlassen anhalten. Nur mit der Maus: Antippen und Wischen
// lösen am Handy dieselben Ereignisse aus und hätten die immer laufenden Loops angehalten.
function initLoopHover() {
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const c = e.target.closest?.(".card[data-loop], .svc[data-loop]");
    if (!c || c.contains(e.relatedTarget)) return;
    c.classList.add("is-playing");
    loopVideo(c).play().catch(() => {});
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse") return;
    const c = e.target.closest?.(".card[data-loop], .svc[data-loop]");
    if (!c || c.contains(e.relatedTarget)) return;
    c.classList.remove("is-playing");
    $("video", c)?.pause();
  });
}

/* ── Zeig mal: alle Arbeiten, filterbar nach Disziplin ───────── */
/* ── Impressum und Datenschutz: Adresse und E-Mail aus den Inhalten (wie render.php) ── */
function buildLegal() {
  if (PAGE !== "legal") return;
  const address = (IMPRINT_ADDRESS || "").trim() || "St.Gallen, Schweiz";
  $$("[data-imprint-address]").forEach((el) => (el.innerHTML = esc(address).replace(/\n/g, "<br />")));
  if (CONTACT_EMAIL) $$("[data-contact-email]").forEach((a) => { a.href = `mailto:${CONTACT_EMAIL}`; a.textContent = CONTACT_EMAIL; });
}

function buildWorks() {
  if (PAGE !== "works") return;
  const grid = $("[data-works]");
  const filter = $("[data-w-filter]");

  setMeta(`Zeig mal — ${NAME}`, `Alle Arbeiten von ${NAME}: ${Object.values(CATS).join(", ")}.`, "arbeiten.html");
  $("[data-w-span]").textContent = countText(PROJECTS.length) + yearSpan(PROJECTS);
  $("[data-w-empty]").hidden = PROJECTS.length > 0;
  // Bilder: Raster in wechselnden Grössen (Lage pro sichtbarer Karte, siehe data-pos im CSS)
  grid.innerHTML = PROJECTS.map((p) => projectCard(p, { W: 600, H: 450, sizes: "(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 58vw", link: true, role: "previewWorks" })).join("");
  if (TOUCH) playAlways($$(".card[data-loop]", grid));   // am Handy laufen Loops immer, am Desktop beim Hover

  // Liste: nur Titel, Disziplin und Jahr; am Desktop schwebt das Vorschaubild neben dem Mauszeiger mit
  const list = $("[data-works-list]");
  list.innerHTML = PROJECTS.map((p) => `
    <li data-cat="${esc(p.cat)}"><a class="wrow" href="${projectUrl(p)}" data-id="${esc(p.id)}">
      <span class="wrow__title">${esc(p.title)}</span>
      <span class="wrow__cat serif">${esc(CATS[p.cat] || "")}</span>
      <span class="wrow__year small">${esc(p.year)}</span>
    </a></li>`).join("");
  initWorksFloat(list);

  const cats = [["", "Alle", PROJECTS.length], ...DISCIPLINES.map((d) => [d.cat, CATS[d.cat], PROJECTS.filter((p) => p.cat === d.cat).length])];
  filter.innerHTML = cats.map(([cat, name, n]) =>
    `<button type="button" data-w-cat="${esc(cat)}" aria-pressed="${cat === ""}">${esc(name)}<sup>${n}</sup></button>`).join("");

  const apply = (cat) => {
    $$("[data-w-cat]", filter).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wCat === cat)));
    let pos = 0;
    $$(".card", grid).forEach((c) => {
      const hide = !!cat && c.dataset.cat !== cat;
      c.classList.toggle("is-hidden", hide);
      if (!hide) c.dataset.pos = pos++ % 4;
    });
    $$("li", list).forEach((li) => (li.hidden = !!cat && li.dataset.cat !== cat));
    $("[data-w-count]").textContent = cat ? `${CATS[cat]}: ${countText(PROJECTS.filter((p) => p.cat === cat).length)}` : "Alle Arbeiten";
    history.replaceState(null, "", cat ? `?d=${encodeURIComponent(cat)}` : location.pathname);
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  };
  filter.addEventListener("click", (e) => {
    const b = e.target.closest("[data-w-cat]");
    if (b) apply(b.dataset.wCat);
  });
  const initial = new URLSearchParams(location.search).get("d");
  apply(CATS[initial] ? initial : "");

  // Ansicht Bilder | Liste, gemerkt für den Besuch
  const setView = (view) => {
    $$("[data-w-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wView === view)));
    grid.hidden = view === "list";
    list.hidden = view !== "list";
    store.set("ar-works-view", view);
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  };
  $$("[data-w-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.wView)));
  setView(store.get("ar-works-view") === "list" ? "list" : "grid");
}

// Schwebende Vorschau der Liste: ein Bild pro Projekt, das passende wird beim Überfahren sichtbar
function initWorksFloat(list) {
  const float = $("[data-works-float]");
  if (!float || TOUCH || !hasGsap) return;
  float.innerHTML = PROJECTS.map((p) =>
    `<div class="media${mediaClass(p)}" data-for="${esc(p.id)}">${media(p, 400, 500, "320px", { role: "previewWorks" })}</div>`).join("");
  const xTo = gsap.quickTo(float, "x", { duration: 0.6, ease: "power3" });
  const yTo = gsap.quickTo(float, "y", { duration: 0.6, ease: "power3" });
  list.addEventListener("pointermove", (e) => { xTo(e.clientX); yTo(e.clientY); });
  list.addEventListener("pointerover", (e) => {
    const row = e.target.closest(".wrow");
    if (!row) return;
    if (!float.classList.contains("is-on")) { xTo(e.clientX, e.clientX); yTo(e.clientY, e.clientY); }   // erscheint direkt beim Zeiger
    $$("[data-for]", float).forEach((m) => m.classList.toggle("is-on", m.dataset.for === row.dataset.id));
    float.classList.add("is-on");
  });
  list.addEventListener("pointerleave", () => float.classList.remove("is-on"));
}

/* ── Wer (Startseite, gepflegt im CMS unter «Wer») ─────────────── */
function buildAbout() {
  const statement = $("[data-about-statement]");
  if (!statement) return;
  statement.textContent = ABOUT.statement || "";

  const portrait = $("[data-about-portrait]");
  portrait.hidden = !ABOUT.portrait;
  $(".media", portrait).innerHTML = ABOUT.portrait ? img(ABOUT.portrait, `Portrait von ${NAME}`, "(max-width: 760px) 100vw, 33vw") : "";
  $("figcaption", portrait).textContent = ABOUT.caption || "";

  const rows = (ABOUT.specs || []).filter(([k, v]) => k || v).map(([k, v]) => [esc(k), esc(v)]);
  if (ABOUT.status) rows.push(["Status", `<span class="dot"></span> ${esc(ABOUT.status)}`]);
  $("[data-about-specs]").innerHTML = specRows(rows);
}

/* ── Suchmaschinen: Titel, Beschreibung, Canonical, strukturierte Daten ── */
const absoluteUrl = (path) => new URL(path, `${location.origin}/`).href;

// Für Unterseiten, deren Inhalt erst per JS feststeht (Google führt das JavaScript aus)
function setMeta(title, description, canonicalPath) {
  const text = String(description).replace(/\s+/g, " ").trim();
  const short = text.length > 155 ? `${text.slice(0, 152).replace(/\s\S*$/, "")} …` : text;
  document.title = title;
  $('meta[name="description"]').content = short;
  $('meta[property="og:title"]')?.setAttribute("content", title);
  $('meta[property="og:description"]')?.setAttribute("content", short);
  const canonical = $('link[rel="canonical"]') || document.head.appendChild(Object.assign(document.createElement("link"), { rel: "canonical" }));
  canonical.href = canonicalPath ? absoluteUrl(canonicalPath) : location.href.split("#")[0];
}

// schema.org als JSON-LD — wird nicht ausgeführt, darum mit der Content-Security-Policy vereinbar
function structuredData(data) {
  if ($('script[type="application/ld+json"][data-ssr]')) return;   // hat render.php schon geliefert
  const el = document.createElement("script");
  el.type = "application/ld+json";
  el.textContent = JSON.stringify({ "@context": "https://schema.org", ...data });
  document.head.appendChild(el);
}

function buildPersonData() {
  if (!$("[data-about-statement]")) return;   // nur Startseite
  structuredData({
    "@type": "Person",
    name: NAME,
    url: absoluteUrl(""),
    image: ABOUT.portrait ? absoluteUrl(ABOUT.portrait) : undefined,
    description: ABOUT.statement,
    email: `mailto:${CONTACT_EMAIL}`,
    address: { "@type": "PostalAddress", addressLocality: "St.Gallen", addressCountry: "CH" },
    knowsAbout: Object.values(CATS),
    sameAs: SOCIAL.filter((s) => s.url).map((s) => s.url),
  });
}

/* ── Social-Links im Footer (gepflegt im CMS unter «Allgemein») ── */
function buildSocial() {
  const links = SOCIAL.filter((s) => s.label && s.url);
  $$("[data-social]").forEach((el) => {
    el.insertAdjacentHTML("beforeend", links.map((s) =>
      `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ${ARROW_OUT}</a>`).join(""));
    el.hidden = !links.length;
  });
}

/* ── Disziplinen (Startseite) ────────────────────────────────── */
// Bild hinter einer Disziplin: das erste Projekt mit eigener «Vorschau Startseite», sonst das erste Projekt
// der Disziplin mit seinem Keyvisual bzw. der Vorschau für «Zeig mal» (beide im Querformat)
function disciplineCover(ps) {
  const p = ps.find((q) => q.previewHome && q.images?.includes(q.previewHome)) || ps[0];
  if (!p) return null;
  return { p, role: ["previewHome", "keyvisual", "previewWorks"].find((r) => p[r] && p.images?.includes(p[r])) };
}

function buildDisciplines() {
  const list = $("[data-services]");
  if (!list) return;
  list.innerHTML = DISCIPLINES.map((d) => {
    const ps = PROJECTS.filter((p) => p.cat === d.cat);
    // Am Desktop füllt beim Überfahren ein Bild aus der Disziplin die ganze Zeile (am Handy nicht geladen, siehe CSS)
    const c = disciplineCover(ps);
    const bg = c ? `<div class="svc__bg" aria-hidden="true"><div class="media${mediaClass(c.p)}">${media(c.p, 1600, 600, "100vw", { role: c.role })}</div></div>` : "";
    return `
      <a class="svc" href="${disciplineUrl(d.cat)}" data-cursor="Öffnen"${c ? loopAttr(c.p, c.role) : ""}>
        ${bg}
        <div class="svc__head">
          <h3>${esc(CATS[d.cat])}</h3>
          <span class="serif svc__count">${countText(ps.length)}</span>
          <span class="svc__arrow" aria-hidden="true">→</span>
        </div>
        <div class="svc__body"><div>
          <div class="svc__content">
            <p>${esc(d.lead)}</p>
            <div class="tags small">${d.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
          </div>
        </div></div>
      </a>`;
  }).join("");
}

/* ── Disziplin-Unterseite ────────────────────────────────────── */
function buildSub() {
  if (PAGE !== "discipline") return;
  const i = DISCIPLINES.findIndex((d) => d.cat === SUB);
  if (i < 0) { location.replace("index.html#was"); return; }
  const d = DISCIPLINES[i];
  const name = CATS[SUB];
  const ps = PROJECTS.filter((p) => p.cat === SUB);

  setMeta(`${name} — ${NAME}`, d.lead);
  setPageName(name);
  $$("[data-d-index]").forEach((el) => (el.textContent = `Disziplin ${i + 1} von ${DISCIPLINES.length}`));

  $("[data-d-lead]").textContent = d.lead;
  $("[data-d-count]").textContent = countText(ps.length) + yearSpan(ps);
  $("[data-d-tags]").innerHTML = d.tags.map((t) => `<span>${esc(t)}</span>`).join("");
  $("[data-d-steps]").innerHTML = d.steps.map(([t, x], n) => `
    <div class="step"><span class="small">Schritt ${pad(n + 1)}</span><h3>${esc(t)}</h3><p>${esc(x)}</p></div>`).join("");
  $("[data-d-specs]").innerHTML = specRows([
    ["Disziplin", esc(name)], ["Tools", esc(d.tools)], ["Projekte", pad(ps.length)],
    ["Kontakt", `<a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)} ${ARROW_OUT}</a>`],
  ]);

  const ni = (i + 1) % DISCIPLINES.length;
  const next = $("[data-d-next]");
  next.href = disciplineUrl(DISCIPLINES[ni].cat);
  $("[data-d-next-label]").textContent = "Nächste Disziplin";
  $("[data-d-next-title]").textContent = CATS[DISCIPLINES[ni].cat];

  buildWork(ps);
}

function buildWork(list) {
  const grid = $("[data-work]");
  if (!grid) return;
  grid.innerHTML = list.map((p, j) => {
    const land = j % 4 === 1 || j % 4 === 2;
    const [W, H] = land ? [500, 400] : [400, 500];
    return `
      <a class="work__item" href="${projectUrl(p)}" data-pos="${j % 4}" data-cursor="Ansehen"${loopAttr(p, "previewDiscipline")}>
        <div class="work__frame"><div class="media${mediaClass(p)}" style="aspect-ratio:${W} / ${H}">${media(p, W, H, "(max-width: 760px) 100vw, 50vw", { role: "previewDiscipline" })}</div></div>
        <div class="work__meta">
          <h3>${esc(p.title)}</h3>
          <p class="serif">${esc([p.role, p.year].filter(Boolean).join(", "))}</p>
        </div>
      </a>`;
  }).join("");
  // Disziplin-Seite: Loops laufen automatisch, am Desktop solange sie im Bild sind, am Handy immer
  (TOUCH ? playAlways : playInView)($$(".work__item[data-loop]", grid));
}

/* ── Projektseite (vollflächig) ──────────────────────────────── */
function buildProject() {
  if (PAGE !== "project") return;
  const id = new URLSearchParams(location.search).get("p");
  const p = ALL_PROJECTS.find((x) => x.id === id);
  if (!p) { location.replace("index.html#was"); return; }
  const i = Math.max(0, PROJECTS.indexOf(p));
  const siblings = PROJECTS.filter((x) => x.cat === p.cat);
  const k = siblings.indexOf(p);

  setMeta(`${p.title} — ${NAME}`, plainText(p.desc) || `${p.title}: ${CATS[p.cat]}-Projekt von ${NAME}, ${p.year}.`);
  structuredData({
    "@type": "CreativeWork",
    name: p.title,
    description: plainText(p.desc),
    genre: CATS[p.cat],
    dateCreated: String(p.year || ""),
    image: p.images?.[0] ? absoluteUrl(stillOf(p.images[0])) : undefined,
    url: location.href,
    creator: { "@type": "Person", name: NAME, url: absoluteUrl("") },
  });
  setPageName(p.title);

  const back = $("[data-p-back]");
  back.href = disciplineUrl(p.cat);
  back.textContent = `← ${CATS[p.cat]}`;
  $("[data-p-count]").textContent = p.hidden ? "Entwurf, nur für dich sichtbar" : `Projekt ${k + 1} von ${siblings.length}`;
  $("[data-p-crumb-loader]").textContent = captionText(p);
  $("[data-p-role]").textContent = p.role;
  $("[data-p-meta]").textContent = captionText(p);

  // Aufbau: zuoberst die Filme, sonst das Keyvisual. Dann der Text, dann die Galerie.
  // Bilder mit einer Rolle (Titelbild = Vorschau im Slider, Vorschauen, Keyvisual) stehen nicht in der Galerie.
  const cover = $("[data-p-cover]");
  const [W, H] = SLIDER_MQ.matches ? [800, 1000] : [1600, 900];
  // Bilder, die im CMS auf «Nicht beschneiden» stehen, erscheinen vollständig (Plakate, Bilder mit Text)
  const full = new Set(p.full || []);
  const films = projectFilms(p).map(filmEmbed).filter(Boolean);
  const game = gamePath(p.game);
  const images = p.images || [];
  const roles = new Set([images[0], ...ROLES.map((r) => p[r])]);
  const gallery = images.filter((src) => !roles.has(src));
  const keyvisual = p.keyvisual && images.includes(p.keyvisual) ? p.keyvisual : "";
  // Ohne Film und Keyvisual: Hat das Projekt sonst nichts, springt das Titelbild (bzw. die Grafik) ein
  cover.hidden = films.length > 0 || !!game || (!keyvisual && gallery.length > 0);
  if (!cover.hidden) {
    cover.classList.toggle("is-full", full.has(keyvisual || images[0]));
    // render.php liefert ein Foto schon fertig mit (für den Seitenübergang): dann nicht noch einmal einsetzen
    const src = imageFor(p, "keyvisual") || p.filmThumb;
    if (!(src && cover.dataset.src === src && !isLoop(src))) {
      cover.innerHTML = `<div class="media${mediaClass(p)}">${media(p, W, H, "100vw", { eager: true, play: true, role: "keyvisual" })}</div>`;
    }
  }

  // Spiel: direkt spielbar im Hochformat, dazu ein Link fürs Vollbild (v. a. am Handy angenehmer)
  const gameBox = $("[data-p-game]");
  gameBox.hidden = !game;
  gameBox.innerHTML = game ? `
    <div class="pgame__frame"><iframe src="${esc(game)}" title="${esc(p.title)} (Spiel)" loading="lazy" allow="autoplay; fullscreen"></iframe></div>
    <a class="small" href="${esc(game)}" target="_blank" rel="noopener">Im Vollbild spielen ${ARROW_OUT}</a>` : "";

  // Filme: Player von YouTube/Vimeo direkt eingebettet, datensparsam (nocookie / dnt).
  // Er lädt erst, wenn er ins Bild scrollt.
  const filmBox = $("[data-p-film]");
  filmBox.hidden = !films.length;
  filmBox.innerHTML = films.map((film, n) => `
    <div class="pfilm__frame"><iframe src="${esc(film.src)}" title="${esc(p.title)}${films.length > 1 ? `, Film ${n + 1}` : ""} (${film.name})" loading="lazy" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe></div>`).join("");

  $("[data-p-desc]").innerHTML = linkify(p.desc);
  const specs = [["Kunde", esc(p.client)], ["Disziplin", esc(CATS[p.cat])], ["Jahr", esc(p.year)], ["Rolle", esc(p.role)], ["Tools", esc(p.tools)]];
  if (p.link) specs.push(["Link", `<a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.link.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))} ${ARROW_OUT}</a>`]);
  // PDFs (Plakate, Broschüren …): öffnen im neuen Tab, im Browser-eigenen Betrachter
  const docs = (p.docs || []).filter((d) => d?.src);
  if (docs.length) specs.push([docs.length > 1 ? "PDFs" : "PDF", docs.map((d) =>
    `<a href="${esc(d.src)}" target="_blank" rel="noopener">${esc(d.title || "PDF ansehen")} ${ARROW_OUT}</a>`).join("<br />")]);
  $("[data-p-specs]").innerHTML = specRows(specs.filter(([, v]) => v));

  // Galerie: Querformat = ganze Breite, Hochformat = halbe Breite, zwei nebeneinander
  // (im CMS pro Bild wählbar; ältere Projekte ohne Wahl: jedes dritte Bild breit).
  // Von zwei Hochformaten nebeneinander rutscht das rechte etwas tiefer: ein ruhiger Rhythmus statt starrer Reihen.
  const isWide = (src, n) => (Array.isArray(p.wide) ? p.wide.includes(src) : n % 3 === 0);
  const galleryHTML = (list, from) => {
    let half = 0;
    return list.map((src, j) => {
      const n = from + j;
      const wide = isWide(src, n);
      half = wide ? 0 : half + 1;
      const cls = `${wide ? " is-wide" : ""}${half % 2 === 0 && half ? " is-offset" : ""}${full.has(src) ? " is-full" : ""}`;
      return `<figure class="pgallery__item${cls}"><div class="media${mediaClass(p)}">${mediaItem(src, `${p.title}, Bild ${n + 1}`, wide ? "(max-width: 760px) 100vw, 66vw" : "(max-width: 760px) 100vw, 33vw", { play: true })}</div></figure>`;
    }).join("");
  };
  // Einmal pro Projekt ein Bild über die ganze Breite, ohne Rand: das erste breite Querformat nach dem ersten Bild.
  // Es trennt die Galerie in zwei Teile, der zweite läuft ohne Steckbrief daneben auf derselben Linie weiter.
  const landscape = (src) => { const v = IMAGES[src]; return !v || v.w > v.h * 1.2; };
  const b = gallery.findIndex((src, n) => n > 0 && isWide(src, n) && !full.has(src) && landscape(src));
  const breakEl = $("[data-p-break]");
  breakEl.hidden = b < 0;
  breakEl.innerHTML = b < 0 ? "" : `<div class="media${mediaClass(p)}">${mediaItem(gallery[b], `${p.title}, Bild ${b + 1}`, "100vw", { play: true })}</div>`;
  $("[data-p-gallery]").innerHTML = galleryHTML(b < 0 ? gallery : gallery.slice(0, b), 0);
  const rest = b < 0 ? [] : gallery.slice(b + 1);
  $("[data-p-more]").hidden = !rest.length;
  $("[data-p-gallery-more]").innerHTML = galleryHTML(rest, b + 1);

  // Nächstes Projekt: innerhalb der Disziplin, sonst das nächste insgesamt
  const next = siblings.length > 1 ? siblings[(k + 1) % siblings.length] : PROJECTS[(i + 1) % PROJECTS.length];
  const nextEl = $("[data-p-next]");
  nextEl.hidden = !next;   // nur möglich, wenn alle anderen Projekte ausgeblendet sind
  if (!next) return;
  nextEl.href = projectUrl(next);
  $("[data-p-next-label]").textContent = "Nächstes Projekt";
  $("[data-p-next-title]").textContent = next.title;
  $("[data-p-next-media]").innerHTML = `<div class="media${mediaClass(next)}">${media(next, 400, 500, "(max-width: 760px) 34vw, 22vw", { role: "previewDiscipline" })}</div>`;
}

/* ── Zeilen-Split für Titel ──────────────────────────────────── */
function splitLines(el) {
  if (!el.dataset.src) el.dataset.src = el.innerHTML;
  el.innerHTML = el.dataset.src;
  const words = [];
  const parts = [];
  [...el.childNodes].forEach((n) => {
    // Geschützte Leerzeichen (&nbsp;) halten Wörter zusammen, z. B. «super gut.»
    n.textContent.split(/[^\S\u00a0]+/).filter(Boolean).forEach((word) => {
      const s = document.createElement("span");
      if (n.nodeType === 1) {
        const inner = document.createElement(n.tagName.toLowerCase());
        inner.className = n.className;
        inner.textContent = word;
        s.appendChild(inner);
      } else s.textContent = word;
      words.push(s);
      parts.push(s, document.createTextNode(" "));
    });
  });
  el.innerHTML = "";
  parts.forEach((p) => el.appendChild(p));

  const lines = [];
  let top = null;
  words.forEach((w) => {
    if (top === null || Math.abs(w.offsetTop - top) > 4) { lines.push([]); top = w.offsetTop; }
    lines[lines.length - 1].push(w);
  });
  el.innerHTML = "";
  lines.forEach((ws) => {
    const line = document.createElement("span");
    line.className = "line";
    const inner = document.createElement("span");
    ws.forEach((w, i) => { inner.appendChild(w); if (i < ws.length - 1) inner.appendChild(document.createTextNode(" ")); });
    line.appendChild(inner);
    el.appendChild(line);
  });
  return $$(".line > span", el);
}

/* ── Scroll-Animationen ──────────────────────────────────────── */
function revealOnEnter(trigger, targets, vars) {
  if (!trigger || !targets.length) return;
  ScrollTrigger.create({ trigger, start: "top 85%", once: true, onEnter: () => gsap.to(targets, vars) });
}

// Bewegung mit Absicht: Pro Seite gibt es einen Auftritt (Intro bzw. Seitenübergang). Beim Scrollen bewegen sich
// nur noch die grossen Überschriften, der Über-mich-Text und der Name im Footer. Bilder und Textblöcke sind einfach da.
function initScroll() {
  $$(".split").forEach((el) => {
    const inner = splitLines(el);
    gsap.set(inner, { yPercent: 110 });
    revealOnEnter(el, inner, { yPercent: 0, duration: 1.2, ease: "expo.out", stagger: 0.08 });
  });

  // Projektseite: Titelbild zoomt beim Scrollen leicht heraus, ausser es ist im CMS auf «Nicht beschneiden» gestellt.
  // Nicht nach einem Seitenübergang: Das Bild ist da gerade erst angekommen und soll nicht nochmals springen.
  const coverMedia = !document.documentElement.classList.contains("vt-in") && $(".pcover:not(.is-full) .media > *");
  if (coverMedia) {
    gsap.fromTo(coverMedia, { scale: 1.12 }, {
      scale: 1, ease: "none",
      scrollTrigger: { trigger: ".pcover", start: "top bottom", end: "bottom top", scrub: true },
    });
  }

  // Projektseite: Das grosse Bild beginnt auf der Breite des Rasters und wächst beim Scrollen bis an den Bildschirmrand
  const pbreak = $(".pbreak:not([hidden])");
  if (pbreak) {
    const pad = parseFloat(getComputedStyle($(".pbody")).paddingLeft) || 24;   // Seitenrand = Abstand des Rasters zum Rand
    const trig = { trigger: pbreak, start: "top bottom", end: "top 20%", scrub: true };
    gsap.fromTo(pbreak, { clipPath: `inset(0px ${pad}px)` }, { clipPath: "inset(0px 0px)", ease: "none", scrollTrigger: trig });
    gsap.fromTo($(".media > *", pbreak), { scale: 1.15 }, { scale: 1, ease: "none", scrollTrigger: { ...trig, end: "bottom top" } });
  }

  // Über-mich-Text: Wort für Wort beim Scrollen
  const st = $("[data-words]");
  if (st) {
    // Leerzeile im CMS = neuer Absatz; jedes Wort einzeln, damit es beim Scrollen aufleuchten kann.
    // Die letzten zwei Wörter hängen mit einem geschützten Leerzeichen zusammen: kein Wort steht allein auf der letzten Zeile.
    st.innerHTML = st.textContent.trim().split(/\n\s*\n/).map((para) => {
      const ws = para.trim().split(/\s+/).map((w) => `<span class="w">${esc(w)}</span>`);
      return ws.length > 2 ? `${ws.slice(0, -2).join(" ")} ${ws.slice(-2).join("&nbsp;")}` : ws.join("&nbsp;");
    }).join(`<span class="para-break"></span>`);
    const words = $$(".w", st);
    ScrollTrigger.create({
      trigger: st,
      start: "top 80%",
      end: "bottom 45%",
      scrub: true,
      onUpdate: (s) => {
        const n = Math.round(s.progress * words.length);
        words.forEach((w, i) => (w.style.opacity = i < n ? 1 : ""));
      },
    });
  }

  // Footer-Name steigt Buchstabe für Buchstabe
  const fc = $$(".footer__name .c");
  gsap.set(fc, { yPercent: NAME_HIDDEN });
  revealOnEnter($(".footer__name"), fc, { yPercent: 0, duration: 1, ease: "expo.out", stagger: 0.03 });

  // Hero-Name leichter Parallax beim Rausscrollen (nicht am Handy: ruckelt dort mit der Adressleiste)
  if (!TOUCH) gsap.to(".hero__name", {
    yPercent: 30,
    ease: "none",
    scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
  });

  // Nav-Zustände
  const nav = $(".nav");
  ScrollTrigger.create({ start: 40, onToggle: (s) => nav.classList.toggle("is-scrolled", s.isActive) });
  ScrollTrigger.create({
    trigger: "#kontakt",
    start: "top 50px",
    end: "bottom top",
    onToggle: (s) => { nav.classList.toggle("is-dark", s.isActive); cursor.classList.toggle("is-light", s.isActive); },
  });
}

/* ── Cursor ──────────────────────────────────────────────────── */
const cursor = $(".cursor");
function initCursor() {
  if (TOUCH) return;
  const label = $(".cursor__label");
  const xTo = gsap.quickTo(cursor, "x", { duration: 0.35, ease: "power3" });
  const yTo = gsap.quickTo(cursor, "y", { duration: 0.35, ease: "power3" });
  cursor.classList.add("is-hidden");
  addEventListener("pointermove", (e) => { xTo(e.clientX); yTo(e.clientY); cursor.classList.remove("is-hidden"); });
  document.addEventListener("mouseleave", () => cursor.classList.add("is-hidden"));
  document.addEventListener("pointerover", (e) => {
    const t = e.target.closest("[data-cursor]");
    cursor.classList.toggle("is-view", !!t);
    cursor.classList.toggle("is-invert", !!t && t.matches(".svc, .next"));
    if (t) label.textContent = t.dataset.cursor;
  });
}

/* ── Uhr ─────────────────────────────────────────────────────── */
function initClock() {
  const fmt = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const els = $$("[data-clock]");
  const tick = () => { const t = fmt.format(new Date()); els.forEach((e) => (e.textContent = t)); };
  tick();
  setInterval(tick, 1000);
}

/* ── Kontaktformular (öffnet Mail-Programm) ──────────────────── */
function initForm() {
  const form = $("[data-form]");
  if (!form) return;
  const status = $("[data-status]");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let ok = true;
    $$("[required]", form).forEach((f) => {
      const valid = f.value.trim() && f.checkValidity();
      f.classList.toggle("is-invalid", !valid);
      if (!valid) ok = false;
    });
    if (!ok) { status.textContent = "Da fehlt noch etwas: Name, E-Mail und ein paar Worte zum Projekt."; return; }

    const d = new FormData(form);
    const body = [
      `Name: ${d.get("name")}`,
      `E-Mail: ${d.get("email")}`,
      "",
      d.get("message"),
    ].join("\n");
    location.href = `mailto:${encodeURIComponent(CONTACT_EMAIL).replace("%40", "@")}?subject=${encodeURIComponent(`Projektanfrage — ${d.get("name")}`)}&body=${encodeURIComponent(body)}`;
    status.textContent = "Dein Mail-Programm geht gleich auf …";
  });
  form.addEventListener("input", (e) => e.target.classList.remove("is-invalid"));
}

/* ── Farbschalter Orange / Pink ──────────────────────────────── */
// Alles (auch die Platzhalter-Grafiken) hängt an der CSS-Variable --bx und färbt sich selbst um
function initTheme() {
  const root = document.documentElement;
  const meta = $('meta[name="theme-color"]');
  const btns = $$("[data-theme-toggle]");
  const sync = () => {
    const pink = root.dataset.theme === "pink";
    btns.forEach((b) => {
      b.setAttribute("aria-pressed", pink);
      $("[data-theme-label]", b).textContent = pink ? "Pink" : "Orange";
    });
    meta?.setAttribute("content", getComputedStyle(root).getPropertyValue("--bx").trim());
  };
  btns.forEach((b) => b.addEventListener("click", () => {
    const pink = root.dataset.theme !== "pink";
    root.classList.add("theme-anim");
    if (pink) root.dataset.theme = "pink"; else delete root.dataset.theme;
    try { localStorage.setItem("ar-theme", pink ? "pink" : "orange"); } catch {}
    sync();
    setTimeout(() => root.classList.remove("theme-anim"), 600);
  }));
  sync();
}

/* ── Tastatur: G = Raster ─────────────────────────────────────── */
addEventListener("keydown", (e) => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
  if (!typing && (e.key === "g" || e.key === "G")) $(".grid-overlay").classList.toggle("is-on");
});

/* ── Intro / Loader ──────────────────────────────────────────── */
function unlock() {
  document.body.classList.remove("is-loading");
  introDone = true;
  store.set("ar-seen", "1");
  lenis?.start();
  if (hasGsap) ScrollTrigger.refresh();
}

function jumpTo(target) {
  if (lenis) lenis.scrollTo(target, { immediate: true, force: true });
  else window.scrollTo(0, target.offsetTop);
}

function intro() {
  const loader = $(".loader");
  const hName = $(".hero__name");
  const lChars = $$(".loader__name .c");
  const countEl = $("[data-count]");
  const hashTarget = location.hash.length > 1 ? $(location.hash) : null;
  // Erster Besuch direkt auf einer Unterseite: etwas kürzerer Loader
  const fast = !!SUB || PAGE === "works" || PAGE === "legal";
  const D = fast ? 0.9 : 2.4;

  if (reduced || !hasGsap) {
    loader?.remove();
    unlock();
    if (hashTarget) jumpTo(hashTarget);
    return;
  }

  // Ankunft mit Seitenübergang: kein Vorhang, das Bild ist schon da. Nur der Titel steigt Buchstabe für Buchstabe auf.
  if (document.documentElement.classList.contains("vt-in")) {
    const hChars = $$(".hero__name .c");
    loader?.remove();
    if (!hashTarget) {
      gsap.set(hChars, { yPercent: NAME_HIDDEN });
      gsap.set(".hero .reveal-up", { yPercent: 120 });
    }
    unlock();
    if (hashTarget) { jumpTo(hashTarget); return; }
    gsap.to(hChars, { yPercent: 0, duration: 0.9, ease: "expo.out", stagger: 0.015, delay: 0.15 });
    gsap.to(".hero .reveal-up", { yPercent: 0, duration: 0.9, ease: "expo.out", stagger: 0.05, delay: 0.3 });
    return;
  }

  // Seitenwechsel: nur Vorhang auf + Titel kurz hochschieben
  if (QUICK) {
    const hChars = $$(".hero__name .c");
    const items = ".hero .card, .hero__tags > *, .pfilm, .pcover";
    if (hashTarget) { unlock(); jumpTo(hashTarget); }
    else {
      gsap.set(hChars, { yPercent: NAME_HIDDEN });
      gsap.set(".hero .reveal-up", { yPercent: 120 });
      gsap.set(items, { opacity: 0, y: 40 });
    }
    const tl = gsap.timeline();
    tl.to(loader, { autoAlpha: 0, duration: 0.35, ease: "power2.out" })
      .add(() => { loader.remove(); if (!hashTarget) unlock(); });
    if (!hashTarget) {
      tl.to(hChars, { yPercent: 0, duration: 0.9, ease: "expo.out", stagger: 0.015 }, 0.1)
        .to(".hero .reveal-up", { yPercent: 0, duration: 0.9, ease: "expo.out", stagger: 0.05 }, 0.25)
        .to(items, { opacity: 1, y: 0, duration: 0.9, ease: "expo.out", stagger: 0.03 }, 0.3);
    }
    return;
  }

  const count = { v: 0 };
  const tl = gsap.timeline({ delay: 0.1 });
  gsap.set(lChars, { yPercent: NAME_HIDDEN });
  tl.to(lChars, { yPercent: 0, duration: fast ? 0.8 : 1.1, ease: "expo.out", stagger: fast ? 0.025 : 0.035 }, 0)
    .to(count, { v: 100, duration: D, ease: "power2.inOut", onUpdate: () => (countEl.textContent = pad(Math.round(count.v), 3)) }, 0.1)
    .to(".loader__bar span", { scaleX: 1, duration: D, ease: "power2.inOut" }, 0.1);

  // Ankunft mit Anker (z. B. index.html#kontakt): direkt dorthin, dann aufdecken
  if (hashTarget) {
    tl.add(() => { unlock(); jumpTo(hashTarget); })
      .to(loader, { opacity: 0, duration: 0.5, ease: "power2.out" })
      .add(() => loader.remove());
    return;
  }

  const r = hName.getBoundingClientRect();
  gsap.set(hName, { y: innerHeight / 2 - (r.top + r.height / 2), scale: 0.4 });
  gsap.set(".hero .reveal-up", { yPercent: 120 });
  gsap.set(".hero .card, .hero__tags > *", { opacity: 0, y: 60, scale: 0.95 });
  if ($(".pcover")) gsap.set(".pfilm, .pcover", { opacity: 0, y: 80 });
  gsap.set(".nav", { yPercent: -100, opacity: 0 });

  // Loader-Name liegt deckungsgleich über dem Hero-Namen → Loader ausblenden, Name wächst
  tl.to(".loader__row, .loader__bottom, .loader__bar", { opacity: 0, duration: 0.4 }, "+=0.15")
    .set(loader, { autoAlpha: 0 })
    .to(hName, { y: 0, scale: 1, duration: 1.5, ease: "expo.inOut" })
    .to(".nav", { yPercent: 0, opacity: 1, duration: 1, ease: "expo.out" }, "-=0.55")
    .to(".hero .reveal-up", { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: 0.08 }, "<")
    .to(".hero .card, .hero__tags > *", { opacity: 1, y: 0, scale: 1, duration: 1.2, ease: "expo.out", stagger: 0.05 }, "<0.1")
    .add(() => { loader.remove(); unlock(); }, "-=0.6");
  if ($(".pcover")) tl.to(".pfilm, .pcover", { opacity: 1, y: 0, duration: 1.3, ease: "expo.out", stagger: 0.1 }, "-=1.4");
}

/* ── Boot ────────────────────────────────────────────────────── */
initTheme();
initMenu();
initClock();
initForm();
initLinks();

// Eigene Statistik: Seitenaufruf melden (ohne Cookies, siehe api/stats.php). Herkunft nur von fremden Seiten.
function track() {
  const data = JSON.stringify({ p: location.pathname + location.search, r: document.referrer, t: navigator.maxTouchPoints > 1 });
  navigator.sendBeacon?.("api/track.php", new Blob([data], { type: "application/json" }));
}

Promise.all([loadContent(), document.fonts.ready]).then(() => {
  track();
  buildProject();
  buildSub();
  buildNames();
  buildSlider();
  buildWorks();
  buildLegal();
  buildDisciplines();
  buildAbout();
  buildSocial();
  buildPersonData();
  fitNames();
  sizeSlider();
  initNameLoop();

  if (!hasGsap) {
    intro();
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  // Ein- und ausfahrende Adressleiste am Handy löst sonst ständig Neuberechnungen aus
  ScrollTrigger.config({ ignoreMobileResize: true });

  if (window.Lenis && !reduced && !TOUCH) {
    lenis = new Lenis({ lerp: 0.09 });
    lenis.stop();
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  initSlider();
  initLoopHover();
  initCursor();
  initScroll();
  intro();

  let rt;
  let lastWidth = innerWidth;
  addEventListener("resize", () => {
    // Am Handy ändert sich beim Scrollen nur die Höhe (Adressleiste) — dann nichts neu berechnen
    if (TOUCH && innerWidth === lastWidth) return;
    lastWidth = innerWidth;
    clearTimeout(rt);
    rt = setTimeout(() => {
      fitNames();
      sizeSlider();
      nameLoop?.();
      if (introDone) ScrollTrigger.refresh();
    }, 150);
  });
}).catch((e) => {
  console.error(e);
  $(".loader")?.remove();
  unlock();
});
