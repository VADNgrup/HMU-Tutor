import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';

const allowed = new Set([
  'SMART-Arteries-pathophysiology.pptx',
  'SMART-Arteries-physiology.pptx',
  'SMART-Bone-fractures.pptx',
  'SMART-Bones.pptx',
  'SMART-Medical-acts.pptx',
  'SMART-Respiratory-system.pptx',
]);

export async function GET(_request: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  if (!allowed.has(filename)) return Response.json({ error: 'Không tìm thấy tài liệu.' }, { status: 404 });

  const file = path.join(process.cwd(), 'assets', filename);
  try {
    const [data, info] = await Promise.all([readFile(file), stat(file)]);
    return new Response(data, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Length': String(info.size),
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return Response.json({ error: 'Tài liệu nguồn không có trong assets/.' }, { status: 404 });
  }
}
