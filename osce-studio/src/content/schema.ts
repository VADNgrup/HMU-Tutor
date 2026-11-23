import { z } from 'zod';

export const DISCIPLINES = ['tim-mach', 'ho-hap', 'chan-thuong'] as const;
export const COLORS = ['coral', 'blue', 'amber'] as const;
export const WORKFLOW_STATUSES = ['draft', 'review', 'approved', 'published'] as const;
export const disciplineSchema = z.enum(DISCIPLINES);

export type Discipline = (typeof DISCIPLINES)[number];
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

const slug = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'phải dùng chữ thường, số và dấu gạch nối');

const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: 'phải là thời điểm ISO hợp lệ',
});

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

export const sceneSchema = z.strictObject({
  id: slug,
  label: z.string().min(1),
  /** [x, y, width, height] — hệ toạ độ dùng chung cho marker của trạm. */
  viewBox: z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]),
  file: z.string().regex(/^\/scenes\/[a-z0-9-]+\.svg$/, 'phải trỏ tới /scenes/*.svg'),
  credit: z.strictObject({
    author: z.string().min(1),
    license: z.string().min(1),
    sourceUrl: z.url().optional(),
    note: z.string().optional(),
  }),
});

export const stationBankIndexSchema = z.strictObject({
  format: z.literal('tram-hoc.station-bank'),
  version: z.literal('1.0.0'),
  updatedAt: isoDate,
  stations: z.array(slug).min(1),
});

export const stationPackageManifestSchema = z.strictObject({
  format: z.literal('tram-hoc.station'),
  version: z.literal('1.0.0'),
  id: slug,
  code: z.string().min(2),
  config: z.literal('config.json'),
  logic: z.literal('logic.json'),
  assets: z.literal('assets.json'),
});

/* ------------------------------------------------------------------ */
/* Asset                                                               */
/* ------------------------------------------------------------------ */

export const assetSchema = z.strictObject({
  id: z.string().min(1),
  stationId: slug,
  type: z.enum(['audio', 'image', 'model3d', 'video', 'document']),
  title: z.string().min(2),
  originalFilename: z.string().min(1),
  storagePath: z.string().min(1),
  mimeType: z.string().min(3),
  sizeBytes: z.number().int().nonnegative().nullable(),
  sourceUrl: z.url().nullable(),
  author: z.string().min(2),
  license: z.string().min(2),
  attribution: z.string().min(2),
  reviewStatus: z.enum(['draft', 'review', 'approved']),
  uploadedAt: isoDate,
});

/* ------------------------------------------------------------------ */
/* Interaction                                                         */
/* ------------------------------------------------------------------ */

export const pointSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  x: z.number(),
  y: z.number(),
  position3D: z.tuple([z.number(), z.number(), z.number()]).optional(),
});

export const anchorSchema = z.strictObject({
  stepId: z.string().min(1),
  x: z.number(),
  y: z.number(),
  position3D: z.tuple([z.number(), z.number(), z.number()]).optional(),
});

export const hotspotSequenceSchema = z.strictObject({
  type: z.literal('hotspot-sequence'),
  prompt: z.string().min(1),
  correctOrderIds: z.array(z.string().min(1)).min(1),
});

export const sequenceSchema = z.strictObject({
  type: z.literal('sequence'),
  prompt: z.string().min(1),
  items: z
    .array(z.strictObject({ id: z.string().min(1), text: z.string().min(1) }))
    .min(2),
  correctOrderIds: z.array(z.string().min(1)).min(2),
});

export const audioCountSchema = z.strictObject({
  type: z.literal('audio-count'),
  prompt: z.string().min(1),
  audioAssetId: z.string().min(1),
  durationSeconds: z.number().int().min(1).max(600),
  expectedCount: z.number().int().min(1).max(600),
  tolerance: z.number().int().min(0),
});

export const imageRegionSchema = z.strictObject({
  type: z.literal('image-region'),
  prompt: z.string().min(1),
  imageAssetId: z.string().min(1),
  imageWidth: z.number().int().positive(),
  imageHeight: z.number().int().positive(),
  regions: z.array(
    z.strictObject({
      id: z.string().min(1),
      label: z.string().min(1),
      /** Polygon vertices use the original pixel coordinate system of the image. */
      vertices: z.array(z.tuple([z.number(), z.number()])).min(3),
    }),
  ).min(2),
  correctRegionIds: z.array(z.string().min(1)).min(1),
});

export const interactionSchema = z.discriminatedUnion('type', [
  hotspotSequenceSchema,
  sequenceSchema,
  audioCountSchema,
  imageRegionSchema,
]);

export type HotspotSequenceSpec = z.infer<typeof hotspotSequenceSchema>;
export type SequenceSpec = z.infer<typeof sequenceSchema>;
export type AudioCountSpec = z.infer<typeof audioCountSchema>;
export type ImageRegionSpec = z.infer<typeof imageRegionSchema>;
export type InteractionSpec = z.infer<typeof interactionSchema>;
export type InteractionType = InteractionSpec['type'];

/* ------------------------------------------------------------------ */
/* Station                                                             */
/* ------------------------------------------------------------------ */

export const stationVisualSchema = z.strictObject({
  scene: slug.nullable(),
  imageAssetId: z.string().min(1).optional(),
  model3dAssetId: z.string().min(1).optional(),
  imageWidth: z.number().int().positive().optional(),
  imageHeight: z.number().int().positive().optional(),
  title: z.string().min(1),
  instruction: z.string().min(1),
  points: z.array(pointSchema).default([]),
  sequenceAnchors: z.array(anchorSchema).optional(),
});

export const stationAnswerSchema = z.strictObject({
  title: z.string().min(1),
  body: z.string().min(1),
  explanation: z.string().min(1),
});

export const stationConfigSchema = z.strictObject({
    id: slug,
    code: z.string().min(2),
    discipline: disciplineSchema,
    color: z.enum(COLORS),
    title: z.string().min(3),
    description: z.string().min(5),
    scenario: z.string().min(5),
    objective: z.string().min(5),
    requirements: z.array(z.string().min(2)).min(1),
    visual: stationVisualSchema,
    answer: stationAnswerSchema,
    assets: z.array(z.string().min(1)),
    workflow: z.strictObject({
      status: z.enum(WORKFLOW_STATUSES),
      authors: z.array(z.string().min(1)),
      reviewer: z.string().min(1).nullable(),
      reviewedAt: isoDate.nullable(),
    }),
  });

export const stationSchema = stationConfigSchema
  .extend({ interaction: interactionSchema })
  .superRefine((station, ctx) => {
    const { interaction, visual } = station;

    if ((visual.imageAssetId && (!visual.imageWidth || !visual.imageHeight)) || (!visual.imageAssetId && (visual.imageWidth || visual.imageHeight))) {
      ctx.addIssue({ code: 'custom', path: ['visual', 'imageAssetId'], message: 'ảnh nền cần có đủ imageWidth và imageHeight' });
    }

    if (interaction.type === 'hotspot-sequence') {
      const pointIds = visual.points.map((point) => point.id);
      if (new Set(pointIds).size !== pointIds.length) {
        ctx.addIssue({ code: 'custom', path: ['visual', 'points'], message: 'id điểm bị trùng' });
      }
      const expected = new Set(interaction.correctOrderIds);
      if (
        expected.size !== interaction.correctOrderIds.length ||
        expected.size !== pointIds.length ||
        pointIds.some((id) => !expected.has(id))
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['interaction', 'correctOrderIds'],
          message: 'phải chứa đúng mỗi điểm trong visual.points một lần',
        });
      }
    }

    if (interaction.type === 'sequence') {
      const itemIds = interaction.items.map((item) => item.id);
      if (new Set(itemIds).size !== itemIds.length) {
        ctx.addIssue({ code: 'custom', path: ['interaction', 'items'], message: 'id bước bị trùng' });
      }
      const expected = new Set(interaction.correctOrderIds);
      if (
        expected.size !== interaction.correctOrderIds.length ||
        expected.size !== itemIds.length ||
        itemIds.some((id) => !expected.has(id))
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['interaction', 'correctOrderIds'],
          message: 'phải chứa đúng mỗi bước trong interaction.items một lần',
        });
      }
      for (const anchor of visual.sequenceAnchors ?? []) {
        if (!itemIds.includes(anchor.stepId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['visual', 'sequenceAnchors'],
            message: `stepId "${anchor.stepId}" không có trong interaction.items`,
          });
        }
      }
    }

    if (interaction.type === 'image-region') {
      const regionIds = interaction.regions.map((region) => region.id);
      if (new Set(regionIds).size !== regionIds.length) {
        ctx.addIssue({ code: 'custom', path: ['interaction', 'regions'], message: 'id vùng ảnh bị trùng' });
      }
      const targets = new Set(interaction.correctRegionIds);
      if (
        targets.size !== interaction.correctRegionIds.length ||
        interaction.correctRegionIds.some((id) => !regionIds.includes(id))
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['interaction', 'correctRegionIds'],
          message: 'phải tham chiếu các vùng trong interaction.regions, không trùng id',
        });
      }
      interaction.regions.forEach((region, regionIndex) => {
        region.vertices.forEach(([x, y], vertexIndex) => {
          if (x < 0 || x > interaction.imageWidth || y < 0 || y > interaction.imageHeight) {
            ctx.addIssue({
              code: 'custom',
              path: ['interaction', 'regions', regionIndex, 'vertices', vertexIndex],
              message: 'tọa độ phải nằm trong kích thước ảnh',
            });
          }
        });
      });
    }

    if (station.workflow.status === 'approved' || station.workflow.status === 'published') {
      if (!station.workflow.reviewer || !station.workflow.reviewedAt) {
        ctx.addIssue({
          code: 'custom',
          path: ['workflow'],
          message: 'trạm đã duyệt/xuất bản cần reviewer và reviewedAt',
        });
      }
    }
  });

export type Station = z.infer<typeof stationSchema>;
export type StationConfig = z.infer<typeof stationConfigSchema>;
export type StationVisual = z.infer<typeof stationVisualSchema>;
export type StationAnswer = z.infer<typeof stationAnswerSchema>;
export type Asset = z.infer<typeof assetSchema>;
export type Scene = z.infer<typeof sceneSchema>;
