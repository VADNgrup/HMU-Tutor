import type { ReactNode } from 'react';
import type { Asset, InteractionSpec, Station } from '@/content/schema';

export type PracticeState = object;

export type Evaluation = {
  correct: boolean;
  perItem: Record<string, boolean>;
  summary: string;
};

export type ModuleProps<S, Spec> = {
  spec: Spec;
  state: S;
  onChange: (next: S) => void;
  /** true khi đã mở đáp án — không cho thao tác nữa. */
  locked: boolean;
  points: Station['visual']['points'];
  anchors: NonNullable<Station['visual']['sequenceAnchors']>;
  assets: Asset[];
};

export type OverlayProps<S, Spec> = ModuleProps<S, Spec> & {
  revealed: boolean;
};

export interface InteractionModule<S extends PracticeState, Spec extends InteractionSpec> {
  type: Spec['type'];
  label: string;
  init: (spec: Spec, saved?: S) => S;
  isComplete: (state: S, spec: Spec) => boolean;
  completionHint: (state: S, spec: Spec) => string;
  evaluate: (state: S, spec: Spec) => Evaluation;
  /** Cột phụ cạnh sơ đồ: chú giải / hướng dẫn nhanh. */
  Controls: (props: ModuleProps<S, Spec>) => ReactNode;
  /** Khu vực thao tác chính trong thẻ tương tác. */
  Body: (props: ModuleProps<S, Spec>) => ReactNode;
  /** Marker phủ trực tiếp lên SVG. */
  Overlay: (props: OverlayProps<S, Spec>) => ReactNode;
}
