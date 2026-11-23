import { listMicroprograms, readMicroprogramArchive } from '@/lib/microprograms';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [archive, items] = await Promise.all([readMicroprogramArchive(id), listMicroprograms()]);
  if (!archive) return Response.json({ error: 'Không tìm thấy microprogram.' }, { status: 404 });
  const filename = items.find((item) => item.id === id)?.filename || `microprogram-${id.slice(0, 8)}.zip`;
  const body = new Uint8Array(archive.length);
  body.set(archive);
  return new Response(body, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Length': String(archive.length),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
