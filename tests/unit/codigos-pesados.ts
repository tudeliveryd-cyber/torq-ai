/**
 * Verificação dos códigos J1939 (SPN/FMI) e das instruções para veículos pesados.
 * Rodar: OPENAI_API_KEY=sk-test npx tsx --conditions react-server tests/unit/codigos-pesados.ts
 */
import { buildChatRequest } from "../../lib/ai/chat";
import { extractJ1939 } from "../../lib/obd/j1939";
import type { Vehicle } from "../../lib/supabase/types";

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, info?: unknown) {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || info === undefined ? "" : ` → ${JSON.stringify(info)}`}`);
}

const c = extractJ1939("Scania com SPN 3226 FMI 2, spn:157/fmi:18, SPN 100 e SPN 99999 FMI 7, SPN 110 FMI 40", "pt");
check("reconhece 4 códigos (ignora FMI inválido)", c.length === 4, c);
check("SPN 3226 = sensor de NOx", c[0].spnDef?.includes("NOx") === true && c[0].fmi === 2);
check("FMI 2 = dado irregular", c[0].fmiDef?.includes("irregular") === true);
check("formato spn:157/fmi:18", c[1].spn === 157 && c[1].fmi === 18 && c[1].spnDef?.includes("rail") === true);
check("SPN sem FMI", c[2].spn === 100 && c[2].fmi === null);
check("SPN desconhecido fica sem definição", c[3].spnDef === null);
check("espanhol", extractJ1939("SPN 3364 FMI 31", "es")[0].spnDef?.includes("AdBlue") === true);
check("texto sem SPN não gera código", extractJ1939("P0301 e luz acesa", "pt").length === 0);

const truck = { id: "x", user_id: "u", make: "Scania", model: "R450", year: 2018, engine: "DC13", fuel: "diesel", category: "truck", mileage: 820000, plate: null, created_at: "", updated_at: "" } as Vehicle;
const req = buildChatRequest({ history: [], message: "Luz de motor, SPN 3226 FMI 2", locale: "pt", vehicle: truck, accountType: "workshop", allowHeavy: true, userId: "u1" });
const instr = String(req.params.instructions);
check("instruções: caminhão e prioridade para pesados", instr.includes("caminhão · Scania R450 2018") && instr.includes('seção "Veículos pesados" com prioridade'));
const dev = (req.params.input as { role: string; content: unknown }[]).filter((m) => m.role === "developer").map((m) => String(m.content)).join("\n");
check("nota J1939 enviada ao modelo", dev.includes("Códigos J1939") && dev.includes("Sensor de NOx na saída"));

check("plano HEAVY não recebe o aviso de plano leve", !instr.includes("plano TORQ HEAVY (Conta"));
const light = buildChatRequest({ history: [], message: "Caminhão Volvo FH com SPN 3226 FMI 2", locale: "pt", vehicle: null, accountType: "mechanic", userId: "u1" });
const lightDev = (light.params.input as { role: string; content: unknown }[]).filter((m) => m.role === "developer").map((m) => String(m.content)).join("\n");
check("plano leve: IA orienta sobre o TORQ HEAVY", String(light.params.instructions).includes("faz parte do plano TORQ HEAVY"));
check("plano leve: sem nota J1939", !lightDev.includes("J1939"));

const tractor = { ...truck, make: "John Deere", model: "6110J", category: "agricultural", mileage: 4200 } as Vehicle;
const instr2 = String(buildChatRequest({ history: [], message: "perde força", locale: "es", vehicle: tractor, accountType: "mechanic", allowHeavy: true, userId: "u1" }).params.instructions);
check("máquina agrícola usa horímetro", instr2.includes("4.200 horas de motor"));

const car = { ...truck, make: "Toyota", model: "Corolla", category: "car", mileage: 50000 } as Vehicle;
const instr3 = String(buildChatRequest({ history: [], message: "falha", locale: "pt", vehicle: car, accountType: "mechanic", userId: "u1" }).params.instructions);
check("carro não força a seção de pesados", !instr3.includes("com prioridade") && instr3.includes("carro · Toyota Corolla"));

console.log(`\n${pass}/${pass + fail} testes passaram`);
process.exit(fail ? 1 : 0);
