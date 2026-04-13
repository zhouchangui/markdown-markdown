import type { ReviewLifecyclePhase } from '../types.js';

const STATUS_LABELS: Record<ReviewLifecyclePhase, string> = {
  abandoned: 'Abandoned',
  awaiting_refresh: 'Waiting for changes',
  completed: 'Completed',
  failed: 'Failed',
  idle: 'Idle',
  running: 'Starting',
  submitted_continue: 'Waiting for changes',
  submitted_finish: 'Submitting',
  waiting_for_review: 'Waiting for review',
};

export function getReviewPhaseLabel(phase: ReviewLifecyclePhase = 'waiting_for_review'): string {
  return STATUS_LABELS[phase] ?? STATUS_LABELS.waiting_for_review;
}

export function buildReviewDocumentTitle(fileName: string, phase: ReviewLifecyclePhase = 'waiting_for_review'): string {
  return `${fileName} · ${getReviewPhaseLabel(phase)}`;
}
