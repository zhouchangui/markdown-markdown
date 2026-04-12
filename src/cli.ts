#!/usr/bin/env node
import { stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { discoverMarkdownFiles } from './server/session.js';
import { launchBrowser } from './server/browser.js';
import { startReviewRuntime } from './server/runtime.js';

function printUsage(): void {
  console.error('Usage: markdown-markdown <file-or-directory>');
}

function resolveStaticDir(): string | null {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(scriptDir, 'web'),
    path.join(scriptDir, '..', 'dist', 'web'),
    path.resolve(process.cwd(), 'dist', 'web'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

async function main(): Promise<void> {
  const targetArg = process.argv[2];

  if (!targetArg || targetArg === '--help' || targetArg === '-h') {
    printUsage();
    process.exit(targetArg ? 0 : 1);
  }

  const targetPath = path.resolve(process.cwd(), targetArg);
  const targetStats = await stat(targetPath).catch(() => null);

  if (!targetStats) {
    throw new Error(`Target path does not exist: ${targetPath}`);
  }

  const mode = targetStats.isFile() ? 'file' : 'directory';
  const files = await discoverMarkdownFiles(targetPath);

  if (files.length === 0) {
    throw new Error(`No markdown files found under: ${targetPath}`);
  }

  const staticDir = resolveStaticDir();

  if (!staticDir) {
    throw new Error('Build output not found. Run the package build before starting the CLI.');
  }

  const runtime = await startReviewRuntime({
    rootPath: targetPath,
    mode,
    files,
    staticDir,
  });
  const browser = await launchBrowser(runtime.url);

  const shutdown = async (): Promise<void> => {
    await browser.close();
    await runtime.close();
  };

  const handleSignal = async (): Promise<never> => {
    await shutdown();
    process.exit(130);
  };

  process.once('SIGINT', () => {
    void handleSignal();
  });
  process.once('SIGTERM', () => {
    void handleSignal();
  });

  try {
    const result = await runtime.result;
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    await shutdown();
  }
}

void main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
