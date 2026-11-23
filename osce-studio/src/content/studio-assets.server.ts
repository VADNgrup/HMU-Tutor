import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { StudioLibraryAsset } from '@/content/studio-assets';

const ROOT = process.cwd();
const CATALOG_PATH = path.join(ROOT, 'data', 'studio-assets.json');
const MANAGED_PATH = path.join(ROOT, 'data', 'studio-assets-managed.json');

export type ManagedStudioAssets = {
  overrides: Record<string, Partial<StudioLibraryAsset>>;
  custom: StudioLibraryAsset[];
  removed: string[];
};

export async function readManagedStudioAssets(): Promise<ManagedStudioAssets> {
  try {
    const value = JSON.parse(await readFile(MANAGED_PATH, 'utf8')) as Partial<ManagedStudioAssets>;
    return {
      overrides: value.overrides && typeof value.overrides === 'object' ? value.overrides : {},
      custom: Array.isArray(value.custom) ? value.custom : [],
      removed: Array.isArray(value.removed) ? value.removed : [],
    };
  } catch {
    return { overrides: {}, custom: [], removed: [] };
  }
}

export async function writeManagedStudioAssets(state: ManagedStudioAssets): Promise<void> {
  const temporary = `${MANAGED_PATH}.tmp`;
  const { mkdir, rename, writeFile } = await import('node:fs/promises');
  await mkdir(path.dirname(MANAGED_PATH), { recursive: true });
  await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  await rename(temporary, MANAGED_PATH);
}

export async function readStudioAssetCatalog(): Promise<StudioLibraryAsset[]> {
  const [catalogRaw, managed] = await Promise.all([
    readFile(CATALOG_PATH, 'utf8'),
    readManagedStudioAssets(),
  ]);
  const base = JSON.parse(catalogRaw) as StudioLibraryAsset[];
  const removed = new Set(managed.removed);
  const assets = base
    .filter((asset) => !removed.has(asset.id))
    .map((asset) => ({ ...asset, ...(managed.overrides[asset.id] ?? {}) }));
  const knownIds = new Set(assets.map((asset) => asset.id));
  return [
    ...assets,
    ...managed.custom.filter((asset) => !removed.has(asset.id) && !knownIds.has(asset.id)),
  ];
}

