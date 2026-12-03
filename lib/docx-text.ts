import "server-only";
import { inflateRawSync } from "node:zlib";

/* Lê o texto de um arquivo Word (.docx) sem dependências: o .docx é um ZIP e o texto fica em word/document.xml. */

function entry(buf: Buffer, name: string): Buffer | null {
  // Fim do diretório central (procura de trás para frente)
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const elen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const fname = buf.toString("utf8", p + 46, p + 46 + nlen);
    if (fname === name) {
      if (buf.readUInt32LE(local) !== 0x04034b50) return null;
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + csize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data, { maxOutputLength: 30 * 1024 * 1024 });
      return null;
    }
    p += 46 + nlen + elen + clen;
  }
  return null;
}

const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Texto do documento (parágrafos e células de tabela em linhas). null se não for um .docx válido. */
export function docxText(bytes: Uint8Array): string | null {
  try {
    const xml = entry(Buffer.from(bytes), "word/document.xml");
    if (!xml) return null;
    const s = xml.toString("utf8")
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br[^>]*\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<\/w:tc>/g, " | ")
      .replace(/<[^>]+>/g, "");
    return decode(s).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  } catch {
    return null;
  }
}

/** O arquivo parece um .docx (ZIP com word/document.xml)? */
export const isDocx = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b && docxText(bytes) !== null;
