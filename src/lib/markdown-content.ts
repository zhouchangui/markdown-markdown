function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function stripHtmlTags(text: string): string {
  return normalizeWhitespace(text.replace(/<[^>]+>/g, ' '));
}

function extractAttribute(tag: string, attributeName: string): string | null {
  const match = tag.match(new RegExp(`${attributeName}\\s*=\\s*["']([^"']+)["']`, 'i'));
  return match?.[1] ?? null;
}

function padLines(rendered: string, targetLineCount: number): string {
  const lines = rendered.split('\n');

  while (lines.length < targetLineCount) {
    lines.push('');
  }

  return lines.slice(0, targetLineCount).join('\n');
}

function convertFrontmatterBlock(content: string): string {
  const lines = content.split(/\r?\n/);
  if (lines[0] !== '---') {
    return content;
  }

  const closingIndex = lines.findIndex((line, index) => index > 0 && line === '---');
  if (closingIndex === -1) {
    return content;
  }

  const frontmatterLines = lines.slice(0, closingIndex + 1);
  const renderedFrontmatter = frontmatterLines.map((line) => `> ${line}  `).join('\n');
  const body = lines.slice(closingIndex + 1).join('\n');

  return body.length > 0 ? `${renderedFrontmatter}\n${body}` : renderedFrontmatter;
}

function convertFigureBlock(block: string): string {
  const imgMatch = block.match(/<img\b[^>]*>/i);
  if (!imgMatch) {
    return block;
  }

  const src = extractAttribute(imgMatch[0], 'src');
  if (!src) {
    return block;
  }

  const captionMatch = block.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i);
  const caption = captionMatch ? stripHtmlTags(captionMatch[1]) : '';
  const alt = extractAttribute(imgMatch[0], 'alt') ?? caption ?? '';
  const normalizedAlt = normalizeWhitespace(alt) || 'Figure';
  const lines = [`![${normalizedAlt}](${src})`];

  if (caption) {
    lines.push('', `*${caption}*`);
  }

  return padLines(lines.join('\n'), block.split('\n').length);
}

export function normalizeRenderableMarkdown(content: string): string {
  const frontmatterRendered = convertFrontmatterBlock(content);
  return frontmatterRendered.replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi, (block) => convertFigureBlock(block));
}
