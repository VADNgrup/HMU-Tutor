"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fetchAdminWebSettings,
  upsertAdminWebSetting,
  AdminWebSetting,
} from "../services/admin.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/common/Spinner";
import {
  Sliders,
  Save,
  AlertCircle,
  Clock,
  Search,
  CheckCircle2,
} from "lucide-react";
import { SchemaFieldRenderer, SchemaFieldDef } from "./SchemaFieldRenderer";
import { LLMConfigEditor } from "./LLMConfigEditor";

const CONFIG_TITLES: Record<string, { title: string; desc: string }> = {
  "llm-provider-config": {
    title: "Cấu hình AI & Mô hình LLM",
    desc: "Định tuyến model, API Key, Base URL riêng biệt cho từng chức năng (Advisor, Mini-CEX, CbD...)",
  },
  "adapt-practice-config": {
    title: "Khảo thí Thích ứng (IRT CAT)",
    desc: "Quy chuẩn số câu hỏi min/max, ngưỡng hội tụ sai số SE và thời gian làm bài thích ứng",
  },
  "theory-exam-config": {
    title: "Kỳ thi Lý thuyết tập trung",
    desc: "Thời lượng làm bài, điểm sàn đạt yêu cầu, trộn đề thi và đảo phương án trả lời",
  },
  "minicex-default-config": {
    title: "Đánh giá Lâm sàng (Mini-CEX)",
    desc: "Thời gian khám bệnh, cảnh báo hết giờ, số lượt đối thoại với bệnh nhân ảo và điểm đạt",
  },
  "cbd-default-config": {
    title: "Thảo luận Ca bệnh (CbD)",
    desc: "Thời lượng thảo luận vấn đáp tình huống lâm sàng Case-based Discussion",
  },
  "osce-exam-config": {
    title: "Kỳ thi Thực hành Chạy trạm (OSCE)",
    desc: "Thời gian thao tác mỗi trạm, thời gian chuyển trạm đọc tình huống và tỷ lệ trạm đạt",
  },
};

function formatDate(val?: string) {
  if (!val) return "Chưa cập nhật";
  try {
    return new Date(val).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return val;
  }
}

export function WebConfigManagement() {
  const [configs, setConfigs] = useState<AdminWebSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [formConfig, setFormConfig] = useState<Record<string, any>>({});
  const [formSchema, setFormSchema] = useState<Record<string, SchemaFieldDef>>({});
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetchAdminWebSettings();
      setConfigs(res || []);
      if (res?.length && !selectedName) {
        setSelectedName(res[0].name);
        setFormConfig(res[0].config || {});
        setFormSchema((res[0].schema as Record<string, SchemaFieldDef>) || {});
      }
    } catch (err: any) {
      notifyAdminError(err, "Không thể tải danh sách cấu hình");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedConfig = useMemo(() => {
    return configs.find((c) => c.name === selectedName) || null;
  }, [configs, selectedName]);

  const handleSelect = (cfg: AdminWebSetting) => {
    setSelectedName(cfg.name);
    setFormConfig(cfg.config || {});
    setFormSchema((cfg.schema as Record<string, SchemaFieldDef>) || {});
    setJsonError(null);
  };

  const handleFieldValueChange = (key: string, value: any) => {
    const updated = { ...formConfig, [key]: value };
    setFormConfig(updated);
    setJsonError(null);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedName) return;

    try {
      setSaving(true);
      const updated = await upsertAdminWebSetting({
        name: selectedName,
        config: formConfig,
        schema: formSchema,
      });
      notifyAdminSuccess(`Đã lưu cấu hình "${CONFIG_TITLES[selectedName]?.title || selectedName}" thành công`);
      setFormConfig(updated.config || {});
      setFormSchema((updated.schema as Record<string, SchemaFieldDef>) || {});
      setJsonError(null);
      await loadData();
    } catch (err: any) {
      notifyAdminError(err, "Lỗi khi lưu cấu hình");
    } finally {
      setSaving(false);
    }
  };

  const filteredConfigs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return configs;
    return configs.filter((c) => {
      const title = (CONFIG_TITLES[c.name]?.title || "").toLowerCase();
      return c.name.toLowerCase().includes(q) || title.includes(q);
    });
  }, [configs, searchQuery]);

  const schemaKeys = useMemo(() => {
    return Object.keys(formSchema || {});
  }, [formSchema]);

  const extraKeys = useMemo(() => {
    const inSchema = new Set(schemaKeys);
    return Object.keys(formConfig || {}).filter((k) => !inSchema.has(k));
  }, [formConfig, schemaKeys]);

  const currentMeta = selectedName ? CONFIG_TITLES[selectedName] : null;

  return (
    <div className="flex flex-col h-[calc(100vh-2rem)] lg:h-[calc(100vh-3.5rem)] space-y-4 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 shrink-0">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Sliders className="h-5 w-5 text-slate-700" />
            <span>Cấu hình Hệ thống</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Thiết lập trực quan các quy chuẩn khảo thí thích ứng, kỳ thi lý thuyết và đánh giá lâm sàng
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch flex-1 min-h-0 overflow-hidden">
        <div className="lg:col-span-4 flex flex-col space-y-3 h-full min-h-0 overflow-hidden">
          <div className="relative shrink-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm quy chuẩn..."
              className="pl-9 h-10 rounded-none border-slate-200 bg-white text-xs shadow-xs focus:ring-1 focus:ring-[#0A3268] focus:border-[#0A3268]"
            />
          </div>

          <div className="bg-white rounded-none border border-slate-200 shadow-xs flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-800">
                Quy chuẩn thi ({filteredConfigs.length})
              </span>
            </div>

            {loading ? (
              <div className="flex-1 flex items-center justify-center">
                <Spinner text="Đang tải danh sách..." />
              </div>
            ) : filteredConfigs.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400 px-4 text-center">
                Không tìm thấy quy chuẩn nào phù hợp.
              </div>
            ) : (
              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                {filteredConfigs.map((c) => {
                  const isSelected = c.name === selectedName;
                  const meta = CONFIG_TITLES[c.name];

                  return (
                    <div
                      key={c.name}
                      onClick={() => handleSelect(c)}
                      className={`p-3.5 cursor-pointer transition-all ${
                        isSelected
                          ? "bg-blue-50/70 border-l-4 border-l-[#0A3268]"
                          : "hover:bg-slate-50 border-l-4 border-l-transparent"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-extrabold text-slate-900 truncate">
                            {meta?.title || c.name}
                          </h4>
                          <span className="font-mono text-xs text-slate-500 block truncate mt-1">
                            {c.name}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 mt-2.5 text-xs text-slate-400">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>{formatDate(c.updated_at)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col h-full min-h-0 overflow-hidden">
          <div className="bg-white rounded-none border border-slate-200 shadow-xs flex flex-col h-full min-h-0 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 shrink-0">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0A3268] bg-blue-50 px-2.5 py-1 rounded-none border border-blue-200">
                    Quy chuẩn bài thi
                  </span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-900">
                    {currentMeta?.title || selectedName}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {currentMeta?.desc || "Cấu hình được tải trực tiếp theo thời gian thực tới toàn bộ học viên"}
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center">
                <Button
                  type="button"
                  onClick={() => handleSubmit()}
                  disabled={saving}
                  className="rounded-none bg-[#0A3268] hover:bg-[#082852] text-white text-xs font-bold h-9 px-4 shadow-2xs hover:shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  {saving ? (
                    <>
                      <Spinner />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      <span>Lưu cấu hình</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 min-h-0 flex flex-col">
              {selectedName === "llm-provider-config" ? (
                <LLMConfigEditor
                  config={formConfig as any}
                  onChange={(newCfg) => setFormConfig(newCfg)}
                />
              ) : (
                <div className="space-y-4 flex-1">
                  <div className="space-y-3">
                    {schemaKeys.map((key) => (
                      <SchemaFieldRenderer
                        key={key}
                        name={key}
                        fieldDef={formSchema[key]}
                        value={formConfig[key]}
                        onChange={(val) => handleFieldValueChange(key, val)}
                      />
                    ))}

                    {extraKeys.length > 0 && (
                      <div className="pt-3 border-t border-slate-200 space-y-3">
                        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          Trường mở rộng
                        </div>
                        {extraKeys.map((key) => (
                          <SchemaFieldRenderer
                            key={key}
                            name={key}
                            fieldDef={{
                              type: typeof formConfig[key] === "boolean" ? "bool" : typeof formConfig[key] === "number" ? "number" : "string",
                              label: key,
                            }}
                            value={formConfig[key]}
                            onChange={(val) => handleFieldValueChange(key, val)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {jsonError && (
                <div className="p-3 rounded-none bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 shrink-0">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{jsonError}</span>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-400 bg-slate-50/50 shrink-0">
              <div>
                {selectedConfig && (
                  <span>
                    Cập nhật lần cuối: <strong>{formatDate(selectedConfig.updated_at)}</strong>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-emerald-700 text-[11px] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Áp dụng thời gian thực</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
