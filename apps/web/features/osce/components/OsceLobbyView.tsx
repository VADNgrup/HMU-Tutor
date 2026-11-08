"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ArrowRight,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { startOsceSession, fetchStationBanks } from "../services/osce.api";
import { OsceStationType } from "../types/osce.types";

export function OsceLobbyView() {
  const router = useRouter();
  const { user } = useAuth();

  const [stationType, setStationType] = useState<OsceStationType>("VIDEO_CHECKPOINT");
  const [specialty, setSpecialty] = useState("Ngoại khoa");
  const [subject, setSubject] = useState("Thủ thuật lâm sàng");
  const [stationCount, setStationCount] = useState(1);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const bankPresets: Record<OsceStationType, { specialty: string; subject: string; label: string }> = {
    VIDEO_CHECKPOINT: {
      specialty: "Ngoại khoa",
      subject: "Thủ thuật lâm sàng",
      label: "Trạm Video Checkpoint - Thủ thuật lâm sàng ngoại khoa",
    },
    PATIENT_INTERVIEW: {
      specialty: "Nội khoa",
      subject: "Khai thác bệnh sử",
      label: "Trạm Phỏng vấn bệnh nhân ảo AI - Khai thác bệnh sử",
    },
    THEORY: {
      specialty: "Nội khoa",
      subject: "Tim mạch",
      label: "Trạm Lý thuyết lâm sàng - Bộ đề Tim mạch",
    },
  };

  const handleStationTypeChange = (type: OsceStationType) => {
    setStationType(type);
    const preset = bankPresets[type];
    if (preset) {
      setSpecialty(preset.specialty);
      setSubject(preset.subject);
    }
  };

  const handleStartExam = async () => {
    setStarting(true);
    setErrorMsg(null);
    try {
      const res = await startOsceSession({
        specialty,
        subject,
        station_type: stationType,
        station_count: stationCount,
      });
      router.push(`/osce/${res.id || res._id}`);
    } catch (err: any) {
      setErrorMsg(err.message || "Không thể kết nối phòng thi OSCE");
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-10 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg bg-white border border-slate-200 p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto flex items-center justify-center">
            <Image
              src="/hmu-logo.svg"
              alt="HMU Logo"
              width={54}
              height={54}
              className="object-contain"
            />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold uppercase tracking-tight text-slate-900">
              Hệ Thống Thi Chạy Trạm OSCE HMU
            </h1>
            <p className="text-xs text-slate-500">
              Đại học Y Hà Nội • Khảo thí & Đào tạo lâm sàng
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700">1. Loại trạm thi (station_type)</label>
            <select
              value={stationType}
              onChange={(e) => handleStationTypeChange(e.target.value as OsceStationType)}
              className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268] font-medium"
            >
              <option value="VIDEO_CHECKPOINT">
                VIDEO_CHECKPOINT - Trạm Video Checkpoint (Thủ thuật ngoại khoa)
              </option>
              <option value="PATIENT_INTERVIEW">
                PATIENT_INTERVIEW - Trạm Phỏng vấn bệnh nhân ảo AI (Khai thác bệnh sử)
              </option>
              <option value="THEORY">
                THEORY - Trạm Lý thuyết lâm sàng (Tim mạch)
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700">2. Chuyên khoa (specialty)</label>
            <input
              type="text"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700">3. Bộ môn / Ngân hàng trạm (subject)</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-700">4. Số lượng trạm (station_count)</label>
              <span className="text-[11px] text-slate-400">Tối đa ngân hàng: 3 trạm</span>
            </div>
            <input
              type="number"
              min={1}
              max={3}
              value={stationCount}
              onChange={(e) => setStationCount(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268]"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleStartExam}
          disabled={starting}
          className="w-full py-3 bg-[#0A3268] hover:bg-blue-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
        >
          {starting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Đang kết nối phòng thi thực tế...</span>
            </>
          ) : (
            <>
              <span>Bắt đầu làm bài thi</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
