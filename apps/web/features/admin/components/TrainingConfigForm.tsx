"use client";

import { useEffect, useState } from "react";
import { generateAutoCode } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { CaseDetailSection } from "./CaseDetailSection";
import { CaseTopicSelector } from "./CaseTopicSelector";
import { Spinner } from "@/components/common/Spinner";
import { fetchAdminSpecialties } from "../services/admin.api";
import {
  allTrainingItems,
  saveTrainingItem,
  trainingContent,
  type TrainingKind,
  type TrainingItem,
  type TrainingContent,
  type FrameworkItem,
  type TopicItem,
  type TrainingDomain,
  type TrainingCompetency,
} from "../services/training.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { Plus, Trash2, ChevronRight, FolderTree, Award, Search, X } from "lucide-react";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

const inputClass = "rounded-none border-slate-200 bg-white text-sm";
const selectClass = "h-10 w-full rounded-none border border-slate-200 bg-white px-3 text-sm";
const sectionClass = "border border-slate-200 p-4 space-y-3";

function blank(kind: TrainingKind): TrainingContent {
  const common = { code: generateAutoCode({ framework: "CF-", curriculum: "CUR-", topic: "TOPIC-" }[kind]), name: "" };
  if (kind === "framework") return { ...common, version: 1, major_specialty: "", irt: null, domain_competencies: [] };
  if (kind === "curriculum") return { ...common, version: 1, specialty_code: "", is_active: true, courses: [] };
  return { ...common, specialty_code: "", description: "", keywords: [], graph_version: 1, competency_refs: [], prerequisites: [], similars: [] };
}

export function TrainingConfigForm({
  kind,
  item,
  readOnly,
  topicRevision,
  onSaved,
  onClose,
}: {
  kind: TrainingKind;
  item?: TrainingItem;
  readOnly: boolean;
  topicRevision: number;
  onManageTopics?: () => void;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<TrainingContent>(() => item ? structuredClone(trainingContent(item)) : blank(kind));
  const [specialties, setSpecialties] = useState<{ code: string; name: string; major_specialty?: string }[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [frameworks, setFrameworks] = useState<FrameworkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [optionError, setOptionError] = useState("");

  const [selectedDomainIndex, setSelectedDomainIndex] = useState<number>(0);
  const [selectedCompIndex, setSelectedCompIndex] = useState<number | null>(null);

  const [compSearchQuery, setCompSearchQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setOptionError("");
      try {
        const [options, topicItems, frameworkItems] = await Promise.all([
          fetchAdminSpecialties(),
          kind === "curriculum" ? allTrainingItems("topic") : Promise.resolve([]),
          kind === "topic" ? allTrainingItems("framework") : Promise.resolve([]),
        ]);
        if (!cancelled) {
          setSpecialties(options);
          setTopics(topicItems.filter((row): row is TopicItem => "competency_refs" in row));
          setFrameworks(frameworkItems.filter((row): row is FrameworkItem => "domain_competencies" in row));
        }
      } catch (err) {
        if (!cancelled) setOptionError(err instanceof Error ? err.message : "Không tải được dữ liệu lựa chọn.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [kind, topicRevision]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const content = "keywords" in form ? { ...form, keywords: form.keywords.map((value) => value.trim()).filter(Boolean) } : form;
      await saveTrainingItem(kind, content, item?.id);
      notifyAdminSuccess("Đã lưu cấu hình đào tạo");
      onSaved();
    } catch (err) {
      notifyAdminError(err, "Không lưu được cấu hình");
      setError(err instanceof Error ? err.message : "Không lưu được cấu hình.");
    } finally {
      setBusy(false);
    }
  }

  function changeDomain(index: number, value: TrainingDomain) {
    if ("domain_competencies" in form) {
      setForm({
        ...form,
        domain_competencies: form.domain_competencies.map((row, i) => (i === index ? value : row)),
      });
    }
  }

  if (loading) return <Spinner text="Đang tải dữ liệu cấu hình..." />;

  const domainList = "domain_competencies" in form ? form.domain_competencies : [];
  const currentDomain = domainList[selectedDomainIndex];
  const currentCompetency: TrainingCompetency | undefined =
    currentDomain && selectedCompIndex !== null ? currentDomain.competencies[selectedCompIndex] : undefined;

  const allAvailableCompetencies = frameworks.flatMap((fw) =>
    fw.domain_competencies.flatMap((dom) =>
      dom.competencies.map((comp) => ({
        frameworkId: fw.id,
        frameworkName: fw.name,
        frameworkVersion: fw.version,
        domainCode: dom.code,
        domainName: dom.name,
        competencyCode: comp.code,
        competencyName: comp.name,
      }))
    )
  );

  const filteredAvailableCompetencies = allAvailableCompetencies.filter((c) => {
    if (!compSearchQuery.trim()) return true;
    const q = compSearchQuery.toLowerCase();
    return (
      c.competencyCode.toLowerCase().includes(q) ||
      c.competencyName.toLowerCase().includes(q) ||
      c.domainName.toLowerCase().includes(q) ||
      c.frameworkName.toLowerCase().includes(q)
    );
  });

  return (
    <form onSubmit={submit} className="space-y-5">
      {optionError && <p role="alert" className="text-sm text-red-600">{optionError}</p>}
      <fieldset disabled={readOnly || busy || !!optionError} className="min-w-0 space-y-5">
        {item && (
          <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-3 text-xs text-slate-500">
            <span>
              Mã tham chiếu: <strong className="font-mono text-slate-700">{item.code}</strong>
            </span>
            <span>
              Phiên bản: <strong className="font-mono text-slate-700">v{"version" in item ? item.version : item.graph_version}</strong>
            </span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mã cấu hình *">
            <Input
              className={inputClass}
              required
              disabled={!!item && kind === "topic"}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
            />
          </Field>
          {"version" in form && (
            <Field label="Phiên bản *">
              <Input
                className={inputClass}
                type="number"
                min={1}
                step={1}
                required
                disabled={!!item}
                value={form.version}
                onChange={(e) => setForm({ ...form, version: Number(e.target.value) })}
              />
            </Field>
          )}
        </div>

        <Field label="Tên cấu hình *">
          <Input className={inputClass} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>

        {"major_specialty" in form ? (
          <Field label="Nhóm chuyên ngành *">
            <Input
              className={inputClass}
              list="training-major-specialties"
              required
              value={form.major_specialty}
              onChange={(e) => setForm({ ...form, major_specialty: e.target.value })}
            />
            <datalist id="training-major-specialties">
              {[...new Set(specialties.map((s) => s.major_specialty).filter(Boolean))].map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          </Field>
        ) : (
          <Field label="Chuyên ngành *">
            <select
              className={selectClass}
              required
              value={form.specialty_code}
              onChange={(e) => setForm({ ...form, specialty_code: e.target.value })}
            >
              <option value="">Chọn chuyên ngành</option>
              {form.specialty_code && !specialties.some((s) => s.code === form.specialty_code) && (
                <option>{form.specialty_code}</option>
              )}
              {specialties.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </Field>
        )}

        {"domain_competencies" in form && (
          <div className="border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Cấu trúc Chuẩn đầu ra ({form.domain_competencies.length} Miền năng lực)
              </span>
              {!readOnly && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-none h-8 text-xs font-bold gap-1.5 border-slate-300 bg-white"
                  onClick={() => {
                    const newIndex = form.domain_competencies.length;
                    setForm({
                      ...form,
                      domain_competencies: [
                        ...form.domain_competencies,
                        { code: generateAutoCode("DOMAIN-"), name: "Miền năng lực mới", irt: null, competencies: [] },
                      ],
                    });
                    setSelectedDomainIndex(newIndex);
                    setSelectedCompIndex(null);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Thêm miền năng lực</span>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 min-h-[420px]">
              <div className="md:col-span-4 border-r border-slate-200 bg-slate-50/50 p-2 space-y-1.5 overflow-y-auto max-h-[500px]">
                {domainList.map((domain, di) => {
                  const isDomainSelected = selectedDomainIndex === di && selectedCompIndex === null;
                  return (
                    <div key={di} className="space-y-1">
                      <div
                        onClick={() => {
                          setSelectedDomainIndex(di);
                          setSelectedCompIndex(null);
                        }}
                        className={`group flex items-center justify-between px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                          isDomainSelected
                            ? "bg-[#0A3268] text-white"
                            : "bg-white text-slate-800 border border-slate-200/80 hover:bg-slate-100"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FolderTree className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{domain.code}: {domain.name || "Chưa đặt tên"}</span>
                        </div>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-none font-mono ${isDomainSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
                          {domain.competencies.length} NL
                        </span>
                      </div>

                      <div className="pl-3 space-y-1 border-l-2 border-slate-200 ml-2">
                        {domain.competencies.map((comp, ci) => {
                          const isCompSelected = selectedDomainIndex === di && selectedCompIndex === ci;
                          return (
                            <div
                              key={ci}
                              onClick={() => {
                                setSelectedDomainIndex(di);
                                setSelectedCompIndex(ci);
                              }}
                              className={`flex items-center justify-between px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                                isCompSelected
                                  ? "bg-blue-100 text-[#0A3268] font-bold border-l-2 border-[#0A3268]"
                                  : "bg-white text-slate-600 border border-slate-100 hover:bg-slate-50"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Award className="h-3 w-3 shrink-0 text-slate-400" />
                                <span className="truncate">{comp.code}: {comp.name || "Chưa đặt tên"}</span>
                              </div>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {comp.milestones.length} mốc
                              </span>
                            </div>
                          );
                        })}

                        {!readOnly && selectedDomainIndex === di && (
                          <button
                            type="button"
                            onClick={() => {
                              const newComp = { code: generateAutoCode("COMP-"), name: "Năng lực mới", irt: null, milestones: [] };
                              changeDomain(di, { ...domain, competencies: [...domain.competencies, newComp] });
                              setSelectedCompIndex(domain.competencies.length);
                            }}
                            className="w-full text-left flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline px-2 py-1"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Thêm năng lực vào miền</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {!domainList.length && (
                  <p className="p-4 text-xs text-slate-400 text-center">Chưa có miền năng lực nào.</p>
                )}
              </div>

              <div className="md:col-span-8 p-4 bg-white overflow-y-auto max-h-[500px]">
                {currentCompetency && selectedCompIndex !== null ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="rounded-none bg-blue-50 text-[#0A3268] border-blue-200 font-bold text-xs">
                          Năng lực thuộc: {currentDomain.name}
                        </Badge>
                      </div>
                      {!readOnly && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer"
                          onClick={() => {
                            changeDomain(selectedDomainIndex, {
                              ...currentDomain,
                              competencies: currentDomain.competencies.filter((_, i) => i !== selectedCompIndex),
                            });
                            setSelectedCompIndex(null);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />
                          <span>Xóa năng lực</span>
                        </Button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Mã năng lực *">
                        <Input
                          className={inputClass}
                          required
                          value={currentCompetency.code}
                          onChange={(e) =>
                            changeDomain(selectedDomainIndex, {
                              ...currentDomain,
                              competencies: currentDomain.competencies.map((c, i) =>
                                i === selectedCompIndex ? { ...c, code: e.target.value } : c
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label="Tên năng lực *">
                        <Input
                          className={inputClass}
                          required
                          value={currentCompetency.name}
                          onChange={(e) =>
                            changeDomain(selectedDomainIndex, {
                              ...currentDomain,
                              competencies: currentDomain.competencies.map((c, i) =>
                                i === selectedCompIndex ? { ...c, name: e.target.value } : c
                              ),
                            })
                          }
                        />
                      </Field>
                    </div>

                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">
                          Các mốc đánh giá năng lực (Milestones: Mức 1 – Mức 5)
                        </span>
                        {!readOnly && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-none h-7 text-xs border-slate-300"
                            onClick={() => {
                              const nextLevel = `Mức ${currentCompetency.milestones.length + 1}`;
                              changeDomain(selectedDomainIndex, {
                                ...currentDomain,
                                competencies: currentDomain.competencies.map((c, i) =>
                                  i === selectedCompIndex
                                    ? { ...c, milestones: [...c.milestones, { level: nextLevel, description: "" }] }
                                    : c
                                ),
                              });
                            }}
                          >
                            <Plus className="h-3 w-3 mr-1" />
                            <span>Thêm mốc</span>
                          </Button>
                        )}
                      </div>

                      <div className="space-y-2">
                        {currentCompetency.milestones.map((m, mi) => (
                          <div key={mi} className="grid items-start gap-2 sm:grid-cols-[100px_1fr_auto] border border-slate-200 bg-slate-50/50 p-2.5">
                            <Field label="Mức độ">
                              <Input
                                className={inputClass}
                                required
                                value={m.level}
                                onChange={(e) =>
                                  changeDomain(selectedDomainIndex, {
                                    ...currentDomain,
                                    competencies: currentDomain.competencies.map((c, i) =>
                                      i === selectedCompIndex
                                        ? {
                                            ...c,
                                            milestones: c.milestones.map((ms, j) =>
                                              j === mi ? { ...ms, level: e.target.value } : ms
                                            ),
                                          }
                                        : c
                                    ),
                                  })
                                }
                              />
                            </Field>
                            <Field label="Mô tả hành vi / tiêu chí đạt chuẩn">
                              <Textarea
                                className={`${inputClass} min-h-[60px]`}
                                required
                                value={m.description}
                                onChange={(e) =>
                                  changeDomain(selectedDomainIndex, {
                                    ...currentDomain,
                                    competencies: currentDomain.competencies.map((c, i) =>
                                      i === selectedCompIndex
                                        ? {
                                            ...c,
                                            milestones: c.milestones.map((ms, j) =>
                                              j === mi ? { ...ms, description: e.target.value } : ms
                                            ),
                                          }
                                        : c
                                    ),
                                  })
                                }
                              />
                            </Field>
                            {!readOnly && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 mt-5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-none cursor-pointer"
                                onClick={() =>
                                  changeDomain(selectedDomainIndex, {
                                    ...currentDomain,
                                    competencies: currentDomain.competencies.map((c, i) =>
                                      i === selectedCompIndex
                                        ? { ...c, milestones: c.milestones.filter((_, j) => j !== mi) }
                                        : c
                                    ),
                                  })
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        ))}

                        {!currentCompetency.milestones.length && (
                          <p className="text-xs text-slate-400 italic py-2 text-center border border-dashed border-slate-200">
                            Chưa có mốc đánh giá nào cho năng lực này. Bấm &quot;Thêm mốc&quot; để thiết lập.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : currentDomain ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <span className="text-xs font-bold text-slate-800">
                        Thông tin Miền năng lực: {currentDomain.name}
                      </span>
                      {!readOnly && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer"
                          onClick={() => {
                            setForm({
                              ...form,
                              domain_competencies: form.domain_competencies.filter((_, i) => i !== selectedDomainIndex),
                            });
                            setSelectedDomainIndex(0);
                            setSelectedCompIndex(null);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />
                          <span>Xóa miền năng lực</span>
                        </Button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Mã miền *">
                        <Input
                          className={inputClass}
                          required
                          value={currentDomain.code}
                          onChange={(e) => changeDomain(selectedDomainIndex, { ...currentDomain, code: e.target.value })}
                        />
                      </Field>
                      <Field label="Tên miền *">
                        <Input
                          className={inputClass}
                          required
                          value={currentDomain.name}
                          onChange={(e) => changeDomain(selectedDomainIndex, { ...currentDomain, name: e.target.value })}
                        />
                      </Field>
                    </div>

                    <div className="border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-2">
                      <p className="font-bold text-slate-800">Danh sách năng lực cốt lõi trong miền ({currentDomain.competencies.length}):</p>
                      <p className="text-slate-500">
                        Chọn một năng lực ở cây danh mục bên trái để biên tập chi tiết các mốc đánh giá (Milestones) hoặc thêm năng lực mới.
                      </p>
                      {!readOnly && (
                        <Button
                          type="button"
                          size="sm"
                          className="rounded-none bg-[#0A3268] text-white font-bold h-8 text-xs gap-1"
                          onClick={() => {
                            const newComp = { code: generateAutoCode("COMP-"), name: "Năng lực mới", irt: null, milestones: [] };
                            changeDomain(selectedDomainIndex, { ...currentDomain, competencies: [...currentDomain.competencies, newComp] });
                            setSelectedCompIndex(currentDomain.competencies.length);
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Thêm năng lực mới</span>
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 p-8 text-center">Hãy chọn một Miền năng lực hoặc tạo mới.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {"courses" in form && (
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="h-4 w-4 rounded-none border-slate-300 text-[#0A3268]"
              />
              Chương trình đang hoạt động
            </label>

            <CaseDetailSection title={`Danh sách các học phần đào tạo (${form.courses.length})`} className="space-y-4">
              {form.courses.map((course, ci) => (
                <CaseDetailSection
                  key={ci}
                  title={`${course.code || `Học phần ${ci + 1}`} — ${course.name}`}
                  className={sectionClass}
                >
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Mã học phần *">
                      <Input
                        className={inputClass}
                        required
                        value={course.code}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            courses: form.courses.map((c, i) => (i === ci ? { ...c, code: e.target.value } : c)),
                          })
                        }
                      />
                    </Field>
                    <Field label="Tên học phần *">
                      <Input
                        className={inputClass}
                        required
                        value={course.name}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            courses: form.courses.map((c, i) => (i === ci ? { ...c, name: e.target.value } : c)),
                          })
                        }
                      />
                    </Field>
                    <Field label="Năm học (Round) *">
                      <Input
                        className={inputClass}
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={course.round}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            courses: form.courses.map((c, i) => (i === ci ? { ...c, round: Number(e.target.value) } : c)),
                          })
                        }
                      />
                    </Field>
                  </div>

                  <CaseTopicSelector
                    topics={topics.filter(
                      (t) => t.specialty_code === form.specialty_code || course.topic_codes.includes(t.code)
                    )}
                    specialties={specialties}
                    selectedTopicCodes={course.topic_codes}
                    onChange={(topic_codes) =>
                      setForm({
                        ...form,
                        courses: form.courses.map((c, i) => (i === ci ? { ...c, topic_codes } : c)),
                      })
                    }
                  />

                  {!readOnly && (
                    <div className="flex justify-end pt-2">
                      <Button
                        type="button"
                        variant="ghost"
                        className="text-rose-600 hover:bg-rose-50 text-xs font-bold rounded-none"
                        onClick={() =>
                          setForm({
                            ...form,
                            courses: form.courses.filter((_, i) => i !== ci),
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        <span>Xóa học phần này</span>
                      </Button>
                    </div>
                  )}
                </CaseDetailSection>
              ))}

              {!readOnly && (
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-none border-dashed border-slate-300 w-full py-4 text-xs font-bold text-slate-700 hover:bg-slate-50 gap-2"
                  onClick={() =>
                    setForm({
                      ...form,
                      courses: [
                        ...form.courses,
                        { code: generateAutoCode("COURSE-"), name: "Học phần mới", round: 1, topic_codes: [] },
                      ],
                    })
                  }
                >
                  <Plus className="h-4 w-4" />
                  <span>Thêm học phần vào chương trình</span>
                </Button>
              )}
            </CaseDetailSection>
          </div>
        )}

        {"competency_refs" in form && (
          <div className="space-y-4">
            <Field label="Mô tả chuyên đề / bài học">
              <Textarea
                className={`${inputClass} min-h-[80px]`}
                placeholder="Mô tả nội dung bài học hoặc dẫn chiếu mục lục tài liệu..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </Field>

            <Field label="Từ khóa tìm kiếm (mỗi dòng một từ khóa)">
              <Textarea
                className={`${inputClass} min-h-[70px] font-mono text-xs`}
                placeholder="VD: gãy xương&#10;chấn thương chỉnh hình&#10;nẹp cố định ngoài"
                value={form.keywords.join("\n")}
                onChange={(e) => setForm({ ...form, keywords: e.target.value.split("\n") })}
              />
            </Field>

            <div className="border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Năng lực chuẩn đầu ra liên kết ({form.competency_refs.length} đã chọn)
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Bài học này trang bị hoặc đánh giá các năng lực nào trong Khung năng lực?
                  </p>
                </div>
              </div>

              {form.competency_refs.length > 0 && (
                <div className="p-3 border-b border-slate-200 bg-blue-50/30 flex flex-wrap gap-2">
                  {form.competency_refs.map((ref) => {
                    const match = allAvailableCompetencies.find(
                      (c) =>
                        c.frameworkId === ref.framework_id &&
                        c.frameworkVersion === ref.framework_version &&
                        c.competencyCode === ref.competency_code
                    );
                    return (
                      <Badge
                        key={`${ref.framework_id}-${ref.competency_code}`}
                        variant="outline"
                        className="rounded-none bg-white border-blue-300 text-blue-900 py-1 px-2.5 text-xs font-medium flex items-center gap-1.5 shadow-2xs"
                      >
                        <Award className="h-3.5 w-3.5 text-blue-700" />
                        <span>
                          <strong>{ref.competency_code}</strong>: {match?.competencyName || ref.competency_code}
                        </span>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                competency_refs: form.competency_refs.filter(
                                  (r) =>
                                    !(
                                      r.framework_id === ref.framework_id &&
                                      r.framework_version === ref.framework_version &&
                                      r.competency_code === ref.competency_code
                                    )
                                ),
                              })
                            }
                            className="text-slate-400 hover:text-rose-600 ml-1 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </Badge>
                    );
                  })}
                </div>
              )}

              <div className="p-3">
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Tìm kiếm năng lực theo mã, tên hoặc khung..."
                    value={compSearchQuery}
                    onChange={(e) => setCompSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-xs rounded-none border-slate-200"
                  />
                </div>

                <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-100 border border-slate-200">
                  {filteredAvailableCompetencies.map((comp) => {
                    const isChecked = form.competency_refs.some(
                      (ref) =>
                        ref.framework_id === comp.frameworkId &&
                        ref.framework_version === comp.frameworkVersion &&
                        ref.competency_code === comp.competencyCode
                    );
                    return (
                      <label
                        key={`${comp.frameworkId}-${comp.competencyCode}`}
                        className={`flex items-start gap-2.5 p-2 text-xs cursor-pointer transition-colors ${
                          isChecked ? "bg-blue-50/60 font-semibold text-blue-900" : "hover:bg-slate-50 text-slate-700"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setForm({
                                ...form,
                                competency_refs: [
                                  ...form.competency_refs,
                                  {
                                    framework_id: comp.frameworkId,
                                    framework_version: comp.frameworkVersion,
                                    competency_code: comp.competencyCode,
                                    irt: null,
                                  },
                                ],
                              });
                            } else {
                              setForm({
                                ...form,
                                competency_refs: form.competency_refs.filter(
                                  (ref) =>
                                    !(
                                      ref.framework_id === comp.frameworkId &&
                                      ref.framework_version === comp.frameworkVersion &&
                                      ref.competency_code === comp.competencyCode
                                    )
                                ),
                              });
                            }
                          }}
                          className="mt-0.5 h-3.5 w-3.5 rounded-none border-slate-300 text-[#0A3268]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-[#0A3268]">{comp.competencyCode}</span>
                            <span className="truncate">{comp.competencyName}</span>
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {comp.frameworkName} (v{comp.frameworkVersion}) &bull; {comp.domainName}
                          </span>
                        </div>
                      </label>
                    );
                  })}

                  {!filteredAvailableCompetencies.length && (
                    <p className="p-4 text-xs text-slate-400 text-center">Không tìm thấy năng lực nào phù hợp.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </fieldset>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
        <Button type="button" variant="outline" disabled={busy} className="h-10 rounded-none px-5" onClick={onClose}>
          Đóng
        </Button>
        {!readOnly && (
          <Button
            type="submit"
            disabled={busy || !!optionError}
            className="h-10 rounded-none bg-[#0A3268] px-5 font-bold hover:bg-blue-800 text-white cursor-pointer"
          >
            {busy ? "Đang lưu..." : "Lưu cấu hình"}
          </Button>
        )}
      </div>
    </form>
  );
}
