import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="page-state">
      <h1>Không tìm thấy trạm</h1>
      <p>Đường dẫn này không có trong kho trạm, hoặc trạm chưa được xuất bản khi lab bật chế độ chỉ hiện nội dung đã duyệt.</p>
      <p>
        <Link className="view-all" href="/#library">
          ← Quay lại kho trạm
        </Link>
      </p>
    </div>
  );
}
