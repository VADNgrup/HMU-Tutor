import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { ContentError, isVisibleToLearners, loadContent } from '../src/content/load';
import { assetSchema, interactionSchema, stationConfigSchema, stationPackageManifestSchema, stationSchema } from '../src/content/schema';
import { interactionLabels } from '../src/engine/labels';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const STATIONS_DIR = path.join(ROOT, 'stations');

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  try {
    const content = await loadContent();
    const issues: string[] = [];

    const templateDir = path.join(ROOT, 'templates', 'station');
    const [templateManifestRaw, templateConfigRaw, templateLogicRaw, templateAssetsRaw] = await Promise.all([
      readFile(path.join(templateDir, 'manifest.json'), 'utf8').then(JSON.parse),
      readFile(path.join(templateDir, 'config.json'), 'utf8').then(JSON.parse),
      readFile(path.join(templateDir, 'logic.json'), 'utf8').then(JSON.parse),
      readFile(path.join(templateDir, 'assets.json'), 'utf8').then(JSON.parse),
    ]);
    const templateManifest = stationPackageManifestSchema.safeParse(templateManifestRaw);
    const templateConfig = stationConfigSchema.safeParse(templateConfigRaw);
    const templateLogic = interactionSchema.safeParse(templateLogicRaw);
    const templateAssets = assetSchema.array().safeParse(templateAssetsRaw);
    if (!templateManifest.success) issues.push(...templateManifest.error.issues.map((issue) => `templates/station/manifest.json: ${issue.path.join('.')}`));
    if (!templateConfig.success) issues.push(...templateConfig.error.issues.map((issue) => `templates/station/config.json: ${issue.path.join('.')}`));
    if (!templateLogic.success) issues.push(...templateLogic.error.issues.map((issue) => `templates/station/logic.json: ${issue.path.join('.')}`));
    if (!templateAssets.success) issues.push('templates/station/assets.json: không hợp lệ');
    if (templateManifest.success && templateConfig.success && templateManifest.data.id !== templateConfig.data.id) {
      issues.push('templates/station: id trong manifest và config không khớp');
    }
    if (templateConfig.success && templateLogic.success) {
      const templateStation = stationSchema.safeParse({ ...templateConfig.data, interaction: templateLogic.data });
      if (!templateStation.success) issues.push(...templateStation.error.issues.map((issue) => `templates/station: ${issue.path.join('.')}`));
    }
    if (templateAssets.success && templateAssets.data.length) issues.push('templates/station/assets.json: template cần bắt đầu không có asset');

    const knownInteractions = new Set(Object.keys(interactionLabels));
    for (const station of content.stations) {
      if (!knownInteractions.has(station.interaction.type)) {
        issues.push(`station ${station.id}: chưa có module cho kiểu "${station.interaction.type}"`);
      }
    }

    for (const scene of content.scenes) {
      const relative = scene.file.replace(/^\/+/, '');
      const file = path.join(PUBLIC_DIR, relative);
      if (!file.startsWith(PUBLIC_DIR + path.sep)) {
        issues.push(`scene ${scene.id}: đường dẫn nằm ngoài /public`);
      } else if (!(await exists(file))) {
        issues.push(`scene ${scene.id}: thiếu tệp public/${relative}`);
      } else {
        const raw = await readFile(file, 'utf8');
        if (!/<svg[\s>]/i.test(raw)) issues.push(`scene ${scene.id}: public/${relative} không phải SVG`);
      }
    }

    for (const asset of content.assets) {
      const inlineImage = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(asset.storagePath);
      if (inlineImage) {
        const [, mimeType, encoded] = inlineImage;
        const bytes = Buffer.from(encoded, 'base64');
        if (asset.type !== 'image' || asset.mimeType !== mimeType) issues.push(`asset ${asset.id}: Base64 chỉ được dùng cho ảnh có MIME khớp`);
        if (bytes.toString('base64') !== encoded) issues.push(`asset ${asset.id}: dữ liệu Base64 không hợp lệ`);
        if (asset.sizeBytes !== bytes.length) issues.push(`asset ${asset.id}: sizeBytes không khớp dữ liệu Base64`);
        if (bytes.length > 6 * 1024 * 1024) issues.push(`asset ${asset.id}: ảnh Base64 vượt giới hạn 6 MB`);
        continue;
      }
      if (asset.storagePath.startsWith('/api/source-assets/')) {
        const filename = asset.storagePath.slice('/api/source-assets/'.length);
        if (!/^[A-Za-z0-9._-]+\.pptx$/i.test(filename)) {
          issues.push(`asset ${asset.id}: source asset path không hợp lệ`);
        } else if (!(await exists(path.join(ROOT, 'assets', filename)))) {
          issues.push(`asset ${asset.id}: thiếu tệp assets/${filename}`);
        } else {
          const info = await stat(path.join(ROOT, 'assets', filename));
          if (asset.sizeBytes !== null && info.size !== asset.sizeBytes) {
            issues.push(`asset ${asset.id}: sizeBytes ghi ${asset.sizeBytes} nhưng tệp thực tế ${info.size} byte`);
          }
        }
        continue;
      }
      const stationAsset = /^\/api\/station-assets\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([A-Za-z0-9._-]+)$/.exec(asset.storagePath);
      if (stationAsset) {
        const [, stationId, filename] = stationAsset;
        if (stationId !== asset.stationId) {
          issues.push(`asset ${asset.id}: URL asset phải trỏ tới folder của trạm ${asset.stationId}`);
          continue;
        }
        const file = path.join(STATIONS_DIR, stationId, 'assets', filename);
        if (!file.startsWith(path.join(STATIONS_DIR, stationId, 'assets') + path.sep)) {
          issues.push(`asset ${asset.id}: đường dẫn station asset không hợp lệ`);
        } else if (!(await exists(file))) {
          issues.push(`asset ${asset.id}: thiếu tệp stations/${stationId}/assets/${filename}`);
        } else if (asset.sizeBytes !== null) {
          const info = await stat(file);
          if (info.size !== asset.sizeBytes) {
            issues.push(`asset ${asset.id}: sizeBytes ghi ${asset.sizeBytes} nhưng tệp thực tế ${info.size} byte`);
          }
        }
        continue;
      }
      const relative = asset.storagePath.replace(/^\/+/, '');
      const file = path.join(PUBLIC_DIR, relative);
      if (!file.startsWith(PUBLIC_DIR + path.sep)) {
        issues.push(`asset ${asset.id}: storagePath nằm ngoài /public`);
      } else if (!(await exists(file))) {
        issues.push(`asset ${asset.id}: thiếu tệp public/${relative}`);
      } else if (asset.sizeBytes !== null) {
        const info = await stat(file);
        if (info.size !== asset.sizeBytes) {
          issues.push(`asset ${asset.id}: sizeBytes ghi ${asset.sizeBytes} nhưng tệp thực tế ${info.size} byte`);
        }
      }
    }

    if (issues.length) {
      console.error(`✗ Nội dung chưa sẵn sàng (${issues.length} lỗi):`);
      for (const issue of issues) console.error(`  - ${issue}`);
      process.exitCode = 1;
      return;
    }

    const visible = content.stations.filter(isVisibleToLearners);
    const byDiscipline = new Map<string, number>();
    for (const station of visible) {
      byDiscipline.set(station.discipline, (byDiscipline.get(station.discipline) ?? 0) + 1);
    }

    const mode = process.env.REQUIRE_PUBLISHED === '1' ? 'chỉ bản đã xuất bản' : 'cả bản nháp (prototype)';
    console.log(
      `✓ Nội dung hợp lệ: ${content.stations.length} trạm · ${content.scenes.length} scene · ${content.assets.length} tệp đính kèm.`,
    );
    console.log(`  Chế độ hiển thị: ${mode} → ${visible.length} trạm.`);
    console.log(
      `  Phân môn: ${[...byDiscipline.entries()].map(([key, count]) => `${key}=${count}`).join(' · ') || 'không có'}.`,
    );
  } catch (error) {
    if (error instanceof ContentError) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

void main();
