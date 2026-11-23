export interface TheoryTestItem {
  id: string;
  code: string;
  title: string;
  topic_code: string;
  topic_name: string;
  questions_count: number;
  total_max_score: number;
  time_limit_seconds?: number | null;
  is_active: boolean;
}

export interface TheoryTestListResponse {
  items: TheoryTestItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface MCQOption {
  key: string;
  text: string;
}

export interface SessionQuestionItem {
  difficulty: "EASY" | "MEDIUM" | "HARD";
  selection_topic_code?: string | null;
  item_id: string;
  question_id: string;
  question_seq: number;
  type: "MCQ" | "SA";
  stem: string;
  image_url?: string | null;
  options?: MCQOption[] | null;
  max_score: number;
  user_answer?: {
    mcq_selected?: string | null;
    sa_text?: string | null;
  } | null;
  answered_at?: string | null;
  score?: number | null;
  level?: number | null;
  similarity?: number | null;
}

export interface SessionDetailResponse {
  id: string;
  test_id: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "EXPIRED" | "CANCELLED";
  grading_status: "PENDING" | "GRADED";
  mcq_score?: number | null;
  mcq_max_score: number;
  total_max_score: number;
  total_score?: number | null;
  started_at: string;
  expires_at?: string | null;
  submitted_at?: string | null;
  items: SessionQuestionItem[];
  version: number;
}

export interface AdaptiveSessionResponse {
  id: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "EXPIRED" | "CANCELLED";
  items: SessionQuestionItem[];
  mcq_score: number | null;
  mcq_max_score: number;
  started_at: string;
  submitted_at?: string | null;
  graded_at?: string | null;
  version: number;
  topic_codes: string[];
  max_questions: number;
  initial_difficulty: "EASY" | "MEDIUM" | "HARD";
  answered_count: number;
}

export interface AdaptiveStartPayload {
  topic_codes: string[];
  max_questions: number;
  initial_difficulty?: "EASY" | "MEDIUM" | "HARD";
}

export interface AdaptiveAnswerPayload {
  expected_version: number;
  item_id: string;
  mcq_selected: string;
}

export interface KnowledgeTopicOption {
  code: string;
  name: string;
  specialty_code?: string;
}
