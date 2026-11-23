'use client';

import { useMemo, useState } from 'react';
import { disciplineInfo, disciplineOrder } from '@/content/display';
import type { Asset, Discipline, Scene, Station } from '@/content/schema';
import { useProgress } from '@/lib/progress';
import { StationCard } from './StationCard';

type Preview = { scene: Scene; inner: string };

type Props = {
  stations: Station[];
  assets: Asset[];
  previews: Record<string, Preview>;
  initialDiscipline: Discipline | 'all';
};

export function StationLibrary({ stations, assets, previews, initialDiscipline }: Props) {
  const [discipline, setDiscipline] = useState<Discipline | 'all'>(initialDiscipline);
  const [query, setQuery] = useState('');
  const progress = useProgress();

  const counts = useMemo(() => {
    const base = { 'tim-mach': 0, 'ho-hap': 0, 'chan-thuong': 0 } as Record<Discipline, number>;
    for (const station of stations) base[station.discipline] += 1;
    return base;
  }, [stations]);

  const doneCount = useMemo(
    () => stations.filter((station) => progress[station.id]?.done).length,
    [stations, progress],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('vi');
    return stations.filter((station) => {
      if (discipline !== 'all' && station.discipline !== discipline) return false;
      if (!needle) return true;
      const haystack = `${station.title} ${station.description} ${disciplineInfo[station.discipline].name} ${station.code}`.toLocaleLowerCase('vi');
      return haystack.includes(needle);
    });
  }, [stations, discipline, query]);

  const heading = discipline === 'all' ? 'Kho trạm đã lưu' : disciplineInfo[discipline].name;
  const draftCount = stations.filter((station) => station.workflow.status !== 'published').length;

  return (
    <>
      <div className="welcome-grid">
        <section className="hero">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="eyebrow-mark" aria-hidden="true">✳</span> KHO TRẠM 2D · LUYỆN QUY TRÌNH
            </div>
            <h1>Chạm, sắp xếp, nghe và thực hành.</h1>
            <p>
              Kho này tập trung vào các bước khám, vị trí thao tác và kỹ năng nghe. Hoàn thành phần luyện trước rồi mở đáp án
              tham khảo.
            </p>
            <button
              className="button-primary"
              type="button"
              onClick={() => document.getElementById('library')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Bắt đầu luyện <span className="arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </section>

        <section className="progress-card" aria-label="Tiến độ luyện trạm">
          <div className="progress-heading">
            <span>Tiến độ luyện trạm</span>
            <span className="progress-icon" aria-hidden="true">↗</span>
          </div>
          <div className="progress-number">
            {doneCount}
            <small> / {stations.length} trạm</small>
          </div>
          <div className="progress-caption">Đã hoàn thành phần thao tác</div>
          <div className="progress-bar">
            <span style={{ width: `${stations.length ? Math.round((doneCount / stations.length) * 100) : 0}%` }} />
          </div>
        </section>
      </div>

      <div className="section-heading" id="library">
        <div>
          <h2>{heading}</h2>
          <p>{stations.length} trạm · 3 phân môn · bản nháp chờ duyệt chuyên môn</p>
        </div>
        {discipline !== 'all' ? (
          <button className="view-all" type="button" onClick={() => setDiscipline('all')}>
            Hiện tất cả →
          </button>
        ) : null}
      </div>

      {draftCount ? (
        <div className="content-notice library-notice" role="note">
          <b aria-hidden="true">ⓘ</b>
          <span>
            {draftCount} trạm đang ở trạng thái bản nháp hoặc chờ duyệt. Nội dung chỉ dùng để luyện thử; đáp án và trình tự cần
            giảng viên chuyên môn xác nhận trước khi dùng chính thức.
          </span>
        </div>
      ) : null}

      <div className="filter-row">
        <div className="filters" role="group" aria-label="Lọc theo phân môn">
          <button
            className={`filter-chip ${discipline === 'all' ? 'active' : ''}`}
            type="button"
            aria-pressed={discipline === 'all'}
            onClick={() => setDiscipline('all')}
          >
            Tất cả <span>{String(stations.length).padStart(2, '0')}</span>
          </button>
          {disciplineOrder.map((item) => (
            <button
              key={item}
              className={`filter-chip ${discipline === item ? 'active' : ''}`}
              type="button"
              aria-pressed={discipline === item}
              onClick={() => setDiscipline(item)}
            >
              {disciplineInfo[item].name}
            </button>
          ))}
        </div>

        <label className="search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            placeholder="Tìm trạm..."
            aria-label="Tìm trạm"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>

      <div className="station-grid">
        {filtered.length ? (
          filtered.map((station) => (
            <StationCard
              key={station.id}
              station={station}
              assets={assets}
              preview={station.visual.scene ? previews[station.visual.scene] : undefined}
              done={Boolean(progress[station.id]?.done)}
            />
          ))
        ) : (
          <div className="empty-state">Chưa tìm thấy trạm phù hợp.</div>
        )}
      </div>

      <section className="workflow-strip">
        <div className="workflow-label">QUY TRÌNH NỘI DUNG</div>
        <div className="workflow-steps">
          <span className="workflow-step"><b>1</b> Đội thiết kế + AI tạo cấu hình</span>
          <span className="workflow-arrow" aria-hidden="true">→</span>
          <span className="workflow-step"><b>2</b> Giảng viên duyệt</span>
          <span className="workflow-arrow" aria-hidden="true">→</span>
          <span className="workflow-step"><b>3</b> Đưa bản duyệt vào kho</span>
        </div>
      </section>
    </>
  );
}
