import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATIONS_DIR = path.join(process.cwd(), 'stations');
const mimeTypes: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.glb': 'model/gltf-binary',
  '.gz': 'application/gzip',
  '.br': 'application/octet-stream',
};

export async function GET(request: Request, { params }: { params: Promise<{ stationId: string; filename: string }> }) {
  const { stationId, filename } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(stationId) || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(filename)) {
    return Response.json({ error: 'Không tìm thấy tài nguyên.' }, { status: 404 });
  }

  const file = path.resolve(STATIONS_DIR, stationId, 'assets', filename);
  if (!file.startsWith(path.resolve(STATIONS_DIR) + path.sep)) {
    return Response.json({ error: 'Không tìm thấy tài nguyên.' }, { status: 404 });
  }

  try {
    const [bytes, info] = await Promise.all([readFile(file), stat(file)]);
    const compressedGlb = filename.toLowerCase().endsWith('.glb.gz') || filename.toLowerCase().endsWith('.glb.br');
    const contentType = compressedGlb ? 'model/gltf-binary' : mimeTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream';
    const contentEncoding: Record<string, string> = compressedGlb ? { 'Content-Encoding': filename.toLowerCase().endsWith('.br') ? 'br' : 'gzip' } : {};
    const range = request.headers.get('range');
    if (range && !compressedGlb) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } });
      }
      const suffixLength = match[1] ? null : Number(match[2]);
      const start = match[1] ? Number(match[1]) : Math.max(0, info.size - (suffixLength || 0));
      const end = match[2] && match[1] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
      if (start >= info.size || end < start) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } });
      }
      const chunk = new Uint8Array(bytes.subarray(start, end + 1));
      return new Response(chunk, {
        status: 206,
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${start}-${end}/${info.size}`,
          'Content-Length': String(chunk.byteLength),
          'Content-Type': contentType,
          'Content-Disposition': `inline; filename="${filename}"`,
          'Cache-Control': 'public, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
          ...contentEncoding,
        },
      });
    }

    return new Response(new Uint8Array(bytes), {
      headers: {
        'Accept-Ranges': 'bytes',
        'Content-Length': String(info.size),
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${filename}"`,
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        ...contentEncoding,
      },
    });
  } catch {
    return Response.json({ error: 'Không tìm thấy tài nguyên của trạm.' }, { status: 404 });
  }
}
