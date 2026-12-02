#!/usr/bin/env bash
# Aplica no banco as migrações novas de supabase/migrations/, em ordem.
#
# Uso: DB_URL=... [DB_URL_HOMOLOGACAO=...] bash scripts/aplicar-migracoes.sh
#
# - Guarda o que já foi aplicado na tabela torq_migracoes.aplicadas (esquema
#   próprio, fora do "public", então o app e a API não enxergam).
# - As migrações até a 34 foram rodadas à mão pelo SQL Editor: elas são só
#   marcadas como aplicadas (nunca rodam de novo).
# - Se DB_URL_HOMOLOGACAO vier junto (caso da produção), a migração só roda
#   se já tiver sido aplicada na homologação antes. Senão, para com erro.
# - Para na primeira migração que der erro; as seguintes não rodam.
set -euo pipefail

: "${DB_URL:?Falta a conexão do banco (DB_URL)}"
PASTA="${PASTA_MIGRACOES:-supabase/migrations}"
# Última migração rodada à mão antes desta automação (migração 34).
BASE="${BASE_MIGRACOES:-20261202000034}"

export PGCONNECT_TIMEOUT=20
PSQL=(psql -X -q -v ON_ERROR_STOP=1 --no-psqlrc)

sql() { "${PSQL[@]}" "$1" -At -c "$2"; }

preparar() {
  sql "$1" "
    set client_min_messages = warning;
    create schema if not exists torq_migracoes;
    revoke all on schema torq_migracoes from public;
    create table if not exists torq_migracoes.aplicadas (
      versao text primary key,
      arquivo text not null,
      aplicada_em timestamptz not null default now(),
      modo text not null default 'automatico'
    );" >/dev/null
}

preparar "$DB_URL"

shopt -s nullglob
arquivos=("$PASTA"/*.sql)
IFS=$'\n' arquivos=($(printf '%s\n' "${arquivos[@]}" | sort)); unset IFS

# 1) Marca as antigas (rodadas à mão) como aplicadas, sem rodar nada.
for f in "${arquivos[@]}"; do
  nome="$(basename "$f")"; versao="${nome%%_*}"
  [[ "$nome" =~ ^[0-9]+_[A-Za-z0-9_.-]+$ ]] || continue
  if [[ "$versao" < "$BASE" || "$versao" == "$BASE" ]]; then
    sql "$DB_URL" "insert into torq_migracoes.aplicadas (versao, arquivo, modo)
      values ('$versao', '$nome', 'manual (SQL Editor)') on conflict do nothing;" >/dev/null
  fi
done

aplicadas="$(sql "$DB_URL" "select versao from torq_migracoes.aplicadas;")"
if [[ -n "${DB_URL_HOMOLOGACAO:-}" ]]; then
  preparar "$DB_URL_HOMOLOGACAO"
  na_homologacao="$(sql "$DB_URL_HOMOLOGACAO" "select versao from torq_migracoes.aplicadas;")"
fi

# 2) Roda as novas, em ordem.
novas=0
for f in "${arquivos[@]}"; do
  nome="$(basename "$f")"; versao="${nome%%_*}"
  [[ "$nome" =~ ^[0-9]+_[A-Za-z0-9_.-]+$ ]] || { echo "Ignorando $nome (nome fora do padrão)"; continue; }
  grep -qxF "$versao" <<<"$aplicadas" && continue

  if [[ -n "${DB_URL_HOMOLOGACAO:-}" ]] && ! grep -qxF "$versao" <<<"$na_homologacao"; then
    echo "::error::$nome ainda não foi aplicada na homologação. Publique primeiro na branch homologacao."
    exit 1
  fi

  echo "Aplicando $nome ..."
  # Se o arquivo já tem begin/commit próprio, roda como está; senão, roda tudo
  # numa transação só (se der erro no meio, nada fica pela metade).
  if grep -qiE '^[[:space:]]*(begin|commit)[[:space:]]*;' "$f"; then
    "${PSQL[@]}" "$DB_URL" -f "$f"
  else
    "${PSQL[@]}" "$DB_URL" -1 -f "$f"
  fi
  sql "$DB_URL" "insert into torq_migracoes.aplicadas (versao, arquivo)
    values ('$versao', '$nome') on conflict do nothing;" >/dev/null
  echo "OK: $nome"
  novas=$((novas + 1))
done

if [[ $novas -eq 0 ]]; then
  echo "Nenhuma migração nova. Banco já está em dia."
else
  echo "$novas migração(ões) aplicada(s)."
fi
