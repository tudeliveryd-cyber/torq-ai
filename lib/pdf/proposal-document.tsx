import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { fmtMoney, localize, proposalCode, type PLang, type ProposalSnapshot } from "@/lib/proposal";

/* PDF da proposta comercial (Araújo Tech Sistemas). Feito a partir da versão congelada: é igual ao que o cliente vê no link.
   Nunca recebe custos internos, margem nem horas. */

const fontDir = path.join(process.cwd(), "lib", "pdf", "fonts");
let ready = false;
function fonts() {
  if (ready) return;
  Font.register({ family: "PInter", fonts: [400, 500, 600, 700].map((w) => ({ src: path.join(fontDir, `inter-latin-${w}-normal.woff`), fontWeight: w })) });
  Font.register({ family: "PArchivo", fonts: [600, 700].map((w) => ({ src: path.join(fontDir, `archivo-latin-${w}-normal.woff`), fontWeight: w })) });
  Font.registerHyphenationCallback((word) => [word]);
  ready = true;
}
const LOGO = path.join(process.cwd(), "lib", "pdf", "brand", "araujo-tech-logo-branco.png");

const C = { ink: "#0B0414", text: "#17191D", g600: "#4A4F59", g500: "#6B717C", line: "#E4E6EA", mist: "#F4F5F7", brand: "#8A12D6", gold: "#FFC21A", white: "#FFFFFF", green: "#1F8F4E" };
const s = StyleSheet.create({
  page: { fontFamily: "PInter", fontSize: 9.5, color: C.text, paddingTop: 92, paddingBottom: 60, paddingHorizontal: 42, lineHeight: 1.45 },
  header: { position: "absolute", top: 0, left: 0, right: 0, height: 66, backgroundColor: C.ink, paddingHorizontal: 42, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  accent: { position: "absolute", top: 66, left: 0, right: 0, height: 3, backgroundColor: C.gold },
  hMeta: { color: "#C9CBD1", fontSize: 8, textAlign: "right" },
  hTitle: { color: C.white, fontSize: 10, fontWeight: 600, textAlign: "right" },
  footer: { position: "absolute", bottom: 24, left: 42, right: 42, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: C.g500, borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 7 },
  eyebrow: { fontSize: 7.5, color: C.brand, letterSpacing: 1.4, textTransform: "uppercase", fontWeight: 600, marginBottom: 5 },
  h1: { fontFamily: "PArchivo", fontWeight: 700, fontSize: 22, lineHeight: 1.15, color: C.ink },
  h2: { fontFamily: "PArchivo", fontWeight: 700, fontSize: 12.5, color: C.ink, marginBottom: 6 },
  section: { marginTop: 18 },
  box: { backgroundColor: C.mist, borderRadius: 6, padding: 11 },
  grid: { flexDirection: "row", flexWrap: "wrap", borderWidth: 0.75, borderColor: C.line, borderRadius: 6, marginTop: 14 },
  cell: { width: "50%", paddingVertical: 7, paddingHorizontal: 10 },
  label: { fontSize: 6.8, color: C.g500, letterSpacing: 1, textTransform: "uppercase", fontWeight: 600 },
  value: { fontSize: 9.8, marginTop: 2, fontWeight: 500 },
  row: { flexDirection: "row", borderTopWidth: 0.5, borderTopColor: C.line, paddingVertical: 7, alignItems: "flex-start" },
  num: { width: 18, height: 18, borderRadius: 9, backgroundColor: C.ink, color: C.gold, fontSize: 7.5, fontWeight: 700, textAlign: "center", paddingTop: 4, marginRight: 8 },
  bullet: { flexDirection: "row", marginBottom: 2.5 },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: C.brand, marginTop: 5, marginRight: 7 },
  total: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", backgroundColor: C.ink, borderRadius: 6, padding: 12, marginTop: 6 },
  sign: { flexDirection: "row", marginTop: 30, gap: 30 },
  signBox: { flex: 1, borderTopWidth: 0.75, borderTopColor: C.g500, paddingTop: 5, fontSize: 8, color: C.g600 },
  draft: { position: "absolute", top: 330, left: 60, fontSize: 70, color: "#8A12D6", opacity: 0.07, transform: "rotate(-30deg)", fontFamily: "PArchivo", fontWeight: 700 },
});

const fmtDate = (iso?: string | null, lang: PLang = "es") => (iso ? new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : "es-PY", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Asuncion" }).format(new Date(iso)) : "—");
const lines = (t?: string | null) => (t ?? "").split("\n").map((x) => x.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);

function Bullets({ items }: { items: string[] }) {
  return <View>{items.map((x, i) => <View key={i} style={s.bullet} wrap={false}><View style={s.dot} /><Text style={{ flex: 1 }}>{x}</Text></View>)}</View>;
}
function Para({ text }: { text?: string | null }) {
  const ls = (text ?? "").split("\n").filter((x) => x.trim());
  return <View>{ls.map((l, i) => /^\s*[•\-*]\s/.test(l) ? <View key={i} style={s.bullet} wrap={false}><View style={s.dot} /><Text style={{ flex: 1 }}>{l.replace(/^\s*[•\-*]\s*/, "")}</Text></View> : <Text key={i} style={{ marginBottom: 4 }}>{l}</Text>)}</View>;
}

type Logo = { data: Buffer; format: "png" | "jpg" } | null;
function ProposalDoc({ p, draft, decided, lang, logo }: { p: ProposalSnapshot; draft?: boolean; decided?: { name: string | null; doc: string | null; at: string | null } | null; lang: PLang; logo: Logo }) {
  const t = (es: string, pt: string) => (lang === "pt" ? pt : es);
  const fd = (iso?: string | null) => fmtDate(iso, lang);
  const cur = p.currency ?? "PYG";
  const m = (n: number) => fmtMoney(n, cur);
  const code = proposalCode(p.no, p.created_at);
  return (
    <Document title={`${t("Propuesta", "Proposta")} ${code} · ${p.project_name || p.business_name}`} author="Araújo Tech Sistemas">
      <Page size="A4" style={s.page}>
        <View style={s.header} fixed>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf não tem alt */}
          <Image src={LOGO} style={{ width: 140, height: 36 }} />
          <View><Text style={s.hTitle}>{t("Propuesta comercial", "Proposta comercial")}</Text><Text style={s.hMeta}>N.º {code} · {t("Versión", "Versão")} {p.version}{draft ? ` · ${t("BORRADOR", "RASCUNHO")}` : ""}</Text></View>
        </View>
        <View style={s.accent} fixed />
        {draft && <Text style={s.draft} fixed>{t("BORRADOR", "RASCUNHO")}</Text>}

        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ flex: 1 }}>
            <Text style={s.eyebrow}>{t("Propuesta de desarrollo de software", "Proposta de desenvolvimento de software")}</Text>
            <Text style={s.h1}>{p.project_name || `Sistema para ${p.business_name}`}</Text>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf não tem alt */}
          {logo ? <Image src={logo} style={{ maxWidth: 110, maxHeight: 60, objectFit: "contain" }} /> : null}
        </View>
        <View style={s.grid}>
          <View style={s.cell}><Text style={s.label}>Cliente</Text><Text style={s.value}>{p.business_name}</Text></View>
          <View style={s.cell}><Text style={s.label}>{t("Atención", "A/C")}</Text><Text style={s.value}>{p.contact_name || "—"}</Text></View>
          <View style={s.cell}><Text style={s.label}>{t("Fecha", "Data")}</Text><Text style={s.value}>{fd(p.created_at)}</Text></View>
          <View style={s.cell}><Text style={s.label}>{t("Válida hasta", "Válida até")}</Text><Text style={s.value}>{fd(p.valid_until)}</Text></View>
        </View>

        {(p.intro || p.description) && (
          <View style={s.section}><Text style={s.h2}>{t("Presentación y objetivo", "Apresentação e objetivo")}</Text><Para text={p.intro || p.description} /></View>
        )}
        {p.tech_spec && <View style={s.section}><Text style={s.h2}>{t("Descripción del sistema y especificación técnica", "Descrição do sistema e especificação técnica")}</Text><Para text={p.tech_spec} /></View>}
        {p.technologies && <View style={{ marginTop: 6 }}><Text style={{ color: C.g600 }}><Text style={{ fontWeight: 600, color: C.text }}>{t("Tecnologías", "Tecnologias")}: </Text>{p.technologies}</Text></View>}

        {p.modules && p.modules.length > 0 && (
          <View style={s.section}>
            <Text style={s.h2}>{t("Módulos y funcionalidades incluidos", "Módulos e funcionalidades incluídos")}</Text>
            {p.modules.map((mo, i) => (
              <View key={i} style={{ ...s.box, marginBottom: 6 }} wrap={false}>
                <Text style={{ fontWeight: 700, fontSize: 10 }}>{i + 1}. {mo.name}</Text>
                {mo.description ? <Text style={{ color: C.g600, marginTop: 2 }}>{mo.description}</Text> : null}
                {mo.features && mo.features.length > 0 ? <View style={{ marginTop: 4 }}><Bullets items={mo.features} /></View> : null}
              </View>
            ))}
          </View>
        )}

        <View style={s.section} wrap={false}>
          <Text style={s.h2}>{t("Inversión", "Investimento")}</Text>
          {p.items.map((it, i) => (
            <View key={i} style={s.row} wrap={false}>
              <Text style={s.num}>{i + 1}</Text>
              <View style={{ flex: 1, paddingRight: 8 }}><Text style={{ fontWeight: 600 }}>{it.title}</Text>{it.description ? <Text style={{ color: C.g600, fontSize: 8.8 }}>{it.description}</Text> : null}</View>
              <Text style={{ fontWeight: 600 }}>{it.amount ? m(it.amount) : t("Incluido", "Incluído")}</Text>
            </View>
          ))}
          {(p.extras ?? []).filter((e) => !e.monthly).map((e, i) => (
            <View key={`e${i}`} style={s.row} wrap={false}>
              <Text style={{ ...s.num, backgroundColor: C.brand, color: C.white }}>+</Text>
              <View style={{ flex: 1, paddingRight: 8 }}><Text style={{ fontWeight: 600 }}>{e.title}</Text>{e.description ? <Text style={{ color: C.g600, fontSize: 8.8 }}>{e.description}</Text> : null}</View>
              <Text style={{ fontWeight: 600 }}>{m(e.amount)}</Text>
            </View>
          ))}
          {p.discount && p.discount.amount > 0 ? (
            <View style={{ ...s.row, justifyContent: "space-between" }}><Text style={{ color: C.g600 }}>Subtotal</Text><Text>{m(p.subtotal)}</Text></View>
          ) : null}
          {p.discount && p.discount.amount > 0 ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}><Text style={{ color: C.green, fontWeight: 600 }}>{t("Descuento", "Desconto")}{p.discount.type === "pct" ? ` (${p.discount.value}%)` : ""}</Text><Text style={{ color: C.green, fontWeight: 600 }}>− {m(p.discount.amount)}</Text></View>
          ) : null}
          <View style={s.total}>
            <Text style={{ color: C.gold, fontSize: 9, fontWeight: 700, letterSpacing: 1.2 }}>{t("INVERSIÓN TOTAL", "INVESTIMENTO TOTAL")}</Text>
            <Text style={{ color: C.white, fontFamily: "PArchivo", fontWeight: 700, fontSize: 18 }}>{m(p.total)}</Text>
          </View>
          {(p.extras ?? []).filter((e) => e.monthly).length > 0 && (
            <View style={{ ...s.box, marginTop: 6 }}>
              <Text style={{ fontWeight: 600, marginBottom: 3 }}>{t("Servicios mensuales (opcionales)", "Serviços mensais (opcionais)")}</Text>
              {(p.extras ?? []).filter((e) => e.monthly).map((e, i) => <View key={i} style={{ flexDirection: "row", justifyContent: "space-between" }}><Text>{e.title}</Text><Text style={{ fontWeight: 600 }}>{m(e.amount)} / {t("mes", "mês")}</Text></View>)}
            </View>
          )}
        </View>

        <View style={s.grid} wrap={false}>
          <View style={s.cell}><Text style={s.label}>{t("Plazo estimado", "Prazo estimado")}</Text><Text style={s.value}>{p.days ? `${p.days} ${t("días", "dias")}` : "A combinar"}</Text></View>
          <View style={s.cell}><Text style={s.label}>{t("Validez", "Validade")}</Text><Text style={s.value}>{t("Hasta", "Até")} {fd(p.valid_until)}</Text></View>
        </View>
        {p.payment_terms && <View style={s.section} wrap={false}><Text style={s.h2}>{t("Condiciones de pago", "Condições de pagamento")}</Text><Para text={p.payment_terms} /></View>}
        {(p.includes || p.excludes) && (
          <View style={{ ...s.section, flexDirection: "row", gap: 14 }} wrap={false}>
            {p.includes ? <View style={{ flex: 1 }}><Text style={s.h2}>{t("Incluye", "Inclui")}</Text><Bullets items={lines(p.includes)} /></View> : null}
            {p.excludes ? <View style={{ flex: 1 }}><Text style={s.h2}>{t("No incluye", "Não inclui")}</Text><Bullets items={lines(p.excludes)} /></View> : null}
          </View>
        )}
        {p.notes && <View style={s.section} wrap={false}><Text style={s.h2}>{t("Observaciones", "Observações")}</Text><Para text={p.notes} /></View>}

        <View style={s.section} wrap={false}>
          <Text style={s.h2}>{t("Aprobación del cliente", "Aprovação do cliente")}</Text>
          <Text style={{ color: C.g600 }}>{t("La aprobación puede hacerse en el enlace de la propuesta o firmando abajo. Es una aceptación comercial de esta versión; no constituye firma electrónica certificada.", "A aprovação pode ser feita no link da proposta ou assinando abaixo. É um aceite comercial desta versão; não constitui assinatura eletrônica certificada.")}</Text>
          {decided ? (
            <View style={{ ...s.box, marginTop: 8, backgroundColor: "#E8F6EE" }}><Text style={{ color: C.green, fontWeight: 700 }}>{t("Aprobada en línea por", "Aprovada online por")} {decided.name ?? t("el cliente", "o cliente")}{decided.doc ? ` (Doc. ${decided.doc})` : ""} {t("el", "em")} {fd(decided.at)}.</Text></View>
          ) : (
            <View style={s.sign}>
              <View style={s.signBox}><Text>{t("Firma y aclaración del cliente", "Assinatura e nome do cliente")}</Text></View>
              <View style={s.signBox}><Text>{t("Documento (CI / RUC)", "Documento (CPF / CNPJ / CI / RUC)")}</Text></View>
              <View style={s.signBox}><Text>{t("Fecha", "Data")}</Text></View>
            </View>
          )}
        </View>

        <View style={s.footer} fixed>
          <Text>Araújo Tech Sistemas · araujotechsistemas.com</Text>
          <Text render={({ pageNumber, totalPages }) => `${code} · v${p.version} · ${pageNumber}/${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderProposal(p: ProposalSnapshot, opts: { draft?: boolean; decided?: { name: string | null; doc: string | null; at: string | null } | null; lang?: PLang; logo?: Logo } = {}): Promise<Buffer> {
  fonts();
  const lang = opts.lang ?? "es";
  return renderToBuffer(<ProposalDoc p={localize(p, lang)} draft={opts.draft} decided={opts.decided ?? null} lang={lang} logo={opts.logo ?? null} />);
}
