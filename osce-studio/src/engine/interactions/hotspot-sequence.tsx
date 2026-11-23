'use client';

import type { HotspotSequenceSpec } from '@/content/schema';
import type { Evaluation, InteractionModule, ModuleProps, OverlayProps } from '../types';

export type HotspotState = {
  pointOrder: string[];
};

function pick(state: HotspotState, id: string): HotspotState {
  if (state.pointOrder.includes(id)) return state;
  return { pointOrder: [...state.pointOrder, id] };
}

function Controls({ spec, state, onChange, locked, points }: ModuleProps<HotspotState, HotspotSequenceSpec>) {
  const choices = [...points].sort((left, right) => left.id.localeCompare(right.id));

  return (
    <>
      <div className="visual-legend" role="group" aria-label="Chọn vị trí trên sơ đồ">
        {choices.map((point) => {
          const position = state.pointOrder.indexOf(point.id);
          const selected = position >= 0;
          return (
            <button
              key={point.id}
              className={`visual-point ${selected ? 'selected' : ''}`}
              type="button"
              disabled={locked || selected}
              onClick={() => onChange(pick(state, point.id))}
              aria-pressed={selected}
            >
              <b>{selected ? position + 1 : '·'}</b>
              <span>{point.label}</span>
              {selected ? <i>✓</i> : null}
            </button>
          );
        })}
      </div>
      <div className="visual-selected-hint">
        {state.pointOrder.length}/{spec.correctOrderIds.length} vị trí đã chạm
      </div>
    </>
  );
}

function Body({ spec, state, points }: ModuleProps<HotspotState, HotspotSequenceSpec>) {
  const selectedPoints = state.pointOrder
    .map((id) => points.find((point) => point.id === id))
    .filter((point): point is (typeof points)[number] => Boolean(point));

  return (
    <>
      <div className="touch-sequence-list">
        {selectedPoints.length ? selectedPoints.map((point, index) => (
            <div className="touch-sequence-row touched" key={point.id}>
              <b>{index + 1}</b>
              <span>{point.label}</span>
              <i aria-label="đã chạm">✓</i>
            </div>
          )) : (
            <div className="touch-sequence-row"><span>Chưa chọn điểm nào.</span></div>
          )}
      </div>
      <p className="touch-count">
        {state.pointOrder.length}/{spec.correctOrderIds.length} điểm đã chạm
      </p>
    </>
  );
}

function Overlay({
  spec,
  state,
  onChange,
  revealed,
  locked,
  points,
}: OverlayProps<HotspotState, HotspotSequenceSpec>) {
  return (
    <g>
      {points.map((point) => {
        const position = state.pointOrder.indexOf(point.id);
        const expectedAt = spec.correctOrderIds.indexOf(point.id);
        const chosen = position >= 0;
        const incorrect = revealed && chosen && position !== expectedAt;
        const number = revealed ? String(expectedAt + 1) : chosen ? String(position + 1) : '';
        const classes = [
          'visual-hotspot',
          'scene-marker',
          chosen ? 'selected' : '',
          revealed ? 'expected' : '',
          incorrect ? 'incorrect' : '',
          locked ? 'is-locked' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const activate = () => {
          if (!locked) onChange(pick(state, point.id));
        };

        return (
          <g
            key={point.id}
            className={classes}
            role="button"
            tabIndex={locked ? -1 : 0}
            aria-label={point.label}
            aria-disabled={locked}
            onClick={activate}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                activate();
              }
            }}
          >
            <circle className="hotspot-pulse" cx={point.x} cy={point.y} r={18} />
            <circle className="hotspot-core" cx={point.x} cy={point.y} r={12} />
            {number ? <text className="hotspot-number" x={point.x} y={point.y + 3.5}>{number}</text> : null}
          </g>
        );
      })}
    </g>
  );
}

export const hotspotSequence: InteractionModule<HotspotState, HotspotSequenceSpec> = {
  type: 'hotspot-sequence',
  label: 'Chạm theo trình tự',
  init: (_spec, saved) => ({ pointOrder: saved?.pointOrder ?? [] }),
  isComplete: (state, spec) => state.pointOrder.length === spec.correctOrderIds.length,
  completionHint: (_state, spec) =>
    `Chạm đủ ${spec.correctOrderIds.length} vị trí trên sơ đồ trước khi mở đáp án.`,
  evaluate: (state, spec): Evaluation => {
    const perItem: Record<string, boolean> = {};
    spec.correctOrderIds.forEach((id, index) => {
      perItem[id] = state.pointOrder[index] === id;
    });
    const correct = spec.correctOrderIds.every((id) => perItem[id]);
    return {
      correct,
      perItem,
      summary: correct
        ? 'Thứ tự bạn chạm khớp với trình tự gợi ý.'
        : 'Đối chiếu thứ tự điểm đã chạm với vùng được tô trên sơ đồ.',
    };
  },
  Controls,
  Body,
  Overlay,
};
