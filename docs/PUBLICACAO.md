# Publicação do TORQ AI

Roteiro para colocar o site e o sistema no ar com domínio próprio. Siga na ordem.
Exemplo usado aqui: site em `https://torqai.com` e sistema em `https://app.torqai.com` (troque pelo seu domínio).

---

## 1. Supabase (banco, login e arquivos)

1. Crie o projeto (região mais próxima: **São Paulo**).
   **Recomendado para produção: plano Pro.** O plano gratuito não tem backup automático e pausa o projeto
   após uma semana sem uso.
2. **SQL Editor**: rode, na ordem, os 4 arquivos de `supabase/migrations/`:
   1. `20261127000001_init.sql`
   2. `20261127000002_diagnosis.sql`
   3. `20261127000003_media.sql`
   4. `20261127000004_commerce.sql` (planos, assinaturas, administração, oficina, suporte, exclusão de conta)
3. Rode `scripts/auditoria-banco.sql` e confira cada resultado com o "esperado" escrito no arquivo
   (nenhuma tabela sem RLS, bucket `attachments` privado, nenhuma função administrativa aberta a visitantes).
4. **Authentication > URL Configuration**
   - Site URL: `https://app.torqai.com`
   - Redirect URLs: `https://app.torqai.com/**` (com os dois asteriscos; e `http://localhost:3000/**` para testes no computador)
5. **Authentication > Emails**:
   - **Templates**: cole os modelos de `supabase/templates/` (confirmação de cadastro e redefinição de senha, em PT e ES).
     Eles fazem o link funcionar mesmo quando o e-mail é aberto em outro aparelho. Instruções e assuntos em `supabase/templates/README.md`.
   - **SMTP Settings**: configure um **SMTP próprio** (ex.: o e-mail do domínio, Resend, Brevo, Amazon SES).
     O envio padrão do Supabase tem limite baixo por hora e serve só para testes.
6. **Project Settings > API Keys**: copie a *Project URL*, a *Publishable key* e a *Secret key* (esta só vai para a Vercel).

### Primeiro administrador

Cadastre-se pelo sistema com o seu e-mail e confirme. Depois, no **SQL Editor**:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'seu-email@dominio.com';
```

Saia e entre de novo: o item **Administração** aparece no menu (no celular, em **Conta**). Para remover alguém:
`delete from public.admins where user_id = (select id from auth.users where email = '...');`

---

## 2. Vercel (hospedagem)

1. Importe o projeto (GitHub ou `vercel deploy`).
2. **Settings > Environment Variables** (ambiente *Production*):

| Nome | Valor |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://torqai.com` |
| `NEXT_PUBLIC_APP_URL` | `https://app.torqai.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL do Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `OPENAI_API_KEY` | chave de produção da OpenAI (**marque como Sensitive**) |
| `OPENAI_MODEL` | `gpt-6.2-sol` |
| `OPENAI_REASONING_EFFORT` | `low` |
| `OPENAI_TRANSCRIBE_MODEL` | `gpt-transcribe` |
| `CRON_SECRET` | frase longa e aleatória (40+ caracteres) (**Sensitive**) |
| `SUPABASE_SECRET_KEY` | Secret key do Supabase (**Sensitive**) |
| `NEXT_PUBLIC_LEGAL_NAME` | razão social da empresa responsável |
| `NEXT_PUBLIC_LEGAL_ID` | RUC / CNPJ |
| `NEXT_PUBLIC_LEGAL_ADDRESS` | endereço (cidade, país) |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | e-mail de atendimento |
| `NEXT_PUBLIC_SUPPORT_WHATSAPP` | WhatsApp com código do país, só números (opcional) |
| `AI_PRICE_INPUT_PER_MTOK` / `AI_PRICE_OUTPUT_PER_MTOK` / `AI_PRICE_TRANSCRIBE_PER_MIN` | preços atuais da OpenAI, para a estimativa de custo no painel |

   As variáveis `NEXT_PUBLIC_*` entram no código **no momento do deploy**: depois de alterar qualquer uma, faça **Redeploy**.
   **Não** cadastre `OPENAI_BASE_URL` nem `TORQ_TESTE_*` na hospedagem.
3. Deploy. Confira em **Settings > Cron Jobs** que `/api/cron/limpeza` aparece (uma vez por dia).
   Essa rotina faz: renovação/atraso/bloqueio das assinaturas, exclusão de fotos e gravações vencidas e de registros técnicos com mais de 90 dias.

> O assistente pede até 120 s por resposta e o relatório PDF até 60 s. Confira se o limite de duração de funções do seu plano Vercel comporta isso.

---

## 3. Domínio, site e subdomínio do sistema

Na Vercel, **Settings > Domains**, adicione os dois endereços **no mesmo projeto**:

- `torqai.com` (e `www.torqai.com` redirecionando para ele) → site institucional
- `app.torqai.com` → sistema

No provedor do domínio (registro DNS), crie os registros que a Vercel mostrar (normalmente `A` para o domínio raiz e `CNAME` para `www` e `app`).
O certificado HTTPS é emitido automaticamente.

Como funciona: a mesma publicação atende os dois endereços. Quem acessa `torqai.com/entrar`, `/cadastro`, `/painel` etc. é levado
para `app.torqai.com`; quem abre `app.torqai.com` vai direto para o painel. Termos, privacidade e contato abrem nos dois.

Para usar **um endereço só**, deixe `NEXT_PUBLIC_APP_URL` igual ao `NEXT_PUBLIC_SITE_URL`.

---

## 4. Aplicativo instalável (PWA)

Nada a configurar: com HTTPS, o navegador oferece "Instalar aplicativo" / "Adicionar à tela inicial".

- **Android (Chrome):** menu ⋮ > *Instalar aplicativo*.
- **iPhone (Safari):** botão Compartilhar > *Adicionar à Tela de Início*.

O aplicativo abre direto no painel, em tela cheia, com o ícone do TORQ AI. Sem internet, mostra uma página de aviso.
Por segurança, nenhuma página com dados do usuário fica guardada no aparelho.

---

## 5. SEO e compartilhamento

Já incluídos: título e descrição por página, imagem de compartilhamento (`/opengraph-image`), `robots.txt` (bloqueia áreas
privadas e a API), `sitemap.xml` e endereço canônico. Depois de publicar:

1. Google Search Console: adicione `torqai.com`, confirme a propriedade pelo DNS e envie `https://torqai.com/sitemap.xml`.
2. Teste o compartilhamento colando o endereço no WhatsApp: deve aparecer a imagem com o logotipo e o título.
3. Fotos da página inicial: coloque as fotografias reais em `public/images/` com os nomes `hero-engine.jpg`, `driver.jpg` e `workshop.jpg`
   (sem elas, o site mostra um bloco grafite no lugar). Use fotos próprias ou com licença de uso comercial.

---

## 6. Pagamentos

Veja `docs/PAGAMENTOS.md`. Para começar a vender com o fluxo manual:

1. **Admin > Configurações**: escreva as instruções de pagamento (conta bancária, QR, Pix, prazo, para onde enviar o comprovante).
2. Confira preços e limites em **Admin > Planos**.
3. Quando um cliente pagar: **Admin > Usuários > cliente > Confirmar pagamento**.

---

## 7. Monitoramento e backups

**Saúde do sistema:** `https://app.torqai.com/api/health` responde `200` com `"status":"ok"` quando o sistema e o banco estão
funcionando (não mostra nenhuma chave). Cadastre esse endereço num monitor gratuito (UptimeRobot, Better Stack) com alerta por e-mail/WhatsApp.

**Erros:**
- Vercel > projeto > **Logs**, filtrando por `[TORQ AI]`;
- **Admin > Registros** (erros registrados pelo sistema, guardados por 90 dias);
- **Admin > Visão geral**: erros nas últimas 24 h e consumo de IA.

**Custos da IA:** defina um limite mensal em platform.openai.com > *Settings > Limits* e confira *Usage* semanalmente.

**Backups:**
- Supabase Pro faz backup diário do banco (7 dias). Para guardar uma cópia fora do Supabase, uma vez por semana:
  `npx supabase db dump --db-url "<connection string>" -f backup-AAAA-MM-DD.sql` (connection string em *Project Settings > Database*).
  Guarde o arquivo em local seguro (ele contém dados pessoais).
- Os backups do banco **não incluem os arquivos do Storage** (fotos e gravações). Eles são temporários (12 meses) por definição;
  se quiser cópia, baixe periodicamente pelo painel do Supabase.
- Teste uma restauração ao menos uma vez (em um projeto separado) antes de depender dela.

---

## 8. Revisão jurídica (antes de divulgar)

Os textos de **Termos de uso** e **Política de privacidade** (`lib/legal/content.ts`) foram escritos com base na Ley 7593/2025
(proteção de dados, Paraguai), na LGPD (Brasil) e nas leis de defesa do consumidor dos dois países, mas **precisam ser revisados por
um advogado** antes do lançamento, principalmente: identificação da empresa, política de reembolso (7 dias na primeira contratação),
foro, transferência internacional de dados e os prazos de guarda. Atualize `LEGAL_UPDATED` no mesmo arquivo a cada alteração.

---

## 9. Checklist de publicação

- [ ] 4 migrações aplicadas; `auditoria-banco.sql` conferido
- [ ] Primeiro administrador criado
- [ ] SMTP próprio configurado; e-mails de confirmação e recuperação testados
- [ ] Variáveis na Vercel (incluindo `CRON_SECRET`, `SUPABASE_SECRET_KEY`, dados da empresa e suporte) e redeploy
- [ ] Domínios `torqai.com` e `app.torqai.com` com HTTPS
- [ ] Redirect URLs do Supabase com o domínio do sistema
- [ ] `npm run validar-sistema` contra o domínio publicado (`TORQ_APP_URL=https://app.torqai.com`): sem FALHA
- [ ] Instruções de pagamento e preços conferidos no painel
- [ ] Cron Job ativo na Vercel
- [ ] Monitor de `/api/health` ativo; limite de gastos na OpenAI
- [ ] Plano Pro no Supabase (ou rotina de backup manual semanal)
- [ ] Termos e privacidade revisados por advogado; dados da empresa preenchidos
- [ ] Fotos reais da página inicial em `public/images/`
- [ ] Teste completo no celular (seção 9.3 do `docs/GUIA-CONFIGURACAO.md`), incluindo instalar o aplicativo
