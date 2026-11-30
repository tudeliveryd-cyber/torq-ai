/** Linha devolvida por admin_customer_progress (migração 23). */
export interface ProgressRow {
  user_id: string;
  password_set: boolean;
  last_sign_in_at: string | null;
  workshop_name: string | null;
  shop_complete: boolean;
  has_logo: boolean;
  clients: number;
  vehicles: number;
  diagnoses: number;
  reports: number;
}

export interface Step { key: string; label: string; done: boolean }

/** Os 8 passos de quem começa a usar o TORQ AI (para saber quem precisa de ajuda). */
export function progressSteps(p: ProgressRow): Step[] {
  return [
    { key: "password", label: "Criou a senha", done: p.password_set },
    { key: "login", label: "Já entrou no sistema", done: !!p.last_sign_in_at },
    { key: "shop", label: "Dados da oficina completos", done: p.shop_complete },
    { key: "logo", label: "Logo da oficina", done: p.has_logo },
    { key: "client", label: "Primeiro cliente", done: Number(p.clients) > 0 },
    { key: "vehicle", label: "Primeiro veículo", done: Number(p.vehicles) > 0 },
    { key: "diagnosis", label: "Primeiro diagnóstico", done: Number(p.diagnoses) > 0 },
    { key: "report", label: "Primeiro relatório PDF", done: Number(p.reports) > 0 },
  ];
}

export const progressScore = (steps: Step[]) => steps.filter((s) => s.done).length;

/** Precisa de ajuda: ainda não entrou, ou fez menos da metade dos passos. */
export const needsHelp = (steps: Step[]) => !steps[1].done || progressScore(steps) < 4;

/** Mensagem pronta para oferecer o plano antes do teste acabar (o admin envia pelo WhatsApp; nada é enviado sozinho). */
export function trialOffer(name: string | null, plan: string | null, days: number, locale: string | null) {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  const es = locale !== "pt";
  const when = es
    ? days <= 0 ? "termina hoy" : days === 1 ? "termina mañana" : `termina en ${days} días`
    : days <= 0 ? "termina hoje" : days === 1 ? "termina amanhã" : `termina em ${days} dias`;
  return es
    ? `Hola${first ? ` ${first}` : ""}, ¿cómo está? Le escribo de TORQ AI. Su período de prueba${plan ? ` del plan ${plan}` : ""} ${when}.\n\n¿Qué le pareció el sistema? Si quiere seguir usándolo sin perder sus datos, le paso las opciones de plan y la forma de pago.`
    : `Olá${first ? ` ${first}` : ""}, tudo bem? Aqui é do TORQ AI. Seu período de teste${plan ? ` do plano ${plan}` : ""} ${when}.\n\nO que achou do sistema? Se quiser continuar usando sem perder seus dados, te passo as opções de plano e a forma de pagamento.`;
}

export interface TrialRow {
  user_id: string; email: string; full_name: string | null; plan_id: string; plan_name: string | null; ends_at: string;
  days_left: number; workshop_name: string | null; phone: string | null; country: string | null; last_sign_in_at: string | null; locale: string | null;
}

export const daysTone = (n: number): "bad" | "warn" | "ok" => (n <= 1 ? "bad" : n <= 3 ? "warn" : "ok");
export const daysText = (n: number) => (n <= 0 ? "Termina hoje" : n === 1 ? "Falta 1 dia" : `Faltam ${n} dias`);

