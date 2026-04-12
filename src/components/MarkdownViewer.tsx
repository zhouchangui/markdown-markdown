import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { MarkdownFile, SelectionInfo, Annotation } from '../types';
import { Mermaid } from './Mermaid';
import { HoverableBlock } from './HoverableBlock';
import { InlineAnnotationForm } from './InlineAnnotationForm';

interface MarkdownViewerProps {
  file: MarkdownFile;
  annotations: Annotation[];
  onSaveAnnotation: (annotationId: string | undefined, note: string, selection: { text: string, info: SelectionInfo }) => void;
  onDeleteAnnotation: (annotationId: string) => void;
}

export function MarkdownViewer({ file, annotations, onSaveAnnotation, onDeleteAnnotation }: MarkdownViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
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

  const handleBlockAnnotate = (selection: { text: string, info: SelectionInfo }, target: HTMLElement) => {
    setActiveForm({
      selection,
      position: getTargetPosition(target)
    });
  };

  const handleEditAnnotation = (annotation: Annotation, target: HTMLElement) => {
    setActiveForm({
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
  }, [file.id]);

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
    p: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}><p {...props}>{children}</p></HoverableBlock>,
    h1: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}><h1 {...props}>{children}</h1></HoverableBlock>,
    h2: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}><h2 {...props}>{children}</h2></HoverableBlock>,
    h3: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}><h3 {...props}>{children}</h3></HoverableBlock>,
    ul: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}><ul {...props}>{children}</ul></HoverableBlock>,
    ol: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}><ol {...props}>{children}</ol></HoverableBlock>,
    blockquote: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}><blockquote {...props}>{children}</blockquote></HoverableBlock>,
    hr: ({node, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}><hr {...props} /></HoverableBlock>,
    table: ({node, children, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} className="overflow-x-auto"><table {...props}>{children}</table></HoverableBlock>,
    img: ({node, ...props}: any) => <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)} inline><img {...props} className="max-w-full h-auto rounded shadow-sm" /></HoverableBlock>,
    code({node, inline, className, children, ...props}: any) {
      const match = /language-(\w+)/.exec(className || '');
      const language = match ? match[1] : '';
      const isMermaid = language === 'mermaid';

      if (!inline && match) {
        return (
          <HoverableBlock node={node} fileContent={file.content} onAnnotate={handleBlockAnnotate} onEditAnnotation={handleEditAnnotation} annotation={getAnnotationForNode(node)}>
            {isMermaid ? (
              <Mermaid chart={String(children).replace(/\n$/, '')} />
            ) : (
              <SyntaxHighlighter
                style={vscDarkPlus}
                language={language}
                PreTag="div"
                className="rounded-md"
                {...props}
              >
                {String(children).replace(/\n$/, '')}
              </SyntaxHighlighter>
            )}
          </HoverableBlock>
        );
      }
      return <code className={className} {...props}>{children}</code>;
    }
  };

  return (
    <div ref={containerRef} className="flex-1 overflow-y-auto p-8 relative">
      <div className="max-w-3xl mx-auto markdown-body prose prose-slate prose-a:text-blue-600 relative">
        <ReactMarkdown 
          remarkPlugins={[remarkGfm]}
          components={components}
        >
          {file.content}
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
        />
      )}
    </div>
  );
}
