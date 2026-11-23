'use client';

import type { ImageRegionSpec } from '@/content/schema';
import type { Evaluation, InteractionModule, ModuleProps, OverlayProps } from '../types';

export type ImageRegionState = {
  selectedRegionIds: string[];
};

function toggleRegion(state: ImageRegionState, id: string): ImageRegionState {
  return {
    selectedRegionIds: state.selectedRegionIds.includes(id)
      ? state.selectedRegionIds.filter((selectedId) => selectedId !== id)
      : [...state.selectedRegionIds, id],
  };
}

function Controls({ spec, state, onChange, locked }: ModuleProps<ImageRegionState, ImageRegionSpec>) {
  return (
    <>
      <div className="visual-legend image-region-legend" role="group" aria-label="Chọn vùng trên ảnh">
        {spec.regions.map((region, index) => {
          const selected = state.selectedRegionIds.includes(region.id);
          return (
            <button
              key={region.id}
              className={`visual-point ${selected ? 'selected' : ''}`}
              type="button"
              disabled={locked}
              onClick={() => onChange(toggleRegion(state, region.id))}
              aria-pressed={selected}
            >
              <b>{index + 1}</b>
              <span>{locked ? region.label : `Vùng ${index + 1}`}</span>
              {selected ? <i>✓</i> : null}
            </button>
          );
        })}
      </div>
      <div className="visual-selected-hint">
        {state.selectedRegionIds.length}/{spec.correctRegionIds.length} vùng đã chọn
      </div>
    </>
  );
}

function Body({ spec, state }: ModuleProps<ImageRegionState, ImageRegionSpec>) {
  const selected = state.selectedRegionIds
    .map((id) => spec.regions.findIndex((region) => region.id === id))
    .filter((index) => index >= 0)
    .map((index) => `Vùng ${index + 1}`);

  return (
    <div className="image-region-response" aria-live="polite">
      <strong>{state.selectedRegionIds.length} vùng đã chọn</strong>
      {selected.length ? <span>{selected.join(' · ')}</span> : <span>Chạm trực tiếp lên ảnh để chọn vùng.</span>}
    </div>
  );
}

function Overlay({ spec, state, onChange, revealed, locked }: OverlayProps<ImageRegionState, ImageRegionSpec>) {
  return (
    <g className="image-region-overlay">
      {spec.regions.map((region, index) => {
        const selected = state.selectedRegionIds.includes(region.id);
        const expected = revealed && spec.correctRegionIds.includes(region.id);
        const incorrect = revealed && selected && !expected;
        const classes = [
          'image-region-shape',
          selected ? 'selected' : '',
          expected ? 'expected' : '',
          incorrect ? 'incorrect' : '',
          locked ? 'is-locked' : '',
        ].filter(Boolean).join(' ');

        const activate = () => {
          if (!locked) onChange(toggleRegion(state, region.id));
        };

        return (
          <g
            key={region.id}
            className={classes}
            role="button"
            tabIndex={locked ? -1 : 0}
            aria-label={revealed ? region.label : `Vùng ${index + 1}`}
            aria-pressed={selected}
            aria-disabled={locked}
            onClick={activate}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                activate();
              }
            }}
          >
            <polygon points={region.vertices.map(([x, y]) => `${x},${y}`).join(' ')} />
            <text x={region.vertices.reduce((sum, point) => sum + point[0], 0) / region.vertices.length} y={region.vertices.reduce((sum, point) => sum + point[1], 0) / region.vertices.length}>
              {index + 1}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export const imageRegion: InteractionModule<ImageRegionState, ImageRegionSpec> = {
  type: 'image-region',
  label: 'Chọn vùng trên ảnh',
  init: (_spec, saved) => ({ selectedRegionIds: saved?.selectedRegionIds ?? [] }),
  isComplete: (state, spec) => state.selectedRegionIds.length === spec.correctRegionIds.length,
  completionHint: (_state, spec) => `Chọn ${spec.correctRegionIds.length} vùng trên ảnh trước khi mở đáp án.`,
  evaluate: (state, spec): Evaluation => {
    const selected = new Set(state.selectedRegionIds);
    const expected = new Set(spec.correctRegionIds);
    const perItem: Record<string, boolean> = {};
    spec.regions.forEach((region) => {
      perItem[region.id] = selected.has(region.id) === expected.has(region.id);
    });
    const correct = Object.values(perItem).every(Boolean);
    return {
      correct,
      perItem,
      summary: correct
        ? 'Bạn đã chọn đúng các vùng cần nhận diện.'
        : 'Đối chiếu các vùng đã chọn với phần đánh dấu trên ảnh và phần giải thích.',
    };
  },
  Controls,
  Body,
  Overlay,
};
