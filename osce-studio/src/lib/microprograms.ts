import { randomUUID } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Discipline } from '@/content/schema';

export type ProgramStep = { id: string; text: string };
export type GeneratedStation = {
  scenario: string;
  objective: string;
  requirements: string[];
  prompt: string;
  steps: string[];
  answerTitle: string;
  answerBody: string;
  answerExplanation: string;
  reviewNotes: string[];
};

export type ProgramInputFile = {
  originalName: string;
  mimeType: string;
  bytes: Buffer;
};

export type MicroprogramSummary = {
  id: string;
  title: string;
  description: string;
  discipline: Discipline;
  createdAt: string;
  filename: string;
  sizeBytes: number;
  model: string;
  files: string[];
  downloadUrl: string;
};

type BundleFile = { name: string; data: Buffer };

const rootDir = () => path.join(process.cwd(), 'storage', 'microprograms');
const indexPath = () => path.join(rootDir(), 'index.json');

function safeFilename(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'tep-tin';
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { date: number; time: number } {
  const year = Math.max(1980, date.getFullYear());
  return {
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
  };
}

/** Tạo ZIP chuẩn bằng Node built-ins để không cần binary zip trên máy chạy app. */
function makeZip(files: BundleFile[]): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  const stamp = dosDateTime(new Date());

  for (const file of files) {
    const name = Buffer.from(file.name.replace(/\\/g, '/'), 'utf8');
    const compressed = deflateRawSync(file.data, { level: 7 });
    const crc = crc32(file.data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt16LE(stamp.time, 10);
    header.writeUInt16LE(stamp.date, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(file.data.length, 22);
    header.writeUInt16LE(name.length, 26);
    header.writeUInt16LE(0, 28);
    local.push(header, name, compressed);

    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0);
    directory.writeUInt16LE(0x031e, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x0800, 8);
    directory.writeUInt16LE(8, 10);
    directory.writeUInt16LE(stamp.time, 12);
    directory.writeUInt16LE(stamp.date, 14);
    directory.writeUInt32LE(crc, 16);
    directory.writeUInt32LE(compressed.length, 20);
    directory.writeUInt32LE(file.data.length, 24);
    directory.writeUInt16LE(name.length, 28);
    directory.writeUInt16LE(0, 30);
    directory.writeUInt16LE(0, 32);
    directory.writeUInt16LE(0, 34);
    directory.writeUInt16LE(0, 36);
    directory.writeUInt32LE(0, 38);
    directory.writeUInt32LE(offset, 42);
    central.push(directory, name);
    offset += header.length + name.length + compressed.length;
  }

  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...local, centralBytes, end]);
}

function makePlayerHtml(programJson: string): string {
  const encoded = JSON.stringify(JSON.parse(programJson)).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Microprogram OSCE</title><link rel="stylesheet" href="style.css"></head>
<body><main><a href="../README.md">← Hướng dẫn gói</a><header><p class="eyebrow">MICROPROGRAM OSCE · ${'{{discipline}}'}</p><h1 id="title"></h1><p id="description"></p></header><section class="card"><h2>Tình huống</h2><p id="scenario"></p><p class="objective" id="objective"></p></section><section class="card exercise"><div class="exercise-head"><div><p class="eyebrow">TƯƠNG TÁC · SẮP XẾP BƯỚC</p><h2 id="prompt"></h2></div><button id="check">Hoàn thành</button></div><ol id="steps"></ol><p id="feedback" aria-live="polite"></p><div id="answer" hidden></div></section><section class="card"><h2>Tài nguyên</h2><ul id="resources"></ul></section><footer>Bản nháp học tập. Giảng viên chuyên môn cần xác nhận trình tự, đáp án và tài liệu trước khi sử dụng chính thức.</footer></main><script>window.MICROPROGRAM=${encoded};</script><script src="interaction-engine.js"></script><script src="app.js"></script></body></html>`;
}

export async function storeMicroprogram(args: {
  title: string;
  description: string;
  discipline: Discipline;
  model: string;
  generated: GeneratedStation;
  inputFiles: ProgramInputFile[];
  sourceNotes: string;
}): Promise<MicroprogramSummary> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const fileEntries: BundleFile[] = [];
  const attachments = args.inputFiles.map((file, index) => {
    const filename = `${String(index + 1).padStart(2, '0')}-${safeFilename(file.originalName)}`;
    const bundlePath = `assets/${filename}`;
    fileEntries.push({ name: bundlePath, data: file.bytes });
    return { name: file.originalName, path: bundlePath, mimeType: file.mimeType, sizeBytes: file.bytes.length };
  });
  if (args.sourceNotes.trim()) {
    fileEntries.push({ name: 'sources/notes.txt', data: Buffer.from(args.sourceNotes, 'utf8') });
    attachments.push({ name: 'notes.txt', path: 'sources/notes.txt', mimeType: 'text/plain; charset=utf-8', sizeBytes: Buffer.byteLength(args.sourceNotes) });
  }

  const items = args.generated.steps.map((text, index) => ({ id: `step-${index + 1}`, text }));
  const resources = attachments.map(({ name, path: filePath, mimeType, sizeBytes }) => ({ name, path: filePath, mimeType, sizeBytes }));
  const program = {
    format: 'tram-hoc.microprogram',
    version: '1.0.0',
    id,
    createdAt,
    metadata: { title: args.title.trim(), description: args.description.trim(), discipline: args.discipline, status: 'draft' },
    station: {
      scenario: args.generated.scenario,
      objective: args.generated.objective,
      requirements: args.generated.requirements,
      interaction: {
        type: 'sequence',
        prompt: args.generated.prompt,
        // Trộn ban đầu để sinh viên cần thực hiện thao tác sắp xếp.
        items: [...items].reverse(),
        correctOrderIds: items.map((item) => item.id),
      },
      answer: { title: args.generated.answerTitle, body: args.generated.answerBody, explanation: args.generated.answerExplanation },
    },
    resources,
    generation: { provider: 'OpenAI Responses API', model: args.model, reviewNotes: args.generated.reviewNotes },
  };
  const programJson = JSON.stringify(program, null, 2);
  const runtimeEngine = `(() => {\n  function evaluateSequence(order, expected) {\n    return { correct: order.length === expected.length && order.every((id, index) => id === expected[index]), perItem: Object.fromEntries(expected.map((id, index) => [id, order[index] === id])) };\n  }\n  window.MicroprogramEngine = { evaluateSequence };\n})();\n`;
  const playerApp = `(() => {\n  const program = window.MICROPROGRAM;\n  const interaction = program.station.interaction;\n  let order = interaction.items.map((item) => item.id);\n  const byId = new Map(interaction.items.map((item) => [item.id, item]));\n  document.title = program.metadata.title + ' · Microprogram';\n  document.getElementById('title').textContent = program.metadata.title;\n  document.getElementById('description').textContent = program.metadata.description;\n  document.getElementById('scenario').textContent = program.station.scenario;\n  document.getElementById('objective').textContent = 'Mục tiêu: ' + program.station.objective;\n  document.getElementById('prompt').textContent = interaction.prompt;\n  const list = document.getElementById('steps');\n  const render = () => {\n    list.replaceChildren();\n    order.forEach((id, index) => {\n      const row = document.createElement('li');\n      const text = document.createElement('span'); text.textContent = byId.get(id).text;\n      const controls = document.createElement('span'); controls.className = 'controls';\n      [['↑', -1], ['↓', 1]].forEach(([label, delta]) => {\n        const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.setAttribute('aria-label', (delta < 0 ? 'Chuyển lên: ' : 'Chuyển xuống: ') + byId.get(id).text); button.disabled = index + delta < 0 || index + delta >= order.length;\n        button.addEventListener('click', () => { const other = index + delta; [order[index], order[other]] = [order[other], order[index]]; render(); }); controls.append(button);\n      });\n      row.append(text, controls); list.append(row);\n    });\n  };\n  render();\n  document.getElementById('check').addEventListener('click', () => {\n    const result = window.MicroprogramEngine.evaluateSequence(order, interaction.correctOrderIds);\n    document.getElementById('feedback').textContent = result.correct ? 'Đúng. Bạn đã xếp đúng trình tự.' : 'Hãy đối chiếu lại các bước rồi thử lại.';\n    if (result.correct) {\n      const answer = document.getElementById('answer'); answer.hidden = false; answer.replaceChildren();\n      const title = document.createElement('h3'); title.textContent = program.station.answer.title;\n      const body = document.createElement('p'); body.textContent = program.station.answer.body;\n      const explanation = document.createElement('p'); explanation.textContent = program.station.answer.explanation;\n      answer.append(title, body, explanation);\n    }\n  });\n  const resources = document.getElementById('resources');\n  program.resources.forEach((resource) => { const li = document.createElement('li'); const a = document.createElement('a'); a.href = '../' + resource.path; a.textContent = resource.name + ' · ' + resource.mimeType; a.download = ''; li.append(a); resources.append(li); });\n})();\n`;
  const playerCss = `:root{color-scheme:light;--ink:#193330;--green:#226c5a;--line:#e4eae4}*{box-sizing:border-box}body{margin:0;background:#f5f7f2;color:var(--ink);font:16px/1.55 system-ui,sans-serif}main{width:min(920px,calc(100% - 32px));margin:30px auto 70px}a{color:var(--green)}header{padding:30px 2px 18px}.eyebrow{margin:0 0 7px;color:#688778;font-size:12px;font-weight:700;letter-spacing:.09em}h1{margin:0 0 8px;font-size:clamp(26px,5vw,38px);line-height:1.15}header>p:last-child{margin:0;color:#708078}.card{margin:12px 0;padding:20px;border:1px solid var(--line);border-radius:13px;background:#fff;box-shadow:0 7px 24px #284a3609}.card h2{margin:0 0 10px;font-size:18px}.objective{padding:10px;border-left:3px solid #74ab8b;background:#f4f8f2}.exercise-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.exercise-head h2{margin:0}button{min-height:34px;padding:5px 10px;border:1px solid #dce7de;border-radius:7px;background:#fff;color:var(--green);font:inherit;cursor:pointer}button:disabled{opacity:.38;cursor:default}#check{background:var(--green);color:white}ol{display:grid;gap:7px;padding-left:28px}li{padding:8px 10px;border:1px solid var(--line);border-radius:8px}li span.controls{float:right;display:flex;gap:4px}li button{min-height:27px;padding:2px 8px}#feedback{color:var(--green);font-weight:600}#answer{padding:12px;border-radius:8px;background:#eff7f0}#answer h3{margin:0 0 6px}#answer p{margin:5px 0}footer{padding:18px;color:#92784a;font-size:12px}@media(max-width:580px){main{margin-top:16px}.card{padding:15px}.exercise-head{align-items:start;flex-direction:column}li span.controls{float:none;display:flex;margin-top:6px}}`;
  const guide = `# ${args.title.trim()}\n\n${args.description.trim()}\n\n- Package: tram-hoc.microprogram v1.0.0\n- Main data: microprogram.json\n- Standalone player: player/index.html\n- Interaction runtime: player/interaction-engine.js\n- Source media: assets/ and sources/\n- Review state: draft; a subject instructor must verify the source, procedure and answer before publication.\n\nOpen player/index.html in a browser. The player has no external dependencies and keeps the interaction logic inside this archive.\n`;
  const manifest = {
    format: 'tram-hoc.microprogram.archive',
    version: '1.0.0',
    id,
    metadata: program.metadata,
    createdAt,
    entrypoint: 'player/index.html',
    data: 'microprogram.json',
    logic: ['player/app.js', 'player/interaction-engine.js'],
    resources: resources.map((resource) => resource.path),
    share: { downloadPath: `/api/microprograms/${id}/download` },
  };
  const archiveFiles: BundleFile[] = [
    { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) },
    { name: 'microprogram.json', data: Buffer.from(programJson) },
    { name: 'README.md', data: Buffer.from(guide) },
    { name: 'player/index.html', data: Buffer.from(makePlayerHtml(programJson).replace('{{discipline}}', args.discipline)) },
    { name: 'player/app.js', data: Buffer.from(playerApp) },
    { name: 'player/interaction-engine.js', data: Buffer.from(runtimeEngine) },
    { name: 'player/style.css', data: Buffer.from(playerCss) },
    ...fileEntries,
  ];
  const archive = makeZip(archiveFiles);
  const filename = `${safeFilename(args.title)}-${id.slice(0, 8)}.zip`;
  const directory = rootDir();
  await mkdir(directory, { recursive: true });
  const outputPath = path.join(directory, `${id}.zip`);
  const tempPath = `${outputPath}.tmp`;
  await writeFile(tempPath, archive, { flag: 'wx' });
  await rename(tempPath, outputPath);

  const summary: MicroprogramSummary = {
    id,
    title: args.title.trim(),
    description: args.description.trim(),
    discipline: args.discipline,
    createdAt,
    filename,
    sizeBytes: archive.length,
    model: args.model,
    files: resources.map((resource) => resource.name),
    downloadUrl: `/api/microprograms/${id}/download`,
  };
  const all = await listMicroprograms();
  const indexTmp = `${indexPath()}.tmp`;
  await writeFile(indexTmp, JSON.stringify([summary, ...all], null, 2), 'utf8');
  await rename(indexTmp, indexPath());
  return summary;
}

export async function listMicroprograms(): Promise<MicroprogramSummary[]> {
  try {
    const value: unknown = JSON.parse(await readFile(indexPath(), 'utf8'));
    return Array.isArray(value) ? value as MicroprogramSummary[] : [];
  } catch {
    return [];
  }
}

export async function readMicroprogramArchive(id: string): Promise<Buffer | null> {
  if (!/^[a-f0-9-]{36}$/i.test(id)) return null;
  try {
    return await readFile(path.join(rootDir(), `${id}.zip`));
  } catch {
    return null;
  }
}
