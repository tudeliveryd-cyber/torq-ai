"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AdminState } from "@/app/actions/admin";
import { requireSales } from "@/lib/sales-auth";
import { amountFor, billingStatus, todayAsuncion, type SalesClient } from "@/lib/sales";

/* Painel Araújo Tech: link de pagamento (Pagopar), regra de comissão e comissão paga. Só o administrador. */

type ChargeState = AdminState & { link?: string; waText?: string; waPhone?: string };
const fail = (message: string): ChargeState => ({ error: message });
const uuid = z.string().uuid();
const refresh = () => revalidatePath("/comercial", "layout");
const monthEs = (period: string) => new Intl.DateTimeFormat("es-PY", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${period}T12:00:00Z`));

/** Texto do WhatsApp com o link de pagamento (clientes no Paraguai: em espanhol). */
function payText(c: SalesClient, period: string, amount: number, link: string) {
  const who = c.contact_name ? ` ${c.contact_name.split(" ")[0]}` : "";
  return `Hola${who}, te escribimos de Araújo Tech Sistemas. Te enviamos el link para pagar la mensualidad de ${c.business_name} (${monthEs(period)}): Gs. ${amount.toLocaleString("es-PY")}.\n\nPagá con tarjeta, transferencia, Tigo Money o en boca de cobranza:\n${link}\n\nApenas se confirma el pago, el sistema queda al día solo. ¡Gracias!`;
}

/** Gera (ou reaproveita) o link de pagamento do mês em aberto do cliente. */
export async function createPayLink(_: ChargeState, fd: FormData): Promise<ChargeState> {
  const { supabase, isAdmin, name: who } = await requireSales();
  if (!isAdmin) return fail("Só o administrador gera links de pagamento.");
  const p = z.object({
    id: uuid,
    doc: z.string().trim().regex(/^[0-9.\-A-Za-z]{3,20}$/),
    email: z.string().trim().toLowerCase().email().max(200),
  }).safeParse({ id: fd.get("id"), doc: fd.get("doc"), email: fd.get("email") });
  if (!p.success) {
    const f = p.error.issues[0]?.path[0];
    return fail(f === "doc" ? "Informe a CI ou o RUC de quem paga (o Pagopar pede)." : f === "email" ? "Informe um e-mail válido de quem paga (o Pagopar manda o comprovante)." : "Dados inválidos.");
  }
  const { pagoparKeys, createPagoparOrder } = await import("@/lib/pagopar");
  if (!pagoparKeys()) return fail("Faltam as chaves do Pagopar na Vercel (PAGOPAR_PUBLIC_KEY e PAGOPAR_PRIVATE_KEY).");
  const { data: c } = await supabase.from("sales_clients").select("*").eq("id", p.data.id).maybeSingle();
  if (!c) return fail("Cliente não encontrado.");
  const cl = c as SalesClient & { billing_doc?: string | null; billing_email?: string | null };
  if (cl.trial_until) return fail("Este cliente está em teste: termine o teste primeiro.");
  if (cl.own_install) return fail("Instalação própria: não tem cobrança.");
  if (!(Number(cl.amount) > 0)) return fail("Este cliente está sem valor por mês.");
  await supabase.from("sales_clients").update({ billing_doc: p.data.doc, billing_email: p.data.email }).eq("id", cl.id);
  const { data: pays } = await supabase.from("sales_client_payments").select("period").eq("client_id", cl.id).limit(2000);
  const st = billingStatus(cl, new Set((pays ?? []).map((x: { period: string }) => x.period)), todayAsuncion());
  const amount = Math.round(amountFor(cl, st.period));

  // Já existe um link pendente deste mês, do mesmo valor e com menos de 10 dias: reaproveita
  const { data: open } = await supabase.from("sales_charges").select("*").eq("client_id", cl.id).eq("period", st.period).eq("status", "pending").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (open?.link && Number(open.amount) === amount && Date.parse(open.created_at) > Date.now() - 10 * 864e5) {
    return { ok: true, message: "Este mês já tinha um link de pagamento: é o mesmo.", link: open.link, waText: payText(cl, st.period, amount, open.link), waPhone: cl.contact_phone ?? undefined };
  }
  const { data: ch, error } = await supabase.from("sales_charges").insert({ client_id: cl.id, period: st.period, amount, provider: "pagopar", status: "pending", created_by: who }).select("id").single();
  if (error || !ch) return fail(error?.code === "42P01" ? "Falta rodar a migração 31 no Supabase." : "Não foi possível criar a cobrança.");
  const phone = (cl.contact_phone ?? "").replace(/\D/g, "");
  try {
    const o = await createPagoparOrder({
      orderId: ch.id, amount, days: 15,
      description: `Mensualidad ${cl.business_name} ${monthEs(st.period)}`.slice(0, 200),
      buyer: { name: cl.contact_name || cl.business_name, email: p.data.email, phone: phone ? (phone.startsWith("0") ? `+595${phone.slice(1)}` : `+${phone}`) : "", doc: p.data.doc.replace(/\D/g, "") || p.data.doc, ruc: p.data.doc.includes("-") ? p.data.doc : "" },
    });
    await supabase.from("sales_charges").update({ provider_ref: o.hash, link: o.url }).eq("id", ch.id);
    refresh();
    return { ok: true, message: `Link de pagamento de ${monthEs(st.period)} criado. Quando pagarem, o painel marca pago sozinho.`, link: o.url, waText: payText(cl, st.period, amount, o.url), waPhone: cl.contact_phone ?? undefined };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro no Pagopar";
    await supabase.from("sales_charges").update({ status: "error", error: msg.slice(0, 500) }).eq("id", ch.id);
    refresh();
    return fail(msg);
  }
}

/** Confere agora no Pagopar se o link foi pago (para quando o aviso automático não chegou). */
export async function checkPayLink(chargeId: string): Promise<AdminState> {
  const { supabase, isAdmin, name: who } = await requireSales();
  if (!isAdmin || !uuid.safeParse(chargeId).success) return { error: "Sem permissão." };
  const { data: ch } = await supabase.from("sales_charges").select("*").eq("id", chargeId).maybeSingle();
  if (!ch?.provider_ref) return { error: "Cobrança não encontrada." };
  const { getPagoparOrder } = await import("@/lib/pagopar");
  const o = await getPagoparOrder(ch.provider_ref);
  if (!o) return { error: "O Pagopar não respondeu. Tente de novo em instantes." };
  if (o.pagado) {
    const { chargePaid } = await import("@/lib/sales-pay");
    const r = await chargePaid(supabase, ch, `${who} (conferido no Pagopar)`);
    refresh();
    return { ok: true, message: `Pago no Pagopar: ${r}.` };
  }
  if (o.cancelado) {
    await supabase.from("sales_charges").update({ status: "canceled", error: "Vencido ou cancelado no Pagopar" }).eq("id", ch.id);
    refresh();
    return { ok: true, message: "O link venceu ou foi cancelado no Pagopar. Gere um novo." };
  }
  return { ok: true, message: "Ainda não foi pago." };
}

/** Regra geral de comissão (e a própria de cada vendedor). */
export async function saveCommission(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, isAdmin, name: who } = await requireSales();
  if (!isAdmin) return { error: "Só o administrador muda a comissão." };
  const mode = String(fd.get("mode") ?? "");
  if (!["recurring", "first", "fixed"].includes(mode)) return { error: "Escolha como calcular." };
  const pct = Number(String(fd.get("pct") ?? "").replace(",", "."));
  const fixed = Number(String(fd.get("fixed") ?? "").replace(/\D/g, "") || 0);
  if (!(pct >= 0 && pct <= 100)) return { error: "A porcentagem vai de 0 a 100." };
  const { error } = await supabase.from("sales_config").update({ commission_mode: mode, commission_pct: pct, commission_fixed: fixed, updated_at: new Date().toISOString(), updated_by: who }).eq("id", 1);
  if (error) return { error: error.code === "42703" ? "Falta rodar a migração 31 no Supabase." : "Não foi possível salvar." };
  // Regras próprias: campos rep_<id>_pct / rep_<id>_fixed (vazio = usa a geral)
  for (const [k, v] of fd.entries()) {
    const m = /^rep_([0-9a-f-]{36})_(pct|fixed)$/.exec(k);
    if (!m || m[2] !== "pct") continue;
    const rep = m[1];
    const rp = String(v).trim();
    const rf = String(fd.get(`rep_${rep}_fixed`) ?? "").replace(/\D/g, "");
    if (!rp && !rf) { await supabase.from("sales_commission_rules").delete().eq("rep_id", rep); continue; }
    const pv = rp ? Number(rp.replace(",", ".")) : null;
    if (pv !== null && !(pv >= 0 && pv <= 100)) return { error: "A porcentagem de cada vendedor vai de 0 a 100." };
    await supabase.from("sales_commission_rules").delete().eq("rep_id", rep);
    await supabase.from("sales_commission_rules").insert({ rep_id: rep, pct: pv, fixed: rf ? Number(rf) : null, updated_at: new Date().toISOString(), updated_by: who });
  }
  refresh();
  return { ok: true, message: "Comissão salva." };
}

/** Marca (ou desmarca) a comissão do mês como paga ao vendedor. */
export async function setCommissionPaid(repId: string, period: string, amount: number, paid: boolean): Promise<AdminState> {
  const { supabase, isAdmin, name: who } = await requireSales();
  if (!isAdmin || !uuid.safeParse(repId).success || !/^\d{4}-\d{2}-01$/.test(period)) return { error: "Sem permissão." };
  const { error: delErr } = await supabase.from("sales_commission_payouts").delete().eq("rep_id", repId).eq("period", period);
  const { error } = paid
    ? await supabase.from("sales_commission_payouts").insert({ rep_id: repId, period, amount: Math.max(0, Math.round(amount)), paid_at: new Date().toISOString(), paid_by: who })
    : { error: delErr };
  if (error) return { error: "Não foi possível salvar." };
  refresh();
  return { ok: true, message: paid ? "Comissão marcada como paga." : "Comissão voltou para a pagar." };
}
