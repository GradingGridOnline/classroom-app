"""Writes css/cyber.css (the Cyberpunk theme). The frames are small SVGs stretched with border-image; they are
generated here so that sizes and colors stay in one place. Run from the repo root: python3 tools/cyber_css.py"""
from urllib.parse import quote
P, C = "#ff2e63", "#1fe0ee"   # the two neon lights
EDGE, FILL = "#8a8a8a", "#080808"
def uri(w, h, body): return 'url("data:image/svg+xml,' + quote(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{body}</svg>', safe=" =:/,.()'-;<>") .replace('"', "'") + '")'
def btn(edge, fill, op=1, w=1.4, cut=8):
    return uri(40, 40, f"<polygon points='{cut},.8 39.2,.8 39.2,{40-cut} {40-cut},39.2 .8,39.2 .8,{cut}' fill='{fill}' fill-opacity='{op}' stroke='{edge}' stroke-width='{w}'/>")
def tab(edge, fill, op=1, w=1.6, mark=None): # a plate with cut corners and a stepped top edge
    return uri(80, 60, f"<polygon points='14,1 56,1 62,6 79,6 79,45 65.5,58.5 1,58.5 1,14' fill='{fill}' fill-opacity='{op}' stroke='{edge}' stroke-width='{w}'/><path d='M66 2h12' stroke='{mark or edge}' stroke-width='3'/><path d='M5 54.5h12' stroke='{mark or edge}' stroke-width='2.4'/>")
def frame(notch=True, tl=True, br=True, top=True, bottom=True, accent='#fff', fill=FILL, op=1, W=320, H=120):
    c = 22; y0, y1 = (1 if top else -4), (H-1 if bottom else H+4)
    pts = [(c, y0), ] if tl else [(1, y0)]
    pts += [(W-200, y0), (W-190, 9), (W-1, 9)] if notch else [(W-1, y0)]
    pts += [(W-1, H-c), (W-c, y1)] if br else [(W-1, y1)]
    pts += [(1, y1)] + ([(1, c)] if tl else [])
    g = f"<polygon points='{' '.join(f'{x},{y}' for x, y in pts)}' fill='{fill}' fill-opacity='{op}' stroke='{EDGE}' stroke-width='1.4'/>"
    if tl: g += f"<polygon points='0,0 14,0 0,14' fill='{accent}'/><path d='M1 {c}v7' stroke='{accent}' stroke-width='3'/>"
    if br: g += f"<polygon points='{W},{H} {W-14},{H} {W},{H-14}' fill='{accent}'/>"
    if notch: g += f"<path d='M{W-180} 3h112' stroke='{accent}' stroke-width='4'/>" + "".join(f"<rect x='{W-58+i*10}' y='1' width='5' height='4' fill='#fff'/>" for i in range(6))
    return uri(W, H, g)
V = {
 "btn": btn("#a8a8a8", "#121212"), "btn-over": btn("#fff", "#fff"), "btn-main": btn(P, P, 1, 2), "btn-main-over": btn("#ff7a9b", "#ff7a9b", 1, 2), "btn-on": btn("#fff", "#fff"), "btn-bad": btn("#c23a5b", "#16090d"),
 "tab": tab("#8a8a8a", FILL, mark="#fff"), "tab-over": tab("#fff", "#2a2a2a"), "tab-lit": tab("#fff", "#fff", 1, 2, mark=C),
 "frame": frame(), "frame-plain": frame(notch=False), "frame-top": frame(br=False, bottom=False), "frame-end": frame(notch=False, tl=False, top=False), "frame-ctl": frame(notch=False),
 "sheet": frame(notch=False, fill="none", accent="#fff").replace("stroke='%s'" % EDGE, "stroke='#fff'"),
 "print": uri(620, 420, "<g fill='#efefef'><path d='M250 0h150v40l85 85h42l93 93v90H500L372 180h-40L250 98z'/><path d='M40 130h110v34l78 78h34l118 118v60H262L120 278H84L40 234z'/></g><g stroke='#d2d2d2' stroke-width='1.2'>" + "".join(f"<path d='M{x-22} {y}h44M{x} {y-22}v44'/>" for x in (60, 240, 420, 600) for y in (60, 235, 400)) + "</g>"),
}
x = 0; bars = ""
for w, g in zip((2,1,3,1,1,4,2,1,1,3,1,2,4,1,2,1,3,1,1,2,4,1,2,3,1), (2,3,2,1,3,2,2,1,4,2,2,3,2,1,2,3,2,1,3,2,2,3,1,2,0)): bars += f"<rect x='{x}' width='{w}' height='13'/>"; x += w + g
V["bars"] = uri(x, 24, f"<g fill='#fff'>{bars}</g><path d='M0 18h{x-22}l6 5h16' stroke='#fff' fill='none'/><rect x='0' y='16' width='26' height='4' fill='{C}'/>")
T = 'html[data-theme="cyberpunk"]'; D = T + " #course-detail-section"
LIGHT = "--green: #d10f45; --green-dark: #000; --on-main: #fff; --cy-btn-on: %s; --cy-on-ink: #fff; --paper: #e4e4e4; --card: #fff; --field: #fff; --band: #e3e3e3; --index: #ececec; --head: #dcdcdc; --group: #dedede; --tray: #ededed; --alt: #f3f3f3; --ink: #000; --ink-soft: #474747; --line: #bdbdbd; --edge: #5e5e5e; --marker: #d10f45; --tint: #ffe0e8; --good: #00707a; --bad: #c0113f; --th-bg: #000; --td-bg: #fff; --col-alt: #f0f0f0; --attendance-sep: #777; --cy-btn: %s; --cy-btn-over: %s; --cy-btn-bad: %s; --cy-over-ink: #fff; color-scheme: light; color: var(--ink);" % (btn("#000", "#000"), btn("#1a1a1a", "#fff"), btn("#000", "#000"), btn("#c0113f", "#fff"))
DARK = "--green: #ff2e63; --green-dark: #fff; --on-main: #000; --cy-btn-on: %s; --cy-on-ink: #000; --paper: #161616; --card: #0b0b0b; --field: #1d1d1d; --band: #232323; --group: #1a1a1a; --ink: #fff; --ink-soft: #b9b9b9; --line: #353535; --edge: #8a8a8a; --marker: #1fe0ee; --good: #1fe0ee; --bad: #ff6b88; --cy-btn: %s; --cy-btn-over: %s; --cy-btn-bad: %s; --cy-over-ink: #000; color-scheme: dark; color: var(--ink);" % (V["btn-over"], V["btn"], V["btn-over"], V["btn-bad"])
SHEETS = f'{D} :is(.jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail, .jr-pad-screen:not(:has(> .jr-pad-list)):not(.sg-bare > .sg-pad > .jr-pad-stack > .sg-screen), .cmq-entry.on, .jr-pad-row.on:not(.cmq-entry > *), .attendance-settings:not(.jr-pad-screen *), .attendance-table-wrap:not(.jr-pad-screen *), #roster-panel > .roster-table, #journal-panel .jr-book)'
css = f'''/* ===== Cyberpunk: black, white and two neon lights =====
   WRITTEN BY tools/cyber_css.py: change that file, not this one.
   Starts from the clean rules shared with Light and Dark (css/plain.css holds this theme's black shades). This file adds
   the graphics behind the page (img/cyber-left.svg and cyber-right.svg, drawn by tools/cyber_art.py), the plates with cut corners,
   and the black/white split: what you steer with is BLACK, what you read and fill in is a WHITE sheet (block LIGHT).
   Only two colors shine: cyan = where you are and what you selected; pink = the main action. */
{T} {{
''' + "".join(f"  --cy-{k}: {v};\n" for k, v in V.items()) + f'''  --pink: {P}; --cyan: {C}; --cy-over-ink: #000; --cy-on-ink: #000;
  --font-heading: "Tektur", "Hiragino Sans", "Noto Sans JP", sans-serif; --font-body: "Chakra Petch", "Hiragino Sans", "Noto Sans JP", sans-serif;
  --radius: 0px; --radius-small: 0px; --peer: 255, 154, 92;
}}
{T} .scoring-table {{ --peer: 255, 154, 92; }}

/* ---------- the background: flat graphics, one half on each side of the window ---------- */
{T} body {{ background: #0a0a0a; }}
{T} body:has(> .wrap)::before {{ content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none; background: url("../img/cyber-left.svg") left top / auto 100% no-repeat, url("../img/cyber-right.svg") right top / auto 100% no-repeat #050505; }}
{T} .wrap {{ padding-left: clamp(10px, 3.6vw, 76px); padding-right: clamp(10px, 3.6vw, 76px); }}
{T} .header h1 {{ font-family: var(--font-heading); letter-spacing: .04em; color: #fff; text-shadow: none; }}

/* ---------- buttons ---------- */
{T} :is(.btn, .session-present-btn, .jr-pinpill, .btn-ghost):not(#ggo-none) {{ border: 1px solid transparent !important; border-radius: 0 !important; background: none !important; border-image: var(--cy-btn) 12 fill / 12px / 0 stretch !important; box-shadow: none; }}
{T} .btn-ghost:not(#ggo-none) {{ color: var(--ink); }}
{T} :is(.btn, .btn-ghost):not(:disabled):hover:not(#ggo-none) {{ border-image-source: var(--cy-btn-over) !important; color: var(--cy-over-ink) !important; }}
{T} .btn:is(.cmq-danger, .pad-danger, .pres-ds-del):not(#ggo-none) {{ border-image-source: var(--cy-btn-bad) !important; }}
{T} :is(.btn-primary, .session-present-btn):not(#ggo-none) {{ border-image-source: var(--cy-btn-main) !important; color: #000 !important; font-weight: 700; }}
{T} .btn-primary:not(:disabled):hover:not(#ggo-none) {{ border-image-source: var(--cy-btn-main-over) !important; color: #000 !important; }}
{T} :is(.module-save, .sg-headr .btn-primary, #roster-panel > .panel-toolbar .btn-primary, #journal-panel .panel-toolbar .btn-primary):not(#ggo-none) {{ font-family: var(--font-heading); filter: drop-shadow(0 0 5px rgba(255, 46, 99, .75)) drop-shadow(0 0 14px rgba(255, 46, 99, .5)); }}
/* a choice that is switched on (a white plate; black on a sheet), so that pink stays for actions */
{T} :is(.jr-pinpill.on, .btn-primary:is([aria-pressed="true"], [aria-checked="true"])):not(#ggo-none):not(#ggo-none) {{ border-image-source: var(--cy-btn-on) !important; color: var(--cy-on-ink) !important; }}
{T} .pres-peer-switch.on {{ color: #1a0d04 !important; }}
{T} :is(input, select, textarea):focus {{ outline: none; border-color: var(--cyan) !important; box-shadow: 0 0 0 1px var(--cyan), 0 0 12px rgba(31, 224, 238, .35); }}
{T} :is(.jr-pad-back, .jr-pad-new):not(#ggo-none) {{ padding: 4px 11px; border: 1px solid transparent !important; border-radius: 0 !important; background: none !important; border-image: var(--cy-btn) 12 fill / 12px / 0 stretch !important; color: var(--ink) !important; }}
{T} :is(.jr-pad-back, .jr-pad-new):hover:not(#ggo-none) {{ border-image-source: var(--cy-btn-over) !important; color: var(--cy-over-ink) !important; }}
{T} .cmq-warn {{ color: var(--marker) !important; }}

/* ---------- a course page: plates and sheets ---------- */
{T} main.card {{ border: 1px solid transparent; border-image: var(--cy-frame) 30 200 30 30 fill / 30px 200px 30px 30px; background: none; box-shadow: none; padding: 26px 24px 24px; }}
{T} main.card:has(#course-detail-section:not([hidden])) {{ border-image: none; padding: 0 0 8px; }}
{T} #course-detail-section > .section-header {{ margin-bottom: 8px !important; }}
{T} #course-detail-title {{ font: 800 2.35rem/1.15 var(--font-heading); text-transform: uppercase; letter-spacing: .03em; color: #fff !important; text-shadow: 0 0 4px var(--cyan), 0 0 14px var(--cyan), 0 0 38px rgba(31, 224, 238, .8); }}
/* the modules: signs hung in a row; only the open one is switched on */
{D} .main-tab-row {{ margin: 0 0 14px; padding: 0; gap: 12px; justify-content: center; flex-wrap: wrap; background: none; border: 0; }}
{D} .main-tab-row .tab-btn {{ margin: 0; padding: 14px 20px 11px; border: 1px solid transparent; border-image: var(--cy-tab) 20 24 20 24 fill / 20px 24px; background: none; font: 600 1.02rem/1.2 var(--font-heading); letter-spacing: .02em; color: #fff; animation: none; }}
{D} .main-tab-row .tab-btn::after {{ margin-left: 9px; font: 700 .72rem "Hiragino Sans", "Noto Sans JP", sans-serif; color: #a5a5a5; }}
{D} .main-tab-row .tab-btn:hover {{ border-image-source: var(--cy-tab-over); color: #fff; }}
{D} .main-tab-row .tab-btn-active, {D} .main-tab-row .tab-btn-active:hover {{ border-image-source: var(--cy-tab-lit); background: none; color: #000; text-shadow: none; filter: drop-shadow(0 0 5px var(--cyan)) drop-shadow(0 0 18px rgba(31, 224, 238, .75)); }}
{D} .main-tab-row .tab-btn-active::after {{ color: #3c3c3c; }}
''' + "".join(f'{T} #tab-{k}-btn::after {{ content: "{v}"; content: "{v}" / ""; }}\n' for k, v in (("roster", "名簿"), ("seating", "座席"), ("attendance", "出席"), ("scoring", "成績"), ("reportcard", "通知表"), ("journal", "日誌"), ("classmaterial", "教材"))) + f'''
/* the module's parts and buttons share one frame */
{D} .jr-stage-head {{ margin: 0 0 14px !important; padding: 13px 22px 8px 30px !important; min-height: 48px; border: 1px solid transparent !important; border-image: var(--cy-frame) 30 200 30 30 fill / 30px 200px 30px 30px !important; background: none !important; }}
{D} .jr-stage-head:has(+ .jr-pad-stack:not(.jr-pad-alt-on, .cm-nocmd) > .jr-pad-cmd) {{ margin-bottom: 0 !important; border-image: var(--cy-frame-top) 30 200 30 30 fill / 30px 200px 30px 30px !important; }}
{D} .jr-pad-cmd {{ margin: 0 0 14px !important; padding: 8px 22px 14px !important; border: 1px solid transparent !important; border-image: var(--cy-frame-end) 30 30 30 30 fill / 30px !important; background: none !important; }}
{D} :is(#roster-panel, #journal-panel) > .panel-toolbar {{ margin-bottom: 14px; padding: 16px 24px 14px 30px; border: 1px solid transparent; border-image: var(--cy-frame) 30 200 30 30 fill / 30px 200px 30px 30px; }}
{D} :is(.cm-sel, .sg-sel) {{ font-family: var(--font-heading); }}
{D} :is(.cm-sel, .sg-sel).on {{ color: #fff; text-shadow: 0 0 10px rgba(31, 224, 238, .8); }}
/* the index and the information: a black plate and a white sheet */
{D} .jr-pad-screen:has(> .jr-pad-list) {{ gap: 14px; border: 0 !important; background: none !important; overflow: visible !important; }}
{D} .jr-pad-screen > .jr-pad-list {{ border: 1px solid transparent !important; border-image: var(--cy-frame-plain) 30 fill / 30px !important; background: none !important; overflow: clip !important; clip-path: polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px); }}
{D} .jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail {{ min-width: 0; align-self: stretch; border: 0 !important; border-radius: 0 !important; background: var(--cy-print) right 26px bottom 26px / 560px auto no-repeat local #fff !important; overflow: clip !important; clip-path: polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px); }}
{D} .jr-pad-screen:not(:has(> .jr-pad-list)):not(.sg-bare > .sg-pad > .jr-pad-stack > .sg-screen) {{ border: 0 !important; border-radius: 0 !important; background: var(--cy-print) right 26px bottom 26px / 560px auto no-repeat local #fff !important; overflow: clip; clip-path: polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px); }}
/* the white sheets: anything you read or fill in; and the selected item of a list */
{SHEETS} {{ {LIGHT} }}
/* the name bar on top of a sheet is black, with a tube of light under it */
{D} .jr-pad-dethead {{ {DARK} background: #000 !important; border-bottom: 0 !important; box-shadow: inset 0 -3px 0 var(--cyan), 0 0 14px rgba(31, 224, 238, .55); }}
{SHEETS} :is(:is(.attendance-table, .roster-table) thead th, .attendance-table tfoot td:not(:has(> .btn)), .category-header-cell, .rubric-active-grid th, .rubric-points-grid th, .rubric-bank-grid th), {D} #roster-panel > .roster-table thead th {{ {DARK} background: #000 !important; color: #fff !important; }}
{D} .sg-bare > .sg-pad > .jr-pad-stack > .sg-screen {{ border: 0 !important; }}
{D} :is(.jr-pad-listhead, .jr-pad-dethead) {{ min-height: 46px; padding: 10px 18px 10px 30px; font-family: var(--font-heading); }}
{D} .jr-pad-listhead {{ background: none !important; }}
{D} :is(.jr-pad-ctl, .jr-sf) {{ margin-top: 14px; border: 1px solid transparent !important; border-image: var(--cy-frame-ctl) 30 fill / 30px !important; background: none !important; }}
{D} .jr-pad-ctl {{ padding-left: 26px; padding-right: 26px; padding-bottom: 16px; }}
{D} .jr-stage-foot {{ margin-top: 10px; padding: 7px 16px; background: var(--cy-bars) 18px 50% no-repeat #080808; clip-path: polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%); }}
{D} .jr-stage-foot .jr-pad-bar.on i {{ box-shadow: 0 0 8px var(--cyan); }}
/* the selected item: a white plate with a cyan light on its edge */
{D} .cmq-entry.on {{ border-left: 5px solid var(--cyan) !important; background: #fff !important; box-shadow: inset 16px 0 18px -12px var(--cyan) !important; }}
{D} .jr-pad-row.on:not(.cmq-entry > *) {{ background: #fff !important; box-shadow: inset 5px 0 0 var(--cyan), inset 18px 0 18px -10px var(--cyan) !important; }}
/* section numbers: small plates with a cut corner */
/* section colors: black, the Bridge pink */
{D} :is(.pcp-sec, .cmq-pq, .pg-quad, .cmq-tab, .cmq-tabpanel):not(#ggo-none) {{ --sc: #000; --qc: #000; --cmq-edge: #000; }}
{D} :is(.pcp-sec-bridge, .pg-q-none):not(#ggo-none):not(#ggo-none) {{ --sc: var(--green); --qc: var(--green); --cmq-edge: var(--green); }}
{D} :is(.pcp-secnum, .cmq-qnum, .pg-quadnum, .cm-calnum) {{ border-radius: 0; clip-path: polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px); font-family: var(--font-heading); }}
/* settings outside a pad */
{D} .attendance-settings:not(.jr-pad-screen *) {{ margin-top: 14px; padding: 12px 22px 12px; border: 1px solid transparent; border-image: none; background: #fff; clip-path: polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px); }}
{D} .attendance-settings:not(.jr-pad-screen *) .attendance-settings-header {{ background: none !important; margin-bottom: 0; }}
{D} #roster-panel > .roster-table {{ background: #fff; }}
{D} .attendance-settings-header {{ border-radius: 0; }}
{D} #roster-panel > .roster-table :is(tfoot, tfoot tr, tfoot td, tfoot th) {{ background: #fff !important; }}
/* a black field behind a module's page, so that its white sheets never run into the white graphics */
{D} > .tab-panel {{ background: #050505; box-shadow: 0 0 0 10px #050505; }}
{D} #journal-panel .jr-book {{ clip-path: polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px); }}
{T} :is(.attendance-table, .roster-table) thead th {{ font-family: var(--font-heading); letter-spacing: .03em; }}
/* Global Settings and the Courses page */
{T} #settings-section .settings-block {{ border-color: var(--edge); }}

@media (max-width: 760px) {{
  {D} .main-tab-row {{ gap: 6px; }}
  {D} .main-tab-row .tab-btn {{ padding: 12px 12px 9px; font-size: .9rem; }} {D} .main-tab-row .tab-btn::after {{ display: none; }}
  {T} #course-detail-title {{ font-size: 1.6rem; }} {T} #back-to-courses-btn {{ position: static; }}
}}
@media (max-width: 620px) {{ /* a phone: the index above the information */
  {D} .jr-pad-screen:has(> .jr-pad-list) {{ grid-template-columns: minmax(0, 1fr) !important; height: auto !important; }}
  {D} .jr-pad-screen > .jr-pad-list {{ max-height: 320px !important; }}
  {D} .jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail {{ position: static; min-height: 300px; }}
}}
@media print {{ {T} body::before {{ display: none; }} }}
'''
open("css/cyber.css", "w").write(css)
print(len(css))
