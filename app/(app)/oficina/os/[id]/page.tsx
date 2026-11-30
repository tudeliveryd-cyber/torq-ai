import Link from "@/components/app/app-link";
import { notFound } from "next/navigation";
import { FileDown, MessageSquareText, Pencil } from "lucide-react";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { deleteOrder } from "@/app/actions/workshop";
import { BackLink } from "@/components/app/back-link";
import { buttonClass } from "@/components/ui/button";
import { AddItemForm, EditItemForm, OrderEditForm, RemoveItem } from "@/components/workshop/order-forms";
import { getDictionary } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/format";
import { createClient, getUser } from "@/lib/supabase/server";
import { getMyWorkshop, localDay, numTag, shopDate, shopMoney, shopVehicleLabel, usageUnit, workshopTz, type ShopVehicle } from "@/lib/workshop";
import { ShareCard } from "@/components/workshop/share-card";
import { OrderPhotos, PaymentForm, RemovePayment } from "@/components/workshop/order-extras";
import { waNumber } from "@/lib/whatsapp";
import { publicOrigin } from "@/lib/origin";
import { quotePath } from "@/lib/quote-link";

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ item?: string; erro?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ t, locale }, mine, user] = await Promise.all([getDictionary(), getMyWorkshop(), getUser()]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const tz = workshopTz(ws.country);
  const supabase = await createClient();
  const { data: order } = await supabase
    .from("service_orders")
    .select("*, clients(id, name, phone), shop_vehicles(*), service_order_items(*)")
    .eq("id", id)
    .eq("workshop_id", ws.id)
    .maybeSingle();
  if (!order) notFound();
  // Quem abriu a OS (B13): nome vindo da equipe da oficina
  const { data: team } = await supabase.rpc("workshop_team");
  const opener = ((team ?? []) as { user_id: string; full_name: string | null; email: string }[]).find((m) => m.user_id === order.created_by);
  const openerName = opener ? opener.full_name || opener.email : null;
  const { data: convs } = await supabase.from("conversations").select("id, title").eq("user_id", user!.id).order("updated_at", { ascending: false }).limit(30);
  const conversations = convs ?? [];
  const ownsConversation = order.conversation_id ? conversations.some((c) => c.id === order.conversation_id) || (await supabase.from("conversations").select("id").eq("id", order.conversation_id).maybeSingle()).data != null : false;
  if (order.conversation_id && !conversations.some((c) => c.id === order.conversation_id)) conversations.unshift({ id: order.conversation_id, title: "—" });

  const c = order.clients as { id: string; name: string; phone: string | null };
  const v = order.shop_vehicles as ShopVehicle;
  const items = ((order.service_order_items ?? []) as { id: string; kind: "labor" | "part"; description: string; quantity: number; unit_price: number; created_at: string }[]).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const money = (n: number) => shopMoney(n, ws.currency, locale);
  // Ordem entregue ou cancelada: os itens ficam travados (o total faz parte do que o cliente recebeu)
  const closed = order.status === "delivered" || order.status === "canceled";
  const canEditItems = mine!.canWrite && !closed;
  const editing = canEditItems && sp.item ? items.find((i) => i.id === sp.item) : undefined;
  const isOwner = mine!.role === "owner";
  const editLink = (itemId: string) => (
    <Link href={`/oficina/os/${order.id}?item=${itemId}#editar-item`} title={w.orders.editItem} aria-label={w.orders.editItem} data-testid="item-edit" className="inline-flex h-8 w-8 items-center justify-center rounded-md text-graphite-500 transition-colors hover:bg-mist hover:text-graphite">
      <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
  // Migração 21 (orçamento ao cliente e próxima revisão): sem as colunas, os recursos não aparecem
  const o21 = order as typeof order & { quote_token?: string | null; quote_status?: string | null; quote_shared_at?: string | null; quote_responded_at?: string | null; quote_response_name?: string | null; quote_response_total?: number | null; next_service_date?: string | null; next_service_km?: number | null };
  const hasM21 = "quote_status" in order;
  let quoteLink: string | null = null;
  if (hasM21 && o21.quote_token) quoteLink = `${await publicOrigin()}${quotePath(ws.name, o21.quote_token)}`;
  // Migração 22: pagamentos e fotos (sem as tabelas, as seções não aparecem)
  const [{ data: payRows, error: payErr }, { data: photoRows, error: photoErr }] = await Promise.all([
    supabase.from("service_order_payments").select("id, amount, method, paid_on, note, created_at").eq("order_id", order.id).order("paid_on").order("created_at"),
    supabase.from("service_order_photos").select("id, storage_path, show_client, created_at").eq("order_id", order.id).order("created_at"),
  ]);
  const payments = (payRows ?? []) as { id: string; amount: number; method: string; paid_on: string; note: string | null }[];
  const paidSum = payments.reduce((s, p) => s + Number(p.amount), 0);
  const balance = Math.max(0, Number(order.total) - paidSum);
  const payStatus = paidSum <= 0 ? "pending" : balance > 0 ? "partial" : "paid";
  const photoList = (photoRows ?? []) as { id: string; storage_path: string; show_client: boolean }[];
  let photoUrls = new Map<string, string>();
  if (photoList.length) {
    const { data: signed } = await supabase.storage.from("order-photos").createSignedUrls(photoList.map((p) => p.storage_path), 3600);
    photoUrls = new Map((signed ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path as string, x.signedUrl as string]));
  }
  const qty = (n: number) => Number(n).toLocaleString(numTag(locale), { maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      <BackLink href="/oficina/os" label={w.orders.title} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="h-display text-2xl">{fmt(w.orders.number, { n: order.number })}</h1>
          <p className="mt-1 text-sm text-graphite-600">
            {fmt(w.orders.opened, { date: shopDate(order.opened_at, locale, tz) })}
            {order.closed_at && ` · ${fmt(w.orders.closed, { date: shopDate(order.closed_at, locale, tz) })}`}
          </p>
          {openerName && <p className="mt-0.5 text-sm text-graphite-600" data-testid="order-opener">{fmt(w.orders.openedBy, { name: openerName })}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {order.conversation_id && ownsConversation && (
            <Link href={`/assistente/${order.conversation_id}`} className={buttonClass("ghost", "sm", "border border-mist-200 bg-white")}>
              <MessageSquareText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {w.orders.openConversation}
            </Link>
          )}
          <a href={`/api/oficina/os/${order.id}/pdf`} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")}>
            <FileDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {w.orders.pdf}
          </a>
          <a href={`/api/oficina/os/${order.id}/pdf?tipo=orcamento`} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")} data-testid="quote-pdf">
            <FileDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {w.orders.quotePdf}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link href={`/oficina/clientes/${c.id}`} className="rounded-xl border border-mist-200 bg-white p-5 hover:border-graphite-500">
          <p className="text-[12.5px] font-medium text-graphite-500">{w.fields.client}</p>
          <p className="mt-1 font-medium">{c.name}</p>
          {c.phone && <p className="text-sm text-graphite-600">{c.phone}</p>}
        </Link>
        <Link href={`/oficina/veiculos/${v.id}`} className="rounded-xl border border-mist-200 bg-white p-5 hover:border-graphite-500">
          <p className="text-[12.5px] font-medium text-graphite-500">{w.fields.vehicle}</p>
          <p className="mt-1 font-medium">{shopVehicleLabel(v)}</p>
          {v.vin && <p className="tabular-nums text-xs text-graphite-600">{v.vin}</p>}
        </Link>
      </div>

      <section className="overflow-hidden rounded-xl border border-mist-200 bg-white">
        <h2 className="border-b border-mist-200 px-5 py-4 font-semibold">{w.orders.items}</h2>
        {items.length === 0 ? (
          <p className="px-5 py-6 text-sm text-graphite-600">{w.orders.noItems}</p>
        ) : (
          <>
          {/* Celular: itens em lista */}
          <ul className="divide-y divide-mist-200 sm:hidden">
            {items.map((i) => (
              <li key={i.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{i.description}</span>
                  <span className="block text-graphite-500">
                    {w.orders.kinds[i.kind]} · {qty(i.quantity)} × {money(Number(i.unit_price))}
                  </span>
                </span>
                <span className="tabular-nums">{money(Number(i.quantity) * Number(i.unit_price))}</span>
                {canEditItems && editLink(i.id)}
                {canEditItems && <RemoveItem id={i.id} label={t.app.common.delete} />}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs text-graphite-500">
                <tr className="border-b border-mist-200">
                  <th className="px-5 py-2 font-medium">{w.fields.description}</th>
                  <th className="px-3 py-2 font-medium">{w.fields.kind}</th>
                  <th className="px-3 py-2 text-right font-medium">{w.fields.quantity}</th>
                  <th className="px-3 py-2 text-right font-medium">{w.fields.unitPrice}</th>
                  <th className="px-3 py-2 text-right font-medium">{w.fields.subtotal}</th>
                  {canEditItems && <th className="w-20" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-200">
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className="px-5 py-2.5">{i.description}</td>
                    <td className="px-3 py-2.5 text-graphite-600">{w.orders.kinds[i.kind]}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{qty(i.quantity)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{money(Number(i.unit_price))}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{money(Number(i.quantity) * Number(i.unit_price))}</td>
                    {canEditItems && (
                      <td className="whitespace-nowrap pr-3 text-right">
                        {editLink(i.id)}
                        <RemoveItem id={i.id} label={t.app.common.delete} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
        <div className="flex items-center justify-between border-t border-mist-200 bg-mist px-5 py-3">
          <span className="font-medium">{w.orders.total}</span>
          <span className="tabular-nums text-lg font-semibold" data-testid="order-total">{money(Number(order.total))}</span>
        </div>
        {editing && (
          <div id="editar-item" className="scroll-mt-24">
            <EditItemForm t={w} item={editing} cancelHref={`/oficina/os/${order.id}`} submit={t.app.common.save} cancel={t.app.common.cancel} />
          </div>
        )}
        {canEditItems && !editing && <AddItemForm t={w} orderId={order.id} />}
        {mine!.canWrite && closed && (
          <p className="border-t border-mist-200 px-5 py-3 text-sm text-graphite-600" data-testid="order-closed-hint">
            {fmt(w.list.closedHint, { status: w.orders.status[order.status].toLowerCase() })}
          </p>
        )}
      </section>

      {!payErr && (
        <section className="overflow-hidden rounded-xl border border-mist-200 bg-white" data-testid="order-payments" data-status={payStatus}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mist-200 px-5 py-4">
            <h2 className="font-semibold">{w.payments.title}</h2>
            {Number(order.total) > 0 && <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${payStatus === "paid" ? "bg-emerald-50 text-emerald-700" : payStatus === "partial" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"}`}>{w.payments.status[payStatus]}</span>}
          </div>
          {payments.length === 0 ? (
            <p className="px-5 py-4 text-sm text-graphite-600">{w.payments.empty}</p>
          ) : (
            <ul className="divide-y divide-mist-200">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-sm" data-testid="payment-row">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{w.payments.methods[p.method] ?? p.method}</span>
                    <span className="block text-graphite-500">{shopDate(`${String(p.paid_on).slice(0, 10)}T12:00:00Z`, locale, tz)}{p.note ? ` · ${p.note}` : ""}</span>
                  </span>
                  <span className="tabular-nums">{money(Number(p.amount))}</span>
                  {isOwner && mine!.canWrite && <RemovePayment id={p.id} label={w.payments.remove} />}
                </li>
              ))}
            </ul>
          )}
          <dl className="space-y-1 border-t border-mist-200 bg-mist px-5 py-3 text-sm">
            <div className="flex justify-between"><dt>{w.payments.paid}</dt><dd className="tabular-nums" data-testid="payment-paid">{money(paidSum)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>{w.payments.balance}</dt><dd className={`tabular-nums ${balance > 0 ? "text-red-700" : Number(order.total) > 0 ? "text-emerald-700" : "text-graphite"}`} data-testid="payment-balance">{money(balance)}</dd></div>
          </dl>
          {mine!.canWrite && order.status !== "canceled" && balance > 0 && (
            <PaymentForm t={w} orderId={order.id} suggested={String(balance)} today={localDay(new Date(), tz)} />
          )}
        </section>
      )}

      {!photoErr && (
        <OrderPhotos t={w} orderId={order.id} canWrite={mine!.canWrite && order.status !== "canceled"} photos={photoList.map((p) => ({ id: p.id, show_client: p.show_client, url: photoUrls.get(p.storage_path) ?? null }))} />
      )}

      {hasM21 && mine!.canWrite && (
        <ShareCard
          w={w}
          order={{ id: order.id, status: order.status, total: Number(order.total), quote_status: o21.quote_status ?? null, quote_shared_at: o21.quote_shared_at ?? null, quote_responded_at: o21.quote_responded_at ?? null, quote_response_name: o21.quote_response_name ?? null, quote_response_total: o21.quote_response_total ?? null }}
          hasItems={items.length > 0}
          hasPhone={waNumber(c.phone, ws.country) != null}
          link={quoteLink}
          date={(iso) => shopDate(iso, locale, tz)}
          money={money}
          error={sp.erro}
        />
      )}

      <section className="rounded-xl border border-mist-200 bg-white p-5 sm:p-6">
        <OrderEditForm
          t={w}
          order={{ id: order.id, status: order.status, complaint: order.complaint, diagnosis: order.diagnosis, notes: order.notes, mileage: order.mileage, conversation_id: order.conversation_id }}
          nextService={hasM21 ? { date: o21.next_service_date ? String(o21.next_service_date).slice(0, 10) : null, km: o21.next_service_km ?? null, unit: usageUnit(v.category) } : undefined}
          conversations={conversations}
          canWrite={mine!.canWrite}
          submit={t.app.common.save}
        />
      </section>

      {mine!.canWrite && isOwner && (
        <div className="border-t border-mist-200 pt-6" data-testid="order-delete">
          {order.status === "delivered" ? (
            <p className="text-xs text-graphite-500">{w.orders.deliveredNoDelete}</p>
          ) : (
            <ConfirmDelete action={deleteOrder.bind(null, order.id)} label={w.orders.deleteOrder} warning={w.orders.deleteOrderWarning} confirmLabel={t.app.common.confirmDelete} cancelLabel={t.app.common.cancel} />
          )}
        </div>
      )}
    </div>
  );
}
