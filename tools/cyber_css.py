"""Writes css/cyber.css (the Cyberpunk theme). The plates are small SVGs stretched with border-image; they are generated
here so that sizes, colors and wear stay in one place. Run from the repo root: python3 tools/cyber_css.py"""
from urllib.parse import quote
import random, math
C, H = "#00c4cf", "#ff2e88"            # the two lights: cyan, pink
LINE, SOFT = "#6f787b", "#9aa3a5"       # hairlines: outlines, fine detail
def uri(w, h, body): return 'url("data:image/svg+xml,' + quote(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{body}</svg>', safe=" =:/,.()'-;<>") .replace('"', "'") + '")'
def pts(p): return " ".join(f"{x:g},{y:g}" for x, y in p)
def grad(a, b, i="g"): return f"<defs><linearGradient id='{i}' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='{a}'/><stop offset='1' stop-color='{b}'/></linearGradient></defs>"
def plate(notch=True, tl=True, br=True, top=True, bottom=True, a="#fbfcfc", b="#edf1f1", fill=True, W=320, Hh=120):
    c = 22; y0, y1 = (1 if top else -4), (Hh-1 if bottom else Hh+4)
    p = ([(c, y0)] if tl else [(1, y0)]) + [(W-1, y0)] + ([(W-1, Hh-c), (W-c, y1)] if br else [(W-1, y1)]) + [(1, y1)] + ([(1, c)] if tl else [])
    g = grad(a, b) + f"<polygon points='{pts(p)}' fill='{'url(#g)' if fill else 'none'}' stroke='{LINE}' stroke-width='1.1'/>"
    if tl: g += f"<path d='M0 13L13 0' stroke='{SOFT}' stroke-width='1.6'/>"
    if br: g += f"<path d='M{W-13} {Hh}L{W} {Hh-13}' stroke='{SOFT}' stroke-width='1.6'/>"
    if notch: g += f"<path d='M{W-150} 1h118' stroke='{C}' stroke-width='2.4'/>" + "".join(f"<path d='M{W-24+i*6} 5v5' stroke='{SOFT}' stroke-width='1.6'/>" for i in range(3))
    return uri(W, Hh, g)
V = {
 "sheet": plate(notch=False, fill=False),
}
x = 0; bars = ""
for w, g in zip((2,1,3,1,1,4,2,1,1,3,1,2,4,1,2,1,3,1,1,2,4,1,2,3,1), (2,3,2,1,3,2,2,1,4,2,2,3,2,1,2,3,2,1,3,2,2,3,1,2,0)): bars += f"<rect x='{x}' width='{w}' height='13'/>"; x += w + g
V["bars"] = uri(x, 24, f"<g fill='#6d7a7f'>{bars}</g><path d='M0 18h{x-22}l6 5h16' stroke='{LINE}' fill='none'/><rect x='0' y='16' width='26' height='4' fill='{C}'/>")
T = 'html[data-theme="cyberpunk"]'; D = T + " #course-detail-section"
CUT = "polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px)"
WEAR = 'url("../img/cyber-slab.webp") 0 0 / 700px'
def IMG(n): return f'url("../img/cyber-{n}.webp")'
def P(n): # a concrete slab; the upper and the lower half of one that spans two boxes
    t, b = n != "plate-end", n != "plate-top"; img = IMG(n if n in ("plate-top", "plate-end") else "plate")
    return f"border: 1px solid transparent !important; border-image: {img} {64 if t else 2} 64 {64 if b else 2} 64 fill / {'32px' if t else '1px'} 32px {'32px' if b else '1px'} 32px / {'10px' if t else '0px'} 10px {'10px' if b else '0px'} 10px stretch !important; background: none !important; border-radius: 0 !important; --ink-soft: #2b3234;"
LIST, DET = ".jr-pad-screen > .jr-pad-list", ".jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail"
LONE = ".jr-pad-screen:not(:has(> .jr-pad-list)):not(.sg-bare > .sg-pad > .jr-pad-stack > .sg-screen)"
css = f'''/* ===== Cyberpunk: weathered concrete and neon =====
   WRITTEN BY tools/cyber_css.py: change that file, not this one.
   Tron is dark and spotless; this theme is its rough sister: raw concrete slabs with cut corners on a stained wall, neon
   tubes and circuit lines set into the concrete, a wet floor. It starts from the clean rules shared with Light and Dark
   (css/plain.css holds its grays). All surfaces are drawn by tools/cyber_art.py.
   Two lights: cyan = where you are, what you selected, what you point at; pink = the main action.
   Stains and pits stay on frames and empty areas; tables, scores and names are clean. */
{T} {{
''' + "".join(f"  --cy-{k}: {v};\n" for k, v in V.items()) + f'''  --cyan: {C}; --hot: {H};
  --font-heading: "Chakra Petch", "Hiragino Sans", "Noto Sans JP", sans-serif; --font-body: "Chakra Petch", "Hiragino Sans", "Noto Sans JP", sans-serif;
  --radius: 0px; --radius-small: 0px; --peer: 214, 40, 110;
}}
{T} .scoring-table {{ --peer: 214, 40, 110; }}

/* ---------- the hull behind the page, and the bare frame at both sides ---------- */
{T} body {{ background: #6b7072; }}
{T} body:has(> .wrap)::before {{ content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none; background: url("../img/cyber-wall.webp") center top / cover no-repeat #6b7072; }}
{T} .wrap {{ position: relative; z-index: 1; padding-left: clamp(10px, 3.6vw, 76px); padding-right: clamp(10px, 3.6vw, 76px); }}
/* the names on the wall are neon signs */
{T} .header h1 {{ font-family: var(--font-heading); font-weight: 700; letter-spacing: .03em; color: #fff; text-shadow: 0 0 5px rgba(255, 46, 136, .95), 0 0 16px rgba(255, 46, 136, .8), 0 1px 3px rgba(0, 0, 0, .8); }}
{T} #help-btn, {T} .help-btn {{ color: #fff !important; border-color: #fff !important; background: rgba(20, 26, 28, .55) !important; }}
{T} .autosave-indicator {{ color: #fff !important; }}
{T} .autosave-indicator:not(:empty) {{ padding: 3px 10px; background: rgba(20, 26, 28, .66); }}

/* ---------- buttons: a light tube around the edge, lit when it matters ---------- */
{T} :is(.btn, .session-present-btn, .jr-pinpill, .btn-ghost, .jr-pad-back, .jr-pad-new):not(#ggo-none):not(#ggo-nil) {{ border: 1px solid transparent !important; border-radius: 0 !important; background: none !important; border-image: {IMG('btn')} 40 fill / 20px / 10px stretch !important; box-shadow: none; color: var(--ink) !important; text-shadow: none; }}
{T} :is(.jr-pad-back, .jr-pad-new):not(#ggo-none) {{ padding: 4px 11px; }}
{T} :is(.btn, .btn-ghost, .jr-pad-back, .jr-pad-new):not(:disabled):hover:not(#ggo-none):not(#ggo-nil) {{ border-image-source: {IMG('btn-cy')} !important; }}
{T} .btn:is(.cmq-danger, .pad-danger, .pres-ds-del):not(#ggo-none):not(#ggo-nil) {{ color: var(--bad) !important; }}
{T} :is(.btn-primary, .session-present-btn):not(#ggo-none):not(#ggo-nil) {{ border-image-source: {IMG('btn-pk')} !important; color: #33000f !important; font-weight: 700; }}
{T} .btn-primary:not(:disabled):hover:not(#ggo-none):not(#ggo-nil) {{ border-image-source: {IMG('btn-pk')} !important; filter: brightness(1.12) saturate(1.2); }}
{T} :is(.module-save, .sg-headr .btn-primary, #roster-panel > .panel-toolbar .btn-primary, #journal-panel .panel-toolbar .btn-primary):not(#ggo-none) {{ font-family: var(--font-heading); }}
{T} .cmq-warn {{ color: var(--green) !important; }}
/* a choice that is switched on is cyan, so that orange stays for actions */
{T} :is(.jr-pinpill.on, .btn-primary:is([aria-pressed="true"], [aria-checked="true"])):not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: {IMG('btn-cy')} !important; color: #00272c !important; filter: none; }}
{T} :is(input, select, textarea):focus {{ outline: none; border-color: var(--marker) !important; box-shadow: 0 0 0 1px var(--cyan), 0 0 10px rgba(0, 196, 207, .55); }}

/* ---------- a course page ---------- */
{T} main.card {{ border: 1px solid transparent; border-image: var(--cy-sheet) 30 / 30px; background: linear-gradient(rgba(214, 219, 220, .34), rgba(200, 206, 207, .34)), {WEAR}, #cfd4d4 !important; background-origin: border-box !important; border-radius: 0; box-shadow: none; padding: 26px 24px 24px; }}
{T} main.card:not(:has(#course-detail-section:not([hidden]))) {{ clip-path: {CUT}; }}
{T} main.card:has(#course-detail-section:not([hidden])) {{ border-image: none !important; background: none !important; padding: 0 0 8px; }}
{D} > .section-header {{ margin-bottom: 8px !important; }}
{T} #course-detail-title {{ font: 700 2.1rem/1.15 var(--font-heading); letter-spacing: .04em; color: #f2ffff !important; text-shadow: 0 0 3px #fff, 0 0 9px var(--cyan), 0 0 22px var(--cyan), 0 0 46px rgba(0, 196, 207, .9), 0 2px 4px rgba(0, 0, 0, .7); }}
/* the modules: plates in a row; the open one is lit */
{D} .main-tab-row {{ margin: 0 0 16px; padding: 0; gap: 14px; justify-content: center; flex-wrap: wrap; background: none; border: 0; }}
{D} .main-tab-row .tab-btn {{ margin: 0; padding: 12px 22px 11px; border: 1px solid transparent; border-image: {IMG('tab')} 56 fill / 28px / 14px stretch; background: none; font: 600 1.02rem/1.2 var(--font-heading); letter-spacing: .01em; color: var(--ink); text-shadow: none; animation: none; box-shadow: none; }}
{D} .main-tab-row .tab-btn:hover {{ filter: brightness(1.12); color: var(--ink); }}
{D} .main-tab-row .tab-btn-active, {D} .main-tab-row .tab-btn-active:hover {{ border-image-source: {IMG('tab-cy')}; background: none; color: #00272c; filter: none; }}
/* the shaded niche a module's slabs hang in */
{D} > .tab-panel {{ background: rgba(52, 58, 60, .34); box-shadow: 0 0 0 10px rgba(52, 58, 60, .34); }}
{D} .jr-stage-head {{ margin: 0 0 12px !important; padding: 15px 22px 9px 30px !important; min-height: 48px; {P("plate")} }}
{D} .jr-stage-head:has(+ .jr-pad-stack:not(.jr-pad-alt-on, .cm-nocmd) > .jr-pad-cmd) {{ margin-bottom: 0 !important; {P("plate-top")} }}
{D} .jr-pad-cmd {{ margin: 0 0 12px !important; padding: 8px 22px 14px !important; {P("plate-end")} }}
{D} :is(#roster-panel, #journal-panel) > .panel-toolbar {{ margin-bottom: 12px; padding: 18px 24px 14px 30px; {P("plate")} }}
{D} :is(.cm-sel, .sg-sel) {{ font-family: var(--font-heading); font-weight: 500; color: #1f2527; }}
{D} :is(.cm-sel, .sg-sel).on {{ font-weight: 700; color: var(--ink); border-bottom: 2px solid var(--cyan) !important; box-shadow: 0 6px 8px -6px var(--cyan); }}
/* the index and the information */
{D} .jr-pad-screen:has(> .jr-pad-list) {{ gap: 12px; border: 0 !important; background: none !important; overflow: visible !important; }}
{D} .jr-pad-screen > .jr-pad-list {{ border: 1px solid transparent !important; border-image: var(--cy-sheet) 30 / 30px !important; border-radius: 0 !important; background: linear-gradient(rgba(238, 241, 241, .62), rgba(226, 230, 230, .46)), {WEAR}, #dfe3e3 !important; background-clip: border-box !important; background-origin: border-box !important; overflow: clip !important; clip-path: {CUT}; }}
{D} {DET}, {D} {LONE} {{ min-width: 0; align-self: stretch; border: 1px solid transparent !important; border-image: var(--cy-sheet) 30 / 30px !important; border-radius: 0 !important; background: linear-gradient(rgba(251, 252, 252, .84), rgba(243, 246, 246, .68)), {WEAR}, #f1f3f3 !important; background-clip: border-box !important; background-origin: border-box !important; overflow: clip !important; clip-path: {CUT}; }}
{D} .sg-bare > .sg-pad > .jr-pad-stack > .sg-screen {{ border: 0 !important; }}
{D} :is(.jr-pad-listhead, .jr-pad-dethead) {{ min-height: 46px; padding: 10px 18px 12px 30px; font-family: var(--font-heading); background: linear-gradient(rgba(214, 219, 220, .72), rgba(188, 194, 196, .78)), {WEAR} !important; border-bottom: 0 !important; }}
{D} .jr-pad-listhead {{ box-shadow: inset 0 -1px 0 {SOFT}; }}
{D} .jr-pad-dethead {{ box-shadow: inset 0 -2px 0 var(--cyan), inset 0 -14px 12px -10px rgba(0, 196, 207, .28); }}
{D} :is(.jr-pad-ctl, .jr-sf) {{ margin-top: 12px; {P("plate-plain")} }}
{D} .jr-pad-ctl {{ padding-left: 26px; padding-right: 26px; padding-bottom: 16px; }}
{D} .jr-stage-foot {{ margin-top: 10px; padding: 7px 16px; background: var(--cy-bars) 18px 50% no-repeat, linear-gradient(rgba(214, 219, 220, .6), rgba(196, 202, 203, .7)), {WEAR}; clip-path: polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%); }}
{D} .jr-stage-foot .jr-pad-bar.on i {{ background: var(--cyan); box-shadow: 0 0 7px var(--cyan); }}
{D} .jr-pad-cat {{ background: linear-gradient(#d3d8d9, #c8cecf) !important; }}
/* the selected item: a tube on its edge lights the plate */
{D} .cmq-entry.on {{ border-left: 3px solid var(--cyan) !important; background: linear-gradient(90deg, #c9f1f6, #eefbfc 40%, #f8fefe) !important; box-shadow: none !important; }}
{D} .jr-pad-row.on:not(.cmq-entry > *) {{ background: linear-gradient(90deg, #c9f1f6, #eefbfc 40%, #f8fefe) !important; box-shadow: inset 3px 0 0 var(--cyan) !important; }}
/* section colors: plain steel; the Bridge orange. Numbers on small plates with cut corners */
{D} :is(.pcp-sec, .cmq-pq, .pg-quad, .cmq-tab, .cmq-tabpanel):not(#ggo-none) {{ --sc: #4a585e; --qc: #4a585e; --cmq-edge: #4a585e; }}
{D} :is(.pcp-sec-bridge, .pg-q-none):not(#ggo-none):not(#ggo-none) {{ --sc: var(--green); --qc: var(--green); --cmq-edge: var(--green); }}
{D} :is(.pcp-sechead, .pg-quadhead, .pres-section > .pres-section-head) {{ background: linear-gradient(#e6eaea, #d8dddd) !important; }}
{D} :is(.pcp-secnum, .cmq-qnum, .pg-quadnum, .cm-calnum) {{ border-radius: 0; clip-path: polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px); font-family: var(--font-heading); }}
/* settings and tables outside a screen */
{D} .attendance-settings:not(.jr-pad-screen *) {{ margin-top: 12px; padding: 12px 24px 12px; {P("plate-plain")} }}
{D} .attendance-settings:not(.jr-pad-screen *) .attendance-settings-header {{ background: none !important; margin-bottom: 0; }}
{D} .attendance-settings-header {{ border-radius: 0; }}
{D} #roster-panel > .roster-table {{ background: var(--card); outline: 1px solid {LINE}; }}
{D} #journal-panel .jr-book {{ clip-path: {CUT}; }}
{T} :is(.attendance-table, .roster-table) thead th {{ font-family: var(--font-heading); letter-spacing: .03em; background-image: linear-gradient(rgba(255, 255, 255, .35), rgba(255, 255, 255, 0)) !important; }}
/* Global Settings */
{T} #settings-section .settings-block {{ border-color: var(--edge); }}
{T} .theme-item-active, {T} .theme-item-active * {{ color: var(--marker) !important; }}
{T} #help-nav button.on {{ background: linear-gradient(90deg, #c9f1f6, #eefbfc); box-shadow: inset 3px 0 0 var(--cyan); }}
{T} #help-nav button:hover:not(.on) {{ background: rgba(0, 196, 207, .16); }}

@media (max-width: 760px) {{
  {D} .main-tab-row {{ gap: 5px; }}
  {D} .main-tab-row .tab-btn {{ padding: 12px 14px 11px; font-size: .9rem; }}
  {T} #course-detail-title {{ font-size: 1.4rem; }} {T} #back-to-courses-btn {{ position: static; }}
}}
@media (max-width: 620px) {{ /* a phone: the index above the information */
  {D} .jr-pad-screen:has(> .jr-pad-list) {{ grid-template-columns: minmax(0, 1fr) !important; height: auto !important; }}
  {D} .jr-pad-screen > .jr-pad-list {{ max-height: 320px !important; }}
  {D} .jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail {{ position: static; min-height: 300px; }}
}}
@media print {{ {T} body::before {{ display: none; }} }}
'''
css = css.replace(f"{T} body:has(> .wrap) {{ position: relative; }}\n", "").replace(f"{T} .cy-rail {{ position: fixed; inset: 0; z-index: 0; pointer-events: none; }}\n", "").replace("{T} body:has", "{T} body:has")
open("css/cyber.css", "w").write(css)
print(len(css))
