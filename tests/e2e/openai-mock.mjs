// SOMENTE PARA TESTES AUTOMATIZADOS. Imita o formato da Responses API da OpenAI
// (streaming e saída estruturada) e registra o que o servidor enviou, para verificar
// a integração sem gastar créditos. Nunca é usado pelo sistema em funcionamento.
import http from "node:http";
import fs from "node:fs";

const PORT = 54400;
const LOG = "/tmp/openai-requests.jsonl";
let mode = "ok"; // ok | fail | auth | quota | model | nospeech

const sse = (res, obj) => res.write(`event: ${obj.type}\ndata: ${JSON.stringify(obj)}\n\n`);

function lastUser(json) {
  const items = Array.isArray(json.input) ? json.input : [{ role: "user", content: json.input }];
  const u = [...items].reverse().find((m) => m.role === "user");
  if (typeof u?.content === "string") return u.content;
  const t = (u?.content ?? []).find((c) => c.type === "input_text");
  return t?.text ?? "";
}

function testDiagnosis(input) {
  const code = (input.match(/\b[PBCU][0-3][0-9A-F]{3}\b/i) || [])[0];
  return {
    status: code ? "hypotheses" : "collecting_info",
    summary: "[TESTE] Ficha gerada pelo simulador de testes.",
    vehicle: { make: "Toyota", model: "Hilux", year: 2015, engine: "2.8", fuel: null },
    symptoms: ["[TESTE] sintoma"],
    codes: code ? [{ code: code.toUpperCase(), meaning: "[TESTE] significado" }] : [],
    causes: code
      ? [{ title: "[TESTE] Causa 1", likelihood: "high", rationale: "[TESTE]", tests: [{ name: "[TESTE] Teste", procedure: "[TESTE]", expected_result: "[TESTE]", tools: "[TESTE]" }] }]
      : [],
    missing_info: code ? [] : ["[TESTE] informação faltante"],
    safety: { level: code ? "caution" : "ok", message: code ? "[TESTE] atenção" : "" },
    next_step: "[TESTE] próximo passo",
  };
}

const bgJobs = new Map();
let bgSeq = 0;

http
  .createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      if (req.url === "/__mode") {
        mode = body.trim();
        return res.end("mode=" + mode);
      }
      const errors = {
        fail: [500, { message: "simulated failure", type: "server_error", code: null }],
        auth: [401, { message: "Incorrect API key provided: sk-inval***.", type: "invalid_request_error", code: "invalid_api_key" }],
        quota: [429, { message: "You exceeded your current quota.", type: "insufficient_quota", code: "insufficient_quota" }],
        model: [404, { message: "The model does not exist or you do not have access to it.", type: "invalid_request_error", code: "model_not_found" }],
      };
      if (errors[mode] && !(mode === "nospeech")) {
        const [status, error] = errors[mode];
        res.writeHead(status, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ error }));
      }
      if (req.method === "GET" && req.url.startsWith("/v1/models/")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ id: decodeURIComponent(req.url.split("/").pop()), object: "model", created: 0, owned_by: "test-double" }));
      }
      if (req.url === "/v1/audio/transcriptions") {
        // multipart: registra os campos de texto enviados (sem o áudio)
        const fields = {};
        for (const m of body.matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)/g)) fields[m[1]] = m[2];
        fs.appendFileSync(LOG, JSON.stringify({ endpoint: "transcriptions", auth: req.headers.authorization, fields, bytes: body.length }) + "\n");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ text: mode === "nospeech" ? "" : "[TESTE] transcrição do ditado: o motor falha ao acelerar" }));
      }
      if (req.url === "/v1/chat/completions") {
        // análise de ruído: registra o pedido sem o áudio
        const j = JSON.parse(body);
        const parts = (j.messages || []).flatMap((m) => (Array.isArray(m.content) ? m.content : [{ type: "text", text: m.content }]));
        const audio = parts.find((c) => c.type === "input_audio");
        fs.appendFileSync(LOG, JSON.stringify({ endpoint: "chat.completions", model: j.model, modalities: j.modalities, audioFormat: audio?.input_audio?.format, audioBytes: audio ? Buffer.from(audio.input_audio.data, "base64").length : 0, context: parts.find((c) => c.type === "text" && c.text !== j.messages[0].content)?.text }) + "\n");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ id: "chatcmpl_test", object: "chat.completion", model: j.model, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "- Tipo de som: [TESTE] batida metálica ritmada\n- Ritmo: acompanha a rotação" } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }));
      }
      // Análise em segundo plano: a 1ª consulta ainda está rodando, a 2ª já vem pronta
      if (req.method === "GET" && req.url.startsWith("/v1/responses/")) {
        const id = decodeURIComponent(req.url.split("/").pop().split("?")[0]);
        const job = bgJobs.get(id);
        res.writeHead(job ? 200 : 404, { "Content-Type": "application/json" });
        if (!job) return res.end(JSON.stringify({ error: { message: "not found" } }));
        job.polls++;
        if (job.polls < 2) return res.end(JSON.stringify({ id, object: "response", status: "in_progress", output: [] }));
        return res.end(JSON.stringify({ id, object: "response", status: "completed", model: "test", output: [{ type: "message", id: "msg_bg", role: "assistant", status: "completed", content: [{ type: "output_text", text: job.text, annotations: [] }] }] }));
      }
      if (req.url !== "/v1/responses") return res.writeHead(404).end();
      const json = JSON.parse(body);
      fs.appendFileSync(LOG, JSON.stringify({ auth: req.headers.authorization, ...json }) + "\n");
      if (!json.stream && json.text?.format?.type !== "json_schema") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({
          id: "resp_test", object: "response", status: "completed", model: json.model,
          usage: { input_tokens: 10, output_tokens: 1 },
          output: [{ type: "message", id: "msg_test", role: "assistant", status: "completed", content: [{ type: "output_text", text: "OK [TESTE]", annotations: [] }] }],
        }));
      }

      // Tradução da proposta (ES/PT): "es" igual ao original e "pt" com prefixo [PT]
      if (json.text?.format?.name === "proposal_translation") {
        const src = JSON.parse(String(json.input));
        const pt = (v) => (typeof v === "string" && v ? `[PT] ${v}` : v);
        const tr = {
          ...src,
          project_name: pt(src.project_name), intro: pt(src.intro), tech_spec: pt(src.tech_spec), technologies: src.technologies,
          modules: (src.modules ?? []).map((m) => ({ name: pt(m.name), description: pt(m.description), features: (m.features ?? []).map(pt) })),
          items: (src.items ?? []).map((i) => ({ title: pt(i.title), description: i.description ? pt(i.description) : "" })),
          extras: (src.extras ?? []).map((i) => ({ title: pt(i.title), description: i.description ? pt(i.description) : "" })),
          payment_terms: pt(src.payment_terms), includes: pt(src.includes), excludes: pt(src.excludes), notes: pt(src.notes),
        };
        const text = JSON.stringify({ es: src, pt: tr });
        res.writeHead(200, { "Content-Type": "application/json" });
        if (json.background) {
          const id = `resp_bg_${++bgSeq}`;
          bgJobs.set(id, { text, polls: 0 });
          return res.end(JSON.stringify({ id, object: "response", status: "queued", model: json.model, background: true, output: [] }));
        }
        return res.end(JSON.stringify({ id: "resp_tr", object: "response", status: "completed", model: json.model, output: [{ type: "message", id: "msg_tr", role: "assistant", status: "completed", content: [{ type: "output_text", text, annotations: [] }] }] }));
      }

      // Relatório de sistema personalizado (Painel Araújo Tech)
      if (json.text?.format?.name === "custom_system_report") {
        const parts = (json.input?.[0]?.content ?? []);
        const pdf = parts.some((c) => c.type === "input_file" && String(c.file_data).startsWith("data:application/pdf;base64,"));
        const docx = parts.some((c) => c.type === "input_text" && String(c.text).includes("Documento \"") && String(c.text).includes("DOCX-TESTE"));
        const imgs = parts.filter((c) => c.type === "input_image").length;
        const text = JSON.stringify({
          project_name: "Plataforma de personalización [TESTE]",
          system_type: "[TESTE] Plataforma web com configurador",
          summary: `[TESTE] Sistema de turnos para taller${pdf ? " (leu o PDF)" : ""}${docx ? " (leu o Word)" : ""}${imgs ? ` (${imgs} foto(s))` : ""}.`,
          intro_es: "[TESTE] Presentación del proyecto para el cliente.",
          goal: "[TESTE] Organizar turnos e estoque.",
          users: ["[TESTE] Dono", "[TESTE] Recepção"],
          modules: [
            { name: "[TESTE] Turnos", description: "Agenda con recordatorio por WhatsApp", complexity: "medium", features: [{ name: "Agenda", hours_min: 20, hours_rec: 30, hours_max: 40 }, { name: "Recordatorio WhatsApp", hours_min: 8, hours_rec: 10, hours_max: 16 }] },
            { name: "[TESTE] Estoque", description: "Control de repuestos", complexity: "low", features: [{ name: "Alertas de mínimo", hours_min: 16, hours_rec: 24, hours_max: 32 }] },
          ],
          composition: [
            { area: "design", hours_min: 8, hours_rec: 10, hours_max: 14, note: "telas" },
            { area: "frontend", hours_min: 14, hours_rec: 20, hours_max: 28, note: "painel" },
            { area: "backend", hours_min: 12, hours_rec: 18, hours_max: 24, note: "regras" },
            { area: "database", hours_min: 4, hours_rec: 6, hours_max: 8, note: "tabelas" },
            { area: "integrations", hours_min: 4, hours_rec: 6, hours_max: 10, note: "WhatsApp" },
            { area: "ai", hours_min: 0, hours_rec: 0, hours_max: 0, note: "" },
            { area: "infra", hours_min: 1, hours_rec: 2, hours_max: 2, note: "" },
            { area: "tests", hours_min: 3, hours_rec: 4, hours_max: 6, note: "" },
            { area: "deploy", hours_min: 1, hours_rec: 2, hours_max: 3, note: "" },
            { area: "management", hours_min: 1, hours_rec: 2, hours_max: 3, note: "" },
          ],
          maintenance: { recommended: true, hours_month: 6, note: "[TESTE] ajustes e suporte" },
          technologies: ["Next.js", "PostgreSQL"],
          integrations: ["[TESTE] WhatsApp"],
          screens: ["[TESTE] Agenda do dia"],
          tech_spec_es: "• [TESTE] Sistema web responsivo\n• Panel de administración",
          includes_es: "• Desarrollo del sistema\n• Capacitación",
          excludes_es: "• Hosting del primer año\n• Hardware",
          assumptions: ["[TESTE] Um local"],
          risks: ["[TESTE] Integração com WhatsApp depende de aprovação"],
          open_questions: ["[TESTE] Quantos usuários?"],
          complexity: "medium",
          days_min: 20, days_rec: 30, days_max: 45,
          justification: "[TESTE] Escopo médio.",
          sources: ["[TESTE] PDF página 1"],
        });
        res.writeHead(200, { "Content-Type": "application/json" });
        if (json.background) {
          const id = `resp_bg_${++bgSeq}`;
          bgJobs.set(id, { text, polls: 0 });
          return res.end(JSON.stringify({ id, object: "response", status: "queued", model: json.model, background: true, output: [] }));
        }
        return res.end(JSON.stringify({ id: "resp_test", object: "response", status: "completed", model: json.model, output: [{ type: "message", id: "msg_test", role: "assistant", status: "completed", content: [{ type: "output_text", text, annotations: [] }] }] }));
      }

      // Saída estruturada (diagnóstico)
      if (json.text?.format?.type === "json_schema") {
        const text = JSON.stringify(testDiagnosis(String(json.input)));
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(
          JSON.stringify({
            id: "resp_test",
            object: "response",
            status: "completed",
            model: json.model,
            output: [{ type: "message", id: "msg_test", role: "assistant", status: "completed", content: [{ type: "output_text", text, annotations: [] }] }],
          }),
        );
      }

      // Streaming do chat
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const lastItem = [...(json.input || [])].reverse().find((m) => m.role === "user");
      const imgs = Array.isArray(lastItem?.content) ? lastItem.content.filter((c) => c.type === "input_image").length : 0;
      const text = `[RESPOSTA DE TESTE]\n\nRecebido: ${lastUser(json).slice(0, 60)}${imgs ? ` (${imgs} imagem(ns))` : ""}\n\n1. Item A\n2. Item B\n\nQual é a quilometragem?`;
      sse(res, { type: "response.created", response: { id: "resp_test", status: "in_progress" } });
      for (const part of text.match(/.{1,12}/gs)) {
        sse(res, { type: "response.output_text.delta", item_id: "msg_test", output_index: 0, content_index: 0, delta: part });
        await new Promise((r) => setTimeout(r, 25));
      }
      sse(res, { type: "response.completed", response: { id: "resp_test", status: "completed" } });
      res.end();
    });
  })
  .listen(PORT, () => console.log(`openai test double on :${PORT}`));
