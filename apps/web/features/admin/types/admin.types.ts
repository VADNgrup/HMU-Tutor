export type QuestionType = "MCQ" | "SA";
export type QuestionDifficulty = "EASY" | "MEDIUM" | "HARD";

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

export interface QuestionCompetencyRef {
  framework_id: string;
  framework_version: number;
  competency_code: string;
}

export interface QuestionIRT {
  model: "2pl" | "gpcm";
  a: number;
  b: number;
  eta: number;
  tau: number[];
  score_values: number[];
}

export interface AdminQuestionItem {
  id: string;
  code: string;
  difficulty: QuestionDifficulty;
  topic_codes?: string[];
  competency_refs?: QuestionCompetencyRef[];
  irt?: QuestionIRT | null;
  content: QuestionContent;
  status: ContentStatus;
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
  question_version?: number;
  question_snapshot?: QuestionContent;
  topic_codes?: string[];
  competency_refs?: QuestionCompetencyRef[];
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
  timing: { clinical_encounter_seconds: number; case_presentation_seconds: number; self_assessment_seconds: number };
  actions: CaseAction[];
  grading_reference: { key_findings: string[]; differential_diagnoses: string[]; red_flags: string[]; management_principles: string[] };
  criterias: CaseCriterion[];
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
  timing: { case_discussion_seconds: number; self_assessment_seconds: number };
  advance_policy: { min_questions_per_criterion: number; max_questions_per_criterion: number; max_total_questions: number };
  criterias: CaseCriterion[];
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

export interface MedicalInvestigation {
  action_code?: string | null;
  qualifiers: Record<string, string>;
  name: string;
  image_url?: string | null;
  result: string;
  interpretation?: string | null;
  available_on_request: boolean;
}

export interface MedicalRecordContent {
  title: string;
  specialty: string;
  is_active: boolean;
  patient_info: { display_name: string; age: number; sex: string; occupation?: string | null; general_description?: string | null; time_admission?: string | null };
  hpi: { chief_complaint: string; present_illness: string; past_medical_history?: string | null; medication_history?: string | null; allergy_history?: string | null; family_history?: string | null; social_history?: string | null; concerns: string[]; expectations: string[] };
  clinical_examination: {
    subjective_symptoms: string[];
    constitutional_symptoms: string[];
    objective_finding: {
      vital_signs: { measurements: Array<{ action_code: string; name: string; value: number | string; unit?: string | null; context?: string | null; qualifiers: Record<string, string>; critical: boolean }> } | null;
      physical_examination: Array<{ action_code?: string | null; qualifiers: Record<string, string>; system: string; examination: string; finding: string; critical: boolean }>;
      investigations: MedicalInvestigation[];
    };
  };
  diagnosis: string[];
  prognosis?: string | null;
  clinical_course: Array<{ timestamp: string; clinical_finding: string; investigations: MedicalInvestigation[]; treatment?: string | null; outcome?: string | null }>;
  case_summary: { summary_text: string; syndromes: Array<{ name: string; symptoms: string[] }> } | null;
}

export interface MedicalRecordSummary {
  id: string;
  code: string;
  version: string;
  title: string;
  specialty: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string | null;
}

export interface MedicalRecordItem extends MedicalRecordContent, MedicalRecordSummary {}
export type MedicalRecordPayload = MedicalRecordContent & { code: string; version: string };

export interface CasePerformanceLevel { level: number; label: string; descriptor: string }
export interface CaseAction {
  action_code: string;
  type: "PHYSICAL_EXAM" | "VITAL_SIGN" | "INVESTIGATION";
  name: string;
  aliases: string[];
  description: string;
  applicability: string | null;
  qualifiers: Record<string, string[]>;
}
export interface CaseCriterion {
  criterion_code: string;
  name: string;
  description: string;
  is_global?: boolean;
  levels: CasePerformanceLevel[];
  topic_codes: string[];
  competency_refs: QuestionCompetencyRef[];
  irt: QuestionIRT | null;
  observations?: Array<{ code: string; description: string; weight: number; required_in_presentation: boolean; levels: CasePerformanceLevel[] }> | null;
  questions?: Array<{ code: string; prompt: string; difficulty_level: string; reference_answer: string; answer_points: Array<{ description: string; accepted_answer: string[]; weight: number }> }> | null;
}
export interface CaseRubricItem { id: string; code: string; version: string; name: string; assessment_type: "MINI_CEX" | "CBD" | "DOPS"; status: ContentStatus; criterias: CaseCriterion[] }
export type CaseCriterionPayload = Pick<CaseCriterion, "criterion_code" | "description" | "topic_codes" | "competency_refs" | "irt" | "observations" | "questions">;
export interface CaseConfigPayload {
  code: string;
  version: number;
  title: string;
  medical_record_id: string;
  medical_record_version: string;
  rubric_id: string;
  rubric_version: string;
  criterias: CaseCriterionPayload[];
  difficulty_level?: string;
  timing: Partial<CaseMiniCEXConfigItem["timing"] & CaseCBDConfigItem["timing"]>;
  actions?: CaseAction[];
  grading_reference?: CaseMiniCEXConfigItem["grading_reference"];
  mode?: "basic" | "advance";
  advance_policy?: CaseCBDConfigItem["advance_policy"];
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
  k?: number;
  min_evidence?: number;
  q?: number;
  max_sd?: number;
}

export type CompetencyType = "SKILL" | "KNOWLEDGE";

export interface TrainingTreeNode {
  competency_type?: CompetencyType;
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
  status: ContentStatus;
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
