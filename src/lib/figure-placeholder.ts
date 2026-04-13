function normalize(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function isFigureLabelPlaceholder(src: unknown, alt: unknown): boolean {
  const normalizedSrc = normalize(src);
  const normalizedAlt = normalize(alt);

  if (!normalizedSrc || !normalizedAlt) {
    return false;
  }

  return /(^|\/)figure-placeholder\.svg(?:[?#].*)?$/i.test(normalizedSrc) && /^Figure\s+\d+$/i.test(normalizedAlt);
}

export function getFigureLabelText(alt: unknown): string {
  const normalizedAlt = normalize(alt);
  return normalizedAlt || 'Figure';
}
