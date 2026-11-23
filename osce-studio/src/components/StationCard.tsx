'use client';

import Link from 'next/link';
import { disciplineInfo, workflowChip } from '@/content/display';
import type { Asset, Scene, Station } from '@/content/schema';
import { interactionLabels } from '@/engine/labels';
import { SceneSvg } from './SceneSvg';

type Props = {
  station: Station;
  assets: Asset[];
  preview: { scene: Scene; inner: string } | undefined;
  done: boolean;
};

export function StationCard({ station, assets, preview, done }: Props) {
  const discipline = disciplineInfo[station.discipline];
  const interaction = station.interaction;
  const imageAssetId = station.visual.imageAssetId ?? (interaction.type === 'image-region' ? interaction.imageAssetId : undefined);
  const imageAsset = imageAssetId ? assets.find((asset) => asset.id === imageAssetId) : undefined;
  return (
    <Link href={`/stations/${station.id}`} className="station-card" aria-label={`Mở trạm ${station.title}`}>
      <div className="card-top">
        <span className="subject-tag">
          <i className={`dot dot-${station.color}`} aria-hidden="true" />
          {discipline.name}
        </span>
        <span className="station-id">{station.code}</span>
      </div>

      <div className="card-visual-preview">
        {imageAsset ? (
          <img className="card-preview-image" src={imageAsset.storagePath.startsWith('data:') ? imageAsset.storagePath : `/${imageAsset.storagePath.replace(/^\/+/, '')}`} alt="" loading="lazy" />
        ) : preview ? <SceneSvg scene={preview.scene} inner={preview.inner} decorative /> : null}
        <span>2D · {interactionLabels[station.interaction.type]}</span>
      </div>

      <h3 className="card-title">{station.title}</h3>
      <p className="card-description">{station.description}</p>
      {station.workflow.status !== 'published' ? (
        <span className="card-draft-chip">{workflowChip[station.workflow.status]}</span>
      ) : null}

      <div className="card-footer">
        <span className="interaction-tag">{interactionLabels[station.interaction.type]}</span>
        <span className={`card-status ${done ? 'done' : ''}`}>{done ? '✓ Đã luyện' : 'Chưa bắt đầu'}</span>
      </div>
    </Link>
  );
}
