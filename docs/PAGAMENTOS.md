# Pagamentos e assinaturas — como funciona e qual provedor usar

## 1. O que já está pronto

O TORQ AI tem um **motor de assinaturas próprio**, independente de provedor:

| Etapa | O que acontece |
|---|---|
| Pedido | O cliente escolhe o plano (mensal ou anual) no site ou em **Conta > Assinatura e pagamentos**. É criada uma assinatura *aguardando pagamento* e uma cobrança *pendente* com o preço do plano. |
| Pagamento | O cliente paga pelos meios que você informar em **Admin > Configurações** (transferência, QR, Pix, dinheiro). |
| Confirmação | Em **Admin > Usuários > (cliente) > Confirmar pagamento**, você registra forma, valor, moeda e comprovante. A assinatura fica **ativa** e o plano é liberado na hora. |
| Renovação | A rotina diária gera a cobrança de renovação alguns dias antes do vencimento (padrão: 5). Ao confirmar, o novo período começa no fim do anterior (o cliente não perde dias). |
| Atraso | Vencido sem pagamento: *em atraso*, com o plano mantido durante a carência (padrão: 7 dias). |
| Bloqueio | Passada a carência: *vencida*, o plano volta ao TORQ FREE. Os dados são mantidos; os recursos pagos ficam bloqueados. |
| Reativação | Basta confirmar um pagamento; o período começa na data do pagamento. |
| Cancelamento | O cliente cancela a renovação quando quiser; o acesso vai até o fim do período pago. Ele pode desfazer antes do fim. |
| Histórico | Cliente e administrador veem todas as cobranças, com situação, forma e referência. |
| Cortesia | O administrador pode conceder um plano por N meses/anos (parcerias, testes com oficinas). |

Isso permite **começar a vender já**, sem depender de aprovação de um provedor, com cobrança manual.
Todos os valores ficam em dólar (US$) no cadastro do plano; o administrador registra o valor efetivamente
recebido e a moeda (US$, guarani ou real).

## 2. Avaliação de provedores para Paraguai e Brasil

Pesquisa feita em novembro de 2026. **Taxas e requisitos mudam: confirme diretamente com cada provedor antes de assinar.**

| Provedor | Atende | Assinatura recorrente | Meios | Observações |
|---|---|---|---|---|
| **Pagopar** (PY) | Paraguai | Sim (débito automático em cartão) | Cartões locais e internacionais, transferência, carteiras, bocas de cobrança | Empresa paraguaia; recebe em guaranis; exige RUC. Bom para clientes paraguaios. |
| **Bancard / vPOS** (PY) | Paraguai | Sim (cobranças recorrentes) | Cartões emitidos no Paraguai | Rede de cartões do Paraguai; integração mais técnica; exige contrato comercial. |
| **Mercado Pago** | Brasil (e outros) | Sim (assinaturas) | Cartão, Pix, boleto | Para receber no Brasil precisa de conta/empresa brasileira (CPF/CNPJ). Não atende o Paraguai. |
| **dLocal** | Paraguai e Brasil (e LatAm) | Sim | Cartões locais, Pix, meios locais | Voltado a empresas com volume; contratação comercial. |
| **Paddle** (merchant of record) | Vende para o mundo, inclusive PY e BR | Sim | Cartões internacionais, PayPal e outros | Ele é o vendedor legal: cuida de impostos e cobrança; repassa o valor descontando a taxa. Exige aprovação do produto. |
| **Polar / Lemon Squeezy** (merchant of record) | Vende para o mundo | Sim | Cartões internacionais | Mesmo modelo do Paddle; cadastro mais simples, voltado a software. |

## 3. Recomendação

1. **Lançamento (agora):** use o fluxo manual já pronto, com transferência bancária / QR no Paraguai e Pix
   (se tiver conta no Brasil). Configure as instruções em **Admin > Configurações**. Funciona sem contrato com provedor
   e permite validar preço e demanda.
2. **Cartão automático para clientes do Paraguai:** **Pagopar** (assinatura com cartão e meios locais em guaranis,
   empresa local, exige RUC).
3. **Cartão automático para Brasil e demais países sem abrir empresa no Brasil:** um *merchant of record*
   (**Paddle** ou **Polar**), que cobra em dólar, cuida dos impostos e repassa para a conta da empresa.

Na prática: **Pagopar + um merchant of record** cobre Paraguai e Brasil. Se no futuro houver empresa no Brasil,
o Mercado Pago passa a ser opção para Pix recorrente.

## 4. Como o provedor será ligado ao sistema (próximo passo, depende da sua escolha)

O banco já tem os campos `provider` e `provider_ref` em assinaturas e cobranças. A integração consiste em:

1. **Checkout:** ao confirmar o pedido, criar a cobrança/assinatura no provedor e redirecionar o cliente para a página de pagamento dele.
2. **Webhook:** uma rota `/api/pagamentos/<provedor>` que **verifica a assinatura digital** do aviso, e então registra o pagamento
   (a mesma operação de "Confirmar pagamento" do administrador, executada no servidor com a chave secreta).
3. **Cancelamento e falhas:** os avisos de cancelamento/estorno do provedor atualizam a assinatura.

Para fazer essa ligação, é preciso: o provedor escolhido, a conta de comerciante aprovada e as chaves de teste (sandbox).
Nada disso pode ser simulado sem a conta real; por isso a integração não foi feita nesta etapa.
