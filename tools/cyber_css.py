"""Writes css/cyber.css (the Cyberpunk theme). Glass edges and light tubes are small SVGs stretched with border-image;
they are generated here so that sizes and colors stay in one place. Run from the repo root: python3 tools/cyber_css.py"""
from urllib.parse import quote
C, P = "#5fdde6", "#ff6fa6"            # the two lights: cyan, pink
def uri(w, h, body): return 'url("data:image/svg+xml,' + quote(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{body}</svg>', safe=" =:/,.()'-;<>") .replace('"', "'") + '")'
def pts(p): return " ".join(f"{x:g},{y:g}" for x, y in p)
def grad(i, *stops): return f"<linearGradient id='{i}' x1='0' y1='0' x2='.35' y2='1'>" + "".join(f"<stop offset='{o}' stop-color='{c}' stop-opacity='{a}'/>" for o, c, a in stops) + "</linearGradient>"
def cutp(m, W, S, cut): return [(cut+m, m), (W-m, m), (W-m, S-cut-m), (W-cut-m, S-m), (m, S-m), (m, cut+m)]
def halo(p, c, w): # a thin neon tube along an edge, with its glow
    q = f"points='{pts(p)}' fill='none' stroke-linejoin='round'"
    return "".join(f"<polygon {q} stroke='{c}' stroke-opacity='{a}' stroke-width='{b}'/>" for b, a in ((17, .035), (13, .045), (9.5, .06), (6.5, .08), (4, .13))) + f"<polygon {q} stroke='{c}' stroke-opacity='.9' stroke-width='{w*.55:.2f}'/><polygon {q} stroke='#fff' stroke-opacity='.45' stroke-width='{w*.25:.2f}'/>"
def glass(W, S, cut, m, tint, lit=None, body=.0, w=1.9): # a small pane: clear edge, a reflection in its upper half
    p = cutp(m, W, S, cut); q = cutp(m+1.6, W, S, cut-.6); o = "<defs>" + grad("f", (0, "#fff", .115+body), (.5, "#fff", .055+body), (1, "#fff", .035+body)) + grad("e", (0, "#fff", .36), (.5, "#fff", .10), (1, "#fff", .17)) + "</defs>"
    o += f"<polygon points='{pts(p)}' fill='#0c1012' fill-opacity='{tint}'/>" + (f"<polygon points='{pts(p)}' fill='{lit}' fill-opacity='.13'/>" if lit else "") + f"<polygon points='{pts(p)}' fill='url(#f)'/>"
    return uri(W, S, o + (halo(p, lit, w) if lit else f"<polygon points='{pts(p)}' fill='none' stroke='url(#e)' stroke-width='1.1'/><polygon points='{pts(q)}' fill='none' stroke='#fff' stroke-opacity='.03' stroke-width='1'/>"))
V = {
 "btn": glass(44, 44, 9, 4.5, .34), "btn-wall": glass(44, 44, 9, 4.5, .78), "btn-over": glass(44, 44, 9, 4.5, .30, C, .05), "btn-on": glass(44, 44, 9, 4.5, .30, C, .08, 2.2), "btn-main": glass(44, 44, 9, 4.5, .30, P, .05, 2.2), "btn-main-over": glass(44, 44, 9, 4.5, .22, P, .18, 2.4),
 "menu": glass(64, 64, 11, 2, .95),
}
T = 'html[data-theme="cyberpunk"]'; D = T + " #course-detail-section"
CUT = "polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px)"
SMOKE, BEHIND = 'url("../img/cyber-smoke.webp") 0 0 / 900px', 'url("../img/cyber-wall-soft.webp") center top / cover fixed no-repeat'
def smoked(a, b): return f"linear-gradient(168deg, rgba(255, 255, 255, .055), rgba(255, 255, 255, 0) 45%), {SMOKE}, linear-gradient(rgba(15, 19, 21, {a}), rgba(11, 14, 16, {b})), {BEHIND}"
def B(n): # a screen without a clip (menus may hang out of it): the tint is in the frame, the blurred wall behind it
    t, b = n != "slab-end", n != "slab-top"
    return f"border: 1px solid transparent !important; border-image: {IMG('frame-' + (n[5:] or 'slab'))} {72 if t else 2} 72 {72 if b else 2} 72 fill / {'36px' if t else '1px'} 36px {'36px' if b else '1px'} 36px stretch !important; background: {SMOKE}, {BEHIND} !important; background-clip: border-box !important; border-radius: 0 !important;"
def IMG(n): return f'url("../img/cyber-{n}.webp")'
DET, LONE = ".jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail", ".jr-pad-screen:not(:has(> .jr-pad-list)):not(.sg-bare > .sg-pad > .jr-pad-stack > .sg-screen)"
OV = ":is(#admin-overlay, #cm-dlg, #cm-modal, #cm-setup, #dbk-overlay, #help-overlay, #journal-modal, .omr-ov, #qs-overlay, #qts-overlay, #qg-setup, .pg-arrange, .ggo-dlg, .pst-ov, .ci-qr-ov)"
MENU = ":is(.ggo-menu, .split-menu, .desk-label-menu, .qs-menu, .qts-menu, .qz-menu-list, .schedule-picker, #qrich-listmenu, ul.theme-list.settings-panel)"
NEON = lambda c: f"0 0 7px {c}, 0 0 22px {c}"
cy, pk = "rgba(70, 205, 218, .55)", "rgba(255, 84, 146, .55)"
css = f'''/* ===== Cyberpunk: screens of smoked glass on a concrete wall =====
   WRITTEN BY tools/cyber_css.py: change that file, not this one.
   Behind everything: a concrete wall with neon tubes, a real 3D scene traced with Blender (tools/cyber_scene.py). In
   front of it: panes of smoked glass in steel frames with cut corners, with light lettering; buttons are glass too.
   Keep it quiet: thin edges, soft light, muted colors. Bright outlines and strong glows turn it into a cartoon.
   It starts from the clean rules shared with Light and Dark (css/plain.css holds its smoke grays). The blurred wall in
   the glass is a small ready-made picture fixed to the window, not a live blur, so scrolling stays light.
   Two lights: cyan = where you are, what you selected, what you point at; pink = the main action.
   Titles and buttons glow; names, scores, memos and longer text never do. */
{T} {{
''' + "".join(f"  --cy-{k}: {v};\n" for k, v in V.items()) + f'''  --cyan: {C}; --hot: {P};
  --font-heading: "Chakra Petch", "Hiragino Sans", "Noto Sans JP", sans-serif; --font-body: "Chakra Petch", "Hiragino Sans", "Noto Sans JP", sans-serif;
  --radius: 0px; --radius-small: 0px; --peer: 255, 150, 190;
}}
{T} .scoring-table {{ --peer: 255, 150, 190; }}

/* ---------- the wall ---------- */
{T} body {{ background: #54595b; }}
{T} body:has(> .wrap)::before {{ content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none; background: url("../img/cyber-wall.webp") center top / cover no-repeat #54595b; }}
{T} .wrap {{ position: relative; z-index: 1; padding-left: clamp(10px, 3.6vw, 76px); padding-right: clamp(10px, 3.6vw, 76px); }}
{T} .header h1 {{ font-family: var(--font-heading); font-weight: 700; letter-spacing: .03em; color: #fff; text-shadow: {NEON(pk)}, 0 1px 3px rgba(0, 0, 0, .8); }}
{T} #help-btn {{ color: #fff !important; border-color: #fff !important; background: rgba(12, 16, 18, .6) !important; }}
{T} .autosave-indicator {{ color: #fff !important; }}
{T} .autosave-indicator:not(:empty) {{ padding: 3px 10px; background: rgba(12, 16, 18, .66); }}

/* ---------- buttons: small panes of glass; lit ones have a tube around the edge ---------- */
{T} :is(.btn, .session-present-btn, .jr-pinpill, .btn-ghost, .jr-pad-back, .jr-pad-new):not(#ggo-none):not(#ggo-nil) {{ border: 1px solid transparent !important; border-radius: 0 !important; background: none !important; border-image: var(--cy-btn) 15 fill / 15px / 4px stretch !important; box-shadow: none; color: #f1f6f7 !important; text-shadow: 0 1px 2px rgba(0, 0, 0, .7); }}
{T} :is(#back-to-courses-btn, #ggo-timer-btn, .header .btn, #tablet-bar .btn):not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-wall) !important; }} /* these hang on the wall itself */
{T} :is(#back-to-courses-btn, #ggo-timer-btn, .header .btn, #tablet-bar .btn):hover:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-on) !important; }}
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
{T} main.card {{ border: 1px solid transparent; border-image: {IMG('frame')} 72 / 36px; background: {smoked(.64, .71)} !important; background-origin: border-box !important; border-radius: 0; box-shadow: none; padding: 26px 24px 24px; }}
{T} main.card:not(:has(#course-detail-section:not([hidden]))) {{ clip-path: {CUT}; }}
{T} main.card:has(#course-detail-section:not([hidden])) {{ border-image: none !important; background: none !important; padding: 0 0 8px; }}
{D} > .section-header {{ margin-bottom: 8px !important; }}
{T} #course-detail-title {{ font: 700 2.1rem/1.15 var(--font-heading); letter-spacing: .04em; color: #f2ffff !important; text-shadow: 0 0 5px rgba(150, 236, 242, .75), 0 0 18px rgba(70, 205, 218, .75), 0 0 52px rgba(70, 205, 218, .55), 0 2px 5px rgba(0, 0, 0, .75); }}
/* the module menu: one screen, with a glass button for each module */
{D} .main-tab-row {{ margin: 0 0 12px; padding: 17px 26px; gap: 8px 12px; justify-content: center; flex-wrap: wrap; box-shadow: none; {B("slab")} }}
{D} .main-tab-row .tab-btn {{ margin: 0; padding: 9px 20px; border: 1px solid transparent; border-image: var(--cy-btn) 15 fill / 15px / 4px stretch; background: none; font: 600 1.04rem/1.2 var(--font-heading); letter-spacing: .02em; color: #eef4f5; text-shadow: 0 1px 2px rgba(0, 0, 0, .8); animation: none; box-shadow: none; }}
{D} .main-tab-row .tab-btn:hover {{ border-image-source: var(--cy-btn-over); color: #fff; }}
{D} .main-tab-row .tab-btn-active, {D} .main-tab-row .tab-btn-active:hover {{ border-image-source: var(--cy-btn-on); filter: drop-shadow(0 0 7px rgba(70, 205, 218, .5)); background: none; color: #fff; text-shadow: {NEON(cy)}; }}
/* a module's screens */
{D} > .tab-panel {{ animation: none !important; background: none; }} /* the slide-in would shift the wall seen through the glass */
{D} .jr-stage-head {{ margin: 0 0 12px !important; padding: 18px 26px 11px 30px !important; min-height: 54px; {B("slab")} }}
{D} .jr-stage-head:has(+ .jr-pad-stack:not(.jr-pad-alt-on, .cm-nocmd) > .jr-pad-cmd) {{ margin-bottom: 0 !important; {B("slab-top")} }}
{D} .jr-pad-cmd {{ margin: 0 0 12px !important; padding: 8px 26px 20px !important; {B("slab-end")} }}
{D} :is(#roster-panel, #journal-panel) > .panel-toolbar {{ margin-bottom: 12px; padding: 20px 26px 18px 30px; {B("slab")} }}
{D} :is(.jr-pad-ctl, .jr-sf) {{ margin-top: 12px; {B("slab")} }}
{D} .jr-pad-ctl {{ padding-left: 26px; padding-right: 26px; padding-top: 18px; padding-bottom: 20px; }}
{D} .attendance-settings:is(:not(.jr-pad-screen *), .sg-bare .scoring-tool-view > .attendance-settings) {{ margin-top: 12px; padding: 17px 26px 17px; {B("slab")} }}
{D} .attendance-settings:is(:not(.jr-pad-screen *), .sg-bare .scoring-tool-view > .attendance-settings) .attendance-settings-header:not(#ggo-none):not(#ggo-nil) {{ background: none !important; margin-bottom: 0; }}
{D} .attendance-settings-header {{ border-radius: 0; }}
{D} :is(.cm-sel, .sg-sel) {{ font-family: var(--font-heading); font-weight: 500; color: #d3dcdf; }}
{D} :is(.cm-sel, .sg-sel):hover {{ color: #fff; }}
{D} :is(.cm-sel, .sg-sel).on {{ font-weight: 600; color: #fff; border-bottom: 2px solid var(--cyan) !important; text-shadow: {NEON(cy)}; box-shadow: 0 7px 9px -6px var(--cyan); }}
{D} .jr-pad-screen:has(> .jr-pad-list) {{ gap: 12px; border: 0 !important; background: none !important; overflow: visible !important; }}
{D} .jr-pad-screen > .jr-pad-list, {D} {DET}, {D} {LONE} {{ min-width: 0; align-self: stretch; border: 0 !important; padding: 11px !important; border-radius: 0 !important; background: {smoked(.63, .70)} !important; background-clip: border-box !important; background-origin: border-box !important; overflow: clip !important; clip-path: {CUT}; }}
{D} .jr-pad-screen > .jr-pad-list, {D} {DET}:not(.cm-stick), {D} {LONE} {{ position: relative; top: auto; }}
/* the steel frame lies over the edge of the screen, so nothing covers it */
{D} :is(.jr-pad-screen > .jr-pad-list, {DET}, {LONE})::after {{ content: ""; position: absolute; inset: 0; z-index: 6; pointer-events: none; border: 1px solid transparent; border-image: {IMG('frame')} 72 / 36px; }}
{D} #journal-panel .jr-book::after {{ content: ""; position: absolute; inset: -10px; z-index: 6; pointer-events: none; border: 1px solid transparent; border-image: {IMG('frame')} 72 / 36px; }}
{D} .sg-bare > .sg-pad > .jr-pad-stack > .sg-screen {{ border: 0 !important; }}
{D} :is(.jr-pad-listhead, .jr-pad-dethead) {{ min-height: 46px; padding: 10px 26px 12px 30px; font-family: var(--font-heading); color: #fff; background: linear-gradient(rgba(255, 255, 255, .13), rgba(255, 255, 255, .05)) !important; border-bottom: 0 !important; box-shadow: inset 0 -1px 0 rgba(255, 255, 255, .22); }}
{D} .jr-pad-dethead {{ text-shadow: 0 0 9px {cy}; box-shadow: inset 0 -1px 0 rgba(95, 221, 230, .85), inset 0 -18px 16px -14px rgba(70, 205, 218, .38); }}
{D} .jr-pad-cat {{ background: rgba(255, 255, 255, .10) !important; }}
{D} :is(.jr-pad-row, .cmq-entry, .unseated-item):not(.on) {{ background-color: transparent; }}
{D} .jr-stage-foot {{ margin-top: 10px; padding: 11px 22px; border: 1px solid transparent; border-image: {IMG('frame')} 72 / 20px; background: linear-gradient(rgba(15, 19, 21, .62), rgba(11, 14, 16, .70)), {BEHIND}; background-origin: border-box; }}
{D} .jr-stage-foot .jr-pad-bar.on i {{ background: var(--cyan); box-shadow: 0 0 9px 1px var(--cyan); }}
/* the selected item: lit from its edge */
{D} :is(.cmq-entry.on, .jr-pad-row.on) {{ --ink-soft: #e9f0f1; }}
{D} .cmq-entry.on {{ border-left: 2px solid var(--cyan) !important; background: linear-gradient(90deg, rgba(70, 205, 218, .36), rgba(70, 205, 218, .15) 60%, rgba(70, 205, 218, .10)) !important; box-shadow: none !important; }}
{D} .jr-pad-row.on:not(.cmq-entry > *) {{ background: linear-gradient(90deg, rgba(70, 205, 218, .36), rgba(70, 205, 218, .15) 60%, rgba(70, 205, 218, .10)) !important; box-shadow: inset 3px 0 0 var(--cyan) !important; }}
/* sections inside a screen: a slightly clearer glass; the Bridge pink, the others steel */
{D} :is(.pcp-sec, .cmq-pq, .pg-quad, .cmq-tab, .cmq-tabpanel):not(#ggo-none) {{ --sc: #9aa7ac; --qc: #9aa7ac; --cmq-edge: #9aa7ac; }}
{D} :is(.pcp-sec-bridge, .pg-q-none):not(#ggo-none):not(#ggo-none) {{ --sc: var(--hot); --qc: var(--hot); --cmq-edge: var(--hot); }}
{D} :is(.pcp-sec, .cmq-pq, .cmq-tabpanel, .pg-quad, .pres-section):not(#ggo-none) {{ background: rgba(255, 255, 255, .035) !important; }}
{D} :is(.pcp-sechead, .pg-quadhead, .pres-section > .pres-section-head) {{ background: linear-gradient(rgba(255, 255, 255, .15), rgba(255, 255, 255, .07)) !important; }}
{D} :is(.pg-stat, .dl-box, .bank-card) {{ background: rgba(255, 255, 255, .06) !important; }}
{D} :is(.pcp-secnum, .cmq-qnum, .pg-quadnum, .cm-calnum):not(#ggo-none) {{ border-radius: 0; font-family: var(--font-heading); font-weight: 600; background: rgba(255, 255, 255, .10) !important; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .22); color: #eef4f5 !important; }}
{D} :is(.pcp-sec-bridge .pcp-secnum, .pg-q-none .pg-quadnum):not(#ggo-none) {{ background: rgba(255, 84, 146, .20) !important; box-shadow: inset 0 0 0 1px rgba(255, 111, 166, .65); color: #ffd9e6 !important; }}
{D} :is(.pcp-sec, .cmq-pq, .pg-quad) {{ border-left-width: 3px !important; }}
/* tables: the name column stays solid, because the rest slides under it */
{D} #attendance-table tbody td.attendance-session-cell {{ background: rgba(255, 255, 255, .03); }}
{D} #attendance-table tbody td.attendance-session-cell:nth-child(2n + 7) {{ background: rgba(255, 255, 255, .055); }}
{T} :is(.attendance-table, .roster-table) thead th {{ font-family: var(--font-heading); letter-spacing: .03em; }}
{D} #roster-panel > .roster-table {{ border-collapse: separate; border-spacing: 0; border: 10px solid transparent; border-image: {IMG('frame')} 72 / 36px; background-origin: border-box !important; background: {smoked(.64, .71)}; }}
{D} #roster-panel > .roster-table :is(tbody td, tfoot td) {{ background: none !important; }}
{D} #roster-panel > .roster-table thead th {{ background: rgba(255, 255, 255, .12) !important; }}
{D} #roster-panel > .roster-table tbody tr:nth-child(even) td {{ background: rgba(255, 255, 255, .05) !important; }}
/* the journal */
{D} #journal-panel .jr-book {{ border: 10px solid transparent; background: {smoked(.64, .71)}; clip-path: {CUT}; }}
{D} #journal-panel :is(.jr-page, .jr-page-right) {{ background: none; }} {D} #journal-panel .jr-page-right {{ background: rgba(255, 255, 255, .04); }}
{D} #journal-panel :is(.jr-bulstrip, .jr-margin, .jr-turn) {{ background: linear-gradient(rgba(15, 19, 21, .62), rgba(11, 14, 16, .70)), {BEHIND}; border: 1px solid transparent !important; border-image: {IMG('frame')} 72 / 20px !important; }}
{D} #journal-panel .jr-bulstrip {{ padding: 14px 20px; }}
/* Courses, Global Settings, Help */
{T} #course-list > li:not(.course-dayhead) {{ background: rgba(255, 255, 255, .06) !important; }}
{T} #settings-section .settings-block {{ background: rgba(255, 255, 255, .045); border-color: rgba(255, 255, 255, .26); }}
{T} #settings-section .settings-block > h3 {{ background: rgba(255, 255, 255, .11) !important; }}
{T} .theme-item-active, {T} .theme-item-active * {{ color: var(--cyan) !important; }}
{T} #help-nav button.on {{ background: linear-gradient(90deg, rgba(70, 205, 218, .36), rgba(70, 205, 218, .08)); box-shadow: inset 3px 0 0 var(--cyan); }}
{T} #help-nav button:hover:not(.on) {{ background: rgba(70, 205, 218, .14); }}

/* ---------- dialogs: the same framed glass, a little darker, in front of the dimmed page ---------- */
{T} {OV} {{ background: rgba(5, 8, 9, .62) !important; }}
{T} {OV} > :first-child:not(#ggo-none) {{ --card: #1a1f21; --paper: #22292c; border: 10px solid transparent !important; border-radius: 0 !important; border-image: {IMG('frame')} 72 / 36px !important; background: {smoked(.80, .86)} !important; background-clip: border-box !important; background-origin: border-box !important; clip-path: {CUT}; box-shadow: none !important; }}
{T} {OV} > :first-child > :is(h2, h3):first-child {{ padding-left: 16px; }}
{T} {OV} :is(h2, h3) {{ font-family: var(--font-heading); text-shadow: 0 0 10px {cy}; }}
{T} :is(#help-box > header, #admin-box > header, #cm-setup .cs-head, .omr-box > .omr-bar, .ggo-dlg-big > div > div:first-child):not(#ggo-none) {{ padding-left: 24px !important; background: linear-gradient(rgba(255, 255, 255, .10), rgba(255, 255, 255, .04)) !important; border-bottom: 1px solid rgba(95, 221, 230, .75) !important; }}
{T} #help-nav {{ background: rgba(255, 255, 255, .035) !important; }}
{T} #qg-setup .qg-btn {{ border: 1px solid transparent; border-radius: 0; border-image: var(--cy-btn) 15 fill / 15px / 4px stretch; background: none; color: #f1f6f7; }}
{T} #qg-setup .qg-btn:hover {{ border-image-source: var(--cy-btn-over); }}
{T} #qg-setup .qg-btn.qg-primary {{ border-image-source: var(--cy-btn-main); color: #fff; text-shadow: 0 0 10px {pk}; }}
{T} .omr-frame {{ background: #15191b; }}
/* grading: the box the keyboard writes to is lit cyan; full screen is one large pane */
{T} .pg-rate.pg-kb {{ border: 1px solid rgba(95, 221, 230, .75); border-radius: 0; box-shadow: 0 0 14px rgba(70, 205, 218, .28), inset 0 0 16px rgba(70, 205, 218, .07); }}
{T} .pg-rate.pg-kb .pg-rub.pg-kbrub {{ border-color: var(--cyan) !important; box-shadow: 0 0 12px rgba(70, 205, 218, .45); }}
{T} .pg-fullrate.pg-kb {{ border: 0; box-shadow: inset 0 0 0 2px rgba(95, 221, 230, .6), inset 0 0 24px rgba(70, 205, 218, .16) !important; }}
{T} .pg-reqon {{ background: rgba(70, 205, 218, .22) !important; color: #dffafc !important; border-color: rgba(95, 221, 230, .7) !important; }}
{T} .pg-rate.pg-kb .pg-kbhint {{ color: #a9e9ee; }}
{T} .pg-host.pg-fullmode, {T} .pg-host.pg-fullmode:fullscreen {{ background: {smoked(.78, .86)}; }}
/* attendance by seat */
{T} .att-seat-card:not(.att-abs-limit, .att-abs-over) {{ background: rgba(255, 255, 255, .05); border: 1px solid rgba(255, 255, 255, .24); }}
/* menus: small panes, nearly solid so that nothing shows through the text */
{T} {MENU}:not(#ggo-none) {{ border: 1px solid transparent !important; border-image: var(--cy-menu) 16 fill / 16px !important; border-radius: 0 !important; background: none !important; box-shadow: none !important; padding: 9px !important; color: var(--ink) !important; filter: drop-shadow(0 8px 18px rgba(0, 0, 0, .55)); }}
{T} .weight-total-ok {{ background: rgba(70, 205, 218, .13); border-color: rgba(95, 221, 230, .5); color: #cdf6f9; }}
{T} .weight-total-over {{ background: rgba(255, 84, 110, .16); border-color: rgba(255, 140, 148, .6); color: #ffd3d6; }}

/* the Classroom Timer's own window (js/timer.js): its glass display hangs on the same wall, with neon digits */
{T} body:has(> .stage):not(.flash) {{ background: linear-gradient(rgba(6, 9, 10, .30), rgba(6, 9, 10, .55)), url("../img/cyber-wall.webp") 5% center / cover no-repeat #1b2022; }}
{T} body:not(.flash) > .stage {{ border: 1px solid transparent; border-radius: 0; border-image: {IMG('frame')} 72 / 26px; background: {SMOKE}, linear-gradient(rgba(13, 17, 19, .82), rgba(9, 12, 14, .90)); box-shadow: none; }}
{T} body:not(.flash) > .stage .dg {{ font-weight: 600; color: #effdfe; text-shadow: 0 0 .06em rgba(160, 238, 244, .8), 0 0 .22em rgba(70, 205, 218, .75), 0 0 .6em rgba(70, 205, 218, .45); }}
{T} body:not(.flash) > .stage svg {{ filter: drop-shadow(0 0 6px rgba(70, 205, 218, .55)); }}
{T} body:not(.flash) > .stage.done .dg {{ color: #ffeef4; text-shadow: 0 0 .06em rgba(255, 190, 212, .9), 0 0 .22em rgba(255, 84, 146, .8), 0 0 .6em rgba(255, 84, 146, .5); }}
{T} body:has(> .stage) .btn:not(#ggo-none):not(#ggo-nil):not(.btn-primary):not(:hover) {{ border-image-source: var(--cy-btn-wall) !important; }}
{T} body:has(> .stage) .t-tabs .btn-primary:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-on) !important; text-shadow: 0 0 10px {cy}; }}

@media (max-width: 760px) {{
  {D} .main-tab-row {{ gap: 6px; padding: 15px 14px; }}
  {D} .main-tab-row .tab-btn {{ padding: 8px 13px; font-size: .9rem; }}
  {T} #course-detail-title {{ font-size: 1.4rem; }} {T} #back-to-courses-btn {{ position: static; }}
}}
@media (max-width: 620px) {{ /* a phone: the index above the information */
  {D} .jr-pad-screen:has(> .jr-pad-list) {{ grid-template-columns: minmax(0, 1fr) !important; height: auto !important; }}
  {D} .jr-pad-screen > .jr-pad-list {{ max-height: 320px !important; }}
  {D} .jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail {{ position: relative; top: auto; min-height: 300px; }}
}}
@media print {{ {T} body::before {{ display: none; }} }}
'''
open("css/cyber.css", "w").write(css)
print(len(css))
