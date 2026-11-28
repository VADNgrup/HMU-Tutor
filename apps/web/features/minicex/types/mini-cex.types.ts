export interface MedicalRecordItem {
  id: string;
  code: string;
  title: string;
  specialty: string;
  difficulty_level: string;
  patient_info?: {
    display_name?: string;
    age?: number;
    sex?: string;
    occupation?: string;
    general_description?: string;
  };
  hpi?: {
    chief_complaint?: string;
    present_illness?: string;
  };
  diagnosis?: string[];
  created_at: string;
}

export interface MedicalRecordListResponse {
  items: MedicalRecordItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface CaseConfigItem {
  id: string;
  code: string;
  title: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  medical_record_id: string;
  mode?: "basic" | "advance";
  created_at: string;
}

export interface CaseConfigListResponse {
  items: CaseConfigItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface MiniCEXTimingPolicy {
  clinical_encounter_seconds: number;
  case_presentation_seconds: number;
  self_assessment_seconds: number;
}

export interface MiniCEXDrafts {
  case_presentation?: Record<string, string>;
  self_assessment?: Record<string, string>;
  case_discussion?: Record<string, string>;
}

export interface MiniCEXDraftResponse {
  revision: number;
  saved_at: string;
}

export interface CASessionDetailResponse {
  id: string;
  code: string;
  assessment_type: "MINI_CEX" | "CBD" | "DOPS";
  assessment_mode: "AI_SIMULATION" | "HUMAN" | "HYBRID";
  learner_id: string;
  medical_record_id: string;
  status: "DRAFT" | "IN_PROGRESS" | "PAUSED" | "AWAITING_REVIEW" | "COMPLETED" | "CANCELLED";
  phase:
    | "PREPARATION"
    | "CLINICAL_ENCOUNTER"
    | "CASE_PRESENTATION"
    | "CASE_DISCUSSION"
    | "SELF_ASSESSMENT"
    | "FEEDBACK"
    | "ACTION_PLAN"
    | "DOCUMENTATION"
    | "COMPLETED";
  step: string;
  current_question_index?: number;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  version: number;
  server_now?: string;
  timing_policy?: MiniCEXTimingPolicy | null;
  phase_expires_at?: string | null;
  phase_outcomes?: Partial<Record<CASessionDetailResponse["phase"], "SUBMITTED" | "TIMED_OUT">>;
  drafts?: MiniCEXDrafts;
  draft_revision?: number;
}

export interface CAInteractionItem {
  id: string;
  session_id: string;
  sequence_number: number;
  phase: string;
  source_type?: "LEARNER" | "AI_PATIENT" | "AI_ASSESSOR" | "TEACHER" | "SYSTEM";
  actor?: "LEARNER" | "PATIENT" | "ASSESSOR" | "SYSTEM" | "AI_PATIENT" | "AI_ASSESSOR";
  interaction_type:
    | "MESSAGE"
    | "CLINICAL_ACTION"
    | "PHYSICAL_EXAM"
    | "INVESTIGATION"
    | "CASE_PRESENTATION"
    | "REASONING_ANSWER"
    | "SELF_ASSESSMENT"
    | "FEEDBACK"
    | "ACTION_PLAN"
    | "LEARNER_FEEDBACK"
    | "PATIENT_MESSAGE"
    | "SYSTEM_EVENT";
  content?: Record<string, unknown> | string | null;
  image_urls?: string[];
  created_at: string;
}

export interface CAInteractionListResponse {
  items: CAInteractionItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface ExecutionResponse {
  execution_id: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  action: string;
  result?: Record<string, unknown> | null;
  error?: string | null;
}

export interface CAResultResponse {
  competency_scores?: { code: string; competency_code: string; competency_name: string; topic_code?: string | null; status: string; level?: number | null; comment?: string | null }[];
  id: string;
  session_id: string;
  version?: number;
  status: string;
  assessment_type: "MINI_CEX" | "CBD" | "DOPS";
  cbd_form?: { title: string; sections: { code: string; label: string; status: string; level: number | null; comment: string | null }[]; ratings: { level: number; label: string }[] } | null;
  minicex_form?: CAResultResponse["cbd_form"];
  learner_self_assessment?: {
    performed_well?: string;
    needs_improvement?: string;
    submitted_at?: string;
  } | null;
  feedback?: {
    overall_comment?: string;
    strengths?: string[];
    areas_for_improvement?: string[];
  } | null;
  action_plan?: string | null;
  learnerfeedback?: {
    comment: string;
    time: string;
  } | null;
  finalized_at?: string | null;
}

export interface CBDQuestionData {
  code: string;
  prompt: string;
  difficulty_level: string;
  index: number;
  total: number | null;
}

export interface CBDCaseStateResponse {
  session: CASessionDetailResponse;
  case: {
    patient_info: {
      display_name?: string;
      age?: number;
      sex?: string;
      occupation?: string;
      general_description?: string;
    };
    hpi: {
      chief_complaint?: string;
      present_illness?: string;
    };
    clinical_examination: Record<string, any>;
  };
  question?: CBDQuestionData | null;
}
