import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import { buildReviewPrompt } from '../lib/review.js';

export interface MarkdownSource {
  id: string;
  name: string;
  absolutePath: string;
  relativePath: string;
  content: string;
  lineCount: number;
}

const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown']);
const SKIP_DIRECTORIES = new Set(['.git', 'node_modules', 'dist', 'coverage']);

function isMarkdownFile(fileName: string): boolean {
  return MARKDOWN_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

function toPosixRelativePath(filePath: string): string {
  return filePath.split(path.sep).join('/');
}

function countLines(content: string): number {
  if (content.length === 0) {
    return 0;
  }
  return content.split('\n').length;
}

async function readMarkdownSource(rootPath: string, absolutePath: string): Promise<MarkdownSource> {
  const content = await readFile(absolutePath, 'utf8');
  const relativePath = toPosixRelativePath(path.relative(rootPath, absolutePath));
  const name = path.basename(absolutePath);

  return {
    id: relativePath,
    name,
    absolutePath,
    relativePath,
    content,
    lineCount: countLines(content),
  };
}

async function walkMarkdownDirectory(rootPath: string, currentPath: string): Promise<MarkdownSource[]> {
  const entries = await readdir(currentPath, { withFileTypes: true });
  const collected: MarkdownSource[] = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (SKIP_DIRECTORIES.has(entry.name) || entry.name.startsWith('.')) {
        continue;
      }

      const nested = await walkMarkdownDirectory(rootPath, path.join(currentPath, entry.name));
      collected.push(...nested);
      continue;
    }

    if (entry.isFile() && isMarkdownFile(entry.name)) {
      collected.push(await readMarkdownSource(rootPath, path.join(currentPath, entry.name)));
    }
  }

  return collected;
}

export async function discoverMarkdownFiles(targetPath: string): Promise<MarkdownSource[]> {
  const targetStat = await stat(targetPath);

  if (targetStat.isFile()) {
    if (!isMarkdownFile(targetPath)) {
      return [];
    }

    return [await readMarkdownSource(path.dirname(targetPath), targetPath)];
  }

  const files = await walkMarkdownDirectory(targetPath, targetPath);
  return files.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
}

export { buildReviewPrompt };
