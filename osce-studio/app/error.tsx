'use client';

import { useEffect } from 'react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const isContentError = error.name === 'ContentError';

  return (
    <div className="page-state">
      <h1>{isContentError ? 'Nội dung trạm chưa hợp lệ' : 'Có lỗi khi mở trang'}</h1>
      <p>
        {isContentError
          ? 'Kiểm tra stations/index.json, các file trong stations/{id}/ và data/scenes.json. Chạy npm run content:check để xem chi tiết.'
          : 'Thử tải lại trang. Nếu lỗi vẫn còn, xem log của máy chủ Next.js trong lab.'}
      </p>
      {error.digest ? (
        <p>
          Mã lỗi: <code>{error.digest}</code>
        </p>
      ) : null}
      <p>
        <button className="button-primary" type="button" onClick={reset}>
          Thử lại
        </button>
      </p>
    </div>
  );
}
