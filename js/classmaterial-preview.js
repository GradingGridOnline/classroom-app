// ===== Class Material → Worksheets and Slideshows: a preview of the picked file =====
// Under the buttons on the information screen: a worksheet's pages one under another, a slideshow's slides side by side. Google Drive makes a PDF of the file (with GGO's own Drive access, so the
// file stays private) and its pages are drawn here with pdf.js. A preview is kept while GGO is open and is only made
// again when the file was edited in Google (checked when it's shown and when you come back to this window).
// Load AFTER classmaterial.js.
(function () {
  const CMX = window.ClassMaterial;
  if (!CMX || !CMX.G) return;
  const G = CMX.G, WIDTH = 820;
  const SLIDES = "https://slides.googleapis.com/v1/presentations/";
  const isSlides = (it) => it.kind === "slides", most = (it) => (isSlides(it) ? 60 : 10); // pages shown
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const cache = new Map(); // fileId -> { modified, pages: node }
  let now = null; // the preview on screen: { it, box, show }

  let lib = null;
  async function pdfjs() {
    if (lib) return lib;
    const base = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/";
    const m = await import(base + "build/pdf.min.mjs");
    m.GlobalWorkerOptions.workerSrc = base + "build/pdf.worker.min.mjs";
    m._ggoBase = base;
    return (lib = m);
  }

  /** The file as page pictures: a node with one canvas per page. onPage(n, of) as each is drawn. */
  async function draw(it, onPage) {
    const res = await G.authed(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(it.fileId)}/export?mimeType=application/pdf`);
    if (res.status === 404) throw new Error("This file isn't in the linked Google Drive any more.");
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      if (isSlides(it) && /exportSizeLimitExceeded|too large/i.test(t)) return slidePictures(it, onPage); // lots of pictures: over Google's 10 MB for a PDF
      throw new Error(/exportSizeLimitExceeded|too large/i.test(t) ? "This file is too big for a preview. Use Open to see it." : "Google couldn't make a preview of this file. Use Open to see it.");
    }
    const data = new Uint8Array(await res.arrayBuffer());
    let L; try { L = await pdfjs(); } catch (e) { throw new Error("The preview reader didn't load. Check your internet connection and press ↻."); }
    const doc = await L.getDocument({ data, cMapUrl: L._ggoBase + "cmaps/", cMapPacked: true, standardFontDataUrl: L._ggoBase + "standard_fonts/" }).promise;
    const pages = mk("div", `cmv-pages${isSlides(it) ? " cmv-slides" : ""}`), n = Math.min(doc.numPages, most(it)), wide = isSlides(it) ? 480 : WIDTH;
    for (let p = 1; p <= n; p++) {
      onPage(p, n);
      const page = await doc.getPage(p), v0 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: (wide / v0.width) * Math.min(2, window.devicePixelRatio || 1) });
      const c = mk("canvas", "cmv-page"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      c.setAttribute("role", "img"); c.setAttribute("aria-label", `${it.title}, ${isSlides(it) ? "slide" : "page"} ${p}`);
      await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
      pages.appendChild(isSlides(it) ? slideBox(c, p) : c);
    }
    if (doc.numPages > n) pages.appendChild(more(n, doc.numPages, it));
    doc.destroy();
    return pages;
  }
  const more = (n, of, it) => mk("p", "hint cmv-more", `The first ${n} of ${of} ${isSlides(it) ? "slides" : "pages"}. Use Open to see the rest.`);
  const slideBox = (pic, p) => { const f = mk("figure", "cmv-slide"); f.append(pic, mk("figcaption", "", String(p))); return f; };

  /** A slideshow too big for a PDF: Google's own picture of each slide, one by one (Google limits how many a minute: the first 30). */
  async function slidePictures(it, onPage) {
    const d = await G.call(`${SLIDES}${it.fileId}?fields=slides(objectId)`), all = d.slides || [], n = Math.min(all.length, 30);
    const pages = mk("div", "cmv-pages cmv-slides");
    for (let p = 1; p <= n; p++) {
      onPage(p, n);
      const t = await G.call(`${SLIDES}${it.fileId}/pages/${all[p - 1].objectId}/thumbnail?thumbnailProperties.thumbnailSize=MEDIUM`);
      const im = mk("img", "cmv-page"); im.alt = `${it.title}, slide ${p}`; im.src = t.contentUrl;
      pages.appendChild(slideBox(im, p));
    }
    if (all.length > n) pages.appendChild(more(n, all.length, it));
    return pages;
  }

  CMX.itemPreview = (it, host) => {
    now = null;
    if (!["doc", "sheet", "slides"].includes(it.kind) || it.missing || CMX.isElsewhere(it)) return;
    const sec = mk("div", "cmv"), head = mk("div", "cmv-head"), status = mk("span", "hint cmv-status"), box = mk("div", "cmv-box");
    const again = mk("button", "btn btn-ghost btn-small", "↻"); again.type = "button"; again.title = "Make the preview again"; again.setAttribute("aria-label", "Make the preview again");
    head.append(mk("span", "cmv-title", "Preview"), status, again); sec.append(head, box); host.appendChild(sec);
    let busy = false;
    const show = async (force) => {
      if (busy) return; busy = true; again.disabled = true;
      const old = cache.get(it.fileId);
      if (old && !force) box.replaceChildren(old.pages); // at once; made again below if the file changed
      else if (!old) status.textContent = "Making the preview…";
      try {
        const f = await G.api(`/files/${encodeURIComponent(it.fileId)}?fields=modifiedTime`);
        if (force || !old || old.modified !== f.modifiedTime) {
          if (old) status.textContent = "Updating…";
          const pages = await draw(it, (p, n) => { status.textContent = `${old ? "Updating" : "Making the preview"}… ${isSlides(it) ? "slide" : "page"} ${p} of ${n}`; });
          cache.set(it.fileId, { modified: f.modifiedTime, pages });
          box.replaceChildren(pages);
        }
        status.textContent = "";
      } catch (e) {
        status.textContent = e.message === "not-found" ? "This file isn't in the linked Google Drive any more." : e.message;
      } finally { busy = false; again.disabled = false; }
    };
    again.addEventListener("click", () => show(true));
    now = { sec, show };
    if (G.connected()) show();
    else if (cache.has(it.fileId)) box.replaceChildren(cache.get(it.fileId).pages);
    else { // Google's sign-in window may only open from a click
      again.hidden = true;
      const go = mk("button", "btn btn-ghost btn-small", "Show preview"); go.type = "button";
      go.title = "Connects to your Google Drive; after that, previews show by themselves";
      go.addEventListener("click", () => { go.remove(); again.hidden = false; show(); });
      box.appendChild(go);
    }
  };
  // back from editing it in Google: updated if it changed
  window.addEventListener("focus", () => { if (now && now.sec.isConnected && now.sec.offsetParent && G.connected()) now.show(); });

  const css = mk("style");
  css.textContent = `
#classmaterial-panel .cmv { margin-top:10px; border-top:1px solid var(--line); padding-top:10px; }
#classmaterial-panel .cmv-head { display:flex; align-items:center; gap:10px; margin-bottom:8px; }
#classmaterial-panel .cmv-title { font-weight:700; } #classmaterial-panel .cmv-status { flex:1; margin:0; }
#classmaterial-panel .cmv-pages { display:grid; gap:12px; justify-items:start; }
#classmaterial-panel .cmv-slides { grid-template-columns:repeat(auto-fill, minmax(230px, 1fr)); justify-items:stretch; }
#classmaterial-panel .cmv-slide { margin:0; } #classmaterial-panel .cmv-slide figcaption { font-size:.75rem; opacity:.7; margin-top:3px; }
#classmaterial-panel .cmv-more { grid-column:1 / -1; }
#classmaterial-panel .cmv-page { display:block; width:100%; max-width:${WIDTH}px; height:auto; background:#fff; border:1px solid var(--line); box-shadow:0 2px 10px rgba(0,0,0,.35); }
`;
  document.head.appendChild(css);
})();
