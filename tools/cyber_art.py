"""Draws the Cyberpunk theme's surfaces: raw, weathered concrete with neon tubes and circuit lines set into it, a wet floor
and mist. Everything is a height map lit softly from the upper left; the tubes really light the concrete around them.
  img/cyber-wall.webp    the page background
  img/cyber-slab.webp    a tile of pale concrete (lists and reading sheets)
  img/cyber-plate.webp   a pale slab with two cut corners (stretched with border-image)
  img/cyber-tab*.webp, img/cyber-btn*.webp   the same in small: off, cyan, pink
Run from the repo root: python3 tools/cyber_art.py [seed]     (numpy, opencv, Pillow)"""
import cv2, numpy as np, sys
from PIL import Image
SEED = int(sys.argv[1]) if len(sys.argv) > 1 else 5
CYAN, PINK, CORAL = np.array((.05, .88, .92), np.float32), np.array((1., .13, .50), np.float32), np.array((1., .27, .16), np.float32)
def noise(R, h, w, cell, octs=5, sx=1.):
    o = np.zeros((h, w), np.float32); a, t = 1., 0.
    for i in range(octs): o += a*cv2.resize(R.random((int(h/cell*2**i)+3, int(w/(cell*sx)*2**i)+3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC); t += a; a *= .56
    return o/t
def G(m, s, sy=0): return cv2.GaussianBlur(m, (0, 0), sigmaX=s, sigmaY=sy)
def Q(p): return [np.int32(np.array(p, np.float64)*16)]
class Concrete:
    def __init__(s, w, h, seed, tone=.46, k=1.):
        s.w, s.h, s.k, s.tone, s.R = w, h, k, tone, np.random.default_rng(seed); z = lambda: np.zeros((h, w), np.float32); s.z, s.mul, s.run, s.e, s.edge = z(), np.ones((h, w), np.float32), z(), np.zeros((h, w, 3), np.float32), z(); s.core = z(); s.gloss = z()
    def m(s, p, w=0, closed=False):
        t = np.zeros((s.h, s.w), np.float32)
        if w: cv2.polylines(t, Q(p), closed, 1., max(1, int(w)), cv2.LINE_AA, 4)
        else: cv2.fillPoly(t, Q(p), 1., cv2.LINE_AA, 4)
        return t
    def block(s, p, dz, shade=1.): m = s.m(p); s.z += dz*m; s.mul *= 1+(shade-1)*m; s.edge = np.maximum(s.edge, s.m(p, 3, True)); [cv2.line(s.run, (int(a[0]), int(a[1])), (int(b[0]), int(b[1])), 1., 3) for a, b in zip(p, p[1:]+p[:1]) if abs(b[0]-a[0]) > abs(b[1]-a[1])]
    def seam(s, p, w=3): t = s.m(p, w); s.z -= 4*t; s.mul *= 1-.45*t; s.edge = np.maximum(s.edge, t*.6); [cv2.line(s.run, (int(a[0]), int(a[1])), (int(b[0]), int(b[1])), .8, 2) for a, b in zip(p, p[1:]) if abs(b[1]-a[1]) < 3]
    def tie(s, x, y, r=9): cv2.circle(s.z, (int(x), int(y)), r, float(s.z[int(y), int(x)]-9), -1); cv2.circle(s.mul, (int(x), int(y)), r, .5, -1, cv2.LINE_AA); cv2.circle(s.run, (int(x), int(y)+r), 3, 1., -1)
    def tube(s, p, c, w=12, bed=2.6, closed=False): # a neon tube lying in a channel cut into the concrete
        b = s.m(p, w*bed, closed); s.z += (np.minimum(s.z, s.z-15)-s.z)*(b > .5); s.mul *= 1-.55*b; s.edge = np.maximum(s.edge, np.clip(s.m(p, w*bed+4, closed)-b, 0, 1)); t = s.m(p, w, closed); s.e += t[..., None]*c; s.core += s.m(p, max(1, w*.55), closed); s.mul = s.mul*(1-t)+t
    def cable(s, p, w=7): # a slack black cable, with its shadow
        q = np.array(p, np.float64); t = np.linspace(0, 1, 50); k = np.linspace(0, 1, len(q)); f = [np.polyfit(k, q[:, i], len(q)-1) for i in (0, 1)]; c = np.stack([np.polyval(g, t) for g in f], 1); m = s.m(c, w); s.z = np.maximum(s.z, (s.z.max()*.55+10)*(m > .5)) if False else s.z+16*m; s.mul = s.mul*(1-m)+.20*m
    def gear(s, x, y, w, h, n, dz=9): # service panels bolted on: plates of different heights, vents, a few small lamps
        R = s.R
        for _ in range(n):
            a, b = R.uniform(22, 78), R.uniform(18, 92); u, v = x+R.uniform(0, max(1, w-a)), y+R.uniform(0, max(1, h-b)); c = min(a, b)*.18; s.block([(u+c, v), (u+a, v), (u+a, v+b-c), (u+a-c, v+b), (u, v+b), (u, v+c)], float(R.uniform(3, dz)), float(R.uniform(.62, 1.05)))
            if a > 38 and b > 40 and R.random() < .5:
                for i in range(int((b-18)//8)): g = s.m([(u+9, v+10+i*8), (u+a-9, v+10+i*8)], 3); s.z -= 5*g; s.mul *= 1-.55*g
        for _ in range(max(1, n//7)): u, v = x+R.uniform(6, w-22), y+R.uniform(6, h-14); c = (CYAN, CYAN, CORAL)[int(R.integers(0, 3))]; t = s.m([(u, v), (u+13, v), (u+13, v+5), (u, v+5)]); s.e += t[..., None]*c*.9; s.core += t*.35
    def column(s, side, c): # one of the two bare columns at the edges of the window, with a pair of long tubes
        W = s.w; X = (lambda x: x) if side < 0 else (lambda x: W-x); P = lambda q: [(X(x), y) for x, y in q]; box = lambda x, y, w, h: (x if side < 0 else W-x-w, y, w, h)
        m = s.m(P([(-20, -20), (262, -20), (262, 930), (330, 1000), (330, 1300), (-20, 1300)])); s.z *= 1-m; s.mul = s.mul*(1-m)+m; s.run *= 1-m; s.edge *= 1-m # it stands in front of the wall
        s.block(P([(-20, -20), (262, -20), (262, 930), (330, 1000), (330, 1300), (-20, 1300)]), 40, 1.10); s.block(P([(-20, 250), (118, 250), (134, 266), (134, 900), (118, 916), (-20, 916)]), 12, .92); s.block(P([(-20, 1090), (356, 1090), (372, 1106), (372, 1300), (-20, 1300)]), 18, .95)
        s.gear(*box(0, 20, 235, 215), 15); s.gear(*box(0, 270, 112, 620), 20); s.gear(*box(0, 1110, 340, 140), 18); s.gear(*box(222, 300, 34, 580), 8, 6)
        s.block(P([(146, 300), (214, 300), (214, 905), (146, 905)]), -20, .55)
        for x in (165, 195): s.tube(P([(x, 330), (x, 876)]), c, 9, 1.8)
        for y in range(350, 880, 62): m = s.m(P([(150, y), (210, y)]), 5); s.z += 14*m; s.mul = s.mul*(1-m)+.5*m; s.e *= (1-m)[..., None]; s.core *= 1-m
        s.tube(P([(78, 962), (190, 962), (262, 1034), (262, 1076)]), CYAN, 12)
    def traces(s, runs, c, w=4, lit=1.): # circuit lines: thin tubes with round ends
        for p in runs:
            g = s.m(p, w+5); s.z -= 3*g; s.mul *= 1-.35*g; t = s.m(p, w)
            for q in (p[0], p[-1]): cv2.circle(t, (int(q[0]*16), int(q[1]*16)), int(w*1.35*16), 1., -1, cv2.LINE_AA, 4)
            s.e += t[..., None]*c*lit*.9; s.core += s.m(p, max(1, w*.4))*lit*.8
            if lit < .3: s.mul = s.mul*(1-t)+1.75*t
    def finish(s, amb=.50, sun=.72, wet=.25, stain=1., glow=1.):
        R, h, w, k = s.R, s.h, s.w, s.k; big, mid, fin, grit = noise(R, h, w, 520*k, 5), noise(R, h, w, 120*k, 6), noise(R, h, w, 16*k, 4), R.random((h, w)).astype(np.float32)
        clus = np.clip((noise(R, h, w, 300*k, 4)-.44)*3.2, 0, 1); pit = np.clip((noise(R, h, w, 5*k, 2)+clus*.09-.895)*14, 0, 1)*.8; hole = np.clip((noise(R, h, w, 12*k, 2)+clus*.07-.925)*16, 0, 1); near = np.clip(G(s.edge, 4*k)*3, 0, 1)
        chip = np.clip((noise(R, h, w, 20*k, 5)+near*.24-.71)*14, 0, 1)*near
        z = G(s.z, .9*k)+big*10*k+mid*2.6*k+fin*.75*k+G(grit, .9)*.55-pit*1.1*k-hole*2.6*k-chip*2.4*k
        acc = np.zeros(w, np.float32); run = np.zeros((h, w), np.float32); src = s.run*(noise(R, h, w, 12*k, 2) > .52); f = 1-.0065/k
        for y in range(h): acc = acc*f+src[y]; run[y] = acc
        run = np.clip(G(run, 1.6*k, 5*k)*.40, 0, 1)*np.clip(noise(R, h, w, 110*k, 4, .22)*2.3-.62, 0, 1); damp = np.clip((big*.6+mid*.4-.50)*3.4, 0, 1); pale = np.clip((noise(R, h, w, 240*k, 6)-.54)*3, 0, 1)
        a = s.tone*s.mul*(1+(big-.5)*.66+(mid-.5)*.44+(fin-.5)*.22+(noise(R, h, w, 700*k, 3, .3)-.5)*.30+(grit-.5)*.07); a = a*(1-damp*.34*stain)*(1-run*.50*stain)*(1+pale*.13)*(1-pit*.34)*(1-hole*.45)*(1+chip*.10)
        c = a[..., None]*np.array((.985, 1.0, 1.0), np.float32); gx, gy = cv2.Sobel(z, cv2.CV_32F, 1, 0, ksize=3)/8, cv2.Sobel(z, cv2.CV_32F, 0, 1, ksize=3)/8; nn = 1/np.sqrt(1+gx*gx+gy*gy)
        l = np.array((-.46, -.66, .70)); l /= np.linalg.norm(l); dif = np.clip((-gx*l[0]-gy*l[1]+l[2])*nn, 0, 1); hv = l+(0, 0, 1); hv /= np.linalg.norm(hv); sp = np.clip((-gx*hv[0]-gy*hv[1]+hv[2])*nn, 0, 1)**26*wet*(.25+damp)
        occ = 1-np.clip(G(s.z, 10*k)-s.z, 0, 30)/30*.6-np.clip(G(s.z, 40*k)-s.z, 0, 30)/30*.28; shd = np.ones((h, w), np.float32)
        for d in (5, 10, 17, 26, 37): shd -= np.clip(cv2.warpAffine(G(s.z, 1+d*.2), np.float32([[1, 0, d*.62*k], [0, 1, d*k]]), (w, h), borderMode=cv2.BORDER_REPLICATE)-s.z-d*.7, 0, 8)/8*.135
        img = c*((amb*occ+sun*dif*1.35*shd))[..., None]+(sp*shd*.5)[..., None]
        if s.e.any():
            q = 4 if w > 600 else 1; sm = cv2.resize(s.e, (w//q, h//q), interpolation=cv2.INTER_AREA); K = k/q; far = sum(cv2.resize(G(sm, r*K), (w, h))*v for r, v in ((16, .9), (48, 1.5), (130, 2.3), (300, 2.2)))*glow; hot = cv2.resize(G(sm, 7*K), (w, h)); side = .55+.75*np.clip(nn*(1-.3*np.hypot(gx, gy)), 0, 1)
            img = img*(1-np.clip(far.max(2)*.22, 0, .3))[..., None]+far*(c+.035)*side[..., None]*2.1*occ[..., None]+hot*.30; t = np.clip(s.e.max(2), 0, 1)[..., None]; img = img*(1-t)+(s.e*.98+.02)*t; img += np.clip(G(s.core, 1.3*k), 0, 1)[..., None]*np.array((.80, .80, .80), np.float32)*t
        return np.maximum(img, 0)
def tone(img): return np.where(img > .78, .78+.22*np.tanh((img-.78)/.22), img)
def circuit(x, y, n, L, d, R, g=15): # a bundle of parallel lines that step up and down together
    o = []; a = L*.24; b = L*.50; c = L*.72
    for i in range(n): j = i*g; o.append([(x+R.uniform(0, .10)*L, y+j), (x+a+j*.42*d, y+j), (x+a+40+j*.42*d, y+j+40*d), (x+b-j*.42*d, y+j+40*d), (x+b+40-j*.42*d, y+j), (x+c, y+j), (x+c+26, y+j-26*d), (x+L-R.uniform(0, .16)*L, y+j-26*d)] if i % 3 != 2 else [(x+R.uniform(.02, .2)*L, y+j), (x+a+j*.42*d, y+j), (x+a+40+j*.42*d, y+j+40*d), (x+b*R.uniform(.80, .95)-j*.42*d, y+j+40*d)])
    return o
def tree(x, y, s, R, n=11): # an unlit etched circuit
    o = []
    for i in range(n): u = (i-(n-1)/2)*13*s; v = R.uniform(70, 230)*s; k = u*R.uniform(1.2, 2.6); o.append([(x+u, y), (x+u, y-v*.4), (x+u+k, y-v*.4-abs(k)), (x+u+k, y-v*.4-abs(k)-R.uniform(20, 90)*s)])
    return o
def wall(w=2400, h=1500, floor=1255):
    s = Concrete(w, h, SEED, .405); R = s.R
    for y in (330, 700, 1040): s.seam([(0, y), (w, y)])
    for x, a, b in ((520, 0, 330), (1200, 0, 330), (1880, 0, 330), (400, 330, 700), (1120, 330, 700), (1760, 330, 700), (700, 700, 1040), (1460, 700, 1040), (2060, 700, 1040), (360, 1040, h), (1200, 1040, h), (2000, 1040, h)): s.seam([(x, a), (x, b)]); [s.tie(x+dx, y) for dx in (-60, 60) for y in (a+70, b-70) if 8 < y < h-8]
    s.block([(620, -20), (1780, -20), (1780, 22), (1690, 112), (710, 112), (620, 22)], -26, .70); s.block([(820, 1060), (1580, 1060), (1660, 1140), (1660, h), (740, h), (740, 1140)], -22, .80)
    s.column(-1, PINK); s.column(1, CORAL)
    # neon
    s.tube([(470, -20), (470, 60), (300, 230), (300, 560), (420, 680), (420, 860)], CYAN); s.tube([(w-470, -20), (w-470, 60), (w-300, 230), (w-300, 560), (w-420, 680), (w-420, 860)], PINK)
    for q in ([(-10, 60), (190, 150), (420, 120), (640, -12)], [(-10, 120), (160, 236), (380, 170), (560, -12)]): s.cable(q); s.cable([(w-x, y+14) for x, y in q])
    s.traces(circuit(655, 26, 5, 520, 1, R, 14), CYAN); s.traces([[(w-x, y) for x, y in p] for p in circuit(655, 26, 5, 520, 1, R, 14)], PINK)
    s.traces(tree(1060, 1040+190, .8, R), CYAN, 3, .22); s.traces(tree(1380, 1040+190, .7, R), CYAN, 3, .22)
    im = s.finish(.46, .74, .30, 1., .56); im *= (1.10-.20*np.linspace(0, 1, h, dtype=np.float32))[:, None, None]
    # wet floor: the wall mirrored, rippled, over dark concrete
    n = h-floor; f = Concrete(w, n, SEED+4, .30); f.seam([(0, 90), (w, 90)], 2); [f.seam([(1200+(x-1200)*.8, 0), (1200+(x-1200)*1.35, n)], 2) for x in (150, 700, 1200, 1700, 2250)]; F = f.finish(.5, .55, .5); src = im[floor-n*2:floor][::-1]; src = cv2.resize(src, (w, n), interpolation=cv2.INTER_AREA); yy, xx = np.mgrid[0:n, 0:w].astype(np.float32); d = yy/n
    r = noise(f.R, n, w, 60, 4, 3.5)-.5; r2 = noise(f.R, n, w, 12, 3, 4)-.5; src = cv2.remap(src, xx+(r*50+r2*20)*(d+.15), yy+(r*40+r2*26)*(d+.1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); src = cv2.blur(src, (3, 13)); wetm = np.clip((noise(f.R, n, w, 260, 5, 2)-.40)*5, .30, 1)[..., None]; im[floor:] = F*(1-wetm*.55)+src*wetm*1.3; im[floor-3:floor+3] *= .55
    mist = np.clip(noise(R, h, w, 330, 6, 1.6)-.34, 0, 1)*2.3; yy = np.arange(h, dtype=np.float32); band = np.where(yy < floor, np.exp(-((yy-floor)/210)**2), np.exp(-((yy-floor)/60)**2))[:, None]; lum = cv2.resize(G(cv2.resize(im, (w//8, h//8), interpolation=cv2.INTER_AREA), 22), (w, h)); mi = np.clip(mist*band, 0, .8)[..., None]; im = im*(1-mi*.75)+(lum*1.0+.20)*mi*.75
    return np.clip(tone(im*1.08), 0, 1)
def slab(n=900):
    s = Concrete(n, n, SEED+7, .82, 1.3); [s.tie(x, y, 6) for x in (150, 600) for y in (190, 640)]; im = tone(s.finish(.62, .50, .03, .40)); im = im*.55+im.mean()*.45; 
    for ax in (1, 0): t = np.arange(n)/n; m = np.clip(np.minimum(t, 1-t)*6, 0, 1).astype(np.float32); m = m[None, :, None] if ax else m[:, None, None]; im = im*m+np.roll(im, n//2, ax)*(1-m)
    return np.clip(im, 0, 1)
def piece(w, h, cut, m, neon=None, tn=.80, tw=5, seed=0, bright=1., tint=0., calm=.5): # a cut slab at double size on a clear ground, with its shadow or its light around it
    s = Concrete(w, h, SEED+20+seed, tn, 1.5); e = 2; P = [(m+cut, m), (w-m, m), (w-m, h-m-cut), (w-m-cut, h-m), (m, h-m), (m, m+cut)]
    body = s.m(P); s.block(P, 9); s.mul[:] = np.where(body > .02, 1, 1)
    if neon is not None: i = tw*1.35; I = [(m+cut+i*.45, m+i), (w-m-i, m+i), (w-m-i, h-m-cut-i*.45), (w-m-cut-i*.45, h-m-i), (m+i, h-m-i), (m+i, m+cut+i*.45)]; s.tube(I, neon, tw, 2., True)
    im = s.finish(.60, .52, .03, .42, .16)*bright; mu = im[body > .9].mean(); im = tone(im*(1-calm)+mu*calm*1.06); hi = np.clip(body-cv2.warpAffine(body, np.float32([[1, 0, 2], [0, 1, 2]]), (w, h)), 0, 1)[..., None]; lo = np.clip(body-cv2.warpAffine(body, np.float32([[1, 0, -2], [0, 1, -2]]), (w, h)), 0, 1)[..., None]; im = im*(1-lo*(.42 if calm < .7 else .30))+hi*.20
    if tint: im = im*(1-tint)+(neon*.45+.55)*tint*np.clip(im.mean(2, keepdims=True)+.35, 0, 1)+0; 
    if neon is not None: t = np.clip(s.e.max(2), 0, 1)[..., None]; c = np.clip(G(s.core, 1.), 0, 1)[..., None]; im = im*(1-t)+(neon+(1-neon)*c*.85)*t
    if neon is None: sh = cv2.warpAffine(G(body, m*.38), np.float32([[1, 0, m*.08], [0, 1, m*.24]]), (w, h))*.42; al = body+(1-body)*sh; col = im*body[..., None]/np.maximum(al, 1e-3)[..., None]
    else: g = np.clip(G(s.m(P, 5, True), m*.36)*2.2, 0, 1)*.80; al = body+(1-body)*g; col = (im*body[..., None]+neon*((1-body)*g)[..., None])/np.maximum(al, 1e-3)[..., None]
    return np.dstack([col, al])
def save(im, name, q): Image.fromarray((np.clip(im, 0, 1)*255).astype(np.uint8)).save(f"img/{name}.webp", quality=q, method=6)
if __name__ == "__main__":
    save(wall(), "cyber-wall", 80); save(slab(), "cyber-slab", 70); pl = piece(1500, 300, 40, 20, calm=.58); save(pl, "cyber-plate", 74); save(pl[:-70], "cyber-plate-top", 74); save(pl[70:], "cyber-plate-end", 74)
    for i, (k, n) in enumerate((("", None), ("-cy", CYAN), ("-pk", PINK))): save(piece(420, 128, 24, 28, n, .80, 6, 3+i, 1., .30 if n is not None else 0, .62), "cyber-tab"+k, 80); save(piece(360, 104, 15, 20, n, .90, 4.4, 8+i, 1., .34 if n is not None else 0, .84), "cyber-btn"+k, 80)
