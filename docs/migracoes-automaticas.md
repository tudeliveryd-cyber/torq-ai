# Migrações automáticas do Supabase

A partir da migração 35, ninguém precisa mais abrir o SQL Editor.

- Quando um PR com migração nova entra na branch `homologacao`, o GitHub roda a migração sozinho no banco **torq-ai-homologacao**.
- Quando entra na `main`, roda no banco **torq-ai** (produção). Antes, ele confere se a mesma migração já rodou na homologação. Se não rodou, ele para e não mexe na produção.
- As migrações rodadas à mão são só anotadas como "já feitas" e **nunca rodam de novo**: na homologação, da 1 à 35; na produção, da 1 à 34. A 35 vai rodar sozinha na produção quando chegar na `main`.
- O controle fica numa tabela à parte, `torq_migracoes.aplicadas`, fora do esquema `public` (o app não enxerga).
- Se uma migração der erro, ele para ali e as próximas não rodam. Dá para ver o erro em **Actions > Migrações do Supabase**.

Arquivos: `.github/workflows/migracoes-supabase.yml` e `scripts/aplicar-migracoes.sh`.

## Configuração (uma vez só, pelo iPhone)

São 2 segredos no GitHub, um para cada banco. Faça primeiro o da homologação.

### 1. Pegar a "string de conexão" no Supabase

1. No Safari, entre em supabase.com e abra o projeto **torq-ai-homologacao**.
2. Toque no botão **Connect** (no topo da página do projeto).
3. Na aba **Connection String**, escolha o tipo **URI** e o método **Session pooler**.
   (Não use "Direct connection": o GitHub não consegue ligar nela.)
4. Copie o texto. Ele é parecido com:
   `postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`
5. Cole no app Notas e troque `[YOUR-PASSWORD]` (inclusive os colchetes) pela senha do banco.
   - Não lembra a senha? **Project Settings > Database > Reset database password**. Use uma senha só com letras e números (sem `@`, `#`, `/` etc.), para não quebrar o texto. O app TORQ AI não usa essa senha, então trocar não derruba nada.

### 2. Guardar como segredo no GitHub

1. No Safari, abra: https://github.com/tudeliveryd-cyber/torq-ai/settings/secrets/actions/new
   (o app do GitHub não tem essa tela; use o Safari).
2. **Name**: `SUPABASE_DB_URL_HOMOLOGACAO`
3. **Secret**: cole o texto do passo 1 (já com a senha).
4. Toque em **Add secret**.
5. Apague o texto do app Notas.

### 3. Repetir para a produção

Faça os passos 1 e 2 de novo com o projeto **torq-ai**, salvando com o nome `SUPABASE_DB_URL_PRODUCAO`.

### 4. Testar

Abra https://github.com/tudeliveryd-cyber/torq-ai/actions/workflows/migracoes-supabase.yml, toque em **Run workflow**, escolha a branch `homologacao` e confirme. Em cerca de 1 minuto deve aparecer um check verde com "Nenhuma migração nova. Banco já está em dia." Isso só cria a tabelinha de controle e anota as migrações já rodadas à mão.

**Nunca cole a senha nem a string de conexão no chat.** Ela fica só no GitHub, guardada de forma secreta.

## Se faltar algum segredo

O workflow não falha: ele só avisa "Falta o segredo ..." e não aplica nada.

Se alguma migração nova (35 em diante) for rodada à mão no SQL Editor, avise antes de ligar a automação, para ela ser anotada como "já feita" e não rodar de novo.
