// Mark sheets for quizzes: print machine-readable answer sheets and read scanned ones (optical mark reading), all in the browser.
// window.OMR.open(quiz, ctx, tab) — ctx: { quizName, courseName, save(): Promise, onSaved(form): Promise, formId? }
// A sheet has four corner squares (to straighten the scan), a code strip at the bottom (which printing, which student, which page),
// a School ID bubble grid (blank sheets) and one bubble row per multiple-choice question. Every printing is kept in quiz.omr.prints
// with its own layout, so sheets printed before the quiz was edited still read correctly.
(function () {
  const esc = (s) => String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const PAPER = { A4: [210, 297], Letter: [215.9, 279.4] };
  const CELLS = 28; // code strip: 10 bits printing key · 9 bits student slot (0 = blank sheet) · 3 bits page · 6 bits check
  const label = (quiz, i) => (window.quizOptionLabel ? window.quizOptionLabel((quiz.settings || {}).labelStyle, i) : String.fromCharCode(65 + i));
  const students = () => ((window.RosterModule && RosterModule.students) || []).slice().sort((a, b) => (Number(a.classNumber) || 1e9) - (Number(b.classNumber) || 1e9) || String(a.name).localeCompare(String(b.name)));
  const key = (v) => String(v === undefined || v === null ? "" : v).normalize("NFKC").trim().toLowerCase();

  // ---------- layout (one source for printing and reading) ----------
  function questionsOf(quiz) {
    let n = 0; const qs = [], other = [];
    (quiz.sections || []).forEach((s) => (s.questions || []).forEach((q) => {
      n++;
      if ((q.type === "mc" || q.type === "multi") && (q.choices || []).length >= 2) qs.push({ id: q.id, n, k: q.choices.length, multi: q.type === "multi", labels: q.choices.map((c, i) => label(quiz, i)) });
      else other.push(n);
    }));
    return { qs, other };
  }
  function geo(rec) {
    const [W, H] = PAPER[rec.paper] || PAPER.A4, F = 12;
    const kmax = Math.max(2, ...rec.qs.map((q) => q.k));
    const y0 = 112, rowH = 6.5, pitch = 5.5, bub = 4.2, numW = 9;
    const R = Math.max(1, Math.floor((H - 24 - y0) / rowH)), cw = numW + kmax * pitch + 4;
    const cols = Math.max(1, Math.floor(168 / cw)), per = R * cols;
    const sx0 = (W - (CELLS - 1) * 5.5) / 2;
    return {
      W, H, fs: 7, rowH, pitch, bub, cw, R, cols, per, y0,
      fid: [[F, F], [W - F, F], [F, H - F], [W - F, H - F]],
      strip: Array.from({ length: CELLS }, (_, i) => [sx0 + i * 5.5, H - F]),
      pages: Math.max(1, Math.ceil(rec.qs.length / per)),
      q: (i) => { const p = Math.floor(i / per), j = i % per, c = Math.floor(j / R), r = j % R; return { p, x: 22 + c * cw, y: y0 + r * rowH }; },
      opt: (i, k) => { const p = Math.floor(i / per), j = i % per, c = Math.floor(j / R), r = j % R; return { p, x: 22 + c * cw + numW + k * pitch + bub / 2, y: y0 + r * rowH + rowH / 2 }; },
      id: (c, d) => ({ x: 26 + c * 6, y: 60 + d * 5 }),
    };
  }
  const check = (k, s, p) => (k * 7 + s * 13 + p * 29 + 11) % 64;
  function bitsOf(k, s, p) {
    const out = [], put = (v, n) => { for (let i = n - 1; i >= 0; i--) out.push((v >> i) & 1); };
    put(k, 10); put(s, 9); put(p, 3); put(check(k, s, p), 6); return out;
  }
  function decodeBits(b) {
    const take = (a, n) => b.slice(a, a + n).reduce((v, x) => v * 2 + x, 0);
    const k = take(0, 10), s = take(10, 9), p = take(19, 3), c = take(22, 6);
    return c === check(k, s, p) && k > 0 ? { key: k, slot: s, page: p } : null;
  }

  // ---------- printing ----------
  function newRecord(quiz, o) {
    const { qs, other } = questionsOf(quiz);
    const ids = students().map((s) => String(s.schoolId || ""));
    const digitsOnly = ids.length && ids.every((x) => /^\d+$/.test(x));
    const idDigits = Math.min(12, Math.max(4, digitsOnly ? Math.max(...ids.map((x) => x.length)) : 8));
    let k = o.keys && o.keys[o.paper];
    if (!k) { const used = new Set(((quiz.omr || {}).prints || []).map((p) => p.key)); do { k = 1 + Math.floor(Math.random() * 1023); } while (used.has(k)); if (o.keys) o.keys[o.paper] = k; }
    // the slots list is kept for blank sheets too, so named and blank sheets of one printing session share one record
    return { key: k, at: new Date().toISOString(), paper: o.paper, qs: qs.map(({ id, n, k: kk, multi }) => ({ id, n, k: kk, multi })), other, idDigits, slots: students().map((s) => String(s.schoolId || "")) };
  }
  function sheetHtml(rec, g, page, slot, st, o, quiz) {
    const mm = (v) => `${Math.round(v * 100) / 100}mm`;
    let h = `<div class="sheet">`;
    g.fid.forEach(([x, y]) => { h += `<i class="fid" style="left:${mm(x - g.fs / 2)};top:${mm(y - g.fs / 2)}"></i>`; });
    bitsOf(rec.key, slot, page).forEach((bit, i) => { const [x, y] = g.strip[i]; h += `<i class="cell${bit ? " on" : ""}" style="left:${mm(x - 1.75)};top:${mm(y - 1.75)}"></i>`; });
    h += `<div class="ttl" style="left:22mm;top:15mm;width:${mm(g.W - 44)}"><b>${esc(o.title)}</b>${o.course ? ` · ${esc(o.course)}` : ""}${g.pages > 1 ? ` · page ${page + 1} of ${g.pages}` : ""}</div>`;
    if (st) h += `<div class="who named" style="left:22mm;top:25mm;width:${mm(g.W - 44)}">${st.classNumber ? `<span>Class # <b>${esc(st.classNumber)}</b></span>` : ""}<span>Name <b>${esc(st.name || "")}</b>${st.pronunciation ? `&ensp;<b class="pr">${esc(st.pronunciation)}</b>` : ""}</span><span>School ID <b>${esc(st.schoolId || "")}</b></span></div>`;
    else h += `<div class="who" style="left:22mm;top:25mm">Name <span class="ul" style="width:70mm"></span> Class # <span class="ul" style="width:14mm"></span></div>`;
    const sid = st ? String(st.schoolId || "") : "", pre = !!slot && /^\d+$/.test(sid) && sid.length <= rec.idDigits; // a named sheet: its ID bubbles come filled in
    const grid = !slot || pre;
    h += `<div class="ins" style="left:${mm(grid ? 26 + rec.idDigits * 6 + 6 : 22)};top:${mm(grid ? 50 : 40)};width:${mm(grid ? g.W - 22 - (26 + rec.idDigits * 6 + 6) : g.W - 44)}">Fill the bubble completely with a dark pencil: <span class="ex"></span>&nbsp; Not <span class="ex2">✓</span> or <span class="ex2">✗</span>. Erase changes cleanly. Don't write near the black squares or the strip at the bottom.${rec.other.length ? `<br>Question${rec.other.length > 1 ? "s" : ""} ${rec.other.join(", ")} ${rec.other.length > 1 ? "are" : "is"} answered on the question paper.` : ""}${g.pages > 1 && !slot ? "<br>Fill in your School ID on every page." : ""}</div>`;
    if (grid) {
      h += `<div class="lbl" style="left:23mm;top:42mm">School ID${pre ? " (filled in for you)" : ""}</div>`;
      for (let c = 0; c < rec.idDigits; c++) {
        const p0 = g.id(c, 0), dig = pre && c < sid.length ? Number(sid[c]) : -1;
        h += `<i class="box" style="left:${mm(p0.x - 2.5)};top:${mm(48)}">${dig >= 0 ? dig : ""}</i>`;
        for (let d = 0; d < 10; d++) { const p = g.id(c, d); h += `<i class="b${d === dig ? " on" : ""}" style="left:${mm(p.x - g.bub / 2)};top:${mm(p.y - g.bub / 2)}">${d}</i>`; }
      }
    }
    rec.qs.forEach((q, i) => {
      const at = g.q(i); if (at.p !== page) return;
      h += `<span class="qn" style="left:${mm(at.x)};top:${mm(at.y)};height:${mm(g.rowH)}">${q.n}</span>`;
      for (let k = 0; k < q.k; k++) { const p = g.opt(i, k); h += `<i class="b${q.multi ? " sq" : ""}" style="left:${mm(p.x - g.bub / 2)};top:${mm(p.y - g.bub / 2)}">${esc(label(quiz, k))}</i>`; }
      if (q.multi) h += `<span class="all" style="left:${mm(g.opt(i, q.k - 1).x + 3)};top:${mm(at.y)};height:${mm(g.rowH)}">all that apply</span>`;
    });
    // column guides
    const usedCols = Math.min(g.cols, Math.ceil(Math.max(0, rec.qs.length - page * g.per) / g.R));
    for (let c = 1; c < usedCols; c++) { const x = 22 + c * g.cw - 2; h += `<i class="vl" style="left:${mm(x)};top:${mm(g.y0)};height:${mm(g.R * g.rowH)}"></i>`; }
    return h + `</div>`;
  }
  function printHtml(quiz, rec, o) {
    const g = geo(rec), list = o.blank ? Array(Math.max(1, o.count)).fill(null) : o.list;
    let body = "";
    list.forEach((st) => { const slot = st ? rec.slots.indexOf(String(st.schoolId || "")) + 1 : 0; for (let p = 0; p < g.pages; p++) body += sheetHtml(rec, g, p, slot, st, o, quiz); });
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.title)} — mark sheets</title><style>
@page{size:${g.W}mm ${g.H}mm;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Arial,'Yu Gothic','Meiryo',sans-serif;color:#000}
.sheet{position:relative;width:${g.W}mm;height:${g.H}mm;overflow:hidden;background:#fff;break-after:page;page-break-after:always}
.sheet>*{position:absolute}.fid{width:${g.fs}mm;height:${g.fs}mm;background:#000}.cell{width:3.5mm;height:3.5mm;border:.2mm solid #bbb}.cell.on{background:#000;border-color:#000}
.ttl{font-size:13pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.who{font-size:12pt}.ul{display:inline-block;border-bottom:.3mm solid #000;height:1em;margin:0 3mm 0 1mm}
.who.named{display:flex;gap:6mm;font-size:10.5pt;white-space:nowrap;overflow:hidden}.who.named span{color:#555}.who.named b{color:#000;font-size:11.5pt}.who.named b.pr{font-weight:400}
.ins{font-size:8.5pt;line-height:1.45;color:#222}.ex{display:inline-block;width:3.6mm;height:3.6mm;border-radius:50%;background:#000;vertical-align:-.6mm}.ex2{color:#c00;font-weight:700}
.lbl{font-size:9pt;font-weight:700}.box{width:5mm;height:6mm;border:.3mm solid #000;display:flex;align-items:center;justify-content:center;font:bold 3.6mm/1 Arial,sans-serif;font-style:normal}
.b.on{background:#000;color:#fff;border-color:#000}
.b{width:${g.bub}mm;height:${g.bub}mm;border:.25mm solid #444;border-radius:50%;font:normal 2.5mm/1 Arial,sans-serif;color:#9a9a9a;display:flex;align-items:center;justify-content:center;font-style:normal}.b.sq{border-radius:.6mm}
.qn{width:8mm;text-align:right;font-size:9pt;font-weight:700;display:flex;align-items:center;justify-content:flex-end}.all{font-size:6.5pt;color:#666;display:flex;align-items:center;white-space:nowrap}
.vl{width:0;border-left:.2mm solid #ccc}
@media screen{body{background:#cfcfcf;padding:10px}.sheet{margin:0 auto 14px;box-shadow:0 1px 6px rgba(0,0,0,.4)}}
</style></head><body>${body}</body></html>`;
  }

  // ---------- reading ----------
  let pdfLib = null;
  async function pdfjs() {
    if (pdfLib) return pdfLib;
    const base = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
    pdfLib = await import(base + "pdf.min.mjs");
    pdfLib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    return pdfLib;
  }
  /** Every page of the files as canvases: { canvas, file, page }. */
  async function pagesOf(files, progress) {
    const out = [];
    for (const f of files) {
      if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
        let lib; try { lib = await pdfjs(); } catch (e) { out.push({ file: f.name, page: 1, err: "Couldn't load the PDF reader (check the internet connection), or scan to images instead." }); continue; }
        const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
        for (let p = 1; p <= doc.numPages; p++) {
          progress(`Opening ${f.name}, page ${p} of ${doc.numPages}…`);
          const page = await doc.getPage(p), v0 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: Math.min(3, 1700 / Math.min(v0.width, v0.height)) });
          const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          out.push({ canvas: c, file: f.name, page: p });
        }
      } else {
        progress(`Opening ${f.name}…`);
        try {
          const img = await new Promise((res, rej) => { const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => rej(new Error("not an image")); im.src = u; });
          const s = Math.min(1, 1900 / Math.min(img.naturalWidth, img.naturalHeight));
          const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
          const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
          out.push({ canvas: c, file: f.name, page: 1 });
        } catch (e) { out.push({ file: f.name, page: 1, err: "Not a picture or PDF this browser can open." }); }
      }
    }
    return out;
  }
  function grayOf(canvas) {
    let c = canvas;
    if (c.width > c.height * 1.1) { // a landscape scan: turn it upright (which way is settled by the code strip)
      const r = document.createElement("canvas"); r.width = c.height; r.height = c.width;
      const x = r.getContext("2d"); x.translate(r.width, 0); x.rotate(Math.PI / 2); x.drawImage(c, 0, 0); c = r;
    }
    const W = c.width, H = c.height, d = c.getContext("2d").getImageData(0, 0, W, H).data, g = new Uint8Array(W * H);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return { g, W, H };
  }
  function otsu(g) {
    const hist = new Array(256).fill(0); for (let i = 0; i < g.length; i += 3) hist[g[i]]++;
    const n = hist.reduce((a, b) => a + b, 0); let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sB = 0, wB = 0, best = 0, t = 128;
    for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; t = i; } }
    let acc = 0, white = 255; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.3) { white = i; break; } } // the paper
    return { t, white };
  }
  /** The corner squares: in each corner region, the solid, square, right-sized blob nearest the corner. */
  function findFiducials(im, thr) {
    const { g, W, H } = im, side = (7 * W) / 210, area = side * side;
    const rw = Math.round(W * 0.3), rh = Math.round(H * 0.22);
    const regions = [[0, 0], [W - rw, 0], [0, H - rh], [W - rw, H - rh]], corners = [[0, 0], [W, 0], [0, H], [W, H]];
    return regions.map(([x0, y0], ri) => {
      const seen = new Uint8Array(rw * rh); let best = null;
      for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
        const li = y * rw + x; if (seen[li] || g[(y0 + y) * W + x0 + x] >= thr) continue;
        const stack = [li]; seen[li] = 1; let n = 0, sx = 0, sy = 0, minx = x, maxx = x, miny = y, maxy = y, edge = false;
        while (stack.length) {
          const p = stack.pop(), px = p % rw, py = (p - px) / rw; n++; sx += px; sy += py;
          if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py;
          const gx = x0 + px, gy = y0 + py; if (gx <= 1 || gy <= 1 || gx >= W - 2 || gy >= H - 2) edge = true;
          if (n > area * 6) { edge = true; }
          const nb = [px > 0 ? p - 1 : -1, px < rw - 1 ? p + 1 : -1, py > 0 ? p - rw : -1, py < rh - 1 ? p + rw : -1];
          for (const q of nb) if (q >= 0 && !seen[q]) { const qx = q % rw, qy = (q - qx) / rw; if (g[(y0 + qy) * W + x0 + qx] < thr) { seen[q] = 1; stack.push(q); } }
        }
        if (edge) continue;
        const bw = maxx - minx + 1, bh = maxy - miny + 1;
        if (n < area * 0.35 || n > area * 2.6 || bw / bh < 0.6 || bw / bh > 1.6 || n / (bw * bh) < 0.75) continue;
        const cx = x0 + sx / n, cy = y0 + sy / n, dist = Math.hypot(cx - corners[ri][0], cy - corners[ri][1]);
        if (!best || dist < best.dist) best = { x: cx, y: cy, dist };
      }
      return best;
    });
  }
  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-12) return null;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  function homography(src, dst) {
    const A = [], b = [];
    src.forEach(([x, y], i) => { const [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); });
    const h = solve(A, b); if (!h) return null;
    return (x, y) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  }
  /** Share (0..1) of dark pixels within r mm of a point given in mm. */
  function sampler(im, H, ppm, dark) {
    return (x, y, r) => {
      const [cx, cy] = H(x, y), rp = Math.max(1.5, r * ppm), r2 = rp * rp; let n = 0, k = 0;
      for (let yy = Math.floor(cy - rp); yy <= Math.ceil(cy + rp); yy++) for (let xx = Math.floor(cx - rp); xx <= Math.ceil(cx + rp); xx++) {
        if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) > r2 || xx < 0 || yy < 0 || xx >= im.W || yy >= im.H) continue;
        n++; if (im.g[yy * im.W + xx] < dark) k++;
      }
      return n ? k / n : 0;
    };
  }
  const MARK = 0.45, FAINT = 0.2;
  function readRow(vals, multi) {
    const marks = [], faint = [];
    vals.forEach((v, i) => { if (v >= MARK) marks.push(i); else if (v >= FAINT) faint.push(i); });
    if (multi) return { v: marks.length ? marks : faint.length ? faint : undefined, flag: faint.length ? "faint" : "" };
    if (marks.length === 1) return { v: marks[0], flag: faint.some((i) => vals[i] >= 0.32) ? "check" : "" };
    if (marks.length > 1) {
      const s = marks.slice().sort((a, b) => vals[b] - vals[a]); // one clearly darker than the rest (an erasure that wasn't): keep it, but ask
      return { v: vals[s[0]] - vals[s[1]] > 0.35 ? s[0] : undefined, flag: "multiple" };
    }
    if (faint.length === 1) return { v: faint[0], flag: "faint" };
    if (faint.length > 1) return { v: undefined, flag: "multiple" };
    return { v: undefined, flag: "" };
  }
  function readPage(src, prints) {
    const im = grayOf(src.canvas), { t, white } = otsu(im.g);
    const fids = findFiducials(im, Math.min(t, 110));
    if (fids.some((f) => !f)) return { err: "The four black corner squares weren't all found — is the whole sheet in the scan?" };
    const pts = fids.map((f) => [f.x, f.y]);
    for (const order of [[0, 1, 2, 3], [3, 2, 1, 0]]) { // upright, then upside down
      const dst = order.map((i) => pts[i]);
      for (const rec of prints) {
        const g = geo(rec), H = homography(g.fid, dst); if (!H) continue;
        const ppm = Math.hypot(dst[1][0] - dst[0][0], dst[1][1] - dst[0][1]) / (g.fid[1][0] - g.fid[0][0]);
        let black = 0; dst.forEach(([x, y]) => { black += im.g[Math.round(y) * im.W + Math.round(x)]; }); black /= 4;
        const dark = black + 0.6 * (white - black), S = sampler(im, H, ppm, dark);
        const code = decodeBits(g.strip.map(([x, y]) => (S(x, y, 1.1) > 0.5 ? 1 : 0)));
        if (!code) continue;
        const r = prints.find((p) => p.key === code.key);
        if (!r) return { err: "This sheet was printed for a different quiz (or a printing that isn't in this quiz any more)." };
        if (r !== rec) continue; // read with its own layout
        if (code.page >= g.pages) return { err: "The code strip on this sheet can't be read." };
        const answers = {}, flags = {}, vals = {};
        r.qs.forEach((q, i) => {
          const at = g.q(i); if (at.p !== code.page) return;
          const v = Array.from({ length: q.k }, (_, k) => { const p = g.opt(i, k); return S(p.x, p.y, 1.45); });
          const row = readRow(v, q.multi); vals[q.id] = v;
          if (row.v !== undefined) answers[q.id] = row.v; if (row.flag) flags[q.id] = row.flag;
        });
        let id = "", idFlag = "";
        if (!code.slot) {
          for (let c = 0; c < r.idDigits; c++) {
            const v = Array.from({ length: 10 }, (_, d) => { const p = g.id(c, d); return S(p.x, p.y, 1.45); });
            const row = readRow(v, false);
            if (row.v !== undefined) id += row.v; if (row.flag) idFlag = "ID: a digit is unclear";
          }
        }
        return { rec: r, code, answers, flags, vals, id, idFlag, H, ppm, im, g };
      }
    }
    return { err: "The code strip at the bottom wasn't recognised. Is this one of this quiz's mark sheets?" };
  }
  /** A straightened copy of the sheet (3 px per mm) for checking marks by eye. */
  function straighten(res) {
    const k = 3, { g, H, im } = res, w = Math.round(g.W * k), h = Math.round(g.H * k);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d"), out = ctx.createImageData(w, h), d = out.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [sx, sy] = H(x / k, y / k), ix = Math.round(sx), iy = Math.round(sy), o = (y * w + x) * 4;
      const v = ix >= 0 && iy >= 0 && ix < im.W && iy < im.H ? im.g[iy * im.W + ix] : 255;
      d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    return new Promise((res2) => c.toBlob((b) => res2(b ? URL.createObjectURL(b) : c.toDataURL("image/jpeg", 0.7)), "image/jpeg", 0.75));
  }
  const thumbOf = (canvas) => { const s = 160 / canvas.height, c = document.createElement("canvas"); c.width = Math.round(canvas.width * s); c.height = 160; c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.6); };

  // ---------- the dialog ----------
  const CSS = `.omr-ov{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}
.omr-box{background:var(--card,#fff);color:var(--ink,#111);width:min(1240px,97vw);height:93vh;border-radius:10px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 8px 40px rgba(0,0,0,.5)}
.omr-bar{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line,#ccc)}.omr-bar b{margin-right:auto}
.omr-tabs{display:flex;gap:6px}
.omr-main{flex:1;display:flex;min-height:0}.omr-side{width:300px;overflow:auto;padding:10px 14px;border-right:1px solid var(--line,#ccc);font-size:13px}
.omr-side label{display:flex;align-items:center;gap:6px;margin:6px 0}.omr-side h4{margin:12px 0 4px;border-bottom:1px solid var(--line,#ccc)}
.omr-frame{flex:1;border:0;background:#cfcfcf}.omr-read{flex:1;overflow:auto;padding:12px 16px}
.omr-drop{border:2px dashed var(--line,#999);border-radius:8px;padding:18px;text-align:center;margin-bottom:10px}.omr-drop.over{background:rgba(37,99,235,.12)}.omr-or{margin:6px 0;color:#888;font-size:12px}
.omr-table{width:100%;border-collapse:collapse;font-size:13px}.omr-table th,.omr-table td{border-bottom:1px solid var(--line,#ddd);padding:5px 6px;text-align:left;vertical-align:middle}
.omr-table th,.omr-table td:last-child,.omr-table td:nth-child(4){white-space:nowrap}.omr-table tr.bad td{background:rgba(220,80,40,.10)}.omr-table img.th{height:54px;cursor:zoom-in;border:1px solid #999;background:#fff}
.omr-chips{display:flex;flex-wrap:wrap;gap:3px}.omr-chip{font:12px/1.2 monospace;border:1px solid var(--line,#aaa);border-radius:4px;padding:1px 4px;background:transparent;color:inherit;cursor:pointer}
.omr-chip.flag{border-color:#e07b00;background:rgba(240,150,0,.25);font-weight:700}.omr-chip.blank{opacity:.55}
.omr-fix{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px;border:1px solid #e07b00;border-radius:6px;margin:4px 0}
.omr-crop{background-repeat:no-repeat;border:1px solid #999;background-color:#fff;flex:none}
.omr-big{position:fixed;inset:3vh 0 0 0;margin:auto;z-index:10000;max-height:94vh;max-width:96vw;box-shadow:0 0 0 100vmax rgba(0,0,0,.6);background:#fff;cursor:zoom-out}
.omr-foot{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 16px;border-top:1px solid var(--line,#ccc)}.omr-foot .hint{margin-right:auto}
.omr-err{color:#c33}`;
  function addCss() { if (document.getElementById("omr-css")) return; const s = mk("style"); s.id = "omr-css"; s.textContent = CSS; document.head.appendChild(s); }

  /**
   * The OMR sheets' print options (into side) and preview (into frame). opts.named: true = one sheet per student with the
   * name and School ID printed (its ID bubbles filled in), false = standard sheets students fill in; leave it out for the
   * choice in the panel itself. Returns { print(): Promise }.
   */
  function mountPrint(side, frame, quiz, ctx, opts) {
    addCss();
    if (!quiz.omr || !Array.isArray(quiz.omr.prints)) quiz.omr = { prints: [] };
    opts = opts || {};
    const { qs } = questionsOf(quiz), roster = students();
    if (!qs.length) { side.appendChild(mk("p", "", "This quiz has no multiple-choice questions yet — mark sheets read only multiple-choice and multiple-select answers.")); frame.srcdoc = ""; return { print: async () => {} }; }
    const fixed = opts.named !== undefined;
    const o = { keys: {}, blank: fixed ? !opts.named || !roster.length : !roster.length, count: 30, paper: "A4", title: ctx.quizName || "Quiz", course: ctx.courseName || "", list: roster };
    let rec = newRecord(quiz, o);
    const ids = roster.map((s) => String(s.schoolId || "")), idsOk = ids.length && ids.every((x) => /^\d+$/.test(x));
    let loaded = Promise.resolve();
    const refresh = () => { rec = newRecord(quiz, o); loaded = new Promise((r) => frame.addEventListener("load", r, { once: true })); frame.srcdoc = printHtml(quiz, rec, o.blank ? Object.assign({}, o, { count: 1 }) : o); info.textContent = `${qs.length} question${qs.length === 1 ? "" : "s"} · ${geo(rec).pages} page${geo(rec).pages === 1 ? "" : "s"} per sheet · ${o.blank ? `${o.count} sheet${o.count === 1 ? "" : "s"} to print (the preview shows one)` : `${o.list.length} student${o.list.length === 1 ? "" : "s"}`}`; }; // standard sheets: one in the preview, all of them printed
    side.appendChild(mk("h4", "", "Sheets"));
    if (fixed && !o.blank) side.appendChild(mk("p", "hint", `One sheet per student (${roster.length}), with their class number, name (with its pronunciation) and School ID printed and the ID bubbles filled in.`));
    if (fixed && opts.named && !roster.length) side.appendChild(mk("p", "hint", "There are no students on the roster yet, so these are standard sheets."));
    const radio = (txt, val, dis) => { const l = mk("label"), r = mk("input"); r.type = "radio"; r.name = "omr-kind"; r.checked = o.blank === val; r.disabled = !!dis; r.addEventListener("change", () => { o.blank = val; cnt.disabled = !val; refresh(); }); l.append(r, document.createTextNode(txt)); side.appendChild(l); return l; };
    if (!fixed) { radio(`One per student, name printed (${roster.length})`, false, !roster.length); radio("Blank — students fill in their School ID", true); }
    const cl = mk("label"), cnt = mk("input"); cnt.type = "number"; cnt.min = 1; cnt.max = 300; cnt.value = o.count; cnt.style.width = "70px"; cnt.disabled = !o.blank;
    cnt.addEventListener("change", () => { o.count = Math.max(1, Math.min(300, Number(cnt.value) || 1)); refresh(); }); cl.append(document.createTextNode(fixed ? "How many to print" : "Blank sheets"), cnt); if (!fixed || o.blank) side.appendChild(cl);
    if (roster.length && !idsOk) side.appendChild(mk("p", "hint", "Some School IDs in the roster aren't all digits: blank sheets can only read digit IDs, so give out the named sheets."));
    side.appendChild(mk("h4", "", "Page"));
    const pl = mk("label"), ps = mk("select"); Object.keys(PAPER).forEach((k) => { const op = mk("option", "", k); op.value = k; ps.appendChild(op); });
    ps.addEventListener("change", () => { o.paper = ps.value; refresh(); }); pl.append(document.createTextNode("Paper"), ps); side.appendChild(pl);
    const tl = mk("label"), ti = mk("input"); ti.type = "text"; ti.value = o.title; ti.addEventListener("input", () => { o.title = ti.value; clearTimeout(ti._t); ti._t = setTimeout(refresh, 300); }); tl.append(document.createTextNode("Title"), ti); side.appendChild(tl);
    const info = mk("p", "hint"); side.appendChild(info);
    side.appendChild(mk("p", "hint", "Print at 100% (actual size) and don't staple over the black squares. Only multiple-choice and multiple-select questions are on the sheet. Printing again later is fine: each printing is remembered, so older sheets still read."));
    const doPrint = async () => {
      await loaded; // (a setting changed as the button was pressed: print the page that is showing now)
      quiz.omr.prints = quiz.omr.prints.filter((p) => p.key !== rec.key).concat([rec]).slice(-30); try { await ctx.save(); } catch (e) {}
      if (o.blank && o.count > 1) { // the preview shows one standard sheet: print them all
        const all = new Promise((r) => frame.addEventListener("load", r, { once: true }));
        frame.srcdoc = printHtml(quiz, rec, o); await all;
        frame.contentWindow.focus(); frame.contentWindow.print();
        loaded = new Promise((r) => frame.addEventListener("load", r, { once: true })); frame.srcdoc = printHtml(quiz, rec, Object.assign({}, o, { count: 1 }));
        return;
      }
      frame.contentWindow.focus(); frame.contentWindow.print();
    };
    if (!fixed) { const pb = mk("button", "btn btn-primary", "Print"); pb.addEventListener("click", doPrint); side.appendChild(pb); }
    refresh();
    return { print: doPrint };
  }


  function open(quiz, ctx, tab) {
    addCss();
    if (!quiz.omr || !Array.isArray(quiz.omr.prints)) quiz.omr = { prints: [] };
    const ov = mk("div", "omr-ov"), box = mk("div", "omr-box"), bar = mk("div", "omr-bar");
    const scanOnly = tab === "scan"; // "Add OMR Marksheet": reading only (printing is in Quiz Formatting → Printing)
    bar.appendChild(mk("b", "", scanOnly ? `OMR mark sheets — ${ctx.quizName || "quiz"}: read the scans` : `Mark sheets — ${ctx.quizName || "quiz"}`));
    const tabs = mk("div", "omr-tabs"), tP = mk("button", "btn btn-ghost btn-small", "1 Print sheets"), tR = mk("button", "btn btn-ghost btn-small", "2 Read scans");
    tabs.append(tP, tR); if (!scanOnly) bar.appendChild(tabs);
    const closeB = mk("button", "btn btn-ghost btn-small", "Close"); bar.appendChild(closeB);
    const main = mk("div", "omr-main"); box.append(bar, main); ov.appendChild(box); document.body.appendChild(ov);
    const urls = [];
    const close = () => { urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (e) {} }); ov.remove(); };
    closeB.addEventListener("click", close);
    const show = (which) => { [[tP, "print"], [tR, "read"]].forEach(([el, w]) => { el.classList.toggle("btn-primary", which === w); el.classList.toggle("btn-ghost", which !== w); }); main.textContent = ""; box.querySelectorAll(":scope > .omr-foot").forEach((e) => e.remove()); (which === "print" ? printTab : readTab)(); };
    tP.addEventListener("click", () => show("print")); tR.addEventListener("click", () => show("read"));

    function printTab() {
      const side = mk("div", "omr-side"), frame = mk("iframe", "omr-frame"); main.append(side, frame);
      mountPrint(side, frame, quiz, ctx);
    }

    function readTab() {
      const wrap = mk("div", "omr-read"); main.appendChild(wrap);
      const prints = quiz.omr.prints;
      if (!prints.length) { wrap.appendChild(mk("p", "", scanOnly ? "No OMR mark sheets have been printed for this quiz yet — print them first: Quiz Formatting → Printing → OMR mark sheet." : "No mark sheets have been printed for this quiz yet — print them in “1 Print sheets” first.")); return; }
      const drop = mk("div", "omr-drop"), fi = mk("input"); fi.type = "file"; fi.multiple = true; fi.accept = ".pdf,application/pdf,image/*";
      // a phone or tablet: take pictures of the sheets with its camera
      const cam = mk("input"); cam.type = "file"; cam.accept = "image/*"; cam.setAttribute("capture", "environment"); cam.multiple = true; cam.hidden = true;
      const camB = mk("button", "btn btn-ghost btn-small", "📷 Scan with the camera"); camB.type = "button"; camB.title = "On a phone or tablet: take a picture of each sheet (flat, the whole page, the four black squares showing)";
      camB.addEventListener("click", () => cam.click());
      drop.append(mk("div", "", "1. Upload the scanned sheets (a PDF from the copier, or pictures) — drop them here or choose them: "), fi, mk("div", "omr-or", "or"), camB, cam);
      const steps = mk("p", "hint", "2. The sheets are read here, in your browser. 3. Check the orange ones: click an answer to see the marks and fix it. 4. Save them to a paper form (it then works like any QR form).");
      const status = mk("p", "hint"), list = mk("div");
      wrap.append(drop, steps, status, list);
      const roster = students(), byId = new Map(roster.map((s) => [key(s.schoolId), s]));
      const findSt = (id) => byId.get(key(id)) || roster.find((s) => /^\d+$/.test(String(s.schoolId || "")) && id && Number(s.schoolId) === Number(id)) || null;
      const rows = [], errors = [];
      let onlyBad = false;
      const qById = new Map(); prints.forEach((p) => p.qs.forEach((q) => qById.set(q.id, q)));
      const choiceLabel = (q, v) => v === undefined || v === null || (Array.isArray(v) && !v.length) ? "–" : Array.isArray(v) ? v.map((i) => label(quiz, i)).join("") : label(quiz, v);
      const issues = (r) => Object.keys(r.flags).length + (r.st ? 0 : 1) + (r.idFlag ? 1 : 0) + (r.dupe ? 1 : 0);

      async function addFiles(files) {
        if (!files.length) return;
        fi.disabled = true;
        const pages = await pagesOf(files, (t) => { status.textContent = t; });
        for (let i = 0; i < pages.length; i++) {
          const pg = pages[i]; status.textContent = `Reading sheet ${i + 1} of ${pages.length}…`;
          await new Promise((r) => setTimeout(r, 0));
          if (pg.err) { errors.push({ where: `${pg.file}${pages.length > 1 ? ` p.${pg.page}` : ""}`, err: pg.err }); continue; }
          let res; try { res = readPage(pg, prints); } catch (e) { res = { err: e.message }; }
          if (res.err) { errors.push({ where: `${pg.file} p.${pg.page}`, err: res.err, thumb: thumbOf(pg.canvas) }); continue; }
          const img = await straighten(res); urls.push(img);
          const st = res.code.slot ? findSt(res.rec.slots[res.code.slot - 1]) : findSt(res.id);
          // the pages of one student's sheet come together
          const join = rows.find((r) => r.rec === res.rec && r.pagesRead.indexOf(res.code.page) < 0 && (res.code.slot ? r.slot === res.code.slot : st && r.st === st && !r.slot));
          const part = { img, page: res.code.page, where: `${pg.file}${pg.page > 1 || pages.length > 1 ? ` p.${pg.page}` : ""}` };
          if (join) { Object.assign(join.answers, res.answers); Object.assign(join.flags, res.flags); join.parts.push(part); join.pagesRead.push(res.code.page); if (res.idFlag) join.idFlag = res.idFlag; }
          else rows.push({ rec: res.rec, slot: res.code.slot, st, id: res.id, idFlag: res.idFlag, answers: res.answers, flags: res.flags, parts: [part], pagesRead: [res.code.page] });
        }
        fi.disabled = false; fi.value = "";
        status.textContent = `${rows.length} student${rows.length === 1 ? "" : "s"} read${errors.length ? ` · ${errors.length} page${errors.length === 1 ? "" : "s"} couldn't be read` : ""}.`;
        render();
      }
      fi.addEventListener("change", () => addFiles([...fi.files]));
      cam.addEventListener("change", () => { addFiles([...cam.files]).then(() => { cam.value = ""; }); });
      drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles([...e.dataTransfer.files]); });

      const big = (src) => { const im = mk("img", "omr-big"); im.src = src; im.addEventListener("click", () => im.remove()); document.body.appendChild(im); };
      const crop = (part, W, x, y, w, h, z) => { const k = 3 * z, d = mk("div", "omr-crop"); d.style.width = `${w * k}px`; d.style.height = `${h * k}px`; d.style.backgroundImage = `url(${part.img})`; d.style.backgroundSize = `${W * k}px auto`; d.style.backgroundPosition = `${-x * k}px ${-y * k}px`; return d; };
      let fixing = null; // {row, qid}

      function render() {
        list.textContent = "";
        rows.forEach((r) => { r.dupe = !!r.st && rows.filter((x) => x.st === r.st).length > 1; });
        const bad = rows.filter((r) => issues(r) > 0).length;
        const top = mk("div", "omr-foot"); top.style.borderTop = "0"; top.style.padding = "0 0 8px";
        top.appendChild(mk("span", "hint", rows.length ? `${rows.length} sheet${rows.length === 1 ? "" : "s"} · ${bad} to check (orange). Click an answer to see the marks and fix it.` : ""));
        if (rows.length) { const l = mk("label"), c = mk("input"); c.type = "checkbox"; c.checked = onlyBad; c.addEventListener("change", () => { onlyBad = c.checked; render(); }); l.append(c, document.createTextNode(" Only sheets to check")); top.appendChild(l); }
        list.appendChild(top);
        if (rows.length) {
          const t = mk("table", "omr-table"), hr = mk("tr");
          ["Sheet", "Student", "Answers", "Score", ""].forEach((x) => hr.appendChild(mk("th", "", x)));
          const th = mk("thead"); th.appendChild(hr); t.appendChild(th);
          const tb = mk("tbody");
          rows.forEach((r, ri) => {
            if (onlyBad && !issues(r)) return;
            const tr = mk("tr", issues(r) ? "bad" : "");
            const c1 = mk("td"); r.parts.forEach((p) => { const im = mk("img", "th"); im.src = p.img; im.title = `${p.where} — click to enlarge`; im.addEventListener("click", () => big(p.img)); c1.appendChild(im); });
            const c2 = mk("td"), sel = mk("select"), none = mk("option", "", r.slot ? "(not on the roster any more)" : `— choose — (read: ${r.id || "nothing"})`); none.value = ""; sel.appendChild(none);
            roster.forEach((s) => { const op = mk("option", "", `${s.classNumber ? `#${s.classNumber} ` : ""}${s.name} · ${s.schoolId || ""}`); op.value = s.id; if (r.st === s) op.selected = true; sel.appendChild(op); });
            sel.addEventListener("change", () => { r.st = roster.find((s) => s.id === sel.value) || null; r.idFlag = ""; render(); });
            c2.appendChild(sel);
            const why = [r.idFlag, !r.st ? (r.slot ? "" : `School ID “${r.id || "?"}” isn't on the roster`) : "", r.dupe ? "this student has two sheets — the last one counts" : ""].filter(Boolean).join(" · ");
            if (why) c2.appendChild(mk("div", "omr-err", why));
            if (!r.slot && r.parts[0]) { const b = mk("button", "omr-chip", "ID marks"); b.addEventListener("click", () => { fixing = fixing && fixing.row === r && fixing.qid === "#id" ? null : { row: r, qid: "#id" }; render(); }); c2.appendChild(b); }
            const c3 = mk("td"), chips = mk("div", "omr-chips");
            r.rec.qs.forEach((q) => {
              const v = r.answers[q.id], f = r.flags[q.id];
              const b = mk("button", `omr-chip${f ? " flag" : ""}${v === undefined ? " blank" : ""}`, `${q.n}${choiceLabel(q, v)}`);
              b.title = f === "multiple" ? "More than one bubble filled" : f === "faint" ? "A light mark — an answer, or an erasure?" : f === "check" ? "A mark plus a light one (an erasure?)" : v === undefined ? "Left blank" : "";
              b.addEventListener("click", () => { fixing = fixing && fixing.row === r && fixing.qid === q.id ? null : { row: r, qid: q.id }; render(); });
              chips.appendChild(b);
            });
            c3.appendChild(chips);
            const score = ScoringModule.gradeQuizSubmission(quiz, r.answers), total = ScoringModule.quizTotal(quiz);
            const c4 = mk("td", "", `${score}${total ? ` / ${total}` : ""}`);
            const c5 = mk("td"), del = mk("button", "btn btn-ghost btn-small", "Remove"); del.title = "Leave this sheet out"; del.addEventListener("click", () => { rows.splice(ri, 1); render(); }); c5.appendChild(del);
            tr.append(c1, c2, c3, c4, c5); tb.appendChild(tr);
            if (fixing && fixing.row === r) tb.appendChild(fixRow(r));
          });
          t.appendChild(tb); list.appendChild(t);
        }
        if (errors.length) {
          list.appendChild(mk("h4", "", "Pages that couldn't be read"));
          errors.forEach((e) => { const d = mk("div", "omr-fix"); if (e.thumb) { const im = mk("img", ""); im.src = e.thumb; im.style.height = "80px"; im.style.cursor = "zoom-in"; im.addEventListener("click", () => big(e.thumb)); d.appendChild(im); } d.appendChild(mk("span", "", `${e.where}: ${e.err}`)); list.appendChild(d); });
          list.appendChild(mk("p", "hint", "Rescan those pages straight and whole (200–300 dpi), then drop them in again."));
        }
        foot();
      }
      function fixRow(r) {
        const tr = mk("tr"), td = mk("td"); td.colSpan = 5; const d = mk("div", "omr-fix");
        const g = geo(r.rec);
        if (fixing.qid === "#id") {
          const part = r.parts[0];
          d.appendChild(crop(part, g.W, 22, 40, 10 + r.rec.idDigits * 6, 68, 1.6));
          d.appendChild(mk("span", "", "Choose the student in the list on the left."));
        } else {
          const i = r.rec.qs.findIndex((q) => q.id === fixing.qid), q = r.rec.qs[i], at = g.q(i);
          const part = r.parts.find((p) => p.page === at.p) || r.parts[0];
          d.appendChild(crop(part, g.W, at.x - 1, at.y - 0.5, g.cw + 2, g.rowH + 1, 3));
          d.appendChild(mk("b", "", `Question ${q.n}:`));
          const cur = r.answers[q.id];
          const set = (v) => { if (v === undefined) delete r.answers[q.id]; else r.answers[q.id] = v; delete r.flags[q.id]; render(); };
          for (let k = 0; k < q.k; k++) {
            const on = Array.isArray(cur) ? cur.includes(k) : cur === k;
            const b = mk("button", `btn btn-small${on ? " btn-primary" : " btn-ghost"}`, label(quiz, k));
            b.addEventListener("click", () => {
              if (q.multi) { const s = new Set(Array.isArray(cur) ? cur : []); if (s.has(k)) s.delete(k); else s.add(k); const a = [...s].sort((x, y) => x - y); r.answers[q.id] = a.length ? a : undefined; if (!a.length) delete r.answers[q.id]; render(); }
              else set(k);
            });
            d.appendChild(b);
          }
          const bl = mk("button", "btn btn-small btn-ghost", "Blank"); bl.addEventListener("click", () => set(undefined)); d.appendChild(bl);
          if (r.flags[q.id]) { const ok = mk("button", "btn btn-small btn-ghost", "Keep as read"); ok.addEventListener("click", () => { delete r.flags[q.id]; render(); }); d.appendChild(ok); }
        }
        td.appendChild(d); tr.appendChild(td); return tr;
      }
      const footEl = mk("div", "omr-foot"); box.appendChild(footEl);
      function foot() {
        footEl.textContent = "";
        if (!rows.length) return;
        const paper = (quiz.forms || []).filter((f) => f.paper);
        footEl.appendChild(mk("span", "hint", "Saved sheets become a paper form in QR forms — it works with the scoring modes like any other form."));
        const l = mk("label"), s = mk("select"), nw = mk("option", "", "a new paper form"); nw.value = ""; s.appendChild(nw);
        paper.forEach((f) => { const op = mk("option", "", f.name); op.value = f.id; if (ctx.formId === f.id) op.selected = true; s.appendChild(op); });
        const nm = mk("input"); nm.type = "text"; nm.value = `Paper · ${new Date().toLocaleDateString(undefined, { month: "numeric", day: "numeric" })}`; nm.style.width = "130px";
        const sync = () => { nm.hidden = !!s.value; }; s.addEventListener("change", sync); sync();
        l.append(document.createTextNode("Save to "), s, nm); footEl.appendChild(l);
        const sv = mk("button", "btn btn-primary", "Save to Results");
        sv.addEventListener("click", async () => {
          const ready = rows.filter((r) => r.st);
          const left = rows.length - ready.length, open2 = rows.reduce((a, r) => a + Object.keys(r.flags).length, 0);
          if ((left || open2) && !confirm(`${left ? `${left} sheet${left === 1 ? " has" : "s have"} no student and won't be saved. ` : ""}${open2 ? `${open2} answer${open2 === 1 ? " is" : "s are"} still orange (saved as read). ` : ""}Save anyway?`)) return;
          let form = paper.find((f) => f.id === s.value);
          if (!form) { form = { id: "paper_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: nm.value.trim() || "Paper", token: null, open: false, paper: true, counts: true, createdAt: new Date().toISOString() }; quiz.forms.push(form); }
          const at = new Date().toISOString();
          ready.forEach((r) => {
            const sid = String(r.st.schoolId || "");
            quiz.submissions = quiz.submissions.filter((x) => !(x.form === form.id && x.sid === sid));
            quiz.submissions.push({ sid, name: r.st.name || "", form: form.id, attempt: 1, at, answers: { ...r.answers }, overrides: {}, paper: true });
          });
          sv.disabled = true;
          try { await ctx.onSaved(form, ready.length); } finally { close(); }
        });
        footEl.appendChild(sv);
      }
      render();
    }
    show(scanOnly || (tab === "read" && quiz.omr.prints.length) ? "read" : "print");
  }

  window.OMR = { open, mountPrint, _test: { geo, bitsOf, decodeBits, questionsOf, printHtml, newRecord, readPage } };
})();
