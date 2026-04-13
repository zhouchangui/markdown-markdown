import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, Eye, FileText, Loader2, Menu, MessageSquareText, RefreshCcw, Send, Terminal, X } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { motion, AnimatePresence } from 'framer-motion';

import { Sidebar } from './components/Sidebar';
import { MarkdownViewer } from './components/MarkdownViewer';
import { buildReviewPrompt } from './lib/review';
import { buildReviewDocumentTitle, getReviewPhaseLabel } from './lib/document-title';
import { ACTIVE_FILE_PANE_CLASS_NAME } from './lib/markdown-layout';
import { cn } from './lib/utils';
import type {
  Annotation,
  MarkdownFile,
  ReviewAction,
  ReviewLifecyclePhase,
  ReviewSessionData,
  ReviewSubmissionResult,
} from './types';

const DEMO_MARKDOWN = `# Markdown Review Demo Draft v1

Date: 2026-04-12
Owner: Jarvis
Status: Pending confirmation

## 1. Goal

Build a local-first Markdown review and annotation page for:

- Opening local Markdown files
- Previewing rendered output
- Selecting a line, paragraph, or block and adding an annotation

## 2. Code Example

Here is a simple React component example:

\`\`\`tsx
import React from 'react';

export function HelloWorld() {
  return <div>Hello World</div>;
}
\`\`\`

## 3. Diagram Example

\`\`\`mermaid
graph TD;
    A-->B;
    A-->C;
    B-->D;
    C-->D;
\`\`\`

## 4. Table Example

| Feature | Status | Priority |
| :--- | :---: | :---: |
| Markdown rendering | ✅ Done | High |
| Hover annotations | ✅ Done | High |
| Diagram support | ✅ Done | Medium |
| Code highlighting | ✅ Done | Medium |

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
  const [extraInstructions, setExtraInstructions] = useState('');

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
            setSessionWarning('Not connected to the local review service. Running in demo mode.');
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
        extraInstructions,
      })
    : '';

  const reviewPhase = (session?.phase ?? 'waiting_for_review') as ReviewLifecyclePhase;
  const phaseLabel = getReviewPhaseLabel(reviewPhase);
  const isWaitingForRefresh = reviewPhase === 'awaiting_refresh' || reviewPhase === 'submitted_continue';
  const isFinished = reviewPhase === 'completed' || submittedResult?.action === 'finish_review';
  const annotationsLocked = isWaitingForRefresh || isFinished;
  const annotationCount = annotations.length;
  const sessionLabel = session?.mode === 'directory' ? 'Directory review' : 'Single-file review';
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
              error instanceof Error ? `Waiting for AI to refresh the next round: ${error.message}` : 'Waiting for AI to refresh the next round.',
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
        body: JSON.stringify({ action, annotations, extraInstructions }),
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
          <span className="text-sm font-medium">Loading Markdown review session…</span>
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
            <h1 className="text-lg font-semibold">Session startup failed</h1>
          </div>
          <p className="mt-3 text-sm leading-6 text-red-100/90">{sessionError ?? 'Unable to load the session.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-slate-50 text-slate-900">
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

      <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col bg-white">
        <div className="sticky top-0 z-20 flex items-center gap-4 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur-md">
          <button
            onClick={() => setIsSidebarOpen((current) => !current)}
            className="rounded-lg p-2 text-slate-600 transition-all hover:bg-slate-100 active:scale-95"
            aria-label="Toggle file list"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-slate-900">
              {activeFile?.name ?? 'Markdown Review Tool'}
            </h1>
            <p className="hidden truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400 md:block">
              {sessionLabel} • {session.rootPath}
            </p>
          </div>

          <div className="ml-auto hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50/50 px-3 py-1 text-[11px] font-medium text-slate-500 md:flex">
            <span>{session.files.length} files</span>
            <span className="text-slate-300">|</span>
            <span className="text-sky-600">{annotationCount} annotations</span>
            <span className="text-slate-300">|</span>
            <span>Round {reviewRound}</span>
            <span className="text-slate-300">|</span>
            <span className={cn(isWaitingForRefresh ? 'text-amber-600' : isFinished ? 'text-emerald-600' : 'text-slate-600')}>
              {phaseLabel}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2 md:hidden">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-sm">
              <FileText className="h-4 w-4" />
              <span className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full border border-white bg-slate-900 px-1 text-[9px] font-bold leading-none text-white">
                {session.files.length}
              </span>
              <span className="sr-only">Files</span>
            </div>

            <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-sky-600 shadow-sm">
              <MessageSquareText className="h-4 w-4" />
              <span className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full border border-white bg-sky-600 px-1 text-[9px] font-bold leading-none text-white">
                {annotationCount}
              </span>
              <span className="sr-only">Annotations</span>
            </div>

            <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-sm">
              <RefreshCcw className="h-4 w-4" />
              <span className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full border border-white bg-emerald-600 px-1 text-[9px] font-bold leading-none text-white">
                {reviewRound}
              </span>
              <span className="sr-only">Round</span>
            </div>

            <div
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm',
                isWaitingForRefresh
                  ? 'text-amber-600'
                  : isFinished
                    ? 'text-emerald-600'
                    : reviewPhase === 'abandoned'
                      ? 'text-rose-600'
                      : 'text-slate-600',
              )}
              title={phaseLabel}
            >
              {reviewPhase === 'completed' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : reviewPhase === 'abandoned' || reviewPhase === 'failed' ? (
                <X className="h-4 w-4" />
              ) : isWaitingForRefresh ? (
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : reviewPhase === 'submitted_finish' ? (
                <Send className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
              <span className="sr-only">{phaseLabel}</span>
            </div>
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
            This round's annotations have been submitted to AI. The page stays read-only while it waits for changes, then it automatically refreshes the next review round.
          </motion.div>
        )}

        {!isWaitingForRefresh && isFinished && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            className="border-b border-emerald-100 bg-emerald-50/50 px-4 py-2 text-[13px] text-emerald-800"
          >
            This review round has ended. The CLI is receiving the result.
          </motion.div>
        )}

        {reviewPhase === 'abandoned' && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            className="border-b border-rose-100 bg-rose-50/60 px-4 py-2 text-[13px] text-rose-800"
          >
            This review session has been closed. Return to the CLI to decide whether to start a new review.
          </motion.div>
        )}

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <AnimatePresence mode="wait">
            {activeFile ? (
              <motion.div
                key={activeFile.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className={ACTIVE_FILE_PANE_CLASS_NAME}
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
              <div className="flex h-full min-h-0 items-center justify-center text-sm italic text-slate-400">
                No Markdown files to display.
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
                  Review instructions for AI
                </span>
                <button
                  onClick={handleCopyPrompt}
                  className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-white/10 hover:text-white active:scale-90"
                  title="Copy final instructions"
                >
                  {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto p-4 text-xs leading-relaxed text-slate-300 scrollbar-thin scrollbar-thumb-white/10 md:max-h-96">
                {promptText ? (
                  <pre className="whitespace-pre-wrap font-mono">{promptText}</pre>
                ) : (
                  <span className="italic text-slate-500">Add annotations and this panel will show instructions you can hand to AI directly.</span>
                )}
              </div>

              <div className="border-t border-white/5 bg-white/5 px-4 py-3">
                <label className="flex flex-col gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Additional instructions (optional)
                  <textarea
                    value={extraInstructions}
                    onChange={(event) => setExtraInstructions(event.target.value)}
                    placeholder="Add extra instructions for the AI..."
                    className="min-h-20 w-full resize-y rounded-xl border border-white/10 bg-slate-950/50 p-3 text-sm leading-6 text-slate-100 outline-none transition-colors placeholder:text-slate-500 focus:border-sky-400/60 focus:ring-1 focus:ring-sky-400/40"
                    rows={3}
                  />
                </label>
              </div>

              {submitError && (
                <div className="border-t border-rose-500/20 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
                  Submission failed: {submitError}
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-white/5 bg-white/5 px-4 py-3 md:flex-row md:items-center md:justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {isFinished
                    ? `This round is complete · ${submittedResult?.submittedAt ?? 'waiting for the CLI to collect the result'}`
                    : isWaitingForRefresh
                      ? `Round ${reviewRound} submitted · waiting for AI changes`
                      : `${annotationCount} annotations ready to submit`}
                </span>

                {isWaitingForRefresh ? (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-sky-400/20 bg-sky-500/10 px-4 py-2 text-xs font-bold text-sky-100">
                    <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
                    Waiting for AI changes
                  </div>
                ) : isFinished ? (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-100">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completed
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      onClick={() => void handleSubmit('continue_review')}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-bold text-white transition-all hover:bg-slate-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                      Continue reviewing after changes
                    </button>
                    <button
                      onClick={() => void handleSubmit('finish_review')}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-sky-500/20 transition-all hover:bg-sky-400 hover:shadow-sky-500/40 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Finish review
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
          aria-label="Open submission instructions"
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
