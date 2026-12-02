"use client";

import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { Field, Input, Select } from "@/components/ui/field";
import { fitImage, resizeImage } from "@/lib/img-resize";

/* Painel Araújo Tech › Criar acesso › Guía: a ficha completa da empresa com plano pago,
   igual ao "Registro rápido" e à ficha do painel da Guía na Central. */

export type GuiaImgs = { lg: string; lgh: string; ph: string; phh: string; gl: string[] };
export const emptyGuiaImgs = (): GuiaImgs => ({ lg: "", lgh: "", ph: "", phh: "", gl: [] });
export type GuiaCatOpt = { k: string; n: string; tabs: { k: string; n: string }[] };

type Day = { on: boolean; a: [string, string]; b: [string, string] };
const DAYS: [number, string][] = [[1, "Segunda"], [2, "Terça"], [3, "Quarta"], [4, "Quinta"], [5, "Sexta"], [6, "Sábado"], [0, "Domingo"]];
const MO: [string, string][] = [["", "Local físico"], ["dom", "Serviço a domicílio"], ["ped", "Venda por encomenda"], ["cit", "Com hora marcada"], ["del", "Só delivery"]];
const newDays = (): Day[] => [0, 1, 2, 3, 4, 5, 6].map((k) => ({ on: k !== 0, a: ["", ""], b: ["", ""] }));
const H24 = (): Day[] => [0, 1, 2, 3, 4, 5, 6].map(() => ({ on: true, a: ["00:00", "00:00"], b: ["", ""] }));

function Pic({ src, onRemove, label }: { src: string; onRemove: () => void; label: string }) {
  return (
    <span className="relative inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label} className="h-16 w-16 rounded-lg border border-mist-200 bg-white object-cover" />
      <button type="button" onClick={onRemove} aria-label={`Tirar ${label}`} className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border border-mist-200 bg-white">
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

function PickButton({ label, multiple, onFiles, testId }: { label: string; multiple?: boolean; onFiles: (f: File[]) => void; testId: string }) {
  return (
    <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-mist-200 px-3 text-sm font-medium">
      <ImagePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {label}
      <input type="file" accept="image/*" multiple={multiple} className="sr-only" data-testid={testId}
        onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; if (fs.length) onFiles(fs); }} />
    </label>
  );
}

export function GuiaFields({ cats, imgs, setImgs }: { cats: GuiaCatOpt[]; imgs: GuiaImgs; setImgs: (f: (g: GuiaImgs) => GuiaImgs) => void }) {
  const [cat, setCat] = useState(cats.find((c) => c.k === "serv")?.k ?? cats[0]?.k ?? "serv");
  const [mo, setMo] = useState("");
  const [hm, setHm] = useState<"dias" | "24" | "no">("dias");
  const [days, setDays] = useState<Day[]>(newDays);
  const [busy, setBusy] = useState("");
  const tabs = cats.find((c) => c.k === cat)?.tabs ?? [];
  const setDay = (k: number, f: (d: Day) => Day) => setDays((ds) => ds.map((d, i) => (i === k ? f(d) : d)));
  const copyMonday = () => setDays((ds) => ds.map((d, i) => (i === 1 || !d.on ? d : { ...d, a: [...ds[1].a] as [string, string], b: [...ds[1].b] as [string, string] })));
  const dyValue = hm === "24" ? JSON.stringify(H24()) : hm === "dias" ? JSON.stringify(days) : "";
  const run = async (what: string, f: () => Promise<void>) => { setBusy(what); try { await f(); } finally { setBusy(""); } };

  return (
    <>
      <Field label="O que faz (curto)" hint="Ex.: hotel com piscina, venda de peças, pizzaria." className="sm:col-span-2">
        <Input name="g_d" maxLength={120} data-testid="guia-d" placeholder="Pizzaria e lanches" />
      </Field>
      <Field label="Categoria na Guía">
        <Select name="g_cat" value={cat} onChange={(e) => setCat(e.target.value)} data-testid="access-guia-cat">
          {cats.map((c) => <option key={c.k} value={c.k}>{c.n}</option>)}
          <option value="__new">+ Nova categoria…</option>
        </Select>
      </Field>
      {cat === "__new" ? (
        <Field label="Nome da nova categoria" hint="Se já existir uma com esse nome, usa a que existe.">
          <Input name="g_newcat" required maxLength={40} placeholder="Ex.: Hotéis, Piscinas, Táxis" data-testid="guia-newcat" />
        </Field>
      ) : tabs.length > 0 ? (
        <Field label="Subcategoria">
          <Select name="g_sub" defaultValue="" data-testid="guia-sub">
            <option value="">—</option>
            {tabs.map((t) => <option key={t.k} value={t.k}>{t.n}</option>)}
          </Select>
        </Field>
      ) : <span className="hidden sm:block" />}

      <Field label="Telefone ou WhatsApp da ficha" hint="Vazio = o WhatsApp do cliente acima.">
        <Input name="g_tel" inputMode="tel" maxLength={30} placeholder="0982 000 000" data-testid="guia-tel" />
      </Field>
      <Field label="Instagram do negócio" optional="opcional">
        <Input name="g_ig" maxLength={120} autoCapitalize="none" placeholder="@pizzariabella" data-testid="guia-ig" />
      </Field>
      <Field label="Nome no link do Instagram" optional="opcional" hint="Vazio = usa o nome da Guía. Ex.: Mercado Confianza / Carnicería (vira guiadesantarita.com/l/mercado-confianza-carniceria).">
        <Input name="g_ls" maxLength={60} placeholder="Mercado Confianza / Carnicería" data-testid="guia-ls" />
      </Field>
      <Field label="WhatsApp do link do Instagram" optional="opcional" hint="Só para o link da bio. Vazio = o mesmo da ficha.">
        <Input name="g_wl" inputMode="tel" maxLength={30} placeholder="09…" data-testid="guia-wl" />
      </Field>

      <div className="space-y-1.5 sm:col-span-2">
        <span className="text-sm font-medium">Como atende</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Como atende">
          {MO.map(([k, l]) => (
            <button key={k || "fis"} type="button" role="radio" aria-checked={mo === k} onClick={() => setMo(k)}
              className={`h-9 rounded-lg border px-3 text-sm ${mo === k ? "border-brand bg-brand text-white" : "border-mist-200"}`}>{l}</button>
          ))}
        </div>
        <input type="hidden" name="g_mo" value={mo} />
        {mo && <p className="text-xs text-graphite-500">Sem local físico: endereço e mapa não são obrigatórios, e a Guía não mostra “como chegar”.</p>}
      </div>
      <Field label="Endereço" optional="opcional"><Input name="g_a" maxLength={140} placeholder="Av. Santa Rita c/ Paraná" data-testid="guia-a" /></Field>
      <Field label="Link do Google Maps" optional="opcional" hint="No Maps: Compartilhar › Copiar link, e cole aqui.">
        <Input name="g_map" inputMode="url" maxLength={600} placeholder="https://maps.app.goo.gl/…" data-testid="guia-map" />
      </Field>

      <div className="space-y-2 sm:col-span-2">
        <span className="text-sm font-medium">Horário</span>
        <div className="flex flex-wrap gap-1.5">
          {([["dias", "Por dia"], ["24", "24 horas"], ["no", "Sem horário"]] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={hm === k} onClick={() => setHm(k)} data-testid={`guia-hm-${k}`}
              className={`h-9 rounded-lg border px-3 text-sm ${hm === k ? "border-brand bg-brand text-white" : "border-mist-200"}`}>{l}</button>
          ))}
        </div>
        {hm === "dias" && (
          <div className="space-y-1.5 rounded-lg border border-mist-200 p-2" data-testid="guia-days">
            {DAYS.map(([k, n]) => {
              const d = days[k];
              const t = (p: "a" | "b", j: 0 | 1) => (
                <input type="time" value={d[p][j]} disabled={!d.on} aria-label={`${n} ${p === "a" ? "turno 1" : "turno 2"} ${j ? "fecha" : "abre"}`}
                  onChange={(e) => setDay(k, (x) => { const v = [...x[p]] as [string, string]; v[j] = e.target.value; return { ...x, [p]: v }; })}
                  className="h-9 w-[7rem] rounded-md border border-mist-200 px-1.5 text-sm disabled:bg-mist" data-testid={`guia-day-${k}-${p}${j}`} />
              );
              return (
                <div key={k} className="flex flex-wrap items-center gap-1.5 text-sm">
                  <label className="flex w-24 items-center gap-1.5"><input type="checkbox" checked={d.on} onChange={(e) => setDay(k, (x) => ({ ...x, on: e.target.checked }))} /> {n}</label>
                  {t("a", 0)}<span>–</span>{t("a", 1)}
                  <span className="text-graphite-500">e</span>
                  {t("b", 0)}<span>–</span>{t("b", 1)}
                </div>
              );
            })}
            <button type="button" onClick={copyMonday} className="text-sm text-brand underline" data-testid="guia-copy-mon">Copiar o horário da segunda para os dias abertos</button>
            <p className="text-xs text-graphite-500">Turno 2 vazio se abre uma vez só. Desmarque o dia em que fecha.</p>
          </div>
        )}
        <input type="hidden" name="g_dy" value={dyValue} />
        <Input name="g_hrs" maxLength={80} placeholder={hm === "no" ? "Ex.: com hora marcada" : "Nota do horário (opcional), ex.: feriados fechado"} aria-label="Nota do horário" />
      </div>

      <Field label="Link do cardápio ou catálogo" optional="opcional">
        <Input name="g_mu" inputMode="url" maxLength={600} placeholder="https://…" />
      </Field>
      <Field label="Texto do botão">
        <Select name="g_mt" defaultValue="menu"><option value="menu">Ver menu</option><option value="cat">Ver catálogo</option></Select>
      </Field>

      <div className="space-y-2 sm:col-span-2" data-testid="guia-photos">
        <span className="text-sm font-medium">Fotos</span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-graphite-600 w-28">Logo</span>
          {imgs.lg && <Pic src={imgs.lg} label="logo" onRemove={() => setImgs((g) => ({ ...g, lg: "", lgh: "" }))} />}
          <PickButton label={imgs.lg ? "Trocar" : "Subir logo"} testId="guia-logo-file" onFiles={([f]) => run("logo", async () => {
            const lgh = await fitImage(f, 480, 600000, 0.88);
            const lg = await resizeImage(f, 140, { q: 0.8 });
            setImgs((g) => ({ ...g, lg, lgh }));
          })} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-graphite-600 w-28">Foto do local</span>
          {imgs.ph && <Pic src={imgs.ph} label="foto do local" onRemove={() => setImgs((g) => ({ ...g, ph: "", phh: "" }))} />}
          <PickButton label={imgs.ph ? "Trocar" : "Subir foto"} testId="guia-photo-file" onFiles={([f]) => run("foto", async () => {
            const phh = await fitImage(f, 1200, 850000, 0.82);
            const ph = await fitImage(f, 420, 110000, 0.72);
            setImgs((g) => ({ ...g, ph, phh }));
          })} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-graphite-600 w-28">Galeria ({imgs.gl.length}/6)</span>
          {imgs.gl.map((u, i) => <Pic key={i} src={u} label={`foto ${i + 1}`} onRemove={() => setImgs((g) => ({ ...g, gl: g.gl.filter((_, j) => j !== i) }))} />)}
          {imgs.gl.length < 6 && <PickButton label="Adicionar fotos" multiple testId="guia-gallery-file" onFiles={(fs) => run("galeria", async () => {
            const out: string[] = [];
            for (const f of fs.slice(0, 6 - imgs.gl.length)) out.push(await fitImage(f, 1200, 850000, 0.8));
            setImgs((g) => ({ ...g, gl: [...g.gl, ...out].slice(0, 6) }));
          })} />}
        </div>
        {busy && <p className="text-xs text-graphite-500">Preparando {busy}…</p>}
        <p className="text-xs text-graphite-500">Sem logo, a Guía mostra o nome. A foto do local aparece no cartão e na página do negócio.</p>
      </div>

      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="g_on_box" defaultChecked onChange={(e) => { const h = e.currentTarget.form?.elements.namedItem("g_on") as HTMLInputElement | null; if (h) h.value = e.target.checked ? "1" : "0"; }} />
        Já aparecer na Guía
        <input type="hidden" name="g_on" defaultValue="1" />
      </label>
    </>
  );
}
