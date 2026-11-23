import { z } from 'zod';
import type { Discipline } from '@/content/schema';
import type { GeneratedStation } from './microprograms';

const generatedSchema = z.strictObject({
  scenario: z.string().min(10).max(1000),
  objective: z.string().min(5).max(500),
  requirements: z.array(z.string().min(4).max(300)).min(2).max(6),
  prompt: z.string().min(5).max(500),
  steps: z.array(z.string().min(5).max(500)).min(3).max(8),
  answerTitle: z.string().min(2).max(160),
  answerBody: z.string().min(8).max(1200),
  answerExplanation: z.string().min(8).max(1800),
  reviewNotes: z.array(z.string().min(5).max(400)).max(8),
});

const generatedJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    scenario: { type: 'string' },
    objective: { type: 'string' },
    requirements: { type: 'array', items: { type: 'string' } },
    prompt: { type: 'string' },
    steps: { type: 'array', items: { type: 'string' } },
    answerTitle: { type: 'string' },
    answerBody: { type: 'string' },
    answerExplanation: { type: 'string' },
    reviewNotes: { type: 'array', items: { type: 'string' } },
  },
  required: ['scenario', 'objective', 'requirements', 'prompt', 'steps', 'answerTitle', 'answerBody', 'answerExplanation', 'reviewNotes'],
} as const;

type SourceInput = {
  title: string;
  description: string;
  discipline: Discipline;
  notes: string;
  images: { name: string; mimeType: string; bytes: Buffer }[];
};

export const DEFAULT_OPENAI_MODEL = 'gpt-6-luna';

export async function generateStationFromSources(source: SourceInput): Promise<{ generated: GeneratedStation; model: string }> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('Chưa cấu hình OPENAI_API_KEY trên máy chủ.');

  const model = process.env.OPENAI_MICROPROGRAM_MODEL || DEFAULT_OPENAI_MODEL;
  const content: Array<Record<string, unknown>> = [
    {
      type: 'input_text',
      text: [
        `Tên trạm do người tạo đặt: ${source.title}`,
        `Mô tả do người tạo đặt: ${source.description}`,
        `Phân môn: ${source.discipline}`,
        'Tư liệu nguồn (văn bản và bản chép lời audio):',
        source.notes || '(Không có văn bản trích xuất được.)',
      ].join('\n\n'),
    },
  ];
  for (const image of source.images) {
    content.push({ type: 'input_text', text: `Ảnh nguồn: ${image.name}` });
    content.push({
      type: 'input_image',
      image_url: `data:${image.mimeType};base64,${image.bytes.toString('base64')}`,
      detail: 'high',
    });
  }

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    signal: AbortSignal.timeout(120_000),
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      store: false,
      reasoning: { effort: 'low' },
      input: [
        {
          role: 'developer',
          content: [{
            type: 'input_text',
            text: [
              'Bạn hỗ trợ giảng viên tạo bản nháp microprogram luyện OSCE bằng tiếng Việt.',
              'Chỉ dùng thông tin có trong tên/mô tả/tư liệu người dùng cung cấp. Không tự bổ sung chỉ định điều trị, ngưỡng chẩn đoán, khuyến cáo hoặc bước thủ thuật y khoa nếu nguồn không nói rõ.',
              'Tạo một hoạt động duy nhất dạng sắp xếp trình tự 3–8 bước. Trả steps theo thứ tự được nguồn hỗ trợ; nếu nguồn chưa đủ để xác định thứ tự, nêu rõ trong reviewNotes và không bịa bước, nhưng vẫn tạo danh sách gợi ý cần duyệt.',
              'Đáp án và giải thích phải thể hiện đây là tài liệu học tập cần giảng viên chuyên môn xác nhận. Không tạo hoặc chạy mã chương trình.',
              'Tên và mô tả do người dùng đặt, hệ thống sẽ giữ nguyên; không cần lặp lại chúng trong output.',
            ].join('\n'),
          }],
        },
        { role: 'user', content },
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'osce_microprogram_station',
          strict: true,
          schema: generatedJsonSchema,
        },
      },
      max_output_tokens: 2400,
    }),
  });

  const payload = await response.json().catch(() => null) as {
    error?: { message?: string };
    output_text?: string;
    output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  } | null;
  if (!response.ok) {
    throw new Error(payload?.error?.message || `OpenAI API trả về HTTP ${response.status}.`);
  }

  const outputText = payload?.output_text || payload?.output?.flatMap((item) => item.content ?? []).find((item) => item.type === 'output_text')?.text;
  if (!outputText) throw new Error('OpenAI không trả nội dung microprogram.');
  let decoded: unknown;
  try {
    decoded = JSON.parse(outputText);
  } catch {
    throw new Error('OpenAI trả về JSON không đọc được.');
  }
  const checked = generatedSchema.safeParse(decoded);
  if (!checked.success) throw new Error('Nội dung OpenAI tạo ra chưa đúng cấu trúc microprogram.');
  return { generated: checked.data, model };
}
