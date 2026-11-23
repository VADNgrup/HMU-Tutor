'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { disciplineInfo, workflowChip } from '@/content/display';
import type { Asset, Scene, Station } from '@/content/schema';
import { interactionLabels } from '@/engine/labels';
import { getInteractionModule } from '@/engine/registry';
import type { Evaluation } from '@/engine/types';
import { clearAttempt, loadProgress, saveAttempt } from '@/lib/progress';
import { StationVisual } from './StationVisual';
import type { ModelMarker } from './Model3DCanvas';

type Props = {
  station: Station;
  scene: Scene | null;
  sceneInner: string | null;
  assets: Asset[];
};

function badgeFor(station: Station): string {
  const interaction = station.interaction;
  if (interaction.type === 'hotspot-sequence') return `${interaction.correctOrderIds.length} điểm`;
  if (interaction.type === 'sequence') return `${interaction.items.length} bước`;
  if (interaction.type === 'image-region') return `${interaction.correctRegionIds.length} vùng cần chọn`;
  return `${interaction.durationSeconds} giây`;
}

export function StationPlayer({ station, scene, sceneInner, assets }: Props) {
  const module = getInteractionModule(station.interaction.type);
  const spec = station.interaction;
  const [state, setState] = useState<any>(() => module.init(spec));
  const [done, setDone] = useState(false);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [validation, setValidation] = useState('');
  const [runId, setRunId] = useState(0);
  const firstDone = useRef(true);

  // Đọc tiến độ đã lưu sau khi mount để tránh lệch hydration.
  useEffect(() => {
    const saved = loadProgress()[station.id];
    if (saved?.state) setState(module.init(spec, saved.state));
    if (saved?.done) {
      setDone(true);
      setEvaluation(saved.evaluation ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [station.id]);

  useEffect(() => {
    if (firstDone.current) {
      firstDone.current = false;
      return;
    }
    if (done) document.getElementById('answer-card')?.focus();
  }, [done]);

  const handleChange = (next: any) => {
    setState(next);
    setValidation('');
    if (!done) {
      saveAttempt(station.id, {
        done: false,
        state: next,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const submit = () => {
    if (!module.isComplete(state, spec)) {
      setValidation(module.completionHint(state, spec));
      return;
    }
    const result = module.evaluate(state, spec);
    const now = new Date().toISOString();
    setEvaluation(result);
    setDone(true);
    setValidation('');
    saveAttempt(station.id, {
      done: true,
      state,
      evaluation: result,
      updatedAt: now,
      completedAt: now,
    });
  };

  const reset = () => {
    clearAttempt(station.id);
    setState(module.init(spec));
    setDone(false);
    setEvaluation(null);
    setValidation('');
    setRunId((value) => value + 1);
    document.getElementById('interaction-card')?.focus();
  };

  const result = done ? evaluation ?? module.evaluate(state, spec) : null;

  const answerSteps =
    spec.type === 'hotspot-sequence'
      ? spec.correctOrderIds.map((id) => station.visual.points.find((point) => point.id === id)?.label ?? id)
      : spec.type === 'sequence'
        ? spec.correctOrderIds.map((id) => spec.items.find((item) => item.id === id)?.text ?? id)
        : spec.type === 'image-region'
          ? spec.correctRegionIds.map((id) => spec.regions.find((region) => region.id === id)?.label ?? id)
          : [];

  const anchors = station.visual.sequenceAnchors ?? [];
  const modelMarkers: ModelMarker[] = spec.type === 'hotspot-sequence'
    ? station.visual.points.map((point) => {
      const selectedAt = state.pointOrder.indexOf(point.id);
      const expectedAt = spec.correctOrderIds.indexOf(point.id);
      const tone = done && selectedAt >= 0 ? selectedAt === expectedAt ? 'correct' : 'incorrect' : selectedAt >= 0 ? 'selected' : 'idle';
      return { id: point.id, label: point.label, position3D: point.position3D, number: done ? String(expectedAt + 1) : selectedAt >= 0 ? String(selectedAt + 1) : '•', tone };
    })
    : spec.type === 'sequence'
      ? anchors.map((anchor) => {
        const itemIndex = spec.items.findIndex((item) => item.id === anchor.stepId);
        const rank = state.order.indexOf(itemIndex) + 1;
        return { id: anchor.stepId, label: spec.items[itemIndex]?.text ?? anchor.stepId, position3D: anchor.position3D, number: String(rank), tone: 'anchor' };
      })
      : [];

  function handleModelMarkerClick(id: string) {
    if (done || spec.type !== 'hotspot-sequence' || state.pointOrder.includes(id)) return;
    handleChange({ ...state, pointOrder: [...state.pointOrder, id] });
  }

  return (
    <div className="station-page">
      <Link href="/" className="back-link">
        ← <span>Quay lại kho trạm</span>
      </Link>

      <header className="station-heading">
        <span className="subject-tag">
          <i className={`dot dot-${station.color}`} aria-hidden="true" />
          {disciplineInfo[station.discipline].name}
          <span className="station-id">· {station.code}</span>
        </span>
        <h1>{station.title}</h1>
        <p>{station.description}</p>
        <div className="station-meta">
          <span className="meta-chip">◷ Không giới hạn thời gian</span>
          <span className="meta-chip">▤ {interactionLabels[spec.type]}</span>
          <span className="meta-chip draft-chip">{workflowChip[station.workflow.status]}</span>
          {done ? <span className="meta-chip">✓ Đã luyện trên thiết bị này</span> : null}
        </div>
      </header>

      <div className="station-layout">
        <div className="station-main-column">
          <section className="content-card station-context-card">
            <div className="context-heading">
              <div>
                <div className="card-kicker">TÌNH HUỐNG THỰC HÀNH</div>
                <h2>Nhiệm vụ của bạn</h2>
              </div>
              <span className="context-objective"><strong>Mục tiêu:</strong> {station.objective}</span>
            </div>
            <div className="scenario">{station.scenario}</div>
          </section>

          <section className={`visual-card ${done ? 'answer-open' : ''}`}>
            <header className="visual-card-head">
              <div>
                <div className="card-kicker">TƯƠNG TÁC {station.visual.model3dAssetId ? '3D' : '2D'}</div>
                <h2>{station.visual.title}</h2>
              </div>
              <span className="visual-count">{badgeFor(station)}</span>
            </header>
            <div className="visual-card-body">
              <div className="visual-art">
                <StationVisual
                  station={station}
                  scene={scene}
                  sceneInner={sceneInner}
                  assets={assets}
                  modelMarkers={modelMarkers}
                  onModelMarkerClick={handleModelMarkerClick}
                  overlay={
                    <module.Overlay
                      spec={spec}
                      state={state}
                      onChange={handleChange}
                      locked={done}
                      revealed={done}
                      points={station.visual.points}
                      anchors={anchors}
                      assets={assets}
                    />
                  }
                />
                <div className="visual-caption">
                  {spec.type === 'image-region' ? 'Ảnh học tập có vùng tương tác' : 'Sơ đồ học tập minh họa'}
                </div>
              </div>
              <div className="visual-controls">
                <p>{station.visual.instruction}</p>
                <module.Controls
                  spec={spec}
                  state={state}
                  onChange={handleChange}
                  locked={done}
                  points={station.visual.points}
                  anchors={anchors}
                  assets={assets}
                />
              </div>
            </div>
          </section>

        </div>

        <aside className="station-side-column">
          <section className="content-card interaction-card" id="interaction-card" tabIndex={-1}>
            <div className="interaction-header">
              <div>
                <div className="card-kicker">PHẦN BẠN THỰC HIỆN</div>
                <h2>{done ? 'Đã hoàn thành phần luyện' : 'Thử tự nhớ trước khi xem'}</h2>
              </div>
              <span className="required-label">{done ? 'Đáp án đã mở' : 'Cần hoàn thành'}</span>
            </div>
            <p className="interaction-question">{spec.prompt}</p>

            <module.Body
              key={runId}
              spec={spec}
              state={state}
              onChange={handleChange}
              locked={done}
              points={station.visual.points}
              anchors={anchors}
              assets={assets}
            />

            <p className={`validation-message ${validation ? 'visible' : ''}`} role="status" aria-live="polite">
              {validation}
            </p>

            <div className="interaction-actions">
              <span className="answer-hint">
                {done ? 'Bạn có thể luyện lại từ đầu.' : 'Đáp án chỉ mở sau khi hoàn thành thao tác.'}
              </span>
              <button className="submit-work" type="button" onClick={submit} disabled={done}>
                {done ? 'Đã hoàn thành' : 'Hoàn thành phần luyện'}
              </button>
            </div>
          </section>

          {done && result ? (
            <section className="content-card answer-card" id="answer-card" tabIndex={-1} aria-labelledby="answer-title">
              <div className="card-kicker">ĐÁP ÁN VÀ PHẢN HỒI</div>
              <h2 id="answer-title">{station.answer.title}</h2>
              <p className="answer-body">
                <strong>{station.answer.body}</strong>
              </p>
              <div className="answer-result">{result.summary}</div>
              {answerSteps.length ? (
                <ol className="answer-steps">
                  {answerSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              ) : null}
              <p className="answer-body">{station.answer.explanation}</p>
              <button className="retry-button" type="button" onClick={reset}>
                ↺ Luyện lại trạm
              </button>
            </section>
          ) : null}

          <section className="side-card">
            <h3>Yêu cầu hoàn thành</h3>
            <p>Hoàn thành các thao tác trong trạm để mở đáp án.</p>
            <div className="req-list">
              {station.requirements.map((requirement, index) => (
                <div className="req-row" key={requirement}>
                  <b>{String(index + 1).padStart(2, '0')}</b>
                  <span>{requirement}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="side-card asset-card">
            <h3>
              <span aria-hidden="true">▧</span> Tài nguyên của trạm
            </h3>
            {assets.length ? (
              assets.map((asset) => (
                <article className="attached-asset" key={asset.id}>
                  <strong>{asset.title}</strong>
                  {asset.type === 'image' ? (
                    <img
                      className="asset-preview"
                      src={asset.storagePath.startsWith('data:') ? asset.storagePath : `/${asset.storagePath.replace(/^\/+/, '')}`}
                      alt={asset.title}
                      loading="lazy"
                    />
                  ) : asset.type === 'model3d' ? (
                    station.visual.model3dAssetId === asset.id ? (
                      <span className="active-asset-label">Đang hiển thị trong tương tác 3D</span>
                    ) : (
                      <span className="active-asset-label">Mô hình 3D · mở trong tương tác của trạm</span>
                    )
                  ) : asset.type === 'audio' ? (
                    spec.type === 'audio-count' && spec.audioAssetId === asset.id ? (
                      <span className="active-asset-label">Đang dùng trong tương tác</span>
                    ) : (
                      <audio controls preload="none" src={asset.storagePath.startsWith('data:') ? asset.storagePath : `/${asset.storagePath.replace(/^\/+/, '')}`} />
                    )
                  ) : asset.type === 'document' ? (
                    <a className="presentation-download" href={asset.storagePath} download={asset.originalFilename}>
                      ↓ Tải tài liệu gốc: {asset.originalFilename}
                    </a>
                  ) : (
                    <video className="asset-video" controls preload="metadata" src={asset.storagePath.startsWith('data:') ? asset.storagePath : `/${asset.storagePath.replace(/^\/+/, '')}`} />
                  )}
                  {spec.type === 'image-region' && spec.imageAssetId === asset.id ? (
                    <span className="active-asset-label">Đang dùng trong tương tác</span>
                  ) : null}
                  <small>
                    {asset.author} · {asset.license} · {asset.attribution}
                  </small>
                  {asset.sourceUrl ? (
                    <a className="asset-source-link" href={asset.sourceUrl} target="_blank" rel="noopener noreferrer">
                      Nguồn tài nguyên ↗
                    </a>
                  ) : null}
                </article>
              ))
            ) : (
              <p className="no-assets">Chưa có tài nguyên bổ sung cho trạm.</p>
            )}
            <p className="no-assets">Muốn tạo trạm từ tài nguyên của bạn? <Link href="/microprograms">Mở Quản lý trạm →</Link></p>
          </section>

          <div className="content-notice">
            <b aria-hidden="true">ⓘ</b>
            <span>
              Cấu hình do đội thiết kế và AI hỗ trợ. Giảng viên chuyên môn duyệt trình tự, tài nguyên và đáp án trước khi xuất bản.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
