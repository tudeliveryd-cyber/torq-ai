/**
 * Kit de boas-vindas para clientes novos (mensagem, manual e Central de Ajuda).
 * Só monta os textos: nada é enviado automaticamente. O envio é feito pelo admin, à mão.
 */
import { manualFor } from "@/lib/help";
import { supportWhatsapp } from "@/lib/support";

export interface WelcomeKit {
  whatsapp: string;
  emailSubject: string;
  emailText: string;
}

export function welcomeKit(locale: "pt" | "es", appUrl: string, name = ""): WelcomeKit {
  const base = appUrl.replace(/\/$/, "");
  const help = `${base}/ajuda`;
  const wa = `https://wa.me/${supportWhatsapp()}`;
  const m = manualFor(locale);
  const manual = `${base}${m.mobile}`;
  const print = `${base}${m.print}`;
  if (locale === "es") {
    const hi = name ? `¡Hola, ${name}!` : "¡Hola!";
    const text = [
      `${hi} Bienvenido a TORQ AI. Su plan ya está activo.`,
      "",
      "Para empezar:",
      `1. Ingrese al sistema: ${base}`,
      "2. Registre su primer vehículo en Vehículos > Agregar vehículo.",
      "3. Haga su primer diagnóstico en Asistente: elija el vehículo, describa el síntoma y los códigos del escáner, y toque Enviar.",
      "4. Abra la ficha de diagnóstico y toque Generar informe PDF.",
      "",
      `Manual oficial (celular): ${manual}`,
      `Manual para imprimir: ${print}`,
      `Centro de ayuda: ${help}`,
      `Soporte por WhatsApp: ${wa}`,
      "",
      "Cualquier duda, responda este mensaje. ¡Buen trabajo!",
    ].join("\n");
    return { whatsapp: text, emailSubject: "Bienvenido a TORQ AI: su manual y primeros pasos", emailText: text };
  }
  const hi = name ? `Olá, ${name}!` : "Olá!";
  const text = [
    `${hi} Bem-vindo ao TORQ AI. Seu plano já está ativo.`,
    "",
    "Para começar:",
    `1. Entre no sistema: ${base}`,
    "2. Cadastre seu primeiro veículo em Veículos > Adicionar veículo.",
    "3. Faça seu primeiro diagnóstico no Assistente: escolha o veículo, descreva o sintoma e os códigos do scanner e toque em Enviar.",
    "4. Abra a ficha de diagnóstico e toque em Gerar relatório PDF.",
    "",
    `Manual oficial (celular): ${manual}`,
    `Manual para imprimir: ${print}`,
    `Central de ajuda: ${help}`,
    `Suporte pelo WhatsApp: ${wa}`,
    "",
    "Qualquer dúvida, responda esta mensagem. Bom trabalho!",
  ].join("\n");
  return { whatsapp: text, emailSubject: "Bem-vindo ao TORQ AI: seu manual e primeiros passos", emailText: text };
}
