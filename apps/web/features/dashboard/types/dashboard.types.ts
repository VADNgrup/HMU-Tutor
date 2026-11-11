export interface CompetencyProgressItem {
  competency_id: string;
  competency_name?: string;
  current_level: number;
}

export interface LearningProfileResponse {
  id: string;
  user_id: string;
  user_info: {
    id: string;
    full_name: string;
    role: string;
  };
  framework_progress?: {
    framework_id?: string;
    competencies?: CompetencyProgressItem[];
  };
  created_at: string;
  updated_at?: string | null;
}

export interface LearningPathStepResponse {
  id: string;
  step_order: number;
  reason?: string | null;
  content?: {
    title?: string;
    description?: string;
    topic?: string;
    type?: string;
    [key: string]: unknown;
  } | null;
  created_at: string;
}

export interface ClassItem {
  id: string;
  name: string;
  academic_year?: string;
  is_active: boolean;
  specialty_code?: string;
  members_count?: number;
}

export interface ClassListResponse {
  classes: ClassItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface TheoryTestSession {
  id: string;
  test_id: string;
  test_snapshot?: {
    title: string;
    topic_code: string;
    topic_name: string;
    time_limit_seconds?: number | null;
  };
  mcq_score?: number | null;
  total_score?: number | null;
  mcq_max_score: number;
  total_max_score: number;
  status: string;
  grading_status: string;
  started_at: string;
  submitted_at?: string | null;
  graded_at?: string | null;
}

export interface SessionListResponse {
  items: TheoryTestSession[];
  total: number;
}
