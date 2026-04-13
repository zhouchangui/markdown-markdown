import path from 'node:path';

export interface AssetRequest {
  sourceFilePath: string;
  src: string;
  rootPath: string;
  mode: 'file' | 'directory';
}

function getAssetRoot(rootPath: string, mode: 'file' | 'directory'): string {
  return path.resolve(mode === 'directory' ? rootPath : path.dirname(rootPath));
}

function stripQueryAndHash(src: string): string {
  const [cleaned] = src.split(/[?#]/, 1);
  return cleaned.trim();
}

export function resolveAssetPath({ sourceFilePath, src, rootPath, mode }: AssetRequest): string | null {
  const cleanedSrc = stripQueryAndHash(src);

  if (!cleanedSrc) {
    return null;
  }

  const assetRoot = getAssetRoot(rootPath, mode);
  const sourceDirectory = path.dirname(sourceFilePath);
  const resolvedPath = path.resolve(sourceDirectory, cleanedSrc);
  const relativePath = path.relative(assetRoot, resolvedPath);

  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    return null;
  }

  return resolvedPath;
}
