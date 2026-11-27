/**
 * Definições genéricas de códigos OBD2 (padrão SAE J2012 / ISO 15031-6).
 * Os fabricantes podem dar significados próprios a códigos específicos
 * (ex.: P1xxx, U3xxx), por isso o assistente sempre trata o significado como
 * referência genérica e considera o manual do fabricante.
 */
export interface ObdDefinition {
  pt: string;
  es: string;
}

export const OBD_CODES: Record<string, ObdDefinition> = {
  P0010: { pt: "Circuito do atuador de posição do comando \"A\" (banco 1)", es: "Circuito del actuador de posición del árbol de levas \"A\" (banco 1)" },
  P0011: { pt: "Posição do comando \"A\": avanço excessivo ou desempenho do sistema (banco 1)", es: "Posición del árbol de levas \"A\": avance excesivo o rendimiento del sistema (banco 1)" },
  P0016: { pt: "Correlação entre posição do virabrequim e do comando (banco 1, sensor A)", es: "Correlación entre posición del cigüeñal y del árbol de levas (banco 1, sensor A)" },
  P0030: { pt: "Circuito de controle do aquecedor da sonda lambda (banco 1, sensor 1)", es: "Circuito de control del calefactor del sensor de oxígeno (banco 1, sensor 1)" },
  P0100: { pt: "Circuito do sensor de fluxo de ar (MAF)", es: "Circuito del sensor de flujo de aire (MAF)" },
  P0101: { pt: "Sensor de fluxo de ar (MAF): faixa/desempenho", es: "Sensor de flujo de aire (MAF): rango/rendimiento" },
  P0102: { pt: "Sensor de fluxo de ar (MAF): sinal baixo", es: "Sensor de flujo de aire (MAF): señal baja" },
  P0103: { pt: "Sensor de fluxo de ar (MAF): sinal alto", es: "Sensor de flujo de aire (MAF): señal alta" },
  P0105: { pt: "Circuito do sensor de pressão absoluta do coletor (MAP)/barométrico", es: "Circuito del sensor de presión absoluta del múltiple (MAP)/barométrico" },
  P0106: { pt: "Sensor MAP/barométrico: faixa/desempenho", es: "Sensor MAP/barométrico: rango/rendimiento" },
  P0107: { pt: "Sensor MAP/barométrico: sinal baixo", es: "Sensor MAP/barométrico: señal baja" },
  P0108: { pt: "Sensor MAP/barométrico: sinal alto", es: "Sensor MAP/barométrico: señal alta" },
  P0110: { pt: "Circuito do sensor de temperatura do ar de admissão (IAT)", es: "Circuito del sensor de temperatura del aire de admisión (IAT)" },
  P0112: { pt: "Sensor de temperatura do ar de admissão: sinal baixo", es: "Sensor de temperatura del aire de admisión: señal baja" },
  P0113: { pt: "Sensor de temperatura do ar de admissão: sinal alto", es: "Sensor de temperatura del aire de admisión: señal alta" },
  P0115: { pt: "Circuito do sensor de temperatura do líquido de arrefecimento (ECT)", es: "Circuito del sensor de temperatura del refrigerante (ECT)" },
  P0116: { pt: "Sensor de temperatura do líquido de arrefecimento: faixa/desempenho", es: "Sensor de temperatura del refrigerante: rango/rendimiento" },
  P0117: { pt: "Sensor de temperatura do líquido de arrefecimento: sinal baixo", es: "Sensor de temperatura del refrigerante: señal baja" },
  P0118: { pt: "Sensor de temperatura do líquido de arrefecimento: sinal alto", es: "Sensor de temperatura del refrigerante: señal alta" },
  P0120: { pt: "Circuito do sensor de posição da borboleta/pedal \"A\" (TPS)", es: "Circuito del sensor de posición de mariposa/pedal \"A\" (TPS)" },
  P0121: { pt: "Sensor de posição da borboleta/pedal \"A\": faixa/desempenho", es: "Sensor de posición de mariposa/pedal \"A\": rango/rendimiento" },
  P0122: { pt: "Sensor de posição da borboleta/pedal \"A\": sinal baixo", es: "Sensor de posición de mariposa/pedal \"A\": señal baja" },
  P0123: { pt: "Sensor de posição da borboleta/pedal \"A\": sinal alto", es: "Sensor de posición de mariposa/pedal \"A\": señal alta" },
  P0125: { pt: "Temperatura do líquido de arrefecimento insuficiente para controle de combustível em malha fechada", es: "Temperatura del refrigerante insuficiente para control de combustible en lazo cerrado" },
  P0128: { pt: "Termostato: temperatura do líquido abaixo da temperatura de regulagem", es: "Termostato: temperatura del refrigerante por debajo de la temperatura de regulación" },
  P0130: { pt: "Circuito da sonda lambda (banco 1, sensor 1)", es: "Circuito del sensor de oxígeno (banco 1, sensor 1)" },
  P0131: { pt: "Sonda lambda (banco 1, sensor 1): tensão baixa", es: "Sensor de oxígeno (banco 1, sensor 1): voltaje bajo" },
  P0132: { pt: "Sonda lambda (banco 1, sensor 1): tensão alta", es: "Sensor de oxígeno (banco 1, sensor 1): voltaje alto" },
  P0133: { pt: "Sonda lambda (banco 1, sensor 1): resposta lenta", es: "Sensor de oxígeno (banco 1, sensor 1): respuesta lenta" },
  P0134: { pt: "Sonda lambda (banco 1, sensor 1): sem atividade", es: "Sensor de oxígeno (banco 1, sensor 1): sin actividad" },
  P0135: { pt: "Circuito do aquecedor da sonda lambda (banco 1, sensor 1)", es: "Circuito del calefactor del sensor de oxígeno (banco 1, sensor 1)" },
  P0136: { pt: "Circuito da sonda lambda (banco 1, sensor 2)", es: "Circuito del sensor de oxígeno (banco 1, sensor 2)" },
  P0141: { pt: "Circuito do aquecedor da sonda lambda (banco 1, sensor 2)", es: "Circuito del calefactor del sensor de oxígeno (banco 1, sensor 2)" },
  P0171: { pt: "Sistema muito pobre (banco 1)", es: "Sistema demasiado pobre (banco 1)" },
  P0172: { pt: "Sistema muito rico (banco 1)", es: "Sistema demasiado rico (banco 1)" },
  P0174: { pt: "Sistema muito pobre (banco 2)", es: "Sistema demasiado pobre (banco 2)" },
  P0175: { pt: "Sistema muito rico (banco 2)", es: "Sistema demasiado rico (banco 2)" },
  P0200: { pt: "Circuito dos injetores", es: "Circuito de los inyectores" },
  P0201: { pt: "Circuito do injetor do cilindro 1", es: "Circuito del inyector del cilindro 1" },
  P0202: { pt: "Circuito do injetor do cilindro 2", es: "Circuito del inyector del cilindro 2" },
  P0203: { pt: "Circuito do injetor do cilindro 3", es: "Circuito del inyector del cilindro 3" },
  P0204: { pt: "Circuito do injetor do cilindro 4", es: "Circuito del inyector del cilindro 4" },
  P0217: { pt: "Condição de superaquecimento do motor", es: "Condición de sobrecalentamiento del motor" },
  P0230: { pt: "Circuito primário da bomba de combustível", es: "Circuito primario de la bomba de combustible" },
  P0234: { pt: "Turbo/compressor \"A\": sobrepressão", es: "Turbo/compresor \"A\": sobrepresión" },
  P0299: { pt: "Turbo/compressor \"A\": pressão abaixo do esperado", es: "Turbo/compresor \"A\": presión por debajo de lo esperado" },
  P0300: { pt: "Falha de combustão aleatória/em múltiplos cilindros detectada", es: "Falla de combustión aleatoria/en múltiples cilindros detectada" },
  P0301: { pt: "Falha de combustão detectada no cilindro 1", es: "Falla de combustión detectada en el cilindro 1" },
  P0302: { pt: "Falha de combustão detectada no cilindro 2", es: "Falla de combustión detectada en el cilindro 2" },
  P0303: { pt: "Falha de combustão detectada no cilindro 3", es: "Falla de combustión detectada en el cilindro 3" },
  P0304: { pt: "Falha de combustão detectada no cilindro 4", es: "Falla de combustión detectada en el cilindro 4" },
  P0305: { pt: "Falha de combustão detectada no cilindro 5", es: "Falla de combustión detectada en el cilindro 5" },
  P0306: { pt: "Falha de combustão detectada no cilindro 6", es: "Falla de combustión detectada en el cilindro 6" },
  P0325: { pt: "Circuito do sensor de detonação 1 (banco 1 ou sensor único)", es: "Circuito del sensor de detonación 1 (banco 1 o sensor único)" },
  P0327: { pt: "Sensor de detonação 1 (banco 1 ou sensor único): sinal baixo", es: "Sensor de detonación 1 (banco 1 o sensor único): señal baja" },
  P0328: { pt: "Sensor de detonação 1 (banco 1 ou sensor único): sinal alto", es: "Sensor de detonación 1 (banco 1 o sensor único): señal alta" },
  P0335: { pt: "Circuito do sensor de posição do virabrequim \"A\" (CKP)", es: "Circuito del sensor de posición del cigüeñal \"A\" (CKP)" },
  P0336: { pt: "Sensor de posição do virabrequim \"A\": faixa/desempenho", es: "Sensor de posición del cigüeñal \"A\": rango/rendimiento" },
  P0340: { pt: "Circuito do sensor de posição do comando \"A\" (banco 1 ou sensor único)", es: "Circuito del sensor de posición del árbol de levas \"A\" (banco 1 o sensor único)" },
  P0341: { pt: "Sensor de posição do comando \"A\": faixa/desempenho (banco 1 ou sensor único)", es: "Sensor de posición del árbol de levas \"A\": rango/rendimiento (banco 1 o sensor único)" },
  P0351: { pt: "Circuito primário/secundário da bobina de ignição \"A\"", es: "Circuito primario/secundario de la bobina de encendido \"A\"" },
  P0352: { pt: "Circuito primário/secundário da bobina de ignição \"B\"", es: "Circuito primario/secundario de la bobina de encendido \"B\"" },
  P0400: { pt: "Fluxo de recirculação dos gases de escape (EGR)", es: "Flujo de recirculación de gases de escape (EGR)" },
  P0401: { pt: "Fluxo de EGR insuficiente", es: "Flujo de EGR insuficiente" },
  P0402: { pt: "Fluxo de EGR excessivo", es: "Flujo de EGR excesivo" },
  P0420: { pt: "Eficiência do catalisador abaixo do limite (banco 1)", es: "Eficiencia del catalizador por debajo del umbral (banco 1)" },
  P0430: { pt: "Eficiência do catalisador abaixo do limite (banco 2)", es: "Eficiencia del catalizador por debajo del umbral (banco 2)" },
  P0440: { pt: "Sistema de controle de emissões evaporativas (EVAP)", es: "Sistema de control de emisiones evaporativas (EVAP)" },
  P0441: { pt: "Sistema EVAP: fluxo de purga incorreto", es: "Sistema EVAP: flujo de purga incorrecto" },
  P0442: { pt: "Sistema EVAP: vazamento pequeno detectado", es: "Sistema EVAP: fuga pequeña detectada" },
  P0443: { pt: "Circuito da válvula de purga do sistema EVAP (cânister)", es: "Circuito de la válvula de purga del sistema EVAP (cánister)" },
  P0446: { pt: "Circuito de controle de ventilação do sistema EVAP", es: "Circuito de control de ventilación del sistema EVAP" },
  P0455: { pt: "Sistema EVAP: vazamento grande detectado", es: "Sistema EVAP: fuga grande detectada" },
  P0456: { pt: "Sistema EVAP: vazamento muito pequeno detectado", es: "Sistema EVAP: fuga muy pequeña detectada" },
  P0480: { pt: "Circuito de controle do eletroventilador 1", es: "Circuito de control del electroventilador 1" },
  P0500: { pt: "Sensor de velocidade do veículo \"A\"", es: "Sensor de velocidad del vehículo \"A\"" },
  P0505: { pt: "Sistema de controle da marcha lenta", es: "Sistema de control de ralentí" },
  P0506: { pt: "Rotação de marcha lenta abaixo do esperado", es: "Régimen de ralentí por debajo de lo esperado" },
  P0507: { pt: "Rotação de marcha lenta acima do esperado", es: "Régimen de ralentí por encima de lo esperado" },
  P0562: { pt: "Tensão do sistema baixa", es: "Voltaje del sistema bajo" },
  P0563: { pt: "Tensão do sistema alta", es: "Voltaje del sistema alto" },
  P0600: { pt: "Falha no link de comunicação serial", es: "Falla en el enlace de comunicación serial" },
  P0601: { pt: "Módulo de controle: erro de checksum da memória interna", es: "Módulo de control: error de checksum de la memoria interna" },
  P0606: { pt: "Processador do módulo de controle", es: "Procesador del módulo de control" },
  P0700: { pt: "Sistema de controle da transmissão (solicitação de luz de anomalia)", es: "Sistema de control de la transmisión (solicitud de luz de falla)" },
  P0705: { pt: "Circuito do sensor de faixa da transmissão (entrada PRNDL)", es: "Circuito del sensor de rango de la transmisión (entrada PRNDL)" },
  P0715: { pt: "Circuito do sensor de velocidade de entrada/turbina \"A\"", es: "Circuito del sensor de velocidad de entrada/turbina \"A\"" },
  P0720: { pt: "Circuito do sensor de velocidade de saída", es: "Circuito del sensor de velocidad de salida" },
  P0730: { pt: "Relação de marcha incorreta", es: "Relación de marcha incorrecta" },
  P0740: { pt: "Circuito da embreagem do conversor de torque", es: "Circuito del embrague del convertidor de par" },
  P0750: { pt: "Solenoide de troca de marcha \"A\"", es: "Solenoide de cambio \"A\"" },
  P2002: { pt: "Eficiência do filtro de partículas diesel (DPF) abaixo do limite (banco 1)", es: "Eficiencia del filtro de partículas diésel (DPF) por debajo del umbral (banco 1)" },
  P2096: { pt: "Correção de combustível pós-catalisador: sistema muito pobre (banco 1)", es: "Corrección de combustible post-catalizador: sistema demasiado pobre (banco 1)" },
  P2097: { pt: "Correção de combustível pós-catalisador: sistema muito rico (banco 1)", es: "Corrección de combustible post-catalizador: sistema demasiado rico (banco 1)" },
  P2135: { pt: "Correlação de tensão entre sensores de posição da borboleta/pedal \"A\"/\"B\"", es: "Correlación de voltaje entre sensores de posición de mariposa/pedal \"A\"/\"B\"" },
  P2187: { pt: "Sistema muito pobre em marcha lenta (banco 1)", es: "Sistema demasiado pobre en ralentí (banco 1)" },
  P2188: { pt: "Sistema muito rico em marcha lenta (banco 1)", es: "Sistema demasiado rico en ralentí (banco 1)" },
  P2463: { pt: "Restrição do filtro de partículas diesel: acúmulo de fuligem (banco 1)", es: "Restricción del filtro de partículas diésel: acumulación de hollín (banco 1)" },
  U0100: { pt: "Perda de comunicação com o módulo de controle do motor (ECM/PCM \"A\")", es: "Pérdida de comunicación con el módulo de control del motor (ECM/PCM \"A\")" },
  U0101: { pt: "Perda de comunicação com o módulo de controle da transmissão (TCM)", es: "Pérdida de comunicación con el módulo de control de la transmisión (TCM)" },
  U0121: { pt: "Perda de comunicação com o módulo do ABS", es: "Pérdida de comunicación con el módulo del ABS" },
  U0140: { pt: "Perda de comunicação com o módulo de controle da carroceria (BCM)", es: "Pérdida de comunicación con el módulo de control de carrocería (BCM)" },
  U0155: { pt: "Perda de comunicação com o painel de instrumentos (IPC)", es: "Pérdida de comunicación con el tablero de instrumentos (IPC)" },
};

const SYSTEMS = {
  P: { pt: "Trem de força (motor e transmissão)", es: "Tren motriz (motor y transmisión)" },
  B: { pt: "Carroceria", es: "Carrocería" },
  C: { pt: "Chassi", es: "Chasis" },
  U: { pt: "Rede de comunicação", es: "Red de comunicación" },
} as const;

export interface ParsedCode {
  code: string;
  system: string;
  /** Genérico SAE (segundo caractere 0, 2 ou P3400+) ou específico do fabricante */
  scope: "generic" | "manufacturer";
  definition: string | null;
}

const CODE_RE = /\b([PBCU])\s?([0-3])([0-9A-F]{3})\b/gi;

export function isManufacturerSpecific(code: string) {
  const second = code[1];
  if (code[0] === "P") {
    if (second === "1") return true;
    if (second === "3") return parseInt(code.slice(2), 16) < 0x400; // P3000–P33FF
    return false;
  }
  // B, C e U: 1 e 2 são do fabricante; 0 e 3 são SAE
  return second === "1" || second === "2";
}

/** Encontra códigos OBD2 em um texto (ex.: "p0301", "P 0420"). */
export function extractCodes(text: string, locale: "pt" | "es"): ParsedCode[] {
  const seen = new Set<string>();
  const out: ParsedCode[] = [];
  for (const m of text.matchAll(CODE_RE)) {
    const code = `${m[1]}${m[2]}${m[3]}`.toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    out.push({
      code,
      system: SYSTEMS[code[0] as keyof typeof SYSTEMS][locale],
      scope: isManufacturerSpecific(code) ? "manufacturer" : "generic",
      definition: OBD_CODES[code]?.[locale] ?? null,
    });
    if (out.length >= 10) break;
  }
  return out;
}

export function describeCodesForModel(codes: ParsedCode[]) {
  if (!codes.length) return null;
  return codes
    .map((c) => {
      const scope = c.scope === "manufacturer" ? "específico do fabricante" : "genérico SAE";
      return c.definition
        ? `- ${c.code} (${c.system}, ${scope}): definição de referência SAE: "${c.definition}"`
        : `- ${c.code} (${c.system}, ${scope}): sem definição na base de referência do TORQ AI; interprete com cautela e indique confirmar no manual/scanner do fabricante.`;
    })
    .join("\n");
}
