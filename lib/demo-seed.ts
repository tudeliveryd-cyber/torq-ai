import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_LOGO } from "@/lib/demo-logo";

/**
 * Dados de exemplo da conta de demonstração (para mostrar o sistema numa oficina).
 * Usa a chave secreta (só no servidor, chamado pelo administrador). Clientes sem telefone:
 * nenhum botão de WhatsApp da demonstração manda mensagem para um número real.
 */
const day = (offset: number, hour = 0) => {
  const d = new Date();
  d.setUTCHours(hour + 3, 0, 0, 0); // hora de Asunción (UTC-3)
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString();
};
const dateOnly = (offset: number) => day(offset, 9).slice(0, 10);

type Admin = SupabaseClient;
async function one<T = { id: string }>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>, label: string): Promise<T> {
  const { data, error } = await q;
  if (error || !data) throw new Error(`${label}: ${error?.message ?? "sem dados"}`);
  return data as T;
}
async function run(q: PromiseLike<{ error: { message: string } | null }>, label: string) {
  const { error } = await q;
  if (error) throw new Error(`${label}: ${error.message}`);
}

const DIAG = {
  status: "hypotheses",
  summary: "Toyota Hilux 2.8 diésel con pérdida de potencia y código P0299 (baja presión de sobrealimentación). Lo más probable es una fuga en el circuito de admisión o una falla en la válvula de control del turbo.",
  vehicle: { make: "Toyota", model: "Hilux SRV", year: 2018, engine: "2.8 1GD-FTV", fuel: "diesel" },
  symptoms: ["Pérdida de potencia en subidas", "Testigo de motor encendido", "Silbido al acelerar"],
  codes: [{ code: "P0299", meaning: "Turbocompresor: presión de sobrealimentación baja" }],
  causes: [
    { title: "Fuga en mangueras o intercooler", likelihood: "high", rationale: "El silbido al acelerar y la presión baja indican aire escapando antes del colector.", tests: [{ name: "Prueba de humo o presión del circuito", procedure: "Presurizar la admisión a 1,5 bar con el motor apagado y buscar fugas.", expected_result: "Sin caída de presión en 2 minutos.", tools: "Máquina de humo o regulador con manómetro" }] },
    { title: "Actuador del turbo (VNT) trabado", likelihood: "medium", rationale: "Hollín acumulado puede trabar los álabes y limitar la presión.", tests: [{ name: "Prueba de actuador con escáner", procedure: "Activar el actuador desde el escáner y observar el recorrido.", expected_result: "Recorrido suave y completo.", tools: "Escáner con funciones Toyota" }] },
    { title: "Sensor de presión de admisión (MAP)", likelihood: "low", rationale: "Una lectura errónea puede generar el código sin falla mecánica.", tests: [{ name: "Comparar MAP con presión atmosférica", procedure: "Con contacto y motor apagado, leer el MAP en el escáner.", expected_result: "Aprox. 100 kPa al nivel del mar.", tools: "Escáner" }] },
  ],
  missing_info: [],
  safety: { level: "caution", message: "No exija el motor hasta resolver la falla: puede dañar el turbo." },
  next_step: "Empiece por la prueba de humo del circuito de admisión; es rápida y descarta la causa más común.",
};

const HILUX_CHAT: [string, string][] = [
  ["user", "Hilux 2018 2.8 diésel, 142.000 km. Pierde potencia en las subidas, se prendió el testigo de motor y el escáner marca P0299. Se escucha un silbido al acelerar."],
  ["assistant", "**Resumen:** el código **P0299** indica que el turbo no está llegando a la presión esperada. Con el silbido al acelerar, la causa más probable es una **fuga de aire** en el circuito de admisión.\n\n**Causas probables (de mayor a menor):**\n1. **Fuga en mangueras o intercooler**: revise abrazaderas y mangueras del intercooler; el silbido es una pista fuerte.\n2. **Actuador del turbo (VNT) trabado por hollín**: frecuente en el motor 1GD con mucho uso urbano.\n3. **Sensor MAP con lectura errónea**: menos probable, pero rápido de descartar.\n\n**Pruebas recomendadas:**\n- Prueba de humo o de presión del circuito (1,5 bar, motor apagado).\n- Activar el actuador del turbo con el escáner y observar el recorrido.\n- Con contacto y motor apagado, el MAP debe marcar ~100 kPa.\n\nNo exija el motor hasta resolver la falla: puede dañar el turbo.\n\n¿La pérdida de potencia aparece siempre o solo con el motor caliente?"],
  ["user", "Solo con el motor caliente, después de unos 20 minutos."],
  ["assistant", "Eso refuerza la hipótesis de **fuga que se abre con la temperatura** (manguera que se dilata o abrazadera floja) o del **actuador VNT que se traba en caliente**.\n\n**Siguiente paso:** haga la prueba de humo con el motor caliente. Si no hay fuga, active el actuador desde el escáner con el motor a temperatura de trabajo."],
];

const OTHER_CHATS: { title: string; veh: number; q: string; a: string }[] = [
  { title: "Gol: ralentí inestable en frío", veh: 1, q: "Gol Trend 1.6 2016, 98.500 km. Ralentí inestable solo en frío, sin códigos. Ya cambié bujías.", a: "**Causas probables:** sensor de temperatura del motor con lectura errónea, cuerpo de mariposa sucio o entrada de aire falso. **Primera prueba:** con el motor frío, compare la temperatura del sensor en el escáner con la temperatura ambiente." },
  { title: "CG 160 no arranca con el pedal", veh: 2, q: "Honda CG 160 Titan 2021, 23.400 km. No arranca con el pedal; con el botón arranca normal. Batería nueva.", a: "Si con el botón arranca bien, el problema está en el **sistema del pedal**: revise el engrane del pedal de arranque y su resorte. **Primera prueba:** con el motor apagado, accione el pedal y verifique si el engrane traba en el eje." },
  { title: "Scania: SPN 110 FMI 0 en subida", veh: 3, q: "Scania R 450 2019. En subida larga con carga aparece SPN 110 FMI 0 y baja la potencia.", a: "**SPN 110 FMI 0** indica temperatura del refrigerante por encima del límite. **Causas probables:** radiador obstruido por fuera, termostato que no abre totalmente o falla del embrague del ventilador. **Atención:** detenga el camión si la temperatura sigue subiendo." },
  { title: "CAT 320: pérdida de fuerza hidráulica", veh: 4, q: "Excavadora Caterpillar 320 GC 2020, 6.200 horas. Pierde fuerza el brazo cuando el aceite está caliente.", a: "Pérdida de fuerza con el aceite caliente sugiere **desgaste de la bomba hidráulica** o **válvula de alivio** con ajuste bajo. **Primera prueba:** mida la presión de alivio del circuito principal con el aceite a temperatura de trabajo y compare con el valor del fabricante." },
];

/** Cria (ou recria, depois de zerar) os dados da oficina de demonstração. Devolve o id da oficina. */
export async function seedDemo(admin: Admin, user: string, shopName: string): Promise<string> {
  // Oficina (já existente é reaproveitada: nome, logo e equipe ficam)
  const { data: existing } = await admin.from("workshops").select("id").eq("owner_id", user).limit(1).maybeSingle();
  const ws: string = existing?.id
    ? existing.id
    : (await one(admin.from("workshops").insert({ owner_id: user, name: shopName, city: "Asunción", address: "Av. Mcal. López 1520", country: "PY", currency: "PYG", specialties: ["motos", "carros", "caminhoes", "maquinas"] }).select("id").single(), "oficina")).id;
  const { count: logos } = await admin.from("workshop_logos").select("workshop_id", { count: "exact", head: true }).eq("workshop_id", ws);
  if (!logos) await run(admin.from("workshop_logos").insert({ workshop_id: ws, data: DEMO_LOGO }), "logo");

  // Garagem e consultas do assistente
  const garage = [
    { make: "Toyota", model: "Hilux SRV", year: 2018, fuel: "diesel", category: "pickup", mileage: 142000, plate: "AAKR 512", engine: "2.8 1GD-FTV" },
    { make: "Volkswagen", model: "Gol Trend", year: 2016, fuel: "gasoline", category: "car", mileage: 98500, plate: "BCD 334", engine: "1.6 MSI" },
    { make: "Honda", model: "CG 160 Titan", year: 2021, fuel: "gasoline", category: "motorcycle", mileage: 23400, plate: "123 ABC", engine: "160 cc" },
    { make: "Scania", model: "R 450", year: 2019, fuel: "diesel", category: "truck", mileage: 385000, plate: "XBC 901", engine: "DC13 450 cv" },
    { make: "Caterpillar", model: "320 GC", year: 2020, fuel: "diesel", category: "machinery", mileage: 6200, plate: "S/N 320-0412", engine: "C4.4" },
  ];
  const vids = (await one<{ id: string }[]>(admin.from("vehicles").insert(garage.map((v) => ({ ...v, user_id: user }))).select("id"), "veículos")).map((v) => v.id);
  const hilux = await one(admin.from("conversations").insert({ user_id: user, vehicle_id: vids[0], title: "Hilux pierde potencia · P0299", diagnosis: DIAG, diagnosis_model: "demo", diagnosis_at: new Date().toISOString() }).select("id").single(), "consulta");
  await run(admin.from("messages").insert(HILUX_CHAT.map(([role, content]) => ({ conversation_id: hilux.id, user_id: user, role, content, obd_codes: role === "user" && content.includes("P0299") ? ["P0299"] : [] }))), "mensagens");
  for (const c of OTHER_CHATS) {
    const conv = await one(admin.from("conversations").insert({ user_id: user, vehicle_id: vids[c.veh], title: c.title }).select("id").single(), "consulta");
    await run(admin.from("messages").insert([{ conversation_id: conv.id, user_id: user, role: "user", content: c.q, obd_codes: [] }, { conversation_id: conv.id, user_id: user, role: "assistant", content: c.a, obd_codes: [] }]), "mensagens");
  }

  // Clientes e veículos da oficina (sem telefone: nada vai para número real)
  const cl = (await one<{ id: string; name: string }[]>(admin.from("clients").insert([
    { workshop_id: ws, name: "Roberto Giménez", document: "3.456.789" },
    { workshop_id: ws, name: "María Fernández", document: "4.567.890" },
    { workshop_id: ws, name: "Transportes Itá S.A.", document: "80012345-6" },
    { workshop_id: ws, name: "Agro San Pedro", document: "80098765-1" },
    { workshop_id: ws, name: "Luis Cabrera" },
  ]).select("id, name"), "clientes"));
  const sv = await one<{ id: string }[]>(admin.from("shop_vehicles").insert([
    { workshop_id: ws, client_id: cl[0].id, make: "Toyota", model: "Hilux SRV", year: 2018, fuel: "diesel", category: "pickup", mileage: 142000, plate: "AAKR 512" },
    { workshop_id: ws, client_id: cl[1].id, make: "Volkswagen", model: "Gol Trend", year: 2016, fuel: "gasoline", category: "car", mileage: 98500, plate: "BCD 334" },
    { workshop_id: ws, client_id: cl[2].id, make: "Scania", model: "R 450", year: 2019, fuel: "diesel", category: "truck", mileage: 385000, plate: "XBC 901" },
    { workshop_id: ws, client_id: cl[3].id, make: "Caterpillar", model: "320 GC", year: 2020, fuel: "diesel", category: "machinery", mileage: 6200, plate: "S/N 320-0412" },
    { workshop_id: ws, client_id: cl[4].id, make: "Honda", model: "CG 160 Titan", year: 2021, fuel: "gasoline", category: "motorcycle", mileage: 23400, plate: "123 ABC" },
  ]).select("id"), "veículos da oficina");

  // Ordens de serviço em situações diferentes (itens antes de mudar a situação)
  const orders: { c: number; status: string; complaint: string; diagnosis?: string; items: [string, string, number, number][]; paid?: number; next?: number }[] = [
    { c: 0, status: "in_progress", complaint: "Pierde potencia en subidas, testigo de motor encendido.", diagnosis: "P0299: fuga en manguera del intercooler (lado caliente). Abrazadera floja y manguera fisurada.", items: [["labor", "Diagnóstico con escáner y prueba de humo", 1, 150000], ["part", "Manguera de intercooler (original)", 1, 420000], ["part", "Abrazadera reforzada", 2, 35000], ["labor", "Reemplazo de manguera y borrado de códigos", 1, 120000]] },
    { c: 1, status: "waiting_parts", complaint: "Ralentí inestable en frío.", items: [["part", "Sensor de temperatura del motor", 1, 185000], ["labor", "Limpieza del cuerpo de mariposa", 1, 90000]] },
    { c: 2, status: "ready", complaint: "Temperatura alta en subida con carga (SPN 110 FMI 0).", diagnosis: "Radiador obstruido por fuera y termostato trabado.", items: [["part", "Termostato", 1, 380000], ["labor", "Limpieza de radiador y cambio de termostato", 1, 450000], ["part", "Refrigerante 20 L", 1, 520000]], paid: 600000 },
    { c: 3, status: "delivered", complaint: "Pérdida de fuerza hidráulica en caliente.", diagnosis: "Válvula de alivio con ajuste bajo. Ajustada a la presión del fabricante.", items: [["labor", "Medición y ajuste de presión hidráulica", 1, 650000], ["part", "Filtro hidráulico", 1, 310000]], paid: 960000, next: 60 },
    { c: 4, status: "open", complaint: "No arranca con el pedal.", items: [] },
  ];
  for (const o of orders) {
    const so = await one(admin.from("service_orders").insert({ workshop_id: ws, number: 0, client_id: cl[o.c].id, vehicle_id: sv[o.c].id, status: "open", complaint: o.complaint, diagnosis: o.diagnosis ?? null, created_by: user }).select("id").single(), "ordem");
    if (o.items.length) await run(admin.from("service_order_items").insert(o.items.map(([kind, description, quantity, unit_price]) => ({ order_id: so.id, workshop_id: ws, kind, description, quantity, unit_price }))), "itens");
    if (o.paid) await run(admin.from("service_order_payments").insert({ order_id: so.id, workshop_id: ws, amount: o.paid, method: "transfer", paid_on: dateOnly(-1), created_by: user }), "pagamento");
    const patch: Record<string, unknown> = {};
    if (o.status !== "open") patch.status = o.status;
    if (o.next) patch.next_service_date = dateOnly(o.next);
    if (Object.keys(patch).length) await run(admin.from("service_orders").update(patch).eq("id", so.id), "situação");
  }

  // Agenda de hoje e amanhã
  await run(admin.from("appointments").insert([
    { workshop_id: ws, client_id: cl[0].id, vehicle_id: sv[0].id, title: "Revisión Hilux – entrega", starts_at: day(0, 10), ends_at: day(0, 11), status: "confirmed" },
    { workshop_id: ws, client_id: cl[1].id, vehicle_id: sv[1].id, title: "Gol – cambio de sensor", starts_at: day(0, 14), ends_at: day(0, 15), status: "confirmed" },
    { workshop_id: ws, client_id: cl[4].id, vehicle_id: sv[4].id, title: "CG 160 – diagnóstico", starts_at: day(1, 9), ends_at: day(1, 10), status: "scheduled" },
  ]), "agenda");
  return ws;
}
