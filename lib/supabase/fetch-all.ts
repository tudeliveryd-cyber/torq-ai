/**
 * Lê TODAS as linhas de uma consulta, página por página.
 *
 * A API do Supabase devolve no máximo 1000 linhas por requisição (configuração "Max rows"
 * do projeto), mesmo quando a consulta pede mais. Qualquer soma, relatório ou exportação
 * que precise de todas as linhas tem de ler em blocos; caso contrário o resultado sai
 * incompleto sem nenhum aviso.
 *
 * A consulta recebida precisa ter ordem estável (inclua a chave primária no `order`)
 * e pedir a contagem (`select(colunas, { count: "exact" })`), para saber quando terminou
 * independentemente do tamanho de página que o servidor aceitar.
 */
export interface PageResult<T> {
  data: T[] | null;
  error: unknown;
  count?: number | null;
}

export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  { chunk = 1000, max = 200_000 }: { chunk?: number; max?: number } = {},
): Promise<{ rows: T[]; total: number | null; complete: boolean }> {
  const rows: T[] = [];
  let total: number | null = null;
  while (rows.length < max) {
    const { data, error, count } = await page(rows.length, rows.length + chunk - 1);
    if (error) return { rows, total, complete: false };
    if (typeof count === "number") total = count;
    if (!data?.length) break;
    rows.push(...data);
    if (total !== null ? rows.length >= total : data.length < chunk) break;
  }
  return { rows, total, complete: total === null ? rows.length < max : rows.length >= total };
}
