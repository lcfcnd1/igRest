export interface SuggestRepliesInput {
  businessProfile: Record<string, unknown>;
  learningExamples: Array<{ contexto: string; resultado_final: string }>;
  conversationHistory: Array<{ direccion: string; texto: string | null }>;
  incomingText: string;
}

export interface ContentOption {
  overlayText: string;
  imagePrompt: string;
}

export interface GenerateContentInput {
  tipo: "historia" | "post";
  tema?: string;
  businessProfile: Record<string, unknown>;
  learningExamples: Array<{ tema: string | null; resultado_final: string }>;
}

const ASPECT: Record<"historia" | "post", string> = {
  historia: "9:16 vertical",
  post: "4:5 retrato",
};

export async function suggestReplies(
  input: SuggestRepliesInput,
): Promise<string[]> {
  const tone =
    (input.businessProfile.tono as string) ?? "cercano y profesional";
  const last = input.incomingText.slice(0, 80);
  return [
    `¡Hola! Gracias por escribir. Sobre "${last}"… te cuento en un momento (${tone}).`,
    `Dale, revisamos eso. ¿Podés darme un poco más de detalle para ayudarte mejor?`,
    `Perfecto. Según nuestra info, el siguiente paso sería coordinar día y horario. ¿Te sirve?`,
  ].slice(0, 3);
}

export async function generateContent(
  input: GenerateContentInput,
): Promise<ContentOption[]> {
  const tema = input.tema?.trim() || "novedades de la semana";
  const estilo =
    (input.businessProfile.estilo_visual as string) ?? "minimalista";
  const ratio = ASPECT[input.tipo];
  const base = `Imagen ${ratio}, estilo ${estilo}, fondo limpio, tipografía legible.`;
  const options: ContentOption[] = [];
  for (let i = 1; i <= 5; i++) {
    const overlay = `Opción ${i}: ${tema}`;
    options.push({
      overlayText: overlay,
      imagePrompt: `${base} Texto exacto sobre la imagen: "${overlay}". Tema: ${tema}. Variante creativa ${i}.`,
    });
  }
  return options;
}