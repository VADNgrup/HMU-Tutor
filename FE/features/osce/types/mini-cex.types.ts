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

export interface CASessionDetailResponse {
  id: string;
  code: string;
  assessment_type: "MINI_CEX" | "CBD" | "DOPS";
  assessment_mode: "AI_SIMULATION" | "HUMAN" | "HYBRID";
  learner_id: string;
  medical_record_id: string;
  rubric_id: string;
  status: "DRAFT" | "IN_PROGRESS" | "PAUSED" | "AWAITING_REVIEW" | "COMPLETED" | "CANCELLED";
  phase:
    | "PREPARATION"
    | "CLINICAL_ENCOUNTER"
    | "CASE_PRESENTATION"
    | "SELF_ASSESSMENT"
    | "FEEDBACK"
    | "ACTION_PLAN"
    | "DOCUMENTATION"
    | "TEACHER_REVIEW"
    | "COMPLETED";
  step: string;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  version: number;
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
    | "REFLECTION"
    | "PATIENT_MESSAGE"
    | "SYSTEM_EVENT";
  content?: Record<string, unknown> | string | null;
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

export interface CriterionScoreItem {
  criterion_code: string;
  criterion_name: string;
  score_level: number;
  score_value: number;
  label: string;
  status: "NOT_EVALUATED" | "EVALUATED" | "FLAGGED";
  feedback?: string;
  observed_evidence?: string[];
}

export interface CAResultResponse {
  id: string;
  session_id: string;
  version?: number;
  status: string;
  criterion_scores?: CriterionScoreItem[];
  final_score?: number | null;
  learner_self_assessment?: {
    performed_well?: string;
    needs_improvement?: string;
    missed_points?: string;
    would_change?: string;
    submitted_at?: string;
  } | null;
  feedback?: {
    overall_comment?: string;
    strengths?: string[];
    areas_for_improvement?: string[];
  } | null;
  action_plan?: string | null;
  learner_reflection?: {
    lessons_learned?: string;
    performed_well?: string;
    needs_improvement?: string;
    submitted_at?: string;
  } | null;
  teacher_review?: {
    reviewer_id: string;
    comment?: string;
    reviewed_at: string;
  } | null;
}
