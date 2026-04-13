import type { ReviewLifecyclePhase } from '../types.js';

const STATUS_LABELS: Record<ReviewLifecyclePhase, string> = {
  abandoned: '已放弃',
  awaiting_refresh: '等待修改',
  completed: '已完成',
  failed: '失败',
  idle: '空闲',
  running: '启动中',
  submitted_continue: '等待修改',
  submitted_finish: '提交中',
  waiting_for_review: '待审阅',
};

export function getReviewPhaseLabel(phase: ReviewLifecyclePhase = 'waiting_for_review'): string {
  return STATUS_LABELS[phase] ?? STATUS_LABELS.waiting_for_review;
}

export function buildReviewDocumentTitle(fileName: string, phase: ReviewLifecyclePhase = 'waiting_for_review'): string {
  return `${fileName} · ${getReviewPhaseLabel(phase)}`;
}
