import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { invalidateContentCache, loadContent, validateContentReferences } from '@/content/load';
import {
  assetSchema,
  interactionSchema,
  stationBankIndexSchema,
  stationAnswerSchema,
  stationConfigSchema,
  stationPackageManifestSchema,
  stationSchema,
  stationVisualSchema,
} from '@/content/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATIONS_DIR = path.join(process.cwd(), 'stations');
const updateSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(5).max(500),
  scenario: z.string().trim().min(5).max(1200),
  objective: z.string().trim().min(5).max(500),
  requirements: z.string().max(4000).optional(),
  assetIds: z.string().max(4000).optional(),
  visualJson: z.string().max(24000).optional(),
  answerJson: z.string().max(12000).optional(),
  logicJson: z.string().max(48000).optional(),
  assetsJson: z.string().max(9_000_000).optional(),
  imageFilename: z.string().max(180).optional(),
  modelFilename: z.string().max(180).optional(),
  status: z.enum(['draft', 'review', 'approved', 'published']),
  reviewer: z.string().trim().max(100),
});

function parseJsonField(value: string, label: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new Error(`${label} không phải JSON hợp lệ.`);
  }
}

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  const temporary = `${file}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await rename(temporary, file);
}

type PendingUpload = { filename: string; mimeType: string; bytes: Buffer; type: 'image' | 'model3d' };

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
    const uris = [...(json.buffers ?? []), ...(json.images ?? [])].flatMap((resource) => resource.uri ? [resource.uri] : []);
    return uris.every((uri) => uri.startsWith('data:'));
  } catch {
    return false;
  }
}

async function validateAssetFiles(
  id: string,
  assets: z.infer<typeof assetSchema>[],
  pendingUpload?: PendingUpload,
): Promise<string | null> {
  let pendingUploadUsed = false;
  for (const asset of assets) {
    const inline = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(asset.storagePath);
    if (inline) {
      const [, mimeType, encoded] = inline;
      if (asset.type !== 'image' || asset.mimeType !== mimeType) return `Kiểu MIME của ảnh Base64 ${asset.id} không khớp metadata.`;
      const bytes = Buffer.from(encoded, 'base64');
      if (bytes.toString('base64') !== encoded) return `Ảnh Base64 ${asset.id} không hợp lệ.`;
      if (asset.sizeBytes !== bytes.length) return `Kích thước ảnh Base64 ${asset.id} không khớp metadata.`;
      if (bytes.length > 6 * 1024 * 1024) return `Ảnh ${asset.id} vượt giới hạn 6 MB.`;
      continue;
    }
    const local = /^\/api\/station-assets\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(asset.storagePath);
    if (local) {
      if (local[1] !== id) return `Tài nguyên ${asset.id} phải nằm trong folder của trạm ${id}.`;
      if (asset.type === 'model3d' && (asset.mimeType !== 'model/gltf-binary' || !/\.glb(?:\.(?:gz|br))?$/i.test(local[2]))) {
        return `Mô hình ${asset.id} cần dùng file GLB (có thể nén gzip/Brotli) và MIME model/gltf-binary.`;
      }
      if (pendingUpload?.filename === local[2]) {
        if (asset.type !== pendingUpload.type || asset.mimeType !== pendingUpload.mimeType || asset.sizeBytes !== pendingUpload.bytes.length) {
          return `Tài nguyên tải lên ${asset.id} không khớp với metadata.`;
        }
        pendingUploadUsed = true;
        continue;
      }
      try {
        await access(path.join(STATIONS_DIR, id, 'assets', local[2]));
      } catch {
        return `Thiếu file stations/${id}/assets/${local[2]}.`;
      }
      continue;
    }
    if (!/^\/api\/source-assets\/[A-Za-z0-9._-]+\.pptx$/i.test(asset.storagePath)) {
      return `storagePath của tài nguyên ${asset.id} không theo định dạng package.`;
    }
  }
  if (pendingUpload && !pendingUploadUsed) return 'Tài nguyên tải lên chưa được thêm vào danh sách tài nguyên của trạm.';
  return null;
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return Response.json({ error: 'Mã trạm không hợp lệ.' }, { status: 400 });

  let body: Record<string, string>;
  let pendingUpload: PendingUpload | undefined;
  try {
    if (request.headers.get('content-type')?.includes('multipart/form-data')) {
      const form = await request.formData();
      body = {};
      for (const [key, value] of form.entries()) {
        if (key === 'imageUpload' || key === 'modelUpload') {
          if (typeof value === 'string') return Response.json({ error: 'File tải lên không hợp lệ.' }, { status: 400 });
          if (pendingUpload) return Response.json({ error: 'Mỗi lần chỉ tải lên một file asset.' }, { status: 400 });
          const type = key === 'modelUpload' ? 'model3d' : 'image';
          const maximumSize = type === 'model3d' ? 30 * 1024 * 1024 : 6 * 1024 * 1024;
          if (value.size > maximumSize) return Response.json({ error: type === 'model3d' ? 'Mô hình GLB tối đa 30 MB.' : 'Ảnh tối đa 6 MB.' }, { status: 413 });
          const acceptedTypes = type === 'model3d' ? new Set(['model/gltf-binary', 'application/octet-stream', '']) : new Set(['image/png', 'image/jpeg', 'image/webp']);
          if (!acceptedTypes.has(value.type)) return Response.json({ error: type === 'model3d' ? 'Chỉ nhận mô hình GLB.' : 'Chỉ nhận ảnh PNG, JPEG hoặc WebP.' }, { status: 415 });
          const bytes = Buffer.from(await value.arrayBuffer());
          if (type === 'model3d' && !isEmbeddedGlb(bytes)) return Response.json({ error: 'File GLB không hợp lệ hoặc đang tham chiếu buffer/texture bên ngoài. Hãy chọn GLB tự chứa.' }, { status: 415 });
          pendingUpload = {
            filename: '',
            mimeType: type === 'model3d' ? 'model/gltf-binary' : value.type,
            type,
            bytes,
          };
        } else if (typeof value === 'string') {
          body[key] = value;
        }
      }
      if (pendingUpload) {
        pendingUpload.filename = pendingUpload.type === 'model3d' ? body.modelFilename ?? '' : body.imageFilename ?? '';
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,179}$/.test(pendingUpload.filename)) {
          return Response.json({ error: 'Tên file ảnh không hợp lệ.' }, { status: 400 });
        }
        const extension = path.extname(pendingUpload.filename).toLowerCase();
        const validExtension = pendingUpload.type === 'model3d' ? extension === '.glb'
          : pendingUpload.mimeType === 'image/png' ? extension === '.png'
            : pendingUpload.mimeType === 'image/webp' ? extension === '.webp'
              : ['.jpg', '.jpeg'].includes(extension);
        if (!validExtension) return Response.json({ error: 'Phần mở rộng tên file không khớp với định dạng asset.' }, { status: 415 });
      }
    } else {
      const json = await request.json() as unknown;
      if (!json || typeof json !== 'object' || Array.isArray(json)) {
        return Response.json({ error: 'Dữ liệu gửi lên không phải object JSON hợp lệ.' }, { status: 400 });
      }
      body = Object.fromEntries(Object.entries(json).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
    }
  } catch {
    return Response.json({ error: 'Không đọc được dữ liệu gửi lên.' }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: 'Kiểm tra lại nội dung các trường của trạm.' }, { status: 400 });
  }
  const { reviewer: reviewerInput, status, ...fields } = parsed.data;
  const reviewer = reviewerInput || null;
  if ((status === 'approved' || status === 'published') && !reviewer) {
    return Response.json({ error: 'Cần ghi tên giảng viên duyệt trước khi chuyển sang Đã duyệt hoặc Đã xuất bản.' }, { status: 400 });
  }

  const directory = path.join(STATIONS_DIR, id);
  try {
    const [manifestRaw, configRaw, logicRaw, assetsRaw, bankIndexRaw] = await Promise.all([
      readFile(path.join(directory, 'manifest.json'), 'utf8'),
      readFile(path.join(directory, 'config.json'), 'utf8'),
      readFile(path.join(directory, 'logic.json'), 'utf8'),
      readFile(path.join(directory, 'assets.json'), 'utf8'),
      readFile(path.join(STATIONS_DIR, 'index.json'), 'utf8'),
    ]);
    const manifest = stationPackageManifestSchema.parse(JSON.parse(manifestRaw));
    const sourceConfig = stationConfigSchema.parse(JSON.parse(configRaw));
    const sourceLogic = interactionSchema.parse(JSON.parse(logicRaw));
    const sourceAssets = assetSchema.array().parse(JSON.parse(assetsRaw));
    const bankIndex = stationBankIndexSchema.parse(JSON.parse(bankIndexRaw));
    if (manifest.id !== id || !bankIndex.stations.includes(id)) return Response.json({ error: 'Không tìm thấy trạm trong ngân hàng.' }, { status: 404 });

    let visualInput: unknown = sourceConfig.visual;
    let answerInput: unknown = sourceConfig.answer;
    let logicInput: unknown = sourceLogic;
    let assetsInput: unknown = sourceAssets;
    try {
      if (fields.visualJson !== undefined) visualInput = parseJsonField(fields.visualJson, 'Cấu hình hình ảnh');
      if (fields.answerJson !== undefined) answerInput = parseJsonField(fields.answerJson, 'Cấu hình đáp án');
      if (fields.logicJson !== undefined) logicInput = parseJsonField(fields.logicJson, 'Cấu hình tương tác');
      if (fields.assetsJson !== undefined) assetsInput = parseJsonField(fields.assetsJson, 'Danh sách tài nguyên');
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : 'JSON của trạm không hợp lệ.' }, { status: 400 });
    }

    const visual = stationVisualSchema.safeParse(visualInput);
    const answer = stationAnswerSchema.safeParse(answerInput);
    const logic = interactionSchema.safeParse(logicInput);
    const assets = assetSchema.array().safeParse(assetsInput);
    if (!visual.success || !answer.success || !logic.success || !assets.success) {
      const details = [
        ...(!visual.success ? visual.error.issues.map((issue) => `visual.${issue.path.join('.')}: ${issue.message}`) : []),
        ...(!answer.success ? answer.error.issues.map((issue) => `answer.${issue.path.join('.')}: ${issue.message}`) : []),
        ...(!logic.success ? logic.error.issues.map((issue) => `logic.${issue.path.join('.')}: ${issue.message}`) : []),
        ...(!assets.success ? assets.error.issues.map((issue) => `assets.${issue.path.join('.')}: ${issue.message}`) : []),
      ];
      return Response.json({ error: 'Cấu hình JSON chưa đúng schema của trạm.', details }, { status: 422 });
    }

    const requirements = fields.requirements === undefined
      ? sourceConfig.requirements
      : fields.requirements.split('\n').map((line) => line.trim()).filter(Boolean);
    const assetIds = fields.assetIds === undefined
      ? sourceConfig.assets
      : fields.assetIds.split('\n').map((line) => line.trim()).filter(Boolean);
    const manifestIds = assets.data.map((asset) => asset.id);
    if (new Set(assetIds).size !== assetIds.length || new Set(manifestIds).size !== manifestIds.length) {
      return Response.json({ error: 'Không được lặp ID trong danh sách hoặc metadata tài nguyên.' }, { status: 422 });
    }
    if (assetIds.length !== manifestIds.length || assetIds.some((assetId) => !manifestIds.includes(assetId))) {
      return Response.json({ error: 'ID tài nguyên trong config phải khớp với assets.json.' }, { status: 422 });
    }
    if (assets.data.some((asset) => asset.stationId !== id)) {
      return Response.json({ error: 'Mỗi asset phải có stationId trùng mã trạm.' }, { status: 422 });
    }
    const assetError = await validateAssetFiles(id, assets.data, pendingUpload);
    if (assetError) return Response.json({ error: assetError }, { status: 422 });
    const nextConfig = {
      ...sourceConfig,
      title: fields.title ?? sourceConfig.title,
      description: fields.description ?? sourceConfig.description,
      scenario: fields.scenario ?? sourceConfig.scenario,
      objective: fields.objective ?? sourceConfig.objective,
      requirements,
      assets: assetIds,
      visual: visual.data,
      answer: answer.data,
      workflow: {
        ...sourceConfig.workflow,
        status,
        reviewer: status === 'approved' || status === 'published' ? reviewer : null,
        reviewedAt: status === 'approved' || status === 'published' ? new Date().toISOString() : null,
      },
    };
    const validated = stationSchema.safeParse({ ...nextConfig, interaction: logic.data });
    if (!validated.success) {
      return Response.json({ error: 'Trạm chưa hợp lệ sau khi cập nhật.', details: validated.error.issues }, { status: 422 });
    }
    if (!requirements.length) return Response.json({ error: 'Cần có ít nhất một yêu cầu hoàn thành.' }, { status: 422 });
    const currentContent = await loadContent();
    const referenceIssues = validateContentReferences([validated.data], assets.data, currentContent.scenes);
    if (referenceIssues.length) return Response.json({ error: 'Trạm còn tham chiếu scene, asset hoặc vị trí 3D chưa hợp lệ.', details: referenceIssues }, { status: 422 });

    const { interaction, ...config } = validated.data;
    const nextIndex = { ...bankIndex, updatedAt: new Date().toISOString() };
    if (pendingUpload) {
      const assetsDirectory = path.join(directory, 'assets');
      await mkdir(assetsDirectory, { recursive: true });
      const filePath = path.join(assetsDirectory, pendingUpload.filename);
      const temporaryPath = `${filePath}.tmp`;
      await writeFile(temporaryPath, pendingUpload.bytes, { flag: 'wx' });
      await rename(temporaryPath, filePath);
    }
    await writeJsonAtomic(path.join(directory, 'config.json'), config);
    await writeJsonAtomic(path.join(directory, 'logic.json'), interaction);
    await writeJsonAtomic(path.join(directory, 'assets.json'), assets.data);
    await writeJsonAtomic(path.join(STATIONS_DIR, 'index.json'), nextIndex);
    const retainedFiles = new Set(assets.data.map((asset) => {
      const match = /^\/api\/station-assets\/[a-z0-9]+(?:-[a-z0-9]+)*\/([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(asset.storagePath);
      return match?.[1];
    }).filter((filename): filename is string => Boolean(filename)));
    const removedFiles = sourceAssets.map((asset) => {
      const match = /^\/api\/station-assets\/[a-z0-9]+(?:-[a-z0-9]+)*\/([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(asset.storagePath);
      return match?.[1];
    }).filter((filename): filename is string => typeof filename === 'string' && !retainedFiles.has(filename));
    await Promise.all(removedFiles.map((filename) => rm(path.join(directory, 'assets', filename), { force: true })));
    invalidateContentCache();

    return Response.json({ item: {
      id: validated.data.id,
      code: validated.data.code,
      discipline: validated.data.discipline,
      title: validated.data.title,
      description: validated.data.description,
      scenario: validated.data.scenario,
      objective: validated.data.objective,
      requirements: validated.data.requirements,
      visual: validated.data.visual,
      answer: validated.data.answer,
      interaction: validated.data.interaction,
      interactionType: validated.data.interaction.type,
      assetIds: validated.data.assets,
      assetManifest: assets.data,
      status: validated.data.workflow.status,
      reviewer: validated.data.workflow.reviewer,
    } }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không lưu được trạm.';
    const status = error instanceof Error && error.message.includes('ENOENT') ? 404 : 500;
    return Response.json({ error: message }, { status });
  }
}
