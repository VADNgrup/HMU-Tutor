import type { Metadata } from 'next';
import { MicroprogramManager } from '@/components/MicroprogramManager';

export const metadata: Metadata = {
  title: 'Quản lý trạm và microprogram',
  description: 'Tạo microprogram OSCE từ văn bản, hình ảnh và audio; tải gói ZIP độc lập.',
};

export const dynamic = 'force-dynamic';

export default function MicroprogramsPage() {
  return <MicroprogramManager />;
}
