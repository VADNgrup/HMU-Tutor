"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Sliders, Stethoscope, AlertCircle, Pill, ClipboardList } from "lucide-react";
import type {
  InteractiveControl,
  InteractiveOutcome,
  InteractiveRule,
  LectureScene,
} from "../services/lecture.api";

interface InteractiveSceneHostProps {
  scene: LectureScene;
  isThumbnail?: boolean;
}

function buildInitialValues(
  controls: InteractiveControl[]
): Record<string, number | string | boolean> {
  const init: Record<string, number | string | boolean> = {};
  for (const ctrl of controls) {
    if (ctrl.default !== undefined) {
      init[ctrl.id] = ctrl.default;
    } else if (ctrl.type === "slider") {
      init[ctrl.id] = ctrl.min ?? 0;
    } else if (ctrl.type === "select") {
      init[ctrl.id] = ctrl.options?.[0]?.value ?? "";
    } else {
      init[ctrl.id] = false;
    }
  }
  return init;
}

function matchesCondition(
  actual: number | string | boolean | undefined,
  cond: Record<string, number | string | boolean>
): boolean {
  for (const [op, expected] of Object.entries(cond)) {
    const numActual = Number(actual);
    const numExpected = Number(expected);
    if (op === "eq" && String(actual) !== String(expected)) return false;
    if (op === "neq" && String(actual) === String(expected)) return false;
    if (op === "gte" && !(numActual >= numExpected)) return false;
    if (op === "lte" && !(numActual <= numExpected)) return false;
    if (op === "gt" && !(numActual > numExpected)) return false;
    if (op === "lt" && !(numActual < numExpected)) return false;
  }
  return true;
}

function evaluateRules(
  rules: InteractiveRule[],
  values: Record<string, number | string | boolean>,
  fallback: InteractiveOutcome
): InteractiveOutcome {
  for (const rule of rules) {
    const conds = rule.when || {};
    const keys = Object.keys(conds);
    if (
      keys.length > 0 &&
      keys.every((k) => matchesCondition(values[k], conds[k]))
    ) {
      return rule;
    }
  }
  return fallback;
}

export function InteractiveSceneHost({
  scene,
  isThumbnail = false,
}: InteractiveSceneHostProps) {
  const spec = scene.interactive_spec;
  const controls = spec?.controls || [];

  const [values, setValues] = useState<Record<string, number | string | boolean>>(() =>
    buildInitialValues(controls)
  );

  useEffect(() => {
    setValues(buildInitialValues(scene.interactive_spec?.controls || []));
  }, [scene.scene_id]);

  const outcome = useMemo(() => {
    if (!spec) return null;
    return evaluateRules(spec.rules || [], values, spec.default_outcome);
  }, [spec, values]);

  if (isThumbnail) {
    return (
      <div className="relative w-full aspect-video bg-blue-50/70 flex flex-col items-center justify-center p-3 text-center select-none pointer-events-none">
        <div className="w-7 h-7 rounded bg-[#0A3268] text-white flex items-center justify-center mb-1.5">
          <Sliders className="w-3.5 h-3.5" />
        </div>
        <div className="text-[10px] font-bold text-[#0A3268] uppercase tracking-wider">
          Thực hành tương tác
        </div>
        <div className="text-[9px] text-slate-600 line-clamp-1 mt-0.5 px-1">
          {scene.title}
        </div>
      </div>
    );
  }

  const severityStyles =
    outcome?.severity === "severe"
      ? {
          badge: "bg-red-600 text-white",
          box: "border-red-200 bg-red-50/40",
        }
      : outcome?.severity === "moderate"
      ? {
          badge: "bg-amber-600 text-white",
          box: "border-amber-200 bg-amber-50/40",
        }
      : {
          badge: "bg-emerald-600 text-white",
          box: "border-emerald-200 bg-emerald-50/40",
        };

  return (
    <div className="relative w-full bg-white border border-slate-200 rounded-md shadow-md overflow-hidden flex flex-col">
      <div className="h-1.5 w-full bg-[#0A3268] shrink-0" />

      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold uppercase tracking-wider bg-blue-50 text-[#0A3268] border border-blue-200 rounded-xs shrink-0">
            <Sliders className="w-3.5 h-3.5" />
            Thực hành tương tác
          </span>
          <span className="text-sm sm:text-base font-bold text-slate-900 truncate">
            {scene.title}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setValues(buildInitialValues(controls))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-[#0A3268] bg-white hover:bg-blue-50 border border-slate-200 rounded transition cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Đặt lại</span>
        </button>
      </div>

      {spec ? (
        <div className="p-5 space-y-4">
          <div className="p-3.5 bg-blue-50/60 border border-blue-200/80 rounded-md flex items-start gap-3">
            <ClipboardList className="w-5 h-5 text-[#0A3268] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-bold uppercase tracking-wide text-[#0A3268]">
                Tình huống lâm sàng
              </div>
              <p className="text-sm text-slate-800 leading-relaxed">
                {spec.case_brief}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-white border border-slate-200 rounded-md space-y-4">
              <div className="text-sm font-bold text-[#0A3268] border-b border-slate-100 pb-2">
                Thông số &amp; Thang điểm đánh giá
              </div>

              <div className="space-y-4">
                {controls.map((ctrl, ctrlIdx) => {
                  const val = values[ctrl.id];
                  const ctrlKey = ctrl.id ? `${ctrl.id}-${ctrlIdx}` : `ctrl-${ctrlIdx}`;
                  if (ctrl.type === "slider") {
                    return (
                      <div key={ctrlKey} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <label htmlFor={ctrl.id || ctrlKey} className="font-medium text-slate-700">
                            {ctrl.label}
                          </label>
                          <span className="px-2 py-0.5 bg-blue-50 text-[#0A3268] font-bold font-mono text-xs border border-blue-200 rounded">
                            {String(val)}
                            {ctrl.unit || ""}
                          </span>
                        </div>
                        <input
                          id={ctrl.id || ctrlKey}
                          type="range"
                          min={ctrl.min ?? 0}
                          max={ctrl.max ?? 100}
                          step={ctrl.step ?? 1}
                          value={Number(val)}
                          onChange={(e) =>
                            setValues((prev) => ({
                              ...prev,
                              [ctrl.id]: Number(e.target.value),
                            }))
                          }
                          className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#0A3268]"
                        />
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>
                            {ctrl.min ?? 0}
                            {ctrl.unit || ""}
                          </span>
                          <span>
                            {ctrl.max ?? 100}
                            {ctrl.unit || ""}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  if (ctrl.type === "select") {
                    return (
                      <div key={ctrlKey} className="space-y-1.5">
                        <label htmlFor={ctrl.id || ctrlKey} className="block text-sm font-medium text-slate-700">
                          {ctrl.label}
                        </label>
                        <select
                          id={ctrl.id || ctrlKey}
                          value={String(val)}
                          onChange={(e) =>
                            setValues((prev) => ({
                              ...prev,
                              [ctrl.id]: e.target.value,
                            }))
                          }
                          className="w-full px-3 py-2 text-sm text-slate-800 bg-white border border-slate-300 rounded focus:outline-none focus:border-[#0A3268] cursor-pointer"
                        >
                          {(ctrl.options || []).map((opt, optIdx) => (
                            <option key={opt.value ? `${opt.value}-${optIdx}` : `opt-${optIdx}`} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  }

                  return (
                    <label
                      key={ctrlKey}
                      className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) =>
                          setValues((prev) => ({
                            ...prev,
                            [ctrl.id]: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-[#0A3268] cursor-pointer"
                      />
                      <span className="font-medium">{ctrl.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {outcome && (
              <div
                className={`p-4 border rounded-md space-y-3.5 transition-colors ${severityStyles.box}`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
                  <span className="text-sm font-bold text-[#0A3268]">
                    Biện luận chẩn đoán &amp; Phác đồ xử trí
                  </span>
                  <span
                    className={`px-2.5 py-1 text-xs font-bold rounded ${severityStyles.badge}`}
                  >
                    {outcome.badge}
                  </span>
                </div>

                <div className="space-y-3 text-sm">
                  <div className="flex items-start gap-2.5">
                    <Stethoscope className="w-4 h-4 text-[#0A3268] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold uppercase text-slate-500">
                        Chẩn đoán xác định
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {outcome.diagnosis}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <Pill className="w-4 h-4 text-[#0A3268] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold uppercase text-slate-500">
                        Phác đồ điều trị ưu tiên
                      </div>
                      <div className="text-slate-800 leading-relaxed mt-0.5">
                        {outcome.treatment}
                      </div>
                    </div>
                  </div>

                  {outcome.warning && (
                    <div className="flex items-start gap-2.5 p-3 bg-white/90 border border-slate-200 rounded">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-xs text-slate-700 leading-relaxed">
                        <span className="font-bold text-slate-900">Lưu ý lâm sàng: </span>
                        {outcome.warning}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-10 text-center text-sm text-slate-500">
          Nội dung mô phỏng tương tác chưa sẵn sàng.
        </div>
      )}
    </div>
  );
}
