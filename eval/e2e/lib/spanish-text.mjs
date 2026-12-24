const SPANISH = /[¿¡ñáéíóú]|(?<!\p{L})(?:el|la|los|las|del|de|que|en|un|una|con|por|para|al|lo|se|tu|tus|es|son|hay|está|sin|más|y|o)(?!\p{L})/giu;
const ENGLISH = /(?<!\p{L})(?:the|of|and|to|is|are|was|were|with|for|from|your|you|this|that|it|has|have|nothing|not|be|on|by|an|or)(?!\p{L})/giu;
const count = (text, words) => (String(text ?? "").match(words) ?? []).length;
export const inSpanish = (text) => count(text, SPANISH) > count(text, ENGLISH);
export const inEnglish = (text) => count(text, ENGLISH) > count(text, SPANISH);
