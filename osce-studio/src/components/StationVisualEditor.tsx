'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  assetSchema,
  interactionSchema,
  stationVisualSchema,
  type Asset,
  type InteractionSpec,
  type InteractionType,
  type Scene,
  type StationVisual,
} from '@/content/schema';
import type { Discipline } from '@/content/schema';
import type { StudioLibraryAsset } from '@/content/studio-assets';
import { Model3DCanvas } from './Model3DCanvas';

type Props = {
  stationId: string;
  discipline: Discipline;
  visual: StationVisual;
  interaction: InteractionSpec;
  scene: Scene | null;
  sceneInner: string | null;
  assetIds: string[];
  assets: Asset[];
  libraryAssets: StudioLibraryAsset[];
  libraryError?: string;
};

type DragTarget =
  | { kind: 'point'; index: number }
  | { kind: 'anchor'; index: number }
  | { kind: 'vertex'; regionIndex: number; vertexIndex: number };

type PendingImage = {
  file: File;
  dataUrl: string;
  filename: string;
  width: number;
  height: number;
  asset: Asset;
};

type PendingModel = {
  file: File;
  objectUrl: string;
  filename: string;
  asset: Asset;
};

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_MODEL_BYTES = 30 * 1024 * 1024;
const interactionNames: Record<InteractionType, string> = {
  'hotspot-sequence': 'Chạm các điểm theo thứ tự',
  sequence: 'Sắp xếp quy trình',
  'audio-count': 'Nghe và đếm',
  'image-region': 'Chọn vùng trên ảnh',
};

function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function parseVisual(value: string, fallback: StationVisual): StationVisual {
  try {
    const parsed = stationVisualSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

function parseInteraction(value: string, fallback: InteractionSpec): InteractionSpec {
  try {
    const parsed = interactionSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

function assetUrl(storagePath: string): string {
  return storagePath.startsWith('data:') || /^https?:\/\//.test(storagePath) ? storagePath : `/${storagePath.replace(/^\/+/, '')}`;
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Không đọc được ảnh.'));
    reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
    reader.readAsDataURL(file);
  });
}

function imageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('File được chọn không giải mã thành ảnh hợp lệ.'));
    image.src = dataUrl;
  });
}

function localFilename(stationId: string, name: string): string {
  const extension = name.split('.').pop()?.toLowerCase() || 'png';
  const safeExtension = ['png', 'jpg', 'jpeg', 'webp'].includes(extension) ? extension : 'png';
  return `${stationId}-image-${Date.now()}.${safeExtension}`;
}

export function StationVisualEditor({ stationId, discipline, visual: initialVisual, interaction: initialInteraction, scene, sceneInner, assetIds, assets, libraryAssets, libraryError = '' }: Props) {
  const [visualText, setVisualText] = useState(() => pretty(initialVisual));
  const [logicText, setLogicText] = useState(() => pretty(initialInteraction));
  const [assetRows, setAssetRows] = useState(assets);
  const [selectedAssetIds, setSelectedAssetIds] = useState(assetIds);
  const [assetPanel, setAssetPanel] = useState<'station' | 'library'>('library');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryFolder, setLibraryFolder] = useState('all');
  const [importingAssetId, setImportingAssetId] = useState('');
  const [uploadMode, setUploadMode] = useState<'file' | 'base64'>('file');
  const [pending, setPending] = useState<PendingImage | null>(null);
  const [pendingModel, setPendingModel] = useState<PendingModel | null>(null);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [active3DPlacementId, setActive3DPlacementId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [tool, setTool] = useState<'select' | 'point' | 'anchor' | 'region'>('select');
  const [selectedStepId, setSelectedStepId] = useState('');
  const [regionDraft, setRegionDraft] = useState<[number, number][]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const visual = useMemo(() => parseVisual(visualText, initialVisual), [visualText, initialVisual]);
  const interaction = useMemo(() => parseInteraction(logicText, initialInteraction), [logicText, initialInteraction]);

  useEffect(() => () => {
    if (pendingModel?.objectUrl) URL.revokeObjectURL(pendingModel.objectUrl);
  }, [pendingModel?.objectUrl]);

  const pendingAsset: Asset | null = pending ? {
    ...pending.asset,
    storagePath: uploadMode === 'base64'
      ? pending.dataUrl
      : `/api/station-assets/${stationId}/${pending.filename}`,
  } : null;
  const pendingModelAsset: Asset | null = pendingModel ? pendingModel.asset : null;
  const allAssets = [
    ...assetRows.filter((asset) => asset.id !== pendingAsset?.id && asset.id !== pendingModelAsset?.id),
    ...(pendingAsset ? [pendingAsset] : []),
    ...(pendingModelAsset ? [pendingModelAsset] : []),
  ];
  const includedAssets = allAssets.filter((asset) => selectedAssetIds.includes(asset.id));
  const interactionImage = interaction.type === 'image-region'
    ? includedAssets.find((asset) => asset.id === interaction.imageAssetId)
    : undefined;
  const image = visual.imageAssetId
    ? allAssets.find((asset) => asset.id === visual.imageAssetId)
    : interactionImage;
  const model3d = visual.model3dAssetId ? allAssets.find((asset) => asset.id === visual.model3dAssetId && asset.type === 'model3d') : undefined;
  const imageSize = visual.imageAssetId && visual.imageWidth && visual.imageHeight
    ? [visual.imageWidth, visual.imageHeight] as const
    : interaction.type === 'image-region' ? [interaction.imageWidth, interaction.imageHeight] as const : null;
  const viewBox = imageSize ? [0, 0, imageSize[0], imageSize[1]] as const : scene?.viewBox ?? null;
  const markerRadius = imageSize ? Math.max(10, imageSize[0] / 70) : viewBox ? Math.max(8, viewBox[2] / 30) : 10;
  const assetBeingEdited = allAssets.find((asset) => asset.id === (editingAssetId ?? pending?.asset.id ?? pendingModel?.asset.id));

  function assetIsInUse(id: string): boolean {
    return visual.imageAssetId === id || visual.model3dAssetId === id
      || (interaction.type === 'image-region' && interaction.imageAssetId === id)
      || (interaction.type === 'audio-count' && interaction.audioAssetId === id);
  }

  function removeAssetFromStation(id: string) {
    if (assetIsInUse(id)) {
      setUploadError('Asset đang được dùng làm nền hoặc trong câu hỏi. Hãy đổi/xóa tham chiếu trước khi gỡ khỏi trạm.');
      return;
    }
    setAssetRows((current) => current.filter((asset) => asset.id !== id));
    setSelectedAssetIds((current) => current.filter((assetId) => assetId !== id));
    setEditingAssetId((current) => current === id ? null : current);
    if (pending?.asset.id === id) setPending(null);
    if (pendingModel?.asset.id === id) setPendingModel(null);
  }

  function selectModelAsset(asset: Asset) {
    if (asset.type !== 'model3d') return;
    const sameModel = visual.model3dAssetId === asset.id;
    setSelectedAssetIds((current) => current.includes(asset.id) ? current : [...current, asset.id]);
    setVisualText(pretty({
      ...visual,
      scene: null,
      imageAssetId: undefined,
      imageWidth: undefined,
      imageHeight: undefined,
      model3dAssetId: asset.id,
      points: visual.points.map((point) => ({ ...point, x: 0, y: 0, position3D: sameModel ? point.position3D : undefined })),
      sequenceAnchors: visual.sequenceAnchors?.map((anchor) => ({ ...anchor, x: 0, y: 0, position3D: sameModel ? anchor.position3D : undefined })),
    }));
    if (interaction.type === 'image-region') {
      const point = { id: `point-${Date.now()}`, label: 'Điểm 1', x: 0, y: 0 };
      setVisualText(pretty({
        ...visual,
        scene: null,
        imageAssetId: undefined,
        imageWidth: undefined,
        imageHeight: undefined,
        model3dAssetId: asset.id,
        points: [point],
        sequenceAnchors: undefined,
      }));
      setLogicText(pretty({ type: 'hotspot-sequence', prompt: 'Chạm các cấu trúc trên mô hình 3D theo yêu cầu.', correctOrderIds: [point.id] }));
      setActive3DPlacementId(point.id);
    } else {
      setActive3DPlacementId(visual.points[0]?.id ?? visual.sequenceAnchors?.[0]?.stepId ?? null);
    }
    setTool('select');
    setAssetPanel('station');
  }

  function changeInteractionType(type: InteractionType) {
    if (type === interaction.type) return;
    if (type === 'image-region' && model3d) {
      setUploadError('Vẽ vùng polygon hiện chỉ hỗ trợ ảnh 2D. Chọn ảnh làm nền hoặc dùng hotspot trên model 3D.');
      return;
    }
    const prompt = type === 'hotspot-sequence' ? 'Chạm lần lượt vào các mốc theo yêu cầu của trạm.'
      : type === 'sequence' ? 'Sắp xếp các bước thực hành theo đúng trình tự.'
        : type === 'audio-count' ? 'Nghe và đếm số nhịp hoặc âm được phát.'
          : 'Chọn vùng giải phẫu phù hợp với yêu cầu.';
    if (type === 'hotspot-sequence') {
      const points = visual.points.length ? visual.points : [{
        id: `point-${Date.now()}`,
        label: 'Điểm 1',
        x: imageSize ? Math.round(imageSize[0] / 2) : viewBox ? viewBox[0] + viewBox[2] / 2 : 0,
        y: imageSize ? Math.round(imageSize[1] / 2) : viewBox ? viewBox[1] + viewBox[3] / 2 : 0,
      }];
      const positionedPoints = points;
      setVisualText(pretty({ ...visual, ...(image && imageSize ? { scene: null, model3dAssetId: undefined, imageAssetId: image.id, imageWidth: imageSize[0], imageHeight: imageSize[1] } : {}), points: positionedPoints, sequenceAnchors: undefined }));
      setLogicText(pretty({ type, prompt, correctOrderIds: positionedPoints.map((point) => point.id) }));
      if (model3d) setActive3DPlacementId(positionedPoints[0]?.id ?? null);
      setTool('select');
      return;
    }
    if (type === 'sequence') {
      const items = interaction.type === 'sequence' ? interaction.items : [
        { id: 'step-1', text: 'Bước 1' },
        { id: 'step-2', text: 'Bước 2' },
      ];
      setVisualText(pretty({ ...visual, ...(image && imageSize ? { scene: null, model3dAssetId: undefined, imageAssetId: image.id, imageWidth: imageSize[0], imageHeight: imageSize[1] } : {}), points: [], sequenceAnchors: items.map((item, index) => ({ stepId: item.id, x: viewBox ? viewBox[0] + viewBox[2] * (index + 1) / (items.length + 1) : 0, y: viewBox ? viewBox[1] + viewBox[3] / 2 : 0 })) }));
      setLogicText(pretty({ type, prompt, items, correctOrderIds: items.map((item) => item.id) }));
      if (model3d) setActive3DPlacementId(items[0]?.id ?? null);
      setTool('select');
      return;
    }
    if (type === 'audio-count') {
      const audio = includedAssets.find((asset) => asset.type === 'audio');
      if (!audio) {
        setUploadError('Cần thêm một tài nguyên audio vào trạm trước khi chọn mẫu nghe và đếm.');
        return;
      }
      setLogicText(pretty({ type, prompt, audioAssetId: audio.id, durationSeconds: 15, expectedCount: 1, tolerance: 0 }));
      setVisualText(pretty({ ...visual, ...(image && imageSize ? { scene: null, model3dAssetId: undefined, imageAssetId: image.id, imageWidth: imageSize[0], imageHeight: imageSize[1] } : {}), points: [], sequenceAnchors: undefined }));
      setTool('select');
      return;
    }
    if (!image || !imageSize) {
      setUploadError('Hãy thêm hoặc chọn ảnh trong thư viện tài nguyên trước.');
      return;
    }
    setVisualText(pretty({ ...visual, scene: null, model3dAssetId: undefined, imageAssetId: image.id, imageWidth: imageSize[0], imageHeight: imageSize[1], points: [], sequenceAnchors: undefined }));
    setLogicText(pretty({ type, prompt, imageAssetId: image.id, imageWidth: imageSize[0], imageHeight: imageSize[1], regions: [], correctRegionIds: [] }));
    setTool('region');
    setRegionDraft([]);
  }

  async function selectImageAsset(asset: Asset) {
    if (asset.type !== 'image') return;
    try {
      const dimensions = await imageDimensions(assetUrl(asset.storagePath));
      setSelectedAssetIds((current) => current.includes(asset.id) ? current : [...current, asset.id]);
      const oldBounds = viewBox;
      const scaleX = oldBounds ? dimensions.width / oldBounds[2] : 1;
      const scaleY = oldBounds ? dimensions.height / oldBounds[3] : 1;
      setVisualText(pretty({
        ...visual,
        scene: null,
        model3dAssetId: undefined,
        imageAssetId: asset.id,
        imageWidth: dimensions.width,
        imageHeight: dimensions.height,
        points: visual.points.map((point) => ({ ...point, x: oldBounds ? Math.round((point.x - oldBounds[0]) * scaleX) : Math.round(dimensions.width / 2), y: oldBounds ? Math.round((point.y - oldBounds[1]) * scaleY) : Math.round(dimensions.height / 2), position3D: undefined })),
        sequenceAnchors: visual.sequenceAnchors?.map((anchor) => ({ ...anchor, x: oldBounds ? Math.round((anchor.x - oldBounds[0]) * scaleX) : Math.round(dimensions.width / 2), y: oldBounds ? Math.round((anchor.y - oldBounds[1]) * scaleY) : Math.round(dimensions.height / 2), position3D: undefined })),
      }));
      if (interaction.type === 'image-region') {
        const sameImage = interaction.imageAssetId === asset.id;
        setLogicText(pretty({ ...interaction, imageAssetId: asset.id, imageWidth: dimensions.width, imageHeight: dimensions.height, regions: sameImage ? interaction.regions : [], correctRegionIds: sameImage ? interaction.correctRegionIds : [] }));
      }
      setUploadError('');
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Không đọc được kích thước ảnh.');
    }
  }

  function placeAt(x: number, y: number) {
    if (!viewBox) return;
    const [originX, originY, width, height] = viewBox;
    x = Math.round(Math.max(originX, Math.min(originX + width, x)) * 10) / 10;
    y = Math.round(Math.max(originY, Math.min(originY + height, y)) * 10) / 10;
    if (tool === 'point' && interaction.type === 'hotspot-sequence') {
      const id = `point-${Date.now()}`;
      const nextPoint = { id, label: `Điểm ${visual.points.length + 1}`, x, y };
      setVisualText(pretty({ ...visual, points: [...visual.points, nextPoint] }));
      setLogicText(pretty({ ...interaction, correctOrderIds: [...interaction.correctOrderIds, id] }));
    } else if (tool === 'anchor' && interaction.type === 'sequence' && selectedStepId) {
      const anchors = visual.sequenceAnchors ?? [];
      const found = anchors.some((anchor) => anchor.stepId === selectedStepId);
      setVisualText(pretty({ ...visual, sequenceAnchors: found
        ? anchors.map((anchor) => anchor.stepId === selectedStepId ? { stepId: selectedStepId, x, y } : anchor)
        : [...anchors, { stepId: selectedStepId, x, y }] }));
    } else if (tool === 'region' && interaction.type === 'image-region') {
      setRegionDraft((current) => [...current, [x, y]]);
    }
  }

  function finishRegion() {
    if (interaction.type !== 'image-region' || regionDraft.length < 3) return;
    const id = `region-${Date.now()}`;
    setLogicText(pretty({
      ...interaction,
      regions: [...interaction.regions, { id, label: `Vùng ${interaction.regions.length + 1}`, vertices: regionDraft }],
      correctRegionIds: interaction.regions.length ? interaction.correctRegionIds : [id],
    }));
    setRegionDraft([]);
  }

  function eventCoordinates(event: { clientX: number; clientY: number }): { x: number; y: number } | null {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    return { x: local.x, y: local.y };
  }

  function beginDrag(event: ReactPointerEvent<SVGGElement>, target: DragTarget) {
    event.preventDefault();
    event.stopPropagation();
    svgRef.current?.setPointerCapture(event.pointerId);
    setDragTarget(target);
  }

  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (!dragTarget || !viewBox) return;
    const coordinates = eventCoordinates(event);
    if (!coordinates) return;
    const [x0, y0, width, height] = viewBox;
    const point = {
      x: Math.round(Math.max(x0, Math.min(x0 + width, coordinates.x)) * 10) / 10,
      y: Math.round(Math.max(y0, Math.min(y0 + height, coordinates.y)) * 10) / 10,
    };

    if (dragTarget.kind === 'point') {
      const next = { ...visual, points: visual.points.map((item, index) => index === dragTarget.index ? { ...item, ...point } : item) };
      setVisualText(pretty(next));
    } else if (dragTarget.kind === 'anchor') {
      const anchors = visual.sequenceAnchors ?? [];
      const next = { ...visual, sequenceAnchors: anchors.map((item, index) => index === dragTarget.index ? { ...item, ...point } : item) };
      setVisualText(pretty(next));
    } else if (interaction.type === 'image-region') {
      const regions = interaction.regions.map((region, regionIndex) => regionIndex === dragTarget.regionIndex
        ? { ...region, vertices: region.vertices.map(([x, y], vertexIndex) => vertexIndex === dragTarget.vertexIndex ? [point.x, point.y] as [number, number] : [x, y] as [number, number]) }
        : region);
      setLogicText(pretty({ ...interaction, regions }));
    }
  }

  async function onImageSelected(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUploadError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setUploadError('Chỉ nhận ảnh PNG, JPEG hoặc WebP.');
      input.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError('Ảnh tối đa 6 MB để hỗ trợ lưu dạng Base64.');
      input.value = '';
      return;
    }
    try {
      const dataUrl = await readDataUrl(file);
      const dimensions = await imageDimensions(dataUrl);
      const filename = localFilename(stationId, file.name);
      const id = `${stationId}-image-${Date.now()}`;
      const asset = assetSchema.parse({
        id,
        stationId,
        type: 'image',
        title: file.name.replace(/\.[^.]+$/, ''),
        originalFilename: file.name,
        storagePath: `/api/station-assets/${stationId}/${filename}`,
        mimeType: file.type,
        sizeBytes: file.size,
        sourceUrl: null,
        author: 'Người tải lên',
        license: 'Chưa xác định',
        attribution: 'Tệp do người dùng tải lên; cần xác nhận nguồn và giấy phép trước khi xuất bản.',
        reviewStatus: 'draft',
        uploadedAt: new Date().toISOString(),
      });
      setPending({ file, dataUrl, filename, ...dimensions, asset });
      if (pendingModel) {
        URL.revokeObjectURL(pendingModel.objectUrl);
        setPendingModel(null);
      }
      setSelectedAssetIds((current) => current.includes(id) ? current : [...current, id]);
      const oldBounds = viewBox;
      const scaleX = oldBounds ? dimensions.width / oldBounds[2] : 1;
      const scaleY = oldBounds ? dimensions.height / oldBounds[3] : 1;
      const points = interaction.type === 'hotspot-sequence' && visual.points.length
        ? visual.points.map((point) => ({ ...point, x: oldBounds ? Math.round((point.x - oldBounds[0]) * scaleX) : Math.round(dimensions.width / 2), y: oldBounds ? Math.round((point.y - oldBounds[1]) * scaleY) : Math.round(dimensions.height / 2), position3D: undefined }))
        : [{ id: `point-${Date.now()}`, label: 'Điểm 1', x: Math.round(dimensions.width / 2), y: Math.round(dimensions.height / 2) }];
      const sequenceAnchors = interaction.type === 'sequence'
        ? visual.sequenceAnchors?.map((anchor) => ({ ...anchor, x: oldBounds ? Math.round((anchor.x - oldBounds[0]) * scaleX) : Math.round(dimensions.width / 2), y: oldBounds ? Math.round((anchor.y - oldBounds[1]) * scaleY) : Math.round(dimensions.height / 2), position3D: undefined }))
        : undefined;
      setVisualText(pretty({ ...visual, scene: null, model3dAssetId: undefined, imageAssetId: id, imageWidth: dimensions.width, imageHeight: dimensions.height, points, sequenceAnchors }));
      if (interaction.type === 'image-region') {
        setLogicText(pretty({ type: 'hotspot-sequence', prompt: interaction.prompt || 'Chọn các vị trí theo thứ tự yêu cầu.', correctOrderIds: points.map((point) => point.id) }));
        setTool('select');
      } else if (interaction.type === 'hotspot-sequence') {
        setLogicText(pretty({ ...interaction, correctOrderIds: points.map((point) => point.id) }));
      }
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Không đọc được ảnh.');
      input.value = '';
    }
  }

  function onModelSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_MODEL_BYTES) {
      setUploadError('Mô hình GLB tối đa 30 MB.');
      event.target.value = '';
      return;
    }
    if (!file.name.toLowerCase().endsWith('.glb')) {
      setUploadError('Chỉ hỗ trợ mô hình GLB tự chứa.');
      event.target.value = '';
      return;
    }
    const filename = `${stationId}-model-${Date.now()}.glb`;
    const id = `${stationId}-model-${Date.now()}`;
    const objectUrl = URL.createObjectURL(file);
    const asset = assetSchema.parse({
      id,
      stationId,
      type: 'model3d',
      title: file.name.replace(/\.glb$/i, ''),
      originalFilename: file.name,
      storagePath: `/api/station-assets/${stationId}/${filename}`,
      mimeType: 'model/gltf-binary',
      sizeBytes: file.size,
      sourceUrl: null,
      author: 'Người tải lên',
      license: 'Chưa xác định',
      attribution: 'Mô hình do người dùng tải lên; cần xác nhận nguồn và giấy phép trước khi chia sẻ hoặc xuất bản.',
      reviewStatus: 'draft',
      uploadedAt: new Date().toISOString(),
    });
    setPendingModel({ file, objectUrl, filename, asset });
    setPending(null);
    setUploadError('');
    selectModelAsset(asset);
  }

  function removePoint(index: number) {
    if (interaction.type !== 'hotspot-sequence' || visual.points.length <= 1) return;
    const id = visual.points[index]?.id;
    setVisualText(pretty({ ...visual, points: visual.points.filter((_, pointIndex) => pointIndex !== index) }));
    setLogicText(pretty({ ...interaction, correctOrderIds: interaction.correctOrderIds.filter((pointId) => pointId !== id) }));
  }

  function updatePointLabel(index: number, label: string) {
    setVisualText(pretty({ ...visual, points: visual.points.map((point, pointIndex) => pointIndex === index ? { ...point, label } : point) }));
  }

  function addHotspotPoint() {
    if (interaction.type !== 'hotspot-sequence') return;
    const point = { id: `point-${Date.now()}`, label: `Điểm ${visual.points.length + 1}`, x: 0, y: 0 };
    const points = [...visual.points, point];
    setVisualText(pretty({ ...visual, points }));
    setLogicText(pretty({ ...interaction, correctOrderIds: [...interaction.correctOrderIds, point.id] }));
    if (model3d) setActive3DPlacementId(point.id);
    else setTool('point');
  }

  function update3DPosition(position3D: [number, number, number]) {
    if (!active3DPlacementId || !model3d) return;
    if (interaction.type === 'hotspot-sequence') {
      setVisualText(pretty({
        ...visual,
        points: visual.points.map((point) => point.id === active3DPlacementId ? { ...point, position3D } : point),
      }));
    } else if (interaction.type === 'sequence') {
      setVisualText(pretty({
        ...visual,
        sequenceAnchors: (visual.sequenceAnchors ?? []).map((anchor) => anchor.stepId === active3DPlacementId ? { ...anchor, position3D } : anchor),
      }));
    }
    setUploadError('');
    setActive3DPlacementId(null);
  }

  function movePoint(index: number, offset: -1 | 1) {
    if (interaction.type !== 'hotspot-sequence') return;
    const target = index + offset;
    if (target < 0 || target >= visual.points.length) return;
    const points = [...visual.points];
    [points[index], points[target]] = [points[target], points[index]];
    setVisualText(pretty({ ...visual, points }));
    setLogicText(pretty({ ...interaction, correctOrderIds: points.map((point) => point.id) }));
  }

  function updateAsset(id: string, patch: Partial<Asset>) {
    if (pendingAsset?.id === id && pending) {
      setPending({ ...pending, asset: { ...pending.asset, ...patch } });
      return;
    }
    if (pendingModelAsset?.id === id && pendingModel) {
      setPendingModel({ ...pendingModel, asset: { ...pendingModel.asset, ...patch } });
      return;
    }
    setAssetRows((current) => current.map((asset) => asset.id === id ? { ...asset, ...patch } : asset));
  }

  const pointCount = visual.points.length;
  const anchorCount = visual.sequenceAnchors?.length ?? 0;
  const hasPolygons = interaction.type === 'image-region';
  const missing3DCoordinates = model3d
    ? visual.points.filter((point) => !point.position3D).length + (visual.sequenceAnchors ?? []).filter((anchor) => !anchor.position3D).length
    : 0;
  const coordinatesLabel = model3d ? `Model GLB · tọa độ xyz${missing3DCoordinates ? ` · còn ${missing3DCoordinates} mốc chưa đặt` : ''}` : imageSize ? `Ảnh ${imageSize[0]} × ${imageSize[1]} px` : scene ? `Scene · ${scene.label}` : 'Chưa có hình nền';
  const audioAssets = includedAssets.filter((asset) => asset.type === 'audio');
  const visibleLibraryAssets = libraryAssets.filter((asset) => {
    const matchesDiscipline = asset.discipline === discipline || asset.discipline === 'shared';
    const query = libraryQuery.trim().toLocaleLowerCase('vi');
    const matchesQuery = !query || `${asset.title} ${asset.description} ${asset.folderLabel} ${asset.author}`.toLocaleLowerCase('vi').includes(query);
    return matchesDiscipline && matchesQuery && (libraryFolder === 'all' || asset.folder === libraryFolder);
  });
  const libraryFolders = [...new Map(libraryAssets.filter((asset) => asset.discipline === discipline || asset.discipline === 'shared').map((asset) => [asset.folder, asset.folderLabel])).entries()];

  async function importLibraryAsset(libraryAsset: StudioLibraryAsset) {
    setUploadError('');
    setImportingAssetId(libraryAsset.id);
    try {
      const response = await fetch(`/api/station-bank/${encodeURIComponent(stationId)}/assets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: libraryAsset.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không thể thêm tài nguyên vào trạm.');
      const imported = assetSchema.parse(data.item) as Asset;
      setAssetRows((current) => current.some((asset) => asset.id === imported.id) ? current : [...current, imported]);
      setSelectedAssetIds((current) => current.includes(imported.id) ? current : [...current, imported.id]);
      setAssetPanel('station');
      if (imported.type === 'model3d') selectModelAsset(imported);
      else if (imported.type === 'image') await selectImageAsset(imported);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Không thể thêm tài nguyên vào trạm.');
    } finally {
      setImportingAssetId('');
    }
  }

  return (
    <div className="station-studio">
      <aside className="studio-assets-panel">
        <div className="studio-panel-heading"><strong>Thư viện tài nguyên</strong><small>Thêm ảnh hoặc model 3D vào trạm</small></div>
        <div className="studio-asset-tabs" role="tablist" aria-label="Nguồn tài nguyên">
          <button type="button" role="tab" aria-selected={assetPanel === 'library'} className={assetPanel === 'library' ? 'is-active' : ''} onClick={() => setAssetPanel('library')}>Thư viện</button>
          <button type="button" role="tab" aria-selected={assetPanel === 'station'} className={assetPanel === 'station' ? 'is-active' : ''} onClick={() => setAssetPanel('station')}>Trong trạm · {assetRows.length + (pendingAsset ? 1 : 0) + (pendingModelAsset ? 1 : 0)}</button>
        </div>
        {uploadError ? <p className="form-error" role="alert">{uploadError}</p> : null}
        {assetPanel === 'station' ? <>
          <label className="studio-upload-button">＋ Tải ảnh lên<input type="file" name={uploadMode === 'file' && pending ? 'imageUpload' : undefined} accept="image/png,image/jpeg,image/webp" onChange={(event) => void onImageSelected(event)} /></label>
          <label className="studio-upload-button">＋ Tải model 3D GLB<input type="file" name={pendingModel ? 'modelUpload' : undefined} accept=".glb,model/gltf-binary,application/octet-stream" onChange={onModelSelected} /></label>
          <label className="studio-storage-mode">Lưu ảnh
            <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as 'file' | 'base64')}>
              <option value="file">Trong package assets/</option><option value="base64">Nhúng Base64</option>
            </select>
          </label>
          {uploadMode === 'file' && pending ? <input type="hidden" name="imageFilename" value={pending.filename} /> : null}
          {pendingModel ? <input type="hidden" name="modelFilename" value={pendingModel.filename} /> : null}
          {uploadMode === 'base64' ? <small className="studio-note">Base64 giúp gói trạm tự chứa, nhưng làm tăng kích thước package.</small> : null}
          <div className="studio-asset-list">
            {assetRows.map((asset) => (
              <article className={`studio-asset ${visual.imageAssetId === asset.id || visual.model3dAssetId === asset.id ? 'is-selected' : ''}`} key={asset.id} draggable={asset.type === 'image' || asset.type === 'model3d'} onDragStart={(event) => { event.dataTransfer.setData('application/x-station-asset', asset.id); }}>
                {asset.type === 'image' ? <img src={assetUrl(asset.storagePath)} alt="" /> : <span className="studio-asset-icon">{asset.type === 'audio' ? '♫' : asset.type === 'video' ? '▶' : asset.type === 'model3d' ? '3D' : '▤'}</span>}
                <div className="studio-asset-copy"><b>{asset.title}</b><small>{asset.originalFilename}</small></div>
                <div className="studio-asset-actions">
                  <button type="button" onClick={() => asset.type === 'image' ? void selectImageAsset(asset) : asset.type === 'model3d' ? selectModelAsset(asset) : setSelectedAssetIds((current) => current.includes(asset.id) ? current : [...current, asset.id])}>{asset.type === 'image' ? 'Dùng ảnh 2D' : asset.type === 'model3d' ? 'Dùng model 3D' : 'Thêm'}</button>
                  <button type="button" onClick={() => setEditingAssetId((current) => current === asset.id ? null : asset.id)}>Sửa</button>
                  <button type="button" className="is-danger" disabled={assetIsInUse(asset.id)} title={assetIsInUse(asset.id) ? 'Đang được trạm sử dụng' : 'Xóa khỏi package của trạm'} onClick={() => removeAssetFromStation(asset.id)}>Xóa</button>
                </div>
              </article>
            ))}
            {pendingAsset ? <article className="studio-asset is-selected is-pending"><img src={pending?.dataUrl} alt="" /><div className="studio-asset-copy"><b>{pendingAsset.title}</b><small>{pendingAsset.originalFilename} · {uploadMode === 'base64' ? 'Base64' : 'Sẽ lưu vào assets/'}</small></div><div className="studio-asset-actions"><button type="button" onClick={() => setEditingAssetId(pendingAsset.id)}>Sửa thông tin</button></div></article> : null}
            {pendingModelAsset ? <article className="studio-asset is-selected is-pending"><span className="studio-asset-icon">3D</span><div className="studio-asset-copy"><b>{pendingModelAsset.title}</b><small>{pendingModelAsset.originalFilename} · GLB</small></div><div className="studio-asset-actions"><button type="button" onClick={() => setEditingAssetId(pendingModelAsset.id)}>Sửa thông tin</button></div></article> : null}
            {assetRows.length === 0 && !pending && !pendingModel ? <div className="studio-assets-empty">Chưa có tài nguyên. Tải ảnh/model hoặc chọn từ thư viện.</div> : null}
          </div>
        </> : <>
          {libraryError ? <p className="form-error" role="status">{libraryError}</p> : null}
          <input className="studio-library-search" aria-label="Tìm trong thư viện tài nguyên" type="search" value={libraryQuery} onChange={(event) => setLibraryQuery(event.target.value)} placeholder="Tìm hình, nhóm tài nguyên…" />
          <select className="studio-library-folder" aria-label="Lọc nhóm tài nguyên" value={libraryFolder} onChange={(event) => setLibraryFolder(event.target.value)}>
            <option value="all">Tất cả nhóm</option>{libraryFolders.map(([folder, label]) => <option key={folder} value={folder}>{label}</option>)}
          </select>
          <div className="studio-asset-list studio-library-list">
            {visibleLibraryAssets.map((asset) => (
              <article className="studio-asset studio-library-asset" key={asset.id}>
                <img src={asset.previewUrl} alt="" loading="lazy" onError={(event) => { if (asset.fallbackPreviewUrl && event.currentTarget.src !== new URL(asset.fallbackPreviewUrl, window.location.origin).href) event.currentTarget.src = asset.fallbackPreviewUrl; }} />
                <div className="studio-asset-copy"><b>{asset.title}</b><small>{asset.folderLabel} · {asset.author}</small><small>{asset.license}</small></div>
                <button type="button" onClick={() => void importLibraryAsset(asset)} disabled={importingAssetId === asset.id}>{importingAssetId === asset.id ? 'Đang thêm…' : asset.type === 'model3d' ? 'Thêm model 3D' : 'Thêm vào trạm'}</button>
                {asset.sourceUrl ? <a className="studio-asset-source" href={asset.sourceUrl} target="_blank" rel="noreferrer">Xem nguồn ↗</a> : null}
              </article>
            ))}
            {visibleLibraryAssets.length === 0 ? <div className="studio-assets-empty">Không tìm thấy tài nguyên trong nhóm này.</div> : null}
          </div>
          <small className="studio-note">Tài nguyên được sao chép vào package của trạm. Kiểm tra nguồn, giấy phép và nội dung chuyên môn trước khi xuất bản.</small>
        </>}
        {assetBeingEdited ? <div className="studio-asset-metadata">
          <strong>Sửa metadata · {assetBeingEdited.type === 'model3d' ? 'Model 3D' : 'Asset'}</strong>
          <label>Tên<input value={assetBeingEdited.title} onChange={(event) => updateAsset(assetBeingEdited.id, { title: event.target.value })} /></label>
          <label>Tác giả<input value={assetBeingEdited.author} onChange={(event) => updateAsset(assetBeingEdited.id, { author: event.target.value })} /></label>
          <label>Giấy phép<input value={assetBeingEdited.license} onChange={(event) => updateAsset(assetBeingEdited.id, { license: event.target.value })} /></label>
          <label>Ghi công<textarea rows={2} value={assetBeingEdited.attribution} onChange={(event) => updateAsset(assetBeingEdited.id, { attribution: event.target.value })} /></label>
          <small>Metadata sẽ được lưu cùng package khi nhấn “Lưu trạm”.</small>
        </div> : null}
      </aside>

      <section className="studio-workspace">
        <div className="studio-canvas-heading"><div><strong>{visual.title}</strong><small>{coordinatesLabel}</small></div><span>{interactionNames[interaction.type]}</span></div>
        <div className="studio-toolbar">
          {interaction.type === 'hotspot-sequence' ? <button type="button" className={tool === 'point' ? 'is-active' : ''} onClick={() => model3d ? addHotspotPoint() : setTool(tool === 'point' ? 'select' : 'point')}>{model3d ? '＋ Thêm marker 3D' : '＋ Đặt điểm'}</button> : null}
          {interaction.type === 'sequence' ? <><select aria-label="Chọn bước để đặt" value={selectedStepId} onChange={(event) => { setSelectedStepId(event.target.value); if (model3d) setActive3DPlacementId(event.target.value); else setTool('anchor'); }}><option value="">Chọn bước để đặt</option>{interaction.items.map((item) => <option key={item.id} value={item.id}>{item.text}</option>)}</select>{!model3d ? <button type="button" className={tool === 'anchor' ? 'is-active' : ''} onClick={() => setTool('anchor')}>⌖ Đặt bước lên hình</button> : null}</> : null}
          {interaction.type === 'image-region' ? <><button type="button" className={tool === 'region' ? 'is-active' : ''} onClick={() => { setTool('region'); setRegionDraft([]); }}>⌑ Vẽ vùng</button><button type="button" onClick={finishRegion} disabled={regionDraft.length < 3}>Hoàn tất vùng ({regionDraft.length} điểm)</button></> : null}
          {!model3d ? <button type="button" onClick={() => setTool('select')}>↖ Chọn / kéo</button> : null}
          <span>{pointCount} điểm · {anchorCount} mốc{hasPolygons ? ` · ${interaction.regions.length} vùng` : ''}</span>
        </div>
        {model3d ? (
          <div className="studio-canvas-wrap model-3d-canvas-wrap" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const id = event.dataTransfer.getData('application/x-station-asset'); const asset = allAssets.find((item) => item.id === id); if (asset?.type === 'model3d') selectModelAsset(asset); }}>
            <Model3DCanvas
              src={pendingModel?.asset.id === model3d.id ? pendingModel.objectUrl : assetUrl(model3d.storagePath)}
              title={visual.title}
              editMode
              placementEnabled={Boolean(active3DPlacementId)}
              activePlacementId={active3DPlacementId}
              onSurfacePick={update3DPosition}
              onMarkerClick={setActive3DPlacementId}
              markers={[
                ...visual.points.map((point, index) => ({ id: point.id, label: point.label, number: String(index + 1), position3D: point.position3D, tone: 'idle' as const })),
                ...(visual.sequenceAnchors ?? []).map((anchor, index) => ({ id: anchor.stepId, label: anchor.stepId, number: String(index + 1), position3D: anchor.position3D, tone: 'anchor' as const })),
              ]}
            />
          </div>
        ) : viewBox && (image || scene) ? (
          <div className={`studio-canvas-wrap ${image ? 'has-image' : ''}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const id = event.dataTransfer.getData('application/x-station-asset'); const asset = allAssets.find((item) => item.id === id); if (asset?.type === 'image') void selectImageAsset(asset); else if (asset?.type === 'model3d') selectModelAsset(asset); }}>
            <div className={`station-visual-canvas ${image ? 'is-image' : ''}`} style={imageSize ? { aspectRatio: `${imageSize[0]} / ${imageSize[1]}` } : undefined}>
              {image && imageSize ? <img src={assetUrl(image.storagePath)} alt={visual.title} draggable={false} /> : null}
              <svg ref={svgRef} className="station-visual-editor-svg" viewBox={viewBox.join(' ')} preserveAspectRatio="xMidYMid meet" role="group" aria-label={`Studio ${visual.title}`} onClick={(event) => { if (tool !== 'select' && event.target === event.currentTarget) { const point = eventCoordinates(event); if (point) placeAt(point.x, point.y); } }} onPointerMove={onPointerMove} onPointerUp={() => setDragTarget(null)} onPointerCancel={() => setDragTarget(null)}>
                {!image && sceneInner ? <g dangerouslySetInnerHTML={{ __html: sceneInner }} /> : null}
                {interaction.type === 'image-region' ? interaction.regions.map((region, regionIndex) => <g key={region.id} className="station-editor-region"><polygon points={region.vertices.map(([x, y]) => `${x},${y}`).join(' ')} />{region.vertices.map(([x, y], vertexIndex) => <g key={`${region.id}-${vertexIndex}`} className="station-editor-handle" onPointerDown={(event) => beginDrag(event, { kind: 'vertex', regionIndex, vertexIndex })}><circle cx={x} cy={y} r={markerRadius} /><text x={x} y={y} fontSize={markerRadius}>{vertexIndex + 1}</text></g>)}</g>) : null}
                {regionDraft.length ? <polyline className="station-editor-region-draft" points={regionDraft.map(([x, y]) => `${x},${y}`).join(' ')} /> : null}
                {visual.points.map((point, index) => <g key={point.id} className="station-editor-handle" onPointerDown={(event) => beginDrag(event, { kind: 'point', index })}><circle cx={point.x} cy={point.y} r={markerRadius} /><text x={point.x} y={point.y} fontSize={markerRadius}>{index + 1}</text><title>{point.label}</title></g>)}
                {(visual.sequenceAnchors ?? []).map((anchor, index) => <g key={anchor.stepId} className="station-editor-handle is-anchor" onPointerDown={(event) => beginDrag(event, { kind: 'anchor', index })}><circle cx={anchor.x} cy={anchor.y} r={markerRadius} /><text x={anchor.x} y={anchor.y} fontSize={markerRadius}>{index + 1}</text></g>)}
                {regionDraft.map(([x, y], index) => <circle key={`draft-${index}`} className="station-editor-region-point" cx={x} cy={y} r={markerRadius / 2} />)}
              </svg>
            </div>
          </div>
        ) : <div className="studio-canvas-empty">Kéo ảnh hoặc model từ thư viện vào đây, hoặc chọn một scene.</div>}
        <p className="studio-canvas-tip">{model3d ? (active3DPlacementId ? 'Xoay mô hình rồi chạm vào bề mặt để lưu tọa độ xyz cho marker đang chọn.' : 'Xoay/phóng to model. Chọn “Đặt” cạnh marker hoặc bước, rồi chạm bề mặt để định vị.') : tool === 'point' ? 'Nhấn vào hình để thêm điểm. Kéo các điểm để chỉnh vị trí.' : tool === 'region' ? 'Nhấn ít nhất 3 điểm để vẽ vùng, rồi chọn “Hoàn tất vùng”.' : tool === 'anchor' ? 'Nhấn vào hình để đặt mốc cho bước đang chọn.' : 'Kéo asset vào khung để đặt làm nền. Kéo marker để chỉnh vị trí.'}</p>
      </section>

      <aside className="studio-inspector">
        <div className="studio-panel-heading"><strong>Cấu hình trạm</strong><small>Mẫu tương tác và nội dung câu hỏi</small></div>
        <label>Tiêu đề hình<input value={visual.title} onChange={(event) => setVisualText(pretty({ ...visual, title: event.target.value }))} /></label>
        <label>Hướng dẫn ngắn<textarea rows={2} value={visual.instruction} onChange={(event) => setVisualText(pretty({ ...visual, instruction: event.target.value }))} /></label>
        <label>Mẫu tương tác<select value={interaction.type} onChange={(event) => changeInteractionType(event.target.value as InteractionType)}>{(Object.keys(interactionNames) as InteractionType[]).map((type) => <option key={type} value={type}>{interactionNames[type]}</option>)}</select></label>
        <label>Câu hỏi / hướng dẫn<textarea rows={3} required value={interaction.prompt} onChange={(event) => setLogicText(pretty({ ...interaction, prompt: event.target.value }))} /></label>

        {interaction.type === 'hotspot-sequence' ? <div className="studio-question-builder">
          <div className="studio-builder-heading"><strong>Đáp án · thứ tự các điểm</strong><small>{model3d ? 'Đặt từng marker lên bề mặt 3D' : 'Kéo marker hoặc sắp xếp bằng nút mũi tên'}</small></div>
          {visual.points.map((point, index) => <div className={`studio-question-item ${model3d ? 'has-model-action' : ''}`} key={point.id}>
            <span className="studio-order-number">{index + 1}</span>
            <input aria-label={`Tên điểm ${index + 1}`} value={point.label} onChange={(event) => updatePointLabel(index, event.target.value)} />
            {model3d ? <button type="button" aria-label={`Đặt ${point.label} lên model 3D`} className={active3DPlacementId === point.id ? 'is-placement-active' : ''} onClick={() => setActive3DPlacementId(point.id)}>⌖</button> : null}
            <button type="button" aria-label="Lên" onClick={() => movePoint(index, -1)} disabled={index === 0}>↑</button>
            <button type="button" aria-label="Xuống" onClick={() => movePoint(index, 1)} disabled={index === visual.points.length - 1}>↓</button>
            <button type="button" aria-label="Xóa điểm" onClick={() => removePoint(index)} disabled={visual.points.length <= 1}>×</button>
          </div>)}
          {!model3d ? <button type="button" className="studio-add-item" onClick={addHotspotPoint}>＋ Thêm điểm trên hình</button> : null}
        </div> : null}

        {interaction.type === 'sequence' ? <div className="studio-question-builder">
          <div className="studio-builder-heading"><strong>Các bước theo đáp án</strong><small>{model3d ? 'Mốc mỗi bước lưu tọa độ xyz' : 'Thứ tự ở đây là đáp án đúng'}</small></div>
          {interaction.items.map((item, index) => <div className={`studio-question-item ${model3d ? 'has-model-action' : ''}`} key={item.id}>
            <span className="studio-order-number">{index + 1}</span>
            <input aria-label={`Nội dung bước ${index + 1}`} value={item.text} onChange={(event) => { const items = interaction.items.map((current) => current.id === item.id ? { ...item, text: event.target.value } : current); setLogicText(pretty({ ...interaction, items })); }} />
            {model3d ? <button type="button" aria-label={`Đặt mốc cho ${item.text}`} className={active3DPlacementId === item.id ? 'is-placement-active' : ''} onClick={() => setActive3DPlacementId(item.id)}>⌖</button> : null}
            <button type="button" aria-label="Lên" disabled={index === 0} onClick={() => { const items = [...interaction.items]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; setLogicText(pretty({ ...interaction, items, correctOrderIds: items.map((entry) => entry.id) })); }}>↑</button>
            <button type="button" aria-label="Xuống" disabled={index === interaction.items.length - 1} onClick={() => { const items = [...interaction.items]; [items[index + 1], items[index]] = [items[index], items[index + 1]]; setLogicText(pretty({ ...interaction, items, correctOrderIds: items.map((entry) => entry.id) })); }}>↓</button>
            <button type="button" aria-label="Xóa bước" disabled={interaction.items.length <= 2} onClick={() => { const items = interaction.items.filter((entry) => entry.id !== item.id); setLogicText(pretty({ ...interaction, items, correctOrderIds: items.map((entry) => entry.id) })); setVisualText(pretty({ ...visual, sequenceAnchors: visual.sequenceAnchors?.filter((anchor) => anchor.stepId !== item.id) })); }}>×</button>
          </div>)}
          <button type="button" className="studio-add-item" onClick={() => {
            const id = `step-${Date.now()}`;
            const items = [...interaction.items, { id, text: `Bước ${interaction.items.length + 1}` }];
            setLogicText(pretty({ ...interaction, items, correctOrderIds: items.map((item) => item.id) }));
            if (model3d) {
              setVisualText(pretty({ ...visual, sequenceAnchors: [...(visual.sequenceAnchors ?? []), { stepId: id, x: 0, y: 0 }] }));
              setActive3DPlacementId(id);
            }
          }}>＋ Thêm bước</button>
        </div> : null}

        {interaction.type === 'audio-count' ? <div className="studio-question-builder"><strong>Thiết lập audio</strong><label>Tệp âm thanh<select value={interaction.audioAssetId} onChange={(event) => setLogicText(pretty({ ...interaction, audioAssetId: event.target.value }))}>{audioAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.title}</option>)}</select></label><label>Số nhịp / âm cần đếm<input type="number" min={1} max={600} value={interaction.expectedCount} onChange={(event) => setLogicText(pretty({ ...interaction, expectedCount: Number(event.target.value) }))} /></label><label>Thời lượng phát (giây)<input type="number" min={1} max={600} value={interaction.durationSeconds} onChange={(event) => setLogicText(pretty({ ...interaction, durationSeconds: Number(event.target.value) }))} /></label></div> : null}

        {interaction.type === 'image-region' ? <div className="studio-question-builder"><div className="studio-builder-heading"><strong>Các vùng cần chọn</strong><small>Vẽ ít nhất hai vùng trên ảnh</small></div>{interaction.regions.map((region) => <div className="studio-question-item" key={region.id}><input value={region.label} aria-label="Tên vùng ảnh" onChange={(event) => setLogicText(pretty({ ...interaction, regions: interaction.regions.map((item) => item.id === region.id ? { ...item, label: event.target.value } : item) }))} /><label className="studio-correct-region"><input type="checkbox" checked={interaction.correctRegionIds.includes(region.id)} onChange={(event) => { const ids = event.target.checked ? [...interaction.correctRegionIds, region.id] : interaction.correctRegionIds.filter((id) => id !== region.id); setLogicText(pretty({ ...interaction, correctRegionIds: ids })); }} /> Đúng</label><button type="button" aria-label="Xóa vùng" onClick={() => setLogicText(pretty({ ...interaction, regions: interaction.regions.filter((item) => item.id !== region.id), correctRegionIds: interaction.correctRegionIds.filter((id) => id !== region.id) }))}>×</button></div>)}<button type="button" className="studio-add-item" onClick={() => { setTool('region'); setRegionDraft([]); }}>＋ Vẽ vùng mới</button></div> : null}

        <input type="hidden" name="assetIds" value={includedAssets.map((asset) => asset.id).join('\n')} />
        <input type="hidden" name="assetsJson" value={JSON.stringify(includedAssets)} />
        <input type="hidden" name="visualJson" value={visualText} />
        <input type="hidden" name="logicJson" value={logicText} />
      </aside>
      {dragTarget ? <p className="station-visual-drag-hint" role="status">Đang kéo điểm — thả chuột để hoàn tất.</p> : null}
    </div>
  );
}
