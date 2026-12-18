export type ReplyMode = "normal" | "human_agent_only" | "blocked";

export interface ReplyPolicy {
  mode: ReplyMode;
  message?: string;
  messageTag?: "HUMAN_AGENT";
}

/** Reglas de ventana de mensajería de Meta (24 h / 7 días). */
export function getReplyPolicy(ultimoMensajeClienteEn: string | null): ReplyPolicy {
  if (!ultimoMensajeClienteEn) {
    return {
      mode: "blocked",
      message:
        "No hay un mensaje reciente del cliente. No se puede responder desde el panel.",
    };
  }
  const last = new Date(ultimoMensajeClienteEn).getTime();
  const now = Date.now();
  const hours = (now - last) / (1000 * 60 * 60);
  if (hours <= 24) {
    return { mode: "normal" };
  }
  if (hours <= 24 * 7) {
    return {
      mode: "human_agent_only",
      message:
        "Pasaron más de 24 h: solo podés enviar texto escrito por vos (etiqueta HUMAN_AGENT). Las sugerencias de IA no se envían directo.",
      messageTag: "HUMAN_AGENT",
    };
  }
  return {
    mode: "blocked",
    message:
      "Pasaron más de 7 días desde el último mensaje del cliente. Meta no permite nuevos mensajes en esta conversación.",
  };
}

export function canSendWithOrigin(
  policy: ReplyPolicy,
  origin: "sugerencia_tal_cual" | "editada" | "escrita",
): boolean {
  if (policy.mode === "blocked") return false;
  if (policy.mode === "human_agent_only" && origin === "sugerencia_tal_cual") {
    return false;
  }
  return true;
}