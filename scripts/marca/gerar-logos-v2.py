"""
Logotipos oficiais v2 (TORQ AI e TORQ AI HEAVY) com fundo transparente, a partir de
brand/fonte/torq-ai-logos-v2-original.png. O desenho não é alterado: só o fundo e os
brilhos da moldura são removidos e cada logo é recortado.
Uso: python3 scripts/marca/gerar-logos-v2.py
"""
import os
os.chdir(os.path.join(os.path.dirname(__file__), "..", ".."))
from PIL import Image
import numpy as np

src = np.array(Image.open("brand/fonte/torq-ai-logos-v2-original.png").convert("RGB")).astype(float)
BG = np.array([4, 0, 10], float)

def extract(box, center, radius, name, width, divider):
    x0, y0, x1, y1 = box
    a = src[y0:y1, x0:x1]
    H, W, _ = a.shape
    m = a.max(axis=2)
    alpha = np.clip((m - 45) / (140 - 45), 0, 1)
    yy, xx = np.mgrid[0:H, 0:W]
    r = np.hypot(xx - (center[0] - x0), yy - (center[1] - y0))
    alpha = np.where(r < radius, 1.0, alpha)          # interior escuro do círculo fica opaco
    # brilhos roxos do fundo (linha divisória e reflexos) fora do círculo
    purple = (a[..., 1] < 0.5 * a[..., 2]) & (a[..., 2] > 40)
    alpha = np.where(purple & (r > radius + 8), 0, alpha)
    a3 = alpha[..., None]
    col = np.where(a3 > 0.02, (a - BG * (1 - a3)) / np.maximum(a3, 0.02), a)
    rgba = np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)
    out = Image.fromarray(rgba, "RGBA")
    bbox = out.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox()
    crop = (max(0, bbox[0] - 4), max(0, bbox[1] - 4), min(W, bbox[2] + 4), min(H, bbox[3] + 4))
    out = out.crop(crop)
    h = round(out.size[1] * width / out.size[0])
    res = out.resize((width, h), Image.LANCZOS)
    res.save(f"public/brand/{name}.png", optimize=True)
    res.save(f"public/brand/{name}.webp", quality=90, method=6)
    print(name, res.size)
    # símbolo: tudo à esquerda do traço divisor amarelo (inclinado)
    full = np.array(out)
    ox, oy = x0 + crop[0], y0 + crop[1]
    (ya, xa), (yb, xb) = divider
    for yy_ in range(full.shape[0]):
        y = yy_ + oy
        xl = xa + (y - ya) * (xb - xa) / (yb - ya) - 7
        full[yy_, max(0, int(xl - ox)):, 3] = 0
    sym = Image.fromarray(full)
    sym = sym.crop(sym.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox())
    return sym

main = extract((395, 0, 1800, 340), (599, 167), 121, "torq-ai-logo-horizontal", 720, ((65, 832), (215, 784)))
heavy = extract((395, 348, 1790, 724), (611, 528), 128, "torq-ai-heavy-horizontal", 720, ((390, 862), (540, 818)))
for sym, name in ((main, "torq-ai-simbolo-oficial"), (heavy, "torq-ai-heavy-simbolo")):
    h = 240
    w = round(sym.size[0] * h / sym.size[1])
    sym.resize((w, h), Image.LANCZOS).save(f"public/brand/{name}.png", optimize=True)
    print(name, (w, h))



# Ícones do aplicativo, favicon e avatar do assistente a partir do símbolo novo (carro + caminhão)
ROXO_ESCURO = (36, 9, 63, 255)

def quadrado(img, lado, escala, fundo=None):
    tela = Image.new("RGBA", (lado, lado), fundo or (0, 0, 0, 0))
    w, h = img.size
    k = escala * lado / max(w, h)
    t = img.resize((round(w * k), round(h * k)), Image.LANCZOS)
    tela.alpha_composite(t, ((lado - t.width) // 2, (lado - t.height) // 2))
    return tela

simb = main
quadrado(simb, 1024, 1.0).save("public/brand/torq-ai-simbolo.png", optimize=True)
quadrado(simb, 128, 1.0).save("public/brand/torq-ai-simbolo-128.png", optimize=True)
quadrado(simb, 256, 1.0).save("app/icon.png", optimize=True)
quadrado(simb, 256, 1.0).save("app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
quadrado(simb, 180, 0.82, ROXO_ESCURO).convert("RGB").save("app/apple-icon.png", optimize=True)
quadrado(simb, 192, 0.96).save("public/icons/icon-192.png", optimize=True)
quadrado(simb, 512, 0.96).save("public/icons/icon-512.png", optimize=True)
quadrado(simb, 512, 0.66, ROXO_ESCURO).convert("RGB").save("public/icons/maskable-512.png", optimize=True)
quadrado(simb, 180, 0.82, ROXO_ESCURO).convert("RGB").save("public/icons/apple-touch-icon.png", optimize=True)
print("ícones gerados")
