# TORQ AI — O que falta para lançar (resumo)

A versão completa e marcável deste checklist está no documento online "TORQ AI — Checklist de lançamento".
Este arquivo é o resumo que acompanha o código. O sistema só será considerado pronto depois da seção 7 aprovada com os serviços reais.

## 1. Configurações técnicas
- Supabase Pro (São Paulo); 4 migrações; `scripts/auditoria-banco.sql` conferido
- Redirect URLs `https://app.SEUDOMINIO/**`; modelos de e-mail de `supabase/templates/`; SMTP próprio; "Confirm email" ligado
- Primeiro administrador (SQL em `docs/PUBLICACAO.md`)
- OpenAI: limite mensal de gastos; preços `AI_PRICE_*`
- Vercel: Cron Job ativo; funções de até 120 s
- Monitor de `/api/health`; cópia semanal do banco

## 2. Contas e chaves
Supabase (URL, Publishable key, **Secret key**), OpenAI (**API key**), Vercel, registrador do domínio,
e-mail do domínio + SMTP (**senha**), `CRON_SECRET` (**gerar**), conta de teste para os scripts, provedor de pagamento (depois).
Segredos só na Vercel e no `.env.local`, guardados num gerenciador de senhas.

## 3. Domínio e hospedagem
Escolher e registrar o domínio; variáveis na Vercel; domínios `SEUDOMINIO`, `www` e `app`; DNS e HTTPS;
`NEXT_PUBLIC_SITE_URL`/`NEXT_PUBLIC_APP_URL` + Redeploy; URLs no Supabase; SPF/DKIM; Search Console.

## 4. Pagamentos
Para lançar: conta bancária, instruções em Admin > Configurações, regra de cotação US$/guaraní, preços e carência,
emissão de fatura com o contador, conferência diária das cobranças. Depois: provedor (ver `docs/PAGAMENTOS.md`).

## 5. Dados da empresa
`NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_LEGAL_ID` (RUC), `NEXT_PUBLIC_LEGAL_ADDRESS`, `NEXT_PUBLIC_SUPPORT_EMAIL`,
`NEXT_PUBLIC_SUPPORT_WHATSAPP`; horário do suporte; fotos reais em `public/images/` (`hero-engine.jpg`, `driver.jpg`, `workshop.jpg`).

## 6. Termos e privacidade
Revisão por advogado de `/termos` e `/privacidade` (`lib/legal/content.ts`): reembolso de 7 dias, foro, idade mínima,
prazos de guarda, fornecedores e transferência internacional. Termo de autorização das fotos para o piloto.

## 7. Testes finais em produção
1. `testar-conexao` · 2. `testar-diagnosticos` (avaliado por mecânico) · 3. `validar-sistema` no domínio · 4. falha da IA ·
5. auditoria do banco · 6. e-mails abertos em outro aparelho · 7. `validar-imagens` com 10+ casos reais ·
8. um pagamento real · 9. rotina diária · 10. Android e iPhone reais · 11. oficina parceira · 12. monitor e backup.

## Depois: piloto
30 dias com 5 a 10 oficinas/mecânicos no plano PRO como cortesia, grupo de WhatsApp, acompanhamento semanal no painel,
conversão em clientes pagantes. Durante o piloto, só correções — sem novas funcionalidades.
