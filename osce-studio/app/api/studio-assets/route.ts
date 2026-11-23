import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { readManagedStudioAssets, readStudioAssetCatalog, writeManagedStudioAssets } from '@/content/studio-assets.server';
import type { StudioLibraryAsset } from '@/content/studio-assets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const managedMetadataSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().max(1200),
  discipline: z.enum(['tim-mach', 'ho-hap', 'chan-thuong', 'shared']),
  folder: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  folderLabel: z.string().trim().min(2).max(100),
  author: z.string().trim().min(2).max(180),
  license: z.string().trim().min(2).max(160),
  sourceUrl: z.union([z.url(), z.literal(''), z.null()]),
  attribution: z.string().trim().min(5).max(2000),
});

function slug(value: string): string {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'asset';
}

function isEmbeddedGlb(bytes: Buffer): boolean {
  if (bytes.length < 20 || bytes.subarray(0, 4).toString('ascii') !== 'glTF') return false;
  if (bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) return false;
  const jsonLength = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a || jsonLength < 2 || 20 + jsonLength > bytes.length) return false;
  try {
    const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
      buffers?: { uri?: string }[];
      images?: { uri?: string }[];
    };
    return [...(json.buffers ?? []), ...(json.images ?? [])].every((resource) => !resource.uri || resource.uri.startsWith('data:'));
  } catch {
    return false;
  }
}

function imageMatchesMime(bytes: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return mimeType === 'image/webp' && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
}

function sourcePath(item: StudioLibraryAsset): string | null {
  if (!item.filePath || !/^studio-assets\/[A-Za-z0-9._/-]+$/.test(item.filePath) || item.filePath.includes('..')) return null;
  const file = path.resolve(PUBLIC_DIR, item.filePath);
  return file.startsWith(`${PUBLIC_DIR}${path.sep}`) ? file : null;
}

export async function GET() {
  try {
    const assets = await readStudioAssetCatalog();
    return Response.json({ items: assets }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không tải được thư viện tài nguyên.';
    return Response.json({ error: message }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') return Response.json({ error: 'Chọn file ảnh hoặc mô hình GLB.' }, { status: 400 });
    const extension = path.extname(file.name).toLowerCase();
    const model = extension === '.glb';
    const imageMimeTypes: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
    const mimeType = model ? 'model/gltf-binary' : imageMimeTypes[extension];
    if (!mimeType || (model && file.type && !['model/gltf-binary', 'application/octet-stream'].includes(file.type))) {
      return Response.json({ error: 'Thư viện nhận PNG, JPEG, WebP hoặc GLB tự chứa.' }, { status: 415 });
    }
    const maxBytes = model ? 100 * 1024 * 1024 : 20 * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
      return Response.json({ error: model ? 'Mô hình GLB phải nhỏ hơn 100 MB.' : 'Ảnh phải nhỏ hơn 20 MB.' }, { status: 413 });
    }
    const metadata = managedMetadataSchema.safeParse(Object.fromEntries(
      ['title', 'description', 'discipline', 'folder', 'folderLabel', 'author', 'license', 'sourceUrl', 'attribution']
        .map((key) => [key, String(form.get(key) ?? '')]),
    ));
    if (!metadata.success) return Response.json({ error: 'Kiểm tra lại thông tin asset.', details: metadata.error.issues }, { status: 422 });
    const bytes = Buffer.from(await file.arrayBuffer());
    if (model && !isEmbeddedGlb(bytes)) return Response.json({ error: 'GLB không hợp lệ hoặc đang tham chiếu tệp bên ngoài.' }, { status: 415 });
    if (!model && !imageMatchesMime(bytes, mimeType)) return Response.json({ error: 'Nội dung file ảnh không khớp với phần mở rộng.' }, { status: 415 });

    const id = `user-${slug(metadata.data.title)}-${randomUUID().slice(0, 8)}`;
    const folder = path.posix.join('studio-assets', 'user', metadata.data.discipline, metadata.data.folder);
    const originalFilename = path.basename(file.name || `asset${extension}`).replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 180) || `asset${extension}`;
    const filename = `${slug(metadata.data.title)}-${id.slice(-8)}${extension}`;
    const relativePath = path.posix.join(folder, filename);
    const target = path.resolve(PUBLIC_DIR, relativePath);
    if (!target.startsWith(`${PUBLIC_DIR}${path.sep}`)) return Response.json({ error: 'Đường dẫn asset không hợp lệ.' }, { status: 400 });
    await mkdir(path.dirname(target), { recursive: true });
    const temporary = `${target}.tmp`;
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, target);

    const entry: StudioLibraryAsset = {
      id,
      discipline: metadata.data.discipline,
      folder: metadata.data.folder,
      folderLabel: metadata.data.folderLabel,
      title: metadata.data.title,
      description: metadata.data.description,
      type: model ? 'model3d' : 'image',
      originalFilename,
      mimeType,
      sizeBytes: bytes.length,
      previewUrl: model ? '/studio-assets/human-atlas/bodyparts3d-4.0/skeletal.svg' : `/${relativePath}`,
      filePath: relativePath,
      sourceUrl: metadata.data.sourceUrl || null,
      author: metadata.data.author,
      license: metadata.data.license,
      attribution: metadata.data.attribution,
    };
    const managed = await readManagedStudioAssets();
    managed.custom.push(entry);
    managed.removed = managed.removed.filter((removedId) => removedId !== id);
    await writeManagedStudioAssets(managed);
    return Response.json({ item: entry }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không thêm được asset vào thư viện.';
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  let body: { id?: string; metadata?: unknown; file?: File } | null = null;
  try {
    if (request.headers.get('content-type')?.includes('multipart/form-data')) {
      const form = await request.formData();
      const raw = Object.fromEntries(['title', 'description', 'discipline', 'folder', 'folderLabel', 'author', 'license', 'sourceUrl', 'attribution']
        .map((key) => [key, String(form.get(key) ?? '')]));
      const file = form.get('file');
      body = {
        id: String(form.get('id') ?? ''),
        metadata: raw,
        ...(file && typeof file !== 'string' && file.name ? { file } : {}),
      };
    } else {
      body = await request.json().catch(() => null) as { id?: string; metadata?: unknown } | null;
    }
  } catch {
    return Response.json({ error: 'Không đọc được dữ liệu asset.' }, { status: 400 });
  }
  if (!body || typeof body.id !== 'string') return Response.json({ error: 'Thiếu mã asset.' }, { status: 400 });
  const metadata = managedMetadataSchema.safeParse(body.metadata);
  if (!metadata.success) return Response.json({ error: 'Kiểm tra lại thông tin asset.', details: metadata.error.issues }, { status: 422 });
  try {
    const catalog = await readStudioAssetCatalog();
    const asset = catalog.find((entry) => entry.id === body.id);
    if (!asset) return Response.json({ error: 'Không tìm thấy asset trong thư viện.' }, { status: 404 });
    let replacement: Partial<StudioLibraryAsset> = {};
    let replacementPath: string | null = null;
    if (body.file) {
      const file = body.file;
      const extension = path.extname(file.name).toLowerCase();
      const imageMimeTypes: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
      const isModel = extension === '.glb';
      const mimeType = isModel ? 'model/gltf-binary' : imageMimeTypes[extension];
      if (asset.type !== (isModel ? 'model3d' : 'image') || !mimeType || (isModel && file.type && !['model/gltf-binary', 'application/octet-stream'].includes(file.type))) {
        return Response.json({ error: 'File thay thế phải cùng loại với asset hiện tại: PNG/JPEG/WebP hoặc GLB.' }, { status: 415 });
      }
      const limit = isModel ? 100 * 1024 * 1024 : 20 * 1024 * 1024;
      if (file.size <= 0 || file.size > limit) return Response.json({ error: 'File thay thế vượt giới hạn dung lượng cho phép.' }, { status: 413 });
      const bytes = Buffer.from(await file.arrayBuffer());
      if (isModel && !isEmbeddedGlb(bytes)) return Response.json({ error: 'GLB không hợp lệ hoặc đang tham chiếu tệp bên ngoài.' }, { status: 415 });
      if (!isModel && !imageMatchesMime(bytes, mimeType)) return Response.json({ error: 'Nội dung file ảnh không khớp với phần mở rộng.' }, { status: 415 });
      const idSuffix = randomUUID().slice(0, 8);
      const extensionForName = extension === '.jpeg' ? '.jpg' : extension;
      const filename = `${slug(metadata.data.title)}-${idSuffix}${extensionForName}`;
      const relativePath = path.posix.join('studio-assets', 'user', metadata.data.discipline, metadata.data.folder, filename);
      const target = path.resolve(PUBLIC_DIR, relativePath);
      if (!target.startsWith(`${PUBLIC_DIR}${path.sep}`)) return Response.json({ error: 'Đường dẫn asset không hợp lệ.' }, { status: 400 });
      await mkdir(path.dirname(target), { recursive: true });
      const temporary = `${target}.tmp`;
      await writeFile(temporary, bytes, { flag: 'wx' });
      await rename(temporary, target);
      replacementPath = target;
      const originalFilename = path.basename(file.name).replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 180) || `asset${extensionForName}`;
      replacement = {
        type: asset.type,
        originalFilename,
        mimeType,
        sizeBytes: bytes.length,
        filePath: relativePath,
        previewUrl: isModel ? asset.previewUrl : `/${relativePath}`,
        fallbackPreviewUrl: undefined,
        downloadUrl: undefined,
      };
    }
    const managed = await readManagedStudioAssets();
    const updated: StudioLibraryAsset = { ...asset, ...metadata.data, ...replacement, sourceUrl: metadata.data.sourceUrl || null };
    if (managed.custom.some((entry) => entry.id === body.id)) {
      managed.custom = managed.custom.map((entry) => entry.id === body.id ? updated : entry);
    } else {
      managed.overrides[body.id] = { ...managed.overrides[body.id], ...metadata.data, sourceUrl: metadata.data.sourceUrl || null };
    }
    managed.removed = managed.removed.filter((id) => id !== body.id);
    await writeManagedStudioAssets(managed);
    if (replacementPath && asset.filePath?.startsWith('studio-assets/user/')) {
      const previousFile = sourcePath(asset);
      if (previousFile && previousFile !== replacementPath) await rm(previousFile, { force: true });
    }
    return Response.json({ item: updated }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không lưu được asset.';
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => null) as { id?: string } | null;
  if (!body || typeof body.id !== 'string') return Response.json({ error: 'Thiếu mã asset.' }, { status: 400 });
  try {
    const catalog = await readStudioAssetCatalog();
    const asset = catalog.find((entry) => entry.id === body.id);
    if (!asset) return Response.json({ error: 'Không tìm thấy asset trong thư viện.' }, { status: 404 });
    const managed = await readManagedStudioAssets();
    const customIndex = managed.custom.findIndex((entry) => entry.id === body.id);
    let fileToRemove: string | null = null;
    if (customIndex >= 0) {
      const [removed] = managed.custom.splice(customIndex, 1);
      fileToRemove = sourcePath(removed);
      managed.removed = managed.removed.filter((id) => id !== body.id);
    } else {
      delete managed.overrides[body.id];
      if (!managed.removed.includes(body.id)) managed.removed.push(body.id);
      const relative = asset.filePath ? `/${asset.filePath}` : '';
      const usedAsPreview = relative && catalog.some((entry) => entry.id !== asset.id
        && (entry.previewUrl === relative || entry.fallbackPreviewUrl === relative));
      if (!usedAsPreview) fileToRemove = sourcePath(asset);
    }
    await writeManagedStudioAssets(managed);
    if (fileToRemove) await rm(fileToRemove, { force: true });
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không xóa được asset.';
    return Response.json({ error: message }, { status: 500 });
  }
}
