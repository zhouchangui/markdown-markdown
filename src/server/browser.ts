import { mkdtempSync, rmSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

export interface BrowserHandle {
  process: ChildProcess | null;
  browserName: string;
  userDataDir: string | null;
  close: () => Promise<void>;
}

export interface LaunchBrowserOptions {
  executableCandidates?: string[];
  allowSystemFallback?: boolean;
}

const BROWSER_CANDIDATES: Record<string, string[]> = {
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'microsoft-edge',
  ],
  linux: [
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'microsoft-edge',
    'brave-browser',
  ],
  win32: [
    'chrome.exe',
    'msedge.exe',
    'chromium.exe',
  ],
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

function pickBrowserExecutable(): string | null {
  for (const candidate of BROWSER_CANDIDATES[process.platform] ?? []) {
    if (commandExists(candidate)) {
      return candidate;
    }
  }

  return null;
}

async function killBrowserProcess(processHandle: ChildProcess | null): Promise<void> {
  if (!processHandle?.pid) {
    return;
  }

  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(processHandle.pid), '/t', '/f'], {
      stdio: 'ignore',
    });
    return;
  }

  try {
    process.kill(-processHandle.pid, 'SIGTERM');
  } catch {
    try {
      processHandle.kill('SIGTERM');
    } catch {
      // Ignore shutdown errors; we already tried the best-effort path.
    }
  }
}

export async function launchBrowser(url: string, options: LaunchBrowserOptions = {}): Promise<BrowserHandle> {
  const executable = options.executableCandidates
    ? options.executableCandidates.find((candidate) => commandExists(candidate)) ?? null
    : pickBrowserExecutable();

  if (!executable) {
    if (options.allowSystemFallback === false) {
      throw new Error('No supported browser launcher was found on this system.');
    }

    if (process.platform === 'darwin' && commandExists('open')) {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
      return {
        process: null,
        browserName: 'system-default',
        userDataDir: null,
        close: async () => {},
      };
    }

    if (process.platform === 'win32' && commandExists('cmd')) {
      spawn('cmd', ['/c', 'start', '""', url], { stdio: 'ignore', detached: true }).unref();
      return {
        process: null,
        browserName: 'system-default',
        userDataDir: null,
        close: async () => {},
      };
    }

    if (commandExists('xdg-open')) {
      spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
      return {
        process: null,
        browserName: 'system-default',
        userDataDir: null,
        close: async () => {},
      };
    }

    throw new Error('No supported browser launcher was found on this system.');
  }

  const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'markdown-markdown-browser-'));
  const childProcess = spawn(
    executable,
    [
      `--app=${url}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--disable-extensions',
      '--disable-session-crashed-bubble',
    ],
    {
      detached: true,
      stdio: 'ignore',
    },
  );

  childProcess.unref();

  return {
    process: childProcess,
    browserName: path.basename(executable),
    userDataDir,
    close: async () => {
      await killBrowserProcess(childProcess);
      rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}
