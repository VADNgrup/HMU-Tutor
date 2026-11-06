import { fetchApi } from "@/lib/api-client";
import {
  MedicalRecordListResponse,
  MedicalRecordItem,
  CASessionDetailResponse,
  CAInteractionListResponse,
  ExecutionResponse,
  CAResultResponse,
  MiniCEXDraftResponse,
} from "../types/mini-cex.types";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function fetchMedicalRecords(limit: number = 20): Promise<MedicalRecordListResponse> {
  return await fetchApi<MedicalRecordListResponse>(`/api/v1/clinical/medical-records?limit=${limit}`);
}

export async function fetchMedicalRecordDetail(recordId: string): Promise<MedicalRecordItem> {
  return await fetchApi<MedicalRecordItem>(`/api/v1/clinical/medical-records/${recordId}`);
}

export async function createClinicalAssessmentSession(payload: {
  assessment_type?: "MINI_CEX" | "CBD" | "DOPS";
  assessment_mode?: "AI_SIMULATION" | "HUMAN" | "HYBRID";
  learner_id: string;
  medical_record_id: string;
  rubric_id: string;
}): Promise<CASessionDetailResponse> {
  return await fetchApi<CASessionDetailResponse>("/api/v1/clinical-assessment-sessions", {
    method: "POST",
    body: JSON.stringify({
      assessment_type: payload.assessment_type || "MINI_CEX",
      assessment_mode: payload.assessment_mode || "AI_SIMULATION",
      learner_id: payload.learner_id,
      medical_record_id: payload.medical_record_id,
      rubric_id: payload.rubric_id,
    }),
  });
}

export const createMiniCexSession = createClinicalAssessmentSession;

export async function fetchSessionDetail(sessionId: string): Promise<CASessionDetailResponse> {
  return await fetchApi<CASessionDetailResponse>(`/api/v1/clinical-assessment-sessions/${sessionId}`);
}

export async function fetchSessionInteractions(sessionId: string): Promise<CAInteractionListResponse> {
  return await fetchApi<CAInteractionListResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/interactions?limit=100`
  );
}

export async function fetchSessionResult(sessionId: string): Promise<CAResultResponse> {
  return await fetchApi<CAResultResponse>(`/api/v1/clinical-assessment-sessions/${sessionId}/result`);
}

export async function startEncounter(
  sessionId: string,
  expectedVersion: number,
  clientRequestId: string
): Promise<ExecutionResponse> {
  return await fetchApi<ExecutionResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/start`,
    {
      method: "POST",
      body: JSON.stringify({
        expected_version: expectedVersion,
        client_request_id: clientRequestId,
      }),
    }
  );
}

export async function sendPatientMessage(
  sessionId: string,
  content: string,
  expectedVersion: number,
  clientRequestId: string
): Promise<ExecutionResponse> {
  return await fetchApi<ExecutionResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/patient-message`,
    {
      method: "POST",
      body: JSON.stringify({
        content,
        expected_version: expectedVersion,
        client_request_id: clientRequestId,
      }),
    }
  );
}

export async function submitPhysicalExam(
  sessionId: string,
  examination: string,
  expectedVersion: number,
  clientRequestId: string
): Promise<ExecutionResponse> {
  return await fetchApi<ExecutionResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/physical-exam`,
    {
      method: "POST",
      body: JSON.stringify({
        examination,
        expected_version: expectedVersion,
        client_request_id: clientRequestId,
      }),
    }
  );
}

export async function requestInvestigation(
  sessionId: string,
  investigationName: string,
  expectedVersion: number,
  clientRequestId: string
): Promise<ExecutionResponse> {
  return await fetchApi<ExecutionResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/investigation`,
    {
      method: "POST",
      body: JSON.stringify({
        investigation_name: investigationName,
        expected_version: expectedVersion,
        client_request_id: clientRequestId,
      }),
    }
  );
}

export async function submitCasePresentation(
  sessionId: string,
  content: string,
  expectedVersion: number,
  clientRequestId: string
): Promise<ExecutionResponse> {
  return await fetchApi<ExecutionResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/case-presentation`,
    {
      method: "POST",
      body: JSON.stringify({
        content,
        expected_version: expectedVersion,
        client_request_id: clientRequestId,
      }),
    }
  );
}

export async function generateFeedback(
  sessionId: string,
  expectedVersion: number,
  clientRequestId: string
): Promise<ExecutionResponse> {
  return await fetchApi<ExecutionResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/generate-feedback`,
    {
      method: "POST",
      body: JSON.stringify({
        expected_version: expectedVersion,
        client_request_id: clientRequestId,
      }),
    }
  );
}

export async function finishEncounter(
  sessionId: string,
  expectedVersion: number,
  clientRequestId: string
): Promise<CASessionDetailResponse> {
  return await fetchApi<CASessionDetailResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/finish-encounter`,
    {
      method: "POST",
      body: JSON.stringify({
        expected_version: expectedVersion,
        client_request_id: clientRequestId,
      }),
    }
  );
}

export async function submitSelfAssessment(
  sessionId: string,
  data: {
    performed_well?: string;
    needs_improvement?: string;
    missed_points?: string;
    would_change?: string;
    expected_version: number;
    session_expected_version: number;
  }
): Promise<CAResultResponse> {
  return await fetchApi<CAResultResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/self-assessment`,
    {
      method: "POST",
      body: JSON.stringify(data),
    }
  );
}

export async function submitActionPlan(
  sessionId: string,
  data: {
    accepted: boolean;
    expected_version: number;
    client_request_id: string;
    result_expected_version?: number;
    revised_action_plan?: string;
  }
): Promise<CASessionDetailResponse> {
  return await fetchApi<CASessionDetailResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/action-plan`,
    {
      method: "POST",
      body: JSON.stringify(data),
    }
  );
}

export async function submitReflection(
  sessionId: string,
  data: {
    lessons_learned?: string;
    performed_well?: string;
    needs_improvement?: string;
    expected_version: number;
    session_expected_version: number;
  }
): Promise<CAResultResponse> {
  return await fetchApi<CAResultResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/reflection`,
    {
      method: "POST",
      body: JSON.stringify(data),
    }
  );
}

export async function submitTeacherReview(
  sessionId: string,
  data: {
    comment: string;
    expected_version: number;
    session_expected_version: number;
  }
): Promise<CAResultResponse> {
  return await fetchApi<CAResultResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/teacher-review`,
    {
      method: "POST",
      body: JSON.stringify(data),
    }
  );
}

export async function saveMiniCexDraft(
  sessionId: string,
  payload: {
    key: "case_presentation" | "self_assessment" | "reflection";
    values: Record<string, string>;
    expected_revision: number;
  }
): Promise<MiniCEXDraftResponse> {
  return await fetchApi<MiniCEXDraftResponse>(
    `/api/v1/clinical-assessment-sessions/${sessionId}/mini-cex/draft`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export async function getExecutionDetail(executionId: string): Promise<ExecutionResponse> {
  return await fetchApi<ExecutionResponse>(`/api/v1/executions/${executionId}`);
}

export async function cancelExecution(executionId: string): Promise<ExecutionResponse> {
  return await fetchApi<ExecutionResponse>(`/api/v1/executions/${executionId}/cancel`, {
    method: "POST",
  });
}

export function streamExecutionEvents(
  executionId: string,
  callbacks: {
    onEvent?: (event: {
      type: string;
      content?: string;
      step?: string;
      source?: string;
      metadata?: Record<string, unknown>;
    }) => void;
    onDone?: () => void;
    onError?: (err: Error) => void;
  }
): () => void {
  const url = `${BASE_URL}/api/v1/executions/${executionId}/events`;
  const eventSource = new EventSource(url, { withCredentials: true });

  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (callbacks.onEvent) {
        callbacks.onEvent(data);
      }
      if (data.type === "done" || data.type === "result") {
        callbacks.onDone?.();
        eventSource.close();
      }
    } catch (err) {
      console.error("SSE parse error:", err);
    }
  };

  eventSource.onerror = (err) => {
    callbacks.onError?.(new Error("EventSource failed"));
    eventSource.close();
  };

  return () => {
    eventSource.close();
  };
}
