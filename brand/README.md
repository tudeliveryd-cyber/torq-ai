# Marca TORQ AI

Logotipo oficial: `fonte/torq-ai-logo-original.png` (arquivo enviado pela marca, sem alterações).
Todos os arquivos de uso são gerados a partir dele, sem redesenhar a marca:

```bash
pip install pillow numpy scipy
python3 scripts/marca/gerar-marca.py
```

| Arquivo | Uso |
|---|---|
| `public/brand/torq-ai-logo.png` / `.webp` | Logotipo completo, fundo transparente |
| `public/brand/torq-ai-logo-fundo-claro.png` | Para fundos claros (sombra suave roxo-escura) — login, conversa, telas de erro |
| `public/brand/torq-ai-logo-fundo-escuro.png` | Para fundos escuros (brilho roxo suave) — painel, rodapé, carregamento |
| `public/brand/torq-ai-selo.png` | Logotipo completo em quadrado — menu e cabeçalhos, ao lado do nome escrito |
| `public/brand/torq-ai-simbolo.png` / `-128.png` | Símbolo simplificado (engrenagem + carro, sem texto) — avatar do assistente |
| `public/brand/torq-ai-logo-email.png` | Cabeçalho dos e-mails do Supabase |
| `app/icon.png`, `app/favicon.ico`, `app/apple-icon.png` | Ícone da aba do navegador e do iPhone (símbolo simplificado) |
| `public/icons/*` | Ícones do aplicativo instalável — Android e iPhone (símbolo simplificado; *maskable* e iPhone em roxo escuro) |
| `lib/pdf/brand/*` | Logotipo dos relatórios PDF e da imagem de compartilhamento |

Cores oficiais: roxo `#8A12D6`, roxo escuro `#24093F`, amarelo `#FFC21A`, branco `#FFFFFF`, grafite `#17191D`
(no Tailwind: `brand`, `brand-deep`, `accent`, `graphite`).

O que o script faz com a imagem: remove o esfumaçado escuro em volta do selo (deixa o fundo transparente),
recorta, redimensiona e aplica fundo, sombra ou brilho conforme o uso. O desenho, as cores e as proporções do selo
não mudam.

Símbolo simplificado: no arquivo oficial, o texto e o arco amarelo passam por cima da engrenagem. Para a versão
sem texto, o script retira o texto, o slogan e o arco e completa as partes escondidas usando a própria arte:
os dentes cobertos recebem cópias dos dentes visíveis da mesma engrenagem e o fundo roxo do círculo é completado a
partir das bordas. O carro, a engrenagem e as cores são os originais. Se a marca fornecer o símbolo em vetor,
basta salvá-lo em `fonte/` e usar no lugar.
