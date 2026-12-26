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

export interface LearningPathUnlockedTopic {
  topic_code: string;
  topic_name: string;
  course_name?: string;
  course_code?: string;
  target_level?: number;
  status?: string;
}

export interface NextMilestoneDetail {
  topic_code: string;
  topic_name: string;
  course_name?: string;
  course_code?: string;
  target_level?: number;
  status?: string;
  rationale?: string;
  key_learning_points?: string[];
  upcoming_activities?: string[];
}

export interface LearningPathStepResponse {
  id: string;
  section?: "reinforcement" | "unassessed";
  step_order: number;
  reason?: string | null;
  content?: {
    weak_competency?: { competency_code: string; competency_name?: string | null; level: number | null };
    weak_topic?: { topic_code: string; topic_name?: string | null; level: number | null };
    topic_codes?: string[];
    prerequisites?: string[];
    why_reason?: string;
    next_step?: string;
    next_milestone?: NextMilestoneDetail;
    unlocked_topics?: LearningPathUnlockedTopic[];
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

export interface TopicCompetencyDetail {
  code: string;
  name: string;
}

export interface TopicActivityItem {
  id: string;
  code: string;
  title: string;
  type: "theory_test" | "mini_cex" | "cbd";
}

export interface TopicInCurriculum {
  code: string;
  name: string;
  description: string;
  status: string;
  competency_codes: string[];
  competencies?: TopicCompetencyDetail[];
  current_level: number | null;
  is_mastered: boolean;
  is_in_progress: boolean;
  is_locked?: boolean;
  prerequisite_codes?: string[];
  prerequisite_names?: string[];
  theory_tests?: TopicActivityItem[];
  minicex_cases?: TopicActivityItem[];
  cbd_cases?: TopicActivityItem[];
}

export interface CourseInCurriculum {
  code: string;
  name: string;
  round: number;
  topics: TopicInCurriculum[];
  completed_topics: number;
  total_topics: number;
  progress_percentage: number;
}

export interface AICurriculumAdvice {
  priority_order: string[];
  analysis_summary: string;
  semester_recommendations: Array<{
    stage_name: string;
    target_courses: string[];
    advice: string;
  }>;
  weak_areas_highlight: string[];
}

export interface CompetencyTreeNode {
  id: string;
  code: string;
  name: string;
  type: "framework" | "domain" | "competency" | "topic";
  competency_type?: "KNOWLEDGE" | "SKILL" | null;
  level?: number | null;
  topics_count?: number;
  theory_tests_count?: number;
  minicex_count?: number;
  cbd_count?: number;
  children: CompetencyTreeNode[];
}

export interface LongTermCurriculumPathResponse {
  curriculum_id: string;
  curriculum_code: string;
  curriculum_name: string;
  specialty_code: string;
  version: number;
  total_courses: number;
  total_topics: number;
  completed_topics: number;
  overall_progress_percentage: number;
  courses: CourseInCurriculum[];
  ai_advice?: AICurriculumAdvice | null;
  competency_tree?: CompetencyTreeNode | null;
}

export interface GraphRelationItem {
  source: string;
  relation: string;
  target: string;
  properties?: Record<string, any>;
}

export interface DatabaseChunkCitation {
  chunk_id: string;
  document_id?: string;
  document_title: string;
  section_title: string;
  page_number: number;
  source_url?: string;
  source_type?: string;
  wikipage_id?: string;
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
