export interface ReviewPromptFile {
  relativePath: string;
  id?: string;
  name?: string;
  absolutePath?: string;
  content?: string;
  lineCount?: number;
}

export interface ReviewPromptAnnotation {
  filePath: string;
  annotationId?: string;
  selection: {
    startLine: number;
    endLine: number;
  };
  selectedText: string;
  note: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReviewPromptInput {
  rootPath: string;
  files: ReviewPromptFile[];
  annotations: ReviewPromptAnnotation[];
}

export function buildReviewPrompt({ rootPath, files, annotations }: ReviewPromptInput): string {
  const sections = files
    .map((file) => {
      const fileAnnotations = annotations.filter((annotation) => annotation.filePath === file.relativePath);

      if (fileAnnotations.length === 0) {
        return null;
      }

      const lines = [`## ${file.relativePath}`];

      for (const annotation of fileAnnotations) {
        lines.push(`- L${annotation.selection.startLine}-L${annotation.selection.endLine}: ${annotation.note}`);
        lines.push(`  Selected text:`);
        for (const selectedLine of annotation.selectedText.split('\n')) {
          lines.push(`  > ${selectedLine}`);
        }
      }

      return lines.join('\n');
    })
    .filter((section): section is string => Boolean(section));

  const header = [`Review notes for ${rootPath}`, '', 'Use the notes below to update the markdown files.', ''];
  return [...header, ...sections].join('\n');
}
