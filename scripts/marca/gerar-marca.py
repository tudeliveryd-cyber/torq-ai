"""
Gera todos os arquivos da marca TORQ AI a partir do logotipo oficial.

Uso:  python3 scripts/marca/gerar-marca.py
Fonte: brand/fonte/torq-ai-logo-original.png (arquivo oficial enviado pela marca)

O desenho do logotipo NÃO é alterado: o script só remove o esfumaçado em volta do selo
(fundo transparente), recorta, redimensiona e aplica fundos/sombras para cada uso.
Requer: pip install pillow numpy scipy opencv-python-headless
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "brand" / "fonte" / "torq-ai-logo-original.png"
PUB = ROOT / "public"
BRAND = PUB / "brand"
ICONS = PUB / "icons"
APP = ROOT / "app"
PDF = ROOT / "lib" / "pdf" / "brand"

ROXO = (138, 18, 214)      # #8A12D6
ROXO_ESCURO = (36, 9, 63)  # #24093F
GRAFITE = (23, 25, 29)     # #17191D


def recortar_selo(inteiro: bool = False) -> Image.Image:
    """Remove o esfumaçado escuro em volta do selo e devolve o selo com fundo transparente."""
    src = Image.open(SRC).convert("RGBA")
    im = np.array(src).astype(int)
    rgb, a = im[..., :3], im[..., 3]
    conteudo = (rgb.max(-1) > 70) & (a > 180)          # metal, textos, amarelo, roxo vivo
    fechado = nd.binary_closing(conteudo, iterations=5)
    lab, n = nd.label(fechado)
    tamanhos = nd.sum(fechado, lab, range(1, n + 1))
    grande = np.isin(lab, [i + 1 for i, s in enumerate(tamanhos) if s > 1500])
    buracos = nd.binary_fill_holes(grande) & ~grande

    H, W = grande.shape
    yy, xx = np.mgrid[:H, :W]
    cy, cx = 600, 632                                   # centro da engrenagem
    disco = (yy - cy) ** 2 + (xx - cx) ** 2 < 420 ** 2
    circulo_interno = (yy - cy) ** 2 + (xx - cx) ** 2 < 322 ** 2
    # faixa escura do texto "INTELIGÊNCIA AUTOMOTIVA" (faz parte do selo)
    by, r, x0, x1 = 779, 31, 262, 1050
    faixa = (((yy - by) ** 2 < r * r) & (xx >= x0) & (xx <= x1)) | ((xx - x0) ** 2 + (yy - by) ** 2 < r * r) | ((xx - x1) ** 2 + (yy - by) ** 2 < r * r)

    mascara = grande | (buracos & disco) | circulo_interno | faixa
    mascara = nd.binary_dilation(mascara, iterations=3)
    mascara = nd.binary_fill_holes(mascara) & (disco | faixa | nd.binary_dilation(grande, iterations=4))
    alfa = Image.fromarray((mascara * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.2))

    arr = np.array(src)
    arr[..., 3] = np.array(alfa)
    selo = Image.fromarray(arr)
    return selo if inteiro else selo.crop(selo.getbbox())


def simbolo_sem_texto() -> Image.Image:
    """
    Versão simplificada do símbolo: engrenagem + carro, sem "TORQ AI", sem slogan e sem o arco amarelo.
    Nada é desenhado: as partes da engrenagem cobertas pelo texto recebem os dentes visíveis da própria
    engrenagem (copiados e ajustados entre os vãos medidos) e o fundo roxo do círculo é completado a partir
    das bordas do próprio círculo. O carro e as cores são os originais.
    """
    full = np.array(recortar_selo(inteiro=True)).astype(np.float32)
    H, W = full.shape[:2]
    rgb = full[..., :3]
    yy, xx = np.mgrid[:H, :W]
    cx, cy = 632.0, 600.0
    r = np.hypot(xx - cx, yy - cy)
    th = (np.degrees(np.arctan2(cy - yy, xx - cx)) + 360) % 360

    amarelo = (rgb[..., 0] > 150) & (rgb[..., 1] > 100) & (rgb[..., 2] < 110) & (rgb[..., 0] - rgb[..., 2] > 90)
    quente = (rgb[..., 0] > 60) & (rgb[..., 0] > rgb[..., 2] + 30) & (rgb[..., 0] >= rgb[..., 1]) & (full[..., 3] > 40)
    arco = nd.binary_dilation(amarelo | quente, iterations=12)
    faixa_texto = (yy >= 562) & (yy <= 830)
    remover = faixa_texto | arco
    out = full.copy()

    def no_setor(a, lo, hi):
        lo %= 360
        hi %= 360
        return (a >= lo) & (a < hi) if lo < hi else (a >= lo) | (a < hi)

    # Engrenagem: 5 setores escondidos, entre vãos medidos, recebem um dente visível (ângulos em graus)
    setores = [(356, 35, 35, 70), (317, 356, 285, 317), (146, 181, 107, 146), (181, 216, 70, 107), (216, 251, 251, 285)]
    anel = (r >= 296) & (r < 480)
    refeito = np.zeros_like(anel)
    for d0, d1, s0, s1 in setores:
        m = anel & no_setor(th, d0, d1)
        refeito |= m
        ys, xs = np.where(m)
        rr = r[ys, xs]
        t = np.radians(s0 + ((th[ys, xs] - d0) % 360) * (s1 - s0) / ((d1 - d0) % 360))
        sx, sy = cx + rr * np.cos(t), cy - rr * np.sin(t)
        out[ys, xs] = np.stack([nd.map_coordinates(full[..., c], [sy, sx], order=1) for c in range(4)], -1)
    emendas = np.zeros_like(anel)
    for d0, d1, _, _ in setores:
        for ang in (d0, d1):
            dd = np.abs(((th - ang + 180) % 360) - 180)
            emendas |= anel & (dd * np.pi / 180 * np.maximum(r, 1) < 4)
    suave = np.stack([nd.gaussian_filter(out[..., c], 2.0) for c in range(4)], -1)
    out[emendas] = suave[emendas]
    out[r >= 470] = 0
    a = out[..., 3]
    out[..., 3] = np.where(nd.binary_dilation(refeito, iterations=3), nd.gaussian_filter(nd.median_filter(a, size=9), 0.8), a)
    escuro = (r >= 330) & (out[..., :3].mean(-1) < 70)
    out[..., 3] = np.where(r >= 330, out[..., 3] * (1 - nd.gaussian_filter(escuro.astype(np.float32), 1.0)), out[..., 3])

    # Borda roxa do círculo: continua ao longo do ângulo onde o texto passava
    rem_in = remover & (r < 300)
    rs = np.arange(240, 300, 0.5)
    ts = np.radians(np.arange(0, 360, 0.1))
    Rg, Tg = np.meshgrid(rs, ts, indexing="ij")
    X, Y = cx + Rg * np.cos(Tg), cy - Rg * np.sin(Tg)
    Q = np.stack([nd.map_coordinates(out[..., c], [Y, X], order=1) for c in range(4)], -1)
    visivel = nd.map_coordinates(rem_in.astype(np.float32), [Y, X], order=0) < 0.5
    idx = np.arange(3600)
    for i in range(Q.shape[0]):
        ok = visivel[i]
        if ok.sum() < 10:
            continue
        for c in range(4):
            Q[i, ~ok, c] = np.interp(idx[~ok], idx[ok], Q[i, ok, c], period=3600)
    Q = np.where(visivel[..., None], Q, nd.gaussian_filter1d(Q, 10, axis=1, mode="wrap"))
    zona = rem_in & (r >= 242)
    out[zona] = np.stack([nd.map_coordinates(Q[..., c], [(r[zona] - 240) / 0.5, th[zona] / 0.1], order=1, mode="wrap") for c in range(4)], -1)

    # Centro do círculo: completa o fundo roxo a partir das bordas
    centro = remover & (r < 246)
    bgr = np.clip(out[..., :3], 0, 255).astype(np.uint8)[..., ::-1].copy()
    peq = cv2.resize(bgr, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    mpeq = cv2.resize((centro * 255).astype(np.uint8), (W // 4, H // 4), interpolation=cv2.INTER_NEAREST)
    cheio = cv2.GaussianBlur(cv2.inpaint(peq, mpeq, 9, cv2.INPAINT_TELEA), (0, 0), 3)
    grande = cv2.resize(cheio, (W, H), interpolation=cv2.INTER_CUBIC)[..., ::-1].astype(np.float32)
    peso = nd.gaussian_filter(centro.astype(np.float32), 2)[..., None]
    out[..., :3] = out[..., :3] * (1 - peso) + grande * peso
    out[centro, 3] = 255

    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    return img.crop(img.getbbox())


def com_efeito(selo: Image.Image, cor, raio: int, opacidade: float, desloc=(0, 0), margem=0.08) -> Image.Image:
    """Sombra (fundo claro) ou brilho (fundo escuro) suave atrás do selo, sem tocar no desenho."""
    w, h = selo.size
    m = int(max(w, h) * margem)
    tela = Image.new("RGBA", (w + 2 * m, h + 2 * m), (0, 0, 0, 0))
    a = selo.getchannel("A").point(lambda v: int(v * opacidade))
    sombra = Image.new("RGBA", selo.size, cor + (0,))
    sombra.putalpha(a)
    camada = Image.new("RGBA", tela.size, (0, 0, 0, 0))
    camada.paste(sombra, (m + desloc[0], m + desloc[1]), sombra)
    camada = camada.filter(ImageFilter.GaussianBlur(raio))
    tela.alpha_composite(camada)
    tela.alpha_composite(selo, (m, m))
    return tela


def quadrado(img: Image.Image, lado: int, escala: float, fundo=None) -> Image.Image:
    """Centraliza o selo num quadrado (ícones)."""
    tela = Image.new("RGBA", (lado, lado), (fundo + (255,)) if fundo else (0, 0, 0, 0))
    w, h = img.size
    k = (lado * escala) / max(w, h)
    t = img.resize((round(w * k), round(h * k)), Image.LANCZOS)
    tela.alpha_composite(t, ((lado - t.width) // 2, (lado - t.height) // 2))
    return tela


def largura(img: Image.Image, w: int) -> Image.Image:
    return img.resize((w, round(img.height * w / img.width)), Image.LANCZOS)


def salvar_png(img: Image.Image, caminho: Path):
    caminho.parent.mkdir(parents=True, exist_ok=True)
    img.save(caminho, optimize=True)
    print("gerado", caminho.relative_to(ROOT), img.size, f"{caminho.stat().st_size // 1024} KB")


def main():
    selo = recortar_selo()
    claro = com_efeito(selo, ROXO_ESCURO, raio=18, opacidade=0.35, desloc=(0, 10))
    escuro = com_efeito(selo, ROXO, raio=28, opacidade=0.45)

    # Logotipo completo (uso geral, telas, documentos)
    salvar_png(largura(selo, 1024), BRAND / "torq-ai-logo.png")
    salvar_png(largura(claro, 1024), BRAND / "torq-ai-logo-fundo-claro.png")
    salvar_png(largura(escuro, 1024), BRAND / "torq-ai-logo-fundo-escuro.png")
    largura(selo, 1024).save(BRAND / "torq-ai-logo.webp", quality=90, method=6)
    salvar_png(largura(selo, 480), BRAND / "torq-ai-logo-email.png")

    # Selo completo em quadrado (menu e cabeçalhos, ao lado do nome escrito)
    salvar_png(quadrado(selo, 256, 1.0), BRAND / "torq-ai-selo.png")

    # Símbolo simplificado (engrenagem + carro, sem texto): avatar do assistente, favicon e ícones
    simb = simbolo_sem_texto()
    salvar_png(quadrado(simb, 1024, 1.0), BRAND / "torq-ai-simbolo.png")
    salvar_png(quadrado(simb, 128, 1.0), BRAND / "torq-ai-simbolo-128.png")

    # Favicon e ícone da aba
    salvar_png(quadrado(simb, 256, 1.0), APP / "icon.png")
    quadrado(simb, 256, 1.0).save(APP / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("gerado app/favicon.ico")
    salvar_png(quadrado(simb, 180, 0.80, ROXO_ESCURO).convert("RGB"), APP / "apple-icon.png")

    # Aplicativo instalável: Android (any + maskable) e iPhone
    salvar_png(quadrado(simb, 192, 0.96), ICONS / "icon-192.png")
    salvar_png(quadrado(simb, 512, 0.96), ICONS / "icon-512.png")
    salvar_png(quadrado(simb, 512, 0.66, ROXO_ESCURO).convert("RGB"), ICONS / "maskable-512.png")
    salvar_png(quadrado(simb, 180, 0.80, ROXO_ESCURO).convert("RGB"), ICONS / "apple-touch-icon.png")

    # PDF (relatórios e OS)
    salvar_png(largura(selo, 360), PDF / "torq-ai-logo-pdf.png")
    # Imagem de compartilhamento (Open Graph), lida pelo servidor
    salvar_png(largura(escuro, 760), PDF / "torq-ai-logo-og.png")


if __name__ == "__main__":
    main()
