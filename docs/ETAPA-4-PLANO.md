# Etapa 4 — Diagnóstico por foto e áudio, relatórios PDF

> **Status: implementada** (fotos, ditado por voz, relatório PDF, arquivos privados com 12 meses de guarda).
> Decisões aplicadas: ditado por voz completo; análise de ruídos do motor fica para uma versão experimental futura;
> validação das fotos com casos reais autorizados (`validacao/`); prazo de guarda de 12 meses com exclusão a qualquer momento.
> Este documento é mantido como registro do planejamento.

Planejamento técnico. A identidade visual aprovada
(cores, tipografia, ícones de linha, componentes) é mantida: só entram elementos novos no
mesmo padrão.

## Pré-requisito

Concluir a validação real da Etapa 3 (checklist em `docs/GUIA-CONFIGURACAO.md`, seção 8).
Ajustes de qualidade das respostas apontados no relatório de `testar-diagnosticos` entram
antes ou junto com esta etapa.

---

## 1. Escopo

| Módulo | O que o usuário faz | Resultado |
|---|---|---|
| Fotos | Anexa até 4 fotos por mensagem (motor, painel, peças, vazamentos) | O especialista descreve o que é visível, levanta hipóteses e diz o que a foto não permite afirmar |
| Áudio | Grava até 30 s do ruído (motor, suspensão, freio) ou dita a descrição | Ver seção 4: duas abordagens, a decidir |
| Relatório PDF | Gera, na ficha de diagnóstico, um relatório técnico | PDF com a identidade TORQ AI para baixar ou compartilhar |

Planos (já anunciados na página inicial): fotos, áudio e PDF a partir do plano **Motorista**.
O plano Gratuito vê os botões com a indicação do plano necessário.

---

## 2. Banco e armazenamento (Supabase)

**Storage:** bucket privado `attachments`, caminho `{user_id}/{conversation_id}/{uuid}.{ext}`.
Políticas de Storage: cada usuário só lê e grava na própria pasta. Bucket privado `reports` para os PDFs.

**Migração `20261201000003_media.sql`:**

```
attachments
  id uuid, user_id, conversation_id, message_id (null até a mensagem ser enviada),
  kind ('image' | 'audio'), storage_path, mime_type, size_bytes,
  width, height, duration_ms, created_at
  RLS: somente o dono

reports
  id uuid, user_id, conversation_id, storage_path, language, created_at
  RLS: somente o dono

plans: novas colunas allow_media boolean, allow_reports boolean, monthly_media integer
usage_events.kind: acrescentar 'media_analysis' e 'report'
```

Limites: imagem até 10 MB (antes da compressão), áudio até 30 s / 5 MB, 4 anexos por mensagem.

---

## 3. Fotos

**No navegador (antes do envio):**
- Botão de anexo (ícone de linha, clipe) no campo de mensagem; no celular abre câmera ou galeria.
- Redimensiona para no máximo 2048 px e recomprime em JPEG. Isso reduz o custo e **remove os metadados EXIF, inclusive a localização GPS** da foto (privacidade).
- Envio direto ao Storage com URL de upload assinada gerada pelo servidor.
- Miniaturas no campo de mensagem e na conversa; toque abre a foto ampliada.

**No servidor:**
- `/api/assistant` passa a aceitar `attachmentIds`; confere dono, tipo e tamanho.
- As imagens vão para a OpenAI como `input_image`, por URL assinada de curta duração (60 s), na mesma requisição do chat.
- Instruções adicionais do especialista: descrever o que é visível; separar o que a imagem mostra do que é hipótese; pedir outro ângulo, mais luz ou foto do código da peça quando necessário; nunca afirmar estado interno de componentes só pela aparência externa.

**Testes:** novos cenários em `testar-diagnosticos` com fotos reais (vazamento de óleo, painel com luzes acesas, correia gasta, bateria com zinabre). As fotos de teste precisam ser fornecidas por você (fotos próprias).

---

## 4. Áudio: decisão necessária

Analisar um defeito pelo som é difícil até para um mecânico experiente ao vivo. Proposta em duas partes:

| Opção | Como funciona | Confiabilidade |
|---|---|---|
| A. Ditado por voz | O usuário fala o problema; o áudio vira texto (modelo de transcrição) e entra na conversa | Alta. Útil para motoristas e para quem está com as mãos sujas na oficina |
| B. Análise do ruído | A gravação do ruído vai para um modelo que aceita áudio, que descreve o padrão (batida rítmica que acompanha a rotação, chiado agudo, estalo em curvas) e orienta a investigação | Limitada. Serve como apoio, nunca como diagnóstico; o assistente deixa isso explícito |

Recomendação: implementar **A** completo e **B** como recurso "beta", depois de uma prova técnica
com gravações reais de ruídos conhecidos (ex.: correia chiando, tucho batendo, rolamento de roda).
Se a prova mostrar que a descrição não é útil, B fica fora até existir um modelo melhor.
A escolha do modelo de áudio será confirmada na prova técnica, conforme o que estiver disponível na sua conta da OpenAI.

Gravação no navegador: MediaRecorder (suportado no Safari das versões recentes do iOS e no Chrome do Android; será testado nos aparelhos reais),
com indicador de tempo e limite de 30 s.

---

## 5. Relatório PDF

- Geração no servidor (`@react-pdf/renderer`), a partir da ficha de diagnóstico salva. A IA não é chamada de novo: o relatório não tem custo de IA e reflete exatamente o que está na ficha.
- Conteúdo: cabeçalho TORQ AI, número e data do relatório, veículo, sintomas, códigos OBD2 com definição SAE, causas prováveis com probabilidade e testes recomendados, informações pendentes, alerta de segurança, fotos anexadas (miniaturas) e o aviso "hipóteses sujeitas a confirmação técnica".
- Idioma do relatório: o do usuário (PT ou ES).
- Botão "Gerar relatório" na ficha de diagnóstico; lista de relatórios na página do veículo.
- Na Etapa 5 (área profissional), o mesmo modelo ganha os dados da oficina e do cliente.

---

## 6. Telas (mesma identidade visual)

- Campo de mensagem: botões de anexo (clipe) e microfone, miniaturas removíveis, contador de tempo da gravação.
- Mensagens com fotos: grade de miniaturas acima do texto; com áudio: player compacto.
- Ficha de diagnóstico: botão "Gerar relatório (PDF)".
- Página do veículo: seção "Relatórios".

---

## 7. Segurança e privacidade

- Buckets privados; nada de link público permanente.
- Arquivos removidos junto com a conversa (gatilho no banco + limpeza do Storage).
- EXIF/GPS removido das fotos no navegador.
- Validação de tipo real do arquivo no servidor (não só a extensão).
- A chave da OpenAI continua só no servidor.

---

## 8. Custos (estimativa a confirmar na validação)

- Foto: cada imagem acrescenta tokens de entrada; com fotos redimensionadas para 2048 px o custo por consulta com 2–3 fotos tende a ficar em poucos centavos de dólar.
- Áudio: transcrição cobrada por minuto; 30 s por gravação.
- PDF: sem custo de IA.

Os valores reais serão medidos nos testes da etapa e registrados no relatório.

---

## 9. Ordem de implementação

1. Migração, Storage e políticas, com testes de segurança (um usuário não acessa arquivos de outro).
2. Fotos: upload, compressão, envio ao modelo, exibição; testes automatizados e cenários reais.
3. Relatório PDF a partir da ficha.
4. Áudio A (ditado); prova técnica do áudio B e decisão.
5. Bloqueio por plano, textos PT/ES, testes de ponta a ponta, guia atualizado e ZIP.

## 10. Decisões pendentes

1. Áudio: aprovar a recomendação (A completo + B como beta após prova técnica)?
2. Fotos de teste: você pode fornecer 5 a 10 fotos reais de casos conhecidos (com o diagnóstico confirmado) para validar a análise?
3. Retenção: por quanto tempo guardar fotos e áudios (ex.: enquanto a conversa existir, ou 12 meses)?
