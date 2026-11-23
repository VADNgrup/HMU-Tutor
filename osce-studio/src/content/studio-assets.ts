import type { Discipline } from '@/content/schema';

export type StudioLibraryAsset = {
  id: string;
  discipline: Discipline | 'shared';
  folder: string;
  folderLabel: string;
  title: string;
  description: string;
  type: 'image' | 'model3d';
  originalFilename: string;
  mimeType: string;
  sizeBytes: number | null;
  previewUrl: string;
  fallbackPreviewUrl?: string;
  filePath: string | null;
  downloadUrl?: string;
  sourceUrl: string | null;
  author: string;
  license: string;
  attribution: string;
};
