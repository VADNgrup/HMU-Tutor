"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ReasoningQuestionDraft } from "../types/studio.types";

interface StationReasoningEditorProps {
  questions: ReasoningQuestionDraft[];
  onChange: (next: ReasoningQuestionDraft[]) => void;
}

export function StationReasoningEditor({
  questions,
  onChange,
}: StationReasoningEditorProps) {
  const addQuestion = () => {
    onChange([
      ...questions,
      {
        question_content: "",
        accepted_keywords: [],
        rubric_criteria: "",
        max_score: 2,
      },
    ]);
  };

  const updateQuestion = (index: number, patch: Partial<ReasoningQuestionDraft>) => {
    onChange(questions.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const removeQuestion = (index: number) => {
    onChange(questions.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-slate-900">
          Câu hỏi biện luận lâm sàng ({questions.length})
        </h4>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={addQuestion}
          className="rounded-none gap-1.5 text-xs cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm câu hỏi
        </Button>
      </div>

      {questions.length === 0 ? (
        <div className="border border-dashed border-slate-200 bg-slate-50/50 py-6 text-center text-xs text-slate-500">
          Chưa có câu hỏi biện luận. Có thể bỏ qua nếu trạm chỉ chấm thao tác.
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q, idx) => (
            <div key={idx} className="border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0A3268]">Câu hỏi {idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeQuestion(idx)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Nội dung câu hỏi</label>
                <textarea
                  rows={2}
                  value={q.question_content}
                  onChange={(e) => updateQuestion(idx, { question_content: e.target.value })}
                  placeholder="Nhập câu hỏi tình huống..."
                  className="w-full border border-slate-200 p-2 text-sm text-slate-900 focus:border-[#0A3268] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Từ khóa đáp án (cách nhau bằng dấu phẩy)
                  </label>
                  <Input
                    value={q.accepted_keywords.join(", ")}
                    onChange={(e) =>
                      updateQuestion(idx, {
                        accepted_keywords: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Ví dụ: khoang liên sườn 4, bờ phải xương ức"
                    className="rounded-none text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Điểm tối đa</label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    value={q.max_score}
                    onChange={(e) =>
                      updateQuestion(idx, { max_score: Number(e.target.value) || 0 })
                    }
                    className="rounded-none text-sm"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
