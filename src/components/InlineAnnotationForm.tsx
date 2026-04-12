import React, { useState, useEffect, useRef } from 'react';
import { SelectionInfo } from '../types';
import { CheckCircle2, X, Trash2 } from 'lucide-react';

interface InlineAnnotationFormProps {
  selection: { text: string, info: SelectionInfo };
  position: { top: number, left: number, width: number, height: number };
  initialNote?: string;
  onSave: (note: string) => void;
  onCancel: () => void;
  onDelete?: () => void;
}

export function InlineAnnotationForm({ selection, position, initialNote = '', onSave, onCancel, onDelete }: InlineAnnotationFormProps) {
  const [note, setNote] = useState(initialNote);
  const [safePosition, setSafePosition] = useState({ top: position.top + position.height + 10, left: position.left });
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Focus the textarea when mounted
    const textarea = formRef.current?.querySelector('textarea');
    if (textarea) {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }
  }, []);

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

  return (
    <div 
      ref={formRef}
      className="absolute z-50 w-72 max-w-[calc(100vw-2rem)] bg-white border border-blue-200 rounded-lg shadow-xl animate-in fade-in zoom-in-95 duration-200 p-3 flex flex-col gap-3"
      style={{ 
        top: safePosition.top, 
        left: safePosition.left
      }}
    >
      <textarea
        value={note}
        onChange={e => setNote(e.target.value)}
        placeholder="写下修改意见..."
        className="w-full text-sm border border-gray-200 rounded p-2 bg-white focus:ring-1 focus:ring-blue-500 outline-none resize-none"
        rows={3}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (note.trim()) onSave(note);
          }
        }}
      />

      <div className="flex justify-between items-center">
        <button
          onClick={() => onSave('删除此段')}
          className="text-red-500 hover:bg-red-50 px-2 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1"
          title="快捷要求 AI 删除此段"
        >
          <Trash2 className="w-3.5 h-3.5" />
          删除
        </button>
        
        <div className="flex gap-2">
          {onDelete ? (
            <button onClick={onDelete} className="text-gray-500 hover:bg-gray-100 px-2 py-1.5 rounded-md text-xs font-medium transition-colors">
              移除标注
            </button>
          ) : (
            <button onClick={onCancel} className="text-gray-500 hover:bg-gray-100 px-2 py-1.5 rounded-md text-xs font-medium transition-colors">
              取消
            </button>
          )}
          <button
            onClick={() => onSave(note)}
            disabled={!note.trim()}
            className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-xs font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
