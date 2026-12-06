export interface SlideElement {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  content: string;
  style?: Record<string, unknown>;
}

export interface QuizOption {
  key: string;
  text: string;
}

export interface SceneQuiz {
  question: string;
  options: QuizOption[];
  correct_key: string;
  explanation: string;
}

export interface SceneAction {
  type: "speech" | "spotlight" | "quiz_pause" | string;
  target_element_id?: string | null;
  speaker?: string;
  text?: string;
  quiz?: SceneQuiz | null;
}

export interface InteractiveControl {
  id: string;
  label: string;
  type: "slider" | "select" | "checkbox" | string;
  min?: number;
  max?: number;
  step?: number;
  default?: number | string | boolean;
  unit?: string;
  options?: Array<{ value: string; label: string }>;
}

export interface InteractiveOutcome {
  severity: "mild" | "moderate" | "severe" | string;
  badge: string;
  diagnosis: string;
  treatment: string;
  warning?: string;
}

export interface InteractiveRule extends InteractiveOutcome {
  when: Record<string, Record<string, number | string | boolean>>;
}

export interface InteractiveSpec {
  case_brief: string;
  controls: InteractiveControl[];
  rules: InteractiveRule[];
  default_outcome: InteractiveOutcome;
}

export interface LectureScene {
  scene_id: string;
  scene_type?: "slide" | "interactive" | string;
  title: string;
  subtitle?: string | null;
  background?: string;
  interactive_html?: string | null;
  interactive_spec?: InteractiveSpec | null;
  elements: SlideElement[];
  actions: SceneAction[];
}

export interface InteractiveLecture {
  id: string;
  topic_code: string;
  topic_name: string;
  title: string;
  summary: string;
  duration_minutes: number;
  source_type: string;
  source_refs: string[];
  scenes: LectureScene[];
}

const LECTURE_API_URL =
  process.env.NEXT_PUBLIC_LECTURE_API_URL || "http://localhost:8004";

export async function generateOrFetchLecture(params: {
  topic_code: string;
  topic_name: string;
  weak_reason?: string;
  force_regenerate?: boolean;
}): Promise<InteractiveLecture> {
  const res = await fetch(`${LECTURE_API_URL}/api/v1/lectures/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(`Không thể tải bài giảng tương tác (${res.status})`);
  }
  return await res.json();
}

export async function updateLectureScenes(
  lectureId: string,
  scenes: LectureScene[]
): Promise<InteractiveLecture> {
  const res = await fetch(`${LECTURE_API_URL}/api/v1/lectures/${lectureId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scenes }),
  });
  if (!res.ok) {
    throw new Error(`Không thể lưu thay đổi bài giảng (${res.status})`);
  }
  return await res.json();
}

export async function regenerateLectureScene(params: {
  lectureId: string;
  sceneId: string;
  feedback: string;
}): Promise<InteractiveLecture> {
  const res = await fetch(
    `${LECTURE_API_URL}/api/v1/lectures/${params.lectureId}/scenes/${params.sceneId}/regenerate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedback: params.feedback }),
    }
  );
  if (!res.ok) {
    throw new Error(`Không thể tạo lại slide (${res.status})`);
  }
  return await res.json();
}

export async function askInLecture(params: {
  lectureId: string;
  sceneId: string;
  question: string;
  history?: Array<{ role: string; content: string }>;
}): Promise<{ answer: string; speaker: string }> {
  const res = await fetch(
    `${LECTURE_API_URL}/api/v1/lectures/${params.lectureId}/ask`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scene_id: params.sceneId,
        question: params.question,
        history: params.history || [],
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`Không thể gửi câu hỏi (${res.status})`);
  }
  return await res.json();
}
