export interface UserInfo {
  id: string;
  full_name: string;
  role: string;
}

export interface LearningProfileResponse {
  id: string;
  user_id: string;
  user_info: UserInfo;
  created_at: string;
  updated_at?: string | null;
}

export type StepStatus = "PENDING" | "IN_PROGRESS" | "MASTERED";

export interface LearningPathStepResponse {
  id: string;
  step_order: number;
  status: StepStatus;
  reason?: string | null;
  content?: {
    title?: string;
    topic?: string;
    description?: string;
    focus_areas?: string[];
    recommended_reading?: string[];
  } | null;
  created_at: string;
}

export interface ChatConversationSummary {
  id: string;
  user_id: string;
  title: string;
  status: "active" | "archived" | "deleted" | "ACTIVE" | "ARCHIVED" | "DELETED";
  conversation_summary?: string | null;
  message_count: number;
  generation: number;
  last_message_preview?: string | null;
  last_message_at?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface ChatConversationListResponse {
  items: ChatConversationSummary[];
  total: number;
  offset: number;
  limit: number;
}

export interface ChatMessageItem {
  id: string;
  conversation_id: string;
  user_id: string;
  generation: number;
  sequence: number;
  role: "user" | "assistant" | "system" | "USER" | "ASSISTANT" | "SYSTEM";
  message_type: "text" | "voice" | "image" | "action" | "TEXT";
  status: "pending" | "processing" | "completed" | "failed" | "cancelled" | "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELLED";
  content: string;
  client_message_id?: string | null;
  created_at: string;
  completed_at?: string | null;
}

export interface ChatMessageListResponse {
  items: ChatMessageItem[];
  total: number;
  offset: number;
  limit: number;
  next_sequence?: number | null;
}

export interface ChatTurnAcceptedResponse {
  conversation_id: string;
  execution_id: string;
  user_message_id: string;
  assistant_message_id: string;
  generation: number;
  status: string;
}
