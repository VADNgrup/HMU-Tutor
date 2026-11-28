import { CurrentStationData, OsceEvaluationResult, OsceStationType } from "../types/osce.types";

const OSCE_BASE_URL = "/api/osce";

export async function fetchStationBanks() {
  const res = await fetch(`${OSCE_BASE_URL}/station-banks`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Không thể tải danh sách bộ trạm thi OSCE");
  }
  return await res.json();
}

export async function fetchStationConfigOptions() {
  const res = await fetch(`${OSCE_BASE_URL}/station-banks/config-options`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });
  if (!res.ok) {
    return null;
  }
  return await res.json();
}

export async function getWebSocketToken(): Promise<string> {
  const res = await fetch(`${OSCE_BASE_URL}/api/v1/auth/ws-token`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error("Không thể lấy token kết nối hội thoại");
  }
  const data = await res.json();
  return data.access_token;
}

export async function startOsceSession(payload: {
  specialty: string;
  subject?: string;
  station_type: OsceStationType;
  station_count: number;
}): Promise<{ _id: string; id: string }> {
  const res = await fetch(`${OSCE_BASE_URL}/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Lỗi khởi tạo trạm thi OSCE (${res.status})`);
  }

  const data = await res.json();
  return {
    ...data,
    id: data._id || data.id,
  };
}

export async function fetchCurrentStation(sessionId: string): Promise<CurrentStationData> {
  const res = await fetch(`${OSCE_BASE_URL}/sessions/${sessionId}/current-station`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Không thể tải thông tin trạm thi (${res.status})`);
  }

  const data = await res.json();
  const st = data.station || {};

  return {
    status: data.status,
    session_status: data.session_status,
    attempt_id: data.attempt_id,
    session_id: sessionId,
    station_type: data.station_type,
    station_index: data.index || 1,
    total_stations: data.total || 1,
    title: st.title || "Trạm thi OSCE",
    time_limit_seconds: st.time_limit || 300,
    timer_started: data.timer_started,
    deadline_at: data.deadline_at ?? null,
    instruction: st.instruction || "",
    video_url: st.video_url || "/osce_demo.mp4",
    checkpoints: (st.checkpoints || []).map((cp: any) => ({
      id: cp.id,
      timestamp_seconds: cp.timestamp_seconds,
      question_content: cp.question_content,
      question_type: cp.question_type,
      options: cp.options || [],
      score: cp.score || 2.5,
      explanation: cp.explanation,
    })),
    patient_profile: st.patient_profile,
    theory_questions: (st.questions || []).map((q: any) => ({
      id: q.id,
      question_content: q.question_content,
      score: q.score || 5.0,
      explanation: q.explanation,
      media_url: q.media_url,
    })),
    clinical_3d: data.station_type === "CLINICAL_3D" ? st : undefined,
  };
}

export async function startStationTimer(
  sessionId: string,
  attemptId?: string
): Promise<{
  attempt_id: string;
  timer_started: boolean;
  deadline_at: string | null;
  time_limit: number;
}> {
  const res = await fetch(`${OSCE_BASE_URL}/sessions/${sessionId}/current-station/start-timer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(attemptId ? { attempt_id: attemptId } : {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Không thể bắt đầu tính giờ trạm thi");
  }
  return await res.json();
}

export async function submitStation(sessionId: string, payload: {
  attempt_id: string;
  answers: Array<{ question_id: string; answer_text: string }>;
  telemetry?: any;
}): Promise<{ is_finished: boolean; status?: string }> {
  const res = await fetch(`${OSCE_BASE_URL}/sessions/${sessionId}/current-station/submit?sync_eval=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (err.detail === "Session already submitted") {
      return { is_finished: true, status: "COMPLETED" };
    }
    throw new Error(err.detail || `Không thể nộp bài trạm thi (${res.status})`);
  }

  const data = await res.json();
  return {
    is_finished: data.status === "COMPLETED" || data.session_status === "FINALIZING" || data.status === "FINALIZING",
    status: data.status,
  };
}

export async function finishOsceSession(sessionId: string): Promise<void> {
  const res = await fetch(`${OSCE_BASE_URL}/sessions/${sessionId}/finish?sync_eval=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (err.detail === "Session already submitted") {
      return;
    }
    throw new Error(err.detail || `Không thể kết thúc bài thi (${res.status})`);
  }
}

export async function fetchOsceResult(sessionId: string): Promise<OsceEvaluationResult> {
  const res = await fetch(`${OSCE_BASE_URL}/sessions/${sessionId}/results`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Kết quả bài thi chưa sẵn sàng (${res.status})`);
  }

  const list = await res.json();
  const stationResults = Array.isArray(list) ? list : [list];

  const round2 = (val: number) => Math.round(val * 100) / 100;

  let totalScore = 0;
  let maxScore = 0;

  const formattedStations = stationResults.map((sr: any) => {
    const rawStationScore = sr.total_score !== undefined ? sr.total_score : (sr.awarded_score !== undefined ? sr.awarded_score : 0);
    const stationScore = round2(Number(rawStationScore) || 0);
    const stationMax = round2(Number(sr.max_score || 10));
    totalScore = round2(totalScore + stationScore);
    maxScore = round2(maxScore + stationMax);

    return {
      station_index: sr.index || 1,
      title: sr.station_title || "Trạm thi OSCE",
      station_type: sr.station_type,
      score: stationScore,
      max_score: stationMax,
      feedback: sr.feedback || "",
      checkpoints: (sr.items || []).map((it: any) => {
        const userAns = it.answer_text || "Chưa trả lời";
        let correctAns = "";
        if (Array.isArray(it.accepted_answers) && it.accepted_answers.length > 0) {
          correctAns = it.accepted_answers.join(" / ");
        } else if (it.accepted_answers) {
          correctAns = String(it.accepted_answers);
        }

        return {
          timestamp: it.timestamp_seconds !== undefined
            ? `${Math.floor(it.timestamp_seconds / 60).toString().padStart(2, "0")}:${(it.timestamp_seconds % 60).toString().padStart(2, "0")}`
            : "",
          question: it.question_content || it.title || "Câu hỏi lượng giá",
          user_answer: userAns,
          correct_answer: correctAns,
          is_correct: !!it.is_correct || (it.awarded_score !== undefined && it.awarded_score > 0),
          score: it.score !== undefined ? it.score : (it.awarded_score || 0),
          explanation: it.explanation || it.feedback || "",
        };
      }),
    };
  });

  return {
    session_id: sessionId,
    total_score: totalScore,
    max_score: maxScore || 10,
    pass_status: totalScore >= (maxScore * 0.5) ? "PASSED" : "FAILED",
    completed_at: new Date().toLocaleTimeString("vi-VN") + " " + new Date().toLocaleDateString("vi-VN"),
    station_results: formattedStations,
  };
}

export async function cancelOsceSession(sessionId: string): Promise<{ status: string; message: string }> {
  const res = await fetch(`${OSCE_BASE_URL}/sessions/${sessionId}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Không thể hủy phiên thi");
  }
  return await res.json();
}

export const abandonOsceSession = cancelOsceSession;
