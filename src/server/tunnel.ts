import { existsSync } from 'node:fs';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import path from 'node:path';

export interface CloudflaredTunnelHandle {
  process: ChildProcess | null;
  publicUrl: string;
  close: () => Promise<void>;
}

export interface LaunchCloudflaredTunnelOptions {
  executableCandidates?: string[];
  timeoutMs?: number;
  readyPath?: string;
  readyTimeoutMs?: number;
  readyIntervalMs?: number;
}

export interface WaitForReviewUrlReadyOptions {
  path?: string;
  timeoutMs?: number;
  intervalMs?: number;
}

const TUNNEL_CANDIDATES: Record<string, string[]> = {
  darwin: ['cloudflared', '/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared'],
  linux: ['cloudflared'],
  win32: ['cloudflared.exe'],
  aix: [],
  android: [],
  freebsd: [],
  haiku: [],
  illumos: [],
  netbsd: [],
  openbsd: [],
  sunos: [],
};

function commandExists(command: string): boolean {
  if (path.isAbsolute(command)) {
    return existsSync(command);
  }

  const result = spawnSync(command, ['--version'], { stdio: 'ignore' });
  return result.status === 0 || result.status === 1;
}

function pickTunnelExecutable(candidates: string[]): string | null {
  return candidates.find((candidate) => commandExists(candidate)) ?? null;
}

export function hasCloudflaredExecutable(): boolean {
  return pickTunnelExecutable(TUNNEL_CANDIDATES[process.platform] ?? []) !== null;
}

function extractPublicUrl(output: string): string | null {
  const match = output.match(/https:\/\/[^\s"'`]+\.trycloudflare\.com/);
  return match?.[0] ?? null;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

export async function waitForReviewUrlReady(
  baseUrl: string,
  options: WaitForReviewUrlReadyOptions = {},
): Promise<void> {
  const path = options.path ?? '/api/session';
  const timeoutMs = options.timeoutMs ?? 15_000;
  const intervalMs = options.intervalMs ?? 250;
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown = null;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(new URL(path, baseUrl).toString(), {
        method: 'GET',
      });

      if (response.ok) {
        return;
      }

      lastError = new Error(`Unexpected status ${response.status} from ${baseUrl}${path}`);
    } catch (error) {
      lastError = error;
    }

    await sleep(intervalMs);
  }

  const suffix = lastError instanceof Error ? ` Last error: ${lastError.message}` : '';
  throw new Error(`Timed out waiting for review URL to become ready at ${baseUrl}${path}.${suffix}`);
}

function stopProcess(childProcess: ChildProcess | null): Promise<void> {
  return new Promise((resolve) => {
    if (!childProcess?.pid) {
      resolve();
      return;
    }

    let settled = false;

    const finish = (): void => {
      if (settled) {
        return;
      }

      settled = true;
      childProcess.off('exit', finish);
      childProcess.off('close', finish);
      resolve();
    };

    if (childProcess.exitCode !== null || childProcess.signalCode !== null) {
      resolve();
      return;
    }

    childProcess.once('exit', finish);
    childProcess.once('close', finish);

    try {
      childProcess.kill('SIGTERM');
    } catch {
      finish();
      return;
    }

    const timeout = setTimeout(() => {
      if (childProcess.exitCode === null && childProcess.signalCode === null) {
        try {
          childProcess.kill('SIGKILL');
        } catch {
          // Ignore shutdown errors; the process is already on the way out.
        }
      }
    }, 2000);

    timeout.unref();
  });
}

export async function launchCloudflaredTunnel(
  localUrl: string,
  options: LaunchCloudflaredTunnelOptions = {},
): Promise<CloudflaredTunnelHandle | null> {
  const executable = options.executableCandidates
    ? pickTunnelExecutable(options.executableCandidates)
    : pickTunnelExecutable(TUNNEL_CANDIDATES[process.platform] ?? []);

  if (!executable) {
    return null;
  }

  const childProcess = spawn(
    executable,
    ['tunnel', '--url', localUrl],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  const timeoutMs = options.timeoutMs ?? 15_000;
  const bufferedOutput: string[] = [];

  const publicUrlPromise = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Timed out waiting for cloudflared to report a public URL.'));
    }, timeoutMs);

    timer.unref();

    const resolveFromChunk = (chunk: Buffer | string): void => {
      const text = chunk.toString();
      bufferedOutput.push(text);
      const publicUrl = extractPublicUrl(bufferedOutput.join(''));
      if (publicUrl) {
        clearTimeout(timer);
        resolve(publicUrl);
      }
    };

    childProcess.stdout?.on('data', resolveFromChunk);
    childProcess.stderr?.on('data', resolveFromChunk);

    childProcess.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });

    childProcess.once('close', () => {
      clearTimeout(timer);
      const publicUrl = extractPublicUrl(bufferedOutput.join(''));
      if (publicUrl) {
        resolve(publicUrl);
        return;
      }

      reject(new Error('cloudflared exited before reporting a public URL.'));
    });
  });

  try {
    const publicUrl = await publicUrlPromise;
    await waitForReviewUrlReady(publicUrl, {
      path: options.readyPath,
      timeoutMs: options.readyTimeoutMs,
      intervalMs: options.readyIntervalMs,
    });

    return {
      process: childProcess,
      publicUrl,
      close: () => stopProcess(childProcess),
    };
  } catch {
    await stopProcess(childProcess);
    return null;
  }
}
