"use client";

import { useState } from "react";
import { Spinner } from "@/components/common/Spinner";
import { useAssessmentData } from "../hooks/useAssessmentData";
import { useOsceRecords } from "@/features/osce/hooks/useOsceRecords";
import { AssessmentHeroBanner } from "./AssessmentHeroBanner";
import { AssessmentTheoryCard } from "./AssessmentTheoryCard";
import { AssessmentMiniCexCard } from "./AssessmentMiniCexCard";
import { AssessmentSidebar } from "./AssessmentSidebar";

export function AssessmentView() {
  const { tests, completedCount, averageScore, loading: loadingTests } = useAssessmentData();
  const { records, loading: loadingRecords } = useOsceRecords();

  const [activeSpecialty, setActiveSpecialty] = useState<string>("ALL");

  const specialties = [
    { key: "ALL", label: "Tất cả" },
    { key: "TIM_MACH", label: "Tim mạch" },
    { key: "HO_HAP", label: "Hô hấp" },
    { key: "NHI_KHOA", label: "Nhi khoa" },
    { key: "CAP_CUU", label: "Cấp cứu - Hồi sức" },
  ];

  // Filter theory tests
  const filteredTests = tests.filter((t) => {
    if (activeSpecialty === "ALL") return true;
    const text = (t.title + " " + t.topic_name).toLowerCase();
    if (activeSpecialty === "TIM_MACH") return text.includes("tim") || text.includes("mạch");
    if (activeSpecialty === "HO_HAP") return text.includes("hô hấp") || text.includes("phổi");
    if (activeSpecialty === "NHI_KHOA") return text.includes("nhi");
    if (activeSpecialty === "CAP_CUU") return text.includes("cấp cứu") || text.includes("hồi sức");
    return true;
  });

  // Filter clinical records
  const filteredRecords = records.filter((r) => {
    if (activeSpecialty === "ALL") return true;
    const text = (r.title + " " + (r.specialty || "")).toLowerCase();
    if (activeSpecialty === "TIM_MACH") return text.includes("tim") || text.includes("mạch");
    if (activeSpecialty === "HO_HAP") return text.includes("hô hấp") || text.includes("phổi") || text.includes("hen");
    if (activeSpecialty === "NHI_KHOA") return text.includes("nhi");
    if (activeSpecialty === "CAP_CUU") return text.includes("cấp cứu") || text.includes("hồi sức");
    return true;
  });

  const loading = loadingTests || loadingRecords;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* 1. Hero Banner truyền cảm hứng */}
      <AssessmentHeroBanner completedCount={completedCount} averageScore={averageScore} />

      {/* 2. Thanh phân loại chuyên khoa */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
        {specialties.map((spec) => (
          <button
            key={spec.key}
            onClick={() => setActiveSpecialty(spec.key)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
              activeSpecialty === spec.key
                ? "bg-[#009688] text-white shadow-teal-700/20 shadow-xs"
                : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200"
            }`}
          >
            {spec.label}
          </button>
        ))}
      </div>

      {/* 3. Bố cục chính: Lưới bài tập (trái) + Bảng xếp hạng & Gợi ý (phải) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Exercise Grid (8 Cột) */}
        <div className="lg:col-span-8 space-y-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <Spinner size={36} />
              <p className="text-xs text-slate-400">Đang đồng bộ dữ liệu khảo thí...</p>
            </div>
          ) : (
            <>
              {/* SECTION 1: Lý thuyết chuyên khoa */}
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Bài thi lý thuyết chuyên khoa
                    </h2>
                  </div>
                  <span className="text-xs text-slate-500 font-medium">
                    {filteredTests.length} bài thi
                  </span>
                </div>

                {filteredTests.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-white space-y-1">
                    <p className="text-sm font-semibold text-slate-700">
                      Không tìm thấy bài thi lý thuyết phù hợp
                    </p>
                    <p className="text-xs text-slate-400">
                      Vui lòng chọn bộ lọc chuyên khoa khác.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredTests.map((test, idx) => (
                      <AssessmentTheoryCard key={test.id} test={test} index={idx} />
                    ))}
                  </div>
                )}
              </div>

              {/* SECTION 2: Khám bệnh mô phỏng Mini-CEX */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-teal-600" />
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Ca bệnh lâm sàng ảo (Mini-CEX AI)
                    </h2>
                  </div>
                  <span className="text-xs text-slate-500 font-medium">
                    {filteredRecords.length} ca bệnh
                  </span>
                </div>

                {filteredRecords.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-white space-y-1">
                    <p className="text-sm font-semibold text-slate-700">
                      Chưa có ca bệnh Mini-CEX phù hợp
                    </p>
                    <p className="text-xs text-slate-400">
                      Vui lòng chọn chuyên khoa khác để hiển thị ca bệnh.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredRecords.map((record, idx) => (
                      <AssessmentMiniCexCard key={record.id} record={record} index={idx} />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Sidebar: Bảng xếp hạng & Khuyến nghị (4 Cột) */}
        <div className="lg:col-span-4">
          <AssessmentSidebar />
        </div>
      </div>
    </div>
  );
}
