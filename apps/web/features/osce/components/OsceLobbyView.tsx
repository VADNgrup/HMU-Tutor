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
import { startOsceSession, fetchStationConfigOptions } from "../services/osce.api";
import { OsceStationType } from "../types/osce.types";

interface StationTypeConfig {
  specialties: string[];
  subjectsBySpecialty: Record<string, string[]>;
  counts: Record<string, number>;
  maxCount: number;
}

export function OsceLobbyView() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [stationType, setStationType] = useState<OsceStationType>("VIDEO_CHECKPOINT");
  const [specialty, setSpecialty] = useState("Ngoại khoa");
  const [subject, setSubject] = useState("Thủ thuật lâm sàng");
  const [stationCount, setStationCount] = useState(1);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [configOptions, setConfigOptions] = useState<Record<string, StationTypeConfig> | null>(null);

  const bankPresets: Record<OsceStationType, { specialty: string; subject: string }> = {
    VIDEO_CHECKPOINT: {
      specialty: "Ngoại khoa",
      subject: "Thủ thuật lâm sàng",
    },
    PATIENT_INTERVIEW: {
      specialty: "Nội khoa",
      subject: "Khai thác bệnh sử",
    },
    THEORY: {
      specialty: "Nội khoa",
      subject: "Tim mạch",
    },
    CLINICAL_3D: {
      specialty: "Nội khoa",
      subject: "Tim mạch",
    },
  };

  useEffect(() => {
    async function loadConfig() {
      try {
        const data = await fetchStationConfigOptions();
        if (data && typeof data === "object") {
          setConfigOptions(data);
          const currentConfig = data[stationType];
          if (currentConfig && currentConfig.specialties.length > 0) {
            const defaultSpec = currentConfig.specialties.includes(specialty)
              ? specialty
              : currentConfig.specialties[0];
            setSpecialty(defaultSpec);
            const subjs = currentConfig.subjectsBySpecialty[defaultSpec] || [];
            if (subjs.length > 0) {
              setSubject(subjs.includes(subject) ? subject : subjs[0]);
            }
          }
        }
      } catch {}
    }
    loadConfig();
  }, []);

  const handleStationTypeChange = (type: OsceStationType) => {
    setStationType(type);
    if (configOptions && configOptions[type]) {
      const cfg = configOptions[type];
      const newSpec = cfg.specialties[0] || "";
      setSpecialty(newSpec);
      const subjs = cfg.subjectsBySpecialty[newSpec] || [];
      const newSubj = subjs[0] || "";
      setSubject(newSubj);
      setStationCount(1);
    } else {
      const preset = bankPresets[type];
      if (preset) {
        setSpecialty(preset.specialty);
        setSubject(preset.subject);
        setStationCount(1);
      }
    }
  };

  const handleSpecialtyChange = (newSpec: string) => {
    setSpecialty(newSpec);
    if (configOptions && configOptions[stationType]) {
      const subjs = configOptions[stationType].subjectsBySpecialty[newSpec] || [];
      const newSubj = subjs[0] || "";
      setSubject(newSubj);
      setStationCount(1);
    }
  };

  const currentConfig = configOptions ? configOptions[stationType] : null;
  const currentSpecialties = currentConfig ? currentConfig.specialties : (specialty ? [specialty] : []);
  const currentSubjects = currentConfig && currentConfig.subjectsBySpecialty[specialty]
    ? currentConfig.subjectsBySpecialty[specialty]
    : (subject ? [subject] : []);

  const currentCountKey = `${specialty}|${subject}`;
  const availableStationsCount = currentConfig
    ? (currentConfig.counts[currentCountKey] ?? 0)
    : 1;
  const canStartExam = !authLoading && Boolean(user) && availableStationsCount > 0 && !starting;

  const handleStartExam = async () => {
    if (!user) {
      setErrorMsg("Vui lòng đăng nhập trước khi bắt đầu bài thi OSCE.");
      return;
    }
    if (availableStationsCount <= 0) {
      setErrorMsg("Chưa có trạm thi đang hoạt động cho chủ đề này.");
      return;
    }
    setStarting(true);
    setErrorMsg(null);
    try {
      const res = await startOsceSession({
        specialty,
        subject,
        station_type: stationType,
        station_count: stationCount,
      });
      router.push(`/chay-tram/${res.id || res._id}`);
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

        <div className="space-y-4 text-sm">
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-800">1. Hình thức trạm thi</label>
            <select
              value={stationType}
              onChange={(e) => handleStationTypeChange(e.target.value as OsceStationType)}
              className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268] font-medium text-sm"
            >
              <option value="VIDEO_CHECKPOINT">
                Trạm Video Checkpoint (Kỹ năng & Thủ thuật lâm sàng)
              </option>
              <option value="PATIENT_INTERVIEW">
                Trạm Hỏi bệnh & Khám ảo AI (Giao tiếp & Khai thác bệnh sử)
              </option>
              <option value="THEORY">
                Trạm Biện luận & Phân tích cận lâm sàng
              </option>
              <option value="CLINICAL_3D">
                Trạm Mô phỏng 2D/3D tương tác
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-800">2. Chuyên ngành</label>
            {currentSpecialties.length > 0 ? (
              <select
                value={specialty}
                onChange={(e) => handleSpecialtyChange(e.target.value)}
                className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268] text-sm"
              >
                {currentSpecialties.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={specialty}
                onChange={(e) => handleSpecialtyChange(e.target.value)}
                className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268] text-sm"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-800">3. Chủ đề / Ngân hàng trạm</label>
            {currentSubjects.length > 0 ? (
              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setStationCount(1);
                }}
                className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268] text-sm"
              >
                {currentSubjects.map((subj) => {
                  const key = `${specialty}|${subj}`;
                  const c = currentConfig?.counts[key] ?? 0;
                  return (
                    <option key={subj} value={subj}>
                      {subj} {c > 0 ? `(${c} trạm có sẵn)` : "(0 trạm)"}
                    </option>
                  );
                })}
              </select>
            ) : (
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268] text-sm"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-800">4. Số lượng trạm</label>
              <span className="text-xs text-slate-500 font-medium">
                Tối đa khả dụng: {availableStationsCount} trạm
              </span>
            </div>
            <input
              type="number"
              min={1}
              max={Math.max(1, availableStationsCount)}
              value={stationCount}
              onChange={(e) => {
                const val = parseInt(e.target.value) || 1;
                setStationCount(Math.min(Math.max(1, val), Math.max(1, availableStationsCount)));
              }}
              className="w-full h-10 px-3 border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#0A3268]"
            />
          </div>
        </div>

        {!authLoading && !user ? (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 text-center">
            Vui lòng đăng nhập tài khoản để bắt đầu làm bài thi OSCE.
          </p>
        ) : availableStationsCount <= 0 ? (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 text-center">
            Chủ đề này hiện chưa có trạm thi đang hoạt động. Vui lòng chọn chủ đề khác.
          </p>
        ) : null}

        <button
          type="button"
          onClick={handleStartExam}
          disabled={!canStartExam}
          className="w-full py-3 bg-[#0A3268] hover:bg-blue-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {starting ? (
            <Loader2 className="w-5 h-5 animate-spin text-white" />
          ) : (
            <span>Bắt đầu làm bài thi</span>
          )}
        </button>
      </div>
    </div>
  );
}
