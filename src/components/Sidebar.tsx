import { MarkdownFile } from '../types';
import { FileText, Folder, Plus } from 'lucide-react';
import { cn } from '../lib/utils';

interface SidebarProps {
  files: MarkdownFile[];
  activeFileId: string;
  onSelectFile: (id: string) => void;
}

export function Sidebar({ files, activeFileId, onSelectFile }: SidebarProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-gray-200 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
          <Folder className="w-4 h-4" />
          项目文件
        </h2>
        <button className="p-1 hover:bg-gray-100 rounded text-gray-500" title="新建文件 (Mock)">
          <Plus className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {files.map(file => (
          <button
            key={file.id}
            onClick={() => onSelectFile(file.id)}
            className={cn(
              "w-full flex items-start gap-2 px-3 py-2 text-sm rounded-md transition-colors text-left",
              activeFileId === file.id 
                ? "bg-blue-50 text-blue-700 font-medium" 
                : "text-gray-600 hover:bg-gray-100"
            )}
          >
            <FileText className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{file.name}</span>
              <span className="block truncate text-[11px] opacity-70">{file.relativePath}</span>
            </span>
            <span className="mt-0.5 text-[10px] opacity-60 tabular-nums">{file.lineCount}L</span>
          </button>
        ))}
      </div>
    </div>
  );
}
