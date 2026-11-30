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
  /** Duas telas lado a lado (ex.: enviar e aprovar). */
  images?: string[];
  /** Emblemas com legenda (ex.: especialidades). */
  badges?: { src: string; label: string }[];
  /** Tela especial: tabela de planos lida do banco. */
  kind?: "plans";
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
        text: "Diagnóstico con inteligencia artificial, presupuestos por WhatsApp y la gestión completa del taller, en el celular y en la computadora.",
      },
      {
        eyebrow: "¿Le pasa en su taller?",
        title: "Lo que hoy le hace perder tiempo y plata",
        points: [
          { icon: "search", text: "Una falla difícil lleva horas de búsqueda en foros y videos." },
          { icon: "file", text: "El presupuesto se pierde entre mensajes y el cliente no responde." },
          { icon: "chart", text: "A fin de mes no sabe bien cuánto entró ni quién debe." },
          { icon: "clock", text: "El cliente se olvida de volver para la próxima revisión." },
        ],
      },
      {
        eyebrow: "Cómo funciona",
        title: "Del diagnóstico al cobro, en un solo sistema",
        points: [
          { icon: "search", text: "1. Diagnostica con la IA: síntoma, código, foto o audio." },
          { icon: "file", text: "2. Arma el presupuesto y lo manda por WhatsApp." },
          { icon: "check", text: "3. El cliente aprueba desde el link." },
          { icon: "wrench", text: "4. Hace el trabajo, registra fotos y pagos." },
          { icon: "calendar", text: "5. El sistema le recuerda la próxima revisión." },
        ],
      },
      {
        image: "/presentacion/torq/conversacion.jpg",
        eyebrow: "Diagnóstico con IA",
        title: "Describa la falla como se la contaría a un colega",
        text: "Vehículo, kilometraje, síntoma y código de falla. Puede mandar foto del tablero o del repuesto y grabar un audio.",
      },
      {
        image: "/presentacion/torq/informe-listo.jpg",
        eyebrow: "Respuesta ordenada",
        title: "Causas probables y qué revisar primero",
        text: "La IA ordena las hipótesis de la más probable a la menos probable, dice cómo confirmar cada una y con qué herramienta. Genera un informe en PDF para guardar o enviar.",
      },
      {
        image: "/presentacion/torq/seguimiento.jpg",
        eyebrow: "Seguimiento",
        title: "Siga conversando hasta encontrar la falla",
        text: "Cuente lo que encontró en la prueba y la IA ajusta el camino. El seguimiento del mismo diagnóstico no consume consultas nuevas (hasta 20 respuestas o 24 horas).",
      },
      {
        badges: [
          { src: "/brand/v2/es/torq-ai-v2-motos.webp", label: "Motos" },
          { src: "/brand/v2/es/torq-ai-v2-autos.webp", label: "Autos y camionetas" },
          { src: "/brand/v2/es/torq-ai-v2-heavy.webp", label: "Camiones y ómnibus" },
          { src: "/brand/v2/es/torq-ai-v2-maquinas.webp", label: "Maquinaria pesada" },
        ],
        eyebrow: "Para toda la mecánica",
        title: "Motos, autos, camiones y maquinaria",
        text: "Inyección, electrónica, diésel pesado, frenos neumáticos, transmisión. Códigos OBD2 y J1939 (SPN/FMI). En español y portugués.",
      },
      {
        image: "/presentacion/torq/panel1.jpg",
        eyebrow: "Panel del taller",
        title: "Abra el celular y vea cómo está el taller hoy",
        text: "Órdenes en curso, turnos del día, presupuestos esperando respuesta y lo que hay por cobrar.",
      },
      {
        image: "/presentacion/torq/os-ficha.jpg",
        eyebrow: "Órdenes de servicio",
        title: "Cada trabajo con su orden, su estado y su PDF",
        points: [
          { icon: "wrench", text: "Abierta, en ejecución, esperando repuestos, lista, entregada." },
          { icon: "file", text: "Repuestos y mano de obra con el total automático." },
          { icon: "users", text: "Mecánico responsable de cada trabajo." },
        ],
      },
      {
        images: ["/presentacion/torq/os-whatsapp.jpg", "/presentacion/torq/cliente-aprobar.jpg"],
        eyebrow: "Presupuesto por link",
        title: "El cliente aprueba desde el celular",
        text: "Usted envía el presupuesto por WhatsApp. El cliente abre el link, ve los ítems, las fotos y el total, y aprueba o rechaza sin crear cuenta. Usted lo ve al instante.",
      },
      {
        image: "/presentacion/torq/os-fotos.jpg",
        eyebrow: "Fotos del servicio",
        title: "Muestre el antes y el después",
        text: "Fotos del repuesto dañado y del trabajo terminado. Usted elige cuáles ve el cliente en el presupuesto. Genera confianza y evita discusiones.",
      },
      {
        images: ["/presentacion/torq/os-pagos.jpg", "/presentacion/torq/por-cobrar.jpg"],
        eyebrow: "Pagos y por cobrar",
        title: "Sepa quién pagó y quién debe",
        text: "Registre señas y pagos parciales en efectivo, transferencia o tarjeta. La lista Por cobrar muestra los saldos y cobra por WhatsApp con un toque.",
      },
      {
        images: ["/presentacion/torq/agenda.jpg", "/presentacion/torq/revisiones.jpg"],
        eyebrow: "Agenda y revisiones",
        title: "Turnos organizados y clientes que vuelven",
        text: "Agenda de turnos con recordatorio por WhatsApp. El sistema avisa qué clientes tienen la próxima revisión cerca, para que vuelvan a su taller.",
      },
      {
        image: "/presentacion/torq/cliente-ficha.jpg",
        eyebrow: "Clientes y vehículos",
        title: "El historial de cada cliente y cada vehículo",
        text: "Todo lo que se le hizo a cada vehículo, con fecha, kilometraje y valores. Cuando el cliente vuelve, usted ya sabe todo.",
      },
      {
        images: ["/presentacion/torq/informes-taller.jpg", "/presentacion/torq/equipo.jpg"],
        eyebrow: "Informes y equipo",
        title: "Los números del mes y su equipo conectado",
        text: "Facturación, órdenes del mes, ticket promedio y exportación a planilla (CSV). Cada mecánico entra con su propio acceso.",
      },
      {
        eyebrow: "Seguridad y soporte",
        title: "Sus datos protegidos y alguien que responde",
        points: [
          { icon: "check", text: "Cada taller ve solo sus datos. Copia de seguridad diaria." },
          { icon: "phone", text: "Funciona en celular, tablet y computadora. Se instala como app." },
          { icon: "users", text: "Soporte por WhatsApp en español y portugués." },
          { icon: "wrench", text: "Le dejamos el sistema configurado en su taller." },
        ],
      },
      {
        kind: "plans",
        eyebrow: "Planes",
        title: "Elija según lo que atiende su taller",
        text: "Mensual, semestral (paga 5,5 meses) o anual (paga 10). Sin costo de instalación.",
      },
      {
        eyebrow: "Empecemos",
        title: "Le mostramos TORQ AI funcionando en su taller",
        text: "Hacemos una demostración con un vehículo real de su taller y dejamos su cuenta lista.",
        cta: { label: "Pedir una demostración", message: "Hola, quiero una demostración de TORQ AI en mi taller.", link: { label: "Ver el sitio de TORQ AI", href: "https://torqaiassist.com" } },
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
