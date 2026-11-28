// Cópia de segurança dos arquivos do Storage (fotos e gravações dos clientes).
// Uso: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/backup-storage.mjs [pasta-de-destino]
// Baixa todos os arquivos de todos os buckets, mantendo as pastas. Nunca apaga nada no Supabase.
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Defina SUPABASE_URL e SUPABASE_SECRET_KEY (chave secreta, só no servidor/CI).");
  process.exit(1);
}
const dest = process.argv[2] ?? `backup-storage-${new Date().toISOString().slice(0, 10)}`;
const sb = createClient(url, key, { auth: { persistSession: false } });

async function listAll(bucket, prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    for (const it of data ?? []) {
      const p = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id === null) files.push(...(await listAll(bucket, p))); // pasta
      else files.push(p);
    }
    if (!data || data.length < 1000) break;
  }
  return files;
}

// Lista os buckets; se a chave não puder listar, usa o bucket conhecido do sistema.
const { data: listed, error } = await sb.storage.listBuckets();
if (error) console.error(`Aviso: não foi possível listar os buckets (${error.message}); usando "attachments".`);
const buckets = listed?.length ? listed : [{ name: "attachments" }];
let total = 0, bytes = 0;
for (const b of buckets ?? []) {
  const files = await listAll(b.name);
  console.log(`${b.name}: ${files.length} arquivo(s)`);
  for (const f of files) {
    const { data, error: e } = await sb.storage.from(b.name).download(f);
    if (e || !data) { console.error(`  falhou: ${f} (${e?.message})`); continue; }
    const buf = Buffer.from(await data.arrayBuffer());
    const out = path.join(dest, b.name, f);
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, buf);
    total++; bytes += buf.length;
  }
}
console.log(`Concluído: ${total} arquivo(s), ${(bytes / 1048576).toFixed(1)} MB em ${dest}`);
