'use client';

import { useEffect, useState } from 'react';

const STORAGE_KEY = 'tramhoc-progress-v4';
const LEGACY_KEY = 'tramhoc-practice-v3';
const EVENT = 'tramhoc-progress';

export type SavedEvaluation = {
  correct: boolean;
  perItem: Record<string, boolean>;
  summary: string;
};

export type SavedAttempt = {
  done: boolean;
  state: unknown;
  evaluation?: SavedEvaluation;
  updatedAt: string;
  completedAt?: string;
};

export type Progress = Record<string, SavedAttempt>;

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

/** Chuyển tiến độ của bản vanilla (localStorage v3) sang cấu trúc mới, một lần. */
function migrateLegacy(): Progress | null {
  const raw = window.localStorage.getItem(LEGACY_KEY);
  if (!raw) return null;
  try {
    const legacy = JSON.parse(raw) as Record<string, { done?: boolean; response?: unknown; completedAt?: string }>;
    const migrated: Progress = {};
    for (const [stationId, attempt] of Object.entries(legacy)) {
      migrated[stationId] = {
        done: Boolean(attempt.done),
        state: attempt.response ?? {},
        updatedAt: attempt.completedAt ?? new Date().toISOString(),
        completedAt: attempt.done ? attempt.completedAt : undefined,
      };
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  } catch {
    return null;
  }
}

export function loadProgress(): Progress {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return migrateLegacy() ?? {};
    const parsed = JSON.parse(raw) as Progress;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function persist(progress: Progress) {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Tiến độ là tuỳ chọn: chế độ riêng tư có thể chặn localStorage.
  }
}

export function saveAttempt(stationId: string, attempt: SavedAttempt) {
  const progress = loadProgress();
  progress[stationId] = attempt;
  persist(progress);
}

export function clearAttempt(stationId: string) {
  const progress = loadProgress();
  delete progress[stationId];
  persist(progress);
}

export function useProgress(): Progress {
  const [progress, setProgress] = useState<Progress>({});

  useEffect(() => {
    const update = () => setProgress(loadProgress());
    update();
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);

  return progress;
}
