"""Ícone do app (v2) com fundo uniforme: recorta a engrenagem e o arco amarelo do emblema oficial
(sem redesenhar) e tira os brilhos roxos e as bordas do retângulo da arte, que no tamanho pequeno
deixavam o ícone com aparência estranha. Os ícones anteriores ficam em brand/fonte/icones-v2-anteriores/.
Uso: python3 scripts/marca/gerar-icone-v2-limpo.py"""
from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np

R = Path(__file__).resolve().parents[2]
BG = (11, 4, 20)  # #0B0414, fundo escuro da identidade v2
e = Image.open(R / "brand/fonte/v2-ampliado/emblema-x4.png").convert("RGB")
a = np.array(e).astype(int); H, W = a.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
Rc, Gc, Bc = a[..., 0], a[..., 1], a[..., 2]
lum = (Rc + Gc + Bc) / 3
circ = ((xx - 820) ** 2 + (yy - 736) ** 2) <= 722 ** 2          # engrenagem
yellow = (Rc > 140) & (Gc > 100) & (Bc < 110) & ((Rc - Bc) > 90) & (xx < 1640)  # arco amarelo
grey = (abs(Rc - Gc) < 40) & (abs(Gc - Bc) < 50) & (lum > 70)
bottom = (yy > 1395) & ~grey                                     # faixa roxa de baixo da arte
mask = Image.fromarray((((circ & ~bottom) | yellow) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
art = Image.composite(e, Image.new("RGB", e.size, BG), mask)
ys, xs = np.where(np.array(mask) > 20); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
crop = art.crop((x0, y0, x1 + 1, y1 + 1))

def icon(size, scale):
    s = round(size * scale); k = s / max(crop.size)
    im = crop.resize((round(crop.width * k), round(crop.height * k)), Image.LANCZOS)
    out = Image.new("RGB", (size, size), BG); out.paste(im, ((size - im.width) // 2, (size - im.height) // 2))
    return out

out = {
    R / "public/icons/v2/icon-192.png": icon(192, 0.9),
    R / "public/icons/v2/icon-512.png": icon(512, 0.9),
    R / "public/icons/v2/maskable-512.png": icon(512, 0.72),
    R / "public/icons/v2/apple-touch-icon.png": icon(180, 0.88),
    R / "app/apple-icon.png": icon(180, 0.88),
}
for p, im in out.items():
    im.save(p, optimize=True); print(p.relative_to(R), im.size)
# Ícone da aba do navegador (favicon): símbolo simplificado, fundo transparente, nítido em 16-48 px.
sim = Image.open(R / "public/brand/torq-ai-simbolo.png").convert("RGBA")
sim = sim.crop(sim.getbbox())
def fav(size):
    k = size / max(sim.size); im = sim.resize((round(sim.width * k), round(sim.height * k)), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0)); out.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return out
fav(256).save(R / "app/icon.png", optimize=True); print("app/icon.png")
fav(256).save(R / "app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)]); print("app/favicon.ico")
