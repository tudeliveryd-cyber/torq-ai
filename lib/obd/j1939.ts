/**
 * Códigos de falha de veículos pesados no padrão SAE J1939 (caminhões, ônibus, máquinas agrícolas):
 * SPN (o que é monitorado) + FMI (tipo da falha). As definições de FMI são padronizadas;
 * para SPN há uma base com os parâmetros mais comuns (J1939-71). Fabricantes podem usar
 * códigos próprios (ex.: Volvo MID/PID, códigos de painel), que dependem do manual da marca.
 */
export interface Def {
  pt: string;
  es: string;
}

/** Failure Mode Identifier (SAE J1939-73), 0 a 31. */
export const FMI: Record<number, Def> = {
  0: { pt: "Dado válido, mas acima da faixa normal (nível mais grave)", es: "Dato válido, pero por encima del rango normal (nivel más grave)" },
  1: { pt: "Dado válido, mas abaixo da faixa normal (nível mais grave)", es: "Dato válido, pero por debajo del rango normal (nivel más grave)" },
  2: { pt: "Dado irregular, intermitente ou incorreto", es: "Dato errático, intermitente o incorrecto" },
  3: { pt: "Tensão acima do normal ou curto com positivo", es: "Voltaje por encima de lo normal o cortocircuito a positivo" },
  4: { pt: "Tensão abaixo do normal ou curto com negativo (massa)", es: "Voltaje por debajo de lo normal o cortocircuito a negativo (masa)" },
  5: { pt: "Corrente abaixo do normal ou circuito aberto", es: "Corriente por debajo de lo normal o circuito abierto" },
  6: { pt: "Corrente acima do normal ou circuito aterrado", es: "Corriente por encima de lo normal o circuito a masa" },
  7: { pt: "Sistema mecânico não responde ou fora de ajuste", es: "Sistema mecánico no responde o fuera de ajuste" },
  8: { pt: "Frequência, largura de pulso ou período anormal", es: "Frecuencia, ancho de pulso o período anormal" },
  9: { pt: "Taxa de atualização anormal", es: "Tasa de actualización anormal" },
  10: { pt: "Taxa de variação anormal", es: "Tasa de cambio anormal" },
  11: { pt: "Causa raiz desconhecida", es: "Causa raíz desconocida" },
  12: { pt: "Dispositivo ou componente inteligente com defeito", es: "Dispositivo o componente inteligente defectuoso" },
  13: { pt: "Fora de calibração", es: "Fuera de calibración" },
  14: { pt: "Instruções especiais (ver manual do fabricante)", es: "Instrucciones especiales (ver manual del fabricante)" },
  15: { pt: "Dado válido, mas acima da faixa normal (nível menos grave)", es: "Dato válido, pero por encima del rango normal (nivel menos grave)" },
  16: { pt: "Dado válido, mas acima da faixa normal (nível moderado)", es: "Dato válido, pero por encima del rango normal (nivel moderado)" },
  17: { pt: "Dado válido, mas abaixo da faixa normal (nível menos grave)", es: "Dato válido, pero por debajo del rango normal (nivel menos grave)" },
  18: { pt: "Dado válido, mas abaixo da faixa normal (nível moderado)", es: "Dato válido, pero por debajo del rango normal (nivel moderado)" },
  19: { pt: "Dado recebido da rede com erro", es: "Dato recibido de la red con error" },
  20: { pt: "Dado com desvio para cima", es: "Dato con deriva hacia arriba" },
  21: { pt: "Dado com desvio para baixo", es: "Dato con deriva hacia abajo" },
  31: { pt: "Condição presente", es: "Condición presente" },
};

/** Suspect Parameter Numbers mais comuns (SAE J1939-71). */
export const SPN: Record<number, Def> = {
  84: { pt: "Velocidade do veículo (pelas rodas)", es: "Velocidad del vehículo (por ruedas)" },
  91: { pt: "Posição do pedal do acelerador 1", es: "Posición del pedal del acelerador 1" },
  94: { pt: "Pressão de alimentação de combustível", es: "Presión de alimentación de combustible" },
  97: { pt: "Indicador de água no combustível", es: "Indicador de agua en el combustible" },
  98: { pt: "Nível de óleo do motor", es: "Nivel de aceite del motor" },
  100: { pt: "Pressão de óleo do motor", es: "Presión de aceite del motor" },
  102: { pt: "Pressão do coletor de admissão 1 (pressão do turbo)", es: "Presión del múltiple de admisión 1 (presión del turbo)" },
  105: { pt: "Temperatura do coletor de admissão 1", es: "Temperatura del múltiple de admisión 1" },
  108: { pt: "Pressão barométrica", es: "Presión barométrica" },
  110: { pt: "Temperatura do líquido de arrefecimento do motor", es: "Temperatura del refrigerante del motor" },
  111: { pt: "Nível do líquido de arrefecimento", es: "Nivel del refrigerante" },
  157: { pt: "Pressão do rail de injeção 1 (common rail)", es: "Presión del riel de inyección 1 (common rail)" },
  158: { pt: "Tensão da bateria na chave de ignição", es: "Voltaje de batería en la llave de contacto" },
  168: { pt: "Tensão da bateria / alimentação 1", es: "Voltaje de batería / alimentación 1" },
  171: { pt: "Temperatura do ar ambiente", es: "Temperatura del aire ambiente" },
  174: { pt: "Temperatura do combustível 1", es: "Temperatura del combustible 1" },
  175: { pt: "Temperatura do óleo do motor 1", es: "Temperatura del aceite del motor 1" },
  190: { pt: "Rotação do motor", es: "Régimen del motor" },
  412: { pt: "Temperatura do EGR 1", es: "Temperatura del EGR 1" },
  523: { pt: "Marcha atual da transmissão", es: "Marcha actual de la transmisión" },
  629: { pt: "Controlador nº 1 (módulo de controle)", es: "Controlador n.º 1 (módulo de control)" },
  636: { pt: "Sensor de posição do motor (comando)", es: "Sensor de posición del motor (árbol de levas)" },
  639: { pt: "Rede J1939 nº 1 (rede principal do veículo)", es: "Red J1939 n.º 1 (red principal del vehículo)" },
  641: { pt: "Atuador do turbo de geometria variável (VGT) nº 1", es: "Actuador del turbo de geometría variable (VGT) n.º 1" },
  651: { pt: "Injetor do cilindro 1", es: "Inyector del cilindro 1" },
  652: { pt: "Injetor do cilindro 2", es: "Inyector del cilindro 2" },
  653: { pt: "Injetor do cilindro 3", es: "Inyector del cilindro 3" },
  654: { pt: "Injetor do cilindro 4", es: "Inyector del cilindro 4" },
  655: { pt: "Injetor do cilindro 5", es: "Inyector del cilindro 5" },
  656: { pt: "Injetor do cilindro 6", es: "Inyector del cilindro 6" },
  723: { pt: "Sensor de rotação do motor 2", es: "Sensor de régimen del motor 2" },
  1127: { pt: "Pressão do turbo 1", es: "Presión del turbo 1" },
  1209: { pt: "Pressão dos gases de escape", es: "Presión de los gases de escape" },
  1569: { pt: "Redução de torque por proteção do motor", es: "Reducción de par por protección del motor" },
  1761: { pt: "Nível do tanque de Arla 32 (DEF)", es: "Nivel del tanque de AdBlue/urea (DEF)" },
  2791: { pt: "Controle da válvula EGR 1", es: "Control de la válvula EGR 1" },
  3031: { pt: "Temperatura do tanque de Arla 32 (DEF)", es: "Temperatura del tanque de AdBlue/urea (DEF)" },
  3216: { pt: "Sensor de NOx na entrada do pós-tratamento", es: "Sensor de NOx en la entrada del postratamiento" },
  3226: { pt: "Sensor de NOx na saída do pós-tratamento", es: "Sensor de NOx en la salida del postratamiento" },
  3251: { pt: "Pressão diferencial do filtro de partículas (DPF)", es: "Presión diferencial del filtro de partículas (DPF)" },
  3361: { pt: "Unidade dosadora de Arla 32 (DEF)", es: "Unidad dosificadora de AdBlue/urea (DEF)" },
  3364: { pt: "Qualidade do Arla 32 (DEF)", es: "Calidad del AdBlue/urea (DEF)" },
  4364: { pt: "Eficiência de conversão do SCR", es: "Eficiencia de conversión del SCR" },
  5246: { pt: "Severidade da indução do operador (SCR) — limitação de potência", es: "Severidad de la inducción al operador (SCR) — limitación de potencia" },
};

export interface ParsedJ1939 {
  spn: number;
  fmi: number | null;
  spnDef: string | null;
  fmiDef: string | null;
}

// "SPN 3226 FMI 2", "spn:110 fmi:0", "SPN 157 / FMI 18", "SPN 100" (sem FMI)
const RE = /\bSPN\s*[:#nº°.]*\s*(\d{1,6})(?:\s*[/,;\-–]?\s*FMI\s*[:#nº°.]*\s*(\d{1,2}))?/gi;

export function extractJ1939(text: string, locale: "pt" | "es"): ParsedJ1939[] {
  const out: ParsedJ1939[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(RE)) {
    const spn = Number(m[1]);
    const fmi = m[2] != null ? Number(m[2]) : null;
    if (fmi != null && fmi > 31) continue;
    const key = `${spn}-${fmi}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ spn, fmi, spnDef: SPN[spn]?.[locale] ?? null, fmiDef: fmi != null ? (FMI[fmi]?.[locale] ?? "Reservado pela SAE") : null });
    if (out.length >= 10) break;
  }
  return out;
}

export function describeJ1939ForModel(codes: ParsedJ1939[]) {
  if (!codes.length) return null;
  return codes
    .map((c) => {
      const spn = c.spnDef ? `SPN ${c.spn} = "${c.spnDef}" (referência SAE J1939-71)` : `SPN ${c.spn} = sem definição na base do TORQ AI; pode ser específico do fabricante, confirme no manual/scanner da marca`;
      const fmi = c.fmi == null ? "FMI não informado (pergunte, pois muda o diagnóstico)" : `FMI ${c.fmi} = "${c.fmiDef}"`;
      return `- ${spn}; ${fmi}`;
    })
    .join("\n");
}
