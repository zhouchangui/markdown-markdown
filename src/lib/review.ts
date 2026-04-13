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
  extraInstructions?: string;
}

type PromptBlockKind = 'heading' | 'blockquote' | 'list item' | 'table' | 'code block' | 'image' | 'separator' | 'paragraph';

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function escapeForQuotes(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function truncateMiddle(text: string, maxLength: number): string {
  const compact = normalizeWhitespace(text);

  if (compact.length <= maxLength) {
    return compact;
  }

  const headLength = Math.max(18, Math.floor(maxLength * 0.6));
  const tailLength = Math.max(10, maxLength - headLength - 1);
  return `${compact.slice(0, headLength).trimEnd()}…${compact.slice(-tailLength).trimStart()}`;
}

function getMeaningfulLines(selectedText: string): string[] {
  return selectedText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function classifySelectedText(selectedText: string): PromptBlockKind {
  const lines = getMeaningfulLines(selectedText);
  const firstLine = lines[0] ?? '';

  if (/^```/.test(firstLine)) {
    return 'code block';
  }

  if (/^!\[[^\]]*\]\(/.test(firstLine)) {
    return 'image';
  }

  if (/^#{1,6}\s/.test(firstLine)) {
    return 'heading';
  }

  if (/^>\s?/.test(firstLine)) {
    return 'blockquote';
  }

  if (/^([-*+]\s|\d+[.)]\s)/.test(firstLine)) {
    return 'list item';
  }

  if (/^\s*[-*_]{3,}\s*$/.test(firstLine)) {
    return 'separator';
  }

  if (lines.length >= 2 && lines.every((line) => line.includes('|'))) {
    return 'table';
  }

  return 'paragraph';
}

function formatSnippet(selectedText: string, kind: PromptBlockKind): string {
  const lines = getMeaningfulLines(selectedText);

  if (lines.length === 0) {
    return '';
  }

  if (kind === 'image') {
    const altMatch = lines[0].match(/!\[([^\]]*)\]/);
    if (altMatch?.[1]) {
      return `image alt: "${escapeForQuotes(truncateMiddle(altMatch[1], 48))}"`;
    }
    return truncateMiddle(lines[0], 48);
  }

  if (kind === 'separator') {
    return truncateMiddle(lines[0], 24);
  }

  if (kind === 'code block') {
    const bodyLines = lines.filter((line) => !/^```/.test(line));
    const firstLine = bodyLines[0] ?? lines[0];
    const lastLine = bodyLines[bodyLines.length - 1] ?? firstLine;

    if (bodyLines.length <= 1 || firstLine === lastLine) {
      return truncateMiddle(firstLine, 44);
    }

    return `${truncateMiddle(firstLine, 34)} … ${truncateMiddle(lastLine, 34)}`;
  }

  if (kind === 'table') {
    const firstRow = lines[0];
    const lastRow = lines[lines.length - 1];

    if (firstRow === lastRow) {
      return truncateMiddle(firstRow, 48);
    }

    return `${truncateMiddle(firstRow, 34)} … ${truncateMiddle(lastRow, 34)}`;
  }

  if (kind === 'heading' || kind === 'blockquote' || kind === 'list item') {
    const firstLine = lines[0];
    const lastLine = lines[lines.length - 1];

    if (firstLine === lastLine) {
      return truncateMiddle(firstLine, 46);
    }

    return `${truncateMiddle(firstLine, 34)} … ${truncateMiddle(lastLine, 34)}`;
  }

  const firstLine = lines[0];
  const lastLine = lines[lines.length - 1];

  if (firstLine === lastLine) {
    return truncateMiddle(firstLine, 48);
  }

  return `${truncateMiddle(firstLine, 34)} … ${truncateMiddle(lastLine, 34)}`;
}

export function buildReviewPrompt({ rootPath, files, annotations, extraInstructions }: ReviewPromptInput): string {
  const sections = files
    .map((file) => {
      const fileAnnotations = annotations.filter((annotation) => annotation.filePath === file.relativePath);

      if (fileAnnotations.length === 0) {
        return null;
      }

      const lines = [`## ${file.relativePath} (${fileAnnotations.length} notes)`];

      for (const annotation of fileAnnotations) {
        const kind = classifySelectedText(annotation.selectedText);
        const snippet = formatSnippet(annotation.selectedText, kind);
        const note = annotation.note.trim();
        const detail = snippet ? ` · anchor: "${escapeForQuotes(snippet)}"` : '';

        lines.push(
          `- L${annotation.selection.startLine}-L${annotation.selection.endLine} · ${kind}${detail} -> ${note}`,
        );
      }

      return lines.join('\n');
    })
    .filter((section): section is string => Boolean(section));

  const header = [
    `Review notes for ${rootPath}`,
    '',
    'Use the file path, line range, and short anchor text to update the markdown files. Keep edits surgical.',
    '',
  ];

  const extraInstructionsBlock = extraInstructions?.trim();
  const promptParts = [...header];

  if (extraInstructionsBlock) {
    promptParts.push('Additional instructions for the reviewer:', extraInstructionsBlock, '');
  }

  if (sections.length === 0) {
    return [...promptParts, 'No annotations were submitted.'].join('\n');
  }

  return [...promptParts, ...sections].join('\n');
}
