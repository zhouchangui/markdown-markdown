export interface SelectionInfo {
  startLine: number;
  endLine: number;
  startColumn?: number;
  endColumn?: number;
}

export type BrowserMode = 'app' | 'system';

export type CloudflareMode = 'auto' | 'required' | 'off';

export interface Annotation {
  annotationId: string;
  filePath: string;
  selection: SelectionInfo;
  selectedText: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarkdownFile {
  id: string;
  name: string;
  relativePath: string;
  absolutePath: string;
  content: string;
  lineCount: number;
}

export interface ReviewSessionData {
  rootPath: string;
  mode: 'file' | 'directory';
  files: MarkdownFile[];
  annotations: Annotation[];
}

export interface ReviewLifecycleStatusBase {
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
  updatedAt: string;
}

export type ReviewLifecycleStatus =
  | (ReviewLifecycleStatusBase & {
      phase: 'running';
    })
  | (ReviewLifecycleStatusBase & {
      annotationCount: number;
      completedAt: string;
      phase: 'completed';
      submittedAt: string;
    })
  | (ReviewLifecycleStatusBase & {
      completedAt: string;
      error: string;
      phase: 'failed';
    });

export interface ReviewSubmissionPayload {
  annotations: Annotation[];
}

export interface ReviewSubmissionResult extends ReviewSessionData {
  prompt: string;
  submittedAt: string;
}
