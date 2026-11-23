import type { Metadata } from 'next';
import { ReviewList } from '@/components/ReviewList';
import { isVisibleToLearners, loadContent } from '@/content/load';

export const metadata: Metadata = {
  title: 'Ôn tập',
  description: 'Các trạm đã bắt đầu và kết quả luyện được lưu trên thiết bị này.',
};

/** Danh sách trạm phụ thuộc REQUIRE_PUBLISHED lúc chạy, không dựng sẵn. */
export const dynamic = 'force-dynamic';

export default async function ReviewPage() {
  const content = await loadContent();
  const stations = content.stations.filter(isVisibleToLearners);

  return (
    <div className="review-placeholder">
      <div className="eyebrow">
        <span className="eyebrow-mark" aria-hidden="true">↻</span> TIẾN ĐỘ TRÊN THIẾT BỊ
      </div>
      <h1>Ôn tập các trạm đã làm</h1>
      <p>
        Tiến độ được lưu trong trình duyệt của lab và không gửi lên máy chủ. Xoá dữ liệu trình duyệt sẽ xoá luôn tiến độ này.
      </p>
      <ReviewList stations={stations} />
    </div>
  );
}
