/** Filtro antes de llamar a la IA: reacciones, saludos automáticos, charla personal. */
export function shouldGenerateSuggestions(texto: string | null): boolean {
  if (!texto || !texto.trim()) return false;
  const t = texto.trim();
  if (/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F]+$/u.test(t)) {
    return false;
  }
  if (/^(👍|❤️|🔥|😊|🙏)+$/u.test(t)) return false;
  const lower = t.toLowerCase();
  const autoGreetings = [
    "gracias por contactarnos",
    "responderemos a la brevedad",
    "mensaje automático",
    "fuera de horario",
  ];
  if (autoGreetings.some((g) => lower.includes(g))) return false;
  const personalChitChat = [
    "cómo estás",
    "como estas",
    "qué tal tu día",
    "que tal tu dia",
  ];
  if (
    personalChitChat.some((p) => lower.includes(p)) &&
    !lower.includes("?") &&
    !lower.includes("servicio") &&
    !lower.includes("precio")
  ) {
    return false;
  }
  return true;
}