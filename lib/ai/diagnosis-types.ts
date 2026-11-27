// Tipos do diagnóstico estruturado (compartilhados entre servidor e navegador).

export type DiagnosisStatus = "collecting_info" | "hypotheses" | "insufficient_data" | "general_question";
export type Likelihood = "high" | "medium" | "low";
export type SafetyLevel = "ok" | "caution" | "stop";

export interface DiagnosisTest {
  name: string;
  procedure: string;
  expected_result: string;
  tools: string;
}

export interface DiagnosisCause {
  title: string;
  likelihood: Likelihood;
  rationale: string;
  tests: DiagnosisTest[];
}

export interface DiagnosisCode {
  code: string;
  meaning: string;
  /** Preenchido pelo servidor quando o código existe na base SAE do TORQ AI */
  reference?: string | null;
  scope?: "generic" | "manufacturer";
}

export interface DiagnosisVehicle {
  make: string | null;
  model: string | null;
  year: number | null;
  engine: string | null;
  fuel: string | null;
}

export interface Diagnosis {
  status: DiagnosisStatus;
  summary: string;
  vehicle: DiagnosisVehicle;
  symptoms: string[];
  codes: DiagnosisCode[];
  causes: DiagnosisCause[];
  missing_info: string[];
  /** Observações das fotos analisadas (fichas antigas podem não ter este campo) */
  photo_findings?: string[];
  safety: { level: SafetyLevel; message: string };
  next_step: string;
}
