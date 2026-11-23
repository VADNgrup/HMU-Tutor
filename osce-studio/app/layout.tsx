import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Shell } from '@/components/Shell';
import { isVisibleToLearners, loadContent } from '@/content/load';
import type { Discipline } from '@/content/schema';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'trạm học · Luyện trạm OSCE 2D',
    template: '%s · trạm học',
  },
  description:
    'Prototype luyện trạm OSCE 2D cho sinh viên y khoa: chạm theo trình tự, sắp xếp bước và nghe-đếm. Chạy offline trong lab.',
  applicationName: 'trạm học',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f6f7f2',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const counts: Record<Discipline, number> = { 'tim-mach': 0, 'ho-hap': 0, 'chan-thuong': 0 };
  let total = 0;

  try {
    const content = await loadContent();
    const visible = content.stations.filter(isVisibleToLearners);
    total = visible.length;
    for (const station of visible) counts[station.discipline] += 1;
  } catch {
    // Trang lỗi của từng route sẽ hiển thị chi tiết nội dung không hợp lệ.
  }

  return (
    <html lang="vi">
      <body>
        <a className="skip-link" href="#main">
          Bỏ qua điều hướng
        </a>
        <Shell counts={counts} total={total}>
          {children}
        </Shell>
      </body>
    </html>
  );
}
