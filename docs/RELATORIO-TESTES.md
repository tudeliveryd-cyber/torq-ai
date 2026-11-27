# TORQ AI — Relatório de testes (auditoria final de implantação)

Data: 27/11/2026

## Resumo

| | Situação |
|---|---|
| Código | Completo; build de produção aprovado com e sem variáveis de ambiente |
| Testes automatizados | 288 verificações aprovadas, 0 falhas |
| Segurança | RLS em 21 tabelas, chaves só no servidor, CSP/HSTS, 0 vulnerabilidades em dependências |
| Produção | **Não validada ainda**: depende da configuração do Supabase, OpenAI, domínio e e-mail (ver "O que falta") |

## O que funciona (testado)

| Conjunto | Resultado | Cobertura |
|---|---|---|
| `tests/db/rls-tests.sql` | 12/12 | Isolamento entre usuários, limites, plano protegido |
| `tests/db/media-tests.sql` | 10/10 | Storage privado, pastas por usuário, prazo de 12 meses |
| `tests/db/commerce-tests.sql` | 39/39 | Assinaturas (pedido → ativa → renovação → atraso → bloqueio → reativação → cancelamento), admin, oficina (isolamento, equipe, somente leitura), suporte, exclusão de conta com guarda fiscal das cobranças pagas |
| `tests/e2e/e2e.py` | 63/63 | Cadastro, login, garagem, assistente (streaming, ficha, erros da IA, botão parar), limites, idioma, celular, chave fora do navegador |
| `tests/e2e/e2e_midia.py` | 45/45 | Fotos sem GPS, ditado com microfone simulado, relatório PDF, arquivos, exclusões, limpeza diária |
| `tests/e2e/e2e_etapa5.py` | 107/107 | Site, planos, termos, privacidade, contato, PWA e página offline, SEO, cabeçalhos de segurança, assinatura completa pelo navegador, painel admin, suspensão, oficina (clientes, OS, PDF, agenda no fuso do Paraguai, relatórios, CSV, equipe), avisos de cobrança, 404, exportação e exclusão de conta, celular (390 px) e espanhol, sem bloqueios da CSP e sem erros de JavaScript |
| `tests/unit/dominios.test.mts` | 12/12 | Site e sistema em domínios separados; aplicativo instalável só no sistema |
| Build sem variáveis | aprovado | Primeiro deploy na Vercel não quebra |
| `npm run typecheck`, `npm run lint` | sem erros | |
| `npm audit --omit=dev` | 0 vulnerabilidades | |

Ambiente: PostgreSQL 16 real com as mesmas migrações e regras de segurança, simulador da API do Supabase e simulador
da OpenAI. Os simuladores conferem o que o sistema envia, grava e bloqueia; **não** avaliam a qualidade das respostas da IA.

## Correções desta auditoria final

| Problema | Correção |
|---|---|
| Servidor longe do banco (padrão da Vercel nos EUA; Supabase em São Paulo) deixaria cada página mais lenta | Região das funções fixada em São Paulo (`gru1`) no `vercel.json` |
| Variável de teste `OPENAI_BASE_URL` cadastrada por engano em produção desviaria a IA sem aviso | `/api/health` mostra `"ai":"test_endpoint"` quando ela existe; guia alerta para não cadastrá-la |
| Versão mínima do Node.js não declarada | `engines.node >= 20.9` no `package.json` |
| Favicon e ícones usavam o selo com texto (ilegível em tamanho pequeno) | Símbolo simplificado (engrenagem + carro) no favicon, ícones Android/iPhone/PWA e avatar do assistente; logotipo completo mantido no site, login, painel, menu, PDFs e carregamento |
| Toque em "Salvar/Criar" antes da tela terminar de carregar podia enviar o formulário sem o redirecionamento | Botões de envio só ficam ativos quando a tela está pronta |

## O que falta testar (com os serviços reais)

1. `npm run testar-conexao` — chave, modelo, resposta, streaming, ditado.
2. `npm run testar-diagnosticos` — 11 cenários, avaliação de um mecânico.
3. `npm run validar-sistema` contra o domínio publicado (inclui as verificações da Etapa 5).
4. `scripts/auditoria-banco.sql` no Supabase de produção.
5. E-mails reais de cadastro e senha (PT/ES), link aberto em outro aparelho.
6. `npm run validar-imagens` com 10+ casos reais autorizados.
7. Pagamento real pequeno confirmado no painel.
8. Rotina diária disparada pela Vercel.
9. Android e iPhone reais (instalar o aplicativo, ditado com microfone real, câmera).
10. OS completa com uma oficina parceira.
11. Monitor de `/api/health` e cópia de segurança do banco.

## O que precisa configurar

Supabase (4 migrações, URLs, modelos de e-mail, SMTP, primeiro admin) · Vercel Pro (variáveis, domínios) · DNS do domínio ·
OpenAI (chave de produção, limite de gastos) · dados da empresa e atendimento · instruções de pagamento · revisão jurídica.
Passo a passo em `GUIA-PUBLICACAO-TORQ-AI.md`.
