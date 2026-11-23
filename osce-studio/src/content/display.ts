import type { Discipline, WorkflowStatus } from './schema';

export const disciplineInfo: Record<Discipline, { name: string; color: 'coral' | 'blue' | 'amber'; short: string }> = {
  'tim-mach': { name: 'Tim mạch', color: 'coral', short: 'TM' },
  'ho-hap': { name: 'Hô hấp', color: 'blue', short: 'HH' },
  'chan-thuong': { name: 'Chấn thương chỉnh hình', color: 'amber', short: 'CT' },
};

export const disciplineOrder: Discipline[] = ['tim-mach', 'ho-hap', 'chan-thuong'];

export const workflowLabels: Record<WorkflowStatus, string> = {
  draft: 'Bản nháp',
  review: 'Đang chờ duyệt',
  approved: 'Đã duyệt',
  published: 'Đã xuất bản',
};

export const workflowChip: Record<WorkflowStatus, string> = {
  draft: '◉ Bản nháp · chờ giảng viên duyệt',
  review: '◉ Đang chờ giảng viên duyệt',
  approved: '✓ Đã được giảng viên duyệt',
  published: '✓ Đã xuất bản',
};
