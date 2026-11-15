export type QuestionType = "MCQ" | "SA";

export interface MCQOption {
  key: string;
  text: string;
}

export interface QuestionContent {
  type: QuestionType;
  stem: string;
  image_url?: string | null;
  explanation?: string | null;
  mcq_content?: {
    options: MCQOption[];
    correct_key: string;
  } | null;
  sa_content?: {
    reference_answer?: string | null;
    answer_points?: Array<{
      description: string;
      accepted_answer: string[];
      weight: number;
    }>;
  } | null;
  options?: MCQOption[] | null;
  correct_key?: string | null;
  rubric_guide?: string | null;
  reference_answer?: string | null;
  answer_points?: Array<{
    description: string;
    accepted_answer: string[];
    weight: number;
  }> | null;
}

export interface AdminQuestionItem {
  id: string;
  code: string;
  topic_codes?: string[];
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

export type ClinicalCaseConfigStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface CaseMiniCEXConfigItem {
  id: string;
  code: string;
  title: string;
  version: number;
  status: ClinicalCaseConfigStatus;
  difficulty_level: string;
  topic_codes: string[];
  medical_record_id: string;
  medical_record_version: string;
  rubric_id: string;
  rubric_version: string;
  is_used: boolean;
  observations: Array<{
    code: string;
    description: string;
    topic_codes: string[];
  }>;
  created_at: string;
  updated_at?: string | null;
}

export interface CaseCBDConfigItem {
  id: string;
  code: string;
  title: string;
  version: number;
  status: ClinicalCaseConfigStatus;
  mode: "basic" | "advance";
  topic_codes: string[];
  medical_record_id: string;
  medical_record_version: string;
  rubric_id: string;
  rubric_version: string;
  is_used: boolean;
  questions: Array<{
    code: string;
    prompt: string;
    difficulty_level: string;
    criterion_code: string;
    reference_answer?: string;
  }>;
  created_at: string;
  updated_at?: string | null;
}

export interface CaseConfigListResponse<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}

export interface ClassPathAggregateResponse {
  class_id: string;
  total_residents: number;
  profiles_with_paths: Array<{
    profile: {
      id: string;
      user_id: string;
      specialty_code?: string | null;
      user_info: {
        id: string;
        full_name: string;
        role: string;
      };
    };
    current_path: Array<{
      id: string;
      step_order: number;
      content?: {
        weak_competency?: {
          competency_code: string;
          level?: number | null;
        };
        weak_topic?: {
          topic_code: string;
          level?: number | null;
        };
        theory_tests?: Array<{
          id: string;
          code: string;
          title: string;
        }>;
        assessments?: Array<{
          id: string;
          code: string;
          title: string;
          type: "mini_cex" | "cbd";
        }>;
      };
    }>;
  }>;
}

export type ContentStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface IRTNodeConfig {
  loading?: number;
  mean?: number;
  sd?: number;
  cutpoints?: number[];
}

export interface IRTPolicyConfig {
  model_version: string;
  k?: number;
  min_evidence?: number;
  q?: number;
  max_sd?: number;
}

export interface TrainingTreeNode {
  kind: "framework" | "domain" | "competency" | "topic";
  document_id: string;
  code: string;
  name: string;
  version?: number;
  updated_at?: string | null;
  status?: ContentStatus;
  irt?: IRTNodeConfig | IRTPolicyConfig | null;
  children?: TrainingTreeNode[];
  competency_ref?: {
    framework_id: string;
    framework_version: number;
    competency_code: string;
  };
}

export interface CompetencyFrameworkSummary {
  id: string;
  code: string;
  name: string;
  version: number;
  major_specialty: string;
  status?: ContentStatus;
  is_active: boolean;
}

export interface UpdateIRTConfigRequest {
  node_code?: string | null;
  irt: IRTNodeConfig | IRTPolicyConfig | null;
  competency_ref?: {
    framework_id: string;
    framework_version: number;
    competency_code: string;
  } | null;
}
