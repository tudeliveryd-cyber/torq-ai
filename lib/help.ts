/**
 * Conteúdo do Centro de Ajuda (pt/es). Descreve apenas funções que existem no sistema;
 * ao mudar uma tela, atualize o passo correspondente aqui e no manual.
 */
export interface HelpItem {
  id: string;
  title: string;
  steps?: string[];
  text?: string;
  /** Só para contas do tipo Oficina */
  workshop?: boolean;
  /** Seção da Central de Ajuda */
  group?: HelpGroup;
}

export type HelpGroup = "records" | "diagnosis" | "reports" | "more";

export interface HelpContent {
  title: string;
  subtitle: string;
  manualTitle: string;
  manualText: string;
  manualPrint: string;
  manualPrintHint: string;
  manualMobile: string;
  manualMobileHint: string;
  tutorialsTitle: string;
  navLabel: string;
  startTitle: string;
  startText: string;
  start: HelpItem[];
  groups: Record<HelpGroup, string>;
  faqTitle: string;
  tipsTitle: string;
  supportTitle: string;
  supportText: string;
  supportWhatsapp: string;
  supportContact: string;
  dashboardCard: string;
  dashboardCardHint: string;
  accountCard: string;
  accountCardHint: string;
  tutorials: HelpItem[];
  faq: HelpItem[];
  tips: HelpItem[];
}

/** PDFs do Manual Oficial, um por idioma: cada usuário recebe o do idioma da sua conta. */
export const MANUALS = {
  es: { print: "/manual/TORQ_AI_MANUAL_OFICIAL_DE_USUARIO_ES.pdf", mobile: "/manual/TORQ_AI_MANUAL_OFICIAL_DE_USUARIO_ES_CELULAR.pdf", booklet: "/manual/TORQ_AI_MANUAL_ES_IMPRENTA_A5.pdf" },
  pt: { print: "/manual/TORQ_AI_MANUAL_OFICIAL_DO_USUARIO_PT.pdf", mobile: "/manual/TORQ_AI_MANUAL_OFICIAL_DO_USUARIO_PT_CELULAR.pdf", booklet: "/manual/TORQ_AI_MANUAL_PT_GRAFICA_A5.pdf" },
} as const;
export function manualFor(locale: string) {
  return locale === "es" ? MANUALS.es : MANUALS.pt;
}

const es: HelpContent = {
  title: "Centro de ayuda TORQ AI",
  subtitle: "Manual, tutoriales paso a paso, preguntas frecuentes y consejos de uso.",
  manualTitle: "Manual oficial de usuario",
  manualText: "Todo lo que necesita para usar TORQ AI, con capturas reales del sistema.",
  manualPrint: "Manual para imprimir",
  manualPrintHint: "PDF tamaño A4",
  manualMobile: "Manual para celular",
  manualMobileHint: "PDF para leer en la pantalla",
  tutorialsTitle: "Tutoriales paso a paso",
  faqTitle: "Preguntas frecuentes",
  tipsTitle: "Consejos para mejores diagnósticos",
  supportTitle: "Contacto de soporte",
  supportText: "Si su duda no está aquí, hable con el soporte de TORQ AI.",
  supportWhatsapp: "Hablar por WhatsApp",
  supportContact: "Página de contacto",
  dashboardCard: "Centro de ayuda",
  dashboardCardHint: "Manual, tutoriales y preguntas frecuentes.",
  accountCard: "Centro de ayuda",
  accountCardHint: "Manual de usuario, tutoriales y preguntas frecuentes.",
  navLabel: "Ir a",
  startTitle: "Cómo comenzar",
  startText: "Siga estos pasos el primer día para dejar TORQ AI listo.",
  start: [
    { id: "s1", title: "Ingrese y revise su plan", text: "En el Panel verá el plan activo y los diagnósticos del mes." },
    { id: "s2", title: "Marque sus especialidades", text: "En Cuenta > Especialidades, elija lo que atiende: motos, autos, camiones o maquinaria." },
    { id: "s3", title: "Registre su primer vehículo", text: "Vehículos > Agregar vehículo. Así el asistente ya conoce marca, modelo y motor." },
    { id: "s4", title: "Haga su primer diagnóstico", text: "Asistente: elija el vehículo, describa el síntoma con los códigos y toque Enviar." },
    { id: "s5", title: "Genere el informe PDF", text: "En la conversación, abra la ficha y toque Generar informe PDF." },
    { id: "s6", title: "Talleres: configure el taller y el equipo", text: "Taller > Configuración: datos, logo e invitaciones al equipo.", workshop: true },
    { id: "s7", title: "Instale TORQ AI en el celular", text: "Agregue el sistema a la pantalla de inicio para abrirlo como una aplicación." },
  ],
  groups: { records: "Cómo registrar clientes y vehículos", diagnosis: "Cómo realizar diagnósticos", reports: "Cómo generar informes", more: "Más tutoriales" },
  tutorials: [
    { id: "diagnostico", group: "diagnosis", title: "Hacer un diagnóstico con IA", steps: [
      "Toque Asistente (o Nueva consulta en el Panel).",
      "Elija el vehículo en el campo Vehículo, o escriba marca, modelo y año en el mensaje.",
      "Describa el síntoma, cuándo aparece, qué ya revisó y los códigos de su escáner.",
      "Toque Enviar y lea las posibles causas y las pruebas sugeridas.",
      "Responda las preguntas del asistente en la misma conversación hasta concluir.",
    ] },
    { id: "fotos-voz", group: "diagnosis", title: "Enviar fotos y dictar por voz", steps: [
      "En la conversación, toque el clip (Adjuntar fotos) y elija hasta 4 fotos por mensaje.",
      "Para dictar, toque el micrófono (Dictar por voz), hable y toque Terminar grabación.",
      "Revise el texto transcrito y toque Enviar.",
    ] },
    { id: "seguimiento", group: "diagnosis", title: "Hacer preguntas de seguimiento", steps: [
      "Siga escribiendo en la misma conversación: resultados de pruebas, mediciones o nuevas dudas.",
      "Las respuestas siguientes no cuentan como diagnóstico nuevo, hasta 20 respuestas o 24 horas.",
      "Para otro vehículo u otra falla, toque Nueva consulta.",
    ] },
    { id: "interpretar", group: "diagnosis", title: "Leer la ficha de diagnóstico", steps: [
      "Toque la barra de estado arriba de la conversación para abrir la ficha.",
      "Revise las Posibles causas: Alta, Media o Baja probabilidad.",
      "En Cómo confirmar están la prueba, el Resultado esperado y las Herramientas.",
      "Verifique siempre en el vehículo antes de cambiar piezas.",
    ] },
    { id: "informe", group: "reports", title: "Generar el informe PDF del diagnóstico", steps: [
      "Dentro de la conversación, toque la barra de estado del diagnóstico (por ejemplo, Hipótesis en análisis).",
      "En la ficha Diagnóstico, toque Generar informe PDF.",
      "En el celular, toque Abrir PDF para verlo o Guardar o enviar para compartirlo. En la computadora, el archivo se descarga solo.",
      "Los informes anteriores quedan en Vehículos, dentro de cada vehículo, en Informes generados.",
    ] },
    { id: "vehiculo", group: "records", title: "Registrar un vehículo", steps: [
      "Toque Vehículos > Agregar vehículo.",
      "Elija el Tipo de vehículo y complete marca, modelo, año, motorización, combustible, kilometraje (u horómetro) y chapa.",
      "Toque Guardar. El vehículo aparece en el campo Vehículo del asistente.",
    ] },
    { id: "historial", group: "more", title: "Encontrar diagnósticos anteriores", steps: [
      "En el Asistente, toque Historial (ícono de reloj en el celular; columna izquierda en la computadora).",
      "O abra Vehículos, elija el vehículo y vea Historial de consultas e Informes generados.",
      "En el Panel, la lista Consultas recientes muestra las últimas cinco.",
    ] },
    { id: "cliente", group: "records", title: "Registrar un cliente y su vehículo", workshop: true, steps: [
      "Toque Taller > Clientes > Nuevo cliente y complete nombre, teléfono, correo, documento y observaciones.",
      "Dentro del cliente, toque Agregar vehículo y complete los datos (chapa, marca, modelo, año).",
      "Para corregir datos, abra el cliente y toque Editar datos.",
    ] },
    { id: "os", group: "reports", title: "Abrir una orden de servicio y el presupuesto", workshop: true, steps: [
      "Toque Taller > Órdenes de servicio > Nueva orden de servicio.",
      "Elija cliente y vehículo, escriba el reclamo del cliente y guarde.",
      "Agregue ítems de mano de obra y repuestos con cantidad y valor unitario.",
      "Toque Generar presupuesto en PDF para enviarlo al cliente, o Generar OS en PDF.",
      "Actualice la Situación (Abierta, En ejecución, Esperando repuestos, Lista, Entregada).",
    ] },
    { id: "equipo", group: "more", title: "Invitar a una persona al equipo", workshop: true, steps: [
      "La persona crea su propia cuenta en TORQ AI con su correo.",
      "El responsable abre Taller > Configuración > Equipo, escribe ese correo y toca Invitar al equipo.",
      "La persona entra a TORQ AI y toca Aceptar invitación en su Panel.",
    ] },
    { id: "plan", group: "more", title: "Ver el plan y los diagnósticos usados", steps: [
      "En el Panel, el cuadro Diagnósticos del mes muestra cuántos usó, el total del plan y la fecha de renovación.",
      "En Cuenta > Suscripción y pagos están el plan actual, el vencimiento, los cobros y el historial.",
    ] },
    { id: "app", group: "more", title: "Instalar TORQ AI como aplicación", steps: [
      "Ingrese al sistema en el navegador del celular.",
      "iPhone (Safari): toque Compartir y luego Agregar a pantalla de inicio.",
      "Android (Chrome): toque el menú ⋮ y luego Instalar aplicación o Agregar a la pantalla principal.",
    ] },
  ],
  faq: [
    { id: "ingresar", title: "No puedo ingresar", text: "Revise el correo y la contraseña (el ícono del ojo muestra lo que escribió). Si aparece «Confirme su correo antes de ingresar», abra el enlace que enviamos a su correo. Si aparece «Demasiados intentos», espere unos minutos." },
    { id: "contrasena", title: "Olvidé mi contraseña", text: "En Ingresar, toque Olvidé mi contraseña, escriba su correo y toque Enviar enlace. Abra el correo y elija una nueva contraseña. Si el enlace venció, pida uno nuevo." },
    { id: "sesion", title: "Apareció «Su sesión fue cerrada»", text: "Cada cuenta queda activa en un dispositivo a la vez. Si la cuenta se abrió en otro celular o computadora, ingrese de nuevo. Si no fue usted, cambie la contraseña." },
    { id: "no-comienza", title: "El diagnóstico no comienza", text: "Verifique que su plan esté activo (Cuenta > Suscripción y pagos). Si aparece «Este tipo de vehículo no está incluido en su plan», el vehículo es de una especialidad que su plan no cubre. Si aparece «Demasiados mensajes seguidos», espere un minuto." },
    { id: "no-responde", title: "La IA no responde", text: "Revise su conexión a internet y toque Enviar de nuevo. Si aparece «El servicio de IA no respondió», intente en unos instantes. Los mensajes pueden tener hasta 4.000 caracteres." },
    { id: "pdf", title: "No puedo generar un PDF", text: "Los informes en PDF se habilitan con el plan activo. En el celular, después de generar, toque Abrir PDF o Guardar o enviar. Si aparece un error, toque Intentar de nuevo." },
    { id: "vehiculo", group: "records", title: "No puedo registrar un vehículo", text: "Complete marca, modelo, año y combustible. Si el tipo aparece como «fuera de su plan», su plan no incluye esa especialidad: vea Cuenta > Suscripción y pagos." },
    { id: "limite", title: "Alcancé mi límite de diagnósticos", text: "El seguimiento de los diagnósticos abiertos sigue habilitado y no hay cobro automático. La cuota se renueva en la fecha indicada en el Panel. Si necesita más antes, puede pedir un paquete de diagnósticos extras o cambiar de plan en Cuenta > Suscripción y pagos." },
  ],
  tips: [
    { id: "identificar", title: "Identifique bien el vehículo", text: "Marca, modelo, año, motor y kilometraje. Con el vehículo registrado, el asistente ya lo conoce." },
    { id: "sintomas", title: "Describa los síntomas con detalle", text: "Qué siente, escucha o ve el cliente: ruido, humo, testigo encendido, pérdida de potencia." },
    { id: "cuando", title: "Diga cuándo empezó", text: "Desde cuándo ocurre y si apareció después de algún servicio o golpe." },
    { id: "condiciones", title: "Explique en qué condiciones aparece", text: "En frío o caliente, en ralentí o en carga, con lluvia, en subidas, a cierta velocidad." },
    { id: "codigos", title: "Escriba los códigos tal como aparecen", text: "Ejemplos: P0301, P0171 o SPN 110 FMI 0." },
    { id: "fotos", title: "Adjunte fotos útiles", text: "Tablero, pantalla de su escáner, la pieza o la fuga. Hasta 4 fotos por mensaje." },
    { id: "pruebas", title: "Cuente lo que ya probó", text: "Piezas cambiadas, mediciones y resultados. Evita que el asistente sugiera lo mismo." },
    { id: "preguntas", title: "Haga preguntas claras", text: "Una pregunta por mensaje, en la misma conversación del vehículo." },
  ],
};

const pt: HelpContent = {
  title: "Central de ajuda TORQ AI",
  subtitle: "Manual, tutoriais passo a passo, perguntas frequentes e dicas de uso.",
  manualTitle: "Manual oficial do usuário",
  manualText: "Tudo o que você precisa para usar o TORQ AI, com telas reais do sistema.",
  manualPrint: "Manual para imprimir",
  manualPrintHint: "PDF tamanho A4",
  manualMobile: "Manual para celular",
  manualMobileHint: "PDF para ler na tela",
  tutorialsTitle: "Tutoriais passo a passo",
  faqTitle: "Perguntas frequentes",
  tipsTitle: "Dicas para diagnósticos melhores",
  supportTitle: "Contato com o suporte",
  supportText: "Se a sua dúvida não está aqui, fale com o suporte do TORQ AI.",
  supportWhatsapp: "Falar pelo WhatsApp",
  supportContact: "Página de contato",
  dashboardCard: "Central de ajuda",
  dashboardCardHint: "Manual, tutoriais e perguntas frequentes.",
  accountCard: "Central de ajuda",
  accountCardHint: "Manual do usuário, tutoriais e perguntas frequentes.",
  navLabel: "Ir para",
  startTitle: "Como começar",
  startText: "Siga estes passos no primeiro dia para deixar o TORQ AI pronto.",
  start: [
    { id: "s1", title: "Entre e confira seu plano", text: "No Painel aparecem o plano ativo e os diagnósticos do mês." },
    { id: "s2", title: "Marque suas especialidades", text: "Em Conta > Especialidades, escolha o que você atende: motos, carros, caminhões ou máquinas." },
    { id: "s3", title: "Cadastre seu primeiro veículo", text: "Veículos > Adicionar veículo. Assim o assistente já conhece marca, modelo e motor." },
    { id: "s4", title: "Faça seu primeiro diagnóstico", text: "Assistente: escolha o veículo, descreva o sintoma com os códigos e toque em Enviar." },
    { id: "s5", title: "Gere o relatório PDF", text: "Na conversa, abra a ficha e toque em Gerar relatório PDF." },
    { id: "s6", title: "Oficinas: configure a oficina e a equipe", text: "Oficina > Configurações: dados, logo e convites para a equipe.", workshop: true },
    { id: "s7", title: "Instale o TORQ AI no celular", text: "Adicione o sistema à tela de início para abrir como um aplicativo." },
  ],
  groups: { records: "Como cadastrar clientes e veículos", diagnosis: "Como fazer diagnósticos", reports: "Como gerar relatórios", more: "Mais tutoriais" },
  tutorials: [
    { id: "diagnostico", group: "diagnosis", title: "Fazer um diagnóstico com IA", steps: [
      "Toque em Assistente (ou Nova consulta no Painel).",
      "Escolha o veículo no campo Veículo, ou escreva marca, modelo e ano na mensagem.",
      "Descreva o sintoma, quando aparece, o que já verificou e os códigos do seu scanner.",
      "Toque em Enviar e leia as causas possíveis e os testes sugeridos.",
      "Responda às perguntas do assistente na mesma conversa até concluir.",
    ] },
    { id: "fotos-voz", group: "diagnosis", title: "Enviar fotos e ditar por voz", steps: [
      "Na conversa, toque no clipe (Anexar fotos) e escolha até 4 fotos por mensagem.",
      "Para ditar, toque no microfone, fale e toque em Concluir gravação.",
      "Confira o texto transcrito e toque em Enviar.",
    ] },
    { id: "seguimiento", group: "diagnosis", title: "Fazer perguntas de acompanhamento", steps: [
      "Continue escrevendo na mesma conversa: resultados de testes, medições ou novas dúvidas.",
      "As respostas seguintes não contam como diagnóstico novo, até 20 respostas ou 24 horas.",
      "Para outro veículo ou outro defeito, toque em Nova consulta.",
    ] },
    { id: "interpretar", group: "diagnosis", title: "Ler a ficha de diagnóstico", steps: [
      "Toque na barra de situação acima da conversa para abrir a ficha.",
      "Veja as causas possíveis: probabilidade Alta, Média ou Baixa.",
      "Em Como confirmar ficam o teste, o resultado esperado e as ferramentas.",
      "Confirme sempre no veículo antes de trocar peças.",
    ] },
    { id: "informe", group: "reports", title: "Gerar o relatório PDF do diagnóstico", steps: [
      "Dentro da conversa, toque na barra de situação do diagnóstico (por exemplo, Hipóteses em análise).",
      "Na ficha Diagnóstico, toque em Gerar relatório PDF.",
      "No celular, toque em Abrir PDF ou em Salvar ou enviar. No computador, o arquivo é baixado.",
      "Os relatórios anteriores ficam em Veículos, dentro de cada veículo.",
    ] },
    { id: "vehiculo", group: "records", title: "Cadastrar um veículo", steps: [
      "Toque em Veículos > Adicionar veículo.",
      "Escolha o tipo e preencha marca, modelo, ano, motorização, combustível, quilometragem (ou horímetro) e placa.",
      "Toque em Salvar. O veículo aparece no campo Veículo do assistente.",
    ] },
    { id: "historial", group: "more", title: "Encontrar diagnósticos anteriores", steps: [
      "No Assistente, toque em Histórico (ícone de relógio no celular; coluna da esquerda no computador).",
      "Ou abra Veículos, escolha o veículo e veja o histórico de consultas e os relatórios.",
      "No Painel, a lista de consultas recentes mostra as últimas cinco.",
    ] },
    { id: "cliente", group: "records", title: "Cadastrar um cliente e o veículo dele", workshop: true, steps: [
      "Toque em Oficina > Clientes > Novo cliente e preencha os dados.",
      "Dentro do cliente, toque em Adicionar veículo e preencha placa, marca, modelo e ano.",
      "Para corrigir dados, abra o cliente e toque em Editar dados.",
    ] },
    { id: "os", group: "reports", title: "Abrir uma OS e o orçamento", workshop: true, steps: [
      "Toque em Oficina > Ordens de serviço > Nova ordem de serviço.",
      "Escolha cliente e veículo, escreva a reclamação e salve.",
      "Adicione itens de mão de obra e peças com quantidade e valor unitário.",
      "Toque em Gerar orçamento em PDF para enviar ao cliente, ou Gerar OS em PDF.",
      "Atualize a situação da OS até Entregue.",
    ] },
    { id: "equipo", group: "more", title: "Convidar uma pessoa para a equipe", workshop: true, steps: [
      "A pessoa cria a própria conta no TORQ AI com o e-mail dela.",
      "O responsável abre Oficina > Configurações > Equipe, escreve esse e-mail e toca em Convidar para a equipe.",
      "A pessoa entra no TORQ AI e aceita o convite no Painel.",
    ] },
    { id: "plan", group: "more", title: "Ver o plano e os diagnósticos usados", steps: [
      "No Painel, o quadro Diagnósticos do mês mostra quantos foram usados, o total e a data de renovação.",
      "Em Conta > Assinatura e pagamentos ficam o plano, o vencimento, as cobranças e o histórico.",
    ] },
    { id: "app", group: "more", title: "Instalar o TORQ AI como aplicativo", steps: [
      "Entre no sistema pelo navegador do celular.",
      "iPhone (Safari): toque em Compartilhar e depois em Adicionar à Tela de Início.",
      "Android (Chrome): toque no menu ⋮ e depois em Instalar app ou Adicionar à tela inicial.",
    ] },
  ],
  faq: [
    { id: "ingresar", title: "Não consigo entrar", text: "Confira o e-mail e a senha (o ícone do olho mostra o que foi digitado). Se aparecer o pedido de confirmação de e-mail, abra o link que enviamos. Se aparecer «muitas tentativas», aguarde alguns minutos." },
    { id: "contrasena", title: "Esqueci minha senha", text: "Em Entrar, toque em Esqueci minha senha, escreva seu e-mail e toque em Enviar link. Abra o e-mail e escolha uma nova senha." },
    { id: "sesion", title: "Apareceu «Sua sessão foi encerrada»", text: "Cada conta fica ativa em um aparelho por vez. Se a conta foi aberta em outro aparelho, entre de novo. Se não foi você, troque a senha." },
    { id: "no-comienza", title: "O diagnóstico não começa", text: "Confira se o plano está ativo (Conta > Assinatura). Se o veículo for de uma especialidade que o plano não cobre, aparece um aviso. Se aparecer «muitas mensagens seguidas», aguarde um minuto." },
    { id: "no-responde", title: "A IA não responde", text: "Confira a internet e toque em Enviar de novo. Se o serviço de IA não responder, tente em alguns instantes. As mensagens podem ter até 4.000 caracteres." },
    { id: "pdf", title: "Não consigo gerar o PDF", text: "Os relatórios em PDF são liberados com o plano ativo. No celular, depois de gerar, toque em Abrir PDF ou Salvar ou enviar." },
    { id: "vehiculo", group: "records", title: "Não consigo cadastrar um veículo", text: "Preencha marca, modelo, ano e combustível. Se o tipo aparecer como fora do plano, o plano não inclui essa especialidade." },
    { id: "limite", title: "Cheguei ao limite de diagnósticos", text: "O acompanhamento dos diagnósticos abertos continua liberado e não há cobrança automática. A cota renova na data mostrada no Painel. Se precisar de mais antes, peça um pacote extra ou mude de plano em Conta > Assinatura." },
  ],
  tips: [
    { id: "identificar", title: "Identifique bem o veículo", text: "Marca, modelo, ano, motor e quilometragem." },
    { id: "sintomas", title: "Descreva os sintomas com detalhes", text: "Ruído, fumaça, luz acesa, perda de potência." },
    { id: "cuando", title: "Diga quando começou", text: "Desde quando acontece e se apareceu depois de algum serviço." },
    { id: "condiciones", title: "Explique em que condições aparece", text: "Frio ou quente, marcha lenta ou carga, chuva, subidas." },
    { id: "codigos", title: "Escreva os códigos como aparecem", text: "Exemplos: P0301, P0171 ou SPN 110 FMI 0." },
    { id: "fotos", title: "Anexe fotos úteis", text: "Painel, tela do seu scanner, a peça. Até 4 fotos por mensagem." },
    { id: "pruebas", title: "Conte o que já testou", text: "Peças trocadas, medições e resultados." },
    { id: "preguntas", title: "Faça perguntas claras", text: "Uma pergunta por mensagem, na mesma conversa do veículo." },
  ],
};

export function helpContent(locale: "pt" | "es"): HelpContent {
  return locale === "es" ? es : pt;
}
