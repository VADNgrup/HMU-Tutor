'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { disciplineInfo } from '@/content/display';
import type { Station } from '@/content/schema';
import { clearAttempt, useProgress } from '@/lib/progress';

type Props = {
  stations: Station[];
};

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatDate(value: string | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
}

export function ReviewList({ stations }: Props) {
  const progress = useProgress();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const started = useMemo(
    () =>
      stations
        .filter((station) => progress[station.id])
        .sort((a, b) => {
          const left = progress[a.id]?.updatedAt ?? '';
          const right = progress[b.id]?.updatedAt ?? '';
          return right.localeCompare(left);
        }),
    [stations, progress],
  );

  const doneCount = started.filter((station) => progress[station.id]?.done).length;

  if (!mounted) {
    return <div className="empty-state">Đang đọc tiến độ trên thiết bị này…</div>;
  }

  if (!started.length) {
    return (
      <div className="empty-state review-empty">
        <p>Chưa có trạm nào được bắt đầu trên thiết bị này.</p>
        <Link className="button-primary" href="/#library">
          Mở kho trạm <span className="arrow" aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="review-summary">
        <span>{started.length} trạm đã bắt đầu</span>
        <span>{doneCount} trạm hoàn thành phần luyện</span>
      </div>

      <div className="review-list">
        {started.map((station) => {
          const attempt = progress[station.id];
          const done = Boolean(attempt?.done);
          const discipline = disciplineInfo[station.discipline];
          return (
            <article className="review-item" key={station.id}>
              <div className="review-item-head">
                <span className="subject-tag">
                  <i className={`dot dot-${station.color}`} aria-hidden="true" />
                  {discipline.name}
                  <span className="station-id">· {station.code}</span>
                </span>
                <span className={`review-status ${done ? 'done' : ''}`}>
                  {done ? '✓ Đã hoàn thành' : '◷ Đang làm'}
                </span>
              </div>

              <h2>
                <Link href={`/stations/${station.id}`}>{station.title}</Link>
              </h2>
              <p>{station.description}</p>

              {attempt?.evaluation?.summary ? (
                <p className="review-result">{attempt.evaluation.summary}</p>
              ) : null}

              <div className="review-meta">
                <span>Cập nhật: {formatDate(attempt?.updatedAt)}</span>
                {attempt?.completedAt ? <span>Hoàn thành: {formatDate(attempt.completedAt)}</span> : null}
              </div>

              <div className="review-actions">
                <Link className="view-all" href={`/stations/${station.id}`}>
                  {done ? 'Xem lại trạm →' : 'Tiếp tục luyện →'}
                </Link>
                <button
                  className="review-clear"
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Xoá kết quả đã lưu của trạm “${station.title}”?`)) {
                      clearAttempt(station.id);
                    }
                  }}
                >
                  Xoá kết quả
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
