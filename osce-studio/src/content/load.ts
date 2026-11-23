import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  assetSchema,
  sceneSchema,
  stationSchema,
  stationConfigSchema,
  stationBankIndexSchema,
  stationPackageManifestSchema,
  interactionSchema,
  type Asset,
  type Scene,
  type Station,
} from './schema';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'data');
const STATIONS_DIR = path.join(ROOT, 'stations');
const PUBLIC_DIR = path.join(ROOT, 'public');

export type Content = {
  stations: Station[];
  assets: Asset[];
  scenes: Scene[];
  stationsById: Map<string, Station>;
  assetsById: Map<string, Asset>;
  scenesById: Map<string, Scene>;
};

export class ContentError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Nội dung không hợp lệ:\n- ${issues.join('\n- ')}`);
    this.name = 'ContentError';
  }
}

async function readJsonFile(file: string, label: string): Promise<unknown> {
  const raw = await readFile(file, 'utf8');
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ContentError([`${label}: không phải JSON hợp lệ`]);
  }
}

async function readStationPackages(): Promise<{ stations: unknown[]; assets: unknown[] }> {
  const indexRaw = await readJsonFile(path.join(STATIONS_DIR, 'index.json'), 'stations/index.json');
  const indexResult = stationBankIndexSchema.safeParse(indexRaw);
  if (!indexResult.success) {
    throw new ContentError(indexResult.error.issues.map((issue) => `stations/index.json: ${issue.path.join('.')} — ${issue.message}`));
  }

  const directories = await readdir(STATIONS_DIR, { withFileTypes: true });
  const packageDirs = new Set(directories.filter((entry) => entry.isDirectory()).map((entry) => entry.name));
  const declared = new Set(indexResult.data.stations);
  const issues: string[] = [];
  for (const id of packageDirs) if (!declared.has(id)) issues.push(`stations/${id}: package chưa có trong stations/index.json`);
  for (const id of declared) if (!packageDirs.has(id)) issues.push(`stations/${id}: thiếu folder theo stations/index.json`);
  if (issues.length) throw new ContentError(issues);

  const stationRecords: unknown[] = [];
  const assetRecords: unknown[] = [];
  for (const id of indexResult.data.stations) {
    const dir = path.join(STATIONS_DIR, id);
    const [manifestRaw, configRaw, logicRaw, assetsRaw] = await Promise.all([
      readJsonFile(path.join(dir, 'manifest.json'), `stations/${id}/manifest.json`),
      readJsonFile(path.join(dir, 'config.json'), `stations/${id}/config.json`),
      readJsonFile(path.join(dir, 'logic.json'), `stations/${id}/logic.json`),
      readJsonFile(path.join(dir, 'assets.json'), `stations/${id}/assets.json`),
    ]);

    const manifest = stationPackageManifestSchema.safeParse(manifestRaw);
    const config = stationConfigSchema.safeParse(configRaw);
    const logic = interactionSchema.safeParse(logicRaw);
    const assets = assetSchema.array().safeParse(assetsRaw);
    const packageIssues: string[] = [];
    if (!manifest.success) packageIssues.push(...manifest.error.issues.map((issue) => `stations/${id}/manifest.json: ${issue.path.join('.')} — ${issue.message}`));
    else if (manifest.data.id !== id) packageIssues.push(`stations/${id}/manifest.json: id phải trùng tên thư mục`);
    if (!config.success) packageIssues.push(...config.error.issues.map((issue) => `stations/${id}/config.json: ${issue.path.join('.')} — ${issue.message}`));
    if (!logic.success) packageIssues.push(...logic.error.issues.map((issue) => `stations/${id}/logic.json: ${issue.path.join('.')} — ${issue.message}`));
    if (!assets.success) packageIssues.push(...assets.error.issues.map((issue) => `stations/${id}/assets.json: ${issue.path.join('.')} — ${issue.message}`));
    if (manifest.success && config.success && (config.data.id !== id || config.data.code !== manifest.data.code)) {
      packageIssues.push(`stations/${id}: id/code trong manifest.json và config.json không khớp`);
    }
    if (assets.success && assets.data.some((asset) => asset.stationId !== id)) {
      packageIssues.push(`stations/${id}/assets.json: tất cả asset phải có stationId trùng tên thư mục`);
    }
    if (!manifest.success || !config.success || !logic.success || !assets.success || packageIssues.length) {
      throw new ContentError(packageIssues);
    }

    stationRecords.push({ ...config.data, interaction: logic.data });
    assetRecords.push(...assets.data);
  }
  return { stations: stationRecords, assets: assetRecords };
}

function collectIssues(label: string, result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }): string[] {
  if (result.success || !result.error) return [];
  return result.error.issues.map((issue) => {
    const where = issue.path.length ? issue.path.join('.') : '(root)';
    return `${label}: ${where} — ${issue.message}`;
  });
}

function isInside(viewBox: readonly number[], x: number, y: number): boolean {
  const [vx, vy, vw, vh] = viewBox;
  return x >= vx && x <= vx + vw && y >= vy && y <= vy + vh;
}

export function validateContentReferences(stations: Station[], assets: Asset[], scenes: Scene[]): string[] {
  const issues: string[] = [];
  const sceneIds = new Set(scenes.map((scene) => scene.id));
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));

  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();

  for (const station of stations) {
    if (seenIds.has(station.id)) issues.push(`station ${station.id}: id bị trùng`);
    seenIds.add(station.id);
    if (seenCodes.has(station.code)) issues.push(`station ${station.id}: code "${station.code}" bị trùng`);
    seenCodes.add(station.code);

    const scene = station.visual.scene ? scenes.find((item) => item.id === station.visual.scene) : undefined;
    if (station.visual.scene && !scene) {
      issues.push(`station ${station.id}: visual.scene "${station.visual.scene}" không có trong data/scenes.json`);
    } else if (!station.visual.scene && !station.visual.imageAssetId && !station.visual.model3dAssetId && station.interaction.type !== 'image-region') {
      issues.push(`station ${station.id}: cần visual.scene với kiểu tương tác này`);
    } else if (station.visual.imageAssetId) {
      const image = assetsById.get(station.visual.imageAssetId);
      if (!image) issues.push(`station ${station.id}: visual.imageAssetId "${station.visual.imageAssetId}" không tồn tại`);
      else if (image.type !== 'image' || image.stationId !== station.id || !station.assets.includes(image.id)) {
        issues.push(`station ${station.id}: visual.imageAssetId phải trỏ tới ảnh của chính trạm này trong station.assets`);
      }
      for (const point of station.visual.points) {
        if (point.x < 0 || point.x > (station.visual.imageWidth ?? 0) || point.y < 0 || point.y > (station.visual.imageHeight ?? 0)) {
          issues.push(`station ${station.id}: điểm "${point.id}" nằm ngoài ảnh nền`);
        }
      }
    } else if (station.visual.model3dAssetId) {
      const model = assetsById.get(station.visual.model3dAssetId);
      if (!model) issues.push(`station ${station.id}: visual.model3dAssetId "${station.visual.model3dAssetId}" không tồn tại`);
      else if (model.type !== 'model3d' || model.stationId !== station.id || !station.assets.includes(model.id)) {
        issues.push(`station ${station.id}: visual.model3dAssetId phải trỏ tới mô hình 3D của chính trạm trong station.assets`);
      }
      for (const point of station.visual.points) {
        if (!point.position3D) issues.push(`station ${station.id}: điểm "${point.id}" của model 3D cần có position3D`);
      }
      for (const anchor of station.visual.sequenceAnchors ?? []) {
        if (!anchor.position3D) issues.push(`station ${station.id}: anchor "${anchor.stepId}" của model 3D cần có position3D`);
      }
      if (station.visual.imageAssetId) issues.push(`station ${station.id}: chỉ chọn ảnh 2D hoặc model3d làm nền, không chọn đồng thời`);
      if (station.visual.scene) issues.push(`station ${station.id}: không chọn scene 2D cùng model3d`);
      if (station.interaction.type === 'image-region') issues.push(`station ${station.id}: image-region dùng polygon 2D; chọn hotspot-sequence hoặc sequence cho model3d`);
    } else if (scene) {
      for (const point of station.visual.points) {
        if (!isInside(scene.viewBox, point.x, point.y)) {
          issues.push(`station ${station.id}: điểm "${point.id}" nằm ngoài viewBox của scene "${scene.id}"`);
        }
      }
      for (const anchor of station.visual.sequenceAnchors ?? []) {
        if (!isInside(scene.viewBox, anchor.x, anchor.y)) {
          issues.push(`station ${station.id}: anchor "${anchor.stepId}" nằm ngoài viewBox của scene "${scene.id}"`);
        }
      }
    }

    for (const assetId of station.assets) {
      const asset = assetsById.get(assetId);
      if (!asset) issues.push(`station ${station.id}: asset "${assetId}" không tồn tại`);
      else if (asset.stationId !== station.id) {
        issues.push(`station ${station.id}: asset "${assetId}" thuộc trạm "${asset.stationId}"`);
      }
    }

    if (station.interaction.type === 'audio-count') {
      const asset = assetsById.get(station.interaction.audioAssetId);
      if (!asset) {
        issues.push(`station ${station.id}: audioAssetId "${station.interaction.audioAssetId}" không tồn tại`);
      } else if (asset.type !== 'audio' || asset.stationId !== station.id) {
        issues.push(`station ${station.id}: audioAssetId phải là audio của chính trạm này`);
      } else if (!station.assets.includes(asset.id)) {
        issues.push(`station ${station.id}: audioAssetId phải có trong station.assets`);
      }
    }

    if (station.interaction.type === 'image-region') {
      const asset = assetsById.get(station.interaction.imageAssetId);
      if (!asset) {
        issues.push(`station ${station.id}: imageAssetId "${station.interaction.imageAssetId}" không tồn tại`);
      } else if (asset.type !== 'image' || asset.stationId !== station.id) {
        issues.push(`station ${station.id}: imageAssetId phải là ảnh của chính trạm này`);
      } else if (!station.assets.includes(asset.id)) {
        issues.push(`station ${station.id}: imageAssetId phải có trong station.assets`);
      }
    }
  }

  for (const scene of scenes) {
    const file = path.join(PUBLIC_DIR, scene.file);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) issues.push(`scene ${scene.id}: file nằm ngoài /public`);
  }

  return issues;
}

let cached: Content | null = null;
let cachedStationsMtimeMs: number | null = null;

/** Xóa cache sau khi trang quản trị cập nhật dữ liệu nội dung trên máy chủ. */
export function invalidateContentCache(): void {
  cached = null;
  cachedStationsMtimeMs = null;
  markupCache.clear();
}

export async function loadContent(): Promise<Content> {
  // Cache production được gắn với index của bank; API cập nhật index khi lưu package.
  if (cached && process.env.NODE_ENV === 'production') {
    const currentMtime = (await stat(path.join(STATIONS_DIR, 'index.json'))).mtimeMs;
    if (currentMtime === cachedStationsMtimeMs) return cached;
    cached = null;
  }

  const [{ stations: rawStations, assets: rawAssets }, rawScenes] = await Promise.all([
    readStationPackages(),
    readJsonFile(path.join(DATA_DIR, 'scenes.json'), 'data/scenes.json'),
  ]);

  const issues: string[] = [];

  const stationsResult = stationSchema.array().safeParse(rawStations);
  issues.push(...collectIssues('stations/*/config.json + logic.json', stationsResult));
  const assetsResult = assetSchema.array().safeParse(rawAssets);
  issues.push(...collectIssues('stations/*/assets.json', assetsResult));
  const scenesResult = sceneSchema.array().safeParse(rawScenes);
  issues.push(...collectIssues('data/scenes.json', scenesResult));

  if (!stationsResult.success || !assetsResult.success || !scenesResult.success) {
    throw new ContentError(issues);
  }

  const stations = stationsResult.data;
  const assets = assetsResult.data;
  const scenes = scenesResult.data;

  issues.push(...validateContentReferences(stations, assets, scenes));
  if (issues.length) throw new ContentError(issues);

  cached = {
    stations,
    assets,
    scenes,
    stationsById: new Map(stations.map((station) => [station.id, station])),
    assetsById: new Map(assets.map((asset) => [asset.id, asset])),
    scenesById: new Map(scenes.map((scene) => [scene.id, scene])),
  };
  cachedStationsMtimeMs = process.env.NODE_ENV === 'production'
    ? (await stat(path.join(STATIONS_DIR, 'index.json'))).mtimeMs
    : null;
  return cached;
}

/* ------------------------------------------------------------------ */
/* Scene markup                                                        */
/* ------------------------------------------------------------------ */

const markupCache = new Map<string, string>();

function sanitizeSvg(markup: string): string {
  return markup
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '');
}

/** Trả về phần bên trong <svg> để render trong một <svg> do React quản lý. */
export async function getSceneInner(scene: Scene): Promise<string> {
  const hit = markupCache.get(scene.id);
  if (hit) return hit;

  const file = path.join(PUBLIC_DIR, scene.file);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new Error(`Scene ${scene.id}: đường dẫn không hợp lệ`);
  const raw = await readFile(file, 'utf8');
  const inner = raw
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');
  const sanitized = sanitizeSvg(inner);
  markupCache.set(scene.id, sanitized);
  return sanitized;
}

export async function getStationAssets(station: Station): Promise<Asset[]> {
  const content = await loadContent();
  return station.assets
    .map((id) => content.assetsById.get(id))
    .filter((asset): asset is Asset => Boolean(asset));
}

export async function getSceneForStation(station: Station): Promise<Scene | null> {
  if (!station.visual.scene) return null;
  const content = await loadContent();
  const scene = content.scenesById.get(station.visual.scene);
  if (!scene) throw new ContentError([`station ${station.id}: scene "${station.visual.scene}" không tồn tại`]);
  return scene;
}

/**
 * Mặc định prototype hiển thị cả bản nháp (có nhãn cảnh báo).
 * Đặt REQUIRE_PUBLISHED=1 khi chạy thật để chỉ trạm đã xuất bản mới hiện.
 */
export function isVisibleToLearners(station: Station): boolean {
  return station.workflow.status === 'published' || process.env.REQUIRE_PUBLISHED !== '1';
}
