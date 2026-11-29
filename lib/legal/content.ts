import type { Locale } from "@/lib/i18n/config";
import { supportEmail } from "@/lib/support";

/**
 * Textos legais do TORQ AI (Termos de uso e Política de privacidade), PT e ES.
 * Base: Lei 13.709/2018 (LGPD, Brasil), Lei 8.078/1990 (CDC, Brasil),
 * Ley 7593/2025 de Protección de Datos Personales (Paraguai) e Ley 1334/1998 de Defensa del Consumidor (Paraguai).
 * IMPORTANTE: revisar com um advogado antes da publicação definitiva (ver docs/AUDITORIA.md).
 * Os dados da empresa responsável vêm das variáveis NEXT_PUBLIC_LEGAL_* (ver .env.example).
 */

export const LEGAL_UPDATED = "2026-11-27";

export interface LegalSection {
  h: string;
  p: string[]; // parágrafos; os que começam com "• " são itens de lista
}
export interface LegalDoc {
  title: string;
  intro: string;
  sections: LegalSection[];
}

export function legalCompany() {
  return {
    name: process.env.NEXT_PUBLIC_LEGAL_NAME || "Araújo Tech Sistemas (Jean Carlos Borges de Araújo)",
    id: process.env.NEXT_PUBLIC_LEGAL_ID || "8695734-1",
    address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS || "Santa Rita, Alto Paraná, Paraguay",
    email: supportEmail(),
  };
}

function companyLine(locale: Locale) {
  const c = legalCompany();
  const parts = [c.name, c.id && `RUC ${c.id}`, c.address].filter(Boolean);
  return parts.join(", ");
}

function contactLine(locale: Locale) {
  const c = legalCompany();
  if (locale === "pt")
    return c.email ? `pelo e-mail ${c.email} ou pela página de contato do site` : "pela página de contato do site";
  return c.email ? `por correo electrónico a ${c.email} o por la página de contacto del sitio` : "por la página de contacto del sitio";
}

export function termsOfUse(locale: Locale): LegalDoc {
  const co = companyLine(locale);
  const contact = contactLine(locale);
  if (locale === "es")
    return {
      title: "Términos de uso",
      intro: `Estos términos regulan el uso de TORQ AI, plataforma de asistencia técnica automotriz ofrecida por ${co} ("TORQ AI", "nosotros"). Al crear una cuenta o usar el servicio, usted acepta estos términos.`,
      sections: [
        {
          h: "1. El servicio",
          p: [
            "TORQ AI es un asistente técnico que, con inteligencia artificial, ayuda a interpretar síntomas, códigos OBD2, fotos y descripciones de vehículos, y ofrece herramientas de gestión para talleres (clientes, vehículos, órdenes de servicio, agenda e informes).",
            "Las respuestas son orientación técnica basada en la información que usted proporciona. No sustituyen la inspección presencial del vehículo por un profesional calificado, ni las instrucciones del fabricante.",
            "La decisión de realizar cualquier reparación, prueba o compra de repuestos es de quien la ejecuta. En sistemas de seguridad (frenos, dirección, suspensión, airbag, combustible, alta tensión de vehículos híbridos o eléctricos) busque siempre a un profesional.",
          ],
        },
        {
          h: "2. Inteligencia artificial",
          p: [
            "Las respuestas se generan automáticamente y pueden contener errores u omisiones. Verifique la información antes de actuar, sobre todo cuando implique seguridad o costos.",
            "Cuando faltan datos para un diagnóstico, el asistente debe pedir más información o indicar la limitación, en lugar de presentar conclusiones como seguras.",
          ],
        },
        {
          h: "3. Cuenta",
          p: [
            "Para usar TORQ AI es necesario ser mayor de 18 años y proporcionar datos verdaderos. Usted es responsable de mantener su contraseña en secreto y de las actividades realizadas en su cuenta.",
            "Puede cerrar y eliminar su cuenta en cualquier momento desde Cuenta > Sus datos.",
          ],
        },
        {
          h: "4. Planes, pagos y renovación",
          p: [
            "Los planes, límites y precios vigentes se muestran en el sitio. Los precios se expresan en dólares estadounidenses (US$) y pueden cobrarse en la moneda local equivalente según el medio de pago.",
            "El plan pago se activa cuando se confirma el pago. Los planes mensuales y anuales se renuevan por el mismo período: el cargo de renovación se genera algunos días antes del vencimiento y debe pagarse para mantener el plan.",
            "Si el pago de renovación no se confirma dentro del plazo de tolerancia informado en su cuenta, el acceso al asistente queda bloqueado. Sus datos se conservan; las funciones del plan quedan bloqueadas hasta una nueva contratación.",
            "Puede cancelar la renovación en cualquier momento en Cuenta > Suscripción y pagos. El acceso continúa hasta el final del período ya pagado y no se generan nuevos cargos.",
            "En la primera contratación de un plan, puede solicitar el reembolso integral dentro de los 7 días siguientes al pago. Se respetan además los derechos previstos en la legislación de defensa del consumidor aplicable (Ley 1334/1998 en Paraguay y Código de Defensa del Consumidor en Brasil).",
            "Los precios pueden cambiar; los cambios se avisarán con antelación y se aplican a partir de la siguiente renovación.",
          ],
        },
        {
          h: "5. Uso aceptable",
          p: [
            "No está permitido:",
            "• usar el servicio para fines ilegales o para dañar a terceros;",
            "• enviar fotos, audios o datos de otras personas sin autorización;",
            "• intentar acceder a datos de otras cuentas, eludir límites del plan o la seguridad del sistema;",
            "• usar programas automáticos para consultar el servicio o revender el acceso sin autorización.",
            "El incumplimiento puede llevar a la suspensión o al cierre de la cuenta.",
          ],
        },
        {
          h: "6. Contenido que usted envía",
          p: [
            "Las descripciones, fotos, grabaciones y datos que usted envía siguen siendo suyos. Usted nos autoriza a procesarlos únicamente para prestar el servicio (por ejemplo, analizarlos y guardarlos en su historial).",
            "Usted declara tener derecho a enviar ese contenido. Evite incluir en las fotos rostros, documentos u otros datos personales que no sean necesarios.",
          ],
        },
        {
          h: "7. Talleres y datos de sus clientes",
          p: [
            "El taller que registra clientes, vehículos y órdenes de servicio es responsable de esos datos y de contar con base legal para tratarlos (por ejemplo, la prestación del servicio contratado por su cliente). TORQ AI actúa como encargado del tratamiento, solo para almacenarlos y mostrarlos al taller.",
            "El responsable del taller decide quién integra su equipo y puede retirar el acceso en cualquier momento.",
          ],
        },
        {
          h: "8. Disponibilidad y cambios",
          p: [
            "Trabajamos para mantener el servicio disponible y seguro, pero puede haber interrupciones por mantenimiento, fallas de proveedores o causas ajenas a nosotros.",
            "Podemos mejorar, cambiar o discontinuar funciones. Los cambios relevantes se informarán con anticipación razonable.",
          ],
        },
        {
          h: "9. Responsabilidad",
          p: [
            "En la medida permitida por la ley, TORQ AI no responde por daños derivados de reparaciones, pruebas o decisiones tomadas sin la verificación de un profesional, ni por el uso del servicio en desacuerdo con estos términos.",
            "Nada en estos términos limita los derechos que la ley de protección al consumidor le garantiza.",
          ],
        },
        {
          h: "10. Propiedad intelectual",
          p: ["La marca TORQ AI, el software, el diseño y los textos del servicio pertenecen a sus titulares. El uso del servicio no transfiere ningún derecho sobre ellos."],
        },
        {
          h: "11. Ley aplicable",
          p: [
            "Estos términos se rigen por las leyes de la República del Paraguay. Los consumidores conservan los derechos y el fuero que les garantice la legislación de su país de residencia.",
          ],
        },
        {
          h: "12. Contacto",
          p: [`Dudas, solicitudes de reembolso o reclamos: ${contact}.`],
        },
      ],
    };
  return {
    title: "Termos de uso",
    intro: `Estes termos regulam o uso do TORQ AI, plataforma de assistência técnica automotiva oferecida por ${co} ("TORQ AI", "nós"). Ao criar uma conta ou usar o serviço, você concorda com estes termos.`,
    sections: [
      {
        h: "1. O serviço",
        p: [
          "O TORQ AI é um assistente técnico que, com inteligência artificial, ajuda a interpretar sintomas, códigos OBD2, fotos e descrições de veículos, e oferece ferramentas de gestão para oficinas (clientes, veículos, ordens de serviço, agenda e relatórios).",
          "As respostas são orientação técnica baseada nas informações que você fornece. Elas não substituem a inspeção presencial do veículo por um profissional qualificado nem as instruções do fabricante.",
          "A decisão de fazer qualquer reparo, teste ou compra de peças é de quem a executa. Em sistemas de segurança (freios, direção, suspensão, airbag, combustível, alta tensão de veículos híbridos ou elétricos), procure sempre um profissional.",
        ],
      },
      {
        h: "2. Inteligência artificial",
        p: [
          "As respostas são geradas automaticamente e podem conter erros ou omissões. Confira as informações antes de agir, principalmente quando envolverem segurança ou custos.",
          "Quando faltam dados para um diagnóstico, o assistente deve pedir mais informações ou indicar a limitação, em vez de apresentar conclusões como certas.",
        ],
      },
      {
        h: "3. Conta",
        p: [
          "Para usar o TORQ AI é preciso ter 18 anos ou mais e fornecer dados verdadeiros. Você é responsável por manter sua senha em sigilo e pelas atividades feitas na sua conta.",
          "Você pode encerrar e excluir sua conta a qualquer momento em Conta > Seus dados.",
        ],
      },
      {
        h: "4. Planos, pagamentos e renovação",
        p: [
          "Os planos, limites e preços vigentes são exibidos no site. Os preços são expressos em dólares americanos (US$) e podem ser cobrados no valor equivalente em moeda local, conforme o meio de pagamento.",
          "O plano pago é ativado quando o pagamento é confirmado. Planos mensais e anuais são renovados pelo mesmo período: a cobrança de renovação é gerada alguns dias antes do vencimento e precisa ser paga para manter o plano.",
          "Se o pagamento da renovação não for confirmado dentro do prazo de tolerância informado na sua conta, o acesso ao assistente fica bloqueado. Seus dados são mantidos; os recursos do plano ficam bloqueados até uma nova contratação.",
          "Você pode cancelar a renovação a qualquer momento em Conta > Assinatura e pagamentos. O acesso continua até o fim do período já pago e nenhuma nova cobrança é gerada.",
          "Na primeira contratação de um plano, você pode pedir o reembolso integral em até 7 dias após o pagamento. Também são respeitados os direitos previstos na legislação de defesa do consumidor aplicável (Código de Defesa do Consumidor, no Brasil, e Ley 1334/1998, no Paraguai).",
          "Os preços podem mudar; as mudanças serão avisadas com antecedência e valem a partir da renovação seguinte.",
        ],
      },
      {
        h: "5. Uso aceitável",
        p: [
          "Não é permitido:",
          "• usar o serviço para fins ilegais ou para prejudicar terceiros;",
          "• enviar fotos, áudios ou dados de outras pessoas sem autorização;",
          "• tentar acessar dados de outras contas, burlar limites do plano ou a segurança do sistema;",
          "• usar programas automáticos para consultar o serviço ou revender o acesso sem autorização.",
          "O descumprimento pode levar à suspensão ou ao encerramento da conta.",
        ],
      },
      {
        h: "6. Conteúdo que você envia",
        p: [
          "As descrições, fotos, gravações e dados que você envia continuam sendo seus. Você nos autoriza a processá-los apenas para prestar o serviço (por exemplo, analisá-los e guardá-los no seu histórico).",
          "Você declara ter direito de enviar esse conteúdo. Evite incluir nas fotos rostos, documentos ou outros dados pessoais que não sejam necessários.",
        ],
      },
      {
        h: "7. Oficinas e dados dos clientes delas",
        p: [
          "A oficina que cadastra clientes, veículos e ordens de serviço é a controladora desses dados e deve ter base legal para tratá-los (por exemplo, a execução do serviço contratado pelo cliente). O TORQ AI atua como operador, apenas armazenando e exibindo esses dados para a oficina.",
          "O responsável pela oficina decide quem faz parte da equipe e pode retirar o acesso a qualquer momento.",
        ],
      },
      {
        h: "8. Disponibilidade e mudanças",
        p: [
          "Trabalhamos para manter o serviço disponível e seguro, mas pode haver interrupções por manutenção, falhas de fornecedores ou causas fora do nosso controle.",
          "Podemos melhorar, alterar ou descontinuar funções. Mudanças relevantes serão informadas com antecedência razoável.",
        ],
      },
      {
        h: "9. Responsabilidade",
        p: [
          "Na medida permitida pela lei, o TORQ AI não responde por danos decorrentes de reparos, testes ou decisões tomadas sem a verificação de um profissional, nem pelo uso do serviço em desacordo com estes termos.",
          "Nada nestes termos limita os direitos que a lei de proteção ao consumidor garante a você.",
        ],
      },
      {
        h: "10. Propriedade intelectual",
        p: ["A marca TORQ AI, o software, o design e os textos do serviço pertencem aos seus titulares. O uso do serviço não transfere nenhum direito sobre eles."],
      },
      {
        h: "11. Lei aplicável",
        p: [
          "Estes termos são regidos pelas leis da República do Paraguai. Consumidores mantêm os direitos e o foro garantidos pela legislação do país onde residem.",
        ],
      },
      {
        h: "12. Contato",
        p: [`Dúvidas, pedidos de reembolso ou reclamações: ${contact}.`],
      },
    ],
  };
}

export function privacyPolicy(locale: Locale): LegalDoc {
  const co = companyLine(locale);
  const contact = contactLine(locale);
  if (locale === "es")
    return {
      title: "Política de privacidad",
      intro: `Esta política explica qué datos personales trata TORQ AI, con qué finalidad y cómo puede ejercer sus derechos. El responsable del tratamiento es ${co}. Se aplica la Ley N.º 7593/2025 de Protección de Datos Personales de Paraguay y, para usuarios en Brasil, la Ley 13.709/2018 (LGPD).`,
      sections: [
        {
          h: "1. Datos que tratamos",
          p: [
            "• Registro: nombre, correo electrónico, tipo de cuenta e idioma.",
            "• Vehículos: marca, modelo, año, motor, combustible, kilometraje y, si usted lo informa, chapa y número de chasis (VIN).",
            "• Consultas: mensajes, códigos OBD2, fichas de diagnóstico e informes generados.",
            "• Fotos y grabaciones de voz enviadas al asistente. Antes de guardar las fotos se eliminan los metadatos de ubicación (GPS) y de la cámara.",
            "• Uso: cantidad de consultas, transcripciones e informes, para aplicar los límites del plan.",
            "• Suscripción y pagos: plan, período, montos, medio y referencia del pago. No almacenamos números de tarjeta.",
            "• Taller (planes PRO y BUSINESS): datos del taller y de sus clientes, vehículos, órdenes de servicio y agenda, registrados por el propio taller.",
            "• Soporte y registros técnicos: mensajes de contacto y registros de errores necesarios para la seguridad y el funcionamiento.",
          ],
        },
        {
          h: "2. Para qué los usamos",
          p: [
            "• Prestar el servicio contratado: responder consultas, generar diagnósticos e informes, guardar su historial y gestionar su plan (ejecución del contrato).",
            "• Seguridad, prevención de abuso y mejora técnica del sistema (interés legítimo).",
            "• Cumplir obligaciones legales, como conservar registros de pagos.",
            "No vendemos sus datos ni los usamos para publicidad de terceros.",
          ],
        },
        {
          h: "3. Inteligencia artificial",
          p: [
            "Para generar respuestas, el contenido de la consulta (texto, fotos y audio) se envía al proveedor de inteligencia artificial OpenAI, a través de nuestro servidor. Las solicitudes se configuran para que el proveedor no guarde las respuestas generadas, y según sus políticas los datos enviados por API no se usan para entrenar modelos; el proveedor puede retenerlos por tiempo limitado solo para detectar abusos.",
            "La clave de acceso al proveedor permanece únicamente en nuestro servidor.",
          ],
        },
        {
          h: "4. Con quién compartimos",
          p: [
            "Solo con proveedores necesarios para operar el servicio, bajo contrato y con obligación de confidencialidad:",
            "• Supabase: base de datos, autenticación y almacenamiento privado de archivos;",
            "• OpenAI: procesamiento de las consultas por inteligencia artificial;",
            "• Vercel: alojamiento del sitio y del sistema;",
            "• el proveedor de pagos, cuando se utilice para cobrar la suscripción.",
            "También podemos compartir datos cuando lo exija la ley o una autoridad competente.",
          ],
        },
        {
          h: "5. Transferencia internacional",
          p: [
            "Estos proveedores pueden almacenar o procesar datos en servidores fuera de Paraguay y de Brasil (por ejemplo, en Estados Unidos). Elegimos proveedores con garantías contractuales y medidas de seguridad adecuadas para esas transferencias.",
          ],
        },
        {
          h: "6. Cuánto tiempo guardamos",
          p: [
            "• Fotos y grabaciones: hasta 12 meses, y luego se eliminan automáticamente. Usted puede eliminarlas antes en Cuenta > Fotos y grabaciones.",
            "• Cuenta, vehículos y conversaciones: mientras la cuenta esté activa o hasta que usted los elimine.",
            "• Registros de pagos: por el plazo exigido por la legislación fiscal y contable.",
            "• Registros técnicos de errores: hasta 90 días.",
            "Al eliminar la cuenta se borran sus datos, salvo los que la ley obligue a conservar.",
          ],
        },
        {
          h: "7. Sus derechos",
          p: [
            "Usted puede solicitar acceso, rectificación, actualización, eliminación y portabilidad de sus datos, oponerse a un tratamiento y revocar un consentimiento. En el propio sistema puede:",
            "• corregir sus datos en Cuenta;",
            "• descargar una copia de sus datos en Cuenta > Sus datos;",
            "• eliminar fotos y grabaciones, conversaciones y la cuenta completa.",
            `Para otras solicitudes, comuníquese ${contact}. Responderemos en el plazo legal. Si no está conforme, puede recurrir a la autoridad de protección de datos de su país (en Paraguay, la autoridad creada por la Ley 7593/2025; en Brasil, la ANPD).`,
          ],
        },
        {
          h: "8. Seguridad",
          p: [
            "Usamos conexión cifrada (HTTPS), control de acceso por usuario en la base de datos (cada cuenta solo ve sus propios datos), almacenamiento privado de archivos con enlaces temporales y claves secretas guardadas únicamente en el servidor. Ningún sistema es infalible: si ocurre un incidente que pueda afectarle, se lo informaremos conforme a la ley.",
          ],
        },
        {
          h: "9. Cookies",
          p: ["Usamos solo cookies esenciales: la de sesión (para mantenerlo conectado) y la de idioma. No usamos cookies de publicidad ni de seguimiento de terceros."],
        },
        {
          h: "10. Menores de edad",
          p: ["El servicio no está dirigido a menores de 18 años y no recopilamos conscientemente sus datos."],
        },
        {
          h: "11. Cambios",
          p: ["Podemos actualizar esta política. La fecha de la última actualización aparece en esta página y los cambios relevantes se informarán en el sistema o por correo."],
        },
      ],
    };
  return {
    title: "Política de privacidade",
    intro: `Esta política explica quais dados pessoais o TORQ AI trata, para quê e como você pode exercer seus direitos. O controlador dos dados é ${co}. Aplicam-se a Ley nº 7593/2025 de Protección de Datos Personales, do Paraguai, e, para usuários no Brasil, a Lei 13.709/2018 (LGPD).`,
    sections: [
      {
        h: "1. Dados que tratamos",
        p: [
          "• Cadastro: nome, e-mail, tipo de conta e idioma.",
          "• Veículos: marca, modelo, ano, motor, combustível, quilometragem e, se você informar, placa e chassi (VIN).",
          "• Consultas: mensagens, códigos OBD2, fichas de diagnóstico e relatórios gerados.",
          "• Fotos e gravações de voz enviadas ao assistente. Antes de guardar as fotos, removemos os metadados de localização (GPS) e da câmera.",
          "• Uso: quantidade de consultas, transcrições e relatórios, para aplicar os limites do plano.",
          "• Assinatura e pagamentos: plano, período, valores, meio e referência do pagamento. Não armazenamos números de cartão.",
          "• Oficina (planos PRO e BUSINESS): dados da oficina e dos clientes, veículos, ordens de serviço e agenda cadastrados pela própria oficina.",
          "• Suporte e registros técnicos: mensagens de contato e registros de erros necessários à segurança e ao funcionamento.",
        ],
      },
      {
        h: "2. Para que usamos",
        p: [
          "• Prestar o serviço contratado: responder consultas, gerar diagnósticos e relatórios, guardar seu histórico e gerenciar seu plano (execução de contrato).",
          "• Segurança, prevenção de abuso e melhoria técnica do sistema (legítimo interesse).",
          "• Cumprir obrigações legais, como manter registros de pagamentos.",
          "Não vendemos seus dados nem os usamos para publicidade de terceiros.",
        ],
      },
      {
        h: "3. Inteligência artificial",
        p: [
          "Para gerar as respostas, o conteúdo da consulta (texto, fotos e áudio) é enviado ao provedor de inteligência artificial OpenAI, por meio do nosso servidor. As requisições são configuradas para que o provedor não guarde as respostas geradas e, conforme as políticas dele, dados enviados pela API não são usados para treinar modelos; o provedor pode retê-los por tempo limitado apenas para detectar abusos.",
          "A chave de acesso ao provedor fica somente no nosso servidor.",
        ],
      },
      {
        h: "4. Com quem compartilhamos",
        p: [
          "Somente com fornecedores necessários para operar o serviço, sob contrato e com dever de confidencialidade:",
          "• Supabase: banco de dados, autenticação e armazenamento privado de arquivos;",
          "• OpenAI: processamento das consultas por inteligência artificial;",
          "• Vercel: hospedagem do site e do sistema;",
          "• o provedor de pagamentos, quando usado para cobrar a assinatura.",
          "Também podemos compartilhar dados quando exigido por lei ou por autoridade competente.",
        ],
      },
      {
        h: "5. Transferência internacional",
        p: [
          "Esses fornecedores podem armazenar ou processar dados em servidores fora do Paraguai e do Brasil (por exemplo, nos Estados Unidos). Escolhemos fornecedores com garantias contratuais e medidas de segurança adequadas para essas transferências.",
        ],
      },
      {
        h: "6. Por quanto tempo guardamos",
        p: [
          "• Fotos e gravações: até 12 meses; depois são excluídas automaticamente. Você pode excluí-las antes em Conta > Fotos e gravações.",
          "• Conta, veículos e conversas: enquanto a conta estiver ativa ou até você excluí-los.",
          "• Registros de pagamento: pelo prazo exigido pela legislação fiscal e contábil.",
          "• Registros técnicos de erros: até 90 dias.",
          "Ao excluir a conta, seus dados são apagados, exceto os que a lei obriga a manter.",
        ],
      },
      {
        h: "7. Seus direitos",
        p: [
          "Você pode pedir acesso, correção, atualização, exclusão e portabilidade dos seus dados, se opor a um tratamento e revogar um consentimento. No próprio sistema, você pode:",
          "• corrigir seus dados em Conta;",
          "• baixar uma cópia dos seus dados em Conta > Seus dados;",
          "• excluir fotos e gravações, conversas e a conta inteira.",
          `Para outros pedidos, fale conosco ${contact}. Responderemos no prazo legal. Se não ficar satisfeito, você pode procurar a autoridade de proteção de dados do seu país (no Brasil, a ANPD; no Paraguai, a autoridade criada pela Ley 7593/2025).`,
        ],
      },
      {
        h: "8. Segurança",
        p: [
          "Usamos conexão criptografada (HTTPS), controle de acesso por usuário no banco de dados (cada conta só enxerga os próprios dados), armazenamento privado de arquivos com links temporários e chaves secretas guardadas somente no servidor. Nenhum sistema é infalível: se ocorrer um incidente que possa afetar você, avisaremos conforme a lei.",
        ],
      },
      {
        h: "9. Cookies",
        p: ["Usamos apenas cookies essenciais: o de sessão (para manter você conectado) e o de idioma. Não usamos cookies de publicidade nem de rastreamento de terceiros."],
      },
      {
        h: "10. Menores de idade",
        p: ["O serviço não é destinado a menores de 18 anos e não coletamos dados deles conscientemente."],
      },
      {
        h: "11. Alterações",
        p: ["Podemos atualizar esta política. A data da última atualização aparece nesta página, e mudanças relevantes serão avisadas no sistema ou por e-mail."],
      },
    ],
  };
}
