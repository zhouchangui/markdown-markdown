import React, { useState } from 'react';
import { MessageSquarePlus, MessageSquareText } from 'lucide-react';
import { cn } from '../lib/utils';
import { SelectionInfo, Annotation } from '../types';

interface HoverableBlockProps {
  children: React.ReactNode;
  node?: any;
  fileContent: string;
  annotation?: Annotation;
  annotationsLocked?: boolean;
  onAnnotate: (selection: { text: string, info: SelectionInfo }, target: HTMLElement) => void;
  onEditAnnotation: (annotation: Annotation, target: HTMLElement) => void;
  className?: string;
  inline?: boolean;
}

export function HoverableBlock({ 
  children, 
  node, 
  fileContent, 
  annotation,
  annotationsLocked = false,
  onAnnotate, 
  onEditAnnotation,
  className,
  inline = false
}: HoverableBlockProps) {
  const [isHovered, setIsHovered] = useState(false);
  const annotationTitle = annotation ? annotation.note : '';

  const getSelectionData = (currentTarget: HTMLElement) => {
    let selectedText = '';
    let startLine = 1;
    let endLine = 1;

    if (node?.position) {
      startLine = node.position.start.line;
      endLine = node.position.end.line;
      const lines = fileContent.split('\n');
      selectedText = lines.slice(startLine - 1, endLine).join('\n');
    } else {
      selectedText = currentTarget.innerText || '';
    }
    return { text: selectedText, info: { startLine, endLine } };
  };

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (annotationsLocked) {
      return;
    }

    e.stopPropagation();
    e.preventDefault();
    if (annotation) {
      onEditAnnotation(annotation, e.currentTarget);
    } else {
      onAnnotate(getSelectionData(e.currentTarget), e.currentTarget);
    }
  };

  const Wrapper = inline ? 'span' : 'div';

  return (
    <Wrapper 
      className={cn(
        "relative group transition-all duration-200 rounded-md outline-none",
        (isHovered || annotation) && !annotationsLocked && "ring-2 cursor-pointer shadow-sm z-10",
        annotation ? "ring-yellow-400 bg-yellow-50/20" : isHovered ? "ring-blue-400 bg-blue-50/40" : "",
        inline ? "inline-block" : "block",
        className
      )}
      onMouseEnter={(e: React.MouseEvent) => {
        e.stopPropagation();
        if (!annotationsLocked) {
          setIsHovered(true);
        }
      }}
      onMouseLeave={(e: React.MouseEvent) => {
        e.stopPropagation();
        setIsHovered(false);
      }}
      onClick={annotationsLocked ? undefined : handleClick}
    >
      {children}
      {annotation && !annotationsLocked ? (
        <span 
          className="absolute -top-3 -right-3 z-20 bg-yellow-500 text-white p-1.5 rounded-full shadow-md flex items-center justify-center hover:scale-110 transition-transform" 
          title={annotationTitle}
        >
          <MessageSquareText className="w-4 h-4" />
        </span>
      ) : null}
      {!annotation && !annotationsLocked ? (
        <span className={cn(
          "absolute -top-3 -right-3 z-20 bg-blue-600 text-white p-1.5 rounded-full shadow-md transition-all flex items-center justify-center",
          isHovered ? "opacity-100 scale-100" : "opacity-0 scale-75 md:opacity-0",
          "md:group-hover:opacity-100 md:group-hover:scale-100"
        )}>
          <MessageSquarePlus className="w-4 h-4" />
        </span>
      ) : null}
      {annotation && annotationsLocked ? (
        <span 
          className="absolute -top-3 -right-3 z-20 bg-yellow-500 text-white p-1.5 rounded-full shadow-md flex items-center justify-center"
          title={annotationTitle}
        >
          <MessageSquareText className="w-4 h-4" />
        </span>
      ) : null}
    </Wrapper>
  );
}
