import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Diagnosis, Likelihood } from "@/lib/ai/diagnosis-types";
import type { PdfStrings } from "./strings";

// ---------- Fontes da identidade visual (arquivos locais, sem internet) ----------
const fontDir = path.join(process.cwd(), "lib", "pdf", "fonts");
let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: "Inter",
    fonts: [
      { src: path.join(fontDir, "inter-latin-400-normal.woff"), fontWeight: 400 },
      { src: path.join(fontDir, "inter-latin-500-normal.woff"), fontWeight: 500 },
      { src: path.join(fontDir, "inter-latin-600-normal.woff"), fontWeight: 600 },
      { src: path.join(fontDir, "inter-latin-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({
    family: "Archivo",
    fonts: [
      { src: path.join(fontDir, "archivo-latin-600-normal.woff"), fontWeight: 600 },
      { src: path.join(fontDir, "archivo-latin-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({ family: "JetBrains Mono", src: path.join(fontDir, "jetbrains-mono-latin-500-normal.woff") });
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}
registerFonts();

// ---------- Cores da marca ----------
const C = {
  graphite: "#17191D",
  graphite800: "#25282E",
  g600: "#4A4F59",
  g500: "#6B717C",
  mist: "#F2F3F5",
  line: "#E4E6EA",
  brand: "#8A12D6",
  brandSoft: "#F4E8FD",
  red: "#B42318",
  redSoft: "#FEF3F2",
  amber: "#B54708",
  amberSoft: "#FFFAEB",
  white: "#FFFFFF",
};

const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 9.5, color: C.graphite, paddingTop: 96, paddingBottom: 56, paddingHorizontal: 40, lineHeight: 1.45 },
  header: { position: "absolute", top: 0, left: 0, right: 0, height: 72, backgroundColor: "#0B0414", paddingHorizontal: 40, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerAccent: { position: "absolute", top: 72, left: 0, right: 0, height: 3, backgroundColor: C.brand },
  brandRow: { flexDirection: "row", alignItems: "center" },
  wordmark: { fontFamily: "Archivo", fontWeight: 700, fontSize: 17, color: C.white, letterSpacing: 1.2, marginLeft: 9 },
  wordmarkAi: { color: "#FFC21A" },
  headerRight: { alignItems: "flex-end" },
  headerTitle: { color: C.white, fontSize: 10.5, fontWeight: 600 },
  headerMeta: { color: "#A9AEB8", fontSize: 8, marginTop: 3, fontFamily: "JetBrains Mono" },
  footer: { position: "absolute", bottom: 22, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: C.g500, borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 7 },
  pageNumber: { position: "absolute", top: 806.5, right: 40, width: 120, textAlign: "right", fontSize: 7.5, color: C.g500 },
  section: { marginTop: 16 },
  eyebrow: { fontFamily: "JetBrains Mono", fontSize: 7.5, color: C.brand, letterSpacing: 1.4, textTransform: "uppercase", marginBottom: 7 },
  h2: { fontFamily: "Archivo", fontWeight: 700, fontSize: 12.5, marginBottom: 6 },
  card: { borderWidth: 0.75, borderColor: C.line, borderRadius: 6, padding: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", borderWidth: 0.75, borderColor: C.line, borderRadius: 6 },
  cell: { width: "33.33%", paddingVertical: 7, paddingHorizontal: 10, borderColor: C.line },
  label: { fontFamily: "JetBrains Mono", fontSize: 6.8, color: C.g500, letterSpacing: 1, textTransform: "uppercase" },
  value: { fontSize: 9.5, marginTop: 2, fontWeight: 500 },
  muted: { color: C.g600 },
  bulletRow: { flexDirection: "row", marginBottom: 3 },
  bullet: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: C.g500, marginTop: 5, marginRight: 7 },
  codeChip: { fontFamily: "JetBrains Mono", fontSize: 9, color: C.white, backgroundColor: C.graphite, paddingVertical: 2, paddingHorizontal: 5, borderRadius: 3 },
  tableHead: { flexDirection: "row", backgroundColor: C.mist, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  th: { fontFamily: "JetBrains Mono", fontSize: 6.8, color: C.g500, letterSpacing: 0.8, textTransform: "uppercase", padding: 6 },
  tr: { flexDirection: "row", borderTopWidth: 0.5, borderTopColor: C.line },
  td: { padding: 6, fontSize: 8.6 },
  causeHead: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  causeNum: { fontFamily: "JetBrains Mono", fontSize: 8, color: C.g500, width: 18 },
  causeTitle: { fontWeight: 600, fontSize: 10.5, flex: 1 },
  pill: { fontSize: 7.5, fontWeight: 600, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 8 },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  photo: { width: 160, height: 120, objectFit: "cover", borderRadius: 4, margin: 4 },
});

const pillStyle: Record<Likelihood, { backgroundColor: string; color: string }> = {
  high: { backgroundColor: C.brand, color: C.white },
  medium: { backgroundColor: C.graphite800, color: C.white },
  low: { backgroundColor: C.mist, color: C.g600 },
};

// Logotipos oficiais v2 (gerados por scripts/marca/gerar-derivados-v2.py a partir de public/brand)
const BRAND_DIR = path.join(process.cwd(), "lib", "pdf", "brand");
const LOGOS = {
  // Identidade v2 (scripts/marca/gerar-v2-derivados.py); os arquivos v1 continuam na pasta para reverter.
  horizontal: { file: path.join(BRAND_DIR, "torq-ai-v2-logo-pdf.png"), ratio: 725 / 220 },
  horizontalHeavy: { file: path.join(BRAND_DIR, "torq-ai-v2-logo-pdf.png"), ratio: 725 / 220 },
  symbol: { file: path.join(BRAND_DIR, "torq-ai-v2-simbolo-pdf.png"), ratio: 1 },
  symbolHeavy: { file: path.join(BRAND_DIR, "torq-ai-v2-simbolo-pdf.png"), ratio: 1 },
};

/** Logo no cabeçalho dos PDFs. "size" é a altura; contas do segmento de pesados usam a marca TORQ AI HEAVY. */
function LogoMark({ size = 26, heavy = false, symbol = false }: { size?: number; heavy?: boolean; symbol?: boolean }) {
  const logo = symbol ? (heavy ? LOGOS.symbolHeavy : LOGOS.symbol) : heavy ? LOGOS.horizontalHeavy : LOGOS.horizontal;
  // eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf não tem atributo alt
  return <Image src={logo.file} style={{ width: size * logo.ratio, height: size }} />;
}

function Bullets({ items }: { items: string[] }) {
  return (
    <View>
      {items.map((item, i) => (
        <View key={i} style={s.bulletRow} wrap={false}>
          <View style={s.bullet} />
          <Text style={{ flex: 1 }}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

export interface ReportData {
  lang: "pt" | "es";
  /** Conta do segmento de pesados: usa a marca TORQ AI HEAVY. */
  heavy?: boolean;
  number: string;
  date: string;
  requester: string;
  vehicle: { makeModel: string | null; year: string | null; engine: string | null; fuel: string | null; mileage: string | null; plate: string | null };
  diagnosis: Diagnosis;
  photos: string[]; // data URLs JPEG/PNG
}

export function ReportDocument({ t, data }: { t: PdfStrings; data: ReportData }) {
  registerFonts();
  const d = data.diagnosis;
  const v = data.vehicle;
  const ni = t.notInformed;
  const vehicleCells: [string, string | null][] = [
    [t.makeModel, v.makeModel],
    [t.year, v.year],
    [t.engine, v.engine],
    [t.fuel, v.fuel],
    [t.mileage, v.mileage],
    [t.plate, v.plate],
  ];

  return (
    <Document title={`${t.docTitle} ${data.number}`} author="TORQ AI" creator="TORQ AI" producer="TORQ AI" language={data.lang === "es" ? "es" : "pt-BR"}>
      <Page size="A4" style={s.page}>
        {/* Cabeçalho */}
        <View style={s.header} fixed>
          <View style={s.brandRow}>
            <LogoMark size={34} heavy={data.heavy} />
          </View>
          <View style={s.headerRight}>
            <Text style={s.headerTitle}>{t.docTitle}</Text>
            <Text style={s.headerMeta}>
              {t.number} {data.number} · {data.date}
            </Text>
          </View>
        </View>
        <View style={s.headerAccent} fixed />
        {/* Rodapé (o número da página fica fora da View: necessário com fontes próprias no react-pdf) */}
        <View style={s.footer} fixed>
          <Text>{t.footer}</Text>
          <Text style={{ marginRight: 70 }}>{data.number}</Text>
        </View>
        <Text
          style={s.pageNumber}
          fixed
          render={({ pageNumber, totalPages }) => `${t.page} ${pageNumber} ${t.of} ${totalPages}`}
        />

        {/* Veículo e solicitante */}
        <View>
          <Text style={s.eyebrow}>{t.vehicle}</Text>
          <View style={s.grid}>
            {vehicleCells.map(([label, value], i) => (
              <View key={label} style={[s.cell, { borderRightWidth: i % 3 === 2 ? 0 : 0.75, borderBottomWidth: i < 3 ? 0.75 : 0 }]}>
                <Text style={s.label}>{label}</Text>
                <Text style={[s.value, value ? {} : { color: C.g500, fontWeight: 400 }]}>{value || ni}</Text>
              </View>
            ))}
          </View>
          <Text style={[s.muted, { marginTop: 6, fontSize: 8.5 }]}>
            {t.requester}: {data.requester || ni}
          </Text>
        </View>

        {/* Situação */}
        <View style={s.section} wrap={false}>
          <Text style={s.eyebrow}>{t.situation}</Text>
          <View style={[s.card, { backgroundColor: C.mist, borderColor: C.mist }]}>
            <Text style={{ fontWeight: 600, marginBottom: 3 }}>{t.status[d.status]}</Text>
            <Text style={s.muted}>{d.summary}</Text>
          </View>
        </View>

        {/* Segurança */}
        {d.safety.level !== "ok" && d.safety.message ? (
          <View style={s.section} wrap={false}>
            <View
              style={[
                s.card,
                d.safety.level === "stop"
                  ? { backgroundColor: C.redSoft, borderColor: "#FECDCA" }
                  : { backgroundColor: C.amberSoft, borderColor: "#FEDF89" },
              ]}
            >
              <Text style={[s.label, { color: d.safety.level === "stop" ? C.red : C.amber, marginBottom: 3 }]}>
                {t.safety} · {t.safetyLevel[d.safety.level]}
              </Text>
              <Text style={{ color: d.safety.level === "stop" ? C.red : C.amber }}>{d.safety.message}</Text>
            </View>
          </View>
        ) : null}

        {/* Sintomas */}
        {d.symptoms.length > 0 && (
          <View style={s.section}>
            <Text style={s.eyebrow}>{t.symptoms}</Text>
            <Bullets items={d.symptoms} />
          </View>
        )}

        {/* Códigos OBD2 */}
        {d.codes.length > 0 && (
          <View style={s.section}>
            <Text style={s.eyebrow}>{t.codes}</Text>
            <View style={{ borderWidth: 0.75, borderColor: C.line, borderRadius: 6 }}>
              <View style={s.tableHead}>
                <Text style={[s.th, { width: 70 }]}>{t.code}</Text>
                <Text style={[s.th, { flex: 1 }]}>{t.saeDefinition}</Text>
                <Text style={[s.th, { flex: 1.3 }]}>{t.interpretation}</Text>
              </View>
              {d.codes.map((c) => (
                <View key={c.code} style={s.tr} wrap={false}>
                  <View style={[s.td, { width: 70 }]}>
                    <Text style={s.codeChip}>{c.code}</Text>
                  </View>
                  <Text style={[s.td, { flex: 1 }]}>{c.reference ?? (c.scope === "manufacturer" ? t.manufacturer : "—")}</Text>
                  <Text style={[s.td, { flex: 1.3, color: C.g600 }]}>{c.meaning}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Causas e testes */}
        <View style={s.section}>
          <Text style={s.eyebrow}>{t.causes}</Text>
          {d.causes.length === 0 ? (
            <Text style={s.muted}>{t.noCauses}</Text>
          ) : (
            d.causes.map((c, i) => (
              <View key={i} style={[s.card, { marginBottom: 8 }]} wrap={c.tests.length > 2}>
                <View style={s.causeHead}>
                  <Text style={s.causeNum}>{String(i + 1).padStart(2, "0")}</Text>
                  <Text style={s.causeTitle}>{c.title}</Text>
                  <Text style={[s.pill, pillStyle[c.likelihood]]}>{t.likelihood[c.likelihood]}</Text>
                </View>
                <Text style={[s.muted, { marginLeft: 18 }]}>{c.rationale}</Text>
                {c.tests.length > 0 && (
                  <View style={{ marginTop: 7, marginLeft: 18, borderWidth: 0.5, borderColor: C.line, borderRadius: 5 }}>
                    <View style={s.tableHead}>
                      <Text style={[s.th, { flex: 1 }]}>{t.test}</Text>
                      <Text style={[s.th, { flex: 1.6 }]}>{t.procedure}</Text>
                      <Text style={[s.th, { flex: 1.2 }]}>{t.expected}</Text>
                      <Text style={[s.th, { flex: 0.9 }]}>{t.tools}</Text>
                    </View>
                    {c.tests.map((test, j) => (
                      <View key={j} style={s.tr} wrap={false}>
                        <Text style={[s.td, { flex: 1, fontWeight: 600 }]}>{test.name}</Text>
                        <Text style={[s.td, { flex: 1.6 }]}>{test.procedure}</Text>
                        <Text style={[s.td, { flex: 1.2 }]}>{test.expected_result}</Text>
                        <Text style={[s.td, { flex: 0.9, color: C.g600 }]}>{test.tools}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ))
          )}
        </View>

        {/* Fotos */}
        {(data.photos.length > 0 || (d.photo_findings?.length ?? 0) > 0) && (
          <View style={s.section}>
            <Text style={s.eyebrow}>{t.photos}</Text>
            {data.photos.length > 0 && (
              <View style={s.photoGrid}>
                {data.photos.map((src, i) => (
                  // eslint-disable-next-line jsx-a11y/alt-text
                  <Image key={i} src={src} style={s.photo} />
                ))}
              </View>
            )}
            {(d.photo_findings?.length ?? 0) > 0 && (
              <View style={{ marginTop: 6 }}>
                <Text style={[s.label, { marginBottom: 4 }]}>{t.photoFindings}</Text>
                <Bullets items={d.photo_findings!} />
              </View>
            )}
          </View>
        )}

        {/* Pendências e próximo passo */}
        {d.missing_info.length > 0 && (
          <View style={s.section}>
            <Text style={s.eyebrow}>{t.missing}</Text>
            <Bullets items={d.missing_info} />
          </View>
        )}
        {d.next_step ? (
          <View style={s.section} wrap={false}>
            <Text style={s.eyebrow}>{t.nextStep}</Text>
            <View style={[s.card, { borderColor: C.brand, backgroundColor: C.brandSoft }]}>
              <Text>{d.next_step}</Text>
            </View>
          </View>
        ) : null}

        {/* Segurança geral */}
        <View style={s.section} wrap={false}>
          <Text style={s.eyebrow}>{t.generalSafety}</Text>
          <Bullets items={t.generalSafetyItems} />
          <Text style={[s.muted, { fontSize: 7.5, marginTop: 6 }]}>{t.generatedBy}</Text>
        </View>

      </Page>
    </Document>
  );
}

/** Gera o PDF do relatório (fontes registradas neste mesmo módulo). */
export async function renderReport(t: PdfStrings, data: ReportData): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<ReportDocument t={t} data={data} />);
}

// ---------- Ordem de serviço da oficina ----------
export interface OrderPdfStrings {
  docTitle: string;
  number: string;
  workshop: string;
  client: string;
  vehicle: string;
  status: string;
  opened: string;
  openedBy: string;
  closed: string;
  complaint: string;
  diagnosis: string;
  notes: string;
  items: string;
  description: string;
  kind: string;
  quantity: string;
  unitPrice: string;
  subtotal: string;
  labor: string;
  parts: string;
  total: string;
  noItems: string;
  signatureClient: string;
  quoteTitle: string;
  quoteNote: string;
  quoteApproval: string;
  signatureWorkshop: string;
  footer: string;
  page: string;
  of: string;
}

export interface OrderPdfData {
  lang: "pt" | "es";
  /** Conta do segmento de pesados: usa a marca TORQ AI HEAVY. */
  heavy?: boolean;
  number: string;
  /** Orçamento: título próprio e nota de aprovação no lugar das assinaturas de entrega. */
  quote?: boolean;
  /** Logo da oficina (imagem embutida PNG/JPEG). */
  logo?: string | null;
  issued: string;
  workshop: { name: string; lines: string[] };
  client: { name: string; lines: string[] };
  vehicle: { title: string; lines: string[] };
  status: string;
  opened: string;
  closed: string | null;
  /** Quem abriu a OS (B13). */
  openedBy?: string | null;
  complaint: string | null;
  diagnosis: string | null;
  notes: string | null;
  items: { description: string; kind: string; quantity: string; unitPrice: string; subtotal: string }[];
  labor: string;
  parts: string;
  total: string;
}

function InfoBlock({ label, title, lines }: { label: string; title: string; lines: string[] }) {
  return (
    <View style={[s.card, { flex: 1 }]}>
      <Text style={s.label}>{label}</Text>
      <Text style={[s.value, { fontWeight: 600, marginBottom: 2 }]}>{title}</Text>
      {lines.map((l, i) => (
        <Text key={i} style={[s.muted, { fontSize: 8.6 }]}>{l}</Text>
      ))}
    </View>
  );
}

function TextSection({ label, text }: { label: string; text: string | null }) {
  if (!text) return null;
  return (
    <View style={s.section}>
      <Text style={s.eyebrow}>{label}</Text>
      <Text>{text}</Text>
    </View>
  );
}

export function OrderDocument({ t, data }: { t: OrderPdfStrings; data: OrderPdfData }) {
  registerFonts();
  const col = { desc: { flex: 1 }, kind: { width: 74 }, qty: { width: 44, textAlign: "right" as const }, unit: { width: 86, textAlign: "right" as const }, sub: { width: 92, textAlign: "right" as const } };
  return (
    <Document title={`${data.quote ? t.quoteTitle : t.docTitle} ${data.number}`} author={data.workshop.name} creator="TORQ AI" producer="TORQ AI" language={data.lang === "es" ? "es" : "pt-BR"}>
      <Page size="A4" style={s.page}>
        <View style={s.header} fixed>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {data.logo ? <Image src={data.logo} style={{ height: 34, maxWidth: 90, objectFit: "contain", marginRight: 8 }} /> : null}
            <View>
            <Text style={[s.wordmark, { marginLeft: 0, fontSize: 14, letterSpacing: 0.4 }]}>{data.workshop.name}</Text>
            <View style={[s.brandRow, { marginTop: 4 }]}>
              <LogoMark size={16} symbol heavy={data.heavy} />
              <Text style={{ color: "#A9AEB8", fontSize: 7, marginLeft: 4 }}>{data.heavy ? "TORQ AI HEAVY" : "TORQ AI"}</Text>
            </View>
            </View>
          </View>
          <View style={s.headerRight}>
            <Text style={s.headerTitle}>{data.quote ? t.quoteTitle : t.docTitle} {t.number} {data.number}</Text>
            <Text style={s.headerMeta}>{data.issued}</Text>
          </View>
        </View>
        <View style={s.headerAccent} fixed />
        <View style={s.footer} fixed>
          <Text>{t.footer}</Text>
          <Text style={{ marginRight: 70 }}>{data.workshop.name} · {data.number}</Text>
        </View>
        <Text style={s.pageNumber} fixed render={({ pageNumber, totalPages }) => `${t.page} ${pageNumber} ${t.of} ${totalPages}`} />

        <View style={{ flexDirection: "row", gap: 8 }}>
          <InfoBlock label={t.workshop} title={data.workshop.name} lines={data.workshop.lines} />
          <InfoBlock label={t.client} title={data.client.name} lines={data.client.lines} />
          <InfoBlock label={t.vehicle} title={data.vehicle.title} lines={data.vehicle.lines} />
        </View>

        <View style={[s.grid, { marginTop: 10 }]}>
          {(() => {
            const cells = [[t.status, data.status], [t.opened, data.opened], [t.closed, data.closed ?? "—"], ...(data.openedBy ? [[t.openedBy, data.openedBy]] : [])] as [string, string][];
            return cells.map(([label, value], i) => (
            <View key={label} style={[s.cell, { width: `${100 / cells.length}%`, borderRightWidth: i === cells.length - 1 ? 0 : 0.75 }]}>
              <Text style={s.label}>{label}</Text>
              <Text style={s.value}>{value}</Text>
            </View>
          ));
          })()}
        </View>

        <TextSection label={t.complaint} text={data.complaint} />
        <TextSection label={t.diagnosis} text={data.diagnosis} />

        <View style={s.section}>
          <Text style={s.eyebrow}>{t.items}</Text>
          <View style={{ borderWidth: 0.75, borderColor: C.line, borderRadius: 6 }}>
            <View style={s.tableHead}>
              <Text style={[s.th, col.desc]}>{t.description}</Text>
              <Text style={[s.th, col.kind]}>{t.kind}</Text>
              <Text style={[s.th, col.qty]}>{t.quantity}</Text>
              <Text style={[s.th, col.unit]}>{t.unitPrice}</Text>
              <Text style={[s.th, col.sub]}>{t.subtotal}</Text>
            </View>
            {data.items.length === 0 ? (
              <View style={s.tr}>
                <Text style={[s.td, s.muted]}>{t.noItems}</Text>
              </View>
            ) : (
              data.items.map((i, k) => (
                <View key={k} style={s.tr} wrap={false}>
                  <Text style={[s.td, col.desc]}>{i.description}</Text>
                  <Text style={[s.td, col.kind, s.muted]}>{i.kind}</Text>
                  <Text style={[s.td, col.qty, { fontFamily: "JetBrains Mono" }]}>{i.quantity}</Text>
                  <Text style={[s.td, col.unit, { fontFamily: "JetBrains Mono" }]}>{i.unitPrice}</Text>
                  <Text style={[s.td, col.sub, { fontFamily: "JetBrains Mono" }]}>{i.subtotal}</Text>
                </View>
              ))
            )}
          </View>
          <View style={{ alignItems: "flex-end", marginTop: 8 }} wrap={false}>
            {([[t.labor, data.labor], [t.parts, data.parts]] as [string, string][]).map(([l, v]) => (
              <View key={l} style={{ flexDirection: "row", width: 230, justifyContent: "space-between", paddingVertical: 2 }}>
                <Text style={s.muted}>{l}</Text>
                <Text style={{ fontFamily: "JetBrains Mono" }}>{v}</Text>
              </View>
            ))}
            <View style={{ flexDirection: "row", width: 230, justifyContent: "space-between", marginTop: 4, paddingTop: 6, borderTopWidth: 0.75, borderTopColor: C.graphite }}>
              <Text style={{ fontWeight: 700, fontSize: 11 }}>{t.total}</Text>
              <Text style={{ fontFamily: "JetBrains Mono", fontSize: 11, color: C.brand }}>{data.total}</Text>
            </View>
          </View>
        </View>

        <TextSection label={t.notes} text={data.notes} />

        {data.quote && <Text style={[s.muted, { fontSize: 8.6, marginTop: 18 }]}>{t.quoteNote}</Text>}
        <View style={{ flexDirection: "row", gap: 40, marginTop: data.quote ? 40 : 56 }} wrap={false}>
          {(data.quote ? [t.quoteApproval, t.signatureWorkshop] : [t.signatureClient, t.signatureWorkshop]).map((l) => (
            <View key={l} style={{ flex: 1, borderTopWidth: 0.75, borderTopColor: C.g500, paddingTop: 5 }}>
              <Text style={[s.muted, { fontSize: 8 }]}>{l}</Text>
            </View>
          ))}
        </View>
      </Page>
    </Document>
  );
}

export async function renderOrder(t: OrderPdfStrings, data: OrderPdfData): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<OrderDocument t={t} data={data} />);
}
