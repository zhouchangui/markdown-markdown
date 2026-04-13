export interface SelectionInfo {
  startLine: number;
  endLine: number;
  startColumn?: number;
  endColumn?: number;
}

export type BrowserMode = 'app' | 'system';

export type CloudflareMode = 'auto' | 'required' | 'off';

export type ReviewAction = 'finish_review' | 'continue_review';

export type ReviewLifecyclePhase =
  | 'idle'
  | 'running'
  | 'waiting_for_review'
  | 'submitted_finish'
  | 'submitted_continue'
  | 'awaiting_refresh'
  | 'abandoned'
  | 'completed'
  | 'failed';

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
  sessionId?: string;
  rootPath: string;
  mode: 'file' | 'directory';
  files: MarkdownFile[];
  annotations: Annotation[];
  phase?: ReviewLifecyclePhase;
  round?: number;
}

export interface ReviewSessionRuntime {
  sessionId: string;
  browserMode: BrowserMode;
  cloudflareMode: CloudflareMode;
  controlUrl: string;
  hostPid: number;
  publicUrl: string | null;
  reviewUrl: string;
  startedAt: string;
}

export interface ReviewLifecycleStatusBase {
  action?: ReviewAction;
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
  round?: number;
  updatedAt: string;
}

export type ReviewLifecycleStatus =
  | (ReviewLifecycleStatusBase & {
      phase:
        | 'idle'
        | 'running'
        | 'waiting_for_review'
        | 'submitted_finish'
        | 'submitted_continue'
        | 'awaiting_refresh'
        | 'abandoned';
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
  action?: ReviewAction;
  extraInstructions?: string;
}

export interface ReviewSubmissionResult extends ReviewSessionData {
  action: ReviewAction;
  prompt: string;
  round: number;
  submittedAt: string;
}

export interface ReviewAbandonedResult extends ReviewSessionData {
  abandonedAt: string;
  phase: 'abandoned';
  reason: string;
  round: number;
}

export type ReviewResult = ReviewSubmissionResult | ReviewAbandonedResult;

export interface ReviewSessionRecord extends ReviewSessionData {
  sessionId: string;
  phase: ReviewLifecyclePhase;
  round: number;
  createdAt: string;
  updatedAt: string;
  action?: ReviewAction;
  abandonedReason?: string | null;
  submittedAt?: string | null;
  closedAt?: string | null;
}
