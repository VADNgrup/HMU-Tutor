export interface UserInfo {
  id: string;
  full_name: string;
  role: string;
}

export interface LearningProfileResponse {
  id: string;
  user_id: string;
  user_info: UserInfo;
  specialty_code?: string | null;
  framework_progress: import("@/features/dashboard/types/dashboard.types").FrameworkProgress[];
  created_at: string;
  updated_at?: string | null;
}

export interface LearningPathReadingMaterial {
  id: string;
  title: string;
  category: string;
  publisher?: string;
  raw_file_name?: string;
}

export interface LearningPathStepResponse {
  id: string;
  step_order: number;
  reason?: string | null;
  content?: {
    weak_competency?: { framework_id: string; framework_version: number; competency_code: string; competency_name?: string | null; level: number | null };
    weak_topic?: { topic_code: string; topic_name?: string | null; level: number | null };
    topic_codes?: string[];
    prerequisites?: string[];
    why_reason?: string;
    next_step?: string;
    reading_materials?: LearningPathReadingMaterial[];
    theory_tests?: LearningPathActivity[];
    assessments?: LearningPathActivity[];
    title?: string;
    topic?: string;
    description?: string;
    focus_areas?: string[];
    recommended_reading?: string[];
  } | null;
  created_at: string;
}

export interface LearningPathActivity {
  id: string;
  code: string;
  title: string;
  version: number | string;
  type: "theory_test" | "mini_cex" | "cbd";
}

export interface GraphRelationItem {
  source: string;
  relation: string;
  target: string;
  properties?: Record<string, any>;
}

export interface DatabaseChunkCitation {
  chunk_id: string;
  document_title: string;
  section_title: string;
  page_number: number;
  content: string;
  score: number;
}

export interface WebCitationItem {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

export interface MCPToolCallResult {
  jsonrpc: string;
  id: number;
  result?: Record<string, any>;
  error?: {
    code: number;
    message: string;
  };
}

export interface MultiAgentConsultRequest {
  session_id?: string;
  user_id?: string;
  question: string;
  context?: Record<string, any>;
  mode?: "fast" | "reasoning";
  stream?: boolean;
}

export interface MultiAgentConsultResponse {
  session_id: string;
  question: string;
  moderation: {
    allowed: boolean;
    reason: string;
    flagged_terms?: string[];
  };
  graph_relations?: GraphRelationItem[];
  database_chunks?: DatabaseChunkCitation[];
  web_sources?: WebCitationItem[];
  third_party_mcp?: MCPToolCallResult;
  advisor_analysis: string;
  timestamp: string;
}

export interface ChatSessionResponse {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface StoredChatMessage {
  id: string;
  session_id: string;
  user_id: string;
  sender: "user" | "ai";
  text: string;
  graph_relations?: GraphRelationItem[];
  database_chunks?: DatabaseChunkCitation[];
  mcp_findings?: any;
  created_at: string;
}

export interface SessionMessageListResponse {
  session_id: string;
  messages: StoredChatMessage[];
  count: number;
}
