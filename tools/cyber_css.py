"""Writes css/cyber.css (the Cyberpunk theme). The plates are small SVGs stretched with border-image; they are generated
here so that sizes, colors and wear stay in one place. Run from the repo root: python3 tools/cyber_css.py"""
from urllib.parse import quote
import random, math
C, H = "#00cfe2", "#ff5a1c"            # the two lights: cyan, orange
DARK, RIM = "#465258", "#fbfdfd"       # the channel the tubes sit in; the bright edge of a plate
def uri(w, h, body): return 'url("data:image/svg+xml,' + quote(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{body}</svg>', safe=" =:/,.()'-;<>") .replace('"', "'") + '")'
def pts(p): return " ".join(f"{x:g},{y:g}" for x, y in p)
def grad(a, b, i="g"): return f"<defs><linearGradient id='{i}' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='{a}'/><stop offset='1' stop-color='{b}'/></linearGradient></defs>"
def chip(R, x, y, r): # a flake of paint missing
    n = R.randint(6, 9); return f"<polygon points='{pts([(x+r*R.uniform(.35,1)*math.cos(i*6.28/n)*1.4, y+r*R.uniform(.35,1)*math.sin(i*6.28/n)) for i in range(n)])}' fill='#7d868a' stroke='#b39a86' stroke-width='.7'/>"
def tube(p, c, lit, w=1.7): # a tube in its channel: lit, or switched off
    q = f"points='{pts(p)}' fill='none' stroke-linejoin='round'"
    o = f"<polygon {q} stroke='{DARK}' stroke-width='{w+2.6}'/>"
    if not lit: return o + f"<polygon {q} stroke='#dbe9ec' stroke-width='{w*.62}'/>"
    return "".join(f"<polygon {q} stroke='{c}' stroke-opacity='{a}' stroke-width='{b}'/>" for b, a in ((15, .10), (10, .16), (6.5, .3))) + o + f"<polygon {q} stroke='{c}' stroke-width='{w+.5}'/><polygon {q} stroke='#fff' stroke-opacity='.85' stroke-width='{w*.4}'/>"
def btn(a, b, c=C, lit=False, cut=9, seed=1, S=44):
    m = 2.6; p = [(cut+m, m), (S-m, m), (S-m, S-cut-m), (S-cut-m, S-m), (m, S-m), (m, cut+m)]; R = random.Random(seed)
    return uri(S, S, grad(a, b) + f"<polygon points='{pts(p)}' fill='url(#g)'/>" + tube(p, c, lit))
def tab(a, b, lit=False, seed=3):
    W, Hh = 96, 64; p = [(16, 3), (66, 3), (72, 8), (W-3, 8), (W-3, 46), (W-16, Hh-5), (3, Hh-5), (3, 16)]; R = random.Random(seed)
    return uri(W, Hh, grad(a, b) + f"<polygon points='{pts(p)}' fill='url(#g)'/>" + ("" if lit else chip(R, 10, 53, 5) + chip(R, W-11, 14, 4)) + tube(p, C, lit, 2) + f"<path d='M76 3.2h16' stroke='{C if lit else DARK}' stroke-width='3'/>")
def plate(notch=True, tl=True, br=True, top=True, bottom=True, a="#f1f4f4", b="#d5dcde", seed=5, fill=True, W=320, Hh=120):
    R = random.Random(seed); c = 24; y0, y1 = (1.5 if top else -6), (Hh-1.5 if bottom else Hh+6)
    p = ([(c, y0)] if tl else [(1.5, y0)]) + ([(W-204, y0), (W-193, 10), (W-1.5, 10)] if notch else [(W-1.5, y0)]) + ([(W-1.5, Hh-c), (W-c, y1)] if br else [(W-1.5, y1)]) + [(1.5, y1)] + ([(1.5, c)] if tl else [])
    g = grad(a, b) + f"<polygon points='{pts(p)}' fill='{'url(#g)' if fill else 'none'}' stroke='{DARK}' stroke-width='2.4'/>"
    q = [(x+(3 if x < 40 else -3 if x > W-40 else 0), y+(3 if y < 40 else -3 if y > Hh-40 else 0)) for x, y in p]; g += f"<polygon points='{pts(q)}' fill='none' stroke='{RIM}' stroke-width='1.3'/>"
    bolt = lambda x, y: f"<circle cx='{x}' cy='{y}' r='4' fill='#aab4b8' stroke='{DARK}' stroke-width='1.2'/><path d='M{x-2.2} {y+1.4}l4.4 -2.8' stroke='{DARK}' stroke-width='1.1'/>"
    if tl: g += f"<polygon points='0,0 19,0 0,19' fill='{DARK}'/><polygon points='2.5,2.5 11,2.5 2.5,11' fill='#9da8ac'/>"
    if br: g += f"<polygon points='{W},{Hh} {W-19},{Hh} {W},{Hh-19}' fill='{DARK}'/><polygon points='{W-2.5},{Hh-2.5} {W-11},{Hh-2.5} {W-2.5},{Hh-11}' fill='#9da8ac'/>"
    if bottom: g += bolt(12, Hh-12) + chip(R, 24, Hh-3, 5)
    if top: g += bolt(W-12, 21 if notch else 12) + chip(R, W-4, 33 if notch else 26, 4)
    if br: g += chip(R, W-6, Hh-28, 4)
    if notch: g += f"<path d='M{W-184} 4h112' stroke='{DARK}' stroke-width='5'/><path d='M{W-182} 4h108' stroke='{C}' stroke-width='2.4'/>" + "".join(f"<rect x='{W-62+i*10}' y='1.5' width='5' height='5' fill='{DARK}'/>" for i in range(6))
    return uri(W, Hh, g)
V = {
 "btn": btn("#fdfefe", "#dfe5e7"), "btn-over": btn("#ffffff", "#d5f7fa", C, True), "btn-on": btn("#e6fcfe", "#a9eef5", C, True),
 "btn-main": btn("#fff1ea", "#ffc3a8", H, True), "btn-main-over": btn("#ffffff", "#ffab86", H, True), "btn-bad": btn("#fdfefe", "#f3dcd9"),
 "tab": tab("#f6f8f8", "#ccd4d7"), "tab-over": tab("#ffffff", "#d3f4f8"), "tab-lit": tab("#f2feff", "#8fe9f2", True),
 "plate": plate(), "plate-plain": plate(notch=False, seed=8), "plate-top": plate(br=False, bottom=False, b="#e4e9ea"), "plate-end": plate(notch=False, tl=False, top=False, a="#e4e9ea"),
 "sheet": plate(notch=False, fill=False, seed=9),
}
x = 0; bars = ""
for w, g in zip((2,1,3,1,1,4,2,1,1,3,1,2,4,1,2,1,3,1,1,2,4,1,2,3,1), (2,3,2,1,3,2,2,1,4,2,2,3,2,1,2,3,2,1,3,2,2,3,1,2,0)): bars += f"<rect x='{x}' width='{w}' height='13'/>"; x += w + g
V["bars"] = uri(x, 24, f"<g fill='{DARK}'>{bars}</g><path d='M0 18h{x-22}l6 5h16' stroke='{DARK}' fill='none'/><rect x='0' y='16' width='26' height='4' fill='{C}'/>")
T = 'html[data-theme="cyberpunk"]'; D = T + " #course-detail-section"
CUT = "polygon(24px 0, 100% 0, 100% calc(100% - 24px), calc(100% - 24px) 100%, 0 100%, 0 24px)"
WEAR = 'url("../img/cyber-wear.webp") 0 0 / 620px'
def P(n, l="30px"): return f"border: 1px solid transparent !important; border-image: var(--cy-{n}) 30 {'206' if n in ('plate', 'plate-top') else '30'} 30 30 fill / 30px {'206px' if n in ('plate', 'plate-top') else '30px'} 30px 30px !important; background: none !important; border-radius: 0 !important;"
LIST, DET = ".jr-pad-screen > .jr-pad-list", ".jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail"
LONE = ".jr-pad-screen:not(:has(> .jr-pad-list)):not(.sg-bare > .sg-pad > .jr-pad-stack > .sg-screen)"
css = f'''/* ===== Cyberpunk: the bright, run-down sister of Tron =====
   WRITTEN BY tools/cyber_css.py: change that file, not this one.
   Tron is dark and spotless; this theme is bright and rough: worn plating, bare frame, bolts, chipped paint, and light
   tubes sunk into the edges of plates with cut corners. It starts from the clean rules shared with Light and Dark
   (css/plain.css holds its grays). The surfaces are drawn by tools/cyber_art.py.
   Two lights: cyan = where you are, what you selected, what you point at; orange = the main action.
   Wear stays on frames and empty areas, never under names, scores or text. */
{T} {{
''' + "".join(f"  --cy-{k}: {v};\n" for k, v in V.items()) + f'''  --cyan: {C}; --hot: {H};
  --font-heading: "Tektur", "Hiragino Sans", "Noto Sans JP", sans-serif; --font-body: "Chakra Petch", "Hiragino Sans", "Noto Sans JP", sans-serif;
  --radius: 0px; --radius-small: 0px; --peer: 196, 74, 20;
}}
{T} .scoring-table {{ --peer: 196, 74, 20; }}

/* ---------- the hull behind the page, and the bare frame at both sides ---------- */
{T} body {{ background: #cfd6d8; }}
{T} body:has(> .wrap)::before {{ content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none; background: linear-gradient(rgba(226, 232, 233, .30), rgba(226, 232, 233, .12)), url("../img/cyber-hull.webp") center top / cover no-repeat #cfd6d8; }}
{T} body:has(> .wrap)::after {{ content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none; background: url("../img/cyber-rail.webp") left top / auto 100% no-repeat; }}
{T} body:has(> .wrap) {{ position: relative; }}
{T} .cy-rail {{ position: fixed; inset: 0; z-index: 0; pointer-events: none; }}
{T} .wrap {{ position: relative; z-index: 1; padding-left: clamp(10px, 3.6vw, 76px); padding-right: clamp(10px, 3.6vw, 76px); }}
{T} .wrap::before {{ content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none; background: url("../img/cyber-rail.webp") left top / auto 100% no-repeat; transform: scaleX(-1); }}
{T} .header {{ padding: 9px 18px 9px 30px; {P("plate-plain")} }}
{T} .header h1 {{ font-family: var(--font-heading); letter-spacing: .04em; color: var(--ink); text-shadow: 0 1px 0 #fff; }}

/* ---------- buttons: a light tube around the edge, lit when it matters ---------- */
{T} :is(.btn, .session-present-btn, .jr-pinpill, .btn-ghost, .jr-pad-back, .jr-pad-new):not(#ggo-none):not(#ggo-nil) {{ border: 1px solid transparent !important; border-radius: 0 !important; background: none !important; border-image: var(--cy-btn) 14 fill / 14px / 1px stretch !important; box-shadow: none; color: var(--ink) !important; text-shadow: none; }}
{T} :is(.jr-pad-back, .jr-pad-new):not(#ggo-none) {{ padding: 4px 11px; }}
{T} :is(.btn, .btn-ghost, .jr-pad-back, .jr-pad-new):not(:disabled):hover:not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-over) !important; }}
{T} .btn:is(.cmq-danger, .pad-danger, .pres-ds-del):not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-bad) !important; color: var(--bad) !important; }}
{T} :is(.btn-primary, .session-present-btn):not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-main) !important; color: #2b0f02 !important; font-weight: 700; }}
{T} .btn-primary:not(:disabled):hover:not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-main-over) !important; }}
{T} :is(.module-save, .sg-headr .btn-primary, #roster-panel > .panel-toolbar .btn-primary, #journal-panel .panel-toolbar .btn-primary):not(#ggo-none) {{ font-family: var(--font-heading); filter: drop-shadow(0 0 5px rgba(255, 90, 28, .65)) drop-shadow(0 0 12px rgba(255, 90, 28, .4)); }}
{T} .cmq-warn {{ color: var(--green) !important; }}
/* a choice that is switched on is cyan, so that orange stays for actions */
{T} :is(.jr-pinpill.on, .btn-primary:is([aria-pressed="true"], [aria-checked="true"])):not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-on) !important; color: #00272c !important; filter: none; }}
{T} :is(input, select, textarea):focus {{ outline: none; border-color: var(--marker) !important; box-shadow: 0 0 0 1px var(--cyan), 0 0 10px rgba(0, 207, 226, .55); }}

/* ---------- a course page ---------- */
{T} main.card {{ {P("plate")} box-shadow: none; padding: 26px 24px 24px; }}
{T} main.card:has(#course-detail-section:not([hidden])) {{ border-image: none !important; padding: 0 0 8px; }}
{D} > .section-header {{ margin-bottom: 8px !important; }}
{T} #course-detail-title {{ padding: 5px 34px 4px; border: 1px solid transparent; border-image: var(--cy-plate-plain) 30 fill / 26px; font: 800 1.95rem/1.15 var(--font-heading); text-transform: uppercase; letter-spacing: .04em; color: var(--ink) !important; text-shadow: 0 0 9px rgba(0, 207, 226, .75), 0 1px 0 #fff; }}
/* the modules: plates in a row; the open one is lit */
{D} .main-tab-row {{ margin: 0 0 16px; padding: 0; gap: 9px; justify-content: center; flex-wrap: wrap; background: none; border: 0; }}
{D} .main-tab-row .tab-btn {{ margin: 0; padding: 14px 23px 13px; border: 1px solid transparent; border-image: var(--cy-tab) 20 26 22 22 fill / 20px 26px 22px 22px; background: none; font: 600 1.04rem/1.2 var(--font-heading); letter-spacing: .02em; color: var(--ink); text-shadow: 0 1px 0 rgba(255, 255, 255, .8); animation: none; box-shadow: none; }}
{D} .main-tab-row .tab-btn:hover {{ border-image-source: var(--cy-tab-over); color: var(--ink); }}
{D} .main-tab-row .tab-btn-active, {D} .main-tab-row .tab-btn-active:hover {{ border-image-source: var(--cy-tab-lit); background: none; color: #00272c; filter: drop-shadow(0 0 5px rgba(0, 207, 226, .85)) drop-shadow(0 0 16px rgba(0, 207, 226, .6)); }}
/* the rack that holds a module's plates */
{D} > .tab-panel {{ background: linear-gradient(#b3bdc0, #a4afb3); box-shadow: 0 0 0 10px #abb6b9, 0 0 0 12px {DARK}, 0 0 0 13px rgba(255, 255, 255, .7), 0 10px 26px 8px rgba(30, 42, 47, .35); }}
{D} .jr-stage-head {{ margin: 0 0 12px !important; padding: 15px 22px 9px 30px !important; min-height: 48px; {P("plate")} }}
{D} .jr-stage-head:has(+ .jr-pad-stack:not(.jr-pad-alt-on, .cm-nocmd) > .jr-pad-cmd) {{ margin-bottom: 0 !important; {P("plate-top")} }}
{D} .jr-pad-cmd {{ margin: 0 0 12px !important; padding: 8px 22px 14px !important; {P("plate-end")} }}
{D} :is(#roster-panel, #journal-panel) > .panel-toolbar {{ margin-bottom: 12px; padding: 18px 24px 14px 30px; {P("plate")} }}
{D} :is(.cm-sel, .sg-sel) {{ font-family: var(--font-heading); }}
{D} :is(.cm-sel, .sg-sel).on {{ color: var(--ink); border-bottom: 3px solid var(--cyan) !important; text-shadow: 0 0 9px rgba(0, 207, 226, .75); box-shadow: 0 7px 9px -6px var(--cyan); }}
/* the index and the information */
{D} .jr-pad-screen:has(> .jr-pad-list) {{ gap: 12px; border: 0 !important; background: none !important; overflow: visible !important; }}
{D} .jr-pad-screen > .jr-pad-list {{ border: 1px solid transparent !important; border-image: var(--cy-sheet) 30 / 30px !important; border-radius: 0 !important; background: linear-gradient(rgba(236, 240, 241, .88), rgba(218, 225, 227, .74)), {WEAR}, #e3e8e9 !important; background-clip: border-box !important; background-origin: border-box !important; overflow: clip !important; clip-path: {CUT}; }}
{D} {DET}, {D} {LONE} {{ min-width: 0; align-self: stretch; border: 1px solid transparent !important; border-image: var(--cy-sheet) 30 / 30px !important; border-radius: 0 !important; background: linear-gradient(rgba(250, 252, 252, .90), rgba(240, 244, 245, .76)), {WEAR}, #f6f8f8 !important; background-clip: border-box !important; background-origin: border-box !important; overflow: clip !important; clip-path: {CUT}; }}
{D} .sg-bare > .sg-pad > .jr-pad-stack > .sg-screen {{ border: 0 !important; }}
{D} :is(.jr-pad-listhead, .jr-pad-dethead) {{ min-height: 46px; padding: 10px 18px 12px 30px; font-family: var(--font-heading); background: linear-gradient(#dbe1e3, #bcc6c9) !important; border-bottom: 0 !important; }}
{D} .jr-pad-listhead {{ box-shadow: inset 0 -2px 0 {DARK}; }}
{D} .jr-pad-dethead {{ box-shadow: inset 0 -1px 0 {DARK}, inset 0 -4px 0 var(--cyan), inset 0 -5px 0 {DARK}, inset 0 -16px 14px -10px rgba(0, 207, 226, .5); }}
{D} :is(.jr-pad-ctl, .jr-sf) {{ margin-top: 12px; {P("plate-plain")} }}
{D} .jr-pad-ctl {{ padding-left: 26px; padding-right: 26px; padding-bottom: 16px; }}
{D} .jr-stage-foot {{ margin-top: 10px; padding: 7px 16px; background: var(--cy-bars) 18px 50% no-repeat, linear-gradient(#dbe1e3, #c3ccce); clip-path: polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%); }}
{D} .jr-stage-foot .jr-pad-bar.on i {{ background: var(--cyan); box-shadow: 0 0 0 1px {DARK}, 0 0 9px 1px var(--cyan); }}
{D} .jr-pad-cat {{ background: linear-gradient(#d6dddf, #c6cfd1) !important; }}
/* the selected item: a tube on its edge lights the plate */
{D} .cmq-entry.on {{ border-left: 6px solid var(--cyan) !important; background: linear-gradient(90deg, #a5eef5, #e6fbfd 45%, #f3fdfe) !important; box-shadow: inset 1px 0 0 {DARK}, inset 0 0 0 1px rgba(0, 109, 122, .4) !important; }}
{D} .jr-pad-row.on:not(.cmq-entry > *) {{ background: linear-gradient(90deg, #a5eef5, #e6fbfd 45%, #f3fdfe) !important; box-shadow: inset 6px 0 0 var(--cyan), inset 7px 0 0 {DARK}, inset 0 0 0 1px rgba(0, 109, 122, .4) !important; }}
/* section colors: plain steel; the Bridge orange. Numbers on small plates with cut corners */
{D} :is(.pcp-sec, .cmq-pq, .pg-quad, .cmq-tab, .cmq-tabpanel):not(#ggo-none) {{ --sc: #4a585e; --qc: #4a585e; --cmq-edge: #4a585e; }}
{D} :is(.pcp-sec-bridge, .pg-q-none):not(#ggo-none):not(#ggo-none) {{ --sc: var(--green); --qc: var(--green); --cmq-edge: var(--green); }}
{D} :is(.pcp-sechead, .pg-quadhead, .pres-section > .pres-section-head) {{ background: linear-gradient(#e6ebec, #d3dadc) !important; }}
{D} :is(.pcp-secnum, .cmq-qnum, .pg-quadnum, .cm-calnum) {{ border-radius: 0; clip-path: polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px); font-family: var(--font-heading); }}
/* settings and tables outside a screen */
{D} .attendance-settings:not(.jr-pad-screen *) {{ margin-top: 12px; padding: 12px 24px 12px; {P("plate-plain")} }}
{D} .attendance-settings:not(.jr-pad-screen *) .attendance-settings-header {{ background: none !important; margin-bottom: 0; }}
{D} .attendance-settings-header {{ border-radius: 0; }}
{D} #roster-panel > .roster-table {{ background: var(--card); outline: 2px solid {DARK}; }}
{D} #journal-panel .jr-book {{ clip-path: {CUT}; }}
{T} :is(.attendance-table, .roster-table) thead th {{ font-family: var(--font-heading); letter-spacing: .03em; background-image: linear-gradient(rgba(255, 255, 255, .35), rgba(255, 255, 255, 0)) !important; }}
/* Global Settings */
{T} #settings-section .settings-block {{ border-color: var(--edge); }}
{T} .theme-item-active, {T} .theme-item-active * {{ color: var(--marker) !important; }}
{T} #help-nav button.on {{ background: linear-gradient(90deg, #a5eef5, #e6fbfd); box-shadow: inset 4px 0 0 var(--cyan); }}
{T} #help-nav button:hover:not(.on) {{ background: rgba(0, 207, 226, .16); }}

@media (max-width: 760px) {{
  {T} .wrap::before, {T} body:has(> .wrap)::after {{ display: none; }}
  {D} .main-tab-row {{ gap: 5px; }}
  {D} .main-tab-row .tab-btn {{ padding: 12px 14px 11px; font-size: .9rem; }}
  {T} #course-detail-title {{ font-size: 1.4rem; }} {T} #back-to-courses-btn {{ position: static; }}
}}
@media (max-width: 620px) {{ /* a phone: the index above the information */
  {D} .jr-pad-screen:has(> .jr-pad-list) {{ grid-template-columns: minmax(0, 1fr) !important; height: auto !important; }}
  {D} .jr-pad-screen > .jr-pad-list {{ max-height: 320px !important; }}
  {D} .jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail {{ position: static; min-height: 300px; }}
}}
@media print {{ {T} body::before, {T} body::after, {T} .wrap::before {{ display: none; }} }}
'''
css = css.replace(f"{T} body:has(> .wrap) {{ position: relative; }}\n", "").replace(f"{T} .cy-rail {{ position: fixed; inset: 0; z-index: 0; pointer-events: none; }}\n", "").replace("{T} body:has", "{T} body:has")
open("css/cyber.css", "w").write(css)
print(len(css))
