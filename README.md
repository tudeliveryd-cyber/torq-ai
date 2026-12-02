# TORQ AI

Plataforma de inteligência automotiva para mecânicos e oficinas.
Next.js 15 · TypeScript · Tailwind CSS · Supabase (PostgreSQL + Auth) · OpenAI (Responses API).

> **Publicar no domínio próprio:** siga o [GUIA-PUBLICACAO-TORQ-AI.md](GUIA-PUBLICACAO-TORQ-AI.md).
>
> **Primeira vez?** Siga o [Guia de configuração e validação](docs/GUIA-CONFIGURACAO.md): ele explica,
> passo a passo, como criar a chave da OpenAI, configurar as variáveis no computador e na Vercel e validar tudo.
> Para colocar no ar com domínio próprio: [Publicação](docs/PUBLICACAO.md). Situação atual, testes e pendências:
> [Auditoria final](docs/AUDITORIA.md). Cobrança: [Pagamentos](docs/PAGAMENTOS.md). O que falta para lançar: [Checklist de lançamento](docs/LANCAMENTO.md).

## Status

| Etapa | Conteúdo | Status |
|---|---|---|
| 1 | Base do projeto, sistema visual, página inicial (PT/ES) | Concluída |
| 2 | Cadastro e login, painel, garagem, assistente com histórico | Concluída |
| 3 | Especialista automotivo: método de diagnóstico, OBD2, PT/ES, ficha de diagnóstico | Concluída |
| 3.1 | Validação real: testes de conexão, diagnóstico e sistema; tratamento de erros da IA | Concluída (aguardando execução com as chaves reais) |
| 4 | Análise por foto, ditado por voz, relatório PDF, arquivos privados (12 meses) | Concluída (aguardando validação com casos reais) |
| 5 | Planos e assinaturas, painel administrativo, área da oficina, segurança, PWA, SEO, páginas legais, publicação | Concluída no código e nos testes automatizados (aguardando validação com os serviços reais — veja a auditoria) |

## Início rápido

Requisitos: Node.js 20 ou superior, projeto no Supabase, chave da OpenAI com créditos.

```bash
npm install
cp .env.example .env.local     # Windows: copy .env.example .env.local
# preencha o .env.local (veja o guia)
npm run dev                    # http://localhost:3000
```

Banco de dados: a partir da migração 36, as migrações novas rodam sozinhas pelo GitHub Actions (workflow "Migrações do Supabase": branch `homologacao` → homologação, `main` → produção; veja `docs/migracoes-automaticas.md`). Para montar um banco do zero, no Supabase, **SQL Editor**, rode na ordem os arquivos de `supabase/migrations/`:

1. `20261127000001_init.sql` (tabelas, planos e segurança)
2. `20261127000002_diagnosis.sql` (ficha de diagnóstico)
3. `20261127000003_media.sql` (fotos, gravações, relatórios e armazenamento privado)
4. `20261127000004_commerce.sql` (planos, assinaturas, administração, oficina, suporte, exclusão de conta)
5. `20261128000005_planos_pagos.sql` (somente planos pagos: START, PRO e BUSINESS; foco em mecânicos e oficinas)
6. `20261128000006_permissoes_api.sql` (acesso da API às tabelas; projetos novos do Supabase não liberam sozinhos)
7. `20261128000007_tipo_oficina.sql` (novo tipo de conta Oficina — rode **sozinho**)
8. `20261128000008_tipos_de_conta.sql` (só Mecânico e Oficina: planos por tipo, permissões e área da oficina)
9. `20261128000009_novos_precos.sql` (START 19,90 · PRO 39,90 · BUSINESS 99,90; anual = 10 meses)
10. `20261128000010_tipos_de_veiculo.sql` (carro, caminhonete, caminhão, ônibus, moto e máquina agrícola)
11. `20261128000011_plano_heavy.sql` (segmento Pesados e plano TORQ HEAVY; carreta e máquina pesada)

Depois, rode `scripts/auditoria-banco.sql` (só leitura) e crie o primeiro administrador (veja `docs/PUBLICACAO.md`).

Autenticação: em **Authentication > URL Configuration**, defina **Site URL** e adicione
`http://localhost:3000/**` (e `https://app.seudominio.com/**` em produção) em **Redirect URLs**.
Em **Authentication > Emails**, use os modelos de `supabase/templates/`.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Roda o sistema no computador |
| `npm run build` / `npm start` | Gera e roda a versão de produção |
| `npm run testar-conexao` | Teste real: chave, acesso ao modelo, resposta e streaming |
| `npm run testar-diagnosticos` | 11 cenários reais com veículos e sintomas diferentes; gera relatório em `relatorios/` |
| `npm run validar-sistema` | Sistema completo: API, OpenAI e conferência no Supabase (requer conta de teste) |
| `npm run validar-sistema -- --esperar-falha-ia` | Confere o tratamento de falhas da IA (com chave inválida temporária) |
| `npm run validar-imagens` | Análise por foto com casos reais autorizados (veja `validacao/README.md`) |
| `npm run typecheck` / `npm run lint` | Verificação do código |
| `python3 scripts/marca/gerar-marca.py` | Gera logotipo, favicon, ícones do aplicativo e imagens dos PDFs a partir do logotipo oficial (`brand/`) |
| `scripts/auditoria-banco.sql` | Auditoria de segurança do banco (rodar no SQL Editor do Supabase) |

## Variáveis de ambiente

| Variável | Obrigatória | Segredo | Descrição |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | sim | não | Endereço do site institucional |
| `NEXT_PUBLIC_APP_URL` | não | não | Endereço do sistema em subdomínio próprio (ex.: `https://app.seudominio.com`) |
| `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_LEGAL_ID`, `NEXT_PUBLIC_LEGAL_ADDRESS` | recomendado | não | Empresa responsável (Termos e Privacidade) |
| `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_WHATSAPP` | recomendado | não | Atendimento exibido em Contato |
| `AI_PRICE_INPUT_PER_MTOK`, `AI_PRICE_OUTPUT_PER_MTOK`, `AI_PRICE_TRANSCRIBE_PER_MIN` | não | não | Preços da OpenAI para a estimativa de custo no painel admin |
| `NEXT_PUBLIC_SUPABASE_URL` | sim | não | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | não | Publishable key (ou anon key) do Supabase |
| `OPENAI_API_KEY` | sim | **sim** | Chave da OpenAI, usada só no servidor |
| `OPENAI_MODEL` | não | não | Modelo do chat (padrão `gpt-6.2-sol`) |
| `OPENAI_REASONING_EFFORT` | não | não | `low` (padrão), `medium` ou `high` |
| `OPENAI_DIAGNOSIS_MODEL` | não | não | Modelo da ficha (padrão: o mesmo do chat) |
| `OPENAI_TRANSCRIBE_MODEL` | não | não | Modelo do ditado por voz (padrão `gpt-transcribe`) |
| `CRON_SECRET` | na hospedagem | **sim** | Protege a rotina diária (cobrança, limpeza de arquivos e registros) |
| `SUPABASE_SECRET_KEY` | na hospedagem | **sim** | Usada só pela rotina diária (`/api/cron/limpeza`) |
| `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` | não | não | `true` para mostrar o login com Google |
| `TORQ_TESTE_EMAIL`, `TORQ_TESTE_SENHA`, `TORQ_APP_URL` | só para `validar-sistema` | senha: sim | Conta de teste; nunca cadastre na hospedagem |

## Funcionalidades

- **Contas**: cadastro e login com e-mail e senha, confirmação de e-mail, recuperação de senha, Google opcional.
- **Painel**: consultas do mês, veículos e consultas recentes.
- **Garagem**: veículos com marca, modelo, ano, motorização, combustível, quilometragem e placa; histórico por veículo.
- **Especialista TORQ AI**: conversa como um técnico experiente, pergunta antes de levantar hipóteses, identifica o veículo, interpreta códigos OBD2, responde em português ou espanhol, diz quando faltam dados e alerta sobre riscos de segurança.
- **Ficha de diagnóstico**: situação, veículo, sintomas, códigos com definição SAE, causas com probabilidade, testes recomendados, o que falta saber e próximo passo; salva na conversa.
- **Análise por foto** (plano Motorista ou superior): até 4 fotos por mensagem; o navegador reduz para 2048 px e remove os metadados (inclusive GPS); o especialista descreve o que é visível, separa fatos de hipóteses e diz as limitações da imagem.
- **Ditado por voz**: grava até 2 minutos, transcreve com `gpt-transcribe` (vocabulário automotivo, PT/ES) e coloca o texto no campo para o usuário conferir antes de enviar.
- **Relatório PDF**: gerado a partir da ficha, com logotipo TORQ AI, dados do veículo, sintomas, códigos OBD2, causas, testes recomendados, fotos, pendências e observações de segurança.
- **Fotos e gravações**: armazenamento privado, prazo de guarda de 12 meses, exclusão a qualquer momento (individual ou total) em Conta > Fotos e gravações; limpeza diária automática.
- **Planos**: TORQ START, PRO e BUSINESS (sem plano grátis; conta nova fica aguardando pagamento), lidos do banco (preços mensal e anual, limites de consultas, veículos e equipe, recursos). Limites aplicados no servidor e no banco.
- **Assinaturas**: pedido mensal ou anual, cobrança, confirmação de pagamento, renovação automática da cobrança, carência, bloqueio e reativação, cancelamento no fim do período, histórico. Pagamento manual (transferência/QR/Pix) pronto; integração com provedor depende da escolha (veja `docs/PAGAMENTOS.md`).
- **Painel administrativo** (`/admin`): usuários (motoristas e mecânicos), oficinas, diagnósticos, consumo e custo estimado da IA, assinaturas, faturamento, cobranças, planos, suspensão de contas, cortesias, chamados de suporte e registros de erro. O administrador não vê o conteúdo das conversas.
- **Oficina** (TORQ PRO e BUSINESS): clientes, veículos dos clientes com histórico, ordens de serviço com mão de obra e peças, total automático, situação, vínculo com a consulta do TORQ AI, OS em PDF, agenda semanal no fuso da oficina, relatórios do mês com exportação CSV, equipe (BUSINESS) e modo somente leitura quando o plano vence.
- **Dados pessoais**: exportação em JSON e exclusão da conta pelo próprio usuário (Conta > Seus dados).
- **Publicação**: site institucional e sistema em subdomínio, aplicativo instalável (PWA) com página offline, SEO (sitemap, robots, imagem de compartilhamento), Termos de uso, Política de privacidade e Contato.

## Segurança

- A chave da OpenAI só existe no servidor (`lib/ai/openai.ts` importa `server-only`). Um teste automático confirma que ela não aparece em nenhum arquivo enviado ao navegador.
- Row Level Security em todas as tabelas: cada usuário só acessa os próprios dados. A chave secreta do Supabase é usada apenas pela limpeza diária, no servidor.
- Conversas enviadas à OpenAI com `store: false` e identificador anônimo do usuário.
- Arquivos no Supabase Storage em bucket privado: cada usuário só envia, vê e apaga a própria pasta; arquivos vencidos deixam de ser legíveis; o tipo real do arquivo é conferido no servidor; exibição por links assinados de curta duração.
- Cabeçalhos de segurança: Content-Security-Policy (o navegador só fala com o próprio site e com o Supabase), HSTS, `nosniff`, bloqueio de iframe.
- Painel administrativo protegido no banco (funções `admin_*` verificam o administrador; visitantes não conseguem nem chamá-las) e no servidor (página 404 para quem não é admin).
- Registros técnicos sem chaves (as chaves são removidas antes de gravar) e guardados por 90 dias. Verificação de saúde em `/api/health` para monitoramento.
- Falhas da IA nunca viram resposta: o usuário vê uma mensagem de erro, a mensagem e a conversa são desfeitas e a consulta não é descontada. O log do servidor mostra a causa exata (`[TORQ AI] ...`).

## Estrutura

```
app/
  (site)/                    página inicial e autenticação
  (app)/                     área logada: painel, assistente, garagem, oficina, conta
  admin/                     painel administrativo
  api/oficina/               PDF da OS e exportação CSV
  api/conta/exportar/        cópia dos dados pessoais
  api/health/                verificação de saúde
  api/assistant/             chat com a OpenAI (streaming)
  api/assistant/diagnosis/   ficha de diagnóstico
  auth/callback/             retorno dos links de e-mail e do Google
  actions/                   ações do servidor
components/                  app, assistant, auth, site, ui, brand
lib/
  ai/                        cliente OpenAI, requisição do chat, instruções, ficha, erros
  obd/                       referência de códigos OBD2
  media/                     limites, validação e armazenamento de fotos e gravações
  pdf/                       relatório PDF (layout, textos PT/ES e fontes)
  supabase/                  clientes e tipos
  i18n/                      português e espanhol
  validations/               validação dos formulários
middleware.ts                sessão e proteção das rotas
supabase/migrations/         SQL do banco
scripts/                     testes reais (conexão, diagnósticos, sistema)
tests/                       testes automatizados (banco e ponta a ponta)
docs/                        configuração, publicação, pagamentos e auditoria
validacao/                   casos reais para validar a análise por foto (fotos fora do Git)
vercel.json                  agendamento da limpeza diária
```

## Testes automatizados

Veja `tests/README.md`. Resultado desta entrega: **12 + 10 + 39** verificações de segurança do banco (dados, armazenamento, comércio/oficina),
**63/63 + 45/45 + 107/107** testes de ponta a ponta e **12/12** testes da separação site/sistema.
Esses testes usam um simulador da OpenAI (só na pasta `tests/`) para conferir o que o servidor envia e como trata
respostas e falhas, sem gastar créditos. A validação com a OpenAI real é feita pelos comandos da seção acima.

---
Desenvolvido por Araújo Tech.
