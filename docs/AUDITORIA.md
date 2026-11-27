# TORQ AI — Auditoria final (Etapa 5 + preparação para lançamento)

Data: 27/11/2026 · Responsável técnico: Araújo Tech

## Auditoria de lançamento (fase final)

Revisão feita pensando nos primeiros clientes reais. Problemas encontrados e corrigidos:

| # | Problema | Impacto real | Correção |
|---|---|---|---|
| 1 | Link do e-mail de confirmação/senha falhava quando aberto em outro aparelho (cadastro no computador, e-mail no celular) | Cliente não conseguia ativar a conta | Modelos de e-mail próprios (PT/ES) com `token_hash`, em `supabase/templates/`; Redirect URLs com `/**` |
| 2 | Cliente não era avisado de renovação a pagar nem de atraso (o sistema não envia e-mail de cobrança) | Plano bloqueado sem o cliente perceber | Aviso no topo de todas as telas do sistema, com data e link "Ver como pagar" |
| 3 | Dependência com falha de segurança conhecida (PostCSS dentro do Next.js, nível alto) | Risco no processo de build | Versão corrigida forçada; `npm audit`: 0 vulnerabilidades |
| 4 | Páginas de erro e "não encontrada" padrão do Next.js, em inglês | Aparência amadora num momento de falha | Telas 404 e de erro com a identidade do TORQ AI, PT/ES, código para o suporte |
| 5 | Com site e sistema em domínios separados, o idioma escolhido no site não valia no sistema | Cliente hispânico caía no sistema em português | Idioma gravado no domínio principal |
| 6 | Com domínios separados, o site também oferecia "instalar aplicativo" (abriria fora do app) | Aplicativo instalado com comportamento errado | Instalação só no endereço do sistema |
| 7 | `robots.txt` com campo `Host` fora do padrão | Aviso no Google Search Console | Removido |

Itens verificados sem problema: chaves fora do navegador, RLS em todas as tabelas, funções administrativas fechadas a visitantes,
armazenamento privado, CSP sem bloqueios, limites por plano, isolamento entre oficinas, exclusão e exportação de dados, rotina diária.


## Veredito

**O sistema está completo no código e aprovado em todos os testes automatizados, mas ainda NÃO está pronto para lançamento.**
Faltam testes críticos que só podem ser feitos com os serviços reais (OpenAI, Supabase, e-mail, domínio), com casos reais de
fotos e com a decisão sobre o provedor de pagamento. Eles estão listados na seção 4, com o passo a passo de cada um.

Todos os testes automatizados rodaram num ambiente local que reproduz o Supabase (banco PostgreSQL real com as mesmas regras de
segurança) e a OpenAI (simulador que imita o formato das respostas). Esse simulador **não avalia a qualidade técnica das respostas
da IA** nem substitui a conexão real; ele confere o que o sistema envia, grava, bloqueia e exibe.

---

## 1. O que funciona

| Área | Funcionalidades | Evidência |
|---|---|---|
| Site institucional | Página inicial PT/ES, planos lidos do banco com alternância mensal/anual, Termos de uso, Política de privacidade, Contato com formulário (proteção contra robôs e limite de envios), rodapé com links legais | e2e Etapa 5 |
| Contas | Cadastro, login, confirmação de e-mail, recuperação de senha, Google opcional, idioma, cadastro já com o plano escolhido no site | e2e Etapas 1–3 e 5 |
| Assistente | Especialista com método de diagnóstico, OBD2 (103 códigos), ficha estruturada, fotos, ditado por voz, relatório PDF, histórico | e2e Etapas 3–4 |
| Planos | TORQ FREE (10 consultas, 1 veículo), PLUS (150, 5, fotos/voz/PDF), PRO (600, ilimitados, oficina), BUSINESS (uso justo, oficina com até 5 pessoas). Preços e limites editáveis no painel | banco C1–C12, A5; e2e |
| Assinaturas | Pedido mensal/anual, cobrança, confirmação manual de pagamento, renovação (cobrança gerada antes do vencimento), carência, bloqueio com volta ao FREE, reativação, cancelamento no fim do período e desfazer, histórico, cortesia | banco C1–C12; e2e (fluxo completo pelo navegador) |
| Painel administrativo | Usuários (motoristas/mecânicos), oficinas, OS do mês, diagnósticos, consumo de IA (respostas, fichas, transcrições, PDFs, tokens, minutos de áudio) e custo estimado, assinaturas por plano, em atraso, cobranças pendentes, faturamento do mês e 12 meses, busca de usuários, detalhe, suspender/reativar, confirmar/cancelar cobranças, alterar plano, editar planos, instruções de pagamento, executar rotina, suporte, registros de erro | banco A1–A6, S4; e2e |
| Oficina | Cadastro da oficina (moeda e país), clientes com busca por nome/telefone/placa, veículos com histórico de serviços, OS numeradas com mão de obra e peças, total automático, situações (aberta → entregue), data de fechamento, vínculo com consulta do TORQ AI, PDF da OS, agenda semanal no fuso da oficina, relatórios do mês e CSV, equipe com limite por plano, saída da equipe, somente leitura quando o plano vence | banco W1–W11; e2e |
| Dados pessoais | Exportar dados (JSON), excluir conta (arquivos, dados e oficina), cobranças pagas guardadas sem vínculo (obrigação fiscal) | banco D1–D2; e2e |
| Publicação | Site e sistema em subdomínio (mesma publicação), aplicativo instalável (manifest, ícones, service worker, página offline), SEO (títulos, descrição, canônico, sitemap, robots, imagem de compartilhamento), verificação de saúde | e2e; teste unitário de domínios |
| Segurança | RLS em todas as 21 tabelas, chaves só no servidor, CSP, HSTS, `nosniff`, bloqueio de iframe, funções administrativas fechadas para visitantes, logs sem chaves (90 dias), arquivos privados com links temporários | banco S5 e `auditoria-banco.sql`; e2e |

---

## 2. O que foi testado

| Conjunto | Resultado | O que cobre |
|---|---|---|
| Banco — dados (`rls-tests.sql`) | 12/12 | Isolamento entre usuários, limite de veículos, plano protegido, uso não apagável |
| Banco — arquivos (`media-tests.sql`) | 10/10 | Bucket privado, pasta por usuário, prazo de 12 meses, vínculo com a conversa |
| Banco — Etapa 5 (`commerce-tests.sql`) | 39/39 | Ciclo completo de assinatura e cobrança, administração, oficina (isolamento entre oficinas, equipe, limites, somente leitura), suporte com limite de envio, logs, exclusão de conta |
| Ponta a ponta — Etapas 1 a 3 (`e2e.py`) | 63/63 | Cadastro, login, garagem, assistente, ficha, erros da IA, limites, idioma, celular, chave fora do navegador |
| Ponta a ponta — Etapa 4 (`e2e_midia.py`) | 45/45 | Fotos (sem GPS), ditado, PDF, arquivos, exclusão, limpeza diária |
| Ponta a ponta — Etapa 5 e lançamento (`e2e_etapa5.py`) | 107/107 | Itens das seções 1 e 3 deste documento, em computador e celular (390 px), português e espanhol, sem bloqueios da CSP e sem erros de JavaScript |
| Separação site/sistema (`dominios.test.mts`) | 12/12 | Redirecionamentos entre `site` e `app`; aplicativo instalável só no `app` |
| Dependências (`npm audit --omit=dev`) | 0 vulnerabilidades | — |
| TypeScript, ESLint e build de produção | sem erros | — |

### Correções feitas durante os testes desta etapa

- **Botão Parar do assistente podia reenviar a mensagem** se fosse tocado no instante em que virava o botão Enviar. Corrigido (os dois botões não compartilham mais o mesmo elemento).
- Formulário da OS mostrava a situação antiga depois de salvar (comportamento do React 19). Corrigido: os campos mostram o valor salvo.
- Confirmação de pagamento e resposta de chamado no painel admin não davam retorno visível. Corrigido.
- Lista de usuários do painel admin falhava ao abrir (componente de interface usado no servidor). Corrigido.
- Criar a oficina podia ser recusado pela regra de leitura do banco. Corrigido na regra.
- Exclusão de conta apagava também cobranças pagas, contrariando a política de privacidade. Corrigido: ficam guardadas sem vínculo com a conta.
- Visitantes podiam chamar funções administrativas (que recusavam por dentro). Agora nem têm permissão de chamá-las.

---

## 3. Segurança, arquivos e dados — conferência

| Item | Situação |
|---|---|
| Permissões e autenticação | Sessão validada no servidor a cada requisição; áreas `/painel`, `/garagem`, `/assistente`, `/conta`, `/oficina`, `/admin` exigem login; `/admin` responde 404 para quem não é administrador; APIs recusam conta suspensa (403) |
| RLS | Ativo nas 21 tabelas; nenhuma tabela pública sem RLS (`auditoria-banco.sql`, bloco 1). Usuário não altera o próprio plano nem a suspensão (bloco 8) |
| Armazenamento privado | Bucket `attachments` privado; cada usuário só acessa a própria pasta; arquivos vencidos ilegíveis; links assinados de curta duração; tipo real conferido no servidor |
| Chaves de API | `OPENAI_API_KEY` e `SUPABASE_SECRET_KEY` só no servidor; teste automático confirma que não aparecem nos arquivos do navegador; `/api/health` não revela chaves |
| Logs e erros | Erros da IA classificados e mostrados ao usuário sem inventar respostas; registros em `app_events` (com remoção de chaves e tokens) e nos logs da Vercel com prefixo `[TORQ AI]`; limpeza após 90 dias |
| Backups e monitoramento | Procedimento em `docs/PUBLICACAO.md` (seção 7): backup diário do Supabase Pro, cópia semanal com `supabase db dump`, monitor de `/api/health` |

---

## 4. Testes críticos pendentes (bloqueiam o lançamento)

| # | Teste | Como fazer | Por que não foi feito aqui |
|---|---|---|---|
| 1 | Conexão real com a OpenAI e qualidade das respostas | `npm run testar-conexao` e `npm run testar-diagnosticos`; um mecânico avalia o relatório | Exige a sua chave da OpenAI; o ambiente de desenvolvimento não acessa a internet |
| 2 | Sistema completo no Supabase real | Aplicar as 4 migrações, rodar `scripts/auditoria-banco.sql` e `npm run validar-sistema` (inclui as verificações da Etapa 5) | Exige o seu projeto Supabase |
| 3 | Ditado por voz real | `validacao/audio-teste.m4a` + `npm run testar-conexao` | Exige chave real e gravação real |
| 4 | Análise de fotos com casos reais | `npm run validar-imagens` com 10+ casos autorizados por oficinas, avaliados por um mecânico | Exige fotos reais autorizadas (não foram usadas imagens fictícias como casos reais) |
| 5 | E-mails de cadastro e recuperação | SMTP próprio no Supabase; testar cadastro e "esqueci a senha" em PT e ES | Exige o domínio e o SMTP |
| 6 | Teste manual em celular real (Android e iPhone) | `docs/GUIA-CONFIGURACAO.md`, seção 9.3, incluindo instalar o aplicativo | Testado com Chrome em modo celular; aparelhos reais (Safari/iOS) só depois de publicado com HTTPS |
| 7 | Pagamento | Fluxo manual pronto e testado; para cartão automático, escolher o provedor (`docs/PAGAMENTOS.md`) e fazer a integração com as chaves de teste dele | Depende da sua escolha e da aprovação da conta de comerciante |
| 8 | Revisão jurídica | Advogado revisa Termos e Privacidade (`lib/legal/content.ts`) e você preenche os dados da empresa | Decisão e responsabilidade legal da empresa |

---

## 5. O que depende de configuração externa

- **Supabase:** migrações, auditoria, primeiro administrador, URLs de autenticação, SMTP, plano Pro (backups).
- **Vercel:** variáveis de ambiente (incluindo `CRON_SECRET` e `SUPABASE_SECRET_KEY`), domínios `site` e `app`, Cron Job.
- **OpenAI:** chave de produção, limite mensal de gastos, conferência dos preços para a estimativa do painel.
- **Domínio/DNS:** registros indicados pela Vercel; Google Search Console.
- **Conteúdo:** fotografias reais da página inicial (`public/images/`), dados da empresa e de atendimento, instruções de pagamento.
- **Pagamentos:** provedor e conta de comerciante (quando quiser cobrança automática por cartão).

---

## 6. Possíveis problemas e limitações conhecidas

1. **Cobrança é manual por enquanto.** Cada pagamento precisa ser confirmado no painel. Com muitos clientes, integre um provedor.
2. **Plano gratuito do Supabase** não tem backup automático e pausa o projeto após 7 dias sem uso. Use o plano Pro em produção.
3. **E-mail padrão do Supabase** tem limite baixo de envios por hora; sem SMTP próprio, cadastros podem não receber a confirmação.
4. **Custo da IA no painel é estimativa** (preços configurados em variáveis). O valor oficial está em platform.openai.com > Usage.
5. **Duração das funções na Vercel:** o assistente pede até 120 s. Em planos com limite menor, respostas longas podem ser cortadas.
6. **Fuso da agenda** é definido pelo país da oficina (Paraguai: Assunção; Brasil: São Paulo). Oficinas em outros fusos do Brasil verão o horário de Brasília.
7. **Painel administrativo só em português** (uso interno).
8. **CSP com `'unsafe-inline'` para scripts:** exigência do Next.js sem nonce. Scripts de outros domínios continuam bloqueados.
9. **Fotos da página inicial** ainda não foram fornecidas; o site mostra um bloco grafite no lugar.
10. **Análise de ruído do motor** ficou para uma etapa futura (decisão da Etapa 4).
11. **Excluir a conta de quem é responsável por uma oficina apaga os dados da oficina** (clientes, OS, agenda). O aviso aparece antes da confirmação.
12. Sem CAPTCHA no cadastro: o Supabase limita tentativas, mas se aparecerem cadastros automáticos, ative a proteção (hCaptcha/Turnstile) no Supabase.
13. O Supabase devolve no máximo 1.000 linhas por consulta: listas de seleção de clientes/veículos de oficinas com mais que isso ficam incompletas (não afeta o piloto).
14. Não há e-mail automático ao administrador quando chega pedido, pagamento ou chamado: confira o painel diariamente.
15. Os testes automatizados usam um simulador da API do Supabase; diferenças pontuais com o serviço real são cobertas por `npm run validar-sistema`.

---

## 7. Instruções de publicação

Passo a passo completo em **`docs/PUBLICACAO.md`** (Supabase, Vercel, domínios, PWA, SEO, pagamentos, monitoramento,
backups, revisão jurídica e checklist final). Configuração e validação com as chaves reais em **`docs/GUIA-CONFIGURACAO.md`**.

Ordem recomendada:

1. Supabase: migrações → auditoria → primeiro admin → URLs → SMTP.
2. Computador: `.env.local` → `testar-conexao` → `testar-diagnosticos` → `validar-sistema`.
3. Vercel: variáveis → domínios → deploy → `validar-sistema` contra o domínio publicado.
4. Painel admin: instruções de pagamento e preços.
5. Testes manuais no celular (seção 9.3 do guia) e validação de fotos com casos reais.
6. Revisão jurídica → divulgação.
