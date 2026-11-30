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
  /** Cartões de planos com preço e o que inclui. */
  cards?: { title: string; price?: string; note?: string; items: string[]; highlight?: boolean }[];
  /** Perguntas frequentes. */
  faq?: { q: string; a: string }[];
  /** Etiquetas (ex.: negócios que já estão). */
  chips?: string[];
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
    "slug": "guia-santa-rita",
    "name": "Guía de Santa Rita",
    "tagline": "Todo Santa Rita en tu celular",
    "slides": [
      {
        "eyebrow": "Guía de Santa Rita",
        "title": "Santa Rita, todo lo que buscás en un solo lugar",
        "text": "La guía de la ciudad en el celular. Gratis para los vecinos, en español y portugués. Una iniciativa de Araújo Tech Sistemas y Tu Delivery."
      },
      {
        "eyebrow": "Qué encuentra la gente",
        "title": "Los vecinos buscan todo en la Guía",
        "points": [
          {
            "icon": "store",
            "text": "Qué comer, qué hacer, dónde quedarse y negocios por categoría."
          },
          {
            "icon": "phone",
            "text": "Farmacias, números de emergencia y feriados."
          },
          {
            "icon": "calendar",
            "text": "Agenda de eventos de la ciudad."
          },
          {
            "icon": "users",
            "text": "Empleos, clasificados y alquileres."
          },
          {
            "icon": "map",
            "text": "Guía para quien recién llega y para conocer Santa Rita."
          }
        ]
      },
      {
        "eyebrow": "Por qué estar en la Guía",
        "title": "Cuando lo buscan, que lo encuentren a usted",
        "points": [
          {
            "icon": "search",
            "text": "Aparece en la búsqueda y en su categoría."
          },
          {
            "icon": "store",
            "text": "Ficha completa: logo, rubro, WhatsApp, horarios, dirección y mapa."
          },
          {
            "icon": "globe",
            "text": "Link propio para su Instagram."
          },
          {
            "icon": "refresh",
            "text": "Panel para cambiar horarios, servicios y fotos cuando quiera."
          }
        ]
      },
      {
        "eyebrow": "Ya están en la Guía",
        "title": "Negocios de Santa Rita que ya aparecen",
        "chips": [
          "Boi de Ouro",
          "Restaurante Santin",
          "Divina Mesa",
          "Le Café",
          "Pizzaria Franci",
          "Rústico Burguer",
          "Pollo Crocante",
          "Grido",
          "Gelatus",
          "América Helados",
          "Lucio Viagens",
          "Fachinello Muebles"
        ],
        "text": "Restaurantes, heladerías, pizzerías, consultorios, viajes, mueblerías, iglesias y organizaciones."
      },
      {
        "eyebrow": "Planes para aparecer",
        "title": "Elija cómo quiere que lo vean",
        "cards": [
          {
            "title": "Presencia",
            "price": "Gs. 300.000 / mes",
            "items": [
              "Ficha completa con WhatsApp, horarios y mapa",
              "En la búsqueda y en su categoría",
              "Link propio para Instagram"
            ]
          },
          {
            "title": "Recomendado",
            "price": "Gs. 450.000 / mes",
            "highlight": true,
            "items": [
              "Todo lo de Presencia",
              "Sello Recomendado",
              "En Negocios destacados con foto de portada",
              "Aparece primero en las listas"
            ]
          },
          {
            "title": "Portada",
            "price": "Gs. 800.000 / mes",
            "items": [
              "Todo lo de Recomendado",
              "Anuncio en el slider de la portada: lo primero que ve quien entra"
            ]
          }
        ]
      },
      {
        "eyebrow": "Con tienda online",
        "title": "Catálogo Vitrix: vender por internet",
        "cards": [
          {
            "title": "Catálogo Vitrix",
            "price": "Desde Gs. 150.000 / mes",
            "note": "+ instalación desde Gs. 350.000",
            "items": [
              "Página propia en la Guía",
              "Catálogo con fotos y precios",
              "Pedidos por WhatsApp sin comisión",
              "Panel, caja y control de stock"
            ]
          }
        ]
      },
      {
        "eyebrow": "Condiciones",
        "title": "Claras y sin sorpresas",
        "points": [
          {
            "icon": "calendar",
            "text": "Pago adelantado, mínimo 3 meses."
          },
          {
            "icon": "tag",
            "text": "Pagando 6 meses, paga 5. Pagando 12, paga 10."
          },
          {
            "icon": "file",
            "text": "Contrato simple con el plan, el valor y lo que incluye."
          },
          {
            "icon": "refresh",
            "text": "Puede cambiar de plan cuando quiera."
          }
        ]
      },
      {
        "eyebrow": "Cómo funciona",
        "title": "En pocos días su negocio está en la Guía",
        "points": [
          {
            "icon": "phone",
            "text": "1. Nos pasa los datos de su negocio."
          },
          {
            "icon": "wrench",
            "text": "2. Armamos su ficha (o su catálogo) y le enseñamos el panel."
          },
          {
            "icon": "check",
            "text": "3. Aparece en la Guía y los clientes le escriben por WhatsApp."
          }
        ]
      },
      {
        "eyebrow": "Preguntas frecuentes",
        "title": "Lo que suelen preguntar",
        "faq": [
          {
            "q": "¿Hace falta saber de tecnología?",
            "a": "No. Nosotros armamos todo y le enseñamos el panel."
          },
          {
            "q": "¿Necesito WhatsApp Business?",
            "a": "No. Funciona con el WhatsApp que ya usa."
          },
          {
            "q": "¿Cobran comisión por pedido?",
            "a": "No. Es un plan fijo, sin comisión ni límite de pedidos."
          },
          {
            "q": "¿Puedo cambiar de plan?",
            "a": "Sí, en cualquier momento."
          }
        ]
      },
      {
        "eyebrow": "Empecemos",
        "title": "Sume su negocio a la Guía",
        "text": "Elegimos juntos el plan y dejamos su ficha lista.",
        "cta": {
          "label": "Quiero mi negocio en la Guía",
          "message": "Hola, quiero poner mi negocio en la Guía de Santa Rita.",
          "link": {
            "label": "Abrir la Guía",
            "href": "https://guiadesantarita.com"
          }
        }
      }
    ]
  },
  {
    "slug": "vitrix",
    "name": "VITRIX",
    "tagline": "Su tienda online con pedidos por WhatsApp",
    "slides": [
      {
        "eyebrow": "Un sistema de Araújo Tech Sistemas",
        "title": "VITRIX: su tienda online con pedidos por WhatsApp",
        "text": "Catálogo con fotos y precios, pedidos que llegan a su WhatsApp y un panel con caja y stock."
      },
      {
        "eyebrow": "¿Le pasa en su negocio?",
        "title": "Vender por WhatsApp sin orden cuesta caro",
        "points": [
          {
            "icon": "phone",
            "text": "Los clientes preguntan precio por precio, uno por uno."
          },
          {
            "icon": "file",
            "text": "Fotos y precios mandados sueltos, que quedan viejos."
          },
          {
            "icon": "clock",
            "text": "Pedidos que se pierden entre mensajes."
          },
          {
            "icon": "chart",
            "text": "No sabe bien qué vendió ni qué tiene en stock."
          }
        ]
      },
      {
        "eyebrow": "Qué es VITRIX",
        "title": "Una tienda online para vender por internet",
        "points": [
          {
            "icon": "store",
            "text": "Catálogo online con fotos y precios."
          },
          {
            "icon": "phone",
            "text": "El cliente elige los productos y el pedido le llega por WhatsApp."
          },
          {
            "icon": "globe",
            "text": "Un link para compartir en WhatsApp, Instagram y Facebook."
          }
        ]
      },
      {
        "eyebrow": "Sin comisión",
        "title": "Usted paga un plan fijo, no un porcentaje",
        "points": [
          {
            "icon": "tag",
            "text": "Sin comisión por pedido y sin límite de pedidos."
          },
          {
            "icon": "phone",
            "text": "Funciona con el WhatsApp que ya usa. No necesita WhatsApp Business."
          },
          {
            "icon": "check",
            "text": "Lo que vende es todo suyo."
          }
        ]
      },
      {
        "eyebrow": "Panel del negocio",
        "title": "Controle su negocio desde el panel",
        "points": [
          {
            "icon": "refresh",
            "text": "Cambie productos, precios y fotos cuando quiera."
          },
          {
            "icon": "chart",
            "text": "Caja: lo que entra en el día."
          },
          {
            "icon": "tag",
            "text": "Control de stock de sus productos."
          }
        ]
      },
      {
        "eyebrow": "Incluido",
        "title": "Además, su página propia en la Guía de Santa Rita",
        "text": "Todos los planes VITRIX incluyen una página de su negocio en la Guía, donde los vecinos buscan dónde comprar.",
        "points": [
          {
            "icon": "search",
            "text": "Aparece en la Guía, en su categoría."
          },
          {
            "icon": "check",
            "text": "Premium: suma el sello Recomendado."
          },
          {
            "icon": "tag",
            "text": "VIP: suma también el anuncio en la portada de la Guía."
          }
        ]
      },
      {
        "eyebrow": "Cómo funciona",
        "title": "Lista en hasta 3 días",
        "points": [
          {
            "icon": "phone",
            "text": "1. Nos envía sus datos y la lista de productos."
          },
          {
            "icon": "wrench",
            "text": "2. Cargamos sus productos y le enseñamos el panel."
          },
          {
            "icon": "check",
            "text": "3. Comparte su link y recibe pedidos por WhatsApp."
          }
        ]
      },
      {
        "eyebrow": "Inversión",
        "title": "Precio fijo, sin comisión",
        "cards": [
          {
            "title": "VITRIX",
            "price": "Desde Gs. 150.000 / mes",
            "note": "+ instalación desde Gs. 350.000",
            "highlight": true,
            "items": [
              "Catálogo online con fotos y precios",
              "Pedidos por WhatsApp sin comisión",
              "Panel, caja y stock",
              "Página propia en la Guía de Santa Rita"
            ]
          }
        ],
        "text": "Planes Premium y VIP con más visibilidad en la Guía. Contrato simple; puede cambiar de plan cuando quiera."
      },
      {
        "eyebrow": "Preguntas frecuentes",
        "title": "Lo que suelen preguntar",
        "faq": [
          {
            "q": "¿Hace falta saber de tecnología?",
            "a": "No. Nosotros armamos todo, cargamos los productos y le enseñamos el panel."
          },
          {
            "q": "¿Cuánto tarda?",
            "a": "Hasta 3 días después de enviarnos los productos."
          },
          {
            "q": "¿Cobran comisión?",
            "a": "No. Plan fijo, sin comisión ni límite de pedidos."
          },
          {
            "q": "¿Hay contrato?",
            "a": "Sí, un contrato simple con el plan, el valor y lo que incluye."
          }
        ]
      },
      {
        "eyebrow": "Empecemos",
        "title": "Su tienda online lista esta semana",
        "text": "Le armamos el catálogo con sus productos y lo dejamos funcionando.",
        "cta": {
          "label": "Quiero mi tienda VITRIX",
          "message": "Hola, quiero mi tienda online VITRIX.",
          "link": {
            "label": "Ver negocios en la Guía",
            "href": "https://guiadesantarita.com/negocios/"
          }
        }
      }
    ]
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
    "slug": "guia-santa-rita",
    "name": "Guía de Santa Rita",
    "tagline": "Toda Santa Rita no seu celular",
    "slides": [
      {
        "eyebrow": "Guía de Santa Rita",
        "title": "Santa Rita, tudo o que você procura num só lugar",
        "text": "O guia da cidade no celular. Gratuito para os moradores, em espanhol e português. Uma iniciativa da Araújo Tech Sistemas e da Tu Delivery."
      },
      {
        "eyebrow": "O que as pessoas encontram",
        "title": "Os moradores procuram tudo no Guia",
        "points": [
          {
            "icon": "store",
            "text": "Onde comer, o que fazer, onde ficar e negócios por categoria."
          },
          {
            "icon": "phone",
            "text": "Farmácias, números de emergência e feriados."
          },
          {
            "icon": "calendar",
            "text": "Agenda de eventos da cidade."
          },
          {
            "icon": "users",
            "text": "Empregos, classificados e aluguéis."
          },
          {
            "icon": "map",
            "text": "Guia para quem acabou de chegar e para conhecer Santa Rita."
          }
        ]
      },
      {
        "eyebrow": "Por que estar no Guia",
        "title": "Quando procurarem, que encontrem você",
        "points": [
          {
            "icon": "search",
            "text": "Aparece na busca e na sua categoria."
          },
          {
            "icon": "store",
            "text": "Página completa: logo, ramo, WhatsApp, horários, endereço e mapa."
          },
          {
            "icon": "globe",
            "text": "Link próprio para o seu Instagram."
          },
          {
            "icon": "refresh",
            "text": "Painel para mudar horários, serviços e fotos quando quiser."
          }
        ]
      },
      {
        "eyebrow": "Já estão no Guia",
        "title": "Negócios de Santa Rita que já aparecem",
        "chips": [
          "Boi de Ouro",
          "Restaurante Santin",
          "Divina Mesa",
          "Le Café",
          "Pizzaria Franci",
          "Rústico Burguer",
          "Pollo Crocante",
          "Grido",
          "Gelatus",
          "América Helados",
          "Lucio Viagens",
          "Fachinello Muebles"
        ],
        "text": "Restaurantes, sorveterias, pizzarias, consultórios, viagens, lojas de móveis, igrejas e organizações."
      },
      {
        "eyebrow": "Planos para aparecer",
        "title": "Escolha como quer ser visto",
        "cards": [
          {
            "title": "Presença",
            "price": "Gs. 300.000 / mês",
            "items": [
              "Página completa com WhatsApp, horários e mapa",
              "Na busca e na sua categoria",
              "Link próprio para o Instagram"
            ]
          },
          {
            "title": "Recomendado",
            "price": "Gs. 450.000 / mês",
            "highlight": true,
            "items": [
              "Tudo do Presença",
              "Selo Recomendado",
              "Em Negócios em destaque com foto de capa",
              "Aparece primeiro nas listas"
            ]
          },
          {
            "title": "Capa",
            "price": "Gs. 800.000 / mês",
            "items": [
              "Tudo do Recomendado",
              "Anúncio no slider da capa: a primeira coisa que quem entra vê"
            ]
          }
        ]
      },
      {
        "eyebrow": "Com loja online",
        "title": "Catálogo Vitrix: vender pela internet",
        "cards": [
          {
            "title": "Catálogo Vitrix",
            "price": "A partir de Gs. 150.000 / mês",
            "note": "+ instalação a partir de Gs. 350.000",
            "items": [
              "Página própria no Guia",
              "Catálogo com fotos e preços",
              "Pedidos pelo WhatsApp sem comissão",
              "Painel, caixa e controle de estoque"
            ]
          }
        ]
      },
      {
        "eyebrow": "Condições",
        "title": "Claras e sem surpresas",
        "points": [
          {
            "icon": "calendar",
            "text": "Pagamento antecipado, mínimo de 3 meses."
          },
          {
            "icon": "tag",
            "text": "Pagando 6 meses, paga 5. Pagando 12, paga 10."
          },
          {
            "icon": "file",
            "text": "Contrato simples com o plano, o valor e o que inclui."
          },
          {
            "icon": "refresh",
            "text": "Pode mudar de plano quando quiser."
          }
        ]
      },
      {
        "eyebrow": "Como funciona",
        "title": "Em poucos dias seu negócio está no Guia",
        "points": [
          {
            "icon": "phone",
            "text": "1. Você nos passa os dados do seu negócio."
          },
          {
            "icon": "wrench",
            "text": "2. Montamos sua página (ou seu catálogo) e ensinamos o painel."
          },
          {
            "icon": "check",
            "text": "3. Você aparece no Guia e os clientes chamam pelo WhatsApp."
          }
        ]
      },
      {
        "eyebrow": "Perguntas frequentes",
        "title": "O que costumam perguntar",
        "faq": [
          {
            "q": "Precisa entender de tecnologia?",
            "a": "Não. Nós montamos tudo e ensinamos o painel."
          },
          {
            "q": "Preciso de WhatsApp Business?",
            "a": "Não. Funciona com o WhatsApp que você já usa."
          },
          {
            "q": "Cobram comissão por pedido?",
            "a": "Não. É um plano fixo, sem comissão nem limite de pedidos."
          },
          {
            "q": "Posso mudar de plano?",
            "a": "Sim, a qualquer momento."
          }
        ]
      },
      {
        "eyebrow": "Vamos começar",
        "title": "Coloque seu negócio no Guia",
        "text": "Escolhemos juntos o plano e deixamos sua página pronta.",
        "cta": {
          "label": "Quero meu negócio no Guia",
          "message": "Olá, quero colocar meu negócio na Guía de Santa Rita.",
          "link": {
            "label": "Abrir o Guia",
            "href": "https://guiadesantarita.com"
          }
        }
      }
    ]
  },
  {
    "slug": "vitrix",
    "name": "VITRIX",
    "tagline": "Sua loja online com pedidos pelo WhatsApp",
    "slides": [
      {
        "eyebrow": "Um sistema da Araújo Tech Sistemas",
        "title": "VITRIX: sua loja online com pedidos pelo WhatsApp",
        "text": "Catálogo com fotos e preços, pedidos que chegam no seu WhatsApp e um painel com caixa e estoque."
      },
      {
        "eyebrow": "Acontece no seu negócio?",
        "title": "Vender pelo WhatsApp sem organização sai caro",
        "points": [
          {
            "icon": "phone",
            "text": "Os clientes perguntam preço por preço, um por um."
          },
          {
            "icon": "file",
            "text": "Fotos e preços enviados soltos, que ficam desatualizados."
          },
          {
            "icon": "clock",
            "text": "Pedidos que se perdem no meio das mensagens."
          },
          {
            "icon": "chart",
            "text": "Não sabe direito o que vendeu nem o que tem em estoque."
          }
        ]
      },
      {
        "eyebrow": "O que é o VITRIX",
        "title": "Uma loja online para vender pela internet",
        "points": [
          {
            "icon": "store",
            "text": "Catálogo online com fotos e preços."
          },
          {
            "icon": "phone",
            "text": "O cliente escolhe os produtos e o pedido chega no seu WhatsApp."
          },
          {
            "icon": "globe",
            "text": "Um link para compartilhar no WhatsApp, Instagram e Facebook."
          }
        ]
      },
      {
        "eyebrow": "Sem comissão",
        "title": "Você paga um plano fixo, não uma porcentagem",
        "points": [
          {
            "icon": "tag",
            "text": "Sem comissão por pedido e sem limite de pedidos."
          },
          {
            "icon": "phone",
            "text": "Funciona com o WhatsApp que você já usa. Não precisa de WhatsApp Business."
          },
          {
            "icon": "check",
            "text": "O que você vende é todo seu."
          }
        ]
      },
      {
        "eyebrow": "Painel do negócio",
        "title": "Controle seu negócio pelo painel",
        "points": [
          {
            "icon": "refresh",
            "text": "Mude produtos, preços e fotos quando quiser."
          },
          {
            "icon": "chart",
            "text": "Caixa: o que entra no dia."
          },
          {
            "icon": "tag",
            "text": "Controle de estoque dos seus produtos."
          }
        ]
      },
      {
        "eyebrow": "Incluído",
        "title": "Além disso, sua página própria na Guía de Santa Rita",
        "text": "Todos os planos VITRIX incluem uma página do seu negócio no Guia, onde os moradores procuram onde comprar.",
        "points": [
          {
            "icon": "search",
            "text": "Aparece no Guia, na sua categoria."
          },
          {
            "icon": "check",
            "text": "Premium: soma o selo Recomendado."
          },
          {
            "icon": "tag",
            "text": "VIP: soma também o anúncio na capa do Guia."
          }
        ]
      },
      {
        "eyebrow": "Como funciona",
        "title": "Pronta em até 3 dias",
        "points": [
          {
            "icon": "phone",
            "text": "1. Você nos envia seus dados e a lista de produtos."
          },
          {
            "icon": "wrench",
            "text": "2. Cadastramos seus produtos e ensinamos o painel."
          },
          {
            "icon": "check",
            "text": "3. Você compartilha seu link e recebe pedidos pelo WhatsApp."
          }
        ]
      },
      {
        "eyebrow": "Investimento",
        "title": "Preço fixo, sem comissão",
        "cards": [
          {
            "title": "VITRIX",
            "price": "A partir de Gs. 150.000 / mês",
            "note": "+ instalação a partir de Gs. 350.000",
            "highlight": true,
            "items": [
              "Catálogo online com fotos e preços",
              "Pedidos pelo WhatsApp sem comissão",
              "Painel, caixa e estoque",
              "Página própria na Guía de Santa Rita"
            ]
          }
        ],
        "text": "Planos Premium e VIP com mais visibilidade no Guia. Contrato simples; pode mudar de plano quando quiser."
      },
      {
        "eyebrow": "Perguntas frequentes",
        "title": "O que costumam perguntar",
        "faq": [
          {
            "q": "Precisa entender de tecnologia?",
            "a": "Não. Nós montamos tudo, cadastramos os produtos e ensinamos o painel."
          },
          {
            "q": "Quanto tempo demora?",
            "a": "Até 3 dias depois de você enviar os produtos."
          },
          {
            "q": "Cobram comissão?",
            "a": "Não. Plano fixo, sem comissão nem limite de pedidos."
          },
          {
            "q": "Tem contrato?",
            "a": "Sim, um contrato simples com o plano, o valor e o que inclui."
          }
        ]
      },
      {
        "eyebrow": "Vamos começar",
        "title": "Sua loja online pronta esta semana",
        "text": "Montamos o catálogo com seus produtos e deixamos funcionando.",
        "cta": {
          "label": "Quero minha loja VITRIX",
          "message": "Olá, quero minha loja online VITRIX.",
          "link": {
            "label": "Ver negócios no Guia",
            "href": "https://guiadesantarita.com/negocios/"
          }
        }
      }
    ]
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
