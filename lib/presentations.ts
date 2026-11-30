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

export type Lang = "es" | "pt";
export interface Deck { slug: string; name: string; tagline: string; slides: Slide[] }

const WA = "595982086171";
export const WHATSAPP = WA;

const DECKS_ES: Deck[] = [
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


const DECKS_PT: Deck[] = [
  {
    slug: "torq-ai",
    name: "TORQ AI",
    tagline: "Inteligência para toda a mecânica",
    slides: [
      {
        logo: "/brand/v2/torq-ai-v2-horizontal.png",
        eyebrow: "Um sistema da Araújo Tech Sistemas",
        title: "Inteligência para toda a mecânica",
        text: "Diagnóstico com inteligência artificial, orçamentos pelo WhatsApp e a gestão completa da oficina, no celular e no computador.",
      },
      {
        eyebrow: "Acontece na sua oficina?",
        title: "O que hoje faz você perder tempo e dinheiro",
        points: [
          { icon: "search", text: "Um defeito difícil leva horas de pesquisa em fóruns e vídeos." },
          { icon: "file", text: "O orçamento se perde no meio das mensagens e o cliente não responde." },
          { icon: "chart", text: "No fim do mês não sabe direito quanto entrou nem quem deve." },
          { icon: "clock", text: "O cliente esquece de voltar para a próxima revisão." },
        ],
      },
      {
        eyebrow: "Como funciona",
        title: "Do diagnóstico ao recebimento, num só sistema",
        points: [
          { icon: "search", text: "1. Diagnostica com a IA: sintoma, código, foto ou áudio." },
          { icon: "file", text: "2. Monta o orçamento e envia pelo WhatsApp." },
          { icon: "check", text: "3. O cliente aprova pelo link." },
          { icon: "wrench", text: "4. Faz o serviço, registra fotos e pagamentos." },
          { icon: "calendar", text: "5. O sistema lembra a próxima revisão." },
        ],
      },
      {
        image: "/presentacion/torq/pt/conversacion.jpg",
        eyebrow: "Diagnóstico com IA",
        title: "Descreva o defeito como contaria a um colega",
        text: "Veículo, quilometragem, sintoma e código de falha. Pode mandar foto do painel ou da peça e gravar um áudio.",
      },
      {
        image: "/presentacion/torq/pt/informe-listo.jpg",
        eyebrow: "Resposta organizada",
        title: "Causas prováveis e o que verificar primeiro",
        text: "A IA ordena as hipóteses da mais provável para a menos provável, diz como confirmar cada uma e com qual ferramenta. Gera um laudo em PDF para guardar ou enviar.",
      },
      {
        image: "/presentacion/torq/pt/seguimiento.jpg",
        eyebrow: "Acompanhamento",
        title: "Continue conversando até achar o defeito",
        text: "Conte o que encontrou no teste e a IA ajusta o caminho. O acompanhamento do mesmo diagnóstico não consome consultas novas (até 20 respostas ou 24 horas).",
      },
      {
        badges: [
          { src: "/brand/v2/torq-ai-v2-motos.webp", label: "Motos" },
          { src: "/brand/v2/torq-ai-v2-carros.webp", label: "Carros e caminhonetes" },
          { src: "/brand/v2/torq-ai-v2-heavy.webp", label: "Caminhões e ônibus" },
          { src: "/brand/v2/torq-ai-v2-maquinas.webp", label: "Máquinas pesadas" },
        ],
        eyebrow: "Para toda a mecânica",
        title: "Motos, carros, caminhões e máquinas",
        text: "Injeção, eletrônica, diesel pesado, freio a ar, transmissão. Códigos OBD2 e J1939 (SPN/FMI). Em português e espanhol.",
      },
      {
        image: "/presentacion/torq/pt/panel1.jpg",
        eyebrow: "Painel da oficina",
        title: "Abra o celular e veja como está a oficina hoje",
        text: "Ordens em andamento, agendamentos do dia, orçamentos esperando resposta e o que há para receber.",
      },
      {
        image: "/presentacion/torq/pt/os-ficha.jpg",
        eyebrow: "Ordens de serviço",
        title: "Cada serviço com sua ordem, sua situação e seu PDF",
        points: [
          { icon: "wrench", text: "Aberta, em execução, aguardando peças, pronta, entregue." },
          { icon: "file", text: "Peças e mão de obra com o total automático." },
          { icon: "users", text: "Mecânico responsável por cada serviço." },
        ],
      },
      {
        images: ["/presentacion/torq/pt/os-whatsapp.jpg", "/presentacion/torq/pt/cliente-aprobar.jpg"],
        eyebrow: "Orçamento por link",
        title: "O cliente aprova pelo celular",
        text: "Você envia o orçamento pelo WhatsApp. O cliente abre o link, vê os itens, as fotos e o total, e aprova ou recusa sem criar conta. Você vê na hora.",
      },
      {
        image: "/presentacion/torq/pt/os-fotos.jpg",
        eyebrow: "Fotos do serviço",
        title: "Mostre o antes e o depois",
        text: "Fotos da peça danificada e do serviço pronto. Você escolhe quais o cliente vê no orçamento. Gera confiança e evita discussão.",
      },
      {
        images: ["/presentacion/torq/pt/os-pagos.jpg", "/presentacion/torq/pt/por-cobrar.jpg"],
        eyebrow: "Pagamentos e a receber",
        title: "Saiba quem pagou e quem deve",
        text: "Registre sinal e pagamentos parciais em dinheiro, transferência ou cartão. A lista A receber mostra os saldos e cobra pelo WhatsApp com um toque.",
      },
      {
        images: ["/presentacion/torq/pt/agenda.jpg", "/presentacion/torq/pt/revisiones.jpg"],
        eyebrow: "Agenda e revisões",
        title: "Agenda organizada e clientes que voltam",
        text: "Agendamentos com lembrete pelo WhatsApp. O sistema avisa quais clientes estão com a próxima revisão perto, para voltarem à sua oficina.",
      },
      {
        image: "/presentacion/torq/pt/cliente-ficha.jpg",
        eyebrow: "Clientes e veículos",
        title: "O histórico de cada cliente e cada veículo",
        text: "Tudo o que foi feito em cada veículo, com data, quilometragem e valores. Quando o cliente volta, você já sabe tudo.",
      },
      {
        images: ["/presentacion/torq/pt/informes-taller.jpg", "/presentacion/torq/pt/equipo.jpg"],
        eyebrow: "Relatórios e equipe",
        title: "Os números do mês e sua equipe conectada",
        text: "Faturamento, ordens do mês, ticket médio e exportação para planilha (CSV). Cada mecânico entra com seu próprio acesso.",
      },
      {
        eyebrow: "Segurança e suporte",
        title: "Seus dados protegidos e alguém que responde",
        points: [
          { icon: "check", text: "Cada oficina vê só os seus dados. Backup diário." },
          { icon: "phone", text: "Funciona no celular, tablet e computador. Instala como aplicativo." },
          { icon: "users", text: "Suporte pelo WhatsApp em português e espanhol." },
          { icon: "wrench", text: "Deixamos o sistema configurado na sua oficina." },
        ],
      },
      {
        kind: "plans",
        eyebrow: "Planos",
        title: "Escolha conforme o que sua oficina atende",
        text: "Mensal, semestral (paga 5,5 meses) ou anual (paga 10). Sem custo de instalação.",
      },
      {
        eyebrow: "Vamos começar",
        title: "Mostramos o TORQ AI funcionando na sua oficina",
        text: "Fazemos uma demonstração com um veículo real da sua oficina e deixamos sua conta pronta.",
        cta: { label: "Pedir uma demonstração", message: "Olá, quero uma demonstração do TORQ AI na minha oficina.", link: { label: "Ver o site do TORQ AI", href: "https://torqaiassist.com" } },
      },
    ],
  },
  {
    slug: "guia-santa-rita",
    name: "Guía de Santa Rita",
    tagline: "Toda Santa Rita no seu celular",
    slides: [
      {
        eyebrow: "Guía de Santa Rita",
        title: "Santa Rita, tudo o que você procura num só lugar",
        text: "O guia da cidade no celular: comércios, serviços, eventos e informações úteis, em espanhol e português.",
      },
      {
        eyebrow: "Os moradores procuram no celular",
        title: "Quando alguém procura onde comer, comprar ou resolver algo, olha o guia",
        points: [
          { icon: "store", text: "Onde comer, o que fazer, onde ficar e negócios por categoria." },
          { icon: "phone", text: "Farmácias, emergências, feriados, empregos e classificados." },
          { icon: "calendar", text: "Agenda de eventos da cidade." },
          { icon: "map", text: "Guia para quem acabou de chegar em Santa Rita." },
        ],
      },
      {
        eyebrow: "Seu negócio no guia",
        title: "Que encontrem você",
        points: [
          { icon: "store", text: "Página do seu negócio na categoria certa." },
          { icon: "refresh", text: "Você edita quando quiser." },
          { icon: "tag", text: "Painel para seu catálogo, horários e pedidos." },
          { icon: "globe", text: "Em espanhol e português: chega também à comunidade brasileira." },
        ],
      },
      {
        eyebrow: "Para todo tipo de negócio",
        title: "Restaurantes, comércios, serviços, igrejas e organizações",
        text: "Sorveterias, pizzarias, padarias, consultórios, transporte, lojas de móveis e muito mais.",
      },
      {
        eyebrow: "Uma iniciativa da Araújo Tech Sistemas e Tu Delivery",
        title: "Coloque seu negócio no Guia",
        text: "Mostramos os planos e deixamos sua página pronta.",
        cta: { label: "Quero meu negócio no Guia", message: "Olá, quero colocar meu negócio na Guía de Santa Rita.", link: { label: "Abrir o Guia", href: "https://guiadesantarita.com" } },
      },
    ],
  },
  {
    slug: "vitrix",
    name: "VITRIX",
    tagline: "Catálogo Digital Inteligente",
    slides: [
      {
        eyebrow: "Um sistema da Araújo Tech Sistemas",
        title: "VITRIX · Catálogo Digital Inteligente",
        text: "Seus produtos, preços e promoções no celular dos seus clientes, sempre atualizados.",
      },
      {
        eyebrow: "Hoje",
        title: "Folhetos que ficam velhos e clientes perguntando um por um",
        points: [
          { icon: "file", text: "O folheto impresso custa caro e fica desatualizado em dias." },
          { icon: "tag", text: "Os preços mudam e o cliente vê o preço antigo." },
          { icon: "phone", text: "Responde preço por preço no WhatsApp." },
        ],
      },
      {
        eyebrow: "Com o VITRIX",
        title: "Um catálogo digital que o cliente abre no celular",
        points: [
          { icon: "store", text: "Produtos organizados com foto e preço." },
          { icon: "tag", text: "Promoções em destaque." },
          { icon: "phone", text: "Um link para compartilhar no WhatsApp e nas redes." },
        ],
      },
      {
        eyebrow: "Nós cuidamos de tudo",
        title: "Implantação e manutenção mensal",
        points: [
          { icon: "wrench", text: "Deixamos o catálogo instalado com seus produtos." },
          { icon: "refresh", text: "Atualizamos preços, promoções e produtos todo mês." },
          { icon: "users", text: "Você se dedica a vender." },
        ],
      },
      {
        eyebrow: "Para supermercados e comércios",
        title: "Vamos conversar sobre o seu negócio",
        text: "Montamos uma proposta conforme a quantidade de produtos e a frequência de atualização.",
        cta: { label: "Quero uma proposta", message: "Olá, quero uma proposta do VITRIX para o meu negócio." },
      },
    ],
  },
];

export const DECKS = DECKS_ES;
export const deckOf = (slug: string, lang: Lang = "es") => (lang === "pt" ? DECKS_PT : DECKS_ES).find((d) => d.slug === slug) ?? null;

/** Liga um sistema cadastrado à apresentação pronta pelo nome (ex.: "Torq Aí" → TORQ AI, "Guia de Santa Rita" → Guía). */
export function deckForProduct(name: string): Deck | null {
  const n = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (n.includes("torq")) return deckOf("torq-ai");
  if (n.includes("guia")) return deckOf("guia-santa-rita");
  if (n.includes("vitrix")) return deckOf("vitrix");
  return null;
}

/** Endereço da apresentação de um sistema: a pronta (automática) ou o link colado no cadastro. */
export function presentationHref(p: { name: string; link: string | null }, back?: string): string | null {
  const d = deckForProduct(p.name);
  if (!d) return p.link;
  return `/presentacion/${d.slug}${back ? `?volver=${encodeURIComponent(back)}` : ""}`;
}

/** Apresentação pronta abre na mesma tela (com botão de voltar); link externo abre em outra aba. */
export const isOwnPresentation = (href: string) => href.startsWith("/presentacion/");
