"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type TopicOption = { code: string; name: string; specialty_code: string };
export type TopicSpecialtyOption = { code: string; name: string };

// Copied from the question editor to preserve its topic selection UI.
export function CaseTopicSelector({ topics, specialties, selectedTopicCodes, onChange }: {
  topics: TopicOption[]; specialties: TopicSpecialtyOption[];
  selectedTopicCodes: string[]; onChange: (codes: string[]) => void;
}) {
  const [topicSearch, setTopicSearch] = useState("");
  const [topicSpecialtyFilter, setTopicSpecialtyFilter] = useState("ALL");
  const filteredTopics = useMemo(() => {
    return topics.filter((t) => {
      if (topicSpecialtyFilter !== "ALL" && t.specialty_code !== topicSpecialtyFilter) {
        return false;
      }
      if (topicSearch.trim()) {
        const q = topicSearch.toLowerCase().trim();
        return (
          t.name.toLowerCase().includes(q) ||
          t.code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [topics, topicSpecialtyFilter, topicSearch]);

  const toggleTopic = (code: string) => {
    const isSelected = selectedTopicCodes.includes(code);
    if (isSelected) {
      onChange(selectedTopicCodes.filter((c) => c !== code));
    } else {
      onChange([...selectedTopicCodes, code]);
    }
  };

  return (
              <div className="border border-slate-200 bg-slate-50 p-4 space-y-3 min-w-0">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-slate-800">
                    Chuyên đề bài học ({selectedTopicCodes.length} đã chọn)
                  </Label>
                  <span className="text-[11px] text-slate-500">
                    Chọn bài học phù hợp với nội dung ca bệnh
                  </span>
                </div>

                {selectedTopicCodes.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Các bài học đã gắn vào ca bệnh:
                      </span>
                      <button
                        type="button"
                        onClick={() => onChange([])}
                        className="text-[11px] text-red-600 hover:text-red-700 font-medium cursor-pointer"
                      >
                        Xóa tất cả
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 p-2 bg-white border border-slate-200 max-h-28 overflow-y-auto">
                      {selectedTopicCodes.map((code) => {
                        const t = topics.find((item) => item.code === code);
                        return (
                          <span
                            key={code}
                            className="inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200 text-[#0A3268] text-xs px-2 py-1 max-w-full"
                          >
                            <span className="font-semibold truncate max-w-[260px]" title={t?.name || code}>
                              {t?.name || code}
                            </span>
                            <span className="font-mono text-[10px] text-blue-600 bg-white px-1 py-0.5 border border-blue-100 shrink-0">
                              {code}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleTopic(code)}
                              className="text-slate-400 hover:text-red-600 ml-0.5 font-bold cursor-pointer"
                              title="Gỡ bỏ bài học này"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2 pt-1">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <Input
                        value={topicSearch}
                        onChange={(e) => setTopicSearch(e.target.value)}
                        placeholder="Tìm bài học (theo tên hoặc mã, ví dụ: Suy hô hấp, Gãy xương, RESP-T0018)..."
                        className="pl-8 h-8 rounded-none border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <Select
                      value={topicSpecialtyFilter}
                      onValueChange={(val) => setTopicSpecialtyFilter(val || "ALL")}
                    >
                      <SelectTrigger className="sm:w-52 h-8 rounded-none border-slate-200 text-xs bg-white">
                        <SelectValue placeholder="Chuyên ngành" />
                      </SelectTrigger>
                      <SelectContent className="rounded-none">
                        <SelectItem value="ALL">Tất cả chuyên ngành</SelectItem>
                        {specialties.map((s) => (
                          <SelectItem key={s.code} value={s.code}>
                            {s.name} ({s.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="border border-slate-200 bg-white max-h-52 overflow-y-auto divide-y divide-slate-100">
                    {filteredTopics.length > 0 ? (
                      filteredTopics.slice(0, 50).map((t) => {
                        const isSelected = selectedTopicCodes.includes(t.code);
                        const specName = specialties.find((s) => s.code === t.specialty_code)?.name;

                        return (
                          <label
                            key={t.code}
                            className={`p-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors ${
                              isSelected ? "bg-blue-50/70 hover:bg-blue-100/50" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleTopic(t.code)}
                                className="mt-0.5 h-3.5 w-3.5 text-[#0A3268] rounded-none pointer-events-none"
                              />
                              <div className="min-w-0 space-y-0.5">
                                <div className="font-semibold text-slate-900 leading-snug">
                                  {t.name}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5">
                                  <span className="text-slate-700 bg-slate-100 px-1.5 py-0.2 border border-slate-200">
                                    {t.code}
                                  </span>
                                  {specName && <span className="font-sans text-slate-400">• {specName}</span>}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 border shrink-0 ${
                                isSelected
                                  ? "bg-[#0A3268] text-white border-[#0A3268]"
                                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                              }`}
                            >
                              {isSelected ? "Đã chọn" : "+ Chọn"}
                            </span>
                          </label>
                        );
                      })
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-400">
                        Không tìm thấy chuyên đề phù hợp với từ khóa &amp; bộ lọc.
                      </div>
                    )}
                    {filteredTopics.length > 50 && (
                      <div className="p-2 text-center text-[11px] text-slate-400 bg-slate-50">
                        Hiển thị 50 / {filteredTopics.length} chuyên đề. Nhập từ khóa tìm kiếm để thu hẹp kết quả.
                      </div>
                    )}
                  </div>
                </div>
              </div>
  );
}
