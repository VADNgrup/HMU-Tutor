export type QuestionType = "MCQ" | "SA";

export interface MCQOption {
  key: string;
  text: string;
}

export interface QuestionContent {
  type: QuestionType;
  stem: string;
  options?: MCQOption[] | null;
  correct_key?: string | null;
  rubric_guide?: string | null;
}

export interface AdminQuestionItem {
  id: string;
  code: string;
  content: QuestionContent;
  is_active: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface AdminQuestionListResponse {
  items: AdminQuestionItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface AdminTestQuestionItem {
  question_id: string;
  max_score: number;
}

export interface AdminTestItem {
  id: string;
  code: string;
  title: string;
  topic_code: string;
  topic_name: string;
  questions: AdminTestQuestionItem[];
  time_limit_seconds?: number | null;
  is_active: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface AdminTestListResponse {
  items: AdminTestItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface AdminUserItem {
  id: string;
  email: string;
  full_name: string;
  role: "SYSTEM_ADMIN" | "TEACHER" | "RESIDENT" | "STUDENT";
  is_active: boolean;
  specialty_code?: string | null;
  student_id?: string | null;
  avatar_url?: string | null;
  created_at?: string;
}

export interface AdminClassItem {
  id: string;
  name: string;
  academic_year?: string;
  is_active: boolean;
  specialty_code?: string;
  members_count?: number;
  members?: Array<{
    user_id: string;
    role: string;
    joined_at: string;
  }>;
}

export interface AdminClassListResponse {
  classes: AdminClassItem[];
  total: number;
  offset: number;
  limit: number;
}
