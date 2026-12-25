"""Writes css/cyber.css (the Cyberpunk theme). Glass edges and light tubes are small SVGs stretched with border-image;
they are generated here so that sizes and colors stay in one place. Run from the repo root: python3 tools/cyber_css.py"""
from urllib.parse import quote
C, P = "#5fdde6", "#ff6fa6"            # the two lights: cyan, pink
def uri(w, h, body): return 'url("data:image/svg+xml,' + quote(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{body}</svg>', safe=" =:/,.()'-;<>") .replace('"', "'") + '")'
def pts(p): return " ".join(f"{x:g},{y:g}" for x, y in p)
def grad(i, *stops): return f"<linearGradient id='{i}' x1='0' y1='0' x2='.35' y2='1'>" + "".join(f"<stop offset='{o}' stop-color='{c}' stop-opacity='{a}'/>" for o, c, a in stops) + "</linearGradient>"
def cutp(m, W, S, cut): return [(cut+m, m), (W-m, m), (W-m, S-cut-m), (W-cut-m, S-m), (m, S-m), (m, cut+m)]
def light(W, S, cut, m, c, fill, edge, tint=0., k=2.5): # a shape thrown onto the screen by a projector: a wash of light, a fine edge, brighter corners
    p = cutp(m, W, S, cut); q = f"points='{pts(p)}' stroke-linejoin='round'"; a, b = m, W-m; e = S-m
    o = (f"<polygon {q} fill='#0a0d0f' fill-opacity='{tint}'/>" if tint else "") + "<defs>" + grad("w", (0, c, fill*1.25), (1, c, fill*.7)) + f"</defs><polygon {q} fill='url(#w)'/>"
    o += "".join(f"<polygon {q} fill='none' stroke='{c}' stroke-opacity='{edge*x:.3f}' stroke-width='{y}'/>" for y, x in ((10, .05), (7, .06), (4.2, .09), (1, .72)))
    return uri(W, S, o + f"<path d='M{a} {m+cut+k}V{m+cut}L{a+cut} {m}h{k}M{b} {e-cut-k}V{e-cut}L{b-cut} {e}h-{k}' fill='none' stroke='{c}' stroke-opacity='{min(1, edge*1.25):.2f}' stroke-width='1.5'/>")
W_ = "#dff4f6"
V = {
 "btn": light(48, 48, 8, 5, W_, .06, .46), "btn-wall": light(48, 48, 8, 5, W_, .05, .5, .72), "btn-over": light(48, 48, 8, 5, C, .17, .95), "btn-on": light(48, 48, 8, 5, C, .30, 1.), "btn-main": light(48, 48, 8, 5, P, .24, 1.), "btn-main-over": light(48, 48, 8, 5, P, .42, 1.),
 "menu": light(64, 64, 11, 2, W_, .03, .6, .95),
}
T = 'html[data-theme="cyberpunk"]'; D = T + " :is(#course-detail-section, .pcc)"  # a course page, and the full-screen Consoles
CUT = "polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px)"
SMOKE, BEHIND = 'url("../img/cyber-smoke.webp") 0 0 / 900px', 'url("../img/cyber-wall-soft.webp") center top / cover fixed no-repeat'
def smoked(a, b): return f"linear-gradient(168deg, rgba(255, 255, 255, .055), rgba(255, 255, 255, 0) 45%), {SMOKE}, linear-gradient(rgba(15, 19, 21, {a}), rgba(11, 14, 16, {b})), {BEHIND}"
# what must hide the text that slides under it (sticky names, section heads) needs a solid ground: the screen's own shade
SOLID = "linear-gradient(#14191b, #14191b)"
def wash(a, b=None): return f"linear-gradient(90deg, rgba(190, 236, 242, {a}), rgba(190, 236, 242, {a*.22 if b is None else b:.3f}))"
def line(side): # a line of light along one edge
    g = "rgba(200, 240, 245, 0), rgba(200, 240, 245, .62) 5%, rgba(200, 240, 245, .62) 95%, rgba(200, 240, 245, 0)"
    return f"linear-gradient(90deg, {g}) {side} / 100% 1px no-repeat" if side in ("top", "bottom") else f"linear-gradient({g}) {side} / 1px 100% no-repeat"
def IMG(n): return f'url("../img/cyber-{n}.webp")'
DET, LONE = ".jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail", ".jr-pad-screen:not(:has(> .jr-pad-list)):not(.sg-bare > .sg-pad > .jr-pad-stack > .sg-screen)"
OV = ":is(#admin-overlay, #cm-dlg, #cm-modal, #cm-setup, #dbk-overlay, #help-overlay, #journal-modal, .omr-ov, #qs-overlay, #qts-overlay, #qg-setup, .pg-arrange, .ggo-dlg, .pst-ov, .ci-qr-ov)"
MENU = ":is(.ggo-menu, .split-menu, .desk-label-menu, .qs-menu, .qts-menu, .qz-menu-list, .schedule-picker, #qrich-listmenu, ul.theme-list.settings-panel)"
NEON = lambda c: f"0 0 7px {c}, 0 0 22px {c}"
cy, pk = "rgba(70, 205, 218, .55)", "rgba(255, 84, 146, .55)"
HL = {"red": "255, 92, 84", "orange": "255, 158, 70", "yellow": "255, 224, 100", "green": "104, 226, 150", "teal": "70, 222, 222", "blue": "104, 176, 255", "purple": "190, 150, 255", "pink": "255, 130, 186", "gray": "186, 200, 206"}
ARROW = uri(10, 6, '<path d="M1 1 L5 5 L9 1" fill="none" stroke="rgb(214,240,244)" stroke-width="1.5"/>') + " right 6px center / 9px 6px no-repeat"
MARKS = "\n".join(f"{T} .att-hl-{k}:not(option) {{ --mk: {v}; }}" for k, v in HL.items()) + f"""
{T} [class*="att-hl-"]:not(option):not(#ggo-none) {{ background: linear-gradient(90deg, rgba(var(--mk), .95) 0 3px, rgba(var(--mk), .33) 3px, rgba(var(--mk), .15)), rgba(8, 12, 13, .5) !important; color: color-mix(in srgb, rgb(var(--mk)) 24%, #fff) !important; font-weight: 700; text-shadow: 0 1px 1px rgba(0, 0, 0, .55); box-shadow: inset 0 0 0 1px rgba(var(--mk), .38), 0 0 9px rgba(var(--mk), .22); padding-left: 9px; }}
{T} [class*="att-hl-"]:not(option) > option:not([class*="att-hl-"]) {{ background: #1c2123; color: #eef3f4; font-weight: 400; }}"""
css = f'''/* ===== Cyberpunk: one screen of smoked glass on a concrete wall, and everything on it is light =====
   WRITTEN BY tools/cyber_css.py: change that file, not this one.
   Behind: a concrete wall with neon tubes, a real 3D scene traced with Blender (tools/cyber_scene.py). In front: ONE large
   pane of smoked glass in a steel frame (.wrap). Buttons, lines, tables and text are thrown onto it by a projector: washes
   and fine edges of light, no boxes, no glass or metal inside the screen. Only what lies in front of the screen (dialogs,
   the Classroom Timer) has a frame of its own.
   It starts from the clean rules shared with Light and Dark (css/plain.css holds its smoke grays). The blurred wall in
   the glass is a small ready-made picture fixed to the window, not a live blur, so scrolling stays light. Nothing may lie
   over the text (no projector lines), and small text has no glow: letters must stay sharp.
   Three lights: white = everything; cyan = where you are, what you selected, what you point at; pink = the main action.
   Keep it quiet: fine edges and soft washes. Bright outlines and strong glows turn it into a cartoon. */
{T} {{
''' + "".join(f"  --cy-{k}: {v};\n" for k, v in V.items()) + f'''  --cyan: {C}; --hot: {P};
  --font-heading: "Chakra Petch", "Hiragino Sans", "Noto Sans JP", sans-serif; --font-body: "Chakra Petch", "Hiragino Sans", "Noto Sans JP", sans-serif;
  --radius: 0px; --radius-small: 0px; --peer: 255, 150, 190;
}}
{T} .scoring-table {{ --peer: 255, 150, 190; }}

/* ---------- the wall ---------- */
{T} body {{ background: #54595b; }}
{T} body:has(> .wrap)::before {{ content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none; will-change: transform; background: url("../img/cyber-wall.webp") center top / cover no-repeat #54595b; }}
/* the screen */
{T} .wrap:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ position: relative; z-index: 1; box-sizing: border-box; width: calc(100% - 2 * clamp(6px, 2.7vw, 60px)); max-width: 1660px; min-height: calc(100vh - 30px); margin: 14px auto 16px; padding: 20px 34px 34px; border: 1px solid transparent; background: none; font-weight: 500; text-shadow: none; }}
{T} .wrap :where(select, input, textarea, button) {{ font-weight: 500; }}
/* lists: our own arrow. Safari otherwise paints its own gray box, and the colored light of a mark is lost under it */
:where({T} select:not([multiple], [size])) {{ padding-left: 7px; }}
{T} select:not([multiple], [size]) {{ -webkit-appearance: none; appearance: none; background-image: {ARROW.split(' right')[0]} !important; background-position: right 6px center !important; background-size: 9px 6px !important; background-repeat: no-repeat !important; padding-right: 19px !important; }}
{T} select[class*="att-hl-"]:not(#ggo-none):not(#ggo-nil) {{ background: {ARROW}, linear-gradient(90deg, rgba(var(--mk), .95) 0 3px, rgba(var(--mk), .33) 3px, rgba(var(--mk), .15)), rgba(8, 12, 13, .5) !important; }}
/* the steel frame, then behind it the glass (.wall-behind in the page). The blurred wall in the glass is fixed to the window by itself, exactly like the wall, and only cut to the glass's shape:
   both move as one while you scroll. (background-attachment: fixed is redrawn separately and lags behind.)
   The border needs a visible color: Safari leaves out the frame picture of a transparent one. */
{T} .wrap::before {{ content: ""; position: absolute; inset: -1px; z-index: -1; pointer-events: none; border: 1px solid #1b2022; border-image: {IMG('frame-slab')} 72 fill / 44px stretch; }}
{T} .wall-behind {{ display: block; position: absolute; inset: 3px; z-index: -2; pointer-events: none; clip-path: {CUT}; }}
{T} .wall-behind i {{ position: fixed; inset: 0; will-change: transform; background: url("../img/cyber-wall-soft.webp") center top / cover no-repeat #1b2022; }}
{T} .wall-behind::after {{ content: ""; position: absolute; inset: 0; background: radial-gradient(120% 700px at 50% 0, rgba(200, 240, 245, .05), rgba(200, 240, 245, 0) 70%), {SMOKE}, rgba(6, 9, 10, .36); }}
{T} .header:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ margin-bottom: 4px; padding: 0 4px; border: 0; border-image: none; background: none; }}
{T} .header h1 {{ font-family: var(--font-heading); font-weight: 600; font-size: 1.05rem; letter-spacing: .06em; color: #ffe3ee; text-shadow: {NEON(pk)}; }}
{T} #help-btn {{ color: #f0fbfc !important; border: 1px solid rgba(210, 242, 246, .7) !important; background: rgba(200, 240, 245, .06) !important; box-shadow: 0 0 8px rgba(200, 240, 245, .25); }}
{T} .autosave-indicator {{ color: #d5e6e9 !important; }}

/* ---------- buttons: shapes of light ---------- */
{T} :is(.btn, .session-present-btn, .jr-pinpill, .btn-ghost, .jr-pad-back, .jr-pad-new):not(#ggo-none):not(#ggo-nil) {{ border: 1px solid transparent !important; border-radius: 0 !important; background: none !important; border-image: var(--cy-btn) 16 fill / 16px / 5px stretch !important; box-shadow: none; color: #eefafb !important; text-shadow: 0 0 8px rgba(200, 240, 245, .45); }}
{T} :is(.jr-pad-back, .jr-pad-new):not(#ggo-none) {{ padding: 4px 11px; }}
{T} :is(.btn, .btn-ghost, .jr-pad-back, .jr-pad-new):not(:disabled):hover:not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-over) !important; color: #fff !important; }}
{T} .btn:is(.cmq-danger, .pad-danger, .pres-ds-del):not(#ggo-none):not(#ggo-nil) {{ color: var(--bad) !important; }}
{T} :is(.btn-primary, .session-present-btn):not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-main) !important; color: #fff !important; font-weight: 600; text-shadow: 0 0 10px {pk}, 0 1px 2px rgba(0, 0, 0, .6); }}
{T} .btn-primary:not(:disabled):hover:not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-main-over) !important; }}
/* a choice that is switched on is cyan, so that pink stays for actions */
{T} :is(.jr-pinpill.on, .btn-primary:is([aria-pressed="true"], [aria-checked="true"])):not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-on) !important; color: #fff !important; text-shadow: 0 0 10px {cy}, 0 1px 2px rgba(0, 0, 0, .6); }}
{T} :is(.module-save, .sg-headr .btn-primary, #roster-panel > .panel-toolbar .btn-primary, #journal-panel .panel-toolbar .btn-primary):not(#ggo-none) {{ font-family: var(--font-heading); }}
{T} .cmq-warn {{ color: #ff8fbd !important; }}
{T} :is(input, select, textarea):focus {{ outline: none; border-color: var(--cyan) !important; box-shadow: 0 0 0 1px var(--cyan), 0 0 12px rgba(70, 205, 218, .5); }}

/* ---------- a course page ---------- */
{T} main.card:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border: 0; border-image: none; background: none; box-shadow: none; clip-path: none; padding: 6px 0 0; }}
{D} {{ /* inside the screen no surface is solid: only washes of light */
  --card: rgba(190, 236, 242, .035); --paper: rgba(190, 236, 242, .06); --field: rgba(190, 236, 242, .07); --band: rgba(190, 236, 242, .12); --shell: transparent; --bar: transparent; --index: transparent;
  --head: rgba(190, 236, 242, .13); --group: rgba(190, 236, 242, .10); --tray: rgba(190, 236, 242, .05); --alt: rgba(190, 236, 242, .04); --line: rgba(200, 240, 245, .22); --edge: rgba(200, 240, 245, .48);
  --th-bg: rgba(190, 236, 242, .11); --td-bg: transparent; --col-alt: rgba(190, 236, 242, .05); --attendance-sep: rgba(200, 240, 245, .38); --tint: rgba(70, 205, 218, .24);
}}
{D} :is(select, input) option {{ background: #1c2123; color: #eef3f4; }}
{D} > .section-header {{ margin-bottom: 4px !important; }}
{T} #course-detail-title {{ font: 600 2rem/1.15 var(--font-heading); letter-spacing: .05em; color: #f2ffff !important; text-shadow: 0 0 6px rgba(150, 236, 242, .7), 0 0 20px rgba(70, 205, 218, .65), 0 0 54px rgba(70, 205, 218, .45); }}
/* the module menu and a module's own rows: parted by lines of light */
{D} .main-tab-row {{ margin: 0 0 8px; padding: 6px 0 14px; gap: 8px 12px; justify-content: center; flex-wrap: wrap; border: 0; box-shadow: none; background: {line("bottom")}; }}
{D} .main-tab-row .tab-btn {{ margin: 0; padding: 9px 20px; border: 1px solid transparent; border-image: var(--cy-btn) 16 fill / 16px / 5px stretch; background: none; font: 500 1.04rem/1.2 var(--font-heading); letter-spacing: .03em; color: #e6f3f5; text-shadow: 0 0 8px rgba(200, 240, 245, .4); animation: none; box-shadow: none; }}
{D} .main-tab-row .tab-btn:hover {{ border-image-source: var(--cy-btn-over); color: #fff; }}
{D} .main-tab-row .tab-btn-active, {D} .main-tab-row .tab-btn-active:hover {{ border-image-source: var(--cy-btn-on); background: none; color: #fff; font-weight: 600; text-shadow: {NEON(cy)}; }}
{D} > .tab-panel {{ animation: none !important; background: none; }}
{D} .jr-stage-head {{ margin: 0 0 12px !important; padding: 4px 6px 8px !important; min-height: 44px; border: 0 !important; background: {line("bottom")} !important; }}
{D} .jr-stage-head:has(+ .jr-pad-stack:not(.jr-pad-alt-on, .cm-nocmd) > .jr-pad-cmd) {{ margin-bottom: 0 !important; background: none !important; }}
{D} .jr-pad-cmd {{ margin: 0 0 12px !important; padding: 2px 6px 12px !important; border: 0 !important; background: {line("bottom")} !important; }}
{D} :is(#roster-panel, #journal-panel) > .panel-toolbar {{ margin-bottom: 12px; padding: 6px 6px 14px; border: 0; background: {line("bottom")} !important; }}
{D} :is(.jr-pad-ctl, .jr-sf) {{ margin-top: 14px; padding: 14px 6px 6px; border: 0 !important; background: {line("top")} !important; }}
{D} .jr-stage-foot {{ margin-top: 8px; padding: 10px 6px 2px; border: 0; background: {line("top")}; }}
{D} .jr-stage-foot .jr-pad-bar.on i {{ background: var(--cyan); box-shadow: 0 0 9px 1px var(--cyan); }}
{D} .attendance-settings:is(:not(.jr-pad-screen *), .sg-bare .scoring-tool-view > .attendance-settings) {{ margin-top: 12px; padding: 10px 12px; border: 1px solid var(--line); background: rgba(190, 236, 242, .03); }}
{D} .attendance-settings .attendance-settings-header:not(#ggo-none):not(#ggo-nil) {{ background: none !important; margin-bottom: 0; border-radius: 0; }}
{D} :is(.cm-sel, .sg-sel) {{ font-family: var(--font-heading); font-weight: 500; color: #cfdee1; }}
{D} :is(.cm-sel, .sg-sel):hover {{ color: #fff; }}
{D} :is(.cm-sel, .sg-sel).on {{ font-weight: 600; color: #fff; border-bottom: 2px solid var(--cyan) !important; text-shadow: {NEON(cy)}; box-shadow: 0 7px 9px -6px var(--cyan); }}
/* the index and the information, side by side with a line of light between them */
{D} .jr-pad-screen:has(> .jr-pad-list) {{ gap: 0; border: 0 !important; background: none !important; overflow: visible !important; }}
{D} .jr-pad-screen > .jr-pad-list {{ min-width: 0; border: 0 !important; border-radius: 0 !important; padding: 0 14px 0 0 !important; background: {line("right")} !important; }}
{D} {DET} {{ min-width: 0; border: 0 !important; border-radius: 0 !important; padding: 0 0 0 14px !important; background: none !important; }}
{D} {LONE}, {D} .sg-bare > .sg-pad > .jr-pad-stack > .sg-screen {{ min-width: 0; border: 0 !important; border-radius: 0 !important; background: none !important; }}
{D} :is(.jr-pad-listhead, .jr-pad-dethead) {{ min-height: 42px; padding: 6px 10px 8px; font-family: var(--font-heading); color: #fff; background: none !important; border-bottom: 1px solid rgba(200, 240, 245, .5) !important; box-shadow: 0 6px 12px -9px rgba(200, 240, 245, .8); }}
{D} .jr-pad-dethead {{ text-shadow: 0 0 10px {cy}; border-bottom-color: rgba(95, 221, 230, .9) !important; box-shadow: 0 7px 14px -9px var(--cyan); }}
{D} :is(.jr-pad-row, .cmq-entry, .unseated-item):not(.on) {{ background-color: transparent; }}
{D} :is(.jr-pad-cat, .pcp-cat):not(#ggo-none) {{ background: {wash(.17)}, {SOLID} !important; border-color: var(--line) !important; }}
/* the selected item: lit from its edge */
{D} :is(.cmq-entry.on, .jr-pad-row.on) {{ --ink-soft: #e9f3f5; }}
{D} .cmq-entry.on {{ border-left: 2px solid var(--cyan) !important; background: linear-gradient(90deg, rgba(70, 205, 218, .40), rgba(70, 205, 218, .10)) !important; box-shadow: none !important; }}
{D} .jr-pad-row.on:not(.cmq-entry > *) {{ background: linear-gradient(90deg, rgba(70, 205, 218, .40), rgba(70, 205, 218, .10)) !important; box-shadow: inset 2px 0 0 var(--cyan) !important; }}
/* sections: a wash of light behind the heading, a line at the left; the Bridge pink */
{D} :is(.pcp-sec, .cmq-pq, .pg-quad, .cmq-tab, .cmq-tabpanel):not(#ggo-none) {{ --sc: #bfe3e8; --qc: #bfe3e8; --cmq-edge: #bfe3e8; }}
{D} :is(.pcp-sec-bridge, .pg-q-none):not(#ggo-none):not(#ggo-none) {{ --sc: var(--hot); --qc: var(--hot); --cmq-edge: var(--hot); }}
{D} :is(.pcp-sec, .cmq-pq, .cmq-tabpanel, .pg-quad, .pres-section):not(#ggo-none) {{ background: none !important; }}
{D} :is(.pcp-sec, .cmq-pq, .pg-quad) {{ border-left-width: 2px !important; }}
{D} :is(.pcp-sechead, .pg-quadhead, .pres-section > .pres-section-head):not(#ggo-none) {{ background: {wash(.20)}, {SOLID} !important; }}
{D} .pcp-sec-bridge .pcp-sechead:not(#ggo-none), {D} .pg-q-none .pg-quadhead:not(#ggo-none) {{ background: linear-gradient(90deg, rgba(255, 90, 150, .26), rgba(255, 90, 150, .05)), {SOLID} !important; }}
{D} :is(.pcp-secnum, .cmq-qnum, .pg-quadnum, .cm-calnum):not(#ggo-none) {{ border-radius: 0; font-family: var(--font-heading); font-weight: 600; background: rgba(200, 240, 245, .10) !important; box-shadow: inset 0 0 0 1px rgba(200, 240, 245, .55); color: #f0fbfc !important; }}
{D} :is(.pcp-sec-bridge .pcp-secnum, .pg-q-none .pg-quadnum):not(#ggo-none) {{ background: rgba(255, 84, 146, .20) !important; box-shadow: inset 0 0 0 1px rgba(255, 111, 166, .8); color: #ffd9e6 !important; }}
/* who the answers come from: their color as light (the Console, the QR forms) */
{T} .pres-qf-quiz {{ --qf: #7cc7ff; }} {T} .pres-qf-teacher {{ --qf: #62e4c9; }} {T} .pres-qf-audience {{ --qf: #9dbcff; }} {T} .pres-qf-peer {{ --qf: #ffb274; }}
/* the full-screen Console: one framed screen that fills the window, on the same wall; its windows are areas of light */
{T} .pcc {{ padding: 20px 24px; background: url("../img/cyber-wall.webp") center top / cover no-repeat #1b2022; isolation: isolate; font-weight: 500; }}
{T} .pcc::before {{ content: ""; position: absolute; inset: 11px; z-index: -2; pointer-events: none; clip-path: {CUT}; background: linear-gradient(rgba(6, 9, 10, .74), rgba(6, 9, 10, .74)), {SMOKE}, {BEHIND}; }}
{T} .pcc::after {{ content: ""; position: absolute; inset: 8px; z-index: -1; pointer-events: none; border: 1px solid #1b2022; border-image: {IMG('frame')} 72 / 40px stretch; }}
{T} .pcc-bar:not(#ggo-none) {{ padding: 12px 16px 14px; border: 0; box-shadow: none; background: {line("bottom")}; }}
{T} .pcc-title {{ font: 600 1.35rem/1.2 var(--font-heading); letter-spacing: .04em; color: #f2ffff; text-shadow: 0 0 6px rgba(150, 236, 242, .7), 0 0 20px rgba(70, 205, 218, .65); }}
{T} .pcc :is(.pcc-project, .pcc-auto) {{ background-color: rgba(190, 236, 242, .07); border-color: rgba(200, 240, 245, .48); }}
{T} .pcc-body {{ margin: 0 0 8px; padding: 16px 16px 28px; }} {T} .pcc-body.pcc-fit {{ padding-bottom: 12px; }}
{T} .pcc-sec:not(#ggo-none) {{ --cl: #d5f1f4; border: 1px solid rgba(200, 240, 245, .24); border-radius: 0; background: rgba(190, 236, 242, .03); }}
{T} .pcc-sec.pcc-field:not(#ggo-none) {{ --cl: var(--qf, #d5f1f4); border-left: 2px solid var(--cl); }}
{T} .pcc-sec > .pcc-sechead:not(#ggo-none) {{ padding: 9px 14px; font: 600 1.1rem/1.25 var(--font-heading); color: color-mix(in srgb, var(--cl) 55%, #fff); background: linear-gradient(90deg, color-mix(in srgb, var(--cl) 26%, transparent), color-mix(in srgb, var(--cl) 5%, transparent)); border-bottom: 1px solid color-mix(in srgb, var(--cl) 60%, transparent); }}
{T} .pcc-sec.shut > .pcc-sechead:not(#ggo-none) {{ border-bottom-color: transparent; }}
{T} .pcc-sec > .pcc-secbody {{ padding-top: 12px; }}
{T} .pcc :is(.pcc-chev, .pcc-secextra) {{ color: #d3e2e5; font-family: var(--font-body); }} {T} .pcc-live .pcc-secextra {{ color: color-mix(in srgb, var(--cl) 55%, #fff) !important; }}
{T} .pcc-sec.pg-q-none:not(#ggo-none):not(#ggo-nil) {{ --qf: var(--hot); }}
{T} .pcc-emptytile:not(#ggo-none) {{ border-style: dashed; }}
{T} .pcc .btn.pcc-danger {{ color: var(--bad); }}
{T} .pcc-laypanel:not(#ggo-none) {{ --card: #1a1f21; --paper: #22292c; top: 74px; right: 36px; padding: 16px 18px; border: 10px solid #1b2022; border-radius: 0; border-image: {IMG('frame')} 72 / 34px; background: linear-gradient(#171c1e, #14191b) padding-box; box-shadow: none; }}
{T} .pcc-laychoice {{ border: 1px solid rgba(200, 240, 245, .3); border-radius: 0; }} {T} .pcc-laychoice:hover {{ border-color: var(--cyan); }}
{T} .pcc-laychoice.on {{ border-color: var(--cyan); background: rgba(70, 205, 218, .16); box-shadow: 0 0 12px rgba(70, 205, 218, .4); color: #fff; }}
{T} .pcc-minicell {{ border-radius: 0; }} {T} .pcc-mini.big {{ border-radius: 0; }}
{T} .pcc-mini-manual, {T} .pcc-mini-scores {{ background: rgba(213, 241, 244, .55) !important; }} {T} .pcc-mini-teacher {{ background: rgba(98, 228, 201, .6) !important; }} {T} .pcc-mini-audience {{ background: rgba(157, 188, 255, .6) !important; }} {T} .pcc-mini-peer {{ background: rgba(255, 178, 116, .65) !important; }}
{T} .pcc :is(.pres-section, .pcc-sec-scores .attendance-settings):not(#ggo-none) {{ border: 0 !important; border-radius: 0; padding-left: 0; padding-right: 0; }}
/* small marks in tables and sections: light, not solid labels */
{T} .pres-inuse-badge:not(#ggo-none) {{ background: none; border: 0; color: #8df0b4 !important; font-weight: 700; }}
{T} :is(.pres-peer-switch, .pres-peer-exbtn):not(#ggo-none) {{ border-radius: 0; border: 1px solid rgba(255, 150, 190, .6); background: rgba(255, 90, 150, .08); color: #ffd3e4; }}
{T} :is(.pres-peer-switch, .pres-peer-exbtn).on:not(#ggo-none) {{ border-color: #ff8fbd; background: rgba(255, 90, 150, .30); color: #fff; box-shadow: 0 0 8px rgba(255, 90, 150, .35); }}
{T} .ggo-qrm {{ border-left-width: 2px !important; border-top-width: 1px !important; border-radius: 0 !important; }}
{T} .pres-qf:not(.pcc-sec) {{ border-width: 1px !important; border-left-width: 2px !important; border-radius: 0 !important; }}
{T} .pres-login-st {{ border-radius: 0; }}
{T} .pcc-sechead.fixed .pcc-chev {{ display: none; }}
{T} .vp-state {{ border-radius: 0; background: rgba(255, 90, 150, .3); box-shadow: inset 0 0 0 1px #ff8fbd; }} {T} .vp-state:is(.vp-error, .vp-idle, .vp-ended) {{ background: rgba(190, 236, 242, .14); box-shadow: inset 0 0 0 1px rgba(200, 240, 245, .5); }}
{T} .pcc .vp-form {{ border-left: 2px solid var(--hot); border-radius: 0; }} {T} .pcc .vp-bar {{ border-radius: 0; background: rgba(255, 90, 150, .09); border-color: rgba(255, 111, 166, .5); }}
/* tables */
{T} :is(.attendance-table, .roster-table) thead th {{ font-family: var(--font-heading); letter-spacing: .03em; }}
{D} :is(#attendance-table, .scoring-table) :is(.attendance-student-cell, .attendance-student-header, tr:first-child > th:first-child, td:first-child, .nt-col):not(#ggo-none) {{ background: {SOLID} !important; }}
/* the header row stays at the top while the students slide under it: light on slightly see-through glass; what passes behind it is out of focus, so the dates stay easy to read */
{D} #attendance-table thead th:not(#ggo-none):not(#ggo-nil) {{ background: {wash(.13, .06)}, linear-gradient(rgba(16, 21, 23, .74), rgba(16, 21, 23, .74)) !important; background-clip: border-box !important; box-shadow: inset 0 -1px 0 rgba(200, 240, 245, .55), 0 8px 12px -6px rgba(0, 0, 0, .8); }}
{D} #attendance-table thead.at-head-pinned th:not(#ggo-none):not(#ggo-nil) {{ -webkit-backdrop-filter: blur(5px); backdrop-filter: blur(5px); }}
{D} #attendance-table thead th:first-child:not(#ggo-none):not(#ggo-nil) {{ background: {wash(.13, .06)}, linear-gradient(rgba(16, 21, 23, .9), rgba(16, 21, 23, .9)) !important; }}
{D} #attendance-table tbody td.attendance-session-cell:nth-child(2n + 7) {{ background: rgba(190, 236, 242, .05); }}
{D} :is(.cmq-notyet-table, .pm-scroll .roster-table, .att-sched-table) thead th:not(#ggo-none) {{ background: {SOLID} !important; }}
{D} #roster-panel > .roster-table {{ background: none; border: 1px solid var(--line); }}
{D} #roster-panel > .roster-table tbody tr:nth-child(even) td {{ background: rgba(190, 236, 242, .045) !important; }}
/* the journal */
{D} #journal-panel .jr-book {{ border: 1px solid var(--line); background: none; }}
{D} #journal-panel :is(.jr-page, .jr-page-right, .jr-bulstrip, .jr-margin, .jr-turn) {{ background: none; }} {D} #journal-panel .jr-page-right {{ border-left: 1px solid var(--line); }}
{D} #journal-panel :is(.jr-bulstrip, .jr-margin, .jr-turn) {{ border-color: var(--line) !important; }}
/* Courses, Global Settings, Help */
{T} #course-section > .section-header:not(#ggo-none) {{ background: {line("bottom")} !important; border: 0; }}
{T} #course-list > li:not(.course-dayhead) {{ background: rgba(190, 236, 242, .045) !important; border-color: rgba(200, 240, 245, .26) !important; }}
{T} #settings-section .settings-block {{ background: none; border-color: rgba(200, 240, 245, .26); }}
{T} #settings-section .settings-block > h3 {{ background: {wash(.18)} !important; }}
{T} .theme-item-active, {T} .theme-item-active * {{ color: var(--cyan) !important; }}
{T} #help-nav button.on {{ background: linear-gradient(90deg, rgba(70, 205, 218, .36), rgba(70, 205, 218, .08)); box-shadow: inset 3px 0 0 var(--cyan); }}
{T} #help-nav button:hover:not(.on) {{ background: rgba(70, 205, 218, .14); }}

/* ---------- dialogs: the same framed glass, a little darker, in front of the dimmed page ---------- */
{T} {OV} {{ background: rgba(5, 8, 9, .62) !important; }}
/* no clip-path here: Safari then leaves out the frame of a box that scrolls (Help, Layout). The frame picture has the cut corners itself. */
{T} {OV} > :first-child:not(#ggo-none) {{ --card: #1a1f21; --paper: #22292c; border: 10px solid transparent !important; border-radius: 0 !important; border-image: {IMG('frame')} 72 / 36px !important; background: {smoked(.80, .86)} !important; background-clip: padding-box !important; background-origin: border-box !important; box-shadow: none !important; }}
{T} {OV} > :first-child > :is(h2, h3):first-child {{ padding-left: 16px; }}
{T} {OV} :is(h2, h3) {{ font-family: var(--font-heading); text-shadow: 0 0 10px {cy}; }}
{T} :is(#help-box > header, #admin-box > header, #cm-setup .cs-head, .omr-box > .omr-bar, .ggo-dlg-big > div > div:first-child):not(#ggo-none) {{ padding-left: 24px !important; background: linear-gradient(rgba(255, 255, 255, .10), rgba(255, 255, 255, .04)) !important; clip-path: polygon(13px 0, 100% 0, 100% 100%, 0 100%, 0 13px); border-bottom: 1px solid rgba(95, 221, 230, .75) !important; }}
{T} #help-nav {{ background: rgba(255, 255, 255, .035) !important; }}
{T} #qg-setup .qg-btn {{ border: 1px solid transparent; border-radius: 0; border-image: var(--cy-btn) 16 fill / 16px / 5px stretch; background: none; color: #f1f6f7; }}
{T} #qg-setup .qg-btn:hover {{ border-image-source: var(--cy-btn-over); }}
{T} #qg-setup .qg-btn.qg-primary {{ border-image-source: var(--cy-btn-main); color: #fff; text-shadow: 0 0 10px {pk}; }}
{T} .omr-frame {{ background: #15191b; }}
/* grading: the box the keyboard writes to is lit cyan; full screen is one large pane */
{T} .pg-rate.pg-kb {{ border: 1px solid rgba(95, 221, 230, .75); border-radius: 0; box-shadow: 0 0 14px rgba(70, 205, 218, .28), inset 0 0 16px rgba(70, 205, 218, .07); }}
{T} .pg-rate.pg-kb .pg-rub.pg-kbrub {{ border-color: var(--cyan) !important; box-shadow: 0 0 12px rgba(70, 205, 218, .45); }}
{T} .pg-fullrate.pg-kb {{ border: 0; box-shadow: none !important; }} {T} .pg-fullrate.pg-kb .pg-fb-rubrics {{ outline: 1px solid rgba(95, 221, 230, .75); outline-offset: 7px; box-shadow: 0 0 0 7px rgba(70, 205, 218, .05), 0 0 22px 7px rgba(70, 205, 218, .20); }}
{T} .pg-reqon {{ background: rgba(70, 205, 218, .22) !important; color: #dffafc !important; border-color: rgba(95, 221, 230, .7) !important; }}
{T} .pg-rate.pg-kb .pg-kbhint {{ color: #a9e9ee; }}
/* full-screen grading: like a Console, one framed screen that fills the window */
{T} .pg-host.pg-fullmode:not(#ggo-none):not(#ggo-nil) {{ padding: 20px 24px !important; border: 0; background: url("../img/cyber-wall.webp") center top / cover no-repeat #1b2022 !important; isolation: isolate; font-weight: 500; }}
{T} .pg-host.pg-fullmode::before {{ content: ""; position: absolute; inset: 11px; z-index: -2; pointer-events: none; clip-path: {CUT}; background: linear-gradient(rgba(6, 9, 10, .74), rgba(6, 9, 10, .74)), {SMOKE}, {BEHIND}; }}
{T} .pg-host.pg-fullmode::after {{ content: ""; position: absolute; inset: 8px; z-index: -1; pointer-events: none; border: 1px solid #1b2022; border-image: {IMG('frame')} 72 / 40px stretch; }}
{T} .pg-fullrate:not(#ggo-none) {{ border: 0; background: none; }}
{T} .pg-fbar {{ padding: 12px 18px 14px; border: 0; background: {line("bottom")}; }}
{T} .pg-fbar .pg-name {{ color: #f2ffff; text-shadow: 0 0 6px rgba(150, 236, 242, .7), 0 0 20px rgba(70, 205, 218, .65); }}
{T} .pg-who .pg-total {{ color: #a8f3f7; }}
{T} .pg-col-left {{ border-right: 1px solid rgba(200, 240, 245, .24); }} {T} .pg-col {{ gap: 20px; }}
{T} .pg-fblkhead {{ padding: 8px 12px; font: 600 1.05rem/1.25 var(--font-heading); letter-spacing: .02em; text-transform: none; color: #eefbfc; background: linear-gradient(90deg, rgba(213, 241, 244, .22), rgba(213, 241, 244, .04)); border-bottom: 1px solid rgba(213, 241, 244, .55); }}
/* rating: rubrics parted by thin light; the score given is lit */
{T} .pg-rub {{ border-radius: 0; border-color: rgba(200, 240, 245, .24); background: rgba(190, 236, 242, .03); }}
{T} .pg-sb {{ border-radius: 0; border-color: rgba(200, 240, 245, .42); background: rgba(190, 236, 242, .06); color: #eef6f7; }} {T} .pg-sb:hover {{ border-color: var(--cyan); }}
{T} .pg-sb.on:not(#ggo-none):not(#ggo-nil) {{ border-color: #8df1f6; background: rgba(70, 205, 218, .34) !important; color: #fff !important; box-shadow: 0 0 11px rgba(70, 205, 218, .55); }}
{T} .pg-typed {{ border: 0; border-left: 2px solid rgba(213, 241, 244, .6); border-radius: 0; background: rgba(8, 12, 13, .35); color: #f4fafb; }}
{T} .pg-photobox img {{ border-radius: 0; border-color: rgba(200, 240, 245, .4); }}
{T} .pg-warn {{ color: #ffc27a; }} {T} .pg-short {{ color: #ff9c94; }}
/* marks: colored light on the glass, brighter at its left edge; the letter in the same light. (The lists you pick a color from stay solid.) */
{MARKS}
{D} .attendance-stat-cell {{ --hl-red: rgba(255, 92, 84, .34); --hl-orange: rgba(255, 158, 70, .32); }}
{D} .attendance-stat-cell[style*="--hl-red"] {{ color: #ffe3e0; font-weight: 700; text-shadow: 0 1px 1px rgba(0, 0, 0, .55); box-shadow: inset 0 0 0 1px rgba(255, 120, 110, .75), inset 0 0 16px rgba(255, 92, 84, .35); }}
{D} .attendance-stat-cell[style*="--hl-orange"] {{ color: #ffeedb; font-weight: 700; text-shadow: 0 1px 1px rgba(0, 0, 0, .55); box-shadow: inset 0 0 0 1px rgba(255, 175, 100, .7), inset 0 0 16px rgba(255, 158, 70, .3); }}
/* seats: a group's light on its desks; the lock switch glows green (free) or pink-red (locked) */
{T}:not(.look-bright, .look-dark) .desk-grouped:is(.desk-empty, .desk-occupied):not(#ggo-none) {{ background: linear-gradient(160deg, hsla(var(--group-hue), 95%, 64%, .30), hsla(var(--group-hue), 95%, 60%, .12)), rgba(8, 12, 13, .35) !important; border-color: hsla(var(--group-hue), 100%, 72%, .92) !important; color: #fff !important; box-shadow: 0 0 12px hsla(var(--group-hue), 100%, 62%, .4), inset 0 0 14px hsla(var(--group-hue), 100%, 66%, .16); }}
{T} .desk-lock-btn:not(#ggo-none) {{ --lk: 104, 226, 150; background: rgba(var(--lk), .16); border: 1px solid rgba(var(--lk), .8); color: color-mix(in srgb, rgb(var(--lk)) 24%, #fff); text-shadow: none; box-shadow: 0 0 7px rgba(var(--lk), .35); }}
{T} .desk-lock-btn.is-locked:not(#ggo-none) {{ --lk: 255, 92, 84; }}
{T} .desk-lock-btn:not(#ggo-none)::before {{ background: rgb(var(--lk)); box-shadow: 0 0 6px rgba(var(--lk), .95); }}
/* the seating pop-out: the whole window is the screen (its neutral Bright and Dark looks stay as they are) */
{T}:not(.look-bright, .look-dark) body:has(> .popout-wrap) {{ background: linear-gradient(rgba(10, 14, 16, .62), rgba(8, 12, 13, .72)), {SMOKE}, {BEHIND}; }}
{T}:not(.look-bright, .look-dark) #popout-course-title {{ color: #f4feff; text-shadow: 0 0 12px rgba(70, 205, 218, .8); }}
{T}:not(.look-bright, .look-dark) #popout-grid .desk-occupied:not(.desk-grouped) {{ background: rgba(130, 160, 165, .10); border-color: rgba(190, 236, 242, .6); }}
{T}:not(.look-bright, .look-dark) #popout-grid .desk-name {{ color: #fff !important; text-shadow: 0 0 8px rgba(0, 0, 0, .8); }}
{T}:not(.look-bright, .look-dark) .popout-group-badge {{ color: hsl(var(--group-hue), 100%, 84%); text-shadow: 0 0 10px hsla(var(--group-hue), 100%, 62%, .9); }}
/* attendance by seat: orange light at the absence limit, red beyond it */
{D} .att-seat-card:not(#ggo-none) {{ --cd: 190, 236, 242; background: rgba(var(--cd), .05) !important; border: 1px solid rgba(var(--cd), .32) !important; color: var(--ink) !important; }}
{D} .att-seat-card.att-abs-limit:not(#ggo-none) {{ --cd: 255, 158, 70; }} {D} .att-seat-card.att-abs-over:not(#ggo-none) {{ --cd: 255, 92, 84; }}
{D} .att-seat-card:is(.att-abs-limit, .att-abs-over):not(#ggo-none) {{ background: linear-gradient(160deg, rgba(var(--cd), .30), rgba(var(--cd), .10)), rgba(8, 12, 13, .35) !important; border-color: rgba(var(--cd), .9) !important; box-shadow: 0 0 14px rgba(var(--cd), .35), inset 0 0 18px rgba(var(--cd), .14); }}
{D} .att-seat-card:is(.att-abs-limit, .att-abs-over):not(#ggo-none) *:not(select, input, option) {{ color: #fff !important; }}
/* menus: small panes, nearly solid so that nothing shows through the text */
{T} {MENU}:not(#ggo-none) {{ border: 1px solid transparent !important; border-image: var(--cy-menu) 16 fill / 16px !important; border-radius: 0 !important; background: none !important; box-shadow: none !important; padding: 9px !important; color: var(--ink) !important; filter: drop-shadow(0 8px 18px rgba(0, 0, 0, .55)); }}
{T} .weight-total-ok {{ background: rgba(70, 205, 218, .13); border-color: rgba(95, 221, 230, .5); color: #cdf6f9; }}
{T} .weight-total-over {{ background: rgba(255, 84, 110, .16); border-color: rgba(255, 140, 148, .6); color: #ffd3d6; }}

/* the Classroom Timer's own window (js/timer.js): its glass display hangs on the same wall, with neon digits */
{T} body:has(> .stage):not(.flash) {{ background: linear-gradient(rgba(6, 9, 10, .30), rgba(6, 9, 10, .55)), url("../img/cyber-wall.webp") 5% center / cover no-repeat #1b2022; }}
{T} body:not(.flash) > .stage {{ border: 1px solid #1b2022; border-radius: 0; border-image: {IMG('frame')} 72 / 26px; background: {SMOKE}, linear-gradient(rgba(13, 17, 19, .82), rgba(9, 12, 14, .90)); box-shadow: none; }}
{T} body:not(.flash) > .stage .dg {{ font-weight: 600; color: #effdfe; text-shadow: 0 0 .06em rgba(160, 238, 244, .8), 0 0 .22em rgba(70, 205, 218, .75), 0 0 .6em rgba(70, 205, 218, .45); }}
{T} body:not(.flash) > .stage svg {{ filter: drop-shadow(0 0 6px rgba(70, 205, 218, .55)); }}
{T} body:not(.flash) > .stage.done .dg {{ color: #ffeef4; text-shadow: 0 0 .06em rgba(255, 190, 212, .9), 0 0 .22em rgba(255, 84, 146, .8), 0 0 .6em rgba(255, 84, 146, .5); }}
{T} body:has(> .stage) .btn:not(#ggo-none):not(#ggo-nil):not(.btn-primary):not(:hover) {{ border-image-source: var(--cy-btn-wall) !important; }}
{T} body:has(> .stage) .t-tabs .btn-primary:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-on) !important; text-shadow: 0 0 10px {cy}; }}

/* tablet mode: less wall, the slim bar on the screen */
{T}[data-tablet] .wrap:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ width: calc(100% - 16px); min-height: calc(100dvh - 14px); margin: 7px auto; padding: 14px 20px 20px; }}
@media (max-width: 760px) {{
  {T} .wrap:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ width: calc(100% - 8px); margin: 4px auto; padding: 16px 16px 22px; }} {T} .wrap::before {{ border-image-width: 28px; }}
  {D} .main-tab-row {{ gap: 6px; }}
  {D} .main-tab-row .tab-btn {{ padding: 8px 13px; font-size: .9rem; }}
  {T} #course-detail-title {{ font-size: 1.4rem; }} {T} #back-to-courses-btn {{ position: static; }}
}}
@media (max-width: 620px) {{ /* a phone: the index above the information */
  {D} .jr-pad-screen:has(> .jr-pad-list) {{ grid-template-columns: minmax(0, 1fr) !important; height: auto !important; }}
  {D} .jr-pad-screen > .jr-pad-list {{ max-height: 320px !important; padding: 0 !important; background: none !important; }}
  {D} {DET} {{ padding: 0 !important; }}
  {D} .jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail {{ position: relative; top: auto; min-height: 300px; }}
}}
@media print {{ {T} body::before, {T} .wrap::before, {T} .wall-behind {{ display: none; }} {T} .wrap:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ background: none; }} }}
'''
open("css/cyber.css", "w").write(css)
print(len(css))
