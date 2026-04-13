import { useState, useRef, useEffect } from 'react';
import { flushSync } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { MarkdownFile, SelectionInfo, Annotation } from '../types';
import { Mermaid } from './Mermaid';
import { HoverableBlock } from './HoverableBlock';
import { InlineAnnotationForm } from './InlineAnnotationForm';
import { buildAssetRequestUrl, isRemoteAssetSrc } from '../lib/asset-url';
import { getFigureLabelText, isFigureLabelPlaceholder } from '../lib/figure-placeholder';
import { normalizeRenderableMarkdown } from '../lib/markdown-content';
import {
  MARKDOWN_FIGURE_LABEL_CLASS_NAME,
  MARKDOWN_IMAGE_CLASS_NAME,
  MARKDOWN_IMAGE_WRAPPER_CLASS_NAME,
  MARKDOWN_VIEWER_CONTAINER_CLASS_NAME,
  MARKDOWN_VIEWER_CONTENT_CLASS_NAME,
} from '../lib/markdown-layout';
import { cn } from '../lib/utils';

interface MarkdownViewerProps {
  file: MarkdownFile;
  annotations: Annotation[];
  annotationsLocked?: boolean;
  onSaveAnnotation: (
    annotationId: string | undefined,
    note: string,
    selection: { text: string, info: SelectionInfo },
  ) => void;
  onDeleteAnnotation: (annotationId: string) => void;
}

export function MarkdownViewer({ file, annotations, annotationsLocked = false, onSaveAnnotation, onDeleteAnnotation }: MarkdownViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [activeForm, setActiveForm] = useState<{
    annotationId?: string;
    initialNote?: string;
    selection: { text: string, info: SelectionInfo };
    position: { top: number, left: number, width: number, height: number };
  } | null>(null);

  const getTargetPosition = (target: HTMLElement) => {
    if (!containerRef.current) return { top: 0, left: 0, width: 0, height: 0 };
    const containerRect = containerRef.current.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    return {
      top: targetRect.top - containerRect.top + containerRef.current.scrollTop,
      left: targetRect.left - containerRect.left,
      width: targetRect.width,
      height: targetRect.height
    };
  };

  const focusAnnotationInput = () => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    textarea.focus({ preventScroll: true });
    const end = textarea.value.length;
    textarea.setSelectionRange(end, end);
  };

  const resolveImageSrc = (src: unknown): string | undefined => {
    if (typeof src !== 'string' || src.trim().length === 0) {
      return undefined;
    }

    if (isRemoteAssetSrc(src)) {
      return src;
    }

    return buildAssetRequestUrl(file.absolutePath, src);
  };

  const openAnnotationForm = (nextForm: NonNullable<typeof activeForm>) => {
    flushSync(() => {
      setActiveForm(nextForm);
    });
    focusAnnotationInput();
  };

  const handleBlockAnnotate = (selection: { text: string, info: SelectionInfo }, target: HTMLElement) => {
    if (annotationsLocked) {
      return;
    }

    openAnnotationForm({
      selection,
      position: getTargetPosition(target)
    });
  };

  const handleEditAnnotation = (annotation: Annotation, target: HTMLElement) => {
    if (annotationsLocked) {
      return;
    }

    openAnnotationForm({
      annotationId: annotation.annotationId,
      initialNote: annotation.note,
      selection: { text: annotation.selectedText, info: annotation.selection },
      position: getTargetPosition(target)
    });
  };

  const handleSave = (note: string) => {
    if (activeForm) {
      onSaveAnnotation(activeForm.annotationId, note, activeForm.selection);
      setActiveForm(null);
    }
  };

  const handleDelete = () => {
    if (activeForm?.annotationId) {
      onDeleteAnnotation(activeForm.annotationId);
      setActiveForm(null);
    }
  };

  useEffect(() => {
    setActiveForm(null);
  }, [annotationsLocked, file.id]);

  // Close form when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (activeForm && containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveForm(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [activeForm]);

  const getAnnotationForNode = (node: any) => {
    if (!node?.position) return undefined;
    return annotations.find(a => a.selection.startLine === node.position.start.line && a.selection.endLine === node.position.end.line);
  };

  const components = {
    p: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked}><p {...props}>{children}</p></HoverableBlock>,
    h1: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked}><h1 {...props}>{children}</h1></HoverableBlock>,
    h2: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked}><h2 {...props}>{children}</h2></HoverableBlock>,
    h3: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked}><h3 {...props}>{children}</h3></HoverableBlock>,
    h4: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked}><h4 {...props}>{children}</h4></HoverableBlock>,
    h5: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked}><h5 {...props}>{children}</h5></HoverableBlock>,
    h6: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked}><h6 {...props}>{children}</h6></HoverableBlock>,
    li: ({node, children, ...props}: any) => (
      <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked} className="my-1">
        <li {...props}>{children}</li>
      </HoverableBlock>
    ),
    ul: ({children, ...props}: any) => <ul {...props} className="list-disc pl-6 my-4 space-y-1">{children}</ul>,
    ol: ({children, ...props}: any) => <ol {...props} className="list-decimal pl-6 my-4 space-y-1">{children}</ol>,
    blockquote: ({node, children, ...props}: any) => (
      <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked} className="border-l-4 border-slate-200 pl-4 italic my-4">
        <blockquote {...props}>{children}</blockquote>
      </HoverableBlock>
    ),
    hr: ({node, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked}><hr {...props} className="my-8 border-t border-slate-200" /></HoverableBlock>,
    table: ({node, children, ...props}: any) => (
      <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked} className="my-6 overflow-x-auto rounded-lg border border-slate-200">
        <table {...props} className="min-w-full divide-y divide-slate-200">{children}</table>
      </HoverableBlock>
    ),
    img: ({node, src, alt, ...props}: any) => {
      const annotation = getAnnotationForNode(node);

      if (isFigureLabelPlaceholder(src, alt)) {
        return (
          <HoverableBlock
            node={node}
            fileContent={file.content}
            onAnnotate={handleBlockAnnotate}
            onEditAnnotation={handleEditAnnotation}
            annotation={annotation}
            annotationsLocked={annotationsLocked}
          >
            <div className={MARKDOWN_FIGURE_LABEL_CLASS_NAME}>{getFigureLabelText(alt)}</div>
          </HoverableBlock>
        );
      }

      return (
        <HoverableBlock
          node={node}
          fileContent={file.content}
          onAnnotate={handleBlockAnnotate}
          onEditAnnotation={handleEditAnnotation}
          annotation={annotation}
          annotationsLocked={annotationsLocked}
          className={MARKDOWN_IMAGE_WRAPPER_CLASS_NAME}
        >
          <img {...props} alt={alt} src={resolveImageSrc(src)} className={MARKDOWN_IMAGE_CLASS_NAME} />
        </HoverableBlock>
      );
    },
    code({node, inline, className, children, ...props}: any) {
      const match = /language-(\w+)/.exec(className || '');
      const language = match ? match[1] : '';
      const isMermaid = language === 'mermaid';

      if (!inline && match) {
        return (
          <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} annotationsLocked={annotationsLocked} className="my-6">
            {isMermaid ? (
              <Mermaid chart={String(children).replace(/\n$/, '')} />
            ) : (
              <SyntaxHighlighter
                style={vscDarkPlus}
                language={language}
                PreTag="div"
                className="rounded-xl !m-0"
                {...props}
              >
                {String(children).replace(/\n$/, '')}
              </SyntaxHighlighter>
            )}
          </HoverableBlock>
        );
      }
      return <code className={cn("bg-slate-100 px-1.5 py-0.5 rounded text-sm font-mono text-slate-800", className)} {...props}>{children}</code>;
    }
  };

  const renderableContent = normalizeRenderableMarkdown(file.content);

  return (
    <div ref={containerRef} className={MARKDOWN_VIEWER_CONTAINER_CLASS_NAME}>
      <div className={MARKDOWN_VIEWER_CONTENT_CLASS_NAME}>
        <ReactMarkdown 
          remarkPlugins={[remarkGfm]}
          components={components}
        >
          {renderableContent}
        </ReactMarkdown>
      </div>

      {activeForm && (
        <InlineAnnotationForm
          selection={activeForm.selection}
          position={activeForm.position}
          initialNote={activeForm.initialNote}
          onSave={handleSave}
          onCancel={() => setActiveForm(null)}
          onDelete={activeForm.annotationId ? handleDelete : undefined}
          textareaRef={textareaRef}
        />
      )}
    </div>
  );
}
