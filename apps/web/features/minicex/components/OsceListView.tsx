"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/common/Spinner";
import { MedicalRecordItem } from "../types/mini-cex.types";
import { createMiniCexSession } from "../services/mini-cex.api";
import { useOsceRecords } from "../hooks/useOsceRecords";
import { User, Activity, Stethoscope, ChevronRight, Loader2 } from "lucide-react";

export function OsceListView() {
  const router = useRouter();
  const { user } = useAuth();
  const { records, loading, error } = useOsceRecords();
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState("");

  const handleStartSession = async (record: MedicalRecordItem) => {
    if (!user) return;
    setStartError("");
    try {
      setStartingId(record.id);
      const session = await createMiniCexSession({
        learner_id: user.id,
        medical_record_id: record.id,
      });
      router.push(`/chay-tram/${session.id}`);
    } catch (error) {
      setStartError(error instanceof Error ? error.message : String(error));
    } finally {
      setStartingId(null);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {startError && <p role="alert" className="p-3 text-sm text-red-600">{startError}</p>}
      <div className="rounded-2xl bg-[#0A3268] text-white p-6 sm:p-8 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-200">
          <Stethoscope className="h-4 w-4" />
          <span>Luyện tập kỹ năng trạm</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Ôn tập OSCE lâm sàng
        </h1>
        <p className="text-xs sm:text-sm text-blue-100 max-w-3xl leading-relaxed">
          Hệ thống các trạm thi kỹ năng thực hành lâm sàng, quy trình thao tác và giao tiếp tiền lâm sàng.
        </p>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Danh sách ca bệnh lâm sàng khả dụng
          </h2>
          <span className="text-xs text-slate-500 font-medium">
            {records.length} ca bệnh
          </span>
        </div>

        {loading ? (
          <Spinner text="Đang tải danh mục ca bệnh mô phỏng..." />
        ) : error ? (
          <div className="p-4 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200">
            {error}
          </div>
        ) : records.length === 0 ? (
          <div className="py-12 text-center rounded-2xl border border-dashed border-slate-200 bg-white space-y-2">
            <p className="text-sm font-medium text-slate-700">Chưa có ca bệnh nào được kích hoạt</p>
            <p className="text-xs text-slate-400">Giảng viên sẽ cập nhật hồ sơ bệnh án theo khung chương trình đào tạo.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {records.map((rec) => {
              const patient = rec.patient_info;
              const isStarting = startingId === rec.id;

              return (
                <Card
                  key={rec.id}
                  className="rounded-2xl border-slate-200/80 bg-white shadow-xs flex flex-col justify-between hover:border-blue-300 transition-colors"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-md">
                          {rec.specialty}
                        </span>
                        <CardTitle className="text-base font-bold text-slate-900 line-clamp-2">
                          {rec.title}
                        </CardTitle>
                      </div>
                      <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                        {rec.difficulty_level || "Tiêu chuẩn"}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 pt-0">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
                      <div className="flex items-center gap-2 text-slate-700 font-medium">
                        <User className="h-3.5 w-3.5 text-blue-600" />
                        <span>
                          {patient?.display_name || "Bệnh nhân mô phỏng"} ({patient?.sex || "Nam"},{" "}
                          {patient?.age || 60} tuổi)
                        </span>
                      </div>
                      <p className="text-slate-500 text-[11px] leading-relaxed line-clamp-2">
                        {patient?.general_description || "Bệnh nhân nhập viện với triệu chứng hô hấp và tim mạch cần khám và xử trí."}
                      </p>
                      {rec.hpi?.chief_complaint && (
                        <div className="flex items-center gap-1.5 text-slate-600 text-[11px] pt-1 border-t border-slate-200/60">
                          <Activity className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          <span className="truncate">Lý do vào viện: <strong>{rec.hpi.chief_complaint}</strong></span>
                        </div>
                      )}
                    </div>

                    <Button
                      onClick={() => handleStartSession(rec)}
                      disabled={isStarting}
                      className="w-full h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-none cursor-pointer gap-2"
                    >
                      {isStarting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Đang khởi tạo trạm khám...
                        </>
                      ) : (
                        <>
                          <span>Vào trạm khám Mini-CEX</span>
                          <ChevronRight className="h-4 w-4" />
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
