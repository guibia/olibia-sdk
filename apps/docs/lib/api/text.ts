/** Parte un texto en frases sin cortar dentro de un tramo de código. Es la misma regla del generador. */
export function splitSentences(text: string): string[] {
  const codes: string[] = [];
  const masked = text.replace(/`[^`]*`/gu, (match) => {
    codes.push(match);
    return `\u0001${codes.length - 1}\u0002`;
  });
  return masked
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«"(\u0001*])/u)
    .map((part) => part.replace(/\u0001(\d+)\u0002/gu, (_match, index: string) => codes[Number(index)] ?? ''));
}
