"""Gera os derivados da identidade v2 (ícones, PDF, e-mail, compartilhamento, splash) a partir dos
recortes ampliados em brand/fonte/v2-ampliado/. Não substitui nenhum arquivo da marca original:
os novos arquivos levam "v2" no nome. Uso: python3 scripts/marca/gerar-v2-derivados.py"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

R = Path(__file__).resolve().parents[2]
SRC = R / "brand" / "fonte" / "v2-ampliado"
BG = (11, 4, 20)  # #0B0414, fundo escuro da identidade v2
emblema = Image.open(SRC / "emblema-x4.png").convert("RGB")
marca = Image.open(SRC / "marca-x4.png").convert("RGB")

def on_bg(img, size, bg=BG):
    """Cola a imagem sobre o fundo com 'clarear' (o fundo escuro da arte some) e borda esmaecida."""
    canvas = Image.new("RGB", size, bg)
    x, y = (size[0] - img.width) // 2, (size[1] - img.height) // 2
    layer = Image.new("RGB", size, (0, 0, 0)); layer.paste(img, (x, y))
    # borda esmaecida só nos últimos 7% de cada lado (o "clarear" já some com o fundo escuro da arte)
    w, h = img.size; m = Image.new("L", img.size, 255); px = m.load(); bw, bh = max(1, int(w * 0.07)), max(1, int(h * 0.07))
    for yy in range(h):
        for xx in range(w):
            f = min(1, xx / bw, (w - 1 - xx) / bw, yy / bh, (h - 1 - yy) / bh)
            if f < 1: px[xx, yy] = int(255 * max(0, f))
    mask = Image.new("L", size, 0); mask.paste(m, (x, y))
    lit = ImageChops.lighter(canvas, layer)
    return Image.composite(lit, canvas, mask)

def horizontal(height, bg=BG, pad=0.12):
    eh = height; e = emblema.resize((round(emblema.width * eh / emblema.height), eh), Image.LANCZOS)
    mh = round(height * 0.42); m = marca.resize((round(marca.width * mh / marca.height), mh), Image.LANCZOS)
    gap = round(height * 0.06); W = e.width + gap + m.width; P = round(height * pad)
    out = Image.new("RGB", (W + 2 * P, height + 2 * P), bg)
    out.paste(on_bg(e, e.size, bg), (P, P))
    seg = on_bg(m, (m.width, m.height), bg); out.paste(seg, (P + e.width + gap, P + (height - mh) // 2))
    return out

def icon(size, scale, bg=BG):
    s = round(size * scale); e = emblema.resize((round(emblema.width * s / max(emblema.size)), round(emblema.height * s / max(emblema.size))), Image.LANCZOS)
    return on_bg(e, (size, size), bg)

out = {
    R / "public/icons/v2/icon-192.png": icon(192, 0.92),
    R / "public/icons/v2/icon-512.png": icon(512, 0.92),
    R / "public/icons/v2/maskable-512.png": icon(512, 0.72),
    R / "public/icons/v2/apple-touch-icon.png": icon(180, 0.9),
    R / "app/icon.png": icon(256, 0.94),
    R / "app/apple-icon.png": icon(180, 0.9),
    R / "lib/pdf/brand/torq-ai-v2-logo-pdf.png": horizontal(220, pad=0.0),
    R / "lib/pdf/brand/torq-ai-v2-simbolo-pdf.png": icon(240, 1.0),
    R / "lib/pdf/brand/torq-ai-v2-logo-og.png": horizontal(260, pad=0.0),
    R / "public/brand/v2/torq-ai-v2-logo-email.png": horizontal(150, pad=0.0),
    R / "public/brand/v2/torq-ai-v2-horizontal.png": horizontal(220, pad=0.0),
}
for p, im in out.items():
    p.parent.mkdir(parents=True, exist_ok=True); im.save(p, optimize=True); print(p.relative_to(R), im.size)
