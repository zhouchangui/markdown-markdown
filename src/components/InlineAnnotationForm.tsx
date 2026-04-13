import React, { useState, useEffect, useRef, type CSSProperties } from 'react';
import { SelectionInfo } from '../types';
import { CheckCircle2, X, Trash2 } from 'lucide-react';
import { cn } from '../lib/utils';

interface InlineAnnotationFormProps {
  selection: { text: string, info: SelectionInfo };
  position: { top: number, left: number, width: number, height: number };
  initialNote?: string;
  onSave: (note: string) => void;
  onCancel: () => void;
  onDelete?: () => void;
  textareaRef: React.RefObject<HTMLTextAreaElement>;
}

export function InlineAnnotationForm({
  selection,
  position,
  initialNote = '',
  onSave,
  onCancel,
  onDelete,
  textareaRef,
}: InlineAnnotationFormProps) {
  const [note, setNote] = useState(initialNote);
  const [safePosition, setSafePosition] = useState({ top: position.top + position.height + 10, left: position.left });
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNote(initialNote);
  }, [initialNote]);

  useEffect(() => {
    if (formRef.current) {
      const rect = formRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const padding = 16;
      
      let left = position.left + (position.width / 2) - (rect.width / 2);
      
      // Boundary checks
      if (left < padding) {
        left = padding;
      } else if (left + rect.width > viewportWidth - padding) {
        left = viewportWidth - rect.width - padding;
      }
      
      setSafePosition({
        top: position.top + position.height + 10,
        left
      });
    }
  }, [position]);

  const style = {
    '--annotation-top': `${safePosition.top}px`,
    '--annotation-left': `${safePosition.left}px`,
  } as CSSProperties;

  return (
    <div 
      ref={formRef}
      className={cn(
        'absolute z-50 flex flex-col gap-3 rounded-lg border border-blue-200 bg-white p-3 shadow-xl animate-in fade-in zoom-in-95 duration-200',
        'top-[var(--annotation-top)] left-[var(--annotation-left)] w-72 max-w-[calc(100vw-2rem)]',
        'max-md:fixed max-md:inset-x-3 max-md:bottom-3 max-md:top-auto max-md:left-3 max-md:w-auto max-md:max-w-none max-md:max-h-[calc(100dvh-1.5rem)] max-md:overflow-y-auto max-md:rounded-2xl',
      )}
      style={style}
    >
      <label className="flex flex-col gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Review note
        <textarea
          ref={textareaRef}
          autoFocus
          enterKeyHint="done"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Write your review note..."
          className="w-full rounded border border-gray-200 bg-white p-2 text-sm font-normal normal-case tracking-normal outline-none resize-none focus:ring-1 focus:ring-blue-500 max-md:text-base"
          rows={4}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (note.trim()) onSave(note);
            }
          }}
        />
      </label>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          onClick={() => onSave('Delete this block')}
          className="flex items-center justify-center gap-1 rounded-md px-3 py-2 text-xs font-medium text-red-500 transition-colors hover:bg-red-50 sm:px-2 sm:py-1.5"
          title="Quickly ask AI to delete this block"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete
        </button>
        
        <div className="flex gap-2 sm:justify-end">
          {onDelete ? (
            <button onClick={onDelete} className="rounded-md px-3 py-2 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-100 sm:px-2 sm:py-1.5">
              Remove annotation
            </button>
          ) : (
            <button onClick={onCancel} className="rounded-md px-3 py-2 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-100 sm:px-2 sm:py-1.5">
              Cancel
            </button>
          )}
          <button
            onClick={() => onSave(note)}
            disabled={!note.trim()}
            className="flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:py-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
