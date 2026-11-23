'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { disciplineInfo } from '@/content/display';
import { workflowLabels } from '@/content/display';
import { StationVisualEditor } from '@/components/StationVisualEditor';
import { StudioAssetLibraryManager } from '@/components/StudioAssetLibraryManager';
import type { Asset, Discipline, InteractionSpec, InteractionType, Scene, StationAnswer, StationVisual, WorkflowStatus } from '@/content/schema';
import type { StudioLibraryAsset } from '@/content/studio-assets';

type Item = {
  id: string;
  title: string;
  description: string;
  discipline: Discipline;
  createdAt: string;
  filename: string;
  sizeBytes: number;
  model: string;
  files: string[];
  downloadUrl: string;
};

type StationItem = {
  id: string;
  code: string;
  discipline: Discipline;
  title: string;
  description: string;
  scenario: string;
  objective: string;
  requirements: string[];
  visual: StationVisual;
  answer: StationAnswer;
  interaction: InteractionSpec;
  interactionType: InteractionType;
  assetIds: string[];
  assetManifest: Asset[];
  scene: Scene | null;
  sceneInner: string | null;
  status: WorkflowStatus;
  reviewer: string | null;
};

const interactionLabels: Record<InteractionType, string> = {
  'hotspot-sequence': 'Chạm theo trình tự',
  sequence: 'Sắp xếp bước',
  'audio-count': 'Nghe và đếm',
  'image-region': 'Chọn vùng trên ảnh',
};

const dateFormatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });

function formatBytes(size: number): string {
  if (size < 1024 * 1024) return `${Math.ceil(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function stationSlug(title: string): string {
  return title.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tram-moi';
}

function stationPrefix(discipline: Discipline): string {
  return discipline === 'tim-mach' ? 'TM' : discipline === 'ho-hap' ? 'HH' : 'CT';
}

export function MicroprogramManager() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [stations, setStations] = useState<StationItem[]>([]);
  const [libraryAssets, setLibraryAssets] = useState<StudioLibraryAsset[]>([]);
  const [libraryError, setLibraryError] = useState('');
  const [loading, setLoading] = useState(true);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingStationId, setSavingStationId] = useState('');
  const [error, setError] = useState('');
  const [stationsError, setStationsError] = useState('');
  const [notice, setNotice] = useState('');
  const [created, setCreated] = useState<Item | null>(null);
  const [stationSearch, setStationSearch] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState<Discipline | 'all'>('all');
  const [editingStationId, setEditingStationId] = useState('');
  const [creatingStation, setCreatingStation] = useState(false);
  const [creatingStationBusy, setCreatingStationBusy] = useState(false);
  const [activeSection, setActiveSection] = useState<'stations' | 'microprograms' | 'assets'>('stations');

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch('/api/microprograms', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không tải được danh sách microprogram.');
      setItems(data.items ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không tải được danh sách microprogram.');
    } finally {
      setLoading(false);
    }
  }

  async function refreshStations() {
    setStationsLoading(true);
    setStationsError('');
    try {
      const response = await fetch('/api/station-bank', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không tải được ngân hàng trạm.');
      const list = (data.items ?? []) as StationItem[];
      setStations(list);
      setEditingStationId((current) => current || list[0]?.id || '');
    } catch (cause) {
      setStationsError(cause instanceof Error ? cause.message : 'Không tải được ngân hàng trạm.');
    } finally {
      setStationsLoading(false);
    }
  }

  async function refreshAssetLibrary() {
    try {
      const response = await fetch('/api/studio-assets', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không tải được thư viện tài nguyên.');
      setLibraryAssets(data.items ?? []);
      setLibraryError('');
    } catch (cause) {
      setLibraryError(cause instanceof Error ? cause.message : 'Không tải được thư viện tài nguyên.');
    }
  }

  useEffect(() => { void refresh(); void refreshStations(); void refreshAssetLibrary(); }, []);

  async function saveStation(event: FormEvent<HTMLFormElement>, stationId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set('answerJson', JSON.stringify({
      title: String(form.get('answerTitle') ?? ''),
      body: String(form.get('answerBody') ?? ''),
      explanation: String(form.get('answerExplanation') ?? ''),
    }));
    setStationsError('');
    setNotice('');
    setSavingStationId(stationId);
    try {
      const response = await fetch(`/api/station-bank/${encodeURIComponent(stationId)}`, {
        method: 'PUT',
        body: form,
      });
      const data = await response.json();
      if (!response.ok) {
        const details = Array.isArray(data.details) ? data.details.join(' · ') : '';
        throw new Error([data.error || 'Không lưu được trạm.', details].filter(Boolean).join(' '));
      }
      setStations((current) => current.map((station) => station.id === stationId ? { ...station, ...data.item } : station));
      setNotice(`Đã lưu thay đổi cho ${data.item.code} · ${data.item.title}.`);
      router.refresh();
    } catch (cause) {
      setStationsError(cause instanceof Error ? cause.message : 'Không lưu được trạm.');
    } finally {
      setSavingStationId('');
    }
  }

  const filteredStations = stations.filter((station) => {
    const query = stationSearch.trim().toLocaleLowerCase('vi');
    const matchesQuery = !query || `${station.code} ${station.title} ${station.description}`.toLocaleLowerCase('vi').includes(query);
    return matchesQuery && (disciplineFilter === 'all' || station.discipline === disciplineFilter);
  });
  const editingStation = stations.find((station) => station.id === editingStationId) ?? null;

  async function createStation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    const discipline = String(form.get('discipline') ?? 'ho-hap') as Discipline;
    const prefix = stationPrefix(discipline);
    let id = stationSlug(title);
    let suffix = 2;
    while (stations.some((station) => station.id === id)) id = `${stationSlug(title)}-${suffix++}`;
    const usedNumbers = stations.map((station) => Number(station.code.match(new RegExp(`^${prefix}-(\\d+)$`))?.[1] ?? 0));
    const code = `${prefix}-${String(Math.max(0, ...usedNumbers) + 1).padStart(2, '0')}`;
    setStationsError('');
    setNotice('');
    setCreatingStationBusy(true);
    try {
      const response = await fetch('/api/station-bank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, code, title, discipline }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không tạo được trạm mới.');
      setStations((current) => [...current, data.item]);
      setEditingStationId(data.item.id);
      setCreatingStation(false);
      setNotice(`Đã tạo ${data.item.code}. Tiếp tục cấu hình trong studio.`);
      router.refresh();
    } catch (cause) {
      setStationsError(cause instanceof Error ? cause.message : 'Không tạo được trạm mới.');
    } finally {
      setCreatingStationBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError('');
    setNotice('');
    setCreated(null);
    setSubmitting(true);
    const form = new FormData(formElement);
    try {
      const response = await fetch('/api/microprograms', { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không tạo được microprogram.');
      setCreated(data.item);
      setNotice('Đã tạo gói microprogram. Nội dung đang ở trạng thái bản nháp để giảng viên rà soát.');
      formElement.reset();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không tạo được microprogram.');
    } finally {
      setSubmitting(false);
    }
  }

  async function copyShare(item: Item) {
    const url = `${window.location.origin}${item.downloadUrl}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`Đã sao chép liên kết tải ${item.filename}.`);
    } catch {
      setNotice(`Liên kết chia sẻ: ${url}`);
    }
  }

  return (
    <div className="microprogram-page">
      <header className="microprogram-heading">
        <div className="eyebrow"><span className="eyebrow-mark" aria-hidden="true">▧</span> QUẢN TRỊ NỘI DUNG HỌC TẬP</div>
        <h1>Quản lý trạm và microprogram</h1>
        <p>Chỉnh sửa trạm trong thư viện hoặc tạo microprogram độc lập từ tư liệu để đóng gói ZIP và chia sẻ qua HTTP API.</p>
      </header>

      <nav className="microprogram-section-tabs" role="tablist" aria-label="Khu vực quản lý nội dung">
        <button id="studio-stations-tab" type="button" role="tab" aria-controls="studio-stations-panel" aria-selected={activeSection === 'stations'} className={activeSection === 'stations' ? 'is-active' : ''} onClick={() => setActiveSection('stations')}>Studio trạm <small>{stations.length}</small></button>
        <button id="studio-assets-tab" type="button" role="tab" aria-controls="studio-assets-panel" aria-selected={activeSection === 'assets'} className={activeSection === 'assets' ? 'is-active' : ''} onClick={() => setActiveSection('assets')}>Thư viện tài nguyên <small>{libraryAssets.length}</small></button>
        <button id="studio-microprograms-tab" type="button" role="tab" aria-controls="studio-microprograms-panel" aria-selected={activeSection === 'microprograms'} className={activeSection === 'microprograms' ? 'is-active' : ''} onClick={() => setActiveSection('microprograms')}>AI & microprogram <small>{items.length}</small></button>
      </nav>

      <section id="studio-stations-panel" role="tabpanel" aria-labelledby="studio-stations-tab" className={`station-admin-layout ${activeSection !== 'stations' ? 'is-hidden' : ''}`} aria-label="Studio quản lý trạm" aria-hidden={activeSection !== 'stations'}>
        <aside className="station-list-rail" aria-labelledby="station-bank-heading">
          <div className="station-rail-heading">
            <div><span className="card-kicker">NGÂN HÀNG NỘI DUNG</span><h2 id="station-bank-heading">Danh sách trạm <small>{stations.length}</small></h2></div>
            <button className="refresh-programs" type="button" onClick={() => void refreshStations()} aria-label="Tải lại danh sách trạm">↻</button>
          </div>
          <button className="button-primary station-create-button" type="button" onClick={() => { setCreatingStation(true); setEditingStationId(''); setStationsError(''); setNotice(''); }}>＋ Tạo mới trạm</button>
          <div className="station-bank-tools station-rail-tools">
            <input aria-label="Tìm trạm" type="search" value={stationSearch} onChange={(event) => setStationSearch(event.target.value)} placeholder="Tìm theo tên hoặc mã…" />
            <select aria-label="Lọc theo phân môn" value={disciplineFilter} onChange={(event) => setDisciplineFilter(event.target.value as Discipline | 'all')}>
              <option value="all">Tất cả phân môn</option>
              {(Object.keys(disciplineInfo) as Discipline[]).map((key) => <option key={key} value={key}>{disciplineInfo[key].name}</option>)}
            </select>
          </div>
          {stationsLoading ? <div className="empty-state">Đang tải trạm…</div> : null}
          {!stationsLoading && filteredStations.length === 0 ? <div className="empty-state">{stations.length ? 'Không tìm thấy trạm.' : 'Chưa có trạm.'}</div> : null}
          <div className="station-tab-list" role="tablist" aria-label="Chọn trạm để chỉnh sửa">
            {filteredStations.map((station) => (
              <div className={`station-tab-item ${station.id === editingStationId && !creatingStation ? 'is-active' : ''}`} key={station.id}>
                <button type="button" role="tab" aria-selected={station.id === editingStationId && !creatingStation} onClick={() => { setEditingStationId(station.id); setCreatingStation(false); setStationsError(''); }}>
                  <span className={`station-tab-dot discipline-${disciplineInfo[station.discipline].color}`} />
                  <span className="station-tab-copy"><small>{station.code} · {disciplineInfo[station.discipline].name}</small><strong>{station.title}</strong><em>{interactionLabels[station.interactionType]}</em></span>
                  <span className={`station-tab-status status-${station.status}`}>{workflowLabels[station.status]}</span>
                </button>
                <Link href={`/stations/${station.id}`} aria-label={`Mở thử ${station.title}`} title="Mở thử trạm">↗</Link>
              </div>
            ))}
          </div>
        </aside>

        <section className="station-workspace-panel">
          {notice ? <p className="form-success" role="status">{notice}</p> : null}
          {stationsError ? <p className="form-error" role="alert">{stationsError}</p> : null}
          {creatingStation ? (
            <div className="new-station-workspace">
              <div className="station-workspace-heading"><div><span className="card-kicker">STATION BUILDER</span><h2>Tạo trạm mới</h2><p>Tạo package từ mẫu chuẩn, sau đó tiếp tục biên soạn ngay trong studio.</p></div></div>
              <form className="new-station-form" onSubmit={(event) => void createStation(event)}>
                <label>Tên trạm<input name="title" required minLength={3} maxLength={120} autoFocus placeholder="Ví dụ: Khám khớp vai" /></label>
                <label>Phân môn<select name="discipline" defaultValue="ho-hap">{(Object.keys(disciplineInfo) as Discipline[]).map((key) => <option key={key} value={key}>{disciplineInfo[key].name}</option>)}</select></label>
                <p>Mã trạm và định danh package sẽ được tạo tự động. Trạm mới bắt đầu ở trạng thái bản nháp.</p>
                <div className="program-actions"><button className="button-primary" type="submit" disabled={creatingStationBusy}>{creatingStationBusy ? 'Đang tạo…' : 'Tạo package và mở studio'}</button><button type="button" onClick={() => { setCreatingStation(false); setEditingStationId(stations[0]?.id ?? ''); }}>Hủy</button></div>
              </form>
            </div>
          ) : editingStation ? (
            <div className="station-editor-inline">
              <div className="station-editor-heading">
                <div><span className="card-kicker">CHỈNH SỬA PACKAGE · {editingStation.code}</span><h2>{editingStation.title}</h2></div>
                <Link className="station-preview-link" href={`/stations/${editingStation.id}`} target="_blank">Chạy thử ↗</Link>
              </div>
              <form className="station-edit-form station-editor-form" onSubmit={(event) => void saveStation(event, editingStation.id)}>
                <details className="studio-info-details">
                  <summary>Thông tin trạm · {editingStation.code}</summary>
                  <div className="station-editor-fields">
                    <label>Tên trạm<input name="title" defaultValue={editingStation.title} required minLength={3} maxLength={120} /></label>
                    <label>Mô tả ngắn<textarea name="description" defaultValue={editingStation.description} required minLength={5} maxLength={500} rows={2} /></label>
                    <label>Tình huống<textarea name="scenario" defaultValue={editingStation.scenario} required minLength={5} maxLength={1200} rows={4} /></label>
                    <label>Mục tiêu luyện tập<textarea name="objective" defaultValue={editingStation.objective} required minLength={5} maxLength={500} rows={3} /></label>
                    <label>Yêu cầu hoàn thành<textarea name="requirements" defaultValue={editingStation.requirements.join('\n')} required rows={4} placeholder="Mỗi dòng là một yêu cầu" /></label>
                  </div>
                </details>
                <section className="station-studio-section">
                  <div className="station-studio-title"><div><span className="card-kicker">STATION BUILDER</span><h3>Studio thiết kế trạm</h3></div><span>Kéo asset · đặt điểm · tạo câu hỏi</span></div>
                  <StationVisualEditor
                    key={editingStation.id}
                    stationId={editingStation.id}
                    discipline={editingStation.discipline}
                    visual={editingStation.visual}
                    interaction={editingStation.interaction}
                    scene={editingStation.scene}
                    sceneInner={editingStation.sceneInner}
                    assetIds={editingStation.assetIds}
                    assets={editingStation.assetManifest}
                    libraryAssets={libraryAssets}
                    libraryError={libraryError}
                  />
                </section>
                <details className="studio-info-details">
                  <summary>Đáp án và duyệt nội dung</summary>
                  <div className="station-editor-fields studio-answer-fields">
                    <label>Tiêu đề đáp án<input name="answerTitle" defaultValue={editingStation.answer.title} required minLength={1} /></label>
                    <label>Nội dung đáp án<textarea name="answerBody" defaultValue={editingStation.answer.body} required rows={3} /></label>
                    <label>Giải thích<textarea name="answerExplanation" defaultValue={editingStation.answer.explanation} required rows={3} /></label>
                    <label>Trạng thái<select name="status" defaultValue={editingStation.status}><option value="draft">Bản nháp</option><option value="review">Chờ duyệt</option><option value="approved">Đã duyệt</option><option value="published">Đã xuất bản</option></select></label>
                    <label>Giảng viên duyệt<input name="reviewer" defaultValue={editingStation.reviewer ?? ''} maxLength={100} placeholder="Tên người duyệt" /></label>
                  </div>
                  <p className="station-edit-hint">Chuyển sang “Đã duyệt” hoặc “Đã xuất bản” cần điền tên giảng viên.</p>
                </details>
                <div className="program-actions station-editor-actions">
                  <button className="button-primary" type="submit" disabled={savingStationId === editingStation.id}>{savingStationId === editingStation.id ? 'Đang lưu…' : 'Lưu trạm'}</button>
                </div>
              </form>
            </div>
          ) : <div className="station-workspace-empty">Chọn một trạm bên trái hoặc tạo trạm mới.</div>}
        </section>
      </section>

      <div id="studio-assets-panel" role="tabpanel" aria-labelledby="studio-assets-tab" className={activeSection !== 'assets' ? 'is-hidden' : ''} aria-hidden={activeSection !== 'assets'}>
        <StudioAssetLibraryManager assets={libraryAssets} error={libraryError} onRefresh={refreshAssetLibrary} />
      </div>

      <div id="studio-microprograms-panel" role="tabpanel" aria-labelledby="studio-microprograms-tab" className={`microprogram-columns ${activeSection !== 'microprograms' ? 'is-hidden' : ''}`} aria-hidden={activeSection !== 'microprograms'}>
        <section className="microprogram-panel">
          <div className="panel-heading">
            <div><span className="card-kicker">AI HỖ TRỢ TẠO BẢN NHÁP</span><h2>Tạo microprogram mới</h2></div>
            <span className="draft-mark">● Bản nháp</span>
          </div>
          <form className="microprogram-form" onSubmit={submit}>
            <label>Tên trạm
              <input name="title" required minLength={3} maxLength={100} placeholder="Ví dụ: Đánh giá hô hấp ban đầu" />
            </label>
            <label>Mô tả
              <textarea name="description" required minLength={10} maxLength={700} rows={3} placeholder="Mô tả mục tiêu và nội dung người học sẽ thực hiện…" />
            </label>
            <label>Phân môn
              <select name="discipline" defaultValue="ho-hap">
                {(Object.keys(disciplineInfo) as Discipline[]).map((key) => <option key={key} value={key}>{disciplineInfo[key].name}</option>)}
              </select>
            </label>
            <label>Tư liệu văn bản
              <textarea name="text" rows={6} maxLength={24000} placeholder="Dán quy trình, checklist, ghi chú hoặc nội dung tham khảo. Có thể để trống nếu tải tệp lên." />
            </label>
            <label className="upload-drop">
              <span className="upload-icon" aria-hidden="true">＋</span>
              <span><strong>Thêm ảnh, audio hoặc tệp văn bản</strong><small>PNG, JPEG, WebP, MP3, WAV, M4A, WebM, TXT, MD · tối đa 5 tệp, 20 MB</small></span>
              <input name="files" type="file" accept="image/png,image/jpeg,image/webp,audio/*,.txt,.md" multiple />
            </label>
            <p className="form-data-note">Ảnh và âm thanh được gửi tới OpenAI để xử lý. Tệp gốc và bản chép lời audio được giữ trong ZIP đầu ra.</p>
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <button className="button-primary create-program-button" type="submit" disabled={submitting}>
              {submitting ? 'Đang phân tích và đóng gói…' : '✳ Tạo microprogram ZIP'}
            </button>
          </form>
        </section>

        <section className="microprogram-panel program-list-panel">
          <div className="panel-heading">
            <div><span className="card-kicker">KHO MICROPROGRAM</span><h2>Các gói đã tạo <small>{items.length}</small></h2></div>
            <button className="refresh-programs" type="button" onClick={() => void refresh()} aria-label="Tải lại danh sách">↻</button>
          </div>
          {created ? (
            <article className="created-program-card">
              <strong>Gói mới sẵn sàng</strong>
              <p>{created.title} · {formatBytes(created.sizeBytes)}</p>
              <div className="program-actions">
                <a className="button-primary" href={created.downloadUrl} download={created.filename}>↓ Tải ZIP</a>
                <button className="share-program" type="button" onClick={() => void copyShare(created)}>Chia sẻ URL</button>
              </div>
            </article>
          ) : null}
          {loading ? <div className="empty-state">Đang tải kho microprogram…</div> : null}
          {!loading && items.length === 0 ? (
            <div className="empty-state microprogram-empty">Chưa có gói nào. Tạo microprogram đầu tiên từ văn bản hoặc tài liệu của bạn.</div>
          ) : null}
          <div className="program-list">
            {items.map((item) => (
              <article className="program-item" key={item.id}>
                <div className="program-item-top">
                  <span className="program-discipline">{disciplineInfo[item.discipline].name}</span>
                  <span className="draft-mark">Bản nháp</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <small>{dateFormatter.format(new Date(item.createdAt))} · {formatBytes(item.sizeBytes)} · {item.files.length} tài nguyên</small>
                <div className="program-actions">
                  <a href={item.downloadUrl} download={item.filename}>↓ Tải ZIP</a>
                  <button type="button" onClick={() => void copyShare(item)}>Sao chép URL chia sẻ</button>
                </div>
              </article>
            ))}
          </div>
          <div className="integration-note"><strong>API cho dịch vụ khác</strong><code>GET /api/microprograms</code><code>GET /api/microprograms/&lt;id&gt;/download</code><span>Tải ZIP có manifest, microprogram.json, player chạy độc lập, mã logic và tài nguyên.</span></div>
        </section>
      </div>
    </div>
  );
}
