-- =====================================================================
-- TORQ AI — Etapa 3: diagnóstico estruturado por conversa
-- Execute no Supabase: SQL Editor > New query > cole este arquivo > Run
-- =====================================================================

alter table public.conversations
  add column if not exists diagnosis jsonb,
  add column if not exists diagnosis_model text,
  add column if not exists diagnosis_at timestamptz;

-- Mensagens do assistente registram o modelo e os códigos OBD2 detectados.
alter table public.messages
  add column if not exists obd_codes text[] not null default '{}';

comment on column public.conversations.diagnosis is
  'Ficha técnica gerada a partir da conversa: status, veículo, sintomas, códigos, causas, testes, informações faltantes e segurança.';
