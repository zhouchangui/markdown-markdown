export interface SelectionInfo {
  startLine: number;
  endLine: number;
  startColumn?: number;
  endColumn?: number;
}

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

export interface ReviewSubmissionPayload {
  annotations: Annotation[];
}

export interface ReviewSubmissionResult extends ReviewSessionData {
  prompt: string;
  submittedAt: string;
}
