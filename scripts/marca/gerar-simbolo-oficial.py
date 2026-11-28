"""Recorta o símbolo (engrenagem + carro + arco amarelo) do logotipo horizontal oficial,
sem o traço divisor nem o texto. Saída: public/brand/torq-ai-simbolo-oficial.png"""
from PIL import Image

src = Image.open("public/brand/torq-ai-logo-horizontal.png").convert("RGBA")
im = src.crop((0, 0, 245, src.height))
px = im.load()
for y in range(im.height):
    # traço divisor inclinado: some tudo à direita dele (com folga)
    limit = 252 - (y - 32) * (35 / 143) - 6
    for x in range(im.width):
        if x >= limit:
            px[x, y] = (0, 0, 0, 0)
# remove o brilho roxo solto fora da engrenagem (mantém o arco amarelo)
cx, cy, r = 123, 100, 102
for y in range(im.height):
    for x in range(im.width):
        R, G, B, A = px[x, y]
        if A and (x - cx) ** 2 + (y - cy) ** 2 > r * r and not (R > 170 and G > 130 and B < 110):
            px[x, y] = (0, 0, 0, 0)
im = im.crop(im.getbbox())
im.save("public/brand/torq-ai-simbolo-oficial.png", optimize=True)
print(im.size)
