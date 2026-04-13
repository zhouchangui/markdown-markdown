import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, Eye, Loader2, Menu, RefreshCcw, Send, Terminal, X } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { motion, AnimatePresence } from 'framer-motion';

import { Sidebar } from './components/Sidebar';
import { MarkdownViewer } from './components/MarkdownViewer';
import { buildReviewPrompt } from './lib/review';
import { buildReviewDocumentTitle, getReviewPhaseLabel } from './lib/document-title';
import { cn } from './lib/utils';
import type {
  Annotation,
  MarkdownFile,
  ReviewAction,
  ReviewLifecyclePhase,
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
    phase: 'waiting_for_review',
    round: 1,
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

function isDemoSession(session: ReviewSessionData | null): boolean {
  return session?.rootPath === 'demo-session';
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
        const response = await fetch('/api/session', { cache: 'no-store' });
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
            const demoSession = createDemoSession();
            setSession(demoSession);
            setAnnotations([]);
            setActiveFileId(demoSession.files[0]?.id ?? '');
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

  useEffect(() => {
    if (!session || activeFileId || session.files.length === 0) {
      return;
    }

    setActiveFileId(session.files[0].id);
  }, [activeFileId, session]);

  const activeFile = session?.files.find((file) => file.id === activeFileId) ?? session?.files[0] ?? null;
  const fileAnnotations = activeFile ? annotations.filter((annotation) => annotation.filePath === activeFile.relativePath) : [];
  const promptText = session
    ? buildReviewPrompt({
        rootPath: session.rootPath,
        files: session.files,
        annotations,
      })
    : '';

  const reviewPhase = (session?.phase ?? 'waiting_for_review') as ReviewLifecyclePhase;
  const phaseLabel = getReviewPhaseLabel(reviewPhase);
  const isWaitingForRefresh = reviewPhase === 'awaiting_refresh' || reviewPhase === 'submitted_continue';
  const isFinished = reviewPhase === 'completed' || submittedResult?.action === 'finish_review';
  const annotationsLocked = isWaitingForRefresh || isFinished;
  const annotationCount = annotations.length;
  const sessionLabel = session?.mode === 'directory' ? '目录审阅' : '单文件审阅';
  const reviewRound = session?.round ?? 1;

  useEffect(() => {
    const fileName = activeFile?.name ?? 'markdown-markdown';
    document.title = buildReviewDocumentTitle(fileName, reviewPhase);
  }, [activeFile?.name, reviewPhase]);

  useEffect(() => {
    if (!session || !isWaitingForRefresh || isDemoSession(session)) {
      return;
    }

    let cancelled = false;
    const currentRound = session.round ?? 1;

    const intervalId = window.setInterval(() => {
      void (async () => {
        try {
          const response = await fetch('/api/session', { cache: 'no-store' });
          if (!response.ok) {
            throw new Error(`Failed to poll review session: ${response.status}`);
          }

          const nextSession = (await response.json()) as ReviewSessionData;
          if (cancelled) {
            return;
          }

          if ((nextSession.round ?? 1) > currentRound || nextSession.phase === 'waiting_for_review') {
            setSession(nextSession);
            setAnnotations(nextSession.annotations ?? []);
            setSubmittedResult(null);
            setSubmitError(null);
            setSessionWarning(null);
            setActiveFileId((current) =>
              nextSession.files.some((file) => file.id === current) ? current : (nextSession.files[0]?.id ?? ''),
            );
          }
        } catch (error) {
          if (!cancelled) {
            setSessionWarning(
              error instanceof Error ? `等待 AI 刷新下一轮内容中：${error.message}` : '等待 AI 刷新下一轮内容中。',
            );
          }
        }
      })();
    }, 1200);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isWaitingForRefresh, session]);

  useEffect(() => {
    if (!session || isDemoSession(session) || isFinished) {
      return;
    }

    const payload = JSON.stringify({ reason: 'browser_closed_by_user' });
    const handler = () => {
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/abandon', new Blob([payload], { type: 'application/json' }));
        return;
      }

      void fetch('/api/abandon', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: payload,
        keepalive: true,
      });
    };

    window.addEventListener('beforeunload', handler);
    return () => {
      window.removeEventListener('beforeunload', handler);
    };
  }, [isFinished, session]);

  const handleSaveAnnotation = (
    annotationId: string | undefined,
    note: string,
    selection: {
      text: string;
      info: { startLine: number; endLine: number; startColumn?: number; endColumn?: number };
    },
  ) => {
    if (!activeFile || annotationsLocked) {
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
    if (annotationsLocked) {
      return;
    }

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

  const handleSubmit = async (action: ReviewAction) => {
    if (!session || isSubmitting || annotationsLocked) {
      return;
    }

    setSubmitError(null);
    setSessionWarning(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action, annotations }),
      });

      if (!response.ok) {
        throw new Error(`Failed to submit review session: ${response.status}`);
      }

      const result = (await response.json()) as ReviewSubmissionResult;
      setSubmittedResult(result);
      setSession(result);
      setAnnotations(result.annotations ?? []);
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
              className="absolute inset-y-0 left-0 z-40 flex w-72 flex-shrink-0 border-r border-slate-200 bg-white/80 shadow-2xl backdrop-blur-xl md:relative md:shadow-none"
            >
              <Sidebar files={session.files} activeFileId={activeFile?.id ?? ''} onSelectFile={setActiveFileId} />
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
        <div className="sticky top-0 z-20 flex items-center gap-4 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur-md">
          <button
            onClick={() => setIsSidebarOpen((current) => !current)}
            className="rounded-lg p-2 text-slate-600 transition-all hover:bg-slate-100 active:scale-95"
            aria-label="切换文件列表"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-slate-900">
              {activeFile?.name ?? 'Markdown 审阅工具'}
            </h1>
            <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {sessionLabel} • {session.rootPath}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/50 px-3 py-1 text-[11px] font-medium text-slate-500">
            <span>{session.files.length} 文件</span>
            <span className="text-slate-300">|</span>
            <span className="text-sky-600">{annotationCount} 标注</span>
            <span className="text-slate-300">|</span>
            <span>第 {reviewRound} 轮</span>
            <span className="text-slate-300">|</span>
            <span className={cn(isWaitingForRefresh ? 'text-amber-600' : isFinished ? 'text-emerald-600' : 'text-slate-600')}>
              {phaseLabel}
            </span>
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

        {isWaitingForRefresh && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            className="border-b border-sky-100 bg-sky-50/60 px-4 py-2 text-[13px] text-sky-800"
          >
            本轮标注已经提交给 AI 处理。当前页面保持只读，等待修改完成后自动刷新下一轮审阅内容。
          </motion.div>
        )}

        {!isWaitingForRefresh && isFinished && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            className="border-b border-emerald-100 bg-emerald-50/50 px-4 py-2 text-[13px] text-emerald-800"
          >
            本轮 review 已结束，命令行正在接收结果。
          </motion.div>
        )}

        {reviewPhase === 'abandoned' && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            className="border-b border-rose-100 bg-rose-50/60 px-4 py-2 text-[13px] text-rose-800"
          >
            当前审阅会话已经被关闭。请回到命令行确认是否重新发起 review。
          </motion.div>
        )}

        <div className="relative flex-1 overflow-hidden">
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
                  annotationsLocked={annotationsLocked}
                  onSaveAnnotation={handleSaveAnnotation}
                  onDeleteAnnotation={handleDeleteAnnotation}
                />
              </motion.div>
            ) : (
              <div className="flex h-full items-center justify-center text-sm italic text-slate-400">
                当前没有可显示的 Markdown 文件。
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-50 flex max-w-[calc(100vw-3rem)] flex-col items-end">
        <AnimatePresence>
          {isPromptOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="mb-4 w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 text-slate-100 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl md:w-[34rem]"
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

              <div className="max-h-72 overflow-y-auto p-4 text-xs leading-relaxed text-slate-300 scrollbar-thin scrollbar-thumb-white/10 md:max-h-96">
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

              <div className="flex flex-col gap-3 border-t border-white/5 bg-white/5 px-4 py-3 md:flex-row md:items-center md:justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {isFinished
                    ? `本轮已结束 · ${submittedResult?.submittedAt ?? '等待命令行收取结果'}`
                    : isWaitingForRefresh
                      ? `第 ${reviewRound} 轮已提交 · 等待 AI 修改`
                      : `${annotationCount} 标注待提交`}
                </span>

                {isWaitingForRefresh ? (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-sky-400/20 bg-sky-500/10 px-4 py-2 text-xs font-bold text-sky-100">
                    <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
                    等待 AI 修改
                  </div>
                ) : isFinished ? (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-100">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    已结束
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      onClick={() => void handleSubmit('continue_review')}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-bold text-white transition-all hover:bg-slate-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                      吸收修改后再给我看
                    </button>
                    <button
                      onClick={() => void handleSubmit('finish_review')}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-sky-500/20 transition-all hover:bg-sky-400 hover:shadow-sky-500/40 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      结束 review
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsPromptOpen((current) => !current)}
          className={cn(
            'relative flex h-14 w-14 items-center justify-center rounded-2xl shadow-xl transition-colors',
            isPromptOpen ? 'bg-slate-900 text-white' : 'bg-sky-600 text-white hover:bg-sky-500',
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
