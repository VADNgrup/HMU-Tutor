'use client';

import { useRef, useState } from 'react';
import type { AudioCountSpec } from '@/content/schema';
import type { Evaluation, InteractionModule, ModuleProps } from '../types';

export type AudioCountState = {
  taps: number;
  audioCompleted: boolean;
  listenedSeconds: number;
};

function assetUrl(storagePath: string): string {
  return storagePath.startsWith('data:') ? storagePath : `/${storagePath.replace(/^\/+/, '')}`;
}

function Controls({ spec }: ModuleProps<AudioCountState, AudioCountSpec>) {
  return (
    <div className="audio-visual-prompt">
      <span className="audio-wave" aria-hidden="true">)))</span>
      <strong>Nghe trọn đoạn audio</strong>
      <small>Chạm một lần cho mỗi chu kỳ tim nghe được · {spec.durationSeconds} giây.</small>
    </div>
  );
}

function Body({ spec, state, onChange, locked, assets }: ModuleProps<AudioCountState, AudioCountSpec>) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const listenedRef = useRef(state.listenedSeconds);
  const lastTimeRef = useRef(0);
  const [hint, setHint] = useState(
    state.audioCompleted
      ? 'Đã nghe hết đoạn audio.'
      : `Nghe trọn ${spec.durationSeconds} giây để hoàn thành.`,
  );
  const [playing, setPlaying] = useState(false);

  const asset = assets.find((item) => item.id === spec.audioAssetId);
  if (!asset) {
    return (
      <div className="audio-missing">
        Chưa có audio được gắn. Đội thiết kế có thể thêm tệp ở mục “Tài nguyên của trạm”.
      </div>
    );
  }

  const replay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    listenedRef.current = 0;
    lastTimeRef.current = 0;
    onChange({ taps: 0, audioCompleted: false, listenedSeconds: 0 });
    audio.currentTime = 0;
    void audio.play().catch(() => {
      setHint('Trình duyệt chưa phát được audio. Chạm nút phát trên thanh audio để thử lại.');
    });
  };

  return (
    <div className="audio-player-box">
      <div className="audio-file-title">
        <span className="audio-wave" aria-hidden="true">)))</span>
        <span>
          <strong>{asset.title}</strong>
          <small>
            {asset.license} · {asset.attribution}
          </small>
        </span>
      </div>

      <audio
        ref={audioRef}
        id="stationAudio"
        controls
        preload="metadata"
        src={assetUrl(asset.storagePath)}
        onPlay={(event) => {
          lastTimeRef.current = event.currentTarget.currentTime;
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setHint('Không tải hoặc giải mã được audio. Hãy kiểm tra tài nguyên của trạm và thử tải lại.');
        }}
        onSeeking={(event) => {
          lastTimeRef.current = event.currentTarget.currentTime;
        }}
        onTimeUpdate={(event) => {
          const audio = event.currentTarget;
          const current = audio.currentTime;
          const delta = current - lastTimeRef.current;
          if (delta > 0 && delta <= 1.25) listenedRef.current += delta;
          lastTimeRef.current = current;
          const seconds = Math.floor(listenedRef.current);
          if (seconds !== Math.floor(state.listenedSeconds)) {
            onChange({ ...state, listenedSeconds: seconds });
          }
          if (!state.audioCompleted) {
            setHint(`Đã nghe khoảng ${seconds} giây / ${spec.durationSeconds} giây.`);
          }
        }}
        onEnded={() => {
          const completed = listenedRef.current >= spec.durationSeconds * 0.8;
          onChange({ ...state, audioCompleted: completed, listenedSeconds: Math.floor(listenedRef.current) });
          setHint(
            completed
              ? 'Đã nghe hết đoạn audio. Hoàn thành phần luyện để xem đáp án.'
              : 'Audio đã hết nhưng cần nghe đủ thời lượng. Phát lại để tiếp tục.',
          );
          setPlaying(false);
        }}
      />

      <div className="audio-tap-row">
        <button
          type="button"
          className="tap-beat-button"
          disabled={locked || !playing}
          onClick={() => onChange({ ...state, taps: state.taps + 1 })}
        >
          <span aria-hidden="true">♥</span> Đếm một nhịp
        </button>
        <strong aria-live="polite">{state.taps}</strong>
        <span>nhịp đã đếm</span>
        <button className="audio-replay" type="button" onClick={replay} disabled={locked}>
          Phát lại
        </button>
      </div>

      <div className="audio-progress-hint" id="audioProgressHint">
        {hint}
      </div>
    </div>
  );
}

export const audioCount: InteractionModule<AudioCountState, AudioCountSpec> = {
  type: 'audio-count',
  label: 'Nghe và đếm',
  init: (_spec, saved) => saved ?? { taps: 0, audioCompleted: false, listenedSeconds: 0 },
  isComplete: (state) => state.audioCompleted && state.taps > 0,
  completionHint: (state, spec) =>
    state.audioCompleted
      ? 'Chạm đếm theo nhịp nghe được trước khi mở đáp án.'
      : `Hãy nghe trọn ${spec.durationSeconds} giây audio trước khi mở đáp án.`,
  evaluate: (state, spec): Evaluation => {
    const bpm = Math.round((state.taps / spec.durationSeconds) * 60);
    const withinTolerance = Math.abs(state.taps - spec.expectedCount) <= spec.tolerance;
    return {
      correct: withinTolerance,
      perItem: { count: withinTolerance },
      summary: `Bạn đếm ${state.taps} nhịp trong ${spec.durationSeconds} giây ≈ ${bpm} nhịp/phút. ${
        withinTolerance ? 'Gần với đáp án gợi ý.' : 'Hãy nghe lại và đếm theo từng chu kỳ.'
      }`,
    };
  },
  Controls,
  Body,
  Overlay: () => null,
};
