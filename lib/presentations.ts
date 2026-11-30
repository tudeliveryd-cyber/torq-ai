/*
 * Apresentações comerciais da Araújo Tech (o vendedor abre na visita e mostra ao cliente).
 * Conteúdo só com o que cada sistema faz de verdade. Para mudar um texto, edite aqui.
 */

export type Icon = "search" | "file" | "wrench" | "calendar" | "chart" | "users" | "map" | "store" | "globe" | "tag" | "refresh" | "phone" | "check" | "clock";

export interface Slide {
  eyebrow?: string;
  title: string;
  text?: string;
  points?: { icon: Icon; text: string }[];
  image?: string;
  logo?: string;
  cta?: { label: string; message: string; link?: { label: string; href: string } };
}

export interface Deck { slug: string; name: string; tagline: string; slides: Slide[] }

const WA = "595982086171";
export const WHATSAPP = WA;

export const DECKS: Deck[] = [
  {
    slug: "torq-ai",
    name: "TORQ AI",
    tagline: "Inteligencia para toda la mecánica",
    slides: [
      {
        logo: "/brand/v2/torq-ai-v2-horizontal.png",
        eyebrow: "Un sistema de Araújo Tech Sistemas",
        title: "Inteligencia para toda la mecánica",
        text: "Diagnóstico con inteligencia artificial, presupuestos por WhatsApp y la gestión del taller, todo en el celular.",
      },
      {
        eyebrow: "¿Le pasa en su taller?",
        title: "Lo que hoy le hace perder tiempo y plata",
        points: [
          { icon: "search", text: "Una falla difícil lleva horas de búsqueda." },
          { icon: "file", text: "El presupuesto se pierde entre mensajes y el cliente no responde." },
          { icon: "chart", text: "A fin de mes no sabe bien cuánto entró ni qué falta cobrar." },
          { icon: "clock", text: "El cliente se olvida de volver para la próxima revisión." },
        ],
      },
      {
        image: "/site/es/hero-diagnostico.jpg",
        eyebrow: "Diagnóstico con IA",
        title: "Describa el síntoma y reciba el camino",
        points: [
          { icon: "search", text: "Síntoma, código de falla, foto o audio del cliente." },
          { icon: "wrench", text: "Causas probables, qué revisar primero y en qué orden." },
          { icon: "globe", text: "Motos, autos, camiones y maquinaria. En español y portugués." },
        ],
      },
      {
        image: "/site/es/hero-presupuesto.jpg",
        eyebrow: "Presupuesto por link",
        title: "El cliente aprueba desde el celular",
        points: [
          { icon: "file", text: "Arma el presupuesto con repuestos y mano de obra." },
          { icon: "phone", text: "Lo envía por WhatsApp con un link." },
          { icon: "check", text: "El cliente lo aprueba en el link y usted lo ve en el sistema." },
        ],
      },
      {
        eyebrow: "Gestión del taller",
        title: "Todo el taller en un solo lugar",
        points: [
          { icon: "wrench", text: "Órdenes de servicio con estado de cada trabajo." },
          { icon: "users", text: "Clientes, vehículos e historial de cada uno." },
          { icon: "calendar", text: "Agenda y recordatorio de la próxima revisión." },
          { icon: "chart", text: "Pagos e informe del mes. Equipo con acceso propio." },
        ],
      },
      {
        eyebrow: "Planes",
        title: "Planes desde US$ 39 por mes",
        text: "Según la especialidad del taller: motos, autos, camiones o maquinaria. Mensual, semestral o anual. Sin costo de instalación.",
        cta: { label: "Pedir una demostración", message: "Hola, quiero una demostración de TORQ AI en mi taller.", link: { label: "Ver todos los planes", href: "https://torqaiassist.com/#planos" } },
      },
    ],
  },
  {
    slug: "guia-santa-rita",
    name: "Guía de Santa Rita",
    tagline: "Todo Santa Rita en tu celular",
    slides: [
      {
        eyebrow: "Guía de Santa Rita",
        title: "Santa Rita, todo lo que buscás en un solo lugar",
        text: "La guía de la ciudad en el celular: comercios, servicios, eventos e información útil, en español y portugués.",
      },
      {
        eyebrow: "Los vecinos buscan en el celular",
        title: "Cuando alguien busca dónde comer, comprar o resolver algo, mira la guía",
        points: [
          { icon: "store", text: "Qué comer, qué hacer, dónde quedarse y negocios por categoría." },
          { icon: "phone", text: "Farmacias, emergencias, feriados, empleos y clasificados." },
          { icon: "calendar", text: "Agenda de eventos de la ciudad." },
          { icon: "map", text: "Guía para quien recién llega a Santa Rita." },
        ],
      },
      {
        eyebrow: "Su negocio en la guía",
        title: "Que lo encuentren a usted",
        points: [
          { icon: "store", text: "Ficha de su negocio en la categoría que corresponde." },
          { icon: "refresh", text: "Usted la edita cuando quiera." },
          { icon: "tag", text: "Panel para su catálogo, horarios y pedidos." },
          { icon: "globe", text: "Visible en español y portugués: llega también a la comunidad brasileña." },
        ],
      },
      {
        eyebrow: "Para todo tipo de negocio",
        title: "Restaurantes, comercios, servicios, iglesias y organizaciones",
        text: "Heladerías, pizzerías, panaderías, consultorios, transporte, mueblerías y mucho más.",
      },
      {
        eyebrow: "Una iniciativa de Araújo Tech Sistemas y Tu Delivery",
        title: "Sume su negocio a la Guía",
        text: "Le mostramos los planes y dejamos su ficha lista.",
        cta: { label: "Quiero mi negocio en la Guía", message: "Hola, quiero poner mi negocio en la Guía de Santa Rita.", link: { label: "Abrir la Guía", href: "https://guiadesantarita.com" } },
      },
    ],
  },
  {
    slug: "vitrix",
    name: "VITRIX",
    tagline: "Catálogo Digital Inteligente",
    slides: [
      {
        eyebrow: "Un sistema de Araújo Tech Sistemas",
        title: "VITRIX · Catálogo Digital Inteligente",
        text: "Sus productos, precios y promociones en el celular de sus clientes, siempre actualizados.",
      },
      {
        eyebrow: "Hoy",
        title: "Folletos que quedan viejos y clientes que preguntan uno por uno",
        points: [
          { icon: "file", text: "El folleto impreso cuesta y queda desactualizado en días." },
          { icon: "tag", text: "Los precios cambian y el cliente ve el precio viejo." },
          { icon: "phone", text: "Se responde precio por precio en WhatsApp." },
        ],
      },
      {
        eyebrow: "Con VITRIX",
        title: "Un catálogo digital que el cliente abre en el celular",
        points: [
          { icon: "store", text: "Productos organizados con foto y precio." },
          { icon: "tag", text: "Promociones destacadas." },
          { icon: "phone", text: "Un link para compartir por WhatsApp y redes." },
        ],
      },
      {
        eyebrow: "Nosotros nos encargamos",
        title: "Implementación y mantenimiento mensual",
        points: [
          { icon: "wrench", text: "Dejamos el catálogo instalado con sus productos." },
          { icon: "refresh", text: "Actualizamos precios, promociones y productos cada mes." },
          { icon: "users", text: "Usted se dedica a vender." },
        ],
      },
      {
        eyebrow: "Para supermercados y comercios",
        title: "Hablemos de su negocio",
        text: "Le armamos una propuesta según la cantidad de productos y la frecuencia de actualización.",
        cta: { label: "Quiero una propuesta", message: "Hola, quiero una propuesta de VITRIX para mi negocio." },
      },
    ],
  },
];

export const deckOf = (slug: string) => DECKS.find((d) => d.slug === slug) ?? null;

/** Liga um sistema cadastrado à apresentação pronta pelo nome (ex.: "Torq Aí" → TORQ AI, "Guia de Santa Rita" → Guía). */
export function deckForProduct(name: string): Deck | null {
  const n = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (n.includes("torq")) return deckOf("torq-ai");
  if (n.includes("guia")) return deckOf("guia-santa-rita");
  if (n.includes("vitrix")) return deckOf("vitrix");
  return null;
}

/** Endereço da apresentação de um sistema: a pronta (automática) ou o link colado no cadastro. */
export function presentationHref(p: { name: string; link: string | null }): string | null {
  const d = deckForProduct(p.name);
  return d ? `/presentacion/${d.slug}` : p.link;
}
