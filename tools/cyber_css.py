"""Writes css/cyber.css (the Cyberpunk theme). Glass edges and light tubes are small SVGs stretched with border-image;
they are generated here so that sizes and colors stay in one place. Run from the repo root: python3 tools/cyber_css.py"""
from urllib.parse import quote
C, P = "#19e3ee", "#ff3d92"            # the two lights: cyan, pink
def uri(w, h, body): return 'url("data:image/svg+xml,' + quote(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{body}</svg>', safe=" =:/,.()'-;<>") .replace('"', "'") + '")'
def pts(p): return " ".join(f"{x:g},{y:g}" for x, y in p)
def grad(i, *stops): return f"<linearGradient id='{i}' x1='0' y1='0' x2='.35' y2='1'>" + "".join(f"<stop offset='{o}' stop-color='{c}' stop-opacity='{a}'/>" for o, c, a in stops) + "</linearGradient>"
def cutp(m, W, S, cut): return [(cut+m, m), (W-m, m), (W-m, S-cut-m), (W-cut-m, S-m), (m, S-m), (m, cut+m)]
def halo(p, c, w): # a thin neon tube along an edge, with its glow
    q = f"points='{pts(p)}' fill='none' stroke-linejoin='round'"
    return "".join(f"<polygon {q} stroke='{c}' stroke-opacity='{a}' stroke-width='{b}'/>" for b, a in ((15, .06), (10.5, .10), (7, .17), (4.4, .34))) + f"<polygon {q} stroke='{c}' stroke-width='{w}'/><polygon {q} stroke='#fff' stroke-opacity='.8' stroke-width='{w*.38:.2f}'/>"
def glass(W, S, cut, m, tint, lit=None, body=.0, w=1.9): # a small pane: clear edge, a reflection in its upper half
    p = cutp(m, W, S, cut); q = cutp(m+1.6, W, S, cut-.6); o = "<defs>" + grad("f", (0, "#fff", .20+body), (.46, "#fff", .07+body), (.47, "#fff", .025+body), (1, "#fff", .08+body)) + grad("e", (0, "#fff", .78), (.5, "#fff", .22), (1, "#fff", .42)) + "</defs>"
    o += f"<polygon points='{pts(p)}' fill='#0c1012' fill-opacity='{tint}'/>" + (f"<polygon points='{pts(p)}' fill='{lit}' fill-opacity='.20'/>" if lit else "") + f"<polygon points='{pts(p)}' fill='url(#f)'/>"
    return uri(W, S, o + (halo(p, lit, w) if lit else f"<polygon points='{pts(p)}' fill='none' stroke='url(#e)' stroke-width='1.1'/><polygon points='{pts(q)}' fill='none' stroke='#fff' stroke-opacity='.07' stroke-width='1'/>"))
def pane(tl=True, br=True, top=True, bottom=True, tint=0., low=True, W=320, S=140): # a large screen: its edge, and the steel pins that hold it to the wall
    c = 22; y0, y1 = (1 if top else -5), (S-1 if bottom else S+5)
    p = ([(c, y0)] if tl else [(1, y0)]) + [(W-1, y0)] + ([(W-1, S-c), (W-c, y1)] if br else [(W-1, y1)]) + [(1, y1)] + ([(1, c)] if tl else [])
    o = "<defs>" + grad("e", (0, "#fff", .85), (.35, "#fff", .30), (.7, "#fff", .20), (1, "#fff", .55)) + "<radialGradient id='s' cx='.35' cy='.3' r='.9'><stop offset='0' stop-color='#eef2f3'/><stop offset='.5' stop-color='#8d979b'/><stop offset='1' stop-color='#2c3235'/></radialGradient></defs>"
    if tint: o += f"<polygon points='{pts(p)}' fill='#0d1113' fill-opacity='{tint}'/>"
    o += f"<polygon points='{pts(p)}' fill='none' stroke='#000' stroke-opacity='.55' stroke-width='3.4'/><polygon points='{pts(p)}' fill='none' stroke='url(#e)' stroke-width='1.3'/>"
    pin = lambda x, y: f"<circle cx='{x}' cy='{y+1.2}' r='4.4' fill='#000' fill-opacity='.5'/><circle cx='{x}' cy='{y}' r='3.7' fill='url(#s)'/>"
    return uri(W, S, o + (pin(W-12, 12) if top else "") + (pin(12, S-12) if bottom and low else ""))
V = {
 "btn": glass(44, 44, 9, 4.5, .34), "btn-wall": glass(44, 44, 9, 4.5, .78), "btn-over": glass(44, 44, 9, 4.5, .30, C, .05), "btn-on": glass(44, 44, 9, 4.5, .30, C, .08, 2.2), "btn-main": glass(44, 44, 9, 4.5, .30, P, .05, 2.2), "btn-main-over": glass(44, 44, 9, 4.5, .22, P, .18, 2.4),
 "tab": glass(96, 64, 14, 6, .64), "tab-over": glass(96, 64, 14, 6, .56, C, .02, 1.6), "tab-lit": glass(96, 64, 14, 6, .52, C, .10, 2.8),
 "pane": pane(low=False), "slab": pane(tint=.62), "slab-top": pane(br=False, bottom=False, tint=.62), "slab-end": pane(tl=False, top=False, tint=.62),
}
x = 0; bars = ""
for w, g in zip((2,1,3,1,1,4,2,1,1,3,1,2,4,1,2,1,3,1,1,2,4,1,2,3,1), (2,3,2,1,3,2,2,1,4,2,2,3,2,1,2,3,2,1,3,2,2,3,1,2,0)): bars += f"<rect x='{x}' width='{w}' height='13'/>"; x += w + g
V["bars"] = uri(x, 24, f"<g fill='#aeb8bc'>{bars}</g><path d='M0 18h{x-22}l6 5h16' stroke='#aeb8bc' fill='none'/><rect x='0' y='16' width='26' height='4' fill='{C}'/>")
T = 'html[data-theme="cyberpunk"]'; D = T + " #course-detail-section"
CUT = "polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px)"
SMOKE, BEHIND = 'url("../img/cyber-smoke.webp") 0 0 / 900px', 'url("../img/cyber-wall-soft.webp") center top / cover fixed no-repeat'
def smoked(a, b): return f"linear-gradient(168deg, rgba(255, 255, 255, .085), rgba(255, 255, 255, .02) 34%, rgba(255, 255, 255, 0) 34.2%), {SMOKE}, linear-gradient(rgba(15, 19, 21, {a}), rgba(11, 14, 16, {b})), {BEHIND}"
def B(n): # a screen without a clip (menus may hang out of it): the tint is in the frame, the blurred wall behind it
    t, b = n != "slab-end", n != "slab-top"
    return f"border: 1px solid transparent !important; border-image: var(--cy-{n}) {30 if t else 2} 30 {30 if b else 2} 30 fill / {'30px' if t else '1px'} 30px {'30px' if b else '1px'} 30px stretch !important; background: {SMOKE}, {BEHIND} !important; background-clip: border-box !important; border-radius: 0 !important;"
DET, LONE = ".jr-pad-screen:has(> .jr-pad-list) > .jr-pad-detail", ".jr-pad-screen:not(:has(> .jr-pad-list)):not(.sg-bare > .sg-pad > .jr-pad-stack > .sg-screen)"
NEON = lambda c: f"0 0 2px rgba(255, 255, 255, .55), 0 0 9px {c}, 0 0 20px {c}"
cy, pk = "rgba(25, 227, 238, .75)", "rgba(255, 61, 146, .8)"
css = f'''/* ===== Cyberpunk: screens of smoked glass on a concrete wall =====
   WRITTEN BY tools/cyber_css.py: change that file, not this one.
   Behind everything: a stained concrete wall with neon tubes (drawn by tools/cyber_art.py). In front of it: panes of
   smoked glass with cut corners, held by steel pins, with light lettering; buttons are small panes of clearer glass.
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
{T} :is(#back-to-courses-btn, #ggo-timer-btn, .header .btn):not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-wall) !important; }} /* these hang on the wall itself */
{T} :is(#back-to-courses-btn, #ggo-timer-btn, .header .btn):hover:not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-on) !important; }}
{T} :is(.jr-pad-back, .jr-pad-new):not(#ggo-none) {{ padding: 4px 11px; }}
{T} :is(.btn, .btn-ghost, .jr-pad-back, .jr-pad-new):not(:disabled):hover:not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-over) !important; color: #fff !important; }}
{T} .btn:is(.cmq-danger, .pad-danger, .pres-ds-del):not(#ggo-none):not(#ggo-nil) {{ color: var(--bad) !important; }}
{T} :is(.btn-primary, .session-present-btn):not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-main) !important; color: #fff !important; font-weight: 600; text-shadow: 0 0 7px {pk}, 0 0 15px {pk}, 0 1px 2px rgba(0, 0, 0, .6); }}
{T} .btn-primary:not(:disabled):hover:not(#ggo-none):not(#ggo-nil) {{ border-image-source: var(--cy-btn-main-over) !important; }}
/* a choice that is switched on is cyan, so that pink stays for actions */
{T} :is(.jr-pinpill.on, .btn-primary:is([aria-pressed="true"], [aria-checked="true"])):not(#ggo-none):not(#ggo-nil):not(#ggo-off) {{ border-image-source: var(--cy-btn-on) !important; color: #fff !important; text-shadow: 0 0 7px {cy}, 0 0 15px {cy}, 0 1px 2px rgba(0, 0, 0, .6); }}
{T} :is(.module-save, .sg-headr .btn-primary, #roster-panel > .panel-toolbar .btn-primary, #journal-panel .panel-toolbar .btn-primary):not(#ggo-none) {{ font-family: var(--font-heading); }}
{T} .cmq-warn {{ color: #ff8fbd !important; }}
{T} :is(input, select, textarea):focus {{ outline: none; border-color: var(--cyan) !important; box-shadow: 0 0 0 1px var(--cyan), 0 0 12px rgba(25, 227, 238, .5); }}

/* ---------- a course page ---------- */
{T} main.card {{ border: 1px solid transparent; border-image: var(--cy-pane) 30 / 30px; background: {smoked(.64, .71)} !important; background-origin: border-box !important; border-radius: 0; box-shadow: none; padding: 26px 24px 24px; }}
{T} main.card:not(:has(#course-detail-section:not([hidden]))) {{ clip-path: {CUT}; }}
{T} main.card:has(#course-detail-section:not([hidden])) {{ border-image: none !important; background: none !important; padding: 0 0 8px; }}
{D} > .section-header {{ margin-bottom: 8px !important; }}
{T} #course-detail-title {{ font: 700 2.1rem/1.15 var(--font-heading); letter-spacing: .04em; color: #f2ffff !important; text-shadow: 0 0 3px #fff, 0 0 9px var(--cyan), 0 0 22px var(--cyan), 0 0 46px rgba(25, 227, 238, .8), 0 2px 4px rgba(0, 0, 0, .7); }}
{D} .main-tab-row {{ margin: 0 0 16px; padding: 0; gap: 12px; justify-content: center; flex-wrap: wrap; background: none; border: 0; }}
{D} .main-tab-row .tab-btn {{ margin: 0; padding: 12px 22px 11px; border: 1px solid transparent; border-image: var(--cy-tab) 24 fill / 24px / 5px stretch; background: none; font: 600 1.04rem/1.2 var(--font-heading); letter-spacing: .02em; color: #eef4f5; text-shadow: 0 1px 2px rgba(0, 0, 0, .8); animation: none; box-shadow: none; }}
{D} .main-tab-row .tab-btn:hover {{ border-image-source: var(--cy-tab-over); color: #fff; }}
{D} .main-tab-row .tab-btn-active, {D} .main-tab-row .tab-btn-active:hover {{ border-image-source: var(--cy-tab-lit); background: none; color: #fff; text-shadow: {NEON(cy)}; }}
/* a module's screens */
{D} > .tab-panel {{ animation: none !important; background: none; }} /* the slide-in would shift the wall seen through the glass */
{D} .jr-stage-head {{ margin: 0 0 12px !important; padding: 15px 22px 9px 30px !important; min-height: 48px; {B("slab")} }}
{D} .jr-stage-head:has(+ .jr-pad-stack:not(.jr-pad-alt-on, .cm-nocmd) > .jr-pad-cmd) {{ margin-bottom: 0 !important; {B("slab-top")} }}
{D} .jr-pad-cmd {{ margin: 0 0 12px !important; padding: 8px 22px 14px !important; {B("slab-end")} }}
{D} :is(#roster-panel, #journal-panel) > .panel-toolbar {{ margin-bottom: 12px; padding: 18px 24px 14px 30px; {B("slab")} }}
{D} :is(.jr-pad-ctl, .jr-sf) {{ margin-top: 12px; {B("slab")} }}
{D} .jr-pad-ctl {{ padding-left: 26px; padding-right: 26px; padding-bottom: 16px; }}
{D} .attendance-settings:not(.jr-pad-screen *) {{ margin-top: 12px; padding: 12px 24px 12px; {B("slab")} }}
{D} .attendance-settings:not(.jr-pad-screen *) .attendance-settings-header:not(#ggo-none):not(#ggo-nil) {{ background: none !important; margin-bottom: 0; }}
{D} .attendance-settings-header {{ border-radius: 0; }}
{D} :is(.cm-sel, .sg-sel) {{ font-family: var(--font-heading); font-weight: 500; color: #d3dcdf; }}
{D} :is(.cm-sel, .sg-sel):hover {{ color: #fff; }}
{D} :is(.cm-sel, .sg-sel).on {{ font-weight: 600; color: #fff; border-bottom: 2px solid var(--cyan) !important; text-shadow: {NEON(cy)}; box-shadow: 0 7px 9px -6px var(--cyan); }}
{D} .jr-pad-screen:has(> .jr-pad-list) {{ gap: 12px; border: 0 !important; background: none !important; overflow: visible !important; }}
{D} .jr-pad-screen > .jr-pad-list, {D} {DET}, {D} {LONE} {{ min-width: 0; align-self: stretch; border: 1px solid transparent !important; border-image: var(--cy-pane) 30 / 30px !important; border-radius: 0 !important; background: {smoked(.63, .70)} !important; background-clip: border-box !important; background-origin: border-box !important; overflow: clip !important; clip-path: {CUT}; }}
{D} .sg-bare > .sg-pad > .jr-pad-stack > .sg-screen {{ border: 0 !important; }}
{D} :is(.jr-pad-listhead, .jr-pad-dethead) {{ min-height: 46px; padding: 10px 26px 12px 30px; font-family: var(--font-heading); color: #fff; background: linear-gradient(rgba(255, 255, 255, .13), rgba(255, 255, 255, .05)) !important; border-bottom: 0 !important; box-shadow: inset 0 -1px 0 rgba(255, 255, 255, .22); }}
{D} .jr-pad-dethead {{ text-shadow: 0 0 9px {cy}; box-shadow: inset 0 -2px 0 var(--cyan), inset 0 -16px 14px -12px rgba(25, 227, 238, .55); }}
{D} .jr-pad-cat {{ background: rgba(255, 255, 255, .10) !important; }}
{D} :is(.jr-pad-row, .cmq-entry, .unseated-item):not(.on) {{ background-color: transparent; }}
{D} .jr-stage-foot {{ margin-top: 10px; padding: 7px 16px; background: var(--cy-bars) 18px 50% no-repeat, linear-gradient(rgba(15, 19, 21, .62), rgba(11, 14, 16, .70)), {BEHIND}; box-shadow: inset 0 1px 0 rgba(255, 255, 255, .3); clip-path: polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%); }}
{D} .jr-stage-foot .jr-pad-bar.on i {{ background: var(--cyan); box-shadow: 0 0 9px 1px var(--cyan); }}
/* the selected item: lit from its edge */
{D} .cmq-entry.on {{ border-left: 3px solid var(--cyan) !important; background: linear-gradient(90deg, rgba(25, 227, 238, .36), rgba(25, 227, 238, .10) 55%, rgba(25, 227, 238, .05)) !important; box-shadow: none !important; }}
{D} .jr-pad-row.on:not(.cmq-entry > *) {{ background: linear-gradient(90deg, rgba(25, 227, 238, .36), rgba(25, 227, 238, .10) 55%, rgba(25, 227, 238, .05)) !important; box-shadow: inset 3px 0 0 var(--cyan) !important; }}
/* sections inside a screen: a slightly clearer glass; the Bridge pink, the others steel */
{D} :is(.pcp-sec, .cmq-pq, .pg-quad, .cmq-tab, .cmq-tabpanel):not(#ggo-none) {{ --sc: #9aa7ac; --qc: #9aa7ac; --cmq-edge: #9aa7ac; }}
{D} :is(.pcp-sec-bridge, .pg-q-none):not(#ggo-none):not(#ggo-none) {{ --sc: var(--hot); --qc: var(--hot); --cmq-edge: var(--hot); }}
{D} :is(.pcp-sec, .cmq-pq, .cmq-tabpanel, .pg-quad, .pres-section):not(#ggo-none) {{ background: rgba(255, 255, 255, .035) !important; }}
{D} :is(.pcp-sechead, .pg-quadhead, .pres-section > .pres-section-head) {{ background: linear-gradient(rgba(255, 255, 255, .15), rgba(255, 255, 255, .07)) !important; }}
{D} :is(.pg-stat, .dl-box, .bank-card) {{ background: rgba(255, 255, 255, .06) !important; }}
{D} :is(.pcp-secnum, .cmq-qnum, .pg-quadnum, .cm-calnum) {{ border-radius: 0; clip-path: polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px); font-family: var(--font-heading); color: #0c1012 !important; }}
/* tables: the name column stays solid, because the rest slides under it */
{D} #attendance-table tbody td.attendance-session-cell {{ background: rgba(255, 255, 255, .03); }}
{D} #attendance-table tbody td.attendance-session-cell:nth-child(2n + 7) {{ background: rgba(255, 255, 255, .055); }}
{T} :is(.attendance-table, .roster-table) thead th {{ font-family: var(--font-heading); letter-spacing: .03em; }}
{D} #roster-panel > .roster-table {{ border: 1px solid rgba(255, 255, 255, .4); background: {smoked(.64, .71)}; }}
{D} #roster-panel > .roster-table :is(tbody td, tfoot td) {{ background: none !important; }}
{D} #roster-panel > .roster-table thead th {{ background: rgba(255, 255, 255, .12) !important; }}
{D} #roster-panel > .roster-table tbody tr:nth-child(even) td {{ background: rgba(255, 255, 255, .05) !important; }}
/* the journal */
{D} #journal-panel .jr-book {{ background: {smoked(.64, .71)}; clip-path: {CUT}; }}
{D} #journal-panel :is(.jr-page, .jr-page-right) {{ background: none; }} {D} #journal-panel .jr-page-right {{ background: rgba(255, 255, 255, .04); }}
{D} #journal-panel :is(.jr-bulstrip, .jr-margin, .jr-turn) {{ background: linear-gradient(rgba(15, 19, 21, .62), rgba(11, 14, 16, .70)), {BEHIND}; border-color: rgba(255, 255, 255, .28) !important; }}
/* Courses, Global Settings, Help */
{T} #course-list > li:not(.course-dayhead) {{ background: rgba(255, 255, 255, .06) !important; }}
{T} #settings-section .settings-block {{ background: rgba(255, 255, 255, .045); border-color: rgba(255, 255, 255, .26); }}
{T} #settings-section .settings-block > h3 {{ background: rgba(255, 255, 255, .11) !important; }}
{T} .theme-item-active, {T} .theme-item-active * {{ color: var(--cyan) !important; }}
{T} #help-nav button.on {{ background: linear-gradient(90deg, rgba(25, 227, 238, .36), rgba(25, 227, 238, .08)); box-shadow: inset 3px 0 0 var(--cyan); }}
{T} #help-nav button:hover:not(.on) {{ background: rgba(25, 227, 238, .14); }}

@media (max-width: 760px) {{
  {D} .main-tab-row {{ gap: 5px; }}
  {D} .main-tab-row .tab-btn {{ padding: 11px 14px 10px; font-size: .9rem; }}
  {T} #course-detail-title {{ font-size: 1.4rem; }} {T} #back-to-courses-btn {{ position: static; }}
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
