export interface IRTEstimate {
  theta?: number | null;
  sd?: number | null;
  evidence_count?: number;
  milestone_probabilities?: number[];
  status?: "uncalibrated" | "insufficient_evidence" | "insufficient_precision" | "below_first_milestone" | "estimated";
}

export interface CompetencyTopicProgress {
  topic_code: string;
  level?: number | null;
  estimate?: IRTEstimate;
}

export interface CompetencyProgress {
  competency_name?: string | null;
  competency_code: string;
  level?: number | null;
  estimate?: IRTEstimate;
  topic_progress?: CompetencyTopicProgress[];
}

export interface DomainCompetencyProgress {
  domain_name?: string | null;
  domain_code: string;
  level?: number | null;
  estimate?: IRTEstimate;
  competencies?: CompetencyProgress[];
}

export interface FrameworkProgress {
  framework_name?: string | null;
  framework_code?: string | null;
  framework_id: string;
  framework_version: number;
  domain_competencies?: DomainCompetencyProgress[];
  competencies?: CompetencyProgressItem[];
}

export interface CompetencyProgressItem {
  competency_id: string;
  competency_name?: string;
  current_level: number;
}

export interface LearningProfileResponse {
  id: string;
  user_id: string;
  specialty_code?: string | null;
  user_info: {
    id: string;
    full_name: string;
    role: string;
  };
  framework_progress?: FrameworkProgress[] | {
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
