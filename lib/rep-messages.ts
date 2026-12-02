/* Mensagens que o servidor devolve em espanhol no link do vendedor, em português quando ele escolhe PT. */
const PT: Record<string, string> = {
  "El enlace no es válido o venció. Pida uno nuevo al administrador.": "O link não é válido ou venceu. Peça um novo ao administrador.",
  "Esta visita fue cancelada.": "Esta visita foi cancelada.",
  "Escriba qué se instaló y cómo quedó.": "Escreva o que foi instalado e como ficou.",
  "Escriba un resumen de cómo fue la conversación.": "Escreva um resumo de como foi a conversa.",
  "Elija la fecha y el horario del próximo contacto.": "Escolha a data e o horário do próximo contato.",
  "El próximo contacto tiene que ser en una fecha futura.": "O próximo contato tem que ser em uma data futura.",
  "Escriba el motivo del próximo contacto.": "Escreva o motivo do próximo contato.",
  "No fue posible guardar. Intente de nuevo.": "Não foi possível salvar. Tente de novo.",
  "La venta se guardó, pero no se pudo agendar la instalación. Agéndela de nuevo.": "A venda foi salva, mas não deu para agendar a instalação. Agende de novo.",
  "El resultado se guardó, pero no se pudo agendar el próximo contacto. Intente de nuevo.": "O resultado foi salvo, mas não deu para agendar o próximo contato. Tente de novo.",
  "Venta guardada. La instalación ya está en su agenda.": "Venda salva. A instalação já está na sua agenda.",
  "Guardado. El próximo contacto ya está en su agenda.": "Salvo. O próximo contato já está na sua agenda.",
  "Guardado.": "Salvo.",
  "Solo se reprograman actividades agendadas. Para un nuevo encuentro use “Agendar nuevo contacto”.": "Só dá para reagendar atividades agendadas. Para um novo encontro use “Agendar próximo contato”.",
  "Elija la nueva fecha y horario.": "Escolha a nova data e horário.",
  "La nueva fecha tiene que ser futura.": "A nova data tem que ser futura.",
  "No fue posible reprogramar.": "Não foi possível reagendar.",
  "Reprogramada.": "Reagendada.",
  "Escriba el nombre de la empresa.": "Escreva o nome da empresa.",
  "Elija la fecha y el horario.": "Escolha a data e o horário.",
  "La fecha no puede ser de días anteriores.": "A data não pode ser de dias anteriores.",
  "El link del mapa tiene que empezar con https://": "O link do mapa tem que começar com https://",
  "Visita agendada.": "Visita agendada.",
  "Visita extra registrada.": "Visita extra registrada.",
  "Escriba el nombre del cliente o negocio.": "Escreva o nome do cliente ou empresa.",
  "Describa cómo es el sistema que quiere el cliente.": "Descreva como é o sistema que o cliente quer.",
  "No se pudo guardar. Intente de nuevo.": "Não foi possível salvar. Tente de novo.",
  "Pedido enviado.": "Pedido enviado.",
  "No se pudo leer la foto. Pruebe con otra.": "Não foi possível ler a foto. Tente outra.",
  "No se pudo enviar la foto.": "Não foi possível enviar a foto.",
  "No se pudo guardar la foto.": "Não foi possível salvar a foto.",
};
export function repMsg(lang: "es" | "pt", msg?: string | null) {
  if (!msg) return msg ?? "";
  return lang === "pt" ? PT[msg] ?? msg : msg;
}
