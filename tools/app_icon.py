# The app icon (browser tab, Home Screen, Dock): two Gs, one inside the other, around a dot (G, G, O), on a faint grid.
# python3 tools/app_icon.py   (from the repo root; needs Playwright with Chrome)  ->  img/app-icon.svg, img/app-icon-180/192/512.png
import asyncio, math
from playwright.async_api import async_playwright
WHITE, TEAL, AMBER, C = "#f7f4ec", "#8fd6d2", "#f6b73c", 512
def pt(r, a): return f"{C + r*math.cos(math.radians(a)):.1f} {C - r*math.sin(math.radians(a)):.1f}"
def G(r, w, a, reach, c):  # ring of radius r and thickness w, open from the crossbar to a degrees; the crossbar reaches in to "reach" from the center
    return (f'<path d="M{pt(r, a)} A{r} {r} 0 1 0 {pt(r, 0)}" fill="none" stroke="{c}" stroke-width="{w}"/>'
            f'<rect x="{C + reach}" y="{C - w/2}" width="{r + w/2 - reach}" height="{w/2 + 1}" fill="{c}"/><rect x="{C + reach}" y="{C}" width="{r - reach}" height="{w/2}" fill="{c}"/>')
def icon(step=128):
    n = range(step//2, 1024, step)
    grid = '<g stroke="#bff0ee" stroke-opacity=".17" stroke-width="5">' + "".join(f'<path d="M{v} 0V1024M0 {v}H1024"/>' for v in n) + "</g>"
    return ('<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#175866"/><stop offset="1" stop-color="#0a2e37"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/>'
        + grid + G(350, 80, 40, 236, WHITE) + G(172, 68, 44, 92, TEAL) + f'<circle cx="{C}" cy="{C}" r="54" fill="{AMBER}"/>')
wrap = lambda b, px="": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" {px}>{b}</svg>'
async def main():
    open("img/app-icon.svg", "w").write(wrap(icon()))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for px in (180, 192, 512, 1024):
            pg = await b.new_page(viewport={"width": px, "height": px}); await pg.set_content("<style>body{margin:0}svg{display:block}</style>" + wrap(icon(), f'width="{px}" height="{px}"'))
            await pg.screenshot(path=f"img/app-icon-{px}.png" if px < 1024 else "/tmp/app-icon-1024.png"); await pg.close()
        await b.close()
if __name__ == "__main__": asyncio.run(main())
