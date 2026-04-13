import type { MarkdownFile, ReviewSubmissionResult } from '../types.js';
import { startReviewHost } from './host.js';

export interface ReviewRuntimeOptions {
  rootPath: string;
  mode: 'file' | 'directory';
  files: MarkdownFile[];
  staticDir: string;
}

export interface ReviewRuntimeHandle {
  close: () => Promise<void>;
  port: number;
  result: Promise<ReviewSubmissionResult>;
  url: string;
}

export async function startReviewRuntime({
  rootPath,
  mode,
  files,
  staticDir,
}: ReviewRuntimeOptions): Promise<ReviewRuntimeHandle> {
  const host = await startReviewHost({
    files,
    mode,
    rootPath,
    staticDir,
  });

  return {
    close: host.close,
    port: host.port,
    result: host.result.then((result) => {
      if (!('action' in result)) {
        throw new Error('Review session was abandoned before submission.');
      }

      return result;
    }),
    url: host.url,
  };
}
