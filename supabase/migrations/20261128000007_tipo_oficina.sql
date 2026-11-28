-- TORQ AI · 0007 · Novo tipo de conta "Oficina".
-- Rode este arquivo SOZINHO e só depois o 0008: o Postgres não deixa usar um valor novo de enum
-- na mesma transação em que ele foi criado.
-- O valor antigo 'driver' continua existindo no tipo (removê-lo exigiria recriar a coluna e as
-- funções que dependem dele), mas o 0008 impede que ele volte a ser usado.
alter type public.account_type add value if not exists 'workshop';
