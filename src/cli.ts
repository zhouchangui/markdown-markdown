#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { buildCompletedStatus, buildFailedStatus, buildRunningStatus, type LifecycleContext, writeJsonFile } from './lib/lifecycle.js';
import { discoverMarkdownFiles } from './server/session.js';
import { launchBrowser } from './server/browser.js';
import { hasCloudflaredExecutable, launchCloudflaredTunnel } from './server/tunnel.js';
import { startReviewRuntime } from './server/runtime.js';
import { startReviewHost } from './server/host.js';
import {
  closeSession,
  getActiveSession,
  readActiveSessionRuntime,
  readSessionResult,
  readSessionRuntime,
  writeSessionRuntime,
} from './server/session-store.js';
import type {
  BrowserMode,
  CloudflareMode,
  ReviewLifecyclePhase,
  ReviewResult,
  ReviewSessionRuntime,
} from './types.js';

export interface ParsedCliArgs {
  targetArg: string | null;
  browserMode: BrowserMode;
  cloudflareMode: CloudflareMode;
  outputPath: string | null;
  statusPath: string | null;
  helpRequested: boolean;
}

export type ReviewCommandName = 'create' | 'wait' | 'refresh' | 'close';

export type CliInvocation =
  | (ParsedCliArgs & {
      kind: 'legacy';
    })
  | (ParsedCliArgs & {
      kind: 'review';
      reviewCommand: ReviewCommandName;
    });

interface InternalReviewHostArgs {
  sessionId: string;
  rootPath: string;
  mode: 'file' | 'directory';
  staticDir: string;
  browserMode: BrowserMode;
  cloudflareMode: CloudflareMode;
  readyFile: string;
  errorFile: string;
}

interface ReviewCreateResult {
  sessionId: string;
  rootPath: string;
  mode: 'file' | 'directory';
  phase: ReviewLifecyclePhase;
  round: number;
  browserMode: BrowserMode;
  cloudflareMode: CloudflareMode;
  reviewUrl: string;
  publicUrl: string | null;
  controlUrl: string;
}

function buildCurrentCliExecArgs(): string[] {
  const cliEntry = fileURLToPath(import.meta.url);
  if (cliEntry.endsWith('.ts')) {
    return ['--import', 'tsx', cliEntry];
  }

  return [cliEntry];
}

function resolveRealpath(candidate: string): string {
  try {
    return realpathSync(candidate);
  } catch {
    return path.resolve(candidate);
  }
}

function printLegacyUsage(): void {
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
      '',
      'Async review commands:',
      '  markdown-markdown review create [options] <file-or-directory>',
      '  markdown-markdown review wait',
      '  markdown-markdown review refresh',
      '  markdown-markdown review close',
    ].join('\n'),
  );
}

function printReviewUsage(): void {
  console.error(
    [
      'Usage: markdown-markdown review <create|wait|refresh|close> [options]',
      '',
      'Commands:',
      '  create <file-or-directory>  Start an async review session and open the browser UI',
      '  wait                        Block until the active review session returns a result',
      '  refresh                     Reload files for the next review round after continue_review',
      '  close                       End the active review session and clean up the daemon',
      '',
      'Options for review create:',
      '  --browser app|system        Browser launch mode (default: app)',
      '  --cloudflare                Require a Cloudflare tunnel',
      '  --cloudflare=auto|required|off',
      '  --no-cloudflare             Force localhost only',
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

    if (parsingOptions && arg === '--status-file') {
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

export function parseCliInvocation(argv: string[]): CliInvocation {
  if (argv[0] === 'review') {
    const reviewCommand = argv[1] as ReviewCommandName | undefined;
    if (!reviewCommand || !['create', 'wait', 'refresh', 'close'].includes(reviewCommand)) {
      throw new Error(`Unknown review command: ${reviewCommand ?? '(missing)'}`);
    }

    const parsed = parseCliArgs(argv.slice(2));
    if (reviewCommand === 'create' && !parsed.targetArg && !parsed.helpRequested) {
      throw new Error('review create requires a file or directory target.');
    }

    if (reviewCommand !== 'create' && parsed.targetArg) {
      throw new Error(`review ${reviewCommand} does not accept a target path.`);
    }

    if (parsed.outputPath || parsed.statusPath) {
      throw new Error('review create/wait/refresh/close do not support --output or --status-file. Use stdout and the async commands instead.');
    }

    return {
      ...parsed,
      kind: 'review',
      reviewCommand,
    };
  }

  return {
    ...parseCliArgs(argv),
    kind: 'legacy',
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

async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    const content = await readFile(filePath, 'utf8');
    return JSON.parse(content) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }

    throw error;
  }
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function isPidAlive(pid: number | undefined): boolean {
  if (!pid || pid <= 0) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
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

async function resolveTargetContext(targetArg: string): Promise<{
  files: Awaited<ReturnType<typeof discoverMarkdownFiles>>;
  mode: 'file' | 'directory';
  targetPath: string;
}> {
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

  return { files, mode, targetPath };
}

async function ensureNoConflictingActiveSession(): Promise<void> {
  const activeSession = await getActiveSession();
  if (!activeSession) {
    return;
  }

  const runtime = await readActiveSessionRuntime();
  if (runtime && !isPidAlive(runtime.hostPid)) {
    await closeSession(activeSession.sessionId);
    return;
  }

  const location = runtime?.reviewUrl ?? runtime?.controlUrl;
  throw new Error(
    `An active review session already exists: ${activeSession.sessionId}${location ? ` (${location})` : ''}. Close it before creating a new one.`,
  );
}

async function waitForDaemonReady(
  readyFile: string,
  errorFile: string,
  childPid: number,
  timeoutMs = 20_000,
): Promise<ReviewCreateResult> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const errorPayload = await readJsonFile<{ message: string }>(errorFile);
    if (errorPayload?.message) {
      throw new Error(errorPayload.message);
    }

    const readyPayload = await readJsonFile<ReviewCreateResult>(readyFile);
    if (readyPayload) {
      return readyPayload;
    }

    if (!isPidAlive(childPid)) {
      throw new Error('Review daemon stopped before it reported a ready state.');
    }

    await sleep(100);
  }

  throw new Error('Timed out waiting for the async review daemon to start.');
}

function killProcessTree(pid: number): void {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(pid), '/t', '/f'], { stdio: 'ignore' });
    return;
  }

  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    // Ignore kill failures; close flow will fall back to clearing session state.
  }
}

async function requestControl<T>(runtime: ReviewSessionRuntime, endpoint: string): Promise<T> {
  const response = await fetch(`${runtime.controlUrl}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || `Control request failed: ${response.status}`);
  }

  return (await response.json()) as T;
}

async function runReviewSession(
  parsedArgs: ParsedCliArgs,
  targetPath: string,
  mode: 'file' | 'directory',
  files: Awaited<ReturnType<typeof discoverMarkdownFiles>>,
  staticDir: string,
): Promise<void> {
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

function parseInternalReviewHostArgs(argv: string[]): InternalReviewHostArgs {
  const values = new Map<string, string>();

  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith('--') || !value) {
      throw new Error(`Malformed internal review host arguments near: ${key ?? '(missing)'}`);
    }

    values.set(key.slice(2), value);
  }

  const mode = values.get('mode');
  const browserMode = values.get('browser');
  const cloudflareMode = values.get('cloudflare');

  if (mode !== 'file' && mode !== 'directory') {
    throw new Error(`Unsupported internal mode: ${mode ?? '(missing)'}`);
  }

  if (browserMode !== 'app' && browserMode !== 'system') {
    throw new Error(`Unsupported internal browser mode: ${browserMode ?? '(missing)'}`);
  }

  if (cloudflareMode !== 'auto' && cloudflareMode !== 'required' && cloudflareMode !== 'off') {
    throw new Error(`Unsupported internal cloudflare mode: ${cloudflareMode ?? '(missing)'}`);
  }

  const sessionId = values.get('session-id');
  const rootPath = values.get('root-path');
  const staticDir = values.get('static-dir');
  const readyFile = values.get('ready-file');
  const errorFile = values.get('error-file');

  if (!sessionId || !rootPath || !staticDir || !readyFile || !errorFile) {
    throw new Error('Missing required internal review host arguments.');
  }

  return {
    sessionId,
    rootPath,
    mode,
    staticDir,
    browserMode,
    cloudflareMode,
    readyFile,
    errorFile,
  };
}

async function writeInternalResult(filePath: string, payload: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

async function runInternalReviewHost(args: InternalReviewHostArgs): Promise<void> {
  let browser: Awaited<ReturnType<typeof launchBrowser>> | null = null;
  let tunnel: Awaited<ReturnType<typeof launchCloudflaredTunnel>> | null = null;
  let host: Awaited<ReturnType<typeof startReviewHost>> | null = null;
  let shuttingDown = false;
  let shutdownResolver: (() => void) | null = null;

  const shutdown = async (): Promise<void> => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    await browser?.close();
    await tunnel?.close();
    await host?.close();
    shutdownResolver?.();
  };

  try {
    const files = await discoverMarkdownFiles(args.rootPath);
    host = await startReviewHost({
      files,
      mode: args.mode,
      rootPath: args.rootPath,
      sessionId: args.sessionId,
      staticDir: args.staticDir,
    });

    if (args.cloudflareMode === 'required' && !hasCloudflaredExecutable()) {
      throw new Error(
        'Cloudflare tunnel was requested, but cloudflared is not installed. Install cloudflared or rerun with --no-cloudflare.',
      );
    }

    if (args.cloudflareMode !== 'off') {
      tunnel = await launchCloudflaredTunnel(host.url);

      if (args.cloudflareMode === 'required' && !tunnel) {
        throw new Error(
          'Cloudflare tunnel was requested, but cloudflared could not start. Install cloudflared or rerun with --no-cloudflare.',
        );
      }
    }

    const launchUrl = tunnel?.publicUrl ?? host.url;
    browser =
      args.browserMode === 'system'
        ? await launchBrowser(launchUrl, { executableCandidates: [] })
        : await launchBrowser(launchUrl);

    if (browser.process) {
      browser.process.once('exit', () => {
        void host?.notifyBrowserClosed();
      });
    }

    await writeSessionRuntime(host.sessionId, {
      browserMode: args.browserMode,
      cloudflareMode: args.cloudflareMode,
      controlUrl: host.url,
      hostPid: process.pid,
      publicUrl: tunnel?.publicUrl ?? null,
      reviewUrl: launchUrl,
      startedAt: new Date().toISOString(),
    });

    await writeInternalResult(args.readyFile, {
      browserMode: args.browserMode,
      cloudflareMode: args.cloudflareMode,
      controlUrl: host.url,
      mode: args.mode,
      phase: 'waiting_for_review',
      publicUrl: tunnel?.publicUrl ?? null,
      reviewUrl: launchUrl,
      rootPath: args.rootPath,
      round: 1,
      sessionId: host.sessionId,
    } satisfies ReviewCreateResult);

    host.result.then(async (result) => {
      if ('action' in result && result.action === 'finish_review') {
        await browser?.close();
      }
    }).catch(() => {
      // Errors are surfaced to control commands and stderr; keep the daemon alive for inspection.
    });

    process.once('SIGINT', () => {
      void shutdown();
    });
    process.once('SIGTERM', () => {
      void shutdown();
    });
    process.once('uncaughtException', (error) => {
      void writeInternalResult(args.errorFile, {
        message: error instanceof Error ? error.message : String(error),
      }).finally(() => shutdown());
    });

    await new Promise<void>((resolve) => {
      shutdownResolver = resolve;
    });
  } catch (error) {
    await writeInternalResult(args.errorFile, {
      message: error instanceof Error ? error.message : String(error),
    });
    await shutdown();
    throw error;
  }
}

async function runReviewCreate(
  parsed: ParsedCliArgs & {
    kind: 'review';
    reviewCommand: ReviewCommandName;
  },
): Promise<void> {
  await ensureNoConflictingActiveSession();

  const staticDir = resolveStaticDir();
  if (!staticDir) {
    throw new Error('Build output not found. Run the package build before starting the CLI.');
  }

  const { mode, targetPath } = await resolveTargetContext(parsed.targetArg ?? '');
  const tempDir = await mkdtemp(path.join(tmpdir(), 'markdown-markdown-daemon-'));
  const readyFile = path.join(tempDir, 'ready.json');
  const errorFile = path.join(tempDir, 'error.json');
  const sessionId = randomUUID();
  const child = spawn(
    process.execPath,
    [
      ...buildCurrentCliExecArgs(),
      '__internal-review-host',
      '--session-id',
      sessionId,
      '--root-path',
      targetPath,
      '--mode',
      mode,
      '--browser',
      parsed.browserMode,
      '--cloudflare',
      parsed.cloudflareMode,
      '--static-dir',
      staticDir,
      '--ready-file',
      readyFile,
      '--error-file',
      errorFile,
    ],
    {
      detached: true,
      stdio: 'ignore',
    },
  );

  child.unref();

  try {
    const ready = await waitForDaemonReady(readyFile, errorFile, child.pid ?? 0);
    process.stdout.write(`${JSON.stringify(ready, null, 2)}\n`);
  } finally {
    await rm(tempDir, { force: true, recursive: true });
  }
}

async function runReviewWait(): Promise<void> {
  const activeSession = await getActiveSession();
  if (!activeSession) {
    throw new Error('No active review session is running.');
  }

  while (true) {
    const result = await readSessionResult(activeSession.sessionId);
    if (result) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      return;
    }

    const runtime = await readSessionRuntime(activeSession.sessionId);
    if (runtime && !isPidAlive(runtime.hostPid)) {
      throw new Error('The active review daemon stopped before producing a result.');
    }

    await sleep(500);
  }
}

async function requireActiveRuntime(): Promise<{ runtime: ReviewSessionRuntime; sessionId: string }> {
  const activeSession = await getActiveSession();
  if (!activeSession) {
    throw new Error('No active review session is running.');
  }

  const runtime = await readSessionRuntime(activeSession.sessionId);
  if (!runtime) {
    throw new Error(`Runtime metadata for active review session ${activeSession.sessionId} is missing.`);
  }

  return {
    runtime,
    sessionId: activeSession.sessionId,
  };
}

async function runReviewRefresh(): Promise<void> {
  const { runtime } = await requireActiveRuntime();
  const refreshed = await requestControl<Record<string, unknown>>(runtime, '/api/control/refresh');
  process.stdout.write(`${JSON.stringify(refreshed, null, 2)}\n`);
}

async function runReviewClose(): Promise<void> {
  const activeSession = await getActiveSession();
  if (!activeSession) {
    process.stdout.write(`${JSON.stringify({ closed: false, reason: 'no_active_session' }, null, 2)}\n`);
    return;
  }

  const runtime = await readSessionRuntime(activeSession.sessionId);

  if (runtime) {
    try {
      await requestControl<Record<string, unknown>>(runtime, '/api/control/close');
    } catch {
      // Fall through to the process kill and state cleanup path.
    }

    if (isPidAlive(runtime.hostPid)) {
      killProcessTree(runtime.hostPid);
    }
  }

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const current = await getActiveSession();
    if (!current) {
      process.stdout.write(`${JSON.stringify({ closed: true, sessionId: activeSession.sessionId }, null, 2)}\n`);
      return;
    }

    await sleep(100);
  }

  await closeSession(activeSession.sessionId);
  process.stdout.write(
    `${JSON.stringify({ closed: true, forced: true, sessionId: activeSession.sessionId }, null, 2)}\n`,
  );
}

async function main(): Promise<void> {
  if (process.argv[2] === '__internal-review-host') {
    const args = parseInternalReviewHostArgs(process.argv.slice(3));
    await runInternalReviewHost(args);
    return;
  }

  let invocation: CliInvocation;

  try {
    invocation = parseCliInvocation(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    printLegacyUsage();
    process.exit(1);
  }

  if (invocation.helpRequested) {
    if (invocation.kind === 'review') {
      printReviewUsage();
    } else {
      printLegacyUsage();
    }
    process.exit(0);
  }

  if (invocation.kind === 'review') {
    switch (invocation.reviewCommand) {
      case 'create':
        await runReviewCreate(invocation);
        return;
      case 'wait':
        await runReviewWait();
        return;
      case 'refresh':
        await runReviewRefresh();
        return;
      case 'close':
        await runReviewClose();
        return;
      default:
        throw new Error(`Unsupported review command: ${String(invocation.reviewCommand)}`);
    }
  }

  if (!invocation.targetArg) {
    printLegacyUsage();
    process.exit(1);
  }

  const { files, mode, targetPath } = await resolveTargetContext(invocation.targetArg);
  const staticDir = resolveStaticDir();

  if (!staticDir) {
    throw new Error('Build output not found. Run the package build before starting the CLI.');
  }

  await runReviewSession(invocation, targetPath, mode, files, staticDir);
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
