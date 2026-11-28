"""Gera, a partir dos logos oficiais v2 (public/brand), as versões usadas nos PDFs,
na imagem de compartilhamento e nos e-mails. Não redesenha nada: só copia e redimensiona.

Uso: python3 scripts/marca/gerar-derivados-v2.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / "public" / "brand"
PDF = ROOT / "lib" / "pdf" / "brand"

def fit(src: Path, dst: Path, width: int) -> None:
    im = Image.open(src).convert("RGBA")
    if im.width != width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, optimize=True)
    print(f"{dst.relative_to(ROOT)}  {im.width}x{im.height}  {dst.stat().st_size // 1024} kB")

# PDFs (cabeçalho escuro): logo horizontal oficial, versão HEAVY e símbolo
fit(BRAND / "torq-ai-logo-horizontal.png", PDF / "torq-ai-logo-pdf.png", 720)
fit(BRAND / "torq-ai-heavy-horizontal.png", PDF / "torq-ai-heavy-pdf.png", 720)
fit(BRAND / "torq-ai-simbolo-oficial.png", PDF / "torq-ai-simbolo-pdf.png", 192)
fit(BRAND / "torq-ai-heavy-simbolo.png", PDF / "torq-ai-heavy-simbolo-pdf.png", 192)
# Imagem de compartilhamento (WhatsApp, Facebook)
fit(BRAND / "torq-ai-logo-horizontal.png", PDF / "torq-ai-logo-og.png", 720)
# E-mails (cabeçalho roxo escuro)
fit(BRAND / "torq-ai-logo-horizontal.png", BRAND / "torq-ai-logo-email.png", 480)
