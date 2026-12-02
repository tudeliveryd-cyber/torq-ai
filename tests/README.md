# Testes

Estes testes rodam no computador do desenvolvedor, sem usar o Supabase nem a OpenAI de verdade.

## 1. Segurança do banco (`tests/db`)

Roda a migração num PostgreSQL local, com uma simulação do ambiente do Supabase
(papéis `anon`/`authenticated` e `auth.uid()`), e verifica as regras de RLS:
isolamento entre usuários, limite de veículos, plano protegido, uso que não pode ser apagado etc.

```bash
createdb torq_test
psql -d torq_test -f tests/db/supabase-stub.sql
for f in supabase/migrations/*.sql; do psql -d torq_test -f $f; done
psql -d torq_test -f tests/db/rls-tests.sql      # dados (12 verificações)
psql -d torq_test -f tests/db/media-tests.sql    # fotos, gravações e Storage (10 verificações)
psql -d torq_test -f tests/db/commerce-tests.sql # assinaturas, admin, oficina, suporte, exclusão de conta (39 verificações)
psql -d torq_test -f tests/db/comercial-agenda-tests.sql # Comercial, migração 29: excluir sem perder, desfazer, visita extra (14 verificações)
psql -d torq_test -f tests/db/comercial-minha-agenda-tests.sql # Comercial, migração 34: Minha agenda, cada um vê só os seus (4 verificações)
```

## 2. Ponta a ponta (`tests/e2e`)

Executa o sistema real (Next.js) num navegador e testa cadastro, login, garagem, assistente,
histórico, limites, idioma e isolamento entre contas.

- `supa-shim.mjs`: substituto local das APIs de Auth e REST do Supabase, sobre o PostgreSQL
  com as mesmas regras de RLS. Serve apenas para teste.
- `openai-mock.mjs`: imita o formato da Responses API da OpenAI (streaming e saída estruturada), com respostas marcadas como [TESTE], e registra o que o servidor enviou. Só para testes.
- `e2e.py`: roteiro dos testes das Etapas 1 a 3 (Python + Playwright).
- `e2e_midia.py`: roteiro da Etapa 4 (fotos, ditado com microfone simulado do Chrome, PDF, arquivos, exclusão, limpeza).
- `e2e_etapa5.py`: roteiro da Etapa 5 (planos e assinaturas, painel admin, oficina com OS/PDF/agenda/relatórios/equipe, contato,
  páginas legais, PWA e página offline, SEO, cabeçalhos de segurança, exportação e exclusão de conta, celular e espanhol).
- `unit/dominios.test.mts`: separação entre site e sistema em subdomínio (`npx tsx tests/unit/dominios.test.mts`).
- `fixtures/imagem-sintetica-teste.jpg`: imagem **sintética**, só para testar envio e armazenamento (tem GPS fictício para conferir a remoção). Não é um caso real.

Requisitos: dependências instaladas (`npm install`, inclui o driver `pg`); PostgreSQL 16 na porta 5499 (socket em /tmp) com o banco `e2e` preparado como no
item 1 (com as quatro migrações) e a coluna `encrypted_password text` em `auth.users`; Node.js; Python com Playwright.

```bash
node tests/e2e/supa-shim.mjs &
node tests/e2e/openai-mock.mjs &
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=test \
OPENAI_API_KEY=sk-test OPENAI_BASE_URL=http://localhost:54400/v1 \
npm run build && npx next start -p 3100 &
bash tests/e2e/reset.sh && python3 tests/e2e/e2e.py
```

O teste final com o Supabase e a OpenAI reais é feito ao configurar o projeto (README principal).

O simulador também reproduz falhas reais da OpenAI (`curl -X POST -d auth|quota|model|fail http://localhost:54400/__mode`)
para testar a classificação de erros e as mensagens exibidas.

Resultado desta entrega: 63/63 (e2e.py), 45/45 (e2e_midia.py), 107/107 (e2e_etapa5.py) e 12/12 (dominios).

O simulador do Supabase (`supa-shim.mjs`) executa as funções do banco (`/rest/v1/rpc/...`) e resolve as relações entre tabelas
pelo catálogo de chaves estrangeiras, como o PostgREST. Para a Etapa 5, rode o Next.js também com
`NEXT_PUBLIC_SITE_URL=http://localhost:3100 NEXT_PUBLIC_SUPPORT_EMAIL=suporte@exemplo-teste.com`.

Para a Etapa 4, rode o Next.js também com `CRON_SECRET=test-cron-secret SUPABASE_SECRET_KEY=test-service-key`.


Comercial, migração 29 (`p35_agenda_segura.py`): excluir com confirmação, restaurar, desfazer, visita extra (escritório e vendedor) e relatório.
Rode com o Next.js usando `SUPABASE_SECRET_KEY=test-service-key`: `python3 tests/e2e/p35_agenda_segura.py /tmp/fotos` (31 verificações).
