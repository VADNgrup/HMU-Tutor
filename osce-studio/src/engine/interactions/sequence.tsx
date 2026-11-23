'use client';

import { useRef } from 'react';
import type { SequenceSpec } from '@/content/schema';
import type { Evaluation, InteractionModule, ModuleProps, OverlayProps } from '../types';

export type SequenceState = {
  order: number[];
  changed: boolean;
};

function initialOrder(spec: SequenceSpec): number[] {
  // Đảo thứ tự ban đầu để không lộ đáp án.
  return spec.items.map((_, index) => index).reverse();
}

function isInitialOrder(order: number[], spec: SequenceSpec): boolean {
  const initial = initialOrder(spec);
  return order.length === initial.length && order.every((value, index) => value === initial[index]);
}

function moveItem(state: SequenceState, from: number, to: number): SequenceState {
  if (to < 0 || to >= state.order.length || from === to) return state;
  const order = [...state.order];
  const [item] = order.splice(from, 1);
  order.splice(to, 0, item);
  return { order, changed: true };
}

function Controls({ spec, state }: ModuleProps<SequenceState, SequenceSpec>) {
  return (
    <div className="sequence-legend" aria-hidden="true">
      {spec.items.map((item, index) => (
        <div className="sequence-legend-row" key={item.id}>
          <b>{state.order.indexOf(index) + 1}</b>
          <span>{item.text}</span>
        </div>
      ))}
    </div>
  );
}

function Body({ spec, state, onChange, locked }: ModuleProps<SequenceState, SequenceSpec>) {
  const dragFrom = useRef<number | null>(null);

  return (
    <>
      <div className="order-list" role="list" aria-label="Các bước cần sắp xếp">
        {state.order.map((itemIndex, position) => {
          const item = spec.items[itemIndex];
          return (
            <div
              className="order-row"
              role="listitem"
              key={item.id}
              draggable={!locked}
              onDragStart={() => {
                dragFrom.current = position;
              }}
              onDragOver={(event) => {
                if (!locked) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragFrom.current !== null) {
                  onChange(moveItem(state, dragFrom.current, position));
                  dragFrom.current = null;
                }
              }}
            >
              <span className="order-number">{position + 1}</span>
              <span className="order-text">{item.text}</span>
              <span className="move-buttons">
                <button
                  type="button"
                  aria-label={`Đưa bước "${item.text}" lên`}
                  disabled={locked || position === 0}
                  onClick={() => onChange(moveItem(state, position, position - 1))}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Đưa bước "${item.text}" xuống`}
                  disabled={locked || position === state.order.length - 1}
                  onClick={() => onChange(moveItem(state, position, position + 1))}
                >
                  ↓
                </button>
              </span>
            </div>
          );
        })}
      </div>
      <p className="touch-count">Kéo-thả hoặc dùng mũi tên để đổi thứ tự · {spec.items.length} bước</p>
    </>
  );
}

function Overlay({ spec, state, anchors }: OverlayProps<SequenceState, SequenceSpec>) {
  return (
    <g aria-hidden="true">
      {anchors.map((anchor) => {
        const itemIndex = spec.items.findIndex((item) => item.id === anchor.stepId);
        if (itemIndex < 0) return null;
        const rank = state.order.indexOf(itemIndex) + 1;
        return (
          <g key={anchor.stepId} className="sequence-rank" transform={`translate(${anchor.x} ${anchor.y})`}>
            <circle r={14} />
            <text y={4}>{rank}</text>
          </g>
        );
      })}
    </g>
  );
}

export const sequence: InteractionModule<SequenceState, SequenceSpec> = {
  type: 'sequence',
  label: 'Sắp xếp bước',
  init: (spec, saved) => ({
    order: saved?.order ?? initialOrder(spec),
    changed: saved?.changed ?? false,
  }),
  isComplete: (state, spec) => state.changed && !isInitialOrder(state.order, spec),
  completionHint: () => 'Hãy tự sắp xếp lại ít nhất một bước trước khi mở đáp án.',
  evaluate: (state, spec): Evaluation => {
    const perItem: Record<string, boolean> = {};
    spec.correctOrderIds.forEach((id, index) => {
      perItem[id] = spec.items[state.order[index]]?.id === id;
    });
    const correct = spec.correctOrderIds.every((id) => perItem[id]);
    return {
      correct,
      perItem,
      summary: correct
        ? 'Thứ tự bạn xếp khớp với trình tự gợi ý.'
        : 'So sánh số thứ tự trên sơ đồ và các bước dưới đây.',
    };
  },
  Controls,
  Body,
  Overlay,
};
