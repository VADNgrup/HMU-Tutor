'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { disciplineInfo } from '@/content/display';
import type { Discipline } from '@/content/schema';
import type { StudioLibraryAsset } from '@/content/studio-assets';

type Props = {
  assets: StudioLibraryAsset[];
  error: string;
  onRefresh: () => Promise<void>;
};

type EditableAsset = Pick<StudioLibraryAsset, 'title' | 'description' | 'discipline' | 'folder' | 'folderLabel' | 'author' | 'license' | 'sourceUrl' | 'attribution'>;

const initialAsset: EditableAsset = {
  title: '',
  description: '',
  discipline: 'shared',
  folder: 'giai-phau',
  folderLabel: 'Giải phẫu',
  author: '',
  license: 'Chưa xác định',
  sourceUrl: null,
  attribution: '',
};

function editableFields(asset: StudioLibraryAsset): EditableAsset {
  return {
    title: asset.title,
    description: asset.description,
    discipline: asset.discipline,
    folder: asset.folder,
    folderLabel: asset.folderLabel,
    author: asset.author,
    license: asset.license,
    sourceUrl: asset.sourceUrl,
    attribution: asset.attribution,
  };
}

function formatSize(bytes: number | null): string {
  if (bytes === null) return 'Kích thước khi nhập';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}

function AssetFields({ value, onChange }: { value: EditableAsset; onChange: (next: EditableAsset) => void }) {
  function update<K extends keyof EditableAsset>(key: K, field: EditableAsset[K]) {
    onChange({ ...value, [key]: field });
  }

  return <div className="asset-library-fields">
    <label>Tên asset<input required minLength={2} maxLength={180} value={value.title} onChange={(event) => update('title', event.target.value)} /></label>
    <label>Mô tả<textarea rows={2} maxLength={1200} value={value.description} onChange={(event) => update('description', event.target.value)} /></label>
    <div className="asset-library-field-row">
      <label>Phân môn<select value={value.discipline} onChange={(event) => update('discipline', event.target.value as Discipline | 'shared')}>
        <option value="shared">Dùng chung</option>
        {(Object.keys(disciplineInfo) as Discipline[]).map((discipline) => <option key={discipline} value={discipline}>{disciplineInfo[discipline].name}</option>)}
      </select></label>
      <label>Mã nhóm<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} value={value.folder} onChange={(event) => update('folder', event.target.value)} /></label>
    </div>
    <label>Tên nhóm<input required minLength={2} maxLength={100} value={value.folderLabel} onChange={(event) => update('folderLabel', event.target.value)} /></label>
    <div className="asset-library-field-row">
      <label>Tác giả / đơn vị<input required minLength={2} maxLength={180} value={value.author} onChange={(event) => update('author', event.target.value)} /></label>
      <label>Giấy phép<input required minLength={2} maxLength={160} value={value.license} onChange={(event) => update('license', event.target.value)} /></label>
    </div>
    <label>URL nguồn<input type="url" value={value.sourceUrl ?? ''} onChange={(event) => update('sourceUrl', event.target.value || null)} /></label>
    <label>Ghi công<textarea required rows={2} maxLength={2000} value={value.attribution} onChange={(event) => update('attribution', event.target.value)} /></label>
  </div>;
}

export function StudioAssetLibraryManager({ assets, error: catalogError, onRefresh }: Props) {
  const [query, setQuery] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'model3d'>('all');
  const [adding, setAdding] = useState(false);
  const [newAsset, setNewAsset] = useState(initialAsset);
  const [editingId, setEditingId] = useState('');
  const [draft, setDraft] = useState<EditableAsset>(initialAsset);
  const [deletingId, setDeletingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const visibleAssets = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi');
    return assets.filter((asset) => {
      const text = `${asset.title} ${asset.description} ${asset.folderLabel} ${asset.author} ${asset.attribution}`.toLocaleLowerCase('vi');
      return (!normalized || text.includes(normalized))
        && (disciplineFilter === 'all' || asset.discipline === disciplineFilter)
        && (typeFilter === 'all' || asset.type === typeFilter);
    });
  }, [assets, disciplineFilter, query, typeFilter]);

  async function addAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const form = new FormData(formElement);
      for (const [key, value] of Object.entries(newAsset)) form.set(key, value ?? '');
      const response = await fetch('/api/studio-assets', { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thêm được asset.');
      setNotice(`Đã thêm “${result.item.title}” vào thư viện.`);
      setNewAsset(initialAsset);
      setAdding(false);
      formElement.reset();
      await onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thêm được asset.');
    } finally {
      setBusy(false);
    }
  }

  async function saveAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      form.set('id', editingId);
      for (const [key, value] of Object.entries(draft)) form.set(key, value ?? '');
      const response = await fetch('/api/studio-assets', {
        method: 'PUT',
        body: form,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không lưu được asset.');
      setNotice(`Đã cập nhật “${result.item.title}”.`);
      setEditingId('');
      await onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được asset.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteAsset(asset: StudioLibraryAsset) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const response = await fetch('/api/studio-assets', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: asset.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không xóa được asset.');
      setDeletingId('');
      setEditingId('');
      setNotice(`Đã gỡ “${asset.title}” khỏi thư viện. Các package đã nhập asset giữ bản sao riêng.`);
      await onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không xóa được asset.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="studio-asset-library-manager" aria-label="Quản lý thư viện asset">
    <aside className="asset-library-tools">
      <div className="station-rail-heading">
        <div><span className="card-kicker">KHO TÀI NGUYÊN DÙNG CHUNG</span><h2>Thư viện asset <small>{assets.length}</small></h2></div>
      </div>
      <p>Quản lý nguồn asset tại đây. Khi nhập vào trạm, mỗi package nhận một bản sao độc lập.</p>
      <button className="button-primary station-create-button" type="button" onClick={() => { setAdding((value) => !value); setError(''); setNotice(''); }}>{adding ? 'Đóng biểu mẫu' : '＋ Thêm asset vào thư viện'}</button>
      {adding ? <form className="asset-library-create-form" onSubmit={(event) => void addAsset(event)}>
        <strong>Asset mới</strong>
        <AssetFields value={newAsset} onChange={setNewAsset} />
        <label className="upload-drop"><span className="upload-icon">＋</span><span><strong>Chọn ảnh hoặc model GLB</strong><small>PNG, JPEG, WebP tối đa 20 MB · GLB tự chứa tối đa 100 MB</small></span><input name="file" type="file" accept="image/png,image/jpeg,image/webp,.glb,model/gltf-binary,application/octet-stream" required /></label>
        <button className="button-primary" type="submit" disabled={busy}>{busy ? 'Đang tải lên…' : 'Lưu vào thư viện'}</button>
      </form> : null}
      <div className="asset-library-filter">
        <label>Tìm asset<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tên, nhóm, tác giả…" /></label>
        <label>Phân môn<select value={disciplineFilter} onChange={(event) => setDisciplineFilter(event.target.value)}><option value="all">Tất cả</option><option value="shared">Dùng chung</option>{(Object.keys(disciplineInfo) as Discipline[]).map((discipline) => <option key={discipline} value={discipline}>{disciplineInfo[discipline].name}</option>)}</select></label>
        <label>Loại asset<select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as typeof typeFilter)}><option value="all">Ảnh và 3D</option><option value="image">Ảnh 2D</option><option value="model3d">Mô hình 3D</option></select></label>
      </div>
    </aside>

    <div className="asset-library-content">
      {catalogError ? <p className="form-error" role="alert">{catalogError}</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {notice ? <p className="form-success" role="status">{notice}</p> : null}
      <div className="asset-library-heading"><div><span className="card-kicker">ASSET CÓ THỂ NHẬP VÀO PACKAGE</span><h2>{visibleAssets.length} tài nguyên</h2></div><button className="refresh-programs" type="button" onClick={() => void onRefresh()} aria-label="Tải lại thư viện">↻</button></div>
      <div className="asset-library-grid">
        {visibleAssets.map((asset) => <article className="asset-library-card" key={asset.id}>
          <div className="asset-library-preview">
            {asset.type === 'image' ? <img src={asset.previewUrl} alt="" loading="lazy" onError={(event) => { if (asset.fallbackPreviewUrl) event.currentTarget.src = asset.fallbackPreviewUrl; }} /> : <><img src={asset.previewUrl} alt="" loading="lazy" /><span>3D</span></>}
          </div>
          <div className="asset-library-card-copy"><small>{asset.folderLabel} · {asset.type === 'model3d' ? 'Mô hình 3D' : 'Ảnh 2D'}</small><h3>{asset.title}</h3><p>{asset.description || 'Chưa có mô tả.'}</p><span>{asset.author} · {asset.license} · {formatSize(asset.sizeBytes)}</span></div>
          {deletingId === asset.id ? <div className="asset-library-confirm-delete"><span>Gỡ khỏi thư viện? Các trạm đã nhập vẫn giữ bản sao.</span><button type="button" className="is-danger" disabled={busy} onClick={() => void deleteAsset(asset)}>Xóa asset</button><button type="button" disabled={busy} onClick={() => setDeletingId('')}>Hủy</button></div> : <div className="asset-library-card-actions">
            <button type="button" onClick={() => { setEditingId(asset.id); setDraft(editableFields(asset)); setDeletingId(''); setError(''); }}>Sửa thông tin</button>
            <button type="button" className="is-danger" onClick={() => { setDeletingId(asset.id); setEditingId(''); }}>Xóa khỏi thư viện</button>
            {asset.sourceUrl ? <a href={asset.sourceUrl} target="_blank" rel="noreferrer">Mở nguồn ↗</a> : null}
          </div>}
        </article>)}
      </div>
      {visibleAssets.length === 0 ? <div className="empty-state">Không có asset khớp bộ lọc.</div> : null}
      {editingId ? <form className="asset-library-edit-form" encType="multipart/form-data" onSubmit={(event) => void saveAsset(event)}>
        <div className="asset-library-heading"><div><span className="card-kicker">CHỈNH SỬA TÀI NGUYÊN</span><h2>{assets.find((asset) => asset.id === editingId)?.title}</h2></div><button type="button" onClick={() => setEditingId('')}>Đóng</button></div>
        <AssetFields value={draft} onChange={setDraft} />
        <label className="upload-drop"><span className="upload-icon">↻</span><span><strong>Thay file asset (không bắt buộc)</strong><small>Giữ nguyên loại hiện tại · để trống để chỉ sửa metadata</small></span><input name="file" type="file" accept={assets.find((asset) => asset.id === editingId)?.type === 'model3d' ? '.glb,model/gltf-binary,application/octet-stream' : 'image/png,image/jpeg,image/webp'} /></label>
        <div className="program-actions"><button className="button-primary" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button><button type="button" disabled={busy} onClick={() => setEditingId('')}>Hủy</button></div>
      </form> : null}
    </div>
  </section>;
}
