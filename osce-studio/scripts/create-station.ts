import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { disciplineSchema, stationBankIndexSchema } from '../src/content/schema';

const ROOT = process.cwd();
const TEMPLATE_DIR = path.join(ROOT, 'templates', 'station');
const STATIONS_DIR = path.join(ROOT, 'stations');
const colorByDiscipline = { 'tim-mach': 'coral', 'ho-hap': 'blue', 'chan-thuong': 'amber' } as const;

function getArg(name: string): string | undefined {
  const position = process.argv.indexOf(`--${name}`);
  return position >= 0 ? process.argv[position + 1] : undefined;
}

async function main() {
  const id = getArg('id');
  const code = getArg('code');
  const title = getArg('title');
  const discipline = disciplineSchema.safeParse(getArg('discipline'));
  if (process.argv.includes('--help') || !id || !code || !title || !discipline.success) {
    console.log('Dùng: npm run station:create -- --id <slug> --code <TM-05> --discipline <tim-mach|ho-hap|chan-thuong> --title "Tên trạm"');
    if (!process.argv.includes('--help')) process.exitCode = 1;
    return;
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('id phải là slug chữ thường, số và dấu gạch nối.');
  if (!/^[A-Z]{2,4}-\d{2}$/.test(code)) throw new Error('code cần theo dạng TM-05, HH-05 hoặc CT-06.');
  if (title.length < 3) throw new Error('title cần ít nhất 3 ký tự.');

  const indexPath = path.join(STATIONS_DIR, 'index.json');
  const index = stationBankIndexSchema.parse(JSON.parse(await readFile(indexPath, 'utf8')));
  if (index.stations.includes(id)) throw new Error(`Trạm ${id} đã nằm trong bank.`);
  const directory = path.join(STATIONS_DIR, id);
  await mkdir(STATIONS_DIR, { recursive: true });
  await cp(TEMPLATE_DIR, directory, { recursive: true, errorOnExist: true, force: false });

  const manifestPath = path.join(directory, 'manifest.json');
  const configPath = path.join(directory, 'config.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as Record<string, unknown>;
  const config = JSON.parse(await readFile(configPath, 'utf8')) as Record<string, unknown>;
  manifest.id = id;
  manifest.code = code;
  config.id = id;
  config.code = code;
  config.title = title;
  config.discipline = discipline.data;
  config.color = colorByDiscipline[discipline.data];
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');

  const nextIndex = { ...index, updatedAt: new Date().toISOString(), stations: [...index.stations, id] };
  const temporary = `${indexPath}.tmp`;
  await writeFile(temporary, `${JSON.stringify(nextIndex, null, 2)}\n`, 'utf8');
  await rename(temporary, indexPath);
  console.log(`Đã tạo stations/${id}/. Chỉnh config.json, logic.json, assets.json và thêm asset trước khi dùng.`);
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
