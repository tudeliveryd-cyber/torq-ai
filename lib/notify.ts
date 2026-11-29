import "server-only";

/**
 * Avisa o administrador por e-mail (Resend) quando alguém se cadastra.
 * Só funciona com RESEND_API_KEY e ADMIN_NOTIFY_EMAIL configurados no servidor; sem eles, não faz nada.
 * Nunca atrasa nem derruba o cadastro: tempo máximo de 4 s e erros só vão para o log.
 */
export async function notifyNewSignup(info: { name: string; email: string; accountType: string; specialties: string[]; locale: string }) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!key || !to) return;
  const from = process.env.NOTIFY_FROM || "TORQ AI <no-reply@torqaiassist.com>";
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
  const names: Record<string, string> = { motos: "Motos", carros: "Carros", caminhoes: "Caminhões", maquinas: "Máquinas pesadas" };
  const site = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "";
  const rows = [
    ["Nome", info.name],
    ["E-mail", info.email],
    ["Tipo de conta", info.accountType === "workshop" ? "Oficina" : "Mecânico"],
    ["Especialidades", info.specialties.map((s) => names[s] ?? s).join(", ") || "—"],
    ["Idioma", info.locale === "es" ? "Español" : "Português"],
  ];
  const html = `<div style="font-family:Arial,sans-serif;color:#17191D"><h2 style="margin:0 0 12px">Novo cadastro no TORQ AI</h2><table cellpadding="6" style="border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="color:#6B717C">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`)
    .join("")}</table>${site ? `<p style="margin-top:16px"><a href="${esc(site)}/admin/usuarios" style="background:#8A12D6;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Abrir no admin</a></p>` : ""}<p style="color:#6B717C;font-size:12px">Para liberar o acesso: Admin &gt; Usuários &gt; Aplicar plano.</p></div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: to.split(",").map((s) => s.trim()).filter(Boolean), subject: `Novo cadastro: ${info.name || info.email}`, html }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) console.error("[TORQ AI] aviso de cadastro:", res.status, (await res.text()).slice(0, 200));
  } catch (e) {
    console.error("[TORQ AI] aviso de cadastro:", e instanceof Error ? e.message : e);
  }
}
