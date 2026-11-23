'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { disciplineInfo, disciplineOrder } from '@/content/display';
import type { Discipline } from '@/content/schema';

const openAssetSources = [
  {
    name: 'Servier Medical Art',
    detail: 'Minh họa giải phẫu và sinh lý; cần giữ thông tin ghi công.',
    license: 'CC BY 4.0',
    url: 'https://smart.servier.com/how-to-cite-servier-medical-art/',
  },
  {
    name: 'Wikimedia Commons',
    detail: 'Tìm ảnh, âm thanh và video; giấy phép áp dụng theo từng tệp.',
    license: 'Kiểm tra trang tệp và ghi công',
    url: 'https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia/en',
  },
  {
    name: 'PhysioNet · PTB-XL',
    detail: 'ECG 12 chuyển đạo thật, dùng để render ca đọc ECG.',
    license: 'CC BY 4.0',
    url: 'https://physionet.org/content/ptb-xl/1.0.3/',
  },
  {
    name: 'Human Atlas',
    detail: 'Tra cứu giải phẫu theo hệ cơ quan, tìm kiếm và cô lập cấu trúc; mô hình tham chiếu là nam trưởng thành.',
    license: 'Dữ liệu BodyParts3D · CC BY 4.0; cần ghi công',
    url: 'https://human-atlas.co/',
  },
  {
    name: 'Human Reference Atlas · HRA Portal',
    detail: 'Cổng khám phá dữ liệu atlas; có hình minh họa SVG/PNG và mô hình cơ quan GLB để tham khảo.',
    license: 'Kiểm tra giấy phép của từng tài nguyên',
    url: 'https://cns-iu.github.io/hra-portal-mvp0/',
  },
  {
    name: 'Human Atlas · mã nguồn',
    detail: 'Tham khảo cách tổ chức viewer 3D, tìm kiếm, chọn cấu trúc và điều khiển lớp giải phẫu.',
    license: 'Mã ứng dụng MIT; dữ liệu giải phẫu có giấy phép riêng',
    url: 'https://github.com/ashemag/human-atlas',
  },
];

type Props = {
  counts: Record<Discipline, number>;
  total: number;
  children: ReactNode;
};

export function Shell({ counts, total, children }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!resourcesOpen) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setResourcesOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resourcesOpen]);

  const isHome = pathname === '/';
  const isReview = pathname === '/review';
  const isMicroprograms = pathname.startsWith('/microprograms');
  const title = isReview ? 'Ôn tập' : isMicroprograms ? 'Quản lý trạm' : pathname.startsWith('/stations/') ? 'Trạm luyện' : 'Tổng quan';

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? 'open' : ''}`} id="sidebar">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>
            trạm<span className="brand-light">học</span>
          </span>
        </Link>

        <div className="side-label">KHÔNG GIAN HỌC</div>
        <nav className="main-nav" aria-label="Điều hướng chính">
          <Link href="/" className={`nav-item ${isHome ? 'active' : ''}`} aria-current={isHome ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden="true">⌂</span> Tổng quan
          </Link>
          <Link href="/#library" className="nav-item">
            <span className="nav-icon" aria-hidden="true">▦</span> Thư viện trạm
            <span className="nav-count">{String(total).padStart(2, '0')}</span>
          </Link>
          <Link href="/review" className={`nav-item ${isReview ? 'active' : ''}`} aria-current={isReview ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden="true">↻</span> Ôn tập
          </Link>
          <Link href="/microprograms" className={`nav-item ${isMicroprograms ? 'active' : ''}`} aria-current={isMicroprograms ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden="true">▧</span> Quản lý trạm
          </Link>
        </nav>

        <div className="side-label discipline-label">PHÂN MÔN</div>
        <nav className="discipline-nav" aria-label="Lọc theo phân môn">
          {disciplineOrder.map((discipline) => (
            <Link key={discipline} href={`/?discipline=${discipline}`} className="discipline-link">
              <i className={`dot dot-${disciplineInfo[discipline].color}`} aria-hidden="true" />
              {disciplineInfo[discipline].name}
              <span className="discipline-count">{String(counts[discipline] ?? 0).padStart(2, '0')}</span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="review-card">
            <div className="review-icon" aria-hidden="true">✳</div>
            <div>
              <strong>Nội dung đang thử nghiệm</strong>
              <p>Bản nháp do đội thiết kế và AI hỗ trợ. Giảng viên duyệt trước khi xuất bản.</p>
            </div>
          </div>
          <button className="nav-item resource-nav" type="button" onClick={() => setResourcesOpen(true)}>
            <span className="nav-icon" aria-hidden="true">↗</span> Tìm tài nguyên mở
          </button>
          <div className="profile-row">
            <div className="avatar" aria-hidden="true">SV</div>
            <div>
              <strong>Sinh viên</strong>
              <small>Không gian ôn luyện</small>
            </div>
            <span className="profile-more" aria-hidden="true">•••</span>
          </div>
        </div>
      </aside>

      <main className="main-area" id="main">
        <header className="topbar">
          <button
            className="mobile-menu"
            type="button"
            aria-label="Mở điều hướng"
            aria-expanded={open}
            aria-controls="sidebar"
            onClick={() => setOpen((value) => !value)}
          >
            ☰
          </button>
          <div className="breadcrumb">
            <span>Không gian học</span>
            <b aria-hidden="true">/</b>
            <strong>{title}</strong>
          </div>
          <div className="topbar-right">
            <span className="study-chip">
              <i aria-hidden="true" /> Chế độ ôn luyện
            </span>
            <div className="top-avatar" aria-hidden="true">SV</div>
          </div>
        </header>
        {children}
      </main>

      {resourcesOpen ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setResourcesOpen(false);
          }}
        >
          <section className="resource-modal" role="dialog" aria-modal="true" aria-labelledby="resourceTitle">
            <button ref={closeButton} className="modal-close" type="button" aria-label="Đóng" onClick={() => setResourcesOpen(false)}>
              ×
            </button>
            <div className="eyebrow">
              <span className="eyebrow-mark" aria-hidden="true">↗</span> THƯ VIỆN THAM KHẢO
            </div>
            <h2 id="resourceTitle">Nguồn tham khảo và tài nguyên mở</h2>
            <p className="modal-intro">
              Tài nguyên gắn vào trạm cần lưu URL nguồn, tác giả, giấy phép và ghi công. Kiểm tra quyền của từng tệp trước khi đưa
              vào nội dung.
            </p>
            <div className="resource-list">
              {openAssetSources.map((source) => (
                <article className="resource-row" key={source.name}>
                  <div className="resource-symbol" aria-hidden="true">↗</div>
                  <div className="resource-info">
                    <strong>{source.name}</strong>
                    <p>{source.detail}</p>
                    <span className="resource-license">{source.license}</span>
                  </div>
                  <a className="resource-out" href={source.url} target="_blank" rel="noopener noreferrer" aria-label={`Mở ${source.name}`}>
                    ↗
                  </a>
                </article>
              ))}
            </div>
            <div className="license-note">
              <span aria-hidden="true">ⓘ</span>
              <p>Prototype chỉ gợi ý nơi tìm. Đội thiết kế ghi nhận nguồn và giấy phép; giảng viên duyệt tài nguyên cùng nội dung trạm.</p>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
