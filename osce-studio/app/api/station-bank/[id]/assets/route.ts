import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { assetSchema, stationConfigSchema } from '@/content/schema';
import { invalidateContentCache } from '@/content/load';
import { readStudioAssetCatalog } from '@/content/studio-assets.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const STATIONS_DIR = path.join(ROOT, 'stations');
const importSchema = z.object({ assetId: z.string().min(1).max(120) });
const catalogAssetSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(2),
  originalFilename: z.string().min(1),
  type: z.enum(['image', 'model3d']),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'model/gltf-binary']),
  sizeBytes: z.number().int().positive().nullable(),
  filePath: z.string().nullable(),
  downloadUrl: z.url().optional(),
  sourceUrl: z.url().nullable(),
  author: z.string().min(2),
  license: z.string().min(2),
  attribution: z.string().min(2),
});

async function writeJsonAtomic(filename: string, value: unknown): Promise<void> {
  const temporary = `${filename}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await rename(temporary, filename);
}

async function fetchCatalogAsset(urlValue: string, expectedMime: string): Promise<Buffer> {
  const url = new URL(urlValue);
  if (url.protocol !== 'https:' || url.hostname !== 'upload.wikimedia.org') {
    throw new Error('Chỉ tải được các nguồn Wikimedia đã duyệt trong thư viện.');
  }
  const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Nguồn tài nguyên trả về HTTP ${response.status}.`);
  const finalUrl = new URL(response.url);
  if (finalUrl.protocol !== 'https:' || finalUrl.hostname !== 'upload.wikimedia.org') {
    throw new Error('Nguồn tài nguyên chuyển hướng tới máy chủ không được phép.');
  }
  const mimeType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mimeType !== expectedMime) throw new Error(`Định dạng tải về (${mimeType ?? 'không rõ'}) không khớp với ${expectedMime}.`);
  const announcedSize = Number(response.headers.get('content-length') || 0);
  if (announcedSize > 10 * 1024 * 1024) throw new Error('Tài nguyên từ web vượt giới hạn 10 MB.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw new Error('Tài nguyên tải về rỗng hoặc vượt giới hạn 10 MB.');
  if (expectedMime === 'image/svg+xml') {
    const svg = bytes.toString('utf8');
    if (!/<svg[\s>]/i.test(svg) || /<script\b|<foreignObject\b|\bon[a-z]+\s*=|javascript:/i.test(svg)) {
      throw new Error('Tệp SVG không vượt qua kiểm tra an toàn.');
    }
  }
  return bytes;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: stationId } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(stationId)) return Response.json({ error: 'Mã trạm không hợp lệ.' }, { status: 400 });
  const body = importSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: 'Mã tài nguyên không hợp lệ.' }, { status: 400 });

  try {
    const stationDir = path.join(STATIONS_DIR, stationId);
    const [catalogRaw, configRaw, assetsRaw] = await Promise.all([
      readStudioAssetCatalog(),
      readFile(path.join(stationDir, 'config.json'), 'utf8'),
      readFile(path.join(stationDir, 'assets.json'), 'utf8'),
    ]);
    const catalog = z.array(catalogAssetSchema).parse(catalogRaw);
    const entry = catalog.find((asset) => asset.id === body.data.assetId);
    if (!entry) return Response.json({ error: 'Không tìm thấy tài nguyên trong thư viện.' }, { status: 404 });
    const config = stationConfigSchema.parse(JSON.parse(configRaw));
    const assets = assetSchema.array().parse(JSON.parse(assetsRaw));
    const existing = assets.find((asset) => asset.id === entry.id);
    if (existing) return Response.json({ item: existing, alreadyImported: true }, { headers: { 'Cache-Control': 'no-store' } });

    let bytes: Buffer;
    if (entry.filePath) {
      if (!/^studio-assets\/[A-Za-z0-9._/-]+$/.test(entry.filePath) || entry.filePath.includes('..')) {
        return Response.json({ error: 'Đường dẫn trong thư viện không hợp lệ.' }, { status: 422 });
      }
      const source = path.resolve(PUBLIC_DIR, entry.filePath);
      if (!source.startsWith(`${path.resolve(PUBLIC_DIR)}${path.sep}`)) return Response.json({ error: 'Đường dẫn trong thư viện không hợp lệ.' }, { status: 422 });
      bytes = await readFile(source);
    } else if (entry.downloadUrl) {
      bytes = await fetchCatalogAsset(entry.downloadUrl, entry.mimeType);
    } else {
      return Response.json({ error: 'Tài nguyên chưa có file để nhập.' }, { status: 422 });
    }

    const originalFilename = entry.originalFilename.toLowerCase();
    const extension = originalFilename.endsWith('.glb.gz') ? '.glb.gz' : originalFilename.endsWith('.glb.br') ? '.glb.br' : path.extname(originalFilename);
    const allowedExtensions = entry.type === 'model3d' ? new Set(['.glb', '.glb.gz', '.glb.br']) : new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
    if (!allowedExtensions.has(extension)) return Response.json({ error: 'Phần mở rộng tài nguyên không được hỗ trợ.' }, { status: 415 });
    const filename = `${entry.id.replace(/[^a-z0-9-]/gi, '-')}${extension}`;
    const asset = assetSchema.parse({
      id: entry.id,
      stationId,
      type: entry.type,
      title: entry.title,
      originalFilename: entry.originalFilename,
      storagePath: `/api/station-assets/${stationId}/${filename}`,
      mimeType: entry.mimeType,
      sizeBytes: bytes.length,
      sourceUrl: entry.sourceUrl,
      author: entry.author,
      license: entry.license,
      attribution: entry.attribution,
      reviewStatus: 'draft',
      uploadedAt: new Date().toISOString(),
    });
    const assetsDir = path.join(stationDir, 'assets');
    await mkdir(assetsDir, { recursive: true });
    const target = path.join(assetsDir, filename);
    const temporaryAsset = `${target}.tmp`;
    await writeFile(temporaryAsset, bytes, { flag: 'wx' });
    await rename(temporaryAsset, target);

    const nextAssets = [...assets, asset];
    const nextConfig = { ...config, assets: [...config.assets, asset.id] };
    await writeJsonAtomic(path.join(stationDir, 'assets.json'), nextAssets);
    await writeJsonAtomic(path.join(stationDir, 'config.json'), nextConfig);
    invalidateContentCache();
    return Response.json({ item: asset }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không nhập được tài nguyên vào trạm.';
    return Response.json({ error: message }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
