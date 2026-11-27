# Guia de configuração e validação do TORQ AI

Este guia leva o TORQ AI do zero até a validação com a OpenAI e o Supabase reais.
Siga na ordem. Tempo estimado: 30 a 40 minutos.

---

## 1. Antes de começar: o que é segredo e o que não é

| Variável | Onde é usada | É segredo? |
|---|---|---|
| `OPENAI_API_KEY` | só no servidor | **Sim.** Quem tiver essa chave gasta seus créditos. |
| `TORQ_TESTE_SENHA` | só nos scripts de teste, no seu computador | Sim (senha da conta de teste). |
| `SUPABASE_SECRET_KEY` | só na limpeza diária de arquivos, no servidor | **Sim.** Dá acesso total ao banco. |
| `CRON_SECRET` | só na limpeza diária, no servidor | Sim. |
| `NEXT_PUBLIC_SUPABASE_URL` | navegador e servidor | Não. É pública por natureza. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | navegador e servidor | Não. É feita para ficar no navegador; a proteção dos dados é o RLS do banco. |

Regras de ouro:

- **Nunca** coloque a chave da OpenAI numa variável que comece com `NEXT_PUBLIC_`. Tudo que começa com `NEXT_PUBLIC_` vai para o navegador.
- **Nunca** envie o arquivo `.env.local` para o GitHub, WhatsApp ou e-mail. Ele já está no `.gitignore`.
- A chave secreta do Supabase (`sb_secret_...` ou `service_role`) é usada **somente** pela limpeza diária de fotos e gravações vencidas (`/api/cron/limpeza`). Coloque-a apenas em `SUPABASE_SECRET_KEY`, nunca numa variável `NEXT_PUBLIC_`. Todo o resto do sistema trabalha com a sessão do usuário e o RLS.
- Se uma chave vazar, apague-a no painel da OpenAI e gere outra. A antiga para de funcionar na hora.

---

## 2. Criar a chave da OpenAI

1. Acesse **https://platform.openai.com** e entre (ou crie uma conta).
2. **Adicione créditos.** Sem créditos a API não responde.
   Vá em **Settings > Billing**, cadastre um cartão e adicione um valor (US$ 5 a 10 é suficiente para os testes).
3. **Defina um limite de gastos** (recomendado). Em **Settings > Limits**, configure um orçamento mensal e um alerta por e-mail.
   Assim, um erro ou abuso nunca gera uma conta inesperada.
4. **Crie a chave.** Vá em **API keys > Create new secret key**.
   - Nome: `torq-ai-local` (crie outra depois, `torq-ai-producao`, para a hospedagem).
   - Copie a chave na hora (começa com `sk-`). Ela só aparece uma vez.

> Os nomes dos menus podem mudar um pouco no painel da OpenAI, mas as seções são sempre Billing, Limits e API keys.

---

## 3. Configurar as variáveis no seu computador

1. Na pasta do projeto, copie o modelo:
   - Windows (PowerShell): `copy .env.example .env.local`
   - Mac/Linux: `cp .env.example .env.local`
2. Abra o `.env.local` num editor de texto (VS Code, Bloco de Notas) e preencha:

```env
NEXT_PUBLIC_SITE_URL=http://localhost:3000

NEXT_PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxxxxxx

OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxx
OPENAI_MODEL=gpt-6.2-sol
OPENAI_REASONING_EFFORT=low
```

Cuidados ao colar a chave:

- Sem aspas, sem espaço antes ou depois, tudo numa linha só.
- Depois de alterar o `.env.local`, **pare e inicie de novo** o sistema (`Ctrl+C` e `npm run dev`). As variáveis só são lidas na inicialização.

---

## 4. Testar a conexão com a OpenAI

```bash
npm install
npm run testar-conexao
```

O resultado esperado é:

```
OK      OPENAI_API_KEY configurada
OK      Acesso ao modelo gpt-6.2-sol
OK      Resposta simples
OK      Streaming
Resultado: 4 aprovada(s), 0 com atenção, 0 falha(s).
```

Se aparecer **FALHA**, a própria mensagem diz a causa. As mais comuns:

| Mensagem | O que fazer |
|---|---|
| Chave da OpenAI inválida ou revogada (HTTP 401) | Copie a chave de novo, sem espaços/aspas, ou gere uma nova. |
| Conta da OpenAI sem créditos (HTTP 429, insufficient_quota) | Adicione créditos em Settings > Billing. Pode levar alguns minutos para valer. |
| Modelo não encontrado (HTTP 404) | O modelo não está disponível na sua conta. Troque `OPENAI_MODEL` (ex.: `gpt-6.1-terra`). |
| Sem conexão com api.openai.com | Verifique internet, antivírus, firewall ou proxy. |
| OPENAI_BASE_URL está definido | Remova essa linha do `.env.local`; ela só serve para testes automáticos. |

---

## 5. Testar o diagnóstico com veículos e sintomas reais

```bash
npm run testar-diagnosticos
```

Roda 11 cenários com a OpenAI real, usando exatamente o código do servidor. Nada é gravado no banco.

| Cenário | O que avalia |
|---|---|
| S1 Sintoma vago, sem veículo | Faz perguntas antes de concluir e pede os dados do veículo |
| S2 VW Gol 1.6 MSI 2018 · P0301 | Interpretação de código e hipóteses de ignição |
| S3 Toyota Hilux 2.8 diesel · humo negro (ES) | Resposta em espanhol, admissão/turbo/injeção |
| S4 Chevrolet Onix 1.0 turbo · luz do óleo | Manda parar o veículo (segurança) |
| S5 Hyundai HB20 · pedal de freio baixo | Alerta de risco nos freios |
| S6 Fiat Strada 1.4 flex · partida a frio com etanol | Raciocínio sobre partida a frio |
| S7 Mecânico · Ford Ranger 3.2 · P0299 | Linguagem técnica para profissional |
| S8 Nissan Frontier 2.5 diesel · temperatura (ES) | Espanhol e arrefecimento |
| S9 Código do fabricante P1A00 | Avisa que depende da marca, não inventa |
| S10 "Faz um barulho" + "não sei" | Diz que faltam dados e lista o que falta |
| S11 Receita de bolo | Recusa educada e volta ao tema |

- **OK**: a resposta passou na verificação automática.
- **ATENÇÃO**: a verificação automática (por palavras-chave) não encontrou o esperado. Não é necessariamente erro: leia a resposta no relatório.
- **FALHA**: a chamada à OpenAI não funcionou.

O relatório completo, com todas as respostas e fichas, fica em `relatorios/diagnosticos-DATA.md`.
**Leia as respostas**: só um mecânico consegue avaliar se o raciocínio técnico está bom. Anote o que deve
ser melhorado e me envie; os ajustes vão nas instruções do especialista (`lib/ai/system-prompt.ts`).

Custo estimado: menos de US$ 1 para os 11 cenários. Para rodar só alguns: `npm run testar-diagnosticos -- S2 S4`.

---

## 6. Validar o sistema completo (aplicação + Supabase + OpenAI)

Este teste usa o sistema rodando, entra com uma conta de teste e confere tudo no Supabase.

1. Com o sistema rodando (`npm run dev`), crie pelo site uma conta só para testes
   (ex.: `seuemail+teste@gmail.com`) e confirme o e-mail.
2. Acrescente ao `.env.local`:

```env
TORQ_TESTE_EMAIL=seuemail+teste@gmail.com
TORQ_TESTE_SENHA=a-senha-da-conta-de-teste
TORQ_APP_URL=http://localhost:3000
```

3. Em **outro terminal** (deixe o `npm run dev` rodando), execute:

```bash
npm run validar-sistema
```

O script verifica:

- a API recusa acesso sem login, mensagens vazias ou longas e conversas de outras contas;
- o assistente responde pela OpenAI real, em streaming;
- a conversa, as duas mensagens (iguais às exibidas), o código OBD2 e o consumo do plano foram salvos no Supabase;
- a ficha de diagnóstico foi gerada, salva, não é gerada de novo sem necessidade e não desconta consulta;
- no final, a conversa de teste é apagada (use `-- --manter` para mantê-la e ver no sistema).

Consome 1 consulta do plano da conta de teste.

### 6.1 Validar como o sistema trata falhas da IA

Confirma que, quando a OpenAI falha, o usuário vê uma mensagem de erro clara e nada é inventado nem gravado.

1. No `.env.local`, troque temporariamente a chave por uma inválida: `OPENAI_API_KEY=sk-chave-invalida-para-teste`
2. Reinicie o sistema (`Ctrl+C` e `npm run dev`).
3. Rode: `npm run validar-sistema -- --esperar-falha-ia`
4. Esperado:

```
OK      Falha da IA apresentada como erro (sem resposta inventada)
OK      Nenhuma conversa órfã gravada
OK      Nenhuma consulta descontada do plano
```

No terminal do `npm run dev` aparece a causa exata para o administrador, por exemplo:
`[TORQ AI] Falha ao iniciar a resposta do assistente: auth (HTTP 401) — Chave da OpenAI inválida...`

Para conferir também na tela: abra o assistente e envie uma mensagem. Deve aparecer
"O assistente está indisponível no momento..." e o texto volta para o campo, sem resposta.

5. **Volte a chave correta** no `.env.local` e reinicie o sistema.

---

## 7. Configurar na hospedagem (Vercel)

1. Na Vercel, abra o projeto > **Settings > Environment Variables**.
2. Cadastre uma por uma (nome à esquerda, valor à direita):

| Nome | Valor | Ambientes |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://seu-dominio.com` | Production |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do Supabase | Production, Preview |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key | Production, Preview |
| `OPENAI_API_KEY` | chave **de produção** (`torq-ai-producao`) | Production (e Preview, se quiser testar lá) |
| `OPENAI_MODEL` | `gpt-6.2-sol` | Production, Preview |
| `OPENAI_REASONING_EFFORT` | `low` | Production, Preview |
| `OPENAI_TRANSCRIBE_MODEL` | `gpt-transcribe` | Production, Preview |
| `CRON_SECRET` | frase secreta longa (seção 8.5) | Production |
| `SUPABASE_SECRET_KEY` | Secret key do Supabase (seção 8.5) | Production |

   - Se aparecer a opção **Sensitive** para a `OPENAI_API_KEY`, marque.
   - **Não** cadastre `TORQ_TESTE_*` nem `OPENAI_BASE_URL` na hospedagem.
3. **Faça um novo deploy** (Deployments > ... > Redeploy). Variáveis novas ou alteradas só valem a partir do próximo deploy.
4. No Supabase, em **Authentication > URL Configuration**, adicione o domínio em **Site URL** e `https://seu-dominio.com/**` em **Redirect URLs** (com os dois asteriscos) e cole os modelos de e-mail de `supabase/templates/`.
5. Valide a produção a partir do seu computador:

```bash
TORQ_APP_URL=https://seu-dominio.com npm run validar-sistema
```

(No Windows PowerShell: `$env:TORQ_APP_URL="https://seu-dominio.com"; npm run validar-sistema`)

> Se as respostas mais longas forem cortadas na hospedagem, confira o limite de duração das funções
> do seu plano na Vercel (o assistente pede até 120 segundos por resposta).

### Onde ver os erros em produção

Na Vercel: projeto > **Logs**. Filtre por `[TORQ AI]`. Cada falha da IA mostra o tipo
(chave, créditos, modelo, limite, rede) e o que fazer.

---

## 8. Etapa 4: fotos, ditado por voz e relatório PDF

### 8.1 Banco e armazenamento

No Supabase, **SQL Editor**, rode `supabase/migrations/20261127000003_media.sql`. Ele cria:

- o bucket **privado** `attachments` (Storage) e as regras de acesso: cada pessoa só envia, vê e apaga os próprios arquivos, e arquivos vencidos deixam de ser legíveis;
- as tabelas de anexos (prazo de guarda de 12 meses) e de relatórios;
- os recursos por plano: fotos, ditado e PDF (hoje a partir do TORQ PLUS, conforme a Etapa 5).

Confira em **Storage**: o bucket `attachments` deve aparecer como *Private*.

### 8.2 Liberar um plano pago para a conta de teste

Com a migração da Etapa 5 aplicada e um administrador criado (veja `docs/PUBLICACAO.md`, "Primeiro administrador"):
**Admin > Usuários > (conta de teste) > Alterar plano** e aplique **TORQ PLUS** (fotos, ditado e PDF) ou **TORQ PRO** (também a oficina).

### 8.3 Ditado por voz: testar o modelo de transcrição

Grave no celular uma frase como *"o motor falha quando acelero com o carro frio"*, salve como
`validacao/audio-teste.m4a` e rode `npm run testar-conexao`. A verificação "Transcrição do ditado" deve ficar OK.

> **Microfone no celular:** os navegadores só liberam o microfone em sites **https** (ou `localhost` no próprio computador).
> Para testar o ditado no celular, use o endereço publicado na Vercel, não o IP do computador.

### 8.4 Fotos: validar com casos reais

Siga `validacao/README.md`: monte os casos com fotos reais **autorizadas** por oficinas ou mecânicos e rode
`npm run validar-imagens`. O relatório compara a análise com o diagnóstico confirmado e tem espaço para a avaliação do mecânico.

### 8.5 Limpeza diária (prazo de 12 meses e exclusões)

Na Vercel, cadastre também:

| Nome | Valor |
|---|---|
| `CRON_SECRET` | uma frase longa e aleatória (ex.: gere com um gerador de senhas, 40+ caracteres) |
| `SUPABASE_SECRET_KEY` | Supabase > Project Settings > API Keys > **Secret key** |

O arquivo `vercel.json` já agenda `/api/cron/limpeza` uma vez por dia. A Vercel envia o `CRON_SECRET`
automaticamente; sem ele, a rota recusa a chamada. Para conferir: Vercel > projeto > **Cron Jobs**.

O que a limpeza faz: remove do armazenamento as fotos e gravações com mais de 12 meses, as que o usuário
pediu para excluir e que não puderam ser apagadas na hora, e envios abandonados há mais de 24 horas.

### 8.6 Teste manual no celular (com o plano TORQ PLUS)

- [ ] Anexar 2 fotos (câmera e galeria), enviar com e sem texto, ver a análise
- [ ] Ditar por voz em português e em espanhol; conferir o texto antes de enviar
- [ ] Abrir o diagnóstico e gerar o relatório PDF; abrir o PDF no celular
- [ ] Conta > Fotos e gravações: ouvir a gravação, excluir uma foto, excluir todos
- [ ] Excluir uma conversa com fotos e confirmar que os arquivos sumiram da lista

## 9. Etapa 5: assinaturas, administração, oficina e publicação

### 9.1 Banco

No **SQL Editor**, rode `supabase/migrations/20261127000004_commerce.sql` e depois `scripts/auditoria-banco.sql`
(confira os resultados com o "esperado" de cada bloco). Crie o primeiro administrador (`docs/PUBLICACAO.md`).

### 9.2 Validação automática

`npm run validar-sistema` agora também confere: saúde do sistema, planos da Etapa 5, cabeçalhos de segurança,
manifest do aplicativo, exportação de dados e bloqueio do `/admin` para conta comum.

### 9.3 Teste manual (computador e celular)

Use duas contas: a sua (administradora) e uma conta de cliente.

- [ ] Site: alternar Mensal/Anual nos planos; abrir Termos, Privacidade e Contato; enviar uma mensagem de contato
- [ ] Cliente: "Assinar PLUS" no site → cadastro → confirmar pedido → ver instruções de pagamento
- [ ] Admin: Usuários → cliente → **Confirmar pagamento** → cliente vê "Ativa" e limite de 150 consultas
- [ ] Cliente: cancelar a assinatura e depois "Manter assinatura"
- [ ] Admin: Configurações → **Executar rotina agora** (sem efeitos se nada venceu); Suporte → responder o chamado
- [ ] Admin: aplicar TORQ PRO ao cliente → cliente vê o menu **Oficina**
- [ ] Oficina: cadastrar a oficina, um cliente, um veículo; abrir OS; lançar mão de obra e peça; mudar para "Entregue"; gerar o PDF da OS
- [ ] Agenda: agendar às 08:00 e conferir que aparece às 08:00 no celular e no computador
- [ ] Relatórios: conferir o faturamento do mês e exportar o CSV (abre no Excel/Planilhas)
- [ ] Conta: baixar a cópia dos dados; (com uma conta descartável) excluir a conta
- [ ] Celular: instalar o aplicativo na tela inicial e abrir pelo ícone; ligar o modo avião e ver a página "Sem conexão"
- [ ] Espanhol: trocar o idioma e repetir uma tela de cada área

## 10. Checklist da validação

- [ ] `npm run testar-conexao`: 4/4 aprovadas
- [ ] `npm run testar-diagnosticos`: sem FALHA; relatório lido e avaliado tecnicamente
- [ ] `npm run validar-sistema`: sem FALHA
- [ ] `npm run validar-sistema -- --esperar-falha-ia` (com chave inválida): sem FALHA, e chave correta restaurada
- [ ] Teste manual no celular: cadastro, garagem, conversa em português e em espanhol, ficha de diagnóstico
- [ ] Limite de gastos configurado na OpenAI
- [ ] Variáveis cadastradas na Vercel e `validar-sistema` rodado contra o domínio
- [ ] Migração da Etapa 4 aplicada e bucket `attachments` privado
- [ ] `testar-conexao` com a transcrição OK (arquivo `validacao/audio-teste.m4a`)
- [ ] `validar-imagens` com pelo menos 10 casos reais autorizados, avaliados por um mecânico
- [ ] `CRON_SECRET` e `SUPABASE_SECRET_KEY` na Vercel; Cron Job ativo
- [ ] Migração da Etapa 5 aplicada; `scripts/auditoria-banco.sql` conferido; primeiro administrador criado
- [ ] Teste manual da seção 9.3 concluído no computador e no celular
- [ ] Checklist de publicação (`docs/PUBLICACAO.md`, seção 9) concluído
