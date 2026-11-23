import { disciplineSchema } from '@/content/schema';
import { generateStationFromSources } from '@/lib/openai-station';
import { listMicroprograms, storeMicroprogram, type ProgramInputFile } from '@/lib/microprograms';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 12 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const TEXT_EXTENSIONS = new Set(['.txt', '.md']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.mp4', '.mpeg', '.mpga', '.webm', '.ogg', '.flac']);
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function extension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot >= 0 ? filename.slice(lastDot).toLowerCase() : '';
}

function isFile(value: FormDataEntryValue | null): value is File {
  return Boolean(value && typeof value !== 'string' && 'arrayBuffer' in value && 'name' in value);
}

async function transcribeAudio(file: ProgramInputFile): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('Chưa cấu hình OPENAI_API_KEY trên máy chủ.');
  const form = new FormData();
  const upload = new File([new Uint8Array(file.bytes)], file.originalName, { type: file.mimeType });
  form.set('file', upload);
  form.set('model', process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-transcribe');
  form.set('response_format', 'json');
  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(120_000),
  });
  const payload = await response.json().catch(() => null) as { text?: string; error?: { message?: string } } | null;
  if (!response.ok) throw new Error(payload?.error?.message || `OpenAI transcription trả về HTTP ${response.status}.`);
  if (!payload?.text?.trim()) throw new Error(`Không nhận được bản chép lời cho ${file.originalName}.`);
  return payload.text.trim();
}

export async function GET() {
  const items = await listMicroprograms();
  return Response.json({ items, format: 'tram-hoc.microprogram.archive/1.0.0' }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return Response.json({ error: 'Chưa cấu hình OPENAI_API_KEY. Thêm khóa API vào biến môi trường của máy chủ để bật tạo trạm.' }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: 'Không đọc được dữ liệu tải lên.' }, { status: 400 });
  }

  const title = String(form.get('title') || '').trim();
  const description = String(form.get('description') || '').trim();
  const disciplineValue = String(form.get('discipline') || '');
  const discipline = disciplineSchema.safeParse(disciplineValue);
  const userText = String(form.get('text') || '').trim();
  if (title.length < 3 || title.length > 100) return Response.json({ error: 'Tên trạm cần từ 3 đến 100 ký tự.' }, { status: 400 });
  if (description.length < 10 || description.length > 700) return Response.json({ error: 'Mô tả cần từ 10 đến 700 ký tự.' }, { status: 400 });
  if (!discipline.success) return Response.json({ error: 'Hãy chọn một phân môn hợp lệ.' }, { status: 400 });
  if (userText.length > 24_000) return Response.json({ error: 'Phần văn bản nhập trực tiếp tối đa 24.000 ký tự.' }, { status: 400 });

  const uploaded = form.getAll('files').filter(isFile);
  if (uploaded.length > MAX_FILES) return Response.json({ error: `Tối đa ${MAX_FILES} tệp trong một microprogram.` }, { status: 400 });
  let totalBytes = 0;
  const accepted: ProgramInputFile[] = [];
  const images: { name: string; mimeType: string; bytes: Buffer }[] = [];
  const notes: string[] = userText ? [`Nội dung người tạo nhập:\n${userText}`] : [];

  for (const file of uploaded) {
    if (file.size === 0) continue;
    if (file.size > MAX_FILE_BYTES) return Response.json({ error: `Tệp ${file.name} vượt giới hạn 12 MB.` }, { status: 413 });
    totalBytes += file.size;
    if (totalBytes > MAX_TOTAL_BYTES) return Response.json({ error: 'Tổng dung lượng tải lên tối đa 20 MB.' }, { status: 413 });
    const ext = extension(file.name);
    const type = file.type.toLowerCase();
    if (!IMAGE_TYPES.has(type) && !AUDIO_EXTENSIONS.has(ext) && !TEXT_EXTENSIONS.has(ext)) {
      return Response.json({ error: `Định dạng ${file.name} chưa hỗ trợ. Dùng PNG/JPEG/WebP, audio phổ biến, TXT hoặc MD.` }, { status: 415 });
    }
    if (IMAGE_TYPES.has(type) && !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      return Response.json({ error: `Phần mở rộng ảnh ${file.name} không khớp định dạng ảnh.` }, { status: 415 });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const mimeType = IMAGE_TYPES.has(type) ? type : TEXT_EXTENSIONS.has(ext) ? 'text/plain; charset=utf-8' : type || 'application/octet-stream';
    const item = { originalName: file.name, mimeType, bytes };
    accepted.push(item);
    if (IMAGE_TYPES.has(type)) images.push({ name: file.name, mimeType, bytes });
    else if (TEXT_EXTENSIONS.has(ext)) notes.push(`Tệp văn bản ${file.name}:\n${bytes.toString('utf8').slice(0, 24_000)}`);
  }

  if (!userText && accepted.length === 0) return Response.json({ error: 'Nhập tư liệu hoặc tải lên ít nhất một tệp ảnh, audio, TXT hay MD.' }, { status: 400 });

  try {
    for (const file of accepted.filter((entry) => AUDIO_EXTENSIONS.has(extension(entry.originalName)))) {
      const transcript = await transcribeAudio(file);
      notes.push(`Bản chép lời audio ${file.originalName}:\n${transcript}`);
      accepted.push({ originalName: `${file.originalName}.transcript.txt`, mimeType: 'text/plain; charset=utf-8', bytes: Buffer.from(transcript) });
    }
    const sourceNotes = notes.join('\n\n');
    const { generated, model } = await generateStationFromSources({
      title,
      description,
      discipline: discipline.data,
      notes: sourceNotes,
      images,
    });
    const item = await storeMicroprogram({
      title,
      description,
      discipline: discipline.data,
      model,
      generated,
      inputFiles: accepted,
      sourceNotes,
    });
    return Response.json({ item, generated }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không tạo được microprogram.';
    const status = message.includes('OPENAI_API_KEY') ? 503 : message.includes('timed out') || message.includes('aborted') ? 504 : 502;
    return Response.json({ error: message }, { status });
  }
}
