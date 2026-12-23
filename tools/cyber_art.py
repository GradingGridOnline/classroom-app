"""Draws the Cyberpunk background: img/cyber-left.svg and img/cyber-right.svg. Flat graphics only, no place or room:
cut slabs, a wireframe ring, oversized characters sliced by glitches, halftone, small print and two neon lines.
Each half hangs on its own side of the window (css/cyber.css), so nothing important is cropped.
Run from the repo root: python3 tools/cyber_art.py   (needs fontTools, Noto Sans CJK Black and Tektur)"""
import math, random, sys, glob, os
from fontTools.ttLib import TTFont, TTCollection
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
R = random.Random(7); P, C = "#ff2e63", "#1fe0ee"; W, H = 960, 1200
CJK = TTCollection("/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc").fonts[0]
LAT = TTFont((glob.glob(os.path.expanduser("~/.fonts/*ektur*")) + ["Tektur.ttf"])[0])
def text(font, s, x, y, size, attr):
    gs, cm, k = font.getGlyphSet(), font.getBestCmap(), size / font["head"].unitsPerEm; d = ""
    for ch in s:
        g = cm.get(ord(ch)); 
        if not g: x += size * .3; continue
        p = SVGPathPen(gs, ntos=lambda v: f"{v:.0f}"); gs[g].draw(TransformPen(p, (k, 0, 0, -k, x, y))); d += p.getCommands(); x += gs[g].width * k
    return f"<path d='{d}' {attr}/>"
S = [(0,0),(1.5,0),(1.5,.35),(2.3,1.15),(2.7,1.15),(4,2.45),(4,3.3),(3,3.3),(1.7,2),(1.35,2),(0,.65)]
def slab(x, y, k, attr, m=1): return f"<polygon points='{' '.join(f'{x+m*a*k:.0f},{y+b*k:.0f}' for a, b in S)}' {attr}/>"
def neon(d, c, w=5): # light built from stacked strokes, so no filters are needed
    return f"<g fill='none' stroke-linecap='round' stroke-linejoin='round'>" + "".join(f"<path d='{d}' stroke='{c}' stroke-opacity='{o}' stroke-width='{w+b}'/>" for b, o in ((70,.025),(54,.03),(40,.04),(29,.06),(20,.09),(12,.16),(6,.4),(2,.9))) + f"<path d='{d}' stroke='#fff' stroke-opacity='.92' stroke-width='{w*.55:.1f}'/></g>"
N = 0
def glitch(body, cuts, y0, y1): # body, sliced into bands; some bands slide sideways with a pink and a cyan ghost
    global N; N += 1; out = f"<defs><g id='g{N}'>{body}</g>"; use = ""; ys = [y0] + [c[0] for c in cuts for _ in (0,)] ; prev = y0
    bands = []
    for y, h, dx in cuts: bands += [(prev, y, 0), (y, y+h, dx)]; prev = y+h
    bands.append((prev, y1, 0))
    for i, (a, b, dx) in enumerate(bands):
        out += f"<clipPath id='c{N}_{i}'><rect x='-600' y='{a}' width='2200' height='{b-a+1}'/></clipPath>" + (f"<clipPath id='d{N}_{i}'><rect x='-600' y='{a+1.5}' width='2200' height='{b-a-3}'/></clipPath>" if dx else "")
        gh = f"<g clip-path='url(#d{N}_{i})'><use href='#g{N}' x='{dx-9}' style='color:{P}'/><use href='#g{N}' x='{dx+9}' style='color:{C}'/></g>" if dx else ""
        use += f"<g clip-path='url(#c{N}_{i})'>{gh}<use href='#g{N}' x='{dx}' style='color:#f4f4f4'/></g>"
    return out + "</defs>" + use
def crosses(): return "<path stroke='#4a4a4a' stroke-width='1.3' d='" + "".join(f"M{x-13} {y}h26M{x} {y-13}v26" for x in range(80, W, 160) for y in range(60, H, 160)) + "'/>"
def dots(x, y, nx, ny, s, f, col="#f4f4f4"): return f"<g fill='{col}'>" + "".join(f"<circle cx='{x+i*s+(j%2)*s/2:.0f}' cy='{y+j*s*.87:.0f}' r='{r:.1f}'/>" for i in range(nx) for j in range(ny) if (r := s*.5*f(i/nx, j/ny)) > .7) + "</g>"
def bars(x, y, h, n, col="#f4f4f4"):
    o = ""
    for _ in range(n): w = R.choice((2,2,3,5,9)); o += f"M{x} {y}h{w}v{h}h-{w}z"; x += w + R.choice((2,3,5))
    return f"<path d='{o}' fill='{col}'/>"
def ring(cx, cy, a, b, tilt, rot, col): # a wireframe torus
    o = ""; cr, sr, ct, st = math.cos(rot), math.sin(rot), math.cos(tilt), math.sin(tilt)
    def pt(u, v):
        x, y, z = (a+b*math.cos(v))*math.cos(u), (a+b*math.cos(v))*math.sin(u), b*math.sin(v); y, z = y*ct-z*st, y*st+z*ct; k = 1500/(1500+z); x, y = x*k, y*k; return f"{cx+x*cr-y*sr:.0f} {cy+x*sr+y*cr:.0f}"
    T = 2*math.pi
    for i in range(44): o += "M" + "L".join(pt(T*i/44, T*j/14) for j in range(15))
    for j in range(14): o += "M" + "L".join(pt(T*i/66, T*j/14) for i in range(67))
    return f"<path d='{o}' fill='none' stroke='{col}' stroke-width='1.1'/>"
def hatch(x, y, w, h, s=16, col="#f4f4f4"): return f"<g fill='{col}'>" + "".join(f"<path d='M{x} {y+i*s+w*.7:.0f}l{w} -{w*.7:.0f}v{s*.5}l-{w} {w*.7:.0f}z'/>" for i in range(int(h/s))) + "</g>"
def save(n, body): open(f"img/{n}.svg", "w").write(f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {W} {H}' width='{W}' height='{H}'>{body}</svg>"); print(n, os.path.getsize(f"img/{n}.svg"))
cur = "fill='currentColor'"
save("cyber-left", crosses()
  + slab(-330, -60, 300, "fill='#151515'") + slab(150, 330, 170, "fill='none' stroke='#5c5c5c' stroke-width='1.4'")
  + dots(300, 20, 34, 20, 17, lambda i, j: .62*max(0, 1-abs(i-.45)*2.1)*max(0, 1-j*1.05), "#3b3b3b")
  + glitch(slab(-215, 215, 132, cur), ((300, 22, 46), (392, 9, -30), (455, 34, 24), (610, 14, 58)), 0, 700)
  + glitch(text(CJK, "学", -96, 1200, 430, cur), ((880, 26, 40), (965, 10, -34), (1048, 40, 26), (1130, 12, -44)), 780, 1300)
  + neon("M-20 128L150 298H214L520 604", P)
  + bars(60, 722, 26, 13) + text(LAT, "GGO/04", 60, 712, 19, "fill='#f4f4f4'") + hatch(24, 690, 16, 100) + "".join(f"<rect x='{60+i*22}' y='774' width='9' height='13' fill='#f4f4f4'/>" for i in range(8)))
save("cyber-right", crosses()
  + ring(700, 250, 330, 120, 1.05, -.42, "#5a5a5a") + slab(1300, 380, 300, "fill='#151515'", -1) + slab(700, 640, 170, "fill='none' stroke='#5c5c5c' stroke-width='1.4'", -1)
  + glitch(text(CJK, "級", 640, 700, 430, cur), ((352, 14, -38), (430, 34, 28), (520, 10, -52), (598, 28, 36)), 280, 780)
  + glitch(slab(1150, 800, 118, cur, -1), ((880, 24, -44), (965, 10, 30), (1040, 34, -24)), 760, 1230)
  + dots(300, 800, 24, 24, 17, lambda i, j: .75*max(0, 1-abs(i-.5)*2)*j, "#4a4a4a")
  + neon("M980 742H884L800 826V906L560 1146", C) + neon("M980 196L894 282V330", C, 3)
  + bars(420, 700, 26, 17) + text(LAT, "NO SIGNAL LOST", 420, 690, 17, "fill='#f4f4f4'") + hatch(612, 380, 16, 150) + "".join(f"<rect x='{420+i*22}' y='745' width='9' height='13' fill='#f4f4f4'/>" for i in range(9)))
