import { fetchApi } from "@/lib/api-client";
import {
  LearningProfileResponse,
  LearningPathStepResponse,
  ChatConversationSummary,
  ChatConversationListResponse,
  ChatMessageListResponse,
  ChatTurnAcceptedResponse,
} from "../types/advisor.types";
import { TheoryTestSession } from "@/features/dashboard/types/dashboard.types";

export interface SessionListResponse {
  items: TheoryTestSession[];
  total: number;
  offset: number;
  limit: number;
}

export async function fetchMyLearningProfile(): Promise<LearningProfileResponse> {
  return await fetchApi<LearningProfileResponse>("/api/v1/learning-profiles/me");
}

export async function fetchMyLearningPath(): Promise<LearningPathStepResponse[]> {
  return await fetchApi<LearningPathStepResponse[]>("/api/v1/learning-paths/me");
}

export async function fetchMyTheorySessions(): Promise<SessionListResponse> {
  return await fetchApi<SessionListResponse>("/api/v1/me/theory-test-sessions?limit=50");
}

export async function createConversation(title?: string): Promise<ChatConversationSummary> {
  return await fetchApi<ChatConversationSummary>("/api/v1/tutor/conversations", {
    method: "POST",
    body: JSON.stringify({ title: title || "Tư vấn lâm sàng" }),
  });
}

export async function listConversations(limit = 20): Promise<ChatConversationListResponse> {
  return await fetchApi<ChatConversationListResponse>(
    `/api/v1/tutor/conversations?limit=${limit}`
  );
}

export async function listMessages(conversationId: string, limit = 50): Promise<ChatMessageListResponse> {
  return await fetchApi<ChatMessageListResponse>(
    `/api/v1/tutor/conversations/${conversationId}/messages?limit=${limit}`
  );
}

export async function sendChatMessage(
  conversationId: string,
  content: string,
  clientMessageId: string
): Promise<ChatTurnAcceptedResponse> {
  return await fetchApi<ChatTurnAcceptedResponse>(
    `/api/v1/tutor/conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify({
        content,
        client_message_id: clientMessageId,
        message_type: "text",
      }),
    }
  );
}
