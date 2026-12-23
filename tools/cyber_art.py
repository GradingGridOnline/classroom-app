"""Finishes the Cyberpunk theme's pictures. The light itself comes from two real 3D scenes, traced with Blender:
  python3 tools/cyber_scene.py /tmp/wall.exr 2000 44        the concrete wall with neon tubes (about 15 minutes)
  python3 tools/cyber_frame.py /tmp/frame.exr 1400 700 44 20   the steel frame (about 1 minute)
  python3 tools/cyber_art.py /tmp/wall.exr /tmp/frame.exr      this file: bloom, haze, film-like tones, cutting into parts
It writes img/cyber-wall.webp, cyber-wall-soft.webp (the wall out of focus: what you see through the glass),
cyber-smoke.webp (faint wisps for the glass) and cyber-frame*.webp (stretched with border-image).
Needs: pip install bpy OpenEXR opencv-python numpy Pillow. Run from the repo root."""
import sys, cv2, numpy as np, OpenEXR
from PIL import Image
def load(p): v = next(c.pixels for c in OpenEXR.File(p).channels().values() if c.pixels.ndim == 3); return v.astype(np.float32)
def save(im, name, q): Image.fromarray((np.clip(im, 0, 1)*255).astype(np.uint8)).save(f"img/{name}.webp", quality=q, method=6)
def noise(R, h, w, cell, octs=5, sx=1.):
    o = np.zeros((h, w), np.float32); a, t = 1., 0.
    for i in range(octs): o += a*cv2.resize(R.random((int(h/cell*2**i)+3, int(w/(cell*sx)*2**i)+3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC); t += a; a *= .56
    return o/t
def wall(p, ex=1.):
    im = load(p)[..., :3]; h, w = im.shape[:2]; k = w/2400
    G = lambda m, s: cv2.resize(cv2.GaussianBlur(cv2.resize(m, (w//4, h//4), interpolation=cv2.INTER_AREA), (0, 0), s*k/4), (w, h), interpolation=cv2.INTER_CUBIC)
    im = np.clip(im, 0, 60)*ex; b = np.minimum(im, 9); im = im+.030*G(b, 9)+.022*G(b, 36)+.030*G(b, 130)+.016*G(b, 330) # bloom, as in a lens
    R = np.random.default_rng(3); n = noise(R, h, w, 420*k, 6, 1.5); y = np.linspace(0, 1, h, dtype=np.float32)[:, None]; haze = (np.exp(-((y-.86)/.13)**2)*.62+.035)*np.clip(n*2.6-.80, 0, 1.1); im = im*(1-haze[..., None]*.35)+(G(b, 200)*.95+.014)*haze[..., None]
    im = im*2.3; l = im.max(2, keepdims=True); m = l*(1+l/26)/(1+l*.92); c = im/np.maximum(l, 1e-6)*m; t = np.clip((l-2.2)/16, 0, 1)**.7; o = np.clip(c*(1-t)+t*np.minimum(m+.06, 1), 0, 1)**(1/2.2); o = o*o*(3-2*o)*.42+o*.58 # colors turn white only where they are very bright
    xx, yy = np.meshgrid(np.linspace(-1, 1, w), np.linspace(-1, 1, h)); o = o*(1.03-.20*np.clip(np.hypot(xx*.8, yy*.9), 0, 1.3)**2.4)[..., None]; return np.clip(o+R.normal(0, .009, (h, w, 1))*(1-o*.6), 0, 1)
def smoke(n=1100):
    R = np.random.default_rng(36); q = noise(R, n, n, 420, 6, 1.5); yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); u, v = noise(R, n, n, 260, 4)-.5, noise(R, n, n, 260, 4)-.5
    q = cv2.remap(q, xx+u*260, yy+v*260, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); a = np.clip((q-.40)*2.4, 0, 1)**1.6*.14
    for ax in (1, 0): t = np.arange(n)/n; m = np.clip(np.minimum(t, 1-t)*5, 0, 1).astype(np.float32); m = m[None] if ax else m[:, None]; a = a*m+np.roll(a, n//2, ax)*(1-m)
    return np.dstack([np.full((n, n, 3), .86, np.float32), a])
def frame(p, tint=0., ex=2.2, t=20, cut=44, m=2):
    v = load(p); h, w = v.shape[:2]; a = np.clip(v[..., 3], 0, 1); c = v[..., :3]/np.maximum(a, 1e-3)[..., None]*ex; c = np.clip(c*(1+c/6)/(1+c), 0, 1)**(1/2.2)
    P = np.array([(m+cut, m), (w-m, m), (w-m, h-m-cut), (w-m-cut, h-m), (m, h-m), (m, m+cut)]); g = np.zeros((h*4, w*4), np.uint8); cv2.fillPoly(g, [np.int32(P*4)], 255); d = cv2.resize(cv2.distanceTransform(g, cv2.DIST_L2, 5)/4, (w, h), interpolation=cv2.INTER_AREA)
    ins = np.clip(d-t, 0, None); sh = (np.exp(-ins/7)*.50+np.exp(-ins/26)*.16)*(d > 1); ga = tint*(d > 1)+(1-tint)*sh # the frame shades the edge of the glass
    al = a+ga*(1-a); col = (c*a[..., None]+.045*(ga*(1-a))[..., None])/np.maximum(al, 1e-3)[..., None]; return np.dstack([col, al])
if __name__ == "__main__":
    w = wall(sys.argv[1]); save(w, "cyber-wall", 82); save(cv2.resize(cv2.GaussianBlur(w.astype(np.float32), (0, 0), 10*w.shape[1]/2400), (800, 500), interpolation=cv2.INTER_AREA), "cyber-wall-soft", 86); save(smoke(), "cyber-smoke", 60)
    save(frame(sys.argv[2]), "cyber-frame", 88); f = frame(sys.argv[2], .62); n = f.shape[0]//2; save(f, "cyber-frame-slab", 88); save(f[:n], "cyber-frame-top", 88); save(f[n:], "cyber-frame-end", 88)
