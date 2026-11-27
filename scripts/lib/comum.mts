// Utilitários dos scripts de verificação (rodam no seu computador, nunca no navegador).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

export function carregarEnv() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
}

/** Mostra só o começo e o fim de uma chave, para conferência sem expô-la. */
export function mascarar(valor: string | undefined) {
  if (!valor) return "(vazia)";
  if (valor.length <= 12) return "*".repeat(valor.length);
  return `${valor.slice(0, 7)}...${valor.slice(-4)} (${valor.length} caracteres)`;
}

export interface Resultado {
  nome: string;
  ok: boolean;
  detalhe?: string;
  aviso?: boolean;
}

export class Relatorio {
  itens: Resultado[] = [];
  add(nome: string, ok: boolean, detalhe = "", aviso = false) {
    this.itens.push({ nome, ok, detalhe, aviso });
    const marca = ok ? "OK      " : aviso ? "ATENÇÃO " : "FALHA   ";
    console.log(`${marca}${nome}${detalhe ? `\n         ${detalhe.replace(/\n/g, "\n         ")}` : ""}`);
  }
  get falhas() {
    return this.itens.filter((i) => !i.ok && !i.aviso).length;
  }
  resumo() {
    const ok = this.itens.filter((i) => i.ok).length;
    const avisos = this.itens.filter((i) => i.aviso && !i.ok).length;
    console.log(`\nResultado: ${ok} aprovada(s), ${avisos} com atenção, ${this.falhas} falha(s).\n`);
  }
}

export function salvarRelatorio(prefixo: string, markdown: string, dados: unknown) {
  mkdirSync("relatorios", { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "").replace(/(\d{8})(\d{4})/, "$1-$2");
  const md = `relatorios/${prefixo}-${stamp}.md`;
  writeFileSync(md, markdown);
  writeFileSync(`relatorios/${prefixo}-${stamp}.json`, JSON.stringify(dados, null, 2));
  return md;
}

export const segundos = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
