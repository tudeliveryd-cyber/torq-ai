# Validação da análise por imagem com casos reais

Esta pasta serve para medir se o TORQ AI analisa bem fotos **reais**, de casos com o
**defeito já confirmado** por uma oficina ou mecânico.

> Regra do projeto: só entram fotos reais, cedidas com autorização. Não use imagens da internet,
> geradas por IA ou montadas como se fossem casos reais.

## 1. Autorização

Antes de usar as fotos, registre a autorização de quem as forneceu (oficina ou mecânico):

- quem forneceu (oficina/mecânico) e quem autorizou;
- a data;
- o consentimento para uso **interno** na validação do TORQ AI.

Recomendações de privacidade:

- não fotografe placas, documentos, rostos ou dados do cliente (se aparecerem, corte a foto antes);
- as fotos ficam só no seu computador: a pasta `validacao/casos/` está no `.gitignore` e não vai para o GitHub.

Casos sem `autorizacao.consentimento: true`, `fonte`, `responsavel` e `data` são **ignorados** pelo script.

## 2. Montar um caso

1. Copie a pasta `validacao/modelo-caso/` para `validacao/casos/caso-001/`.
2. Coloque as fotos (JPG ou PNG, até 4) na mesma pasta.
3. Preencha o `caso.json`:

| Campo | O que colocar |
|---|---|
| `autorizacao` | fonte, responsável, data e `"consentimento": true` |
| `veiculo` | marca, modelo, ano, motor, combustível, km |
| `relato` | o que o cliente disse, **sem** revelar o diagnóstico |
| `fotos` | nomes dos arquivos das fotos |
| `diagnostico_confirmado` | o defeito confirmado pela oficina |
| `palavras_chave` | termos que devem aparecer se o TORQ AI acertar (ex.: `"junta"`, `"tampa de válvulas"`) |
| `sinais_visiveis` | opcional: o que a oficina considera visível nas fotos |

Sugestão para começar (10 casos variados): vazamento de óleo, vazamento de arrefecimento,
correia gasta ou trincada, bateria com zinabre, pastilha/disco de freio gasto, coifa de
homocinética rasgada, painel com luzes acesas, vela de ignição com depósito, pneu com desgaste
irregular, mangueira ressecada.

## 3. Rodar

```bash
npm run validar-imagens              # todos os casos
npm run validar-imagens -- caso-003  # um caso
```

As fotos passam pelo mesmo tratamento do sistema (máximo 2048 px, JPEG, sem metadados) e são
analisadas pela OpenAI real, com o mesmo código do servidor. Nada é gravado no banco.

## 4. Resultado

O terminal mostra, por caso, se a causa confirmada apareceu em 1º lugar, entre as 3 primeiras,
só citada ou não identificada. O relatório completo vai para `relatorios/validacao-imagens-DATA.md`,
com espaço para o mecânico marcar a avaliação (correta, parcialmente correta, incorreta).

A comparação automática usa palavras-chave e serve como triagem. **A avaliação que vale é a do mecânico.**
Envie o relatório preenchido: os ajustes vão para as instruções de análise de fotos do especialista.
