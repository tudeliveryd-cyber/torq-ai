# TORQ AI — Guia de publicação (auditoria final de implantação)

Data: 27/11/2026 · Responsável técnico: Araújo Tech

> **Situação:** o código está pronto para publicar e aprovado em todos os testes automatizados. O sistema **ainda não está
> validado em produção**: a OpenAI real, o Supabase real, o envio de e-mails e o domínio só podem ser testados depois da
> configuração descrita aqui (seção 14). Nenhuma chave, senha ou credencial aparece neste documento — apenas nomes de variáveis.

Nos exemplos, `SEUDOMINIO` é o seu domínio (ex.: `torqai.com`). O site fica em `https://SEUDOMINIO` e o sistema em
`https://app.SEUDOMINIO`.

---

## 1. Estrutura do projeto e funcionalidades

**Tecnologia:** Next.js 15 (App Router) · TypeScript · Tailwind CSS · Supabase (PostgreSQL, Auth, Storage) · OpenAI (Responses API e transcrição) · @react-pdf/renderer (PDFs) · PWA.

```
app/
  (site)/        site institucional: início, planos, termos, privacidade, contato, entrar, cadastro, recuperar/redefinir senha
  (app)/         sistema do cliente: painel, assistente, garagem, oficina, conta (assinatura, arquivos, dados)
  admin/         painel administrativo
  api/           assistente, diagnóstico, transcrição, relatórios PDF, OS em PDF, CSV, exportação de dados, saúde, rotina diária
  auth/callback  retorno dos e-mails de confirmação/senha e do login com Google
  actions/       ações do servidor (formulários)
components/      interface (site, app, assistente, oficina, admin, marca)
lib/             IA, OBD2, mídia, PDF, i18n (PT/ES), Supabase, textos legais, logs
supabase/        migrações SQL e modelos de e-mail
scripts/         validação real (OpenAI, sistema, fotos), auditoria do banco, geração da marca
tests/           testes do banco, ponta a ponta e unitários
brand/           logotipo oficial (fonte) e instruções da marca
docs/            guias de configuração, publicação, pagamentos, lançamento, auditoria e relatório de testes
middleware.ts    sessão, proteção de rotas, separação site/sistema
vercel.json      região São Paulo e rotina diária
```

**Funcionalidades implementadas**

| Área | O que faz |
|---|---|
| Site institucional | Página inicial PT/ES, planos lidos do banco (mensal/anual), Termos, Privacidade, Contato com formulário, SEO, imagem de compartilhamento |
| Contas | Cadastro, confirmação de e-mail, login, recuperação de senha, Google opcional, idioma, exportação e exclusão da conta |
| Painel | Consultas do mês, veículos, consultas recentes, avisos de cobrança |
| Assistente técnico | Conversa com método de diagnóstico, OBD2 (103 códigos), ficha estruturada, fotos (sem GPS), ditado por voz, relatório PDF, histórico |
| Veículos | Veículos atendidos, com histórico de consultas |
| Oficina (PRO/BUSINESS) | Clientes, veículos, ordens de serviço com itens e PDF, agenda, relatórios com CSV, equipe |
| Assinaturas | Pedido, cobrança, confirmação manual, renovação, carência, bloqueio, cancelamento, histórico |
| Administração | Métricas, consumo e custo estimado da IA, usuários, suspensão, cortesias, planos, cobranças, suporte, registros de erro |
| Publicação | Site e sistema em subdomínio, aplicativo instalável (PWA) com tela de carregamento e página offline, verificação de saúde |
| Marca | Logotipo oficial em todas as telas e PDFs; símbolo simplificado (engrenagem + carro) no favicon, ícones do app e avatar do assistente |

---

## 2. Site institucional e acesso ao painel

- `https://SEUDOMINIO` mostra o site (apresentação, planos, termos, privacidade, contato).
- Os botões **Entrar**, **Assinar** e **Assinar PLANO** levam a `https://app.SEUDOMINIO/...` automaticamente
  (o `middleware.ts` redireciona; o plano escolhido acompanha o cadastro).
- `https://app.SEUDOMINIO` abre o painel (ou o login, se a pessoa não estiver conectada).
- O painel administrativo fica em `https://app.SEUDOMINIO/admin` e só abre para administradores (para os demais, página 404).
- O aplicativo instalável (PWA) é oferecido apenas no endereço do sistema.
- Para usar um endereço só, deixe `NEXT_PUBLIC_APP_URL` igual a `NEXT_PUBLIC_SITE_URL`.

---

## 3. Cadastro, login, recuperação de senha e permissões

- **Cadastro:** nome, e-mail, senha (mín. 8 caracteres) (toda conta é profissional: mecânico ou oficina). O Supabase envia o e-mail
  de confirmação; o link (modelo próprio em `supabase/templates/`) funciona mesmo se aberto em outro aparelho.
- **Login:** e-mail e senha (Google opcional com `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true`, depois de configurado no Supabase).
- **Recuperação de senha:** e-mail com link → tela "Redefinir senha".
- **Sessão:** validada no servidor a cada requisição (cookies do Supabase).
- **Permissões:**
  - Áreas privadas (`/painel`, `/assistente`, `/garagem`, `/oficina`, `/conta`, `/admin`) exigem login.
  - No banco, Row Level Security em todas as 21 tabelas: cada pessoa só vê os próprios dados; oficinas só veem os dados da própria oficina.
  - Administrador: tabela `admins`; as funções `admin_*` conferem isso no banco.
  - Conta suspensa: vê o aviso e as APIs respondem 403.
  - O usuário não consegue alterar o próprio plano nem a suspensão.

---

## 4. Assistente de IA e integração com a OpenAI

- O navegador conversa só com o servidor do TORQ AI; **a chave da OpenAI fica apenas no servidor** (teste automático confirma).
- Resposta em tempo real (streaming) com o modelo `OPENAI_MODEL`, raciocínio `OPENAI_REASONING_EFFORT`, `store: false`
  e identificador anônimo do usuário.
- Ficha de diagnóstico com saída estruturada (`OPENAI_DIAGNOSIS_MODEL`, opcional).
- Ditado por voz com `OPENAI_TRANSCRIBE_MODEL` (vocabulário automotivo PT/ES; o texto aparece para conferir antes de enviar).
- Fotos: reduzidas no navegador, sem metadados/GPS, guardadas no Storage privado.
- Limites por plano e por minuto aplicados no servidor; falha da IA nunca vira resposta inventada: o usuário vê o erro e a consulta não é descontada.
- Consumo (tokens, minutos de áudio, relatórios) registrado para o painel administrativo.

---

## 5. Supabase: banco e armazenamento

- **Banco (PostgreSQL):** perfis, veículos, conversas, mensagens, anexos, relatórios, uso, planos, assinaturas, cobranças,
  configurações de cobrança, administradores, oficinas, equipe, clientes, veículos de clientes, OS, itens, agenda, suporte, registros.
- **Segurança:** RLS em todas as tabelas; funções sensíveis com `security definer` e `search_path` fixo; visitantes não executam funções de conta/administração.
- **Storage:** bucket `attachments` **privado**; cada usuário só acessa a própria pasta; links assinados de curta duração; arquivos vencidos ilegíveis.
- **Guarda:** fotos e gravações 12 meses; registros técnicos 90 dias; cobranças pagas guardadas mesmo após excluir a conta (obrigação fiscal, sem vínculo com a conta).
- **Rotina diária** (`/api/cron/limpeza`, protegida por `CRON_SECRET`, usa `SUPABASE_SECRET_KEY` só no servidor): renovações/atrasos/bloqueios, limpeza de arquivos e registros.

---

## 6. Planos

| Plano | Mensal / anual (US$) | Consultas/mês | Veículos | Fotos, voz e PDF | Oficina | Equipe |
|---|---|---|---|---|---|---|
| TORQ START | 19,90 / 199 | 150 | ilimitados | sim | — | — |
| TORQ PRO | 39,90 / 399 | 600 | ilimitados | sim | sim | só o responsável |
| TORQ BUSINESS | 99,90 / 999 | uso justo | ilimitados | sim | sim | até 5 pessoas |
| TORQ HEAVY (pesados) | 149,90 / 1.499 | uso justo | ilimitados | sim | sim | até 10 pessoas |

Não há plano grátis. Quem cria conta fica **sem plano ativo** (aguardando pagamento): entra no sistema, escolhe o plano e vê as instruções de pagamento, mas o assistente só é liberado depois que o administrador confirma o pagamento ou concede o plano.
O TORQ AI é vendido para **mecânicos e oficinas** (o cadastro não pergunta mais o tipo de conta).

Preços, limites e recursos são editáveis em **Admin > Planos** e aparecem no site automaticamente.

---

## 7. Pagamentos e assinaturas — situação

- **Pronto:** cobrança **manual** completa. O cliente pede o plano → vê as instruções de pagamento (Admin > Configurações) →
  paga por transferência/QR/Pix → o administrador confirma em **Admin > Usuários > cliente > Confirmar pagamento** → plano ativo.
  Renovação gerada antes do vencimento (padrão 5 dias), aviso no topo do sistema, carência (padrão 7 dias), bloqueio do assistente (conta volta a "sem plano"), cancelamento no fim do período, histórico.
- **Não integrado:** cobrança automática por cartão. Depende da escolha do provedor e da conta de comerciante
  (recomendação em `docs/PAGAMENTOS.md`: Pagopar para o Paraguai; Paddle ou Polar para Brasil e outros países).
- **Fatura fiscal:** emitida fora do sistema (combinar com o contador).

---

## 8. Domínio próprio e hospedagem

**Hospedagem recomendada:** Vercel **Pro** (uso comercial; funções de até 120 s). Região já fixada em São Paulo (`gru1`, no `vercel.json`), perto do Supabase.

1. Vercel > Add New > Project > importe o repositório (ou `npx vercel` a partir da pasta).
2. Settings > Environment Variables (seção 9). Marque as secretas como **Sensitive**.
3. Settings > Domains: adicione `SEUDOMINIO`, `www.SEUDOMINIO` (redirecionar para `SEUDOMINIO`) e `app.SEUDOMINIO`, todos no mesmo projeto.
4. No painel do registrador do domínio, crie os registros DNS que a Vercel mostrar (normalmente `A` para o domínio e `CNAME` para `www` e `app`). Aguarde o certificado HTTPS.
5. Depois de definir `NEXT_PUBLIC_SITE_URL` e `NEXT_PUBLIC_APP_URL`, faça **Redeploy** (variáveis `NEXT_PUBLIC_*` só valem a partir do deploy seguinte).
6. E-mail do domínio (ex.: `suporte@SEUDOMINIO`) com registros SPF/DKIM do provedor de SMTP.

---

## 9. Variáveis de ambiente (somente nomes)

| Variável | Onde | Obrigatória | Segredo | Para quê |
|---|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Vercel | sim | não | Endereço do site (`https://SEUDOMINIO`) |
| `NEXT_PUBLIC_APP_URL` | Vercel | recomendada | não | Endereço do sistema (`https://app.SEUDOMINIO`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel e `.env.local` | sim | não | Project URL do Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel e `.env.local` | sim | não | Publishable key do Supabase |
| `SUPABASE_SECRET_KEY` | Vercel | sim | **sim** | Rotina diária (só servidor) |
| `CRON_SECRET` | Vercel | sim | **sim** | Protege a rotina diária |
| `OPENAI_API_KEY` | Vercel e `.env.local` | sim | **sim** | Chave da OpenAI (só servidor) |
| `OPENAI_MODEL` | Vercel | sim | não | Modelo do assistente |
| `OPENAI_REASONING_EFFORT` | Vercel | não | não | `low`, `medium` ou `high` |
| `OPENAI_DIAGNOSIS_MODEL` | Vercel | não | não | Modelo da ficha (padrão: o do assistente) |
| `OPENAI_TRANSCRIBE_MODEL` | Vercel | sim | não | Modelo do ditado |
| `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` | Vercel | não | não | `true` para mostrar login com Google |
| `NEXT_PUBLIC_LEGAL_NAME` | Vercel | recomendada | não | Razão social (Termos/Privacidade) |
| `NEXT_PUBLIC_LEGAL_ID` | Vercel | recomendada | não | RUC |
| `NEXT_PUBLIC_LEGAL_ADDRESS` | Vercel | recomendada | não | Endereço (cidade, país) |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Vercel | recomendada | não | E-mail de atendimento |
| `NEXT_PUBLIC_SUPPORT_WHATSAPP` | Vercel | não | não | WhatsApp de atendimento (só números, com 595) |
| `AI_PRICE_INPUT_PER_MTOK`, `AI_PRICE_OUTPUT_PER_MTOK`, `AI_PRICE_TRANSCRIBE_PER_MIN` | Vercel | não | não | Estimativa de custo da IA no painel admin |
| `TORQ_TESTE_EMAIL`, `TORQ_TESTE_SENHA`, `TORQ_APP_URL` | **só** `.env.local` | para validar | senha: **sim** | Scripts de validação. **Nunca na Vercel** |

**Nunca cadastre na Vercel:** `OPENAI_BASE_URL` (só para testes locais; se existir, `/api/health` mostra `"ai":"test_endpoint"`).
Modelo completo em `.env.example`.

---

## 10. Migrações e configurações do Supabase

1. Projeto na região **South America (São Paulo)**; plano **Pro** recomendado (o gratuito não tem backup e pausa após 7 dias sem uso).
2. **SQL Editor**, nesta ordem:
   1. `supabase/migrations/20261127000001_init.sql`
   2. `supabase/migrations/20261127000002_diagnosis.sql`
   3. `supabase/migrations/20261127000003_media.sql`
   4. `supabase/migrations/20261127000004_commerce.sql`
   5. `supabase/migrations/20261128000005_planos_pagos.sql`
   6. `supabase/migrations/20261128000006_permissoes_api.sql`
   7. `supabase/migrations/20261128000007_tipo_oficina.sql` (rode sozinho, antes do 8)
   8. `supabase/migrations/20261128000008_tipos_de_conta.sql`
   9. `supabase/migrations/20261128000009_novos_precos.sql`
   10. `supabase/migrations/20261128000010_tipos_de_veiculo.sql`
   11. `supabase/migrations/20261128000011_plano_heavy.sql`
   12. `supabase/migrations/20261128000012_correcoes_auditoria.sql` (correções da auditoria: vencimento da assinatura na hora, reserva de uso contra chamadas pagas sem plano e excesso de cota, limite de anexos, OS entregue travada, busca sem acento, índices). Pode ser rodada mais de uma vez. Publique o código antes: ele funciona com e sem esta migração.
3. Rode `scripts/auditoria-banco.sql` e confira cada bloco com o "esperado".
4. **Authentication > URL Configuration:** Site URL = `https://app.SEUDOMINIO`; Redirect URLs = `https://app.SEUDOMINIO/**` (e `http://localhost:3000/**` para testes).
5. **Authentication > Providers > Email:** "Confirm email" ligado.
6. **Authentication > Emails > Templates:** cole `supabase/templates/confirmar-cadastro.html` (Confirm signup) e `redefinir-senha.html` (Reset password); assuntos em `supabase/templates/README.md`. Os modelos foram atualizados com o logo oficial v2: se já tinham sido colados antes, cole de novo.
7. **Authentication > Emails > SMTP Settings:** SMTP próprio (o envio padrão tem limite baixo).
8. **Storage:** confira o bucket `attachments` como *Private*.
9. **Primeiro administrador:** cadastre-se pelo sistema publicado, confirme o e-mail e rode no SQL Editor:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'SEU-EMAIL';
   ```
10. **Admin > Configurações:** instruções de pagamento; **Admin > Planos:** conferir preços.

---

## 11. Comandos

```bash
# Instalar (Node.js 20.9 ou superior)
npm install
cp .env.example .env.local          # Windows: copy .env.example .env.local

# Desenvolvimento e verificação
npm run dev                         # http://localhost:3000
npm run typecheck
npm run lint
npm run build && npm start          # versão de produção no computador

# Validação com os serviços reais (no seu computador, com o .env.local preenchido)
npm run testar-conexao              # OpenAI: chave, modelo, resposta, streaming, ditado
npm run testar-diagnosticos         # 11 cenários reais; relatório em relatorios/
npm run validar-sistema             # sistema + Supabase + OpenAI (use TORQ_APP_URL=https://app.SEUDOMINIO)
npm run validar-sistema -- --esperar-falha-ia
npm run validar-imagens             # fotos de casos reais autorizados

# Publicar (alternativa ao deploy automático pelo GitHub)
npx vercel                          # pré-visualização
npx vercel --prod                   # produção

# Marca (só se trocar o logotipo)
python3 scripts/marca/gerar-marca.py
```

Testes automatizados locais (sem serviços reais): ver `tests/README.md`.

---

## 12. Testes

### Já aprovados (ambiente de teste com PostgreSQL real e simuladores do Supabase e da OpenAI)

| Conjunto | Resultado |
|---|---|
| Segurança do banco — dados (`rls-tests.sql`) | 12/12 |
| Segurança do banco — arquivos (`media-tests.sql`) | 10/10 |
| Banco — assinaturas, admin, oficina, suporte, exclusão de conta (`commerce-tests.sql`) | 39/39 |
| Ponta a ponta — etapas 1 a 3 (`e2e.py`) | 63/63 |
| Ponta a ponta — fotos, ditado, PDF, arquivos (`e2e_midia.py`) | 45/45 |
| Ponta a ponta — etapa 5 e lançamento, computador e celular, PT/ES (`e2e_etapa5.py`) | 107/107 |
| Separação site/sistema (`dominios.test.mts`) | 12/12 |
| Build de produção sem variáveis (primeiro deploy) | aprovado |
| TypeScript, ESLint | sem erros |
| Dependências (`npm audit --omit=dev`) | 0 vulnerabilidades |

Detalhes em `docs/RELATORIO-TESTES.md`.

### Ainda faltam (só possíveis com os serviços reais — bloqueiam o lançamento)

1. `testar-conexao` com a chave real da OpenAI.
2. `testar-diagnosticos` avaliado por um mecânico.
3. `validar-sistema` contra `https://app.SEUDOMINIO`.
4. `auditoria-banco.sql` no Supabase de produção.
5. E-mails de cadastro e senha (PT e ES), abrindo o link em outro aparelho.
6. `validar-imagens` com 10+ casos reais autorizados.
7. Um pagamento real pequeno confirmado no painel.
8. Rotina diária executada na Vercel (Cron Jobs).
9. Android e iPhone reais, incluindo instalar o aplicativo.
10. Uma OS completa com uma oficina parceira.
11. Monitor de `/api/health` e uma cópia de segurança do banco.

---

## 13. Pendências que dependem de você

- [ ] Conta Supabase Pro (região São Paulo) e as chaves do projeto
- [ ] Conta OpenAI com créditos, chave de produção e limite mensal de gastos
- [ ] Conta Vercel Pro
- [ ] Acesso ao DNS do domínio
- [ ] E-mail do domínio e serviço de SMTP
- [ ] Dados da empresa: razão social, RUC, endereço; e-mail e WhatsApp de atendimento
- [ ] Instruções de pagamento (conta bancária/QR) e regra de cotação US$/guaraní
- [ ] Revisão dos Termos e da Política de privacidade por advogado
- [ ] Fotos reais para a página inicial (`public/images/hero-engine.jpg`, `driver.jpg`, `workshop.jpg`)
- [ ] Casos reais de fotos autorizados por oficinas (validação da análise de imagem)
- [ ] Escolha do provedor de pagamento automático (quando quiser cartão)

---

## 14. Procedimento para colocar em produção

1. **Supabase:** criar projeto → 4 migrações → auditoria → Auth (URLs, e-mails, SMTP) → bucket privado conferido.
2. **Computador:** `npm install` → `.env.local` com Supabase e OpenAI → `npm run testar-conexao` (sem FALHA) → `npm run dev` → cadastre a conta de teste → `npm run validar-sistema` (sem FALHA).
3. **Vercel:** importar o projeto → variáveis (seção 9) → primeiro deploy.
4. **Domínio:** adicionar `SEUDOMINIO`, `www` e `app` → DNS → HTTPS ativo → ajustar `NEXT_PUBLIC_SITE_URL`/`NEXT_PUBLIC_APP_URL` → **Redeploy**.
5. **Supabase Auth:** trocar Site URL e Redirect URLs para `app.SEUDOMINIO`.
6. **Administrador:** cadastrar-se em `https://app.SEUDOMINIO/cadastro` → confirmar e-mail → SQL do primeiro admin → configurar pagamento e conferir planos.
7. **Validação em produção:** `TORQ_APP_URL=https://app.SEUDOMINIO npm run validar-sistema` → e-mails → celulares → Cron Jobs → `/api/health` no monitor.
8. **Piloto:** 5 a 10 mecânicos/oficinas com plano PRO de cortesia por 30 dias.
9. **Lançamento oficial** depois de todos os itens da seção 12 aprovados e da revisão jurídica.

Documentos de apoio: `docs/PUBLICACAO.md` (passo a passo detalhado), `docs/GUIA-CONFIGURACAO.md` (chaves e validação),
`docs/PAGAMENTOS.md`, `docs/LANCAMENTO.md`, `docs/AUDITORIA.md`, `docs/RELATORIO-TESTES.md`, `brand/README.md`.
