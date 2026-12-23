"""Draws the Cyberpunk theme's surfaces: bright plating that has seen better days. Everything is built as a height map
and lit from the upper left, so seams, bolts and chips have real edges. No place, no pictures, no writing.
  img/cyber-hull.webp   the page background (plates, vents, open bays with bare struts and cables, light in the seams)
  img/cyber-rail.webp   the bare frame at the left and right edge of the window
  img/cyber-wear.webp   a see-through tile of scuffs and stains laid over the app's own plates
Run from the repo root: python3 tools/cyber_art.py [seed]     (numpy, opencv, Pillow)"""
import cv2, numpy as np, sys
from PIL import Image
SEED = int(sys.argv[1]) if len(sys.argv) > 1 else 11
CYAN, HOT = np.array((0, .86, .95), np.float32), np.array((1, .36, .10), np.float32)
def noise(R, h, w, cell, octs=5):
    o = np.zeros((h, w), np.float32); a = t = 1.; t = 0
    for i in range(octs):
        o += a*cv2.resize(R.random((int(h/cell*2**i)+3, int(w/cell*2**i)+3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC); t += a; a *= .55
    return o/t
class Sheet:
    def __init__(s, w, h, seed):
        s.w, s.h, s.R = w, h, np.random.default_rng(seed); s.z = np.zeros((h, w), np.float32); s.a = np.full((h, w), .30, np.float32); s.e = np.zeros((h, w, 3), np.float32); s.paint = np.zeros((h, w), np.float32); s.drip = np.zeros((h, w), np.float32)
    def poly(s, p, z, a, paint=1.):
        p = [np.int32(np.array(p)*16)]
        for m, v in ((s.z, z), (s.a, a), (s.paint, paint)):
            if v is not None: cv2.fillPoly(m, p, float(v), cv2.LINE_AA if m is not s.z else cv2.LINE_8, 4)
    def plate(s, x, y, w, h, c, z, a, paint=1.):
        c = [c]*4 if np.isscalar(c) else c
        s.poly([(x+c[0], y), (x+w-c[1], y), (x+w, y+c[1]), (x+w, y+h-c[2]), (x+w-c[2], y+h), (x+c[3], y+h), (x, y+h-c[3]), (x, y+c[0])], z, a, paint)
    def bolt(s, x, y, r=6):
        x, y = int(x), int(y); cv2.circle(s.z, (x, y), r+3, float(s.z[min(y, s.h-1), min(x, s.w-1)]-5), -1); cv2.circle(s.a, (x, y), r+3, .42, -1, cv2.LINE_AA); cv2.circle(s.z, (x, y), r, float(s.z[min(y, s.h-1), min(x, s.w-1)]+9), -1); cv2.circle(s.a, (x, y), r, .66, -1, cv2.LINE_AA); cv2.circle(s.paint, (x, y), r+2, 0., -1)
        t = s.R.uniform(0, 3.1); d = np.array((np.cos(t), np.sin(t)))*r*.7; cv2.line(s.a, tuple(np.int32((x, y)-d).tolist()), tuple(np.int32((x, y)+d).tolist()), .2, 2, cv2.LINE_AA); cv2.circle(s.drip, (x, y+r), 4, 1., -1)
    def strut(s, p, q, w, z=6, a=.62):
        for ww, zz, aa in ((w, z, a), (w*.42, z-4, a*.72)): cv2.line(s.z, tuple(map(int, p)), tuple(map(int, q)), float(zz), int(ww)); cv2.line(s.a, tuple(map(int, p)), tuple(map(int, q)), float(aa), int(ww), cv2.LINE_AA)
    def cable(s, pts, w, a, z=8):
        pts = np.array(pts, np.float64); t = np.linspace(0, 1, 60); k = np.linspace(0, 1, len(pts)); f = np.polyfit(k, pts, min(3, len(pts)-1)); c = np.stack([np.polyval(f[:, i], t) for i in (0, 1)], 1); q = [np.int32(c*16)]
        for ww, zz in ((w, z), (w*.6, z+4), (max(1, w*.25), z+6)): cv2.polylines(s.z, q, False, float(zz), int(ww), cv2.LINE_8, 4)
        cv2.polylines(s.a, q, False, float(a), int(w), cv2.LINE_AA, 4)
    def light(s, pts, col, w=5):
        q = [np.int32(np.array(pts)*16)]; m = np.zeros((s.h, s.w), np.float32); cv2.polylines(m, q, False, 1., w, cv2.LINE_AA, 4); s.e += m[..., None]*col*1.0; cv2.polylines(s.a, q, False, 1., max(2, w-2), cv2.LINE_AA, 4); s.e += (cv2.erode(m, np.ones((3, 3)))*.75)[..., None]
    def finish(s, wear=1.):
        R, h, w = s.R, s.h, s.w; z = cv2.GaussianBlur(s.z, (0, 0), 1.1) + noise(R, h, w, 90)*2.2 + noise(R, h, w, 7, 2)*.5
        gx, gy = cv2.Sobel(z, cv2.CV_32F, 1, 0, ksize=3)/8, cv2.Sobel(z, cv2.CV_32F, 0, 1, ksize=3)/8
        edge = np.clip(cv2.GaussianBlur(np.hypot(*(cv2.Sobel(s.z, cv2.CV_32F, *d, ksize=3) for d in ((1, 0), (0, 1)))), (0, 0), 5)/9, 0, 1)
        n1, n2 = noise(R, h, w, 60, 6), noise(R, h, w, 320, 5)
        chip = np.clip((n1 + edge*.17*wear + (n2-.5)*.35 - .715)*26, 0, 1)*s.paint; rim = np.clip(cv2.GaussianBlur(chip, (0, 0), 5)*1.6, 0, 1)-chip
        a = s.a*(1+(n2-.5)*.22+(n1-.5)*.12); a = a*(1-chip)+(.40+.16*(n1-.5))*chip
        scr = np.zeros((h, w), np.float32)
        for _ in range(int(w*h/9000*wear)):
            x, y, t, l = R.uniform(0, w), R.uniform(0, h), R.normal(.5, .5), R.exponential(50)+8; cv2.line(scr, (int(x), int(y)), (int(x+l*np.cos(t)), int(y+l*np.sin(t))), float(R.choice((-1, 1), p=(.6, .4))*R.uniform(.2, 1)), 1, cv2.LINE_AA)
        a += scr*.13*s.paint
        src = s.drip+chip*.10*(R.random((h, w)) > .5); st = np.zeros_like(src); acc = np.zeros(w, np.float32)
        for y in range(h): acc = acc*.988+src[y]; st[y] = acc
        st = np.clip(cv2.GaussianBlur(st, (0, 0), sigmaX=1.6, sigmaY=4)*.35, 0, 1)*np.clip(noise(R, h, w, 40, 3)*2.2-.6, 0, 1)*s.paint
        soot = np.clip((n2-.52)*3.2, 0, 1)*np.clip(n1*1.6-.4, 0, 1)*s.paint
        c = np.repeat(a[..., None], 3, 2)*np.array((.975, .995, 1.0), np.float32)
        for m, col, k in ((st, (.50, .36, .25), .60), (rim, (.62, .45, .32), .34), (soot, (.42, .43, .42), .38)): c = c*(1-(m*k)[..., None])+np.array(col, np.float32)*(m*k)[..., None]
        L = np.clip((-gx*-.55*-1 - gy*-.75*-1)*-1, -1, 1); nz = 1/np.sqrt(1+gx*gx+gy*gy); lam = np.clip((.86-(.55*gx+.75*gy)*-1*-1*.55)*nz+.14, .15, 1.5)
        ao = np.clip(1-np.clip(cv2.GaussianBlur(s.z, (0, 0), 14)-s.z, 0, 30)/30*.75, 0, 1)
        sh = np.clip(1-np.clip(cv2.warpAffine(cv2.GaussianBlur(s.z, (0, 0), 3), np.float32([[1, 0, 7], [0, 1, 10]]), (w, h))-s.z-4, 0, 16)/16*.45, 0, 1)
        img = c*(lam*ao*sh)[..., None]
        if s.e.any():
            sm = cv2.resize(s.e, (w//4, h//4), interpolation=cv2.INTER_AREA); g = sum(cv2.GaussianBlur(sm, (0, 0), q)*k for q, k in ((2, .9), (6, 1.5), (18, 2.2), (45, 2.4))); g = cv2.resize(g, (w, h)); ex = np.clip(g, 0, .85); img = img*(1-ex.max(2, keepdims=True)*.55)+ex*(.25+.75*c)*.95+s.e
        return np.clip(img, 0, 1)
def chamfers(R, m): return [float(R.choice((0, 0, m*.12, m*.2))) if m*.2 < 70 else float(R.choice((0, 26, 44))) for _ in range(4)]
def bay(s, x, y, w, h, col): # an opening: bare struts, cables, a light
    s.plate(x, y, w, h, 22, -14, .17, 0.); n = max(1, round(w/max(h, 1))) if w > h else max(1, round(h/max(w, 1)))
    for i in range(n):
        if w > h: a, b = x+w*i/n, x+w*(i+1)/n; s.strut((a, y+h), ((a+b)/2, y), 15, -2); s.strut(((a+b)/2, y), (b, y+h), 15, -2)
        else: a, b = y+h*i/n, y+h*(i+1)/n; s.strut((x, a), (x+w, (a+b)/2), 15, -2); s.strut((x+w, (a+b)/2), (x, b), 15, -2)
    for k in range(3):
        f = s.R.uniform(.25, .8)
        if w > h: s.cable([(x, y+h*f), (x+w*.33, y+h*s.R.uniform(.3, .95)), (x+w*.66, y+h*s.R.uniform(.3, .95)), (x+w, y+h*f)], s.R.choice((8, 11, 15)), s.R.choice((.22, .32, .5)))
        else: s.cable([(x+w*f, y), (x+w*s.R.uniform(.1, .9), y+h*.33), (x+w*s.R.uniform(.1, .9), y+h*.66), (x+w*f, y+h)], s.R.choice((8, 11, 15)), s.R.choice((.22, .32, .5)))
    m = 12; s.light([(x+22, y+h-m), (x+w-22, y+h-m)] if w > h else [(x+w-m, y+22), (x+w-m, y+h-22)], col, 6)
def pattern(s, x, y, w, h, kind, z, a):
    R = s.R
    if kind == "vent":
        n = int((h-60)//20)
        for i in range(n): s.plate(x+34, y+30+i*20, w-68, 9, 4, z-13, .24, 0.)
    elif kind == "mesh":
        r = 13
        for j in range(int((h-50)//(r*1.8))):
            for i in range(int((w-60)//(r*2.1))): cx, cy = x+36+i*r*2.1+(j % 2)*r*1.05, y+32+j*r*1.8; s.poly([(cx+r*.8*np.cos(t), cy+r*.8*np.sin(t)) for t in np.arange(6)*np.pi/3+np.pi/6], z-8, a*.62, .4)
    elif kind == "traces":
        for i in range(int(R.integers(4, 7))):
            yy = y+h*.2+i*15; xx = x+w*R.uniform(.45, .7); d = R.choice((-1, 1))*min(60, h*.25); p = [(x+20, yy), (xx, yy), (xx+abs(d), yy+d), (min(xx+abs(d)+w*.2, x+w-24), yy+d)]; q = [np.int32(np.array(p)*16)]; cv2.polylines(s.z, q, False, float(z-5), 4, cv2.LINE_8, 4); cv2.polylines(s.a, q, False, a*.66, 3, cv2.LINE_AA, 4); cv2.circle(s.a, tuple(map(int, p[-1])), 6, a*.5, -1, cv2.LINE_AA)
    elif kind == "inset": s.plate(x+30, y+30, w-60, h-60, 24, z-6, a*.93)
    elif kind == "step": k = min(w, h)*.24; s.poly([(x+w*.12, y+h*.2), (x+w*.12+k, y+h*.2), (x+w*.12+k*2, y+h*.2+k), (x+w*.12+k*3, y+h*.2+k), (x+w*.12+k*3.6, y+h*.2+k*1.6), (x+w*.12+k*3.6, y+h*.2+k*2.4), (x+w*.12+k*2.4, y+h*.2+k*2.4), (x+w*.12, y+h*.2+k*.5)], z-3, a*.80)
def hull(w=2400, h=1500):
    s = Sheet(w, h, SEED); R = s.R; boxes = []
    def split(x, y, bw, bh, d):
        if d == 0 or (bw < 330 and bh < 260) or (d < 3 and R.random() < .18): boxes.append((x, y, bw, bh)); return
        f = float(R.choice((.34, .42, .5, .6, .66)))
        if bw > bh*1.25: split(x, y, bw*f, bh, d-1); split(x+bw*f, y, bw*(1-f), bh, d-1)
        else: split(x, y, bw, bh*f, d-1); split(x, y+bh*f, bw, bh*(1-f), d-1)
    split(-20, -20, w+40, h+40, 6)
    for x, y, bw, bh in boxes:
        g = 5; x, y, bw, bh = x+g, y+g, bw-2*g, bh-2*g; z, a = float(R.uniform(2, 13)), float(R.uniform(.80, .93)); mid = abs(x+bw/2-w/2) < w*.2 and y < 330
        if not mid and max(bw, bh)/min(bw, bh) > 1.5 and min(bw, bh) > 110 and R.random() < .42: s.plate(x, y, bw, bh, 26, z, a); bay(s, x+22, y+22, bw-44, bh-44, CYAN if R.random() < .7 else HOT); 
        else:
            s.plate(x, y, bw, bh, chamfers(R, min(bw, bh)), z, a)
            if min(bw, bh) > 120: pattern(s, x, y, bw, bh, str(R.choice(("inset", "none") if mid else ("vent", "mesh", "traces", "inset", "step", "none", "none"))), z, a)
        if min(bw, bh) > 90:
            for bx, by in ((x+17, y+17), (x+bw-17, y+17), (x+17, y+bh-17), (x+bw-17, y+bh-17)):
                if 8 < bx < w-8 and 8 < by < h-8 and R.random() < .8: s.bolt(bx, by)
    return s.finish()
def rail(w=300, h=1500): # left edge of the window; mirrored for the right
    s = Sheet(w, h, SEED+3); s.plate(0, 0, w, h, 0, -14, .20, 0.)
    for y in range(-40, h, 170): s.strut((26, y), (150, y+85), 20, 0, .70); s.strut((150, y+85), (26, y+170), 20, 0, .70)
    for x, a in ((196, .30), (218, .52), (236, .26)): s.cable([(x, -20), (x+R0(s, 14), h*.35), (x+R0(s, 14), h*.7), (x, h+20)], 15, a, 2)
    s.plate(-10, -10, 34, h+20, 0, 10, .86); s.plate(148, -10, 30, h+20, 0, 10, .86); s.plate(258, -10, 60, h+20, 0, 14, .90)
    for y in range(45, h, 170): s.bolt(163, y+85, 7); s.bolt(12, y, 6); s.plate(186, y-14, 66, 26, 7, 12, .74); s.bolt(194, y-1, 3)
    for y0, y1, c in ((90, 610, CYAN), (690, 900, HOT), (980, 1410, CYAN)): s.plate(38, y0-26, 20, y1-y0+52, 6, 4, .30, 0.); s.light([(48, y0), (48, y1)], c, 7)
    im = s.finish(1.2); k = 34; sh = np.tile(np.linspace(.55, 0, k, dtype=np.float32)**1.5*1.3, (h, 1)) # the shadow it throws on the hull
    return np.hstack([np.dstack([im, np.ones((h, w), np.float32)]), np.dstack([np.zeros((h, k, 3), np.float32), sh])])
def R0(s, k): return float(s.R.uniform(-k, k))
def wear(n=900): # tileable, dark and light marks with alpha
    R = np.random.default_rng(SEED+9)
    def tile(a): # cross-fade with a half-shifted copy, one direction at a time
        k = n//2; t = np.arange(n)/n; m = np.clip(np.minimum(t, 1-t)*5, 0, 1).astype(np.float32); a = a*m+np.roll(a, k, 1)*(1-m); return a*m[:, None]+np.roll(a, k, 0)*(1-m[:, None])
    n1, n2 = tile(noise(R, n, n, 50, 6)), tile(noise(R, n, n, 260, 5)); a = np.clip((n2-.53)*1.6, 0, 1)*np.clip(n1*1.7-.5, 0, 1)*.30; chips = np.clip((n1+(n2-.5)*.5-.765)*30, 0, 1)*.50; s = np.zeros((n, n), np.float32)
    for _ in range(150):
        x, y, t, l = R.uniform(0, n), R.uniform(0, n), R.normal(.5, .6), R.exponential(46)+6; cv2.line(s, (int(x), int(y)), (int(x+l*np.cos(t)), int(y+l*np.sin(t))), float(R.uniform(.05, .28)), 1, cv2.LINE_AA)
    a = np.clip(np.maximum(np.maximum(a, chips), s), 0, 1); col = np.array((.30, .28, .26), np.float32); return np.dstack([np.broadcast_to(col, (n, n, 3)), a])
def save(im, name, q): Image.fromarray((np.clip(im, 0, 1)*255).astype(np.uint8)).save(f"img/{name}.webp", quality=q, method=6)
if __name__ == "__main__": save(hull(), "cyber-hull", 72); save(rail(), "cyber-rail", 78); save(wear(), "cyber-wear", 70)
