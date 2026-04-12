import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { BrowserMode, CloudflareMode, ReviewLifecycleStatus, ReviewLifecycleStatusBase } from '../types.js';

export interface LifecycleContext {
  sessionId: string;
  rootPath: string;
  mode: 'file' | 'directory';
  browserMode: BrowserMode;
  cloudflareMode: CloudflareMode;
  reviewUrl: string;
  publicUrl: string | null;
  outputPath: string | null;
  statusPath: string | null;
  startedAt: string;
}

export async function writeJsonFile(filePath: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function buildBaseStatus(context: LifecycleContext, updatedAt: string): ReviewLifecycleStatusBase {
  return {
    sessionId: context.sessionId,
    rootPath: context.rootPath,
    mode: context.mode,
    browserMode: context.browserMode,
    cloudflareMode: context.cloudflareMode,
    reviewUrl: context.reviewUrl,
    publicUrl: context.publicUrl,
    outputPath: context.outputPath,
    statusPath: context.statusPath,
    startedAt: context.startedAt,
    updatedAt,
  };
}

export function buildRunningStatus(context: LifecycleContext): ReviewLifecycleStatus {
  const updatedAt = new Date().toISOString();

  return {
    ...buildBaseStatus(context, updatedAt),
    phase: 'running',
  };
}

export function buildCompletedStatus(
  context: LifecycleContext,
  submittedAt: string,
  annotationCount: number,
): ReviewLifecycleStatus {
  const completedAt = new Date().toISOString();

  return {
    ...buildBaseStatus(context, completedAt),
    annotationCount,
    completedAt,
    phase: 'completed',
    submittedAt,
  };
}

export function buildFailedStatus(context: LifecycleContext, error: string): ReviewLifecycleStatus {
  const completedAt = new Date().toISOString();

  return {
    ...buildBaseStatus(context, completedAt),
    completedAt,
    error,
    phase: 'failed',
  };
}
