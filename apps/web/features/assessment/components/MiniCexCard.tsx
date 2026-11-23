"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { MedicalRecordItem } from "@/features/minicex/types/mini-cex.types";
import { createClinicalAssessmentSession } from "@/features/minicex/services/mini-cex.api";

interface MiniCexCardProps {
  record: MedicalRecordItem;
}

export function MiniCexCard({ record }: MiniCexCardProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");

  const handleStart = async () => {
    if (!user) return;
    setStarting(true);
    setStartError("");
    try {
      const session = await createClinicalAssessmentSession({
        assessment_type: "MINI_CEX",
        assessment_mode: "AI_SIMULATION",
        learner_id: user.id,
        medical_record_id: record.id,
      });
      router.push(`/danh-gia/minicex/${session.id}`);
    } catch (error) {
      setStartError(error instanceof Error ? error.message : String(error));
    } finally {
      setStarting(false);
    }
  };

  const patient = record.patient_info;

  return (
    <div className="flex flex-col sm:flex-row items-stretch rounded-2xl border border-slate-200/90 bg-white hover:border-blue-300 hover:shadow-xs transition-all overflow-hidden group">
      {startError && <p role="alert" className="p-3 text-sm text-red-600">{startError}</p>}
      {/* Cột mã bên trái */}
      <div className="flex sm:flex-col items-center justify-center p-5 bg-slate-50 border-b sm:border-b-0 sm:border-r border-slate-100 sm:w-44 shrink-0 gap-1.5 text-center">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Mã ca bệnh
        </span>
        <h4 className="text-sm font-bold text-slate-900 break-all leading-tight">
          {record.code}
        </h4>
        <span className="text-xs font-semibold text-blue-700">
          Mini-CEX
        </span>
      </div>

      {/* Nội dung chính */}
      <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-blue-700 uppercase tracking-wide">
              {record.specialty || "Hô hấp"}
            </span>
            <span className="text-slate-300">•</span>
            <span className="text-xs text-slate-500 font-medium">
              Đánh giá theo năng lực
            </span>
          </div>

          <h3 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-blue-900 transition-colors">
            {record.title}
          </h3>

          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed line-clamp-2">
            {record.hpi?.present_illness ||
              record.hpi?.chief_complaint ||
              "Mô phỏng ca bệnh lâm sàng thực tế với tương tác trực tiếp người bệnh qua AI. Đánh giá kỹ năng hỏi bệnh, khám thực thể, chỉ định cận lâm sàng và biện luận bệnh án."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {patient && (
              <span className="border border-slate-200 bg-slate-50 px-2.5 py-1 rounded-md font-medium text-slate-700">
                {patient.display_name || "Bệnh nhân"} ({patient.age || 55}t, {patient.sex === "MALE" ? "Nam" : "Nữ"})
              </span>
            )}
            <span className="border border-slate-200 bg-slate-50 px-2.5 py-1 rounded-md font-medium text-slate-700">
              Mô phỏng AI Bệnh nhân
            </span>
          </div>

          <Button
            onClick={handleStart}
            disabled={starting}
            className="h-9 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-none cursor-pointer gap-1.5"
          >
            {starting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang mở ca khám...
              </>
            ) : (
              <>
                Vào khám Mini-CEX
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
