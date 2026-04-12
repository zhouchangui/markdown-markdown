#!/usr/bin/env node
import { existsSync, realpathSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildCompletedStatus, buildFailedStatus, buildRunningStatus, type LifecycleContext, writeJsonFile } from './lib/lifecycle.js';
import { discoverMarkdownFiles } from './server/session.js';
import { launchBrowser } from './server/browser.js';
import { hasCloudflaredExecutable, launchCloudflaredTunnel } from './server/tunnel.js';
import { startReviewRuntime } from './server/runtime.js';
import type { BrowserMode, CloudflareMode } from './types.js';

export interface ParsedCliArgs {
  targetArg: string | null;
  browserMode: BrowserMode;
  cloudflareMode: CloudflareMode;
  outputPath: string | null;
  statusPath: string | null;
  helpRequested: boolean;
}

function resolveRealpath(candidate: string): string {
  try {
    return realpathSync(candidate);
  } catch {
    return path.resolve(candidate);
  }
}

function printUsage(): void {
  console.error(
    [
      'Usage: markdown-markdown [options] <file-or-directory>',
      '',
      'Options:',
      '  --browser app|system        Browser launch mode (default: app)',
      '  --cloudflare                Require a Cloudflare tunnel',
      '  --cloudflare=auto|required|off',
      '  --no-cloudflare             Force localhost only',
      '  --output <file>             Write the final review JSON to a file',
      '  --status-file <file>        Write running/completed status updates to a file',
    ].join('\n'),
  );
}

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  let browserMode: BrowserMode = 'app';
  let cloudflareMode: CloudflareMode = 'auto';
  let outputPath: string | null = null;
  let statusPath: string | null = null;
  let targetArg: string | null = null;
  let parsingOptions = true;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (parsingOptions && arg === '--') {
      parsingOptions = false;
      continue;
    }

    if (parsingOptions && (arg === '--help' || arg === '-h')) {
      return {
        targetArg: null,
        browserMode,
        cloudflareMode,
        outputPath,
        statusPath,
        helpRequested: true,
      };
    }

    if (parsingOptions && (arg === '--system-browser' || arg === '--browser=system')) {
      browserMode = 'system';
      continue;
    }

    if (parsingOptions && (arg === '--app-browser' || arg === '--browser=app')) {
      browserMode = 'app';
      continue;
    }

    if (parsingOptions && arg === '--cloudflare') {
      cloudflareMode = 'required';
      continue;
    }

    if (parsingOptions && arg === '--no-cloudflare') {
      cloudflareMode = 'off';
      continue;
    }

    if (parsingOptions && arg.startsWith('--cloudflare=')) {
      const mode = arg.slice('--cloudflare='.length);
      if (mode !== 'auto' && mode !== 'required' && mode !== 'off') {
        throw new Error(`Unsupported cloudflare mode: ${mode}`);
      }

      cloudflareMode = mode;
      continue;
    }

    if (parsingOptions && (arg === '--output' || arg === '--output-file')) {
      const nextValue = argv[index + 1];
      if (!nextValue) {
        throw new Error(`Missing value for ${arg}.`);
      }

      outputPath = nextValue;
      index += 1;
      continue;
    }

    if (parsingOptions && (arg.startsWith('--output=') || arg.startsWith('--output-file='))) {
      const value = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : '';
      if (!value) {
        throw new Error(`Missing value for ${arg}.`);
      }

      outputPath = value;
      continue;
    }

    if (parsingOptions && (arg === '--status-file')) {
      const nextValue = argv[index + 1];
      if (!nextValue) {
        throw new Error(`Missing value for ${arg}.`);
      }

      statusPath = nextValue;
      index += 1;
      continue;
    }

    if (parsingOptions && arg.startsWith('--status-file=')) {
      const value = arg.slice('--status-file='.length);
      if (!value) {
        throw new Error(`Missing value for ${arg}.`);
      }

      statusPath = value;
      continue;
    }

    if (parsingOptions && arg === '--browser') {
      const browserValue = argv[index + 1];
      if (!browserValue) {
        throw new Error('Missing value for --browser.');
      }

      if (browserValue !== 'app' && browserValue !== 'system') {
        throw new Error(`Unsupported browser mode: ${browserValue}`);
      }

      browserMode = browserValue;
      index += 1;
      continue;
    }

    if (parsingOptions && arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    }

    if (targetArg === null) {
      targetArg = arg;
      continue;
    }

    throw new Error(`Unexpected argument: ${arg}`);
  }

  return {
    targetArg,
    browserMode,
    cloudflareMode,
    outputPath,
    statusPath,
    helpRequested: false,
  };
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

async function writeLifecycleArtifact(filePath: string | null, value: unknown, label: string): Promise<void> {
  if (!filePath) {
    return;
  }

  try {
    await writeJsonFile(filePath, value);
  } catch (error) {
    console.error(
      `Failed to write ${label} at ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function runReviewSession(parsedArgs: ParsedCliArgs, targetPath: string, mode: 'file' | 'directory', files: Awaited<ReturnType<typeof discoverMarkdownFiles>>, staticDir: string): Promise<void> {
  const resolvedOutputPath = parsedArgs.outputPath ? path.resolve(process.cwd(), parsedArgs.outputPath) : null;
  const resolvedStatusPath = parsedArgs.statusPath ? path.resolve(process.cwd(), parsedArgs.statusPath) : null;
  const sessionId = randomUUID();
  const startedAt = new Date().toISOString();

  const runtime = await startReviewRuntime({
    rootPath: targetPath,
    mode,
    files,
    staticDir,
  });

  let browser: Awaited<ReturnType<typeof launchBrowser>> | null = null;
  let tunnel: Awaited<ReturnType<typeof launchCloudflaredTunnel>> | null = null;

  const shutdown = async (): Promise<void> => {
    await browser?.close();
    await tunnel?.close();
    await runtime.close();
  };

  const lifecycleContext: LifecycleContext = {
    sessionId,
    rootPath: targetPath,
    mode,
    browserMode: parsedArgs.browserMode,
    cloudflareMode: parsedArgs.cloudflareMode,
    reviewUrl: runtime.url,
    publicUrl: null,
    outputPath: resolvedOutputPath,
    statusPath: resolvedStatusPath,
    startedAt,
  };

  const handleSignal = async (): Promise<never> => {
    await shutdown();
    process.exit(130);
  };

  const onSigint = (): void => {
    void handleSignal();
  };

  const onSigterm = (): void => {
    void handleSignal();
  };

  process.once('SIGINT', onSigint);
  process.once('SIGTERM', onSigterm);

  try {
    if (resolvedOutputPath) {
      console.error(`Writing final review JSON to: ${resolvedOutputPath}`);
    }

    if (resolvedStatusPath) {
      console.error(`Writing lifecycle status to: ${resolvedStatusPath}`);
    }

    if (parsedArgs.cloudflareMode === 'required' && !hasCloudflaredExecutable()) {
      throw new Error(
        'Cloudflare tunnel was requested, but cloudflared is not installed. Install cloudflared or rerun with --no-cloudflare.',
      );
    }

    if (parsedArgs.cloudflareMode !== 'off') {
      tunnel = await launchCloudflaredTunnel(runtime.url);

      if (parsedArgs.cloudflareMode === 'required' && !tunnel) {
        throw new Error(
          'Cloudflare tunnel was requested, but cloudflared could not start. Install cloudflared or rerun with --no-cloudflare.',
        );
      }
    }

    const launchUrl = tunnel?.publicUrl ?? runtime.url;
    lifecycleContext.reviewUrl = launchUrl;
    lifecycleContext.publicUrl = tunnel?.publicUrl ?? null;

    if (tunnel) {
      console.error(`Cloudflare tunnel active: ${tunnel.publicUrl}`);
    } else if (parsedArgs.cloudflareMode === 'off') {
      console.error(`Cloudflare disabled; using local review URL: ${runtime.url}`);
    } else {
      console.error(`Using local review URL: ${runtime.url}`);
    }

    browser =
      parsedArgs.browserMode === 'system'
        ? await launchBrowser(launchUrl, { executableCandidates: [] })
        : await launchBrowser(launchUrl);

    await writeLifecycleArtifact(resolvedStatusPath, buildRunningStatus(lifecycleContext), 'status file');

    const result = await runtime.result;
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

    await writeLifecycleArtifact(resolvedOutputPath, result, 'output file');
    await writeLifecycleArtifact(
      resolvedStatusPath,
      buildCompletedStatus(lifecycleContext, result.submittedAt, result.annotations.length),
      'status file',
    );
  } catch (error) {
    await writeLifecycleArtifact(
      resolvedStatusPath,
      buildFailedStatus(lifecycleContext, error instanceof Error ? error.message : String(error)),
      'status file',
    );
    throw error;
  } finally {
    process.off('SIGINT', onSigint);
    process.off('SIGTERM', onSigterm);
    await shutdown();
  }
}

async function main(): Promise<void> {
  let parsedArgs: ParsedCliArgs;

  try {
    parsedArgs = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    printUsage();
    process.exit(1);
  }

  if (parsedArgs.helpRequested) {
    printUsage();
    process.exit(0);
  }

  if (!parsedArgs.targetArg) {
    printUsage();
    process.exit(1);
  }

  const targetPath = path.resolve(process.cwd(), parsedArgs.targetArg);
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

  await runReviewSession(parsedArgs, targetPath, mode, files, staticDir);
}

export function isDirectExecutionEntry(argv1: string | undefined, moduleUrl: string): boolean {
  if (!argv1) {
    return false;
  }

  const entryPath = resolveRealpath(argv1);
  const modulePath = resolveRealpath(fileURLToPath(moduleUrl));

  return entryPath === modulePath;
}

const isDirectExecution = isDirectExecutionEntry(process.argv[1], import.meta.url);

if (isDirectExecution) {
  void main().catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
