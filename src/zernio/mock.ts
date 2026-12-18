export interface SendMessageParams {
  conversationId: string;
  text: string;
  idempotencyKey: string;
  messageTag?: "HUMAN_AGENT";
}

export interface SendMessageResult {
  messageId: string;
  simulated: true;
}

/** Mock de la API de mensajes de Zernio (sin red). */
export async function sendInstagramMessage(
  _apiKey: string,
  params: SendMessageParams,
): Promise<SendMessageResult> {
  console.log("[zernio-mock] send", {
    conversationId: params.conversationId,
    idempotencyKey: params.idempotencyKey,
    messageTag: params.messageTag,
    textLength: params.text.length,
  });
  return {
    messageId: `z_mock_${params.idempotencyKey.slice(0, 12)}`,
    simulated: true,
  };
}