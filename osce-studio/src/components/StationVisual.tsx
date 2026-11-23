import type { ReactNode } from 'react';
import type { Asset, Scene, Station } from '@/content/schema';
import { SceneSvg } from './SceneSvg';
import { Model3DCanvas, type ModelMarker } from './Model3DCanvas';

type Props = {
  station: Station;
  scene: Scene | null;
  sceneInner: string | null;
  assets: Asset[];
  overlay: ReactNode;
  modelMarkers?: ModelMarker[];
  onModelMarkerClick?: (id: string) => void;
};

function assetUrl(storagePath: string): string {
  return storagePath.startsWith('data:') ? storagePath : `/${storagePath.replace(/^\/+/, '')}`;
}

export function StationVisual({ station, scene, sceneInner, assets, overlay, modelMarkers = [], onModelMarkerClick }: Props) {
  const spec = station.interaction;
  const model3d = station.visual.model3dAssetId ? assets.find((asset) => asset.id === station.visual.model3dAssetId && asset.type === 'model3d') : undefined;
  const visualImage = station.visual.imageAssetId
    ? assets.find((asset) => asset.id === station.visual.imageAssetId)
    : undefined;

  if (model3d) {
    return (
      <div className="station-model-3d-stage">
        <Model3DCanvas src={assetUrl(model3d.storagePath)} title={station.visual.title} markers={modelMarkers} onMarkerClick={onModelMarkerClick} />
        <small>Model giải phẫu tương tác · xoay và phóng to để quan sát</small>
      </div>
    );
  }

  if (visualImage && station.visual.imageWidth && station.visual.imageHeight) {
    const maxStageHeight = 390;
    const stageWidth = Math.round((station.visual.imageWidth / station.visual.imageHeight) * maxStageHeight);
    return (
      <div className="image-region-stage" style={{ aspectRatio: `${station.visual.imageWidth} / ${station.visual.imageHeight}`, width: `min(100%, ${stageWidth}px)` }}>
        <img src={assetUrl(visualImage.storagePath)} alt={`${station.visual.title}: ${visualImage.title}`} draggable={false} />
        <svg viewBox={`0 0 ${station.visual.imageWidth} ${station.visual.imageHeight}`} preserveAspectRatio="none" role="group" aria-label={station.visual.title}>
          {overlay}
        </svg>
      </div>
    );
  }

  if (spec.type === 'image-region') {
    const image = assets.find((asset) => asset.id === spec.imageAssetId);
    if (!image) return <div className="image-region-missing">Chưa tìm thấy ảnh của trạm.</div>;

    const maxStageHeight = 390;
    const stageWidth = Math.round((spec.imageWidth / spec.imageHeight) * maxStageHeight);
    return (
      <div
        className="image-region-stage"
        style={{ aspectRatio: `${spec.imageWidth} / ${spec.imageHeight}`, width: `min(100%, ${stageWidth}px)` }}
      >
        <img src={assetUrl(image.storagePath)} alt={`${station.visual.title}: ${image.title}`} draggable={false} />
        <svg
          viewBox={`0 0 ${spec.imageWidth} ${spec.imageHeight}`}
          preserveAspectRatio="none"
          role="group"
          aria-label={station.visual.title}
        >
          {overlay}
        </svg>
      </div>
    );
  }

  if (!scene) return <div className="image-region-missing">Scene chưa được cấu hình.</div>;

  return (
    <SceneSvg scene={scene} inner={sceneInner ?? ''} ariaLabel={station.visual.title}>
      {overlay}
    </SceneSvg>
  );
}
