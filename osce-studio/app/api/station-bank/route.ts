import { cp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { getSceneInner, invalidateContentCache, loadContent } from '@/content/load';
import { DISCIPLINES, stationBankIndexSchema } from '@/content/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROOT = process.cwd();
const STATIONS_DIR = path.join(ROOT, 'stations');
const TEMPLATE_DIR = path.join(ROOT, 'templates', 'station');
const createSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  code: z.string().regex(/^[A-Z]{2,4}-\d{2}$/),
  title: z.string().trim().min(3).max(120),
  discipline: z.enum(DISCIPLINES),
});
const colorByDiscipline = { 'tim-mach': 'coral', 'ho-hap': 'blue', 'chan-thuong': 'amber' } as const;

async function writeJsonAtomic(file: string, value: unknown) {
  const temporary = `${file}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await rename(temporary, file);
}

export async function GET() {
  try {
    const content = await loadContent();
    const items = await Promise.all(content.stations.map(async (station) => {
      const scene = station.visual.scene ? content.scenesById.get(station.visual.scene) ?? null : null;
      const sceneInner = scene ? await getSceneInner(scene) : null;
      return {
      id: station.id,
      code: station.code,
      discipline: station.discipline,
      title: station.title,
      description: station.description,
      scenario: station.scenario,
      objective: station.objective,
      requirements: station.requirements,
      visual: station.visual,
      answer: station.answer,
      interaction: station.interaction,
      interactionType: station.interaction.type,
      assetIds: station.assets,
      assetManifest: content.assets.filter((asset) => asset.stationId === station.id),
      scene,
      sceneInner,
      status: station.workflow.status,
      reviewer: station.workflow.reviewer,
      };
    }));
    return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không tải được ngân hàng trạm.';
    return Response.json({ error: message }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function POST(request: Request) {
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Nhập tên, mã, định danh và phân môn hợp lệ cho trạm mới.' }, { status: 400 });

  const { id, code, title, discipline } = parsed.data;
  let createdDirectory = false;
  try {
    const content = await loadContent();
    if (content.stations.some((station) => station.id === id)) return Response.json({ error: `Định danh ${id} đã được sử dụng.` }, { status: 409 });
    if (content.stations.some((station) => station.code.toLocaleLowerCase('en') === code.toLocaleLowerCase('en'))) {
      return Response.json({ error: `Mã trạm ${code} đã được sử dụng.` }, { status: 409 });
    }

    const indexPath = path.join(STATIONS_DIR, 'index.json');
    const index = stationBankIndexSchema.parse(JSON.parse(await readFile(indexPath, 'utf8')));
    const directory = path.join(STATIONS_DIR, id);
    await cp(TEMPLATE_DIR, directory, { recursive: true, errorOnExist: true, force: false });
    createdDirectory = true;

    const manifestPath = path.join(directory, 'manifest.json');
    const configPath = path.join(directory, 'config.json');
    const [manifest, config] = await Promise.all([
      readFile(manifestPath, 'utf8').then((raw) => JSON.parse(raw) as Record<string, unknown>),
      readFile(configPath, 'utf8').then((raw) => JSON.parse(raw) as Record<string, unknown>),
    ]);
    manifest.id = id;
    manifest.code = code;
    config.id = id;
    config.code = code;
    config.title = title;
    config.discipline = discipline;
    config.color = colorByDiscipline[discipline];
    await writeJsonAtomic(manifestPath, manifest);
    await writeJsonAtomic(configPath, config);
    await writeJsonAtomic(indexPath, { ...index, updatedAt: new Date().toISOString(), stations: [...index.stations, id] });
    invalidateContentCache();

    const nextContent = await loadContent();
    const station = nextContent.stationsById.get(id);
    if (!station) throw new Error(`Không đọc lại được trạm ${id} sau khi tạo.`);
    const scene = station.visual.scene ? nextContent.scenesById.get(station.visual.scene) ?? null : null;
    return Response.json({ item: {
      id: station.id,
      code: station.code,
      discipline: station.discipline,
      title: station.title,
      description: station.description,
      scenario: station.scenario,
      objective: station.objective,
      requirements: station.requirements,
      visual: station.visual,
      answer: station.answer,
      interaction: station.interaction,
      interactionType: station.interaction.type,
      assetIds: station.assets,
      assetManifest: nextContent.assets.filter((asset) => asset.stationId === id),
      scene,
      sceneInner: scene ? await getSceneInner(scene) : null,
      status: station.workflow.status,
      reviewer: station.workflow.reviewer,
    } }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (createdDirectory) await rm(path.join(STATIONS_DIR, id), { recursive: true, force: true }).catch(() => undefined);
    const message = error instanceof Error ? error.message : 'Không tạo được trạm.';
    return Response.json({ error: message }, { status: 500 });
  }
}
