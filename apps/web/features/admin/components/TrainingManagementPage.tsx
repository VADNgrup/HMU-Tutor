"use client";

import { useState } from "react";
import { Plus, RefreshCw, BookOpen, Layers, GitFork, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrainingTreeManagement } from "./TrainingTreeManagement";
import { TrainingConfigManagement } from "./TrainingConfigManagement";

const specialties = [
  { code: "RESP", name: "Hô hấp" },
  { code: "CARD", name: "Tim mạch" },
  { code: "ORTHO", name: "Chấn thương chỉnh hình (CTCH)" },
];

export function TrainingManagementPage() {
  const [tab, setTab] = useState<"framework" | "topic" | "curriculum" | "tree">("framework");
  const [specialtyTab, setSpecialtyTab] = useState("RESP");
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [createTrigger, setCreateTrigger] = useState(0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Khung đào tạo & Cây năng lực
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản trị chuẩn đầu ra y khoa, danh mục bài học chuyên đề, khung chương trình và cây năng lực IRT
          </p>
        </div>

        {tab !== "tree" && (
          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              variant="outline"
              onClick={() => setRefreshTrigger((v) => v + 1)}
              className="rounded-none h-11 px-5 text-sm font-semibold gap-2 border-slate-200 cursor-pointer hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Làm mới danh sách</span>
            </Button>

            <Button
              onClick={() => setCreateTrigger((v) => v + 1)}
              className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-sm gap-2 shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>
                {tab === "framework"
                  ? "Thêm khung năng lực"
                  : tab === "topic"
                  ? "Thêm bài học mới"
                  : "Thêm khung chương trình"}
              </span>
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-none shadow-xs">
        <button
          type="button"
          onClick={() => setTab("framework")}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold transition-colors cursor-pointer ${
            tab === "framework"
              ? "bg-[#0A3268] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <GraduationCap className="h-4 w-4" />
          <span>1. Chuẩn đầu ra (Khung năng lực)</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("topic")}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold transition-colors cursor-pointer ${
            tab === "topic"
              ? "bg-[#0A3268] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          <span>2. Danh mục Bài học / Chuyên đề</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("curriculum")}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold transition-colors cursor-pointer ${
            tab === "curriculum"
              ? "bg-[#0A3268] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>3. Khung chương trình đào tạo</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("tree")}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold transition-colors cursor-pointer ${
            tab === "tree"
              ? "bg-[#0A3268] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <GitFork className="h-4 w-4" />
          <span>4. Cây năng lực & Bản đồ IRT</span>
        </button>
      </div>

      {tab === "tree" ? (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-none shadow-xs">
            {specialties.map((specialty) => (
              <button
                key={specialty.code}
                type="button"
                onClick={() => setSpecialtyTab(specialty.code)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold transition-colors cursor-pointer ${
                  specialtyTab === specialty.code
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <GitFork className="h-4 w-4" />
                <span>{specialty.name}</span>
              </button>
            ))}
          </div>

          {specialties
            .filter((specialty) => specialty.code === specialtyTab)
            .map((specialty) => (
              <div
                key={specialty.code}
                className="border border-slate-200 bg-white p-4 sm:p-6"
              >
                <TrainingTreeManagement
                  specialty={specialty.code}
                  specialtyName={specialty.name}
                />
              </div>
            ))}
        </section>
      ) : (
        <TrainingConfigManagement
          key={tab}
          kind={tab}
          createTrigger={createTrigger}
          refreshTrigger={refreshTrigger}
          hideHeader
        />
      )}
    </div>
  );
}
