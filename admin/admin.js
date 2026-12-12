/* ==========================================================================
   CMS für das Portfolio — läuft online unter /admin.
   Speichert über api/admin.php: Texte in content/data.json,
   Bilder in content/img/, Galerien in storage/ (von aussen gesperrt).
   ========================================================================== */

const MAX_SIDE = 2400;          // längste Bildseite in px
const JPEG_QUALITY = 0.85;
let chunkSize = 2 * 1024 * 1024;      // Galerie-Uploads in Stücken; Grösse meldet der Server (max. 8 MB)

let state = null;
let dirty = false;
let current = 0;                 // Index des gewählten Projekts
let filter = "";
let csrf = "";
let viewer = false;              // Zugang «nur ansehen»: alles sichtbar, Speichern aus (der Server lehnt Änderungen ohnehin ab)

function setViewer(on) {
  viewer = !!on;
  document.body.classList.toggle("is-viewer", viewer);
  $("[data-viewer]").hidden = !viewer;
}

/* ── Server ──────────────────────────────────────────────────── */
async function api(action, body) {
  const opts = { method: body ? "POST" : "GET", headers: { "X-CSRF": csrf } };
  if (body instanceof FormData) opts.body = body;
  else if (body) {
    opts.body = JSON.stringify(body);
    opts.headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`api/admin.php?a=${action}`, opts);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && action !== "login") showLogin();
  if (!res.ok) throw new Error(data.error || `Serverfehler (${res.status})`);
  return data;
}

// Leeres Projekt: Standardwerte für neue Projekte und für Felder, die ältere Projekte noch nicht haben
const blankProject = () => ({
  title: "", cat: "branding", year: new Date().getFullYear(), hidden: false, client: "", role: "", tools: "", desc: "",
  link: "", videos: [], game: "", art: 0, images: [], full: [], wide: [],
  previewWorks: "", previewDiscipline: "", previewHome: "", keyvisual: "", slug: "", docs: [],
});

// Bildrollen pro Projekt (je ein Bild): eigene Vorschauen und Keyvisual. Ohne Wahl gilt das Titelbild.
const IMAGE_USES = { keyvisual: "Keyvisual", previewWorks: "Vorschau «Zeig mal»", previewDiscipline: "Vorschau Disziplin", previewHome: "Vorschau Startseite" };
const usesOf = (p, src) => Object.keys(IMAGE_USES).filter((u) => p[u] === src);

function normalize(d) {
  d.SOCIAL ??= [];
  d.IMPRINT_ADDRESS ??= "";
  d.FOOTER_LOOP ??= "";
  d.ABOUT = { statement: "", portrait: "", caption: "", specs: [], status: "", ...d.ABOUT };
  d.PROJECTS = d.PROJECTS.map(({ video, ...p }) => ({
    ...blankProject(), ...p,
    // Früher ein einzelner Film («video»), jetzt eine Liste
    videos: Array.isArray(p.videos) ? p.videos : video ? [video] : [],
    // Galerie-Layout: Projekte ohne eigene Wahl behalten ihr bisheriges Muster (jedes dritte Bild breit)
    wide: Array.isArray(p.wide) ? p.wide : (p.images || []).filter((_, i) => i > 0 && (i - 1) % 3 === 0),
  }));
  return d;
}

function markDirty() {
  // Einmal sagen, dass Ausprobieren erlaubt ist, aber nichts bleibt
  if (viewer) { if (!markDirty.told) toast("Nur zum Anschauen: Du kannst alles ausprobieren, gespeichert wird nichts."); markDirty.told = true; return; }
  dirty = true;
  updateStatus();
}

/* ── Login ───────────────────────────────────────────────────── */
function showLogin(message = "") {
  $("[data-login]").hidden = false;
  $("[data-login-error]").textContent = message;
  $("[data-login-form] input").focus();
}

$("[data-login-form]").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = e.target.password;
  try {
    const s = await api("login", { password: input.value });
    csrf = s.csrf;
    setViewer(s.viewer);
    input.value = "";
    $("[data-login]").hidden = true;
    // Abgemeldet während der Arbeit (Sitzung abgelaufen): Ungespeichertes bleibt, nur nochmals speichern
    if (state && dirty) toast("Wieder angemeldet. Deine Änderungen sind noch da, bitte nochmals speichern.");
    else await start();
  } catch (err) {
    $("[data-login-error]").textContent = err.message;
    input.select();
  }
});

$("[data-logout]").addEventListener("click", async () => {
  if (dirty && !confirm("Es gibt ungespeicherte Änderungen. Trotzdem abmelden?")) return;
  await api("logout", {}).catch(() => {});
  dirty = false;
  location.reload();
});

/* ── Speichern ───────────────────────────────────────────────── */
async function save() {
  if (viewer) { toast("Nur zum Anschauen: Mit diesem Zugang lässt sich nichts speichern."); return; }
  try {
    await api("save", state);
    dirty = false;
    updateStatus(`Gespeichert ${new Date().toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })}`);
    toast("Gespeichert — ist sofort auf der Website.");
  } catch (e) {
    toast(`Speichern fehlgeschlagen: ${e.message}`);
  }
}

/* ── Bilder ──────────────────────────────────────────────────── */
// Grosse Bilder werden verkleinert und als JPEG hochgeladen, kleine unverändert
async function prepareImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size < 1.5e6) return file;
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", JPEG_QUALITY));
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

// Video-Loops liegen in derselben Liste wie Bilder (isLoop, loopPoster, stillOf: js/utils.js)
const isLoopFile = (f) => f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
const MAX_LOOP_MB = 60;

// Datei in Stücken hochladen (umgeht Upload-Limits des Servers); gibt die Antwort aufs letzte Stück zurück
async function uploadChunks(action, file, fields, onProgress) {
  const total = Math.max(1, Math.ceil(file.size / chunkSize));
  const id = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(36).padStart(2, "0")).join("").slice(0, 24);
  let res;
  for (let i = 0; i < total; i++) {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    form.append("upload", id);
    form.append("index", i);
    form.append("total", total);
    form.append("chunk", file.slice(i * chunkSize, (i + 1) * chunkSize), "chunk");
    res = await api(action, form);
    onProgress?.((i + 1) / total);
  }
  return res;
}

async function uploadLoop(file, title, onProgress) {
  if (file.size > MAX_LOOP_MB * 1024 * 1024) throw new Error(`Loop ist zu gross (max. ${MAX_LOOP_MB} MB). Kürzer oder kleiner exportieren.`);
  // Zuerst prüfen, ob der Browser das Video abspielen kann — dabei entsteht gleich das Standbild
  const poster = await videoPoster(file).catch(() => null);
  if (!poster) throw new Error("Dieses Video kann der Browser nicht abspielen (z. B. HEVC oder ProRes). Bitte als MP4 mit H.264 exportieren.");
  // MOV/M4V mit H.264 sind technisch MP4 — als .mp4 ablegen, damit jeder Browser sie abspielt
  const name = /\.webm$/i.test(file.name) ? file.name : file.name.replace(/\.\w+$/, "") + ".mp4";
  const res = await uploadChunks("loop-chunk", file, { name, title }, onProgress);
  const form = new FormData();
  form.append("path", res.path);
  form.append("poster", poster, "poster.jpg");
  await api("loop-poster", form).catch(() => {});
  return res.path;
}

// Querformat? (für das Galerie-Layout neuer Bilder) — Bilder direkt, Loops über ihr Standbild
async function isLandscape(blob) {
  try {
    const bmp = await createImageBitmap(blob);
    return bmp.width > bmp.height;
  } catch { return false; }
}

const MAX_PDF_MB = 40;
const isPdfFile = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

// PDFs zum Projekt hochladen (in Stücken, wie Loops); die Bezeichnung ist zuerst der Dateiname
async function addDocs(files) {
  const pdfs = [...files].filter(isPdfFile);
  const skipped = [...files].filter((f) => !pdfs.includes(f));
  if (skipped.length) toast(`Nur PDF-Dateien: ${skipped.map((f) => f.name).join(", ")}`);
  if (!pdfs.length) return;
  const p = state.PROJECTS[current];
  const drop = $("[data-pdf-drop]");
  drop?.classList.add("is-busy");
  let added = 0;
  for (const [n, f] of pdfs.entries()) {
    const label = `PDF ${n + 1} von ${pdfs.length} wird hochgeladen`;
    try {
      if (f.size > MAX_PDF_MB * 1024 * 1024) throw new Error(`zu gross (max. ${MAX_PDF_MB} MB). Für das Web verkleinert exportieren.`);
      const res = await uploadChunks("pdf-chunk", f, { name: f.name }, (x) => { if (drop) drop.querySelector("strong").textContent = `${label} … ${Math.round(x * 100)} %`; });
      p.docs.push({ src: res.path, title: f.name.replace(/\.pdf$/i, "") });
      added++;
    } catch (e) {
      toast(`«${f.name}»: ${e.message}`);
    }
  }
  if (added) {
    markDirty();
    toast(`${added} PDF${added === 1 ? "" : "s"} hochgeladen — Speichern nicht vergessen`);
  }
  renderEditor();
}

async function addImages(files) {
  const all = [...files];
  // PDFs, die ins Bilderfeld gezogen werden, landen bei den PDFs
  const pdfs = all.filter(isPdfFile);
  if (pdfs.length) await addDocs(pdfs);
  all.splice(0, all.length, ...all.filter((f) => !isPdfFile(f)));
  if (!all.length) return;
  const imgs = all.filter((f) => f.type.startsWith("image/") || isLoopFile(f));
  // Nichts stillschweigend ignorieren: sagen, welche Dateien nicht gehen
  const skipped = all.filter((f) => !imgs.includes(f));
  if (skipped.length) toast(`Nicht unterstützt: ${skipped.map((f) => f.name).join(", ")} (erlaubt: Bilder und Videos MP4, MOV, M4V, WebM)`);
  if (!imgs.length) return;
  const p = state.PROJECTS[current];
  const drop = $("[data-drop]");
  drop?.classList.add("is-busy");
  let added = 0;
  for (const [n, f] of imgs.entries()) {
    const label = `${isLoopFile(f) ? "Loop" : "Bild"} ${n + 1} von ${imgs.length} wird hochgeladen`;
    if (drop) drop.querySelector("strong").textContent = `${label} …`;
    try {
      if (isLoopFile(f)) {
        const path = await uploadLoop(f, p.title, (x) => { if (drop) drop.querySelector("strong").textContent = `${label} … ${Math.round(x * 100)} %`; });
        p.images.push(path);
        if (await isLandscape(await fetch(loopPoster(path)).then((r) => r.blob()).catch(() => null))) p.wide.push(path);
      } else {
        const form = new FormData();
        form.append("file", await prepareImage(f));
        form.append("title", p.title);
        const path = (await api("upload", form)).path;
        p.images.push(path);
        if (await isLandscape(f)) p.wide.push(path);
      }
      added++;
    } catch (e) {
      toast(`«${f.name}»: ${e.message}`);
    }
  }
  if (added) {
    markDirty();
    toast(`${added} ${added === 1 ? "Datei" : "Dateien"} hochgeladen — Speichern nicht vergessen`);
  }
  renderEditor();
  renderList();
}

const thumb = (p, W = 400, H = 500) =>
  p.images.length ? `<img src="${esc(stillOf(p.images[0]))}" alt="" />` : makeArt(p.cat, p.art, W, H, p.title);

/* ── UI: Kopfzeile, Hinweise ─────────────────────────────────── */
function updateStatus(text) {
  const el = $("[data-status]");
  el.classList.toggle("is-dirty", dirty);
  el.textContent = text || (dirty ? "Ungespeichert" : "Gespeichert");
  $("[data-save]").disabled = !dirty;
}

let toastTimer;
function toast(msg) {
  const t = $("[data-toast]");
  t.textContent = msg;
  t.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("is-on"), 3200);
}

/* ── UI: Projektliste ────────────────────────────────────────── */
function renderFilter() {
  const count = (c) => state.PROJECTS.filter((p) => !c || p.cat === c).length;
  $("[data-filter]").innerHTML =
    `<button data-f="" class="${filter ? "" : "is-active"}">Alle ${pad(count())}</button>` +
    Object.entries(state.CATS).map(([k, v]) => `<button data-f="${esc(k)}" class="${filter === k ? "is-active" : ""}">${esc(v)} ${pad(count(k))}</button>`).join("");
}

function visible() {
  return state.PROJECTS.map((p, i) => ({ p, i })).filter(({ p }) => !filter || p.cat === filter);
}

function renderList() {
  renderFilter();
  const list = visible();
  $("[data-items]").innerHTML = list.length ? list.map(({ p, i }) => `
    <li class="item${i === current ? " is-active" : ""}${p.hidden ? " is-hidden" : ""}" data-i="${i}">
      <div class="item__thumb">${thumb(p)}</div>
      <div>
        <div class="item__title">${esc(p.title || "Ohne Titel")}${p.hidden ? ` <span class="item__draft mono">Entwurf</span>` : ""}</div>
        <div class="mono muted">${esc(state.CATS[p.cat])} · ${esc(p.year)} · ${p.images.length} Bild${p.images.length === 1 ? "" : "er"}</div>
      </div>
      <div class="item__move">
        <button data-move="-1" title="Nach oben">▲</button>
        <button data-move="1" title="Nach unten">▼</button>
      </div>
    </li>`).join("") : `<li class="empty muted">Noch keine Projekte in dieser Disziplin.</li>`;
}

/* ── UI: Editor ──────────────────────────────────────────────── */
// Hinweis unter dem Adressfeld: wie die Adresse lautet, und ob ein eigener Slug schon einem anderen Projekt gehört
// (der Server lehnt das Speichern dann ab, wie cleanData in api/admin.php)
function slugNote(p) {
  const owner = p.slug && state.PROJECTS.find((q) => q !== p && (q.slug || slugify(q.title)) === p.slug);
  if (owner) return `<b>Schon vergeben:</b> «${esc(p.slug)}» ist die Adresse von «${esc(owner.title || "Ohne Titel")}». Bitte eine andere wählen, sonst lässt sich nicht speichern.`;
  const id = projectIds(state.PROJECTS)[state.PROJECTS.indexOf(p)];
  return `Wird zu <b>projekt.html?p=${esc(id)}</b>. Leer = aus dem Titel. Ändern macht bestehende Links ungültig (Google, LinkedIn, verschickte Links).`;
}
// Abschnitt im Editor: Titel und eine Zeile Erklärung links, Felder rechts (auf schmalen Bildschirmen untereinander)
const section = (title, intro, body) => `
    <section class="sec">
      <header class="sec__head"><h2>${title}</h2>${intro ? `<p>${intro}</p>` : ""}</header>
      <div class="sec__body">${body}</div>
    </section>`;
// Ausführliche Erklärung, standardmässig zugeklappt
const help = (body) => `<details class="help"><summary class="mono">Wie funktioniert das?</summary><div>${body}</div></details>`;

function renderEditor() {
  const ed = $("[data-editor]");
  const p = state.PROJECTS[current];
  if (!p) {
    ed.innerHTML = `<div class="editor__head"><h1>Keine Projekte</h1></div><p>Lege mit «+ Neues Projekt» dein erstes Projekt an.</p>`;
    return;
  }
  const catOpts = Object.entries(state.CATS).map(([k, v]) => `<option value="${esc(k)}"${p.cat === k ? " selected" : ""}>${esc(v)}</option>`).join("");
  // Die Disziplin-Seite wechselt Hoch- und Querformat ab (wie buildWork in js/main.js): Positionen 2 und 3 von 4 sind quer
  const pos = state.PROJECTS.filter((q) => q.cat === p.cat).indexOf(p) % 4;
  const discFormat = pos === 1 || pos === 2 ? "Querformat 5:4" : "Hochformat 4:5";
  const hasFilm = p.videos.some(Boolean);

  // Bildkachel: Verschieben, Titelbild, Entfernen; darunter Breite in der Galerie und «Nicht beschneiden»
  const tile = (src, k) => {
    const uses = usesOf(p, src);
    const badges = [k === 0 ? "Titelbild" : "", ...uses.map((u) => IMAGE_USES[u])].filter(Boolean);
    const inGallery = k > 0 && !uses.length;
    return `
          <div class="img-wrap">
            <div class="img${p.full.includes(src) ? " is-full" : ""}">
              <img src="${esc(stillOf(src))}" alt="" />
              <span class="img__num mono" title="${isLoop(src) ? "Loop" : "Bild"} ${k + 1}">${k + 1}${isLoop(src) ? " ▶" : ""}</span>
              ${badges.length ? `<span class="img__badge mono">${badges.join(" · ")}</span>` : ""}
              <div class="img__tools">
                <span>
                  <button data-img="left" data-k="${k}" title="Nach vorne">←</button>
                  <button data-img="right" data-k="${k}" title="Nach hinten">→</button>
                </span>
                <span>
                  ${k ? `<button data-img="cover" data-k="${k}" title="Als Titelbild">★</button>` : ""}
                  <button data-img="del" data-k="${k}" title="Entfernen">✕</button>
                </span>
              </div>
            </div>
            <div class="img__opts">
              ${inGallery ? `<div class="seg img__layout mono" role="group" aria-label="Breite in der Galerie">
                <button type="button" data-layout="half" data-src="${esc(src)}" class="${p.wide.includes(src) ? "" : "is-active"}" title="Halbe Breite, zwei nebeneinander">Hoch</button>
                <button type="button" data-layout="wide" data-src="${esc(src)}" class="${p.wide.includes(src) ? "is-active" : ""}" title="Ganze Breite">Quer</button>
              </div>` : `<span class="img__layout mono muted">Nicht in der Galerie</span>`}
              <label class="check img__full mono"><input type="checkbox" data-full="${esc(src)}"${p.full.includes(src) ? " checked" : ""} /> Nicht beschneiden</label>
            </div>
          </div>`;
  };

  // Platz für eine Bildrolle: Vorschau des gewählten Bildes und Auswahl aus den Projektbildern
  const slot = (use, label, hint, none) => {
    const chosen = p[use] && p.images.includes(p[use]) ? p[use] : "";
    const shown = chosen || (none ? "" : p.images[0]);
    return `
          <div class="slot${chosen ? "" : " is-default"}">
            <div class="slot__img">${shown ? `<img src="${esc(stillOf(shown))}" alt="" />` : `<span class="mono muted">Keines</span>`}</div>
            <div class="slot__text">
              <strong>${label}</strong>
              <small>${hint}</small>
              <select data-use-select="${use}" aria-label="${esc(label)}">
                <option value="">${none || "Titelbild verwenden"}</option>
                ${p.images.map((src, k) => `<option value="${esc(src)}"${chosen === src ? " selected" : ""}>Bild ${k + 1}${k === 0 ? " (Titelbild)" : ""}${isLoop(src) ? " · Loop" : ""}</option>`).join("")}
              </select>
            </div>
          </div>`;
  };

  ed.innerHTML = `
    <button class="btn btn--sm editor__back" type="button" data-back>← Alle Projekte</button>
    <div class="editor__head">
      <div>
        <p class="mono muted" style="margin:0 0 8px">Projekt ${pad(current + 1)} / ${pad(state.PROJECTS.length)} · ${esc(state.CATS[p.cat])}</p>
        <h1 data-title-view>${esc(p.title || "Ohne Titel")}</h1>
      </div>
      <div class="actions">
        <div class="seg visibility mono" role="group" aria-label="Sichtbarkeit" title="Entwürfe erscheinen nirgends auf der Website, auch nicht in Sitemap und Suche">
          <button type="button" data-status="online" class="${p.hidden ? "" : "is-active"}">Online</button>
          <button type="button" data-status="draft" class="${p.hidden ? "is-active" : ""}">Entwurf</button>
        </div>
        <a class="btn btn--sm" href="projekt.html?p=${projectIds(state.PROJECTS)[current]}" target="_blank" rel="noopener" title="${p.hidden ? "Erst speichern, dann ansehen. Als Entwurf nur für dich sichtbar, solange du angemeldet bist." : "Erst speichern, dann ansehen"}">Ansehen ↗</a>
        <button class="btn btn--sm btn--danger" data-delete>Löschen</button>
      </div>
    </div>

    ${section("Grunddaten", "Erscheinen im Steckbrief und in den Übersichten.", `
      <div class="form">
        <label class="field field--4"><span class="mono">Titel</span>
          <input type="text" data-f="title" value="${esc(p.title)}" placeholder="z. B. Nordwand" /></label>
        <label class="field field--2"><span class="mono">Jahr</span>
          <input type="number" data-f="year" value="${esc(p.year)}" min="1990" max="2100" /></label>
        <label class="field field--3"><span class="mono">Disziplin</span>
          <select data-f="cat">${catOpts}</select></label>
        <label class="field field--3"><span class="mono">Rolle / Leistung</span>
          <input type="text" data-f="role" value="${esc(p.role)}" placeholder="z. B. Identität, Logo, Guidelines" /></label>
        <label class="field field--3"><span class="mono">Kunde <em>optional</em></span>
          <input type="text" data-f="client" value="${esc(p.client)}" placeholder="z. B. Bäckerei Müller" /></label>
        <label class="field field--3"><span class="mono">Tools</span>
          <input type="text" data-f="tools" value="${esc(p.tools)}" placeholder="z. B. Illustrator, Figma" /></label>
      </div>`)}

    ${section("Text", "Der grosse Text auf der Projektseite.", `
      <div class="form">
        <label class="field"><span class="mono">Beschreibung</span>
          <textarea data-f="desc" rows="5" placeholder="Worum geht es, was war deine Rolle, was ist das Besondere?">${esc(p.desc)}</textarea>
          <small>Link hinter ein Wort: <code>[Wort](https://…)</code></small></label>
        <div class="field">${help(`Das Wort kommt in eckige Klammern, direkt danach (ohne Leerzeichen) der Link in runden Klammern. Beispiel: <code>Die [Certum AG](https://www.certum.ch) sucht …</code>. Erlaubt sind nur https-Links. Eine Leerzeile beginnt einen neuen Absatz.`)}</div>
      </div>`)}

    ${section("Bilder & Loops", "Das erste Bild (★) ist das Titelbild. Die übrigen bilden die Galerie auf der Projektseite.", `
      <div class="drop" data-drop tabindex="0" role="button">
        <strong>Bilder hierher ziehen oder klicken</strong>
        <span class="mono muted">JPG, PNG, WebP, GIF · Loops: MP4, MOV, WebM (H.264, ohne Ton, max. 60 MB)</span>
      </div>
      ${p.images.length ? `<div class="images">${p.images.map(tile).join("")}</div>
      ${help(`<b>Hoch / Quer</b>: halbe oder ganze Breite in der Galerie. <b>Nicht beschneiden</b>: für Plakate oder Bilder mit Text, das Bild erscheint dann vollständig, ohne Zuschnitt und Zoom.
        Bilder, die als Titelbild, Keyvisual oder Vorschau dienen, stehen nicht noch einmal in der Galerie.
        Fotos sind überall farbig, nur im Slider der Startseite und auf «Zeig mal» schwarz-weiss, bis man mit der Maus darüberfährt (am Handy gleich farbig).`)}` : `
      <div class="placeholder">
        <div class="preview">${makeArt(p.cat, p.art, 400, 500, p.title)}</div>
        <div><p class="muted" style="margin:0 0 10px">Solange keine Bilder da sind, zeigt die Website diese Grafik.</p>
        <div class="seg"><button data-art="0" class="${p.art % 2 ? "" : "is-active"}">Variante A</button><button data-art="1" class="${p.art % 2 ? "is-active" : ""}">Variante B</button></div></div>
      </div>`}`)}

    ${p.images.length ? section("Vorschauen & Keyvisual", "Welches Bild wo erscheint. Ohne eigene Wahl gilt das Titelbild.", `
      <div class="slots">
        ${slot("keyvisual", "Keyvisual", hasFilm ? "Zuoberst auf der Projektseite. Wird nicht gezeigt, solange ein Film eingetragen ist." : "Gross zuoberst auf der Projektseite, vor dem Text.", "Kein Keyvisual")}
        ${slot("previewWorks", "Vorschau «Zeig mal»", "Raster auf «Zeig mal» · Querformat 4:3")}
        ${slot("previewDiscipline", "Vorschau Disziplin", `Disziplin-Seite · hier im ${discFormat}`)}
        ${slot("previewHome", "Vorschau Startseite", "Hover bei «Was»: füllt die ganze Zeile · breites Querformat · es zählt das erste Projekt der Disziplin, das hier ein Bild hat")}
      </div>`) : ""}

    ${section("Film, Spiel, Link & PDFs", "Alles optional.", `
      <div class="form">
        <div class="field field--3"><span class="mono">Filme · YouTube oder Vimeo</span>
          ${p.videos.map((url, k) => `
            <div class="pw">
              <input type="url" data-film="${k}" value="${esc(url)}" placeholder="https://vimeo.com/123456789" aria-label="Film ${k + 1}" />
              <button class="btn btn--sm btn--danger" type="button" data-film-del="${k}" title="Film entfernen">✕</button>
            </div>`).join("")}
          <div><button class="btn btn--sm" type="button" data-film-add>+ Film hinzufügen</button></div>
          <small>Zuoberst auf der Projektseite, in dieser Reihenfolge.</small></div>
        <label class="field field--3"><span class="mono">Spiel</span>
          <input type="text" data-f="game" value="${esc(p.game)}" placeholder="spiele/bring-me/" spellcheck="false" autocapitalize="off" />
          <small>Ordner eines eigenen Spiels unter spiele/ (kommt mit dem Code, nicht übers CMS). Erscheint zuoberst auf der Projektseite, im Hochformat.</small></label>
        <label class="field field--3"><span class="mono">Link</span>
          <input type="url" data-f="link" value="${esc(p.link)}" placeholder="https://…" />
          <small>Erscheint als «Link ↗», z. B. Behance oder Live-Website.</small></label>
        <div class="field"><span class="mono">PDFs</span>
          ${p.docs.map((d, k) => `
            <div class="pw">
              <input type="text" data-doc="${k}" value="${esc(d.title)}" placeholder="Bezeichnung, z. B. Broschüre" aria-label="Bezeichnung von PDF ${k + 1}" />
              <a class="btn btn--sm" href="${esc(d.src)}" target="_blank" rel="noopener">Ansehen ↗</a>
              <button class="btn btn--sm btn--danger" type="button" data-doc-del="${k}" title="PDF entfernen">✕</button>
            </div>`).join("")}
          <div class="drop drop--sm" data-pdf-drop tabindex="0" role="button">
            <strong>PDF hierher ziehen oder klicken</strong>
            <span class="mono muted">z. B. Plakat, Broschüre · max. ${MAX_PDF_MB} MB</span>
          </div>
          <small>Erscheinen im Steckbrief als Links, die Bezeichnung ist der Linktext.</small></div>
      </div>`)}

    ${section("Veröffentlichung", "Sichtbarkeit (oben: Online oder Entwurf) und Adresse der Projektseite.", `
      <div class="form">
        <label class="field"><span class="mono">Adresse <em>optional</em></span>
          <div class="slug"><span class="mono muted">alessiorosano.ch/projekt.html?p=</span>
            <input type="text" data-slug value="${esc(p.slug)}" placeholder="${esc(slugify(p.title))}" spellcheck="false" autocapitalize="off" /></div>
          <small data-slug-note>${slugNote(p)}</small></label>
      </div>`)}`;
}

/* ── Ablagefelder: Dateien hineinziehen, anklicken oder per Tastatur öffnen ── */
// Die Felder werden neu gezeichnet, darum hören die Events auf der umgebenden Ansicht (view)
function dropZone(view, selector, input, onFiles) {
  const pick = () => $(input).click();
  view.addEventListener("click", (e) => { if (e.target.closest(selector)) pick(); });
  view.addEventListener("keydown", (e) => {
    if (e.target.matches(selector) && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(); }
  });
  view.addEventListener("dragover", (e) => {
    const d = e.target.closest(selector);
    if (!d) return;
    e.preventDefault();
    d.classList.add("is-over");
  });
  view.addEventListener("dragleave", (e) => e.target.closest(selector)?.classList.remove("is-over"));
  view.addEventListener("drop", (e) => {
    const d = e.target.closest(selector);
    if (!d) return;
    e.preventDefault();
    d.classList.remove("is-over");
    onFiles(e.dataTransfer.files);
  });
  $(input).addEventListener("change", (e) => {
    onFiles(e.target.files);
    e.target.value = "";
  });
}

/* ── UI: Wer ─────────────────────────────────────────────────── */
function renderAbout() {
  const a = state.ABOUT;
  $("[data-about]").innerHTML = `
    <h1>Wer</h1>
    <p class="muted">Der Bereich «Wer» auf der Startseite: Text, Portrait und Steckbrief.</p>
    <div class="card">
      <h2>Text</h2>
      <div class="form">
        <label class="field"><span class="mono">Über mich</span>
          <textarea data-a="statement" rows="5">${esc(a.statement)}</textarea>
          <small>Erscheint gross und wird beim Scrollen Wort für Wort sichtbar. Leerzeile = neuer Absatz.</small></label>
      </div>
    </div>
    <div class="card">
      <h2>Portrait</h2>
      <div class="form">
        <div class="field field--2">
          ${a.portrait ? `<div class="img"><img src="${esc(a.portrait)}" alt="" />
            <div class="img__tools" style="opacity:1"><span></span><span><button data-about-remove title="Portrait entfernen">✕</button></span></div></div>` : ""}
          <div class="drop" data-about-drop tabindex="0" role="button" style="${a.portrait ? "margin-top:12px" : ""}">
            <strong>${a.portrait ? "Portrait ersetzen" : "Portrait hierher ziehen oder klicken"}</strong>
            <span class="mono muted">Hochformat 4:5, z. B. 1600 × 2000 px</span>
          </div>
        </div>
        <label class="field field--4"><span class="mono">Bildunterschrift</span>
          <input type="text" data-a="caption" value="${esc(a.caption)}" placeholder="z. B. PORTRAIT_01.JPG — 4:5" /></label>
      </div>
    </div>
    <div class="card">
      <h2>Steckbrief</h2>
      <div class="form">
        ${a.specs.map(([k, v], i) => `
          <label class="field field--2"><span class="mono">Bezeichnung</span>
            <input type="text" data-spec="${i}" data-sp="0" value="${esc(k)}" placeholder="z. B. Basis" /></label>
          <label class="field field--4"><span class="mono">Inhalt</span>
            <div class="pw">
              <input type="text" data-spec="${i}" data-sp="1" value="${esc(v)}" placeholder="z. B. St.Gallen, Schweiz" />
              <button class="btn btn--sm" type="button" data-spec-move="${i}" title="Nach oben">▲</button>
              <button class="btn btn--sm btn--danger" type="button" data-spec-del="${i}" title="Zeile entfernen">✕</button>
            </div></label>`).join("")}
        <div class="field"><div><button class="btn btn--sm" type="button" data-spec-add>+ Zeile hinzufügen</button></div></div>
        <label class="field field--4"><span class="mono">Status</span>
          <input type="text" data-a="status" value="${esc(a.status)}" placeholder="z. B. Offen für Projekte" />
          <small>Letzte Zeile mit pulsierendem Punkt. Leer lassen, um sie auszublenden.</small></label>
      </div>
    </div>`;
}

async function setPortrait(files) {
  const file = [...files].find((f) => f.type.startsWith("image/"));
  if (!file) return;
  const drop = $("[data-about-drop] strong");
  if (drop) drop.textContent = "Wird hochgeladen …";
  try {
    const form = new FormData();
    form.append("file", await prepareImage(file));
    form.append("title", "portrait");
    state.ABOUT.portrait = (await api("upload", form)).path;
    markDirty();
    toast("Portrait hochgeladen — Speichern nicht vergessen");
  } catch (e) {
    toast(e.message);
  }
  renderAbout();
}

const aboutView = $("[data-about]");
aboutView.addEventListener("input", (e) => {
  const { a, spec, sp } = e.target.dataset;
  if (a) state.ABOUT[a] = e.target.value;
  else if (spec !== undefined) state.ABOUT.specs[+spec][+sp] = e.target.value;
  else return;
  markDirty();
});
aboutView.addEventListener("click", (e) => {
  const S = state.ABOUT.specs;
  const del = e.target.closest("[data-spec-del]");
  const move = e.target.closest("[data-spec-move]");
  if (del) S.splice(+del.dataset.specDel, 1);
  else if (move) { const i = +move.dataset.specMove; if (i > 0) [S[i - 1], S[i]] = [S[i], S[i - 1]]; }
  else if (e.target.closest("[data-spec-add]")) S.push(["", ""]);
  else if (e.target.closest("[data-about-remove]")) state.ABOUT.portrait = "";
  else return;
  markDirty();
  renderAbout();
});
dropZone(aboutView, "[data-about-drop]", "[data-about-file]", setPortrait);

/* ── UI: Disziplinen & Allgemein ─────────────────────────────── */
// Welche Disziplinen aufgeklappt sind (bleibt beim Neuzeichnen erhalten)
const openDisciplines = new Set();
document.addEventListener("toggle", (e) => {
  const fold = e.target.closest?.("[data-fold]");
  if (fold) fold.open ? openDisciplines.add(fold.dataset.fold) : openDisciplines.delete(fold.dataset.fold);
}, true);

function renderDisciplines() {
  $("[data-disciplines]").innerHTML = `
    <h1>Disziplinen</h1>
    <p class="muted">Texte für «Was» auf der Startseite (beim Hover) und für die Disziplin-Seiten. Zum Bearbeiten aufklappen.</p>
    ${state.DISCIPLINES.map((d, i) => `
      <details class="card card--fold"${openDisciplines.has(d.cat) ? " open" : ""} data-fold="${esc(d.cat)}">
        <summary><h2><span class="mono muted">${pad(i + 1)}</span> <span data-cat-title="${esc(d.cat)}">${esc(state.CATS[d.cat])}</span></h2>
          <span class="card__peek muted">${esc(d.lead)}</span></summary>
        <div class="form">
          <label class="field field--3"><span class="mono">Name</span>
            <input type="text" data-cat-label="${esc(d.cat)}" value="${esc(state.CATS[d.cat])}" />
            <small>Adresse der Seite bleibt gleich: disziplin.html?d=${esc(d.cat)}</small></label>
          <label class="field"><span class="mono">Einleitung</span>
            <textarea data-di="${i}" data-dk="lead" rows="3">${esc(d.lead)}</textarea></label>
          <label class="field field--3"><span class="mono">Stichworte</span>
            <input type="text" data-di="${i}" data-dk="tags" value="${esc(d.tags.join(", "))}" />
            <small>Mit Komma trennen</small></label>
          <label class="field field--3"><span class="mono">Tools</span>
            <input type="text" data-di="${i}" data-dk="tools" value="${esc(d.tools)}" /></label>
          <div class="steps">${d.steps.map(([t, x], s) => `
            <label class="field"><span class="mono">Schritt ${pad(s + 1)}</span>
              <input type="text" data-di="${i}" data-ds="${s}" data-dp="0" value="${esc(t)}" />
              <textarea data-di="${i}" data-ds="${s}" data-dp="1">${esc(x)}</textarea></label>`).join("")}
          </div>
        </div>
      </details>`).join("")}`;
}

// Auswahl für den Loop im Footer-Namen: alle Bilder und Loops aus den Projekten, Loops zuerst
function footerOptions() {
  const all = state.PROJECTS.flatMap((p) => p.images.map((src) => ({ src, p })));
  all.sort((a, b) => isLoop(b.src) - isLoop(a.src));
  return all.map(({ src, p }) => `<option value="${esc(src)}"${src === state.FOOTER_LOOP ? " selected" : ""}>${esc(p.title)}${p.hidden ? " (Entwurf)" : ""}, ${isLoop(src) ? "Loop" : "Bild"} ${esc(src.split("/").pop())}</option>`).join("");
}

function renderGeneral() {
  $("[data-general]").innerHTML = `
    <h1>Allgemein</h1>
    <p class="muted">Einstellungen für die ganze Website.</p>
    <div class="card">
      <div class="form">
        <label class="field field--4"><span class="mono">Kontakt-E-Mail</span>
          <input type="email" data-g="CONTACT_EMAIL" value="${esc(state.CONTACT_EMAIL)}" />
          <small>Hier landen die Anfragen aus dem Kontaktformular. Steht auch im Impressum.</small></label>
        <label class="field field--4"><span class="mono">Adresse fürs Impressum</span>
          <textarea data-g="IMPRINT_ADDRESS" rows="3" placeholder="Strasse Nr.&#10;PLZ Ort&#10;Schweiz">${esc(state.IMPRINT_ADDRESS)}</textarea>
          <small>Erscheint im Impressum und in der Datenschutzerklärung. Leer = «St.Gallen, Schweiz». In der Schweiz ist für Angebote im Internet eine vollständige Postadresse üblich.</small></label>
        <label class="field field--4"><span class="mono">Loop im Namen (Footer)</span>
          <select data-g="FOOTER_LOOP">
            <option value="">Keiner, Name bleibt weiss</option>
            ${footerOptions()}
          </select>
          <small>Läuft in den Buchstaben des grossen Namens unten auf jeder Seite. Am besten ein bewegter, farbiger Loop; Bilder gehen auch. Am Handy und bei «Bewegung reduzieren» erscheint das Standbild. Bilder aus Entwürfen erscheinen dort nicht.</small></label>
      </div>
    </div>
    <div class="card">
      <h2>Social-Links</h2>
      <p style="max-width:60ch;margin:0 0 16px">Erscheinen im Footer jeder Seite. Leere Zeilen werden nicht angezeigt; ohne Links verschwindet die Spalte.</p>
      <div class="form" data-social-list>
        ${state.SOCIAL.map((s, i) => `
          <label class="field field--2"><span class="mono">Name</span>
            <input type="text" data-si="${i}" data-sk="label" value="${esc(s.label)}" placeholder="z. B. Instagram" /></label>
          <label class="field field--4"><span class="mono">Link</span>
            <div class="pw">
              <input type="url" data-si="${i}" data-sk="url" value="${esc(s.url)}" placeholder="https://instagram.com/…" />
              <button class="btn btn--sm btn--danger" type="button" data-social-del="${i}" title="Link entfernen">✕</button>
            </div></label>`).join("")}
        <div class="field"><div><button class="btn btn--sm" type="button" data-social-add>+ Link hinzufügen</button></div></div>
      </div>
    </div>
    <div class="card">
      <h2>Backup</h2>
      <p style="max-width:60ch;margin:0 0 16px">
        Lädt alle Texte, Projektbilder und Galerie-Einstellungen als ZIP herunter (ohne die Galerie-Dateien selbst).
        Zusätzlich hebt der Server bei jedem Speichern die letzten 30 Stände auf.
      </p>
      <a class="btn" href="api/admin.php?a=export">Backup herunterladen ↓</a>
    </div>
    <div class="card">
      <h2>So funktioniert's</h2>
      <p style="max-width:60ch;margin:0">
        1. Projekte anlegen, Texte schreiben, Bilder hineinziehen — Bilder sind sofort hochgeladen.<br />
        2. <b>Speichern</b> (⌘S) — danach ist alles direkt auf der Website.<br />
        3. Galerien speichern sich selbst; Link und Passwort an Kund:innen weitergeben.
      </p>
    </div>`;
}

function renderAll() {
  renderList();
  renderEditor();
  renderDisciplines();
  renderAbout();
  renderGeneral();
  updateStatus();
}

/* ── Medien: alle hochgeladenen Fotos und Loops auf einen Blick (nur ansehen) ── */
let mediaFiles = null;           // Liste vom Server, wird beim Öffnen des Tabs geladen
let mediaFilter = "";
const MEDIA_KINDS = { image: "Fotos", loop: "Loops", film: "Film-Vorschauen", pdf: "PDFs" };

// Wo wird eine Datei verwendet? Zählt den aktuellen Stand im CMS, auch ungespeicherte Änderungen.
function mediaUsage() {
  const use = {};
  const add = (path, label) => (use[path] ??= []).push(label);
  state.PROJECTS.forEach((p) => {
    const name = p.title || "Ohne Titel";
    p.images.forEach((src, k) => add(src, `${name}${[k ? "" : "Titelbild", ...usesOf(p, src).map((u) => IMAGE_USES[u])].filter(Boolean).map((l) => ` (${l})`).join("")}`));
    (p.filmThumbs || []).forEach((src) => src && add(src, `${name} (Film)`));
    (p.docs || []).forEach((d) => add(d.src, `${name} (PDF)`));
  });
  if (state.ABOUT.portrait) add(state.ABOUT.portrait, "Wer: Portrait");
  return use;
}

async function loadMedia() {
  try { mediaFiles = await api("media"); } catch (err) { mediaFiles = []; toast(err.message); }
  renderMedia();
}

function renderMedia() {
  const box = $("[data-media]");
  if (!mediaFiles) { box.innerHTML = `<h1>Medien</h1><p class="muted">Lädt …</p>`; return; }
  const use = mediaUsage();
  const tests = { "": () => true, unused: (f) => !use[f.path], ...Object.fromEntries(Object.keys(MEDIA_KINDS).map((k) => [k, (f) => f.kind === k])) };
  const chip = (key, label) => {
    const n = mediaFiles.filter(tests[key]).length;
    return n || !key ? `<button data-media-filter="${key}" class="${mediaFilter === key ? "is-active" : ""}">${label} ${pad(n)}</button>` : "";
  };
  const list = mediaFiles.filter(tests[mediaFilter] || tests[""]);
  box.innerHTML = `
    <h1>Medien</h1>
    <p class="muted">Alle Fotos und Loops, die fürs Portfolio hochgeladen sind, die neusten zuerst. Ein Klick öffnet das Original. Dateien der Kunden-Galerien stehen unter «Galerien».</p>
    <div class="chips mono">${chip("", "Alle")}${Object.entries(MEDIA_KINDS).map(([k, v]) => chip(k, v)).join("")}${chip("unused", "Nicht verwendet")}</div>
    ${list.length ? `<div class="media-grid">${list.map((f) => `
      <div class="media-tile${use[f.path] ? "" : " is-unused"}">
        <a class="img" href="${esc(f.path)}" target="_blank" rel="noopener" title="Original öffnen">
          ${f.kind === "pdf" ? `<span class="media-tile__pdf mono">PDF</span>` : f.kind === "loop" && !f.thumb ? "" : `<img src="${esc(f.thumb || f.path)}" alt="" loading="lazy" />`}
          ${f.kind === "loop" ? `<span class="img__badge mono">▶ Loop</span>` : ""}
        </a>
        <span class="media-tile__name mono muted">${esc(f.path.split("/").pop())} · ${fmtBytes(f.size)}</span>
        <span class="media-tile__use">${use[f.path] ? use[f.path].map(esc).join("<br />") : `<span class="muted">Nicht verwendet</span>`}</span>
      </div>`).join("")}</div>` : `<p class="muted">Hier ist noch nichts.</p>`}`;
}

$("[data-media]").addEventListener("click", (e) => {
  const b = e.target.closest("[data-media-filter]");
  if (!b) return;
  mediaFilter = b.dataset.mediaFilter;
  renderMedia();
});

/* ── Statistik: Besuche, Geräte, meistgesehene Seiten, Galerien und Speicher ── */
let statsData = null;

async function loadStats() {
  try { statsData = await api("stats"); } catch (err) { statsData = null; toast(err.message); }
  renderStats();
}

// Seitenadresse → lesbarer Name (Projekte und Disziplinen aus den aktuellen Inhalten)
function pageTitle(path) {
  if (path === "/") return "Startseite";
  if (path === "/arbeiten.html") return "Zeig mal";
  const [, kind, id] = path.match(/^\/(disziplin|projekt)\.html\?[dp]=(.+)$/) || [];
  if (kind === "disziplin") return `Disziplin: ${state.CATS[id] || id}`;
  if (kind === "projekt") {
    const p = state.PROJECTS[projectIds(state.PROJECTS).indexOf(id)];
    return p ? p.title || "Ohne Titel" : `${id} (Adresse existiert nicht mehr)`;
  }
  return path;
}

const num = (n) => Number(n || 0).toLocaleString("de-CH");
const dateCH = (d) => new Date(d).toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" });

// Liste mit Balken, z. B. meistgesehene Seiten (format: wie die Zahl rechts erscheint)
function barRows(entries, label, emptyText, format = num) {
  const max = Math.max(1, ...entries.map(([, n]) => n));
  return entries.length ? `<div class="rows">${entries.map(([k, n]) => `
    <div class="row"><span class="row__label">${label(k)}</span><span class="row__num mono">${format(n)}</span>
      <span class="row__bar"><i style="width:${Math.round((n / max) * 100)}%"></i></span></div>`).join("")}</div>`
    : `<p class="muted" style="margin:0">${emptyText}</p>`;
}

function renderStats() {
  const box = $("[data-stats]");
  const head = `<h1>Statistik</h1>
    <p class="muted">Eigene Zählung ohne Cookies und ohne Fremddienst. Deine eigenen Besuche (angemeldet im CMS) und Bots zählen nicht.</p>`;
  if (!statsData) { box.innerHTML = head + `<p class="muted">Lädt …</p>`; return; }
  const { visits: v, galleries, downloads, storage } = statsData;
  const maxDay = Math.max(1, ...v.days.map((d) => d.views));
  const devTotal = Math.max(1, v.devices.desktop + v.devices.mobile + v.devices.tablet);
  const pct = (n) => `${Math.round((n / devTotal) * 100)} %`;
  const totalBytes = storage.groups.reduce((s, g) => s + g.bytes, 0);
  const totalFiles = storage.groups.reduce((s, g) => s + g.count, 0);

  box.innerHTML = head + `
    ${section("Besuche", "Aufrufe von Seiten und Besucher:innen pro Tag. Wer an zwei Tagen kommt, zählt zweimal.", `
      <div class="kpis">
        ${[["Heute", v.today], ["Letzte 7 Tage", v.week], ["Letzte 30 Tage", v.month]].map(([l, t]) => `
          <div class="kpi"><span class="mono muted">${l}</span><b>${num(t.views)}</b><small>Aufrufe · ${num(t.visitors)} Besucher:innen</small></div>`).join("")}
      </div>
      <div>
        <div class="chart" role="img" aria-label="Aufrufe der letzten 30 Tage">${v.days.map((d) => `
          <span style="height:${Math.round((d.views / maxDay) * 100)}%" title="${dateCH(d.date)}: ${num(d.views)} Aufrufe, ${num(d.visitors)} Besucher:innen"><i style="height:${d.views ? Math.round((d.visitors / d.views) * 100) : 0}%"></i></span>`).join("")}</div>
        <div class="chart__axis mono"><span>${dateCH(v.days[0].date)}</span><span>${dateCH(v.days[15].date)}</span><span>heute</span></div>
      </div>
      <div class="legend mono"><span><i class="is-light"></i>Aufrufe</span><span><i></i>Besucher:innen</span></div>`)}

    ${section("Geräte", "Womit die Seite in den letzten 30 Tagen angeschaut wurde.", barRows(
      [["desktop", v.devices.desktop], ["mobile", v.devices.mobile], ["tablet", v.devices.tablet]].filter(([, n]) => n),
      (k) => `${{ desktop: "Desktop", mobile: "Handy", tablet: "Tablet" }[k]} <small>${pct(v.devices[k])}</small>`, "Noch keine Besuche gezählt."))}

    ${section("Meistgesehen", "Die beliebtesten Seiten der letzten 30 Tage.", barRows(Object.entries(v.pages), (p) => `${esc(pageTitle(p))}<small>${esc(p)}</small>`, "Noch keine Besuche gezählt."))}

    ${section("Herkunft", "Von welchen Seiten Besucher:innen kamen (ohne direkte Aufrufe und Lesezeichen).", barRows(Object.entries(v.refs), (h) => esc(h), "Noch keine Besuche über andere Seiten."))}

    ${section("Galerien", "Wie oft Kund:innen eine Galerie geöffnet und Dateien heruntergeladen haben.", `
      ${galleries.length ? `<table class="tbl"><thead><tr><th>Galerie</th><th class="num">Geöffnet</th><th class="num">Dateien</th><th class="num">ZIP</th></tr></thead>
        <tbody>${galleries.map((g) => `<tr><td>${esc(g.title)}</td><td class="num">${num(g.views)}</td><td class="num">${num(g.files)}</td><td class="num">${num(g.zips)}</td></tr>`).join("")}</tbody></table>`
        : `<p class="muted" style="margin:0">Noch keine Galerien.</p>`}
      <h3 class="mono muted" style="margin:18px 0 6px;font-weight:400">Letzte Downloads</h3>
      ${downloads.length ? `<table class="tbl"><tbody>${downloads.map((d) => `
        <tr><td class="mono">${new Date(d.t).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
          <td>${esc(d.title)}</td><td>${d.zip ? `<b>ZIP</b> · ${esc(d.f)}` : esc(d.f)}</td></tr>`).join("")}</tbody></table>`
        : `<p class="muted" style="margin:0">Noch keine Downloads.</p>`}`)}

    ${section("Speicher", `${num(totalFiles)} Dateien · ${fmtBytes(totalBytes)} auf dem Server.`, `
      <table class="tbl"><thead><tr><th>Art</th><th class="num">Dateien</th><th class="num">Grösse</th></tr></thead>
        <tbody>${storage.groups.map((g) => `<tr><td>${esc(g.label)}${g.note ? ` <span class="muted" style="font-size:12px">· ${esc(g.note)}</span>` : ""}</td>
          <td class="num">${num(g.count)}</td><td class="num">${fmtBytes(g.bytes)}</td></tr>`).join("")}
        <tr><td><b>Total</b></td><td class="num"><b>${num(totalFiles)}</b></td><td class="num"><b>${fmtBytes(totalBytes)}</b></td></tr></tbody></table>
      ${storage.galleries.length ? `<h3 class="mono muted" style="margin:18px 0 6px;font-weight:400">Galerien nach Grösse</h3>
        ${barRows(storage.galleries.map((g) => [g.slug, g.bytes]), (slug) => {
          const g = storage.galleries.find((x) => x.slug === slug);
          return `${esc(g.title)}<small>${num(g.count)} Dateien</small>`;
        }, "", fmtBytes)}` : ""}`)}`;
}

/* ── Handy: Liste und Bearbeiten sind zwei Ansichten (auf dem Desktop nebeneinander) ── */
function showEditor(view, on) {
  $(view).classList.toggle("is-editing", on);
  if (matchMedia("(max-width: 900px)").matches) scrollTo(0, 0);
}
document.addEventListener("click", (e) => {
  const back = e.target.closest("[data-back]");
  if (back) showEditor(`#${back.closest(".view").id}`, false);
});

/* ── Events ──────────────────────────────────────────────────── */
$("[data-tabs]").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (!b) return;
  $$("[data-tab]").forEach((x) => x.classList.toggle("is-active", x === b));
  $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${b.dataset.tab}`));
  if (b.dataset.tab === "media") loadMedia();   // jedes Mal frisch, damit neue Uploads dabei sind
  if (b.dataset.tab === "stats") loadStats();
});

$("[data-save]").addEventListener("click", save);

$("[data-filter]").addEventListener("click", (e) => {
  const b = e.target.closest("[data-f]");
  if (!b) return;
  filter = b.dataset.f;
  const vis = visible();
  if (vis.length && !vis.some(({ i }) => i === current)) current = vis[0].i;
  renderList();
  renderEditor();
});

$("[data-items]").addEventListener("click", (e) => {
  const li = e.target.closest("[data-i]");
  if (!li) return;
  const i = +li.dataset.i;
  const mv = e.target.closest("[data-move]");
  if (mv) {
    // mit dem nächsten sichtbaren Nachbarn tauschen
    const vis = visible().map((v) => v.i);
    const j = vis[vis.indexOf(i) + +mv.dataset.move];
    if (j === undefined) return;
    const P = state.PROJECTS;
    [P[i], P[j]] = [P[j], P[i]];
    current = j;
    markDirty();
  } else {
    current = i;
    showEditor("#view-projects", true);
  }
  renderList();
  renderEditor();
});

$("[data-new]").addEventListener("click", () => {
  // Neue Projekte starten ausgeblendet: erst sichtbar, wenn ich sie einblende
  state.PROJECTS.unshift({ ...blankProject(), title: "Neues Projekt", cat: filter || "branding", hidden: true });
  current = 0;
  markDirty();
  showEditor("#view-projects", true);
  renderList();
  renderEditor();
  const t = $('[data-f="title"]');
  t.focus();
  t.select();
});

const editor = $("[data-editor]");
editor.addEventListener("input", (e) => {
  const doc = e.target.dataset.doc;
  if (doc !== undefined) {
    state.PROJECTS[current].docs[+doc].title = e.target.value;
    markDirty();
    return;
  }
  if (e.target.matches("[data-slug]")) {
    state.PROJECTS[current].slug = e.target.value.trim() ? slugify(e.target.value, 60) : "";
    $("[data-slug-note]").innerHTML = slugNote(state.PROJECTS[current]);
    markDirty();
    return;
  }
  const film = e.target.dataset.film;
  if (film !== undefined) {
    state.PROJECTS[current].videos[+film] = e.target.value.trim();
    markDirty();
    return;
  }
  const f = e.target.dataset.f;
  if (!f || e.target.type === "checkbox" || e.target.tagName === "SELECT") return;
  const p = state.PROJECTS[current];
  p[f] = f === "year" ? (parseInt(e.target.value, 10) || "") : e.target.value;
  if (f === "title") {
    $("[data-title-view]").textContent = p.title || "Ohne Titel";
    $("[data-slug]").placeholder = slugify(p.title);
    $("[data-slug-note]").innerHTML = slugNote(p);
  }
  markDirty();
  renderList();
});
editor.addEventListener("change", (e) => {
  const f = e.target.dataset.f;
  const p = state.PROJECTS[current];
  const use = e.target.dataset.useSelect;
  if (use) {   // eine Rolle gibt es pro Projekt nur einmal
    p[use] = e.target.value;
    markDirty();
    renderEditor();
    return;
  }
  const fullSrc = e.target.dataset.full;
  if (fullSrc) {
    p.full = e.target.checked ? [...new Set([...p.full, fullSrc])] : p.full.filter((s) => s !== fullSrc);
    markDirty();
    renderEditor();
    return;
  }
  if (f !== "cat") return;
  p.cat = e.target.value;
  markDirty();
  renderList();
  renderEditor();
});
editor.addEventListener("click", async (e) => {
  const p = state.PROJECTS[current];
  const art = e.target.closest("[data-art]");
  if (art) { p.art = +art.dataset.art; markDirty(); renderEditor(); renderList(); return; }

  const docDel = e.target.closest("[data-doc-del]");
  if (docDel) { p.docs.splice(+docDel.dataset.docDel, 1); markDirty(); renderEditor(); return; }   // Datei bleibt auf dem Server

  const status = e.target.closest("[data-status]");
  if (status) {
    p.hidden = status.dataset.status === "draft";
    markDirty();
    renderList();
    renderEditor();
    return;
  }

  if (e.target.closest("[data-film-add]")) {
    p.videos.push("");
    renderEditor();
    $$("[data-film]", editor).pop()?.focus();
    return;
  }
  const filmDel = e.target.closest("[data-film-del]");
  if (filmDel) { p.videos.splice(+filmDel.dataset.filmDel, 1); markDirty(); renderEditor(); return; }

  const layout = e.target.closest("[data-layout]");
  if (layout) {
    const src = layout.dataset.src;
    p.wide = layout.dataset.layout === "wide" ? [...new Set([...p.wide, src])] : p.wide.filter((s) => s !== src);
    markDirty();
    renderEditor();
    return;
  }

  const im = e.target.closest("[data-img]");
  if (im) {
    const k = +im.dataset.k, A = p.images;
    const act = im.dataset.img;
    if (act === "left" && k > 0) [A[k - 1], A[k]] = [A[k], A[k - 1]];
    if (act === "right" && k < A.length - 1) [A[k + 1], A[k]] = [A[k], A[k + 1]];
    if (act === "cover") A.unshift(A.splice(k, 1)[0]);
    if (act === "del") {   // Datei bleibt auf dem Server liegen (sicher)
      const gone = A.splice(k, 1)[0];
      p.full = p.full.filter((s) => s !== gone);
      p.wide = p.wide.filter((s) => s !== gone);
      usesOf(p, gone).forEach((u) => (p[u] = ""));
    }
    markDirty();
    renderEditor();
    renderList();
    return;
  }

  if (e.target.closest("[data-delete]")) {
    if (!confirm(`«${p.title || "Ohne Titel"}» wirklich löschen?`)) return;
    state.PROJECTS.splice(current, 1);
    current = Math.max(0, Math.min(current, state.PROJECTS.length - 1));
    markDirty();
    renderList();
    renderEditor();
  }
});
dropZone(editor, "[data-drop]", "[data-file]", addImages);
dropZone(editor, "[data-pdf-drop]", "[data-pdf-file]", addDocs);
// Eingetippter Slug wird beim Verlassen des Feldes in die bereinigte Form gebracht
editor.addEventListener("focusout", (e) => {
  if (e.target.matches("[data-slug]")) e.target.value = state.PROJECTS[current].slug;
});
// Bilder nicht versehentlich im Browser öffnen, wenn daneben fallen gelassen
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => e.preventDefault());

$("[data-disciplines]").addEventListener("input", (e) => {
  const t = e.target;
  const cat = t.dataset.catLabel;
  if (cat) {
    state.CATS[cat] = t.value.trim();
    $(`[data-cat-title="${cat}"]`).textContent = state.CATS[cat];
    renderList();
    markDirty();
    return;
  }
  if (t.dataset.di === undefined) return;
  const d = state.DISCIPLINES[+t.dataset.di];
  if (t.dataset.ds !== undefined) d.steps[+t.dataset.ds][+t.dataset.dp] = t.value;
  else if (t.dataset.dk === "tags") d.tags = t.value.split(",").map((s) => s.trim()).filter(Boolean);
  else d[t.dataset.dk] = t.value;
  markDirty();
});

$("[data-general]").addEventListener("input", (e) => {
  const { g, si, sk } = e.target.dataset;
  if (g) state[g] = e.target.tagName === "TEXTAREA" ? e.target.value : e.target.value.trim();   // Zeilenumbrüche behalten
  else if (si !== undefined) state.SOCIAL[+si][sk] = e.target.value.trim();
  else return;
  markDirty();
});
$("[data-general]").addEventListener("click", (e) => {
  const del = e.target.closest("[data-social-del]");
  if (del) state.SOCIAL.splice(+del.dataset.socialDel, 1);
  else if (e.target.closest("[data-social-add]")) state.SOCIAL.push({ label: "", url: "" });
  else return;
  markDirty();
  renderGeneral();
  if (!del) $$("[data-sk='label']").at(-1)?.focus();
});

addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    if (dirty) save();
  }
});

addEventListener("beforeunload", (e) => {
  if (dirty || uploading) { e.preventDefault(); e.returnValue = ""; }
});

/* ── Galerien ────────────────────────────────────────────────── */
// Galerien liegen nur auf dem Server und speichern sich sofort (unabhängig vom «Speichern»-Knopf oben)
let galleryList = [];
let gallery = null;              // gewählte Galerie (Entwurf, bis gespeichert)
let uploading = 0;

const fmtBytes = (b) => {
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  for (; b >= 1024 && i < units.length - 1; i++) b /= 1024;
  return `${b.toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
};
const fmtDate = (d) => (d ? new Date(`${d}T00:00`).toLocaleDateString("de-CH") : "");
const galleryUrl = (slug) => new URL(`galerie/${slug}`, document.baseURI).href;   // kurze Adresse, siehe .htaccess
const fileUrl = (slug, name, extra = "") => `api/file.php?g=${encodeURIComponent(slug)}&f=${encodeURIComponent(name)}${extra}`;

function newPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint32Array(10))].map((n) => chars[n % chars.length]).join("");
}

async function loadGalleries(select = gallery?.slug) {
  try {
    galleryList = await api("galleries");
  } catch (e) {
    toast(e.message);
    return;
  }
  const found = galleryList.find((g) => g.slug === select);
  if (found) gallery = structuredClone(found);
  else if (gallery?.slug || !gallery) gallery = galleryList[0] ? structuredClone(galleryList[0]) : null;
  renderGalleryList();
  renderGalleryEditor();
}

function renderGalleryList() {
  $("[data-galleries]").innerHTML = galleryList.length ? galleryList.map((g) => `
    <li class="item${g.slug === gallery?.slug ? " is-active" : ""}" data-g="${esc(g.slug)}" style="grid-template-columns:1fr auto">
      <div>
        <div class="item__title">${esc(g.title)}</div>
        <div class="mono muted">${esc(fmtDate(g.date) || "Ohne Datum")} · ${g.files.length} Datei${g.files.length === 1 ? "" : "en"}</div>
      </div>
      ${g.expired ? `<span class="tag mono">Abgelaufen</span>` : ""}
    </li>`).join("") : `<li class="empty muted">Noch keine Galerien.</li>`;
}

function renderGalleryEditor() {
  const ed = $("[data-gallery-editor]");
  const g = gallery;
  if (!g) {
    ed.innerHTML = `<div class="editor__head"><h1>Galerien</h1></div>
      <p style="max-width:60ch">Hier legst du passwortgeschützte Seiten an, auf denen Kund:innen Fotos und Videos von Anlässen ansehen und herunterladen können.
      Lege mit «+ Neue Galerie» die erste an.</p>`;
    return;
  }
  const files = g.files || [];
  const size = files.reduce((sum, f) => sum + f.size, 0);
  ed.innerHTML = `
    <button class="btn btn--sm editor__back" type="button" data-back>← Alle Galerien</button>
    <div class="editor__head">
      <div>
        <p class="mono muted" style="margin:0 0 8px">${g.slug ? `${files.length} Dateien · ${fmtBytes(size)}` : "Neue Galerie · noch nicht gespeichert"}</p>
        <h1>${esc(g.title || "Neue Galerie")}</h1>
      </div>
      <div class="actions">
        ${g.slug ? `<a class="btn btn--sm" href="${esc(galleryUrl(g.slug))}" target="_blank" rel="noopener">Ansehen ↗</a>
        <button class="btn btn--sm btn--danger" data-g-delete>Löschen</button>` : ""}
      </div>
    </div>

    ${section("Galerie", "Was Kund:innen oben auf der Seite sehen.", `
      <div class="form">
        <label class="field field--4"><span class="mono">Titel</span>
          <input type="text" data-gf="title" value="${esc(g.title)}" placeholder="z. B. Hochzeit Muster, 12. Juni" /></label>
        <label class="field field--2"><span class="mono">Datum des Anlasses</span>
          <input type="date" data-gf="date" value="${esc(g.date)}" /></label>
      </div>`)}

    ${section("Zugang", "Passwort, Ablauf und Adresse der Galerie.", `
      <div class="form">
        <div class="field field--4"><span class="mono">Passwort</span>
          <div class="pw">
            <input type="text" data-gf="password" value="${esc(g.password)}" autocomplete="off" spellcheck="false" />
            <button class="btn btn--sm" data-g-newpw type="button">Neu erzeugen</button>
          </div>
          <small>Mindestens 8 Zeichen.</small></div>
        <label class="field field--2"><span class="mono">Verfügbar bis <em>optional</em></span>
          <input type="date" data-gf="expires" value="${esc(g.expires)}" />
          <small>Danach gesperrt.</small></label>
        <label class="field"><span class="mono">Adresse <em>optional</em></span>
          <div class="slug"><span class="mono muted">alessiorosano.ch/galerie/</span>
            <input type="text" data-gf="newSlug" value="${esc(g.newSlug ?? g.slug ?? "")}" placeholder="${esc(slugify(g.title, 50))}" spellcheck="false" autocapitalize="off" /></div>
          <small>${g.slug ? "Ändern macht den bisherigen Link ungültig (das Passwort bleibt)." : "Leer = aus dem Titel."}</small></label>
        <div class="field"><div><button class="btn btn--fill" data-g-save type="button">${g.slug ? "Änderungen speichern" : "Galerie anlegen"}</button></div></div>
      </div>`)}

    ${g.slug ? section("Weitergeben", "Link und Passwort für Kund:innen.", `
      <div class="share">
        <code>${esc(galleryUrl(g.slug))}</code>
        <button class="btn btn--sm" data-g-copy="link" type="button">Link kopieren</button>
        <button class="btn btn--sm btn--fill" data-g-copy="all" type="button">Link + Passwort kopieren</button>
      </div>`) : ""}

    ${section("Dateien", g.slug ? `${files.length} ${files.length === 1 ? "Datei" : "Dateien"} · ${fmtBytes(size)}. Hochgeladenes ist sofort gespeichert.` : "Nach dem Anlegen kannst du Dateien hochladen.", g.slug ? `
      <div class="drop" data-g-drop tabindex="0" role="button">
        <strong>Dateien hierher ziehen oder klicken</strong>
        <span class="mono muted">Fotos (JPG, PNG, WebP, HEIC), Videos (MP4, MOV, WebM), PDFs · auch sehr grosse Dateien</span>
      </div>
      <div class="uploads" data-g-uploads></div>
      ${files.some((f) => f.kind === "image") ? `<div class="regen"><button class="btn btn--sm" type="button" data-g-regen>Vorschauen neu erzeugen</button>
        <small class="muted">Schärfere Vorschauen für ältere Fotos gleich jetzt erzeugen. Sonst entstehen sie beim ersten Öffnen.</small></div>` : ""}
      ${files.length ? `<div class="files">${files.map((f) => `
        <div class="file">
          ${f.kind === "pdf"
            ? `<a class="file__pdf mono" href="${esc(fileUrl(g.slug, f.name))}" target="_blank" rel="noopener" title="PDF ansehen">PDF</a>`
            : f.thumb
            ? `<img src="${esc(fileUrl(g.slug, f.name, "&thumb=1"))}" alt="" loading="lazy" />`
            : f.kind === "video"
              ? `<video src="${esc(fileUrl(g.slug, f.name))}#t=0.5" preload="metadata" muted></video>`
              : `<img src="${esc(fileUrl(g.slug, f.name))}" alt="" loading="lazy" />`}
          <span class="file__name mono">${f.kind === "video" ? "▶ " : ""}${esc(f.name)} · ${fmtBytes(f.size)}</span>
          <button class="file__del" data-g-file-del="${esc(f.name)}" title="Datei löschen">✕</button>
        </div>`).join("")}</div>` : ""}` : "")}`;
}

async function saveGallery() {
  try {
    const newSlug = (gallery.newSlug ?? "").trim();
    if (gallery.slug && newSlug && slugify(newSlug, 60) !== gallery.slug
      && !confirm(`Adresse ändern zu «${slugify(newSlug, 60)}»? Der bisherige Link funktioniert danach nicht mehr.`)) return;
    const { slug } = await api("gallery-save", { slug: gallery.slug, newSlug, title: gallery.title, date: gallery.date, password: gallery.password, expires: gallery.expires });
    toast(!gallery.slug ? "Galerie angelegt — jetzt Dateien hochladen" : slug !== gallery.slug ? `Gespeichert, neue Adresse: ${slug}` : "Galerie gespeichert");
    await loadGalleries(slug);
  } catch (e) {
    toast(e.message);
  }
}

// Galerie-Datei in Stücken hochladen, mit Fortschritt in der Zeile
async function uploadGalleryFile(slug, file, row) {
  const res = await uploadChunks("chunk", file, { slug, name: file.name }, (x) => {
    row.querySelector("progress").value = x;
    row.querySelector("[data-pct]").textContent = `${Math.round(x * 100)} %`;
  });
  return res.name;
}

// Standbild aus einem Video ziehen (bei ca. 10 % der Länge, max. 1 s) — dient als Vorschau in der Galerie.
// Klappt nicht bei jedem Codec (z. B. HEVC in Chrome); dann zeigt die Galerie das Video selbst.
async function videoPoster(file) {
  const url = URL.createObjectURL(file);
  const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: url });
  const wait = (event) => new Promise((resolve, reject) => {
    video.addEventListener(event, resolve, { once: true });
    video.addEventListener("error", reject, { once: true });
    setTimeout(() => reject(new Error("Zeitüberschreitung")), 20000);
  });
  try {
    await wait("loadeddata");
    video.currentTime = Math.min(1, (video.duration || 0) / 10);
    await wait("seeked");
    const scale = Math.min(1, 1200 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(video.videoWidth * scale), height: Math.round(video.videoHeight * scale) });
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function uploadPoster(slug, name, file) {
  const blob = await videoPoster(file).catch(() => null);
  if (!blob) return;
  const form = new FormData();
  form.append("slug", slug);
  form.append("name", name);
  form.append("poster", blob, "poster.jpg");
  await api("gallery-poster", form).catch(() => {});
}

async function addGalleryFiles(files) {
  const slug = gallery?.slug;
  if (!slug || !files.length) return;
  const box = $("[data-g-uploads]");
  const queue = [...files].map((file) => {
    const row = document.createElement("div");
    row.className = "upload mono";
    row.innerHTML = `<span>${esc(file.name)} · ${fmtBytes(file.size)}</span><span data-pct>wartet</span><progress max="1" value="0"></progress>`;
    box.appendChild(row);
    return { file, row };
  });
  uploading++;
  let done = 0;
  for (const { file, row } of queue) {
    try {
      const name = await uploadGalleryFile(slug, file, row);
      if (file.type.startsWith("video/") || /\.(mov|mp4|m4v|webm)$/i.test(file.name)) {
        row.querySelector("[data-pct]").textContent = "Standbild …";
        await uploadPoster(slug, name, file);
      }
      row.remove();
      done++;
    } catch (e) {
      row.querySelector("[data-pct]").textContent = `Fehler: ${e.message}`;
    }
  }
  uploading--;
  if (done) toast(`${done} ${done === 1 ? "Datei" : "Dateien"} hochgeladen`);
  const keep = [...box.children];
  await loadGalleries(slug);
  $("[data-g-uploads]")?.append(...keep);   // Fehlermeldungen stehen lassen
}

$("[data-galleries]").addEventListener("click", (e) => {
  const li = e.target.closest("[data-g]");
  if (!li) return;
  gallery = structuredClone(galleryList.find((g) => g.slug === li.dataset.g));
  showEditor("#view-galleries", true);
  renderGalleryList();
  renderGalleryEditor();
});

$("[data-gallery-new]").addEventListener("click", () => {
  gallery = { slug: "", title: "", date: new Date().toISOString().slice(0, 10), password: newPassword(), expires: "", files: [] };
  showEditor("#view-galleries", true);
  renderGalleryList();
  renderGalleryEditor();
  $('[data-gf="title"]').focus();
});

const gEditor = $("[data-gallery-editor]");
gEditor.addEventListener("input", (e) => {
  const f = e.target.dataset.gf;
  if (f) gallery[f] = e.target.value;
});
gEditor.addEventListener("click", async (e) => {
  if (e.target.closest("[data-g-save]")) return saveGallery();
  const regen = e.target.closest("[data-g-regen]");
  if (regen) {   // Vorschauen Foto für Foto neu erzeugen, mit Fortschritt im Knopf
    const slug = gallery.slug;
    const photos = (gallery.files || []).filter((f) => f.kind === "image");
    regen.disabled = true;
    uploading++;
    let failed = 0;
    for (const [n, f] of photos.entries()) {
      regen.textContent = `Vorschauen … ${n + 1} / ${photos.length}`;
      await api("gallery-proxies", { slug, name: f.name }).catch(() => failed++);
    }
    uploading--;
    toast(failed ? `Fertig, ${failed} Fotos konnten nicht verkleinert werden (zu gross)` : `${photos.length} Vorschauen erzeugt`);
    return loadGalleries(slug);
  }
  if (e.target.closest("[data-g-newpw]")) {
    gallery.password = newPassword();
    $('[data-gf="password"]').value = gallery.password;
    return;
  }
  const copy = e.target.closest("[data-g-copy]");
  if (copy) {
    const saved = galleryList.find((g) => g.slug === gallery.slug);
    const text = copy.dataset.gCopy === "link" ? galleryUrl(gallery.slug) : `${saved.title}\nLink: ${galleryUrl(gallery.slug)}\nPasswort: ${saved.password}`;
    await navigator.clipboard.writeText(text);
    toast(copy.dataset.gCopy === "link" ? "Link kopiert" : "Link und Passwort kopiert");
    return;
  }

  const del = e.target.closest("[data-g-file-del]");
  if (del) {
    if (!confirm(`«${del.dataset.gFileDel}» endgültig löschen?`)) return;
    try {
      await api("gallery-file-delete", { slug: gallery.slug, name: del.dataset.gFileDel });
      await loadGalleries(gallery.slug);
    } catch (err) { toast(err.message); }
    return;
  }

  if (e.target.closest("[data-g-delete]")) {
    if (!confirm(`Galerie «${gallery.title}» mit allen ${gallery.files.length} Dateien endgültig löschen?`)) return;
    try {
      await api("gallery-delete", { slug: gallery.slug });
      gallery = null;
      toast("Galerie gelöscht");
      await loadGalleries();
    } catch (err) { toast(err.message); }
  }
});
dropZone(gEditor, "[data-g-drop]", "[data-gallery-file]", addGalleryFiles);

/* ── Start ───────────────────────────────────────────────────── */
async function start() {
  state = normalize(await api("data"));
  current = 0;
  renderAll();
  loadGalleries();
  checkStorageLocked();
}

// Selbstkontrolle: Der gesperrte Speicher (Galerien, Backups) darf von aussen nie erreichbar sein
async function checkStorageLocked() {
  if (["localhost", "127.0.0.1"].includes(location.hostname)) return;   // lokal gibt es keine Sperre
  const res = await fetch("storage/index.html", { cache: "no-store" }).catch(() => null);
  if (res?.ok) {
    $("[data-alarm]").hidden = false;
  }
}

api("session")
  .then((s) => {
    csrf = s.csrf;
    chunkSize = s.chunk;
    if (!s.configured) showLogin("Auf dem Server ist noch kein Passwort eingerichtet.");
    else if (s.admin) { setViewer(s.viewer); start(); }
    else showLogin();
  })
  .catch((e) => showLogin(e.message));
