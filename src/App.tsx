import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, Loader2, Menu, Send, Terminal, X } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { motion, AnimatePresence } from 'framer-motion';

import { Sidebar } from './components/Sidebar';
import { MarkdownViewer } from './components/MarkdownViewer';
import { buildReviewPrompt } from './lib/review';
import { cn } from './lib/utils';
import type {
  Annotation,
  MarkdownFile,
  ReviewSessionData,
  ReviewSubmissionResult,
} from './types';

const DEMO_MARKDOWN = `# Markdown 审阅标注 Web 设计草案 v1

日期：2026-04-12
负责人：贾维斯
状态：待确认

## 1. 目标

实现一个本地优先的 Markdown 审阅标注网页，用于：

- 打开本地 Markdown 文件
- 预览渲染结果
- 选中一行 / 段落 / 块并添加标注

## 2. 代码示例

下面是一个简单的 React 组件示例：

\`\`\`tsx
import React from 'react';

export function HelloWorld() {
  return <div>Hello World</div>;
}
\`\`\`

## 3. 流程图示例

\`\`\`mermaid
graph TD;
    A-->B;
    A-->C;
    B-->D;
    C-->D;
\`\`\`

## 4. 表格示例

| 功能 | 状态 | 优先级 |
| :--- | :---: | :---: |
| Markdown 渲染 | ✅ 完成 | 高 |
| 悬浮高亮标注 | ✅ 完成 | 高 |
| 流程图支持 | ✅ 完成 | 中 |
| 代码高亮 | ✅ 完成 | 中 |

---
`;

function createDemoSession(): ReviewSessionData {
  return {
    rootPath: 'demo-session',
    mode: 'file',
    files: [
      {
        id: 'design-draft-v1.md',
        name: 'design-draft-v1.md',
        relativePath: 'design-draft-v1.md',
        absolutePath: 'demo-session/design-draft-v1.md',
        content: DEMO_MARKDOWN,
        lineCount: DEMO_MARKDOWN.split('\n').length,
      },
    ],
    annotations: [],
  };
}

export default function App() {
  const [session, setSession] = useState<ReviewSessionData | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [activeFileId, setActiveFileId] = useState<string>('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionWarning, setSessionWarning] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<ReviewSubmissionResult | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadSession = async () => {
      try {
        const response = await fetch('/api/session');
        if (!response.ok) {
          throw new Error(`Failed to load review session: ${response.status}`);
        }

        const data = (await response.json()) as ReviewSessionData;
        if (cancelled) {
          return;
        }

        setSession(data);
        setAnnotations(data.annotations ?? []);
        setActiveFileId(data.files[0]?.id ?? '');
      } catch (error) {
        if (!cancelled) {
          if (import.meta.env.DEV) {
            setSession(createDemoSession());
            setAnnotations([]);
            setActiveFileId('design-draft-v1.md');
            setSessionWarning('未连接到本地审阅服务，当前运行在示例模式。');
          } else {
            setSessionError(error instanceof Error ? error.message : 'Failed to load review session.');
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void loadSession();

    return () => {
      cancelled = true;
    };
  }, []);

  const activeFile = session?.files.find((file) => file.id === activeFileId) ?? session?.files[0] ?? null;
  const fileAnnotations = activeFile ? annotations.filter((annotation) => annotation.filePath === activeFile.relativePath) : [];
  const promptText = session
    ? buildReviewPrompt({
        rootPath: session.rootPath,
        files: session.files,
        annotations,
      })
    : '';

  useEffect(() => {
    if (!session || activeFileId || session.files.length === 0) {
      return;
    }

    setActiveFileId(session.files[0].id);
  }, [activeFileId, session]);

  const handleSaveAnnotation = (annotationId: string | undefined, note: string, selection: { text: string, info: { startLine: number; endLine: number; startColumn?: number; endColumn?: number; } }) => {
    if (!activeFile) {
      return;
    }

    setAnnotations((current) => {
      if (annotationId) {
        return current.map((annotation) =>
          annotation.annotationId === annotationId
            ? { ...annotation, note, updatedAt: new Date().toISOString() }
            : annotation,
        );
      }

      const newAnnotation: Annotation = {
        annotationId: `anno_${uuidv4().substring(0, 8)}`,
        filePath: activeFile.relativePath,
        selection: selection.info,
        selectedText: selection.text,
        note,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      return [...current, newAnnotation];
    });
  };

  const handleDeleteAnnotation = (annotationId: string) => {
    setAnnotations((current) => current.filter((annotation) => annotation.annotationId !== annotationId));
  };

  const handleCopyPrompt = async () => {
    if (!promptText) {
      return;
    }

    await navigator.clipboard.writeText(promptText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async () => {
    if (!session || isSubmitting || submittedResult) {
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'finish_review', annotations }),
      });

      if (!response.ok) {
        throw new Error(`Failed to submit review session: ${response.status}`);
      }

      const result = (await response.json()) as ReviewSubmissionResult;
      setSubmittedResult(result);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to submit review session.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-950 text-slate-100">
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 shadow-2xl backdrop-blur">
          <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
          <span className="text-sm font-medium">正在加载 Markdown 审阅会话…</span>
        </div>
      </div>
    );
  }

  if (sessionError || !session) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-950 px-6 text-slate-100">
        <div className="max-w-lg rounded-2xl border border-red-500/30 bg-red-500/10 p-6 shadow-2xl">
          <div className="flex items-center gap-3 text-red-300">
            <Terminal className="h-5 w-5" />
            <h1 className="text-lg font-semibold">会话启动失败</h1>
          </div>
          <p className="mt-3 text-sm leading-6 text-red-100/90">{sessionError ?? '无法加载会话。'}</p>
        </div>
      </div>
    );
  }

  const annotationCount = annotations.length;
  const sessionLabel = session.mode === 'directory' ? '目录审阅' : '单文件审阅';

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-slate-50 text-slate-900">
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="absolute inset-y-0 left-0 z-40 flex w-72 flex-shrink-0 border-r border-slate-200 bg-white/80 backdrop-blur-xl shadow-2xl md:relative md:shadow-none"
            >
              <Sidebar
                files={session.files}
                activeFileId={activeFile?.id ?? ''}
                onSelectFile={setActiveFileId}
              />
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="absolute right-4 top-4 p-1 text-slate-400 hover:text-slate-600 md:hidden"
              >
                <X className="h-5 w-5" />
              </button>
            </motion.div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-30 bg-slate-900/20 backdrop-blur-sm md:hidden"
              onClick={() => setIsSidebarOpen(false)}
            />
          </>
        )}
      </AnimatePresence>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col bg-white">
        <div className="relative z-20 flex items-center gap-4 border-b border-slate-200 bg-white/80 backdrop-blur-md px-4 py-3 sticky top-0">
          <button
            onClick={() => setIsSidebarOpen((current) => !current)}
            className="rounded-lg p-2 text-slate-600 transition-all hover:bg-slate-100 active:scale-95"
            aria-label="切换文件列表"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-slate-900 tracking-tight">
              {activeFile?.name ?? 'Markdown 审阅工具'}
            </h1>
            <p className="truncate text-[10px] uppercase tracking-wider font-semibold text-slate-400">
              {sessionLabel} • {session.rootPath}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/50 px-3 py-1 text-[11px] font-medium text-slate-500">
            <span>{session.files.length} 文件</span>
            <span className="text-slate-300">|</span>
            <span className="text-sky-600">{annotationCount} 标注</span>
          </div>
        </div>

        {sessionWarning && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            className="border-b border-amber-100 bg-amber-50/50 px-4 py-2 text-[13px] text-amber-700"
          >
            {sessionWarning}
          </motion.div>
        )}

        {submittedResult && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            className="border-b border-emerald-100 bg-emerald-50/50 px-4 py-2 text-[13px] text-emerald-800"
          >
            已提交，命令行正在返回结果，浏览器窗口即将关闭。
          </motion.div>
        )}

        <div className="flex-1 overflow-hidden relative">
          <AnimatePresence mode="wait">
            {activeFile ? (
              <motion.div
                key={activeFile.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="h-full"
              >
                <MarkdownViewer
                  file={activeFile as MarkdownFile}
                  annotations={fileAnnotations}
                  onSaveAnnotation={handleSaveAnnotation}
                  onDeleteAnnotation={handleDeleteAnnotation}
                />
              </motion.div>
            ) : (
              <div className="flex h-full items-center justify-center text-slate-400 text-sm italic">
                当前没有可显示的 Markdown 文件。
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end max-w-[calc(100vw-3rem)]">
        <AnimatePresence>
          {isPromptOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="mb-4 w-full md:w-[28rem] overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 backdrop-blur-xl text-slate-100 shadow-2xl ring-1 ring-white/10"
            >
              <div className="flex items-center justify-between border-b border-white/5 bg-white/5 px-4 py-3">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Terminal className="h-4 w-4 text-sky-400" />
                  提交给 AI 的说明
                </span>
                <button
                  onClick={handleCopyPrompt}
                  className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-white/10 hover:text-white active:scale-90"
                  title="复制最终说明"
                >
                  {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>

              <div className="max-h-72 md:max-h-96 overflow-y-auto p-4 text-xs leading-relaxed text-slate-300 scrollbar-thin scrollbar-thumb-white/10">
                {promptText ? (
                  <pre className="whitespace-pre-wrap font-mono">{promptText}</pre>
                ) : (
                  <span className="italic text-slate-500">添加标注后，这里会显示可以直接交给 AI 的说明。</span>
                )}
              </div>

              {submitError && (
                <div className="border-t border-rose-500/20 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
                  提交失败：{submitError}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-white/5 px-4 py-3 bg-white/5">
                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500">
                  {submittedResult ? `已提交于 ${submittedResult.submittedAt}` : `${annotationCount} 标注待提交`}
                </span>
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting || Boolean(submittedResult)}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-sky-500/20 transition-all hover:bg-sky-400 hover:shadow-sky-500/40 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {submittedResult ? '已提交' : '提交并退出'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsPromptOpen((current) => !current)}
          className={cn(
            "relative flex h-14 w-14 items-center justify-center rounded-2xl shadow-xl transition-colors",
            isPromptOpen ? "bg-slate-900 text-white" : "bg-sky-600 text-white hover:bg-sky-500"
          )}
          aria-label="打开提交说明"
        >
          {isPromptOpen ? <X className="h-6 w-6" /> : <Terminal className="h-6 w-6" />}
          {annotationCount > 0 && !isPromptOpen && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-rose-500 text-[10px] font-bold shadow-lg"
            >
              {annotationCount}
            </motion.span>
          )}
        </motion.button>
      </div>
    </div>
  );
}
