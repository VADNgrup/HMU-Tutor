"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Heart, User, Activity, AlertCircle } from "lucide-react";
import { MedicalRecordItem } from "@/features/minicex/types/mini-cex.types";
import { createClinicalAssessmentSession } from "@/features/minicex/services/mini-cex.api";
import { useAuth } from "@/context/AuthContext";

interface AssessmentMiniCexCardProps {
  record: MedicalRecordItem;
  index: number;
}

export function AssessmentMiniCexCard({ record, index }: AssessmentMiniCexCardProps) {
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
    <div className="rounded-xl border border-slate-200/90 bg-white shadow-xs hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between overflow-hidden group">
      {startError && <p role="alert" className="p-3 text-sm text-red-600">{startError}</p>}
      <div>
        <div className="relative h-28 bg-gradient-to-r from-[#0A3268] via-[#0E3D75] to-[#154E8F] p-3 flex flex-col justify-between overflow-hidden">
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />

          <div className="flex items-center justify-between z-10">
            <span className="w-6 h-6 rounded-md bg-white/10 backdrop-blur-xs text-white text-xs font-bold flex items-center justify-center border border-white/20">
              {index + 1}
            </span>
          </div>

          <div className="flex items-center gap-3 z-10 my-auto">
            <div className="w-10 h-10 rounded-full bg-slate-200/90 border-2 border-blue-300 flex items-center justify-center text-slate-700 font-bold shrink-0 shadow-xs">
              <User className="w-5 h-5 text-slate-600" />
            </div>
            <div className="min-w-0 text-white">
              <p className="text-xs font-bold truncate">
                {patient?.display_name || "Bệnh nhân mô phỏng"}
              </p>
              <p className="text-[11px] text-blue-200/80">
                {patient?.age ? `${patient.age} tuổi` : "45 tuổi"} • {patient?.sex || "Nam"} • {record.specialty || "Hô hấp"}
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#0A3268] border border-blue-200 bg-blue-50/50 px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0">
              Mini-CEX AI Simulation
            </span>
            <span className="text-xs text-slate-400 font-mono truncate text-right">
              {record.code}
            </span>
          </div>

          <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-900 transition-colors line-clamp-2 min-h-[44px]">
            {record.specialty}: {record.title}
          </h3>

          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
            {record.hpi?.present_illness ||
              record.hpi?.chief_complaint ||
              "Mô phỏng ca bệnh lâm sàng thực tế với tương tác trực tiếp người bệnh qua AI. Đánh giá 8 kỹ năng chuẩn."}
          </p>
        </div>
      </div>

      <div className="p-4 pt-0">
        <button
          onClick={handleStart}
          disabled={starting}
          className="w-full py-2.5 rounded-xl bg-[#0A3268] hover:bg-blue-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs shadow-blue-900/10"
        >
          {starting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Đang mở phòng khám...</span>
            </>
          ) : (
            <span>Vào khám lâm sàng</span>
          )}
        </button>
      </div>
    </div>
  );
}
