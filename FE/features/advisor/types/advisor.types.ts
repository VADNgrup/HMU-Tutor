export interface UserInfo {
  id: string;
  full_name: string;
  role: string;
}

export interface LearningProfileResponse {
  id: string;
  user_id: string;
  user_info: UserInfo;
  created_at: string;
  updated_at?: string | null;
}

export type StepStatus = "PENDING" | "IN_PROGRESS" | "MASTERED";

export interface LearningPathStepResponse {
  id: string;
  step_order: number;
  status: StepStatus;
  reason?: string | null;
  content?: {
    title?: string;
    topic?: string;
    description?: string;
    focus_areas?: string[];
    recommended_reading?: string[];
  } | null;
  created_at: string;
}
