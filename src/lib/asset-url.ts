export function isRemoteAssetSrc(src: string): boolean {
  const trimmed = src.trim();

  return (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    /^\/\//.test(trimmed) ||
    /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
  );
}

export function buildAssetRequestUrl(sourceFilePath: string, src: string): string {
  const params = new URLSearchParams({
    source: sourceFilePath,
    src,
  });

  return `/api/assets?${params.toString()}`;
}
