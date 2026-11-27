\set VERBOSITY terse
-- Testes de segurança dos anexos e do armazenamento (Etapa 4)
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ana@m', '{"full_name":"Ana"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bia@m', '{"full_name":"Bia"}');

select 'M1 bucket privado' as t, public from storage.buckets where id = 'attachments';
select 'M2 plano gratuito sem mídia' as t, allow_media, allow_reports from public.plans where id = 'free';

set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
insert into public.attachments (kind, storage_path, mime_type, size_bytes)
  values ('image', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/f1.jpg', 'image/jpeg', 1000);
-- caminho na pasta de outra pessoa: recusado
insert into public.attachments (kind, storage_path, mime_type, size_bytes)
  values ('image', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/x.jpg', 'image/jpeg', 1000);
select 'M3 prazo de guarda 12 meses' as t, expires_at = created_at + interval '12 months' from public.attachments;

-- envio do arquivo registrado: permitido
insert into storage.objects (bucket_id, name) values ('attachments', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/f1.jpg');
-- arquivo não registrado: recusado
insert into storage.objects (bucket_id, name) values ('attachments', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/nao-registrado.jpg');
-- arquivo na pasta de outra pessoa: recusado
insert into storage.objects (bucket_id, name) values ('attachments', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/f1.jpg');
update public.attachments set uploaded = true;
-- depois de enviado, não pode ser substituído por outro envio
delete from storage.objects where name = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/f1.jpg';
insert into storage.objects (bucket_id, name) values ('attachments', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/f1.jpg');
reset role;
insert into storage.objects (bucket_id, name, owner) values ('attachments', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/f1.jpg', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select 'M4 Ana lê o próprio arquivo' as t, count(*) from storage.objects;

set request.jwt.claim.sub = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
select 'M5 Bia não vê o arquivo nem o registro da Ana' as t,
  (select count(*) from storage.objects) arquivos, (select count(*) from public.attachments) registros;
delete from storage.objects;
reset role;
select 'M6 Bia não consegue apagar o arquivo da Ana' as t, count(*) from storage.objects;

-- Vincular a conversa de outra pessoa: recusado
set role authenticated;
set request.jwt.claim.sub = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
insert into public.conversations (title) values ('conversa da Bia');
reset role;
do $$ declare bia_conv uuid; begin
  select id into bia_conv from public.conversations where title = 'conversa da Bia';
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set local role authenticated;
  update public.attachments set conversation_id = bia_conv;
exception when others then raise notice 'M7 bloqueado: %', sqlerrm; end $$;

-- Arquivo vencido: deixa de ser legível
reset role;
update public.attachments set expires_at = now() - interval '1 day';
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select 'M8 arquivo vencido não é mais legível' as t, count(*) from storage.objects;

-- Ana apaga o próprio arquivo (dentro do prazo) e o registro
reset role;
update public.attachments set expires_at = now() + interval '30 days';
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
delete from storage.objects where name like 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/%';
delete from public.attachments;
reset role;
select 'M9 Ana excluiu arquivo e registro' as t,
  (select count(*) from storage.objects) arquivos, (select count(*) from public.attachments) registros;

-- Uso: transcrição e relatório são registráveis
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
insert into public.usage_events (kind) values ('transcription'), ('report');
select 'M10 novos tipos de uso' as t, count(*) from public.usage_events;
