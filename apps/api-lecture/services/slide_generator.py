import asyncio
import json
import re
from typing import Any, Dict, List, Optional
import httpx
from core.config import settings
from models.lecture import (
    InteractiveLecture,
    LectureScene,
    QuizOption,
    SceneAction,
    SceneQuiz,
    SlideElement,
)

OUTLINE_SYSTEM_PROMPT = """Bạn là Giảng viên Y khoa Trường Đại học Y Hà Nội thiết kế dàn ý bài giảng tương tác.
Hãy lập dàn ý sư phạm gồm đúng 4 cảnh (scenes) cho chủ đề y khoa được cung cấp:
- Cảnh 1 (scene_type: "slide"): Tổng quan, cơ chế bệnh sinh & các lỗi chẩn đoán thường gặp nhất (dựa trên danh sách các câu hỏi trắc nghiệm/tình huống nhiều sinh viên làm sai được cung cấp trong tài liệu nguồn).
- Cảnh 2 (scene_type: "slide", include_quiz: true): Biện luận lâm sàng, phân tích kỹ nguyên nhân vì sao sinh viên hay nhầm lẫn & có câu hỏi trắc nghiệm kiểm tra nhanh (lấy trực tiếp từ các câu hỏi hay làm sai).
- Cảnh 3 (scene_type: "interactive"): Trạm thực hành tương tác mô phỏng lâm sàng (VD: công cụ kéo thanh trượt tính chỉ số/phân nhóm/chọn phác đồ hoặc cây quyết định xử trí).
- Cảnh 4 (scene_type: "slide", include_quiz: true): Phác đồ điều trị, quản lý lâu dài, câu hỏi tổng kết và danh mục tài liệu y khoa / giáo trình tham khảo chính thống của Bộ môn.

Trả về DUY NHẤT một JSON object hợp lệ:
{
  "title": "Tiêu đề bài giảng",
  "summary": "Tóm tắt mục tiêu bài học trong 1-2 câu",
  "duration_minutes": 10,
  "outlines": [
    {
      "scene_id": "scene_1",
      "scene_type": "slide",
      "title": "Tên cảnh 1",
      "subtitle": "Phụ đề ngắn",
      "objective": "Mục tiêu sư phạm của cảnh này",
      "key_points": ["Ý cốt lõi 1", "Ý cốt lõi 2", "Ý cốt lõi 3"],
      "include_quiz": false
    }
  ]
}
Yêu cầu: cảnh 3 bắt buộc có "scene_type": "interactive"; cảnh 2 và cảnh 4 đặt "include_quiz": true."""

SCENE_SYSTEM_PROMPT = """Bạn là Chuyên gia thiết kế bài giảng trình chiếu Y khoa (tỉ lệ 16:9, hệ tọa độ phần trăm 0..100 cho x, y, w, h) của Trường Đại học Y Hà Nội.
Dựa trên dàn ý cảnh và tài liệu y khoa, hãy thiết kế 1 slide trình chiếu 16:9 trực quan, đẹp mắt, cân đối (tông Trắng + Xanh navy #0A3268 + Xanh nhạt #EFF6FF) kèm kịch bản thuyết minh tương tác.

Quy tắc thiết kế bố cục 16:9 (x, y, w, h tính theo % từ 0 đến 100, KHÔNG để các khối đè lên nhau):
- Khung trên cùng (y: 4..20):
  - 1 element "badge" nhỏ ở góc trên trái (x: 4, y: 5, w: 32, h: 6) ghi phân mục ngắn (VD: "CHẨN ĐOÁN LÂM SÀNG").
  - 1 element "heading" tiêu đề chính (x: 4, y: 12, w: 92, h: 10).
- Vùng nội dung chính (y: 25..92): Chọn 1 trong các bố cục đa dạng theo nội dung:
  - Bố cục 2 cột: 2 "card" cạnh nhau (x: 4, w: 44 và x: 52, w: 44, y: 26, h: 64).
  - Bố cục 3 cột: 3 "card" cạnh nhau (x: 4, 36, 68; w: 28; y: 26; h: 64).
  - Bố cục 2 cột + 1 callout dưới: 2 "card" trên (y: 26, h: 42) + 1 "callout" nhấn mạnh ở dưới (x: 4, y: 72, w: 92, h: 20).
  - Bố cục Bảng so sánh ("table"): 1 element "table" (x: 4, y: 26, w: 92, h: 64) có style.headers (mảng tên cột) và style.rows (mảng các hàng).
  - Bố cục Biểu đồ trực quan ("chart") + Thẻ phân tích ("card"): 1 element "chart" bên trái (x: 4, y: 26, w: 50, h: 64) có style.chart_type ("bar" | "line" | "pie"), style.title, style.labels (mảng nhãn ngắn), style.values (mảng số thực), style.unit (VD: "%", "mmHg") + 1 "card" bên phải (x: 57, y: 26, w: 39, h: 64). Khuyến khích dùng biểu đồ khi trình bày số liệu dịch tễ, phân độ hoặc chỉ số lâm sàng.
- Mỗi element "card" hoặc "callout" dùng style.title cho tiêu đề thẻ, style.number (VD: "01", "02", "03") để đánh số nổi bật, và content là các gạch đầu dòng ngắn gọn (tối đa 3-4 ý, mỗi ý <= 18 từ để không tràn khung 16:9).
- Lời giảng (speech / spotlight) đi thẳng vào phân tích chuyên môn y khoa, TUYỆT ĐỐI KHÔNG lặp lại câu chào hỏi ("Chào các bạn", "Hôm nay chúng ta...").
- Chuỗi actions gồm:
  1. "speech" (dẫn nhập ngắn gọn 1-2 câu).
  2. Các action "spotlight" rọi sáng lần lượt từng target_element_id quan trọng (card / callout / table) kèm phân tích lâm sàng sâu.
  3. Nếu include_quiz = true, kết thúc bằng 1 action "quiz_pause" có 4 đáp án A, B, C, D và giải thích chuẩn y khoa.

Cấu trúc JSON:
{
  "scene_id": "scene_1",
  "title": "Tên cảnh",
  "subtitle": "Phụ đề ngắn",
  "background": "#FFFFFF",
  "elements": [
    {
      "id": "el_badge",
      "type": "badge",
      "x": 4, "y": 5, "w": 32, "h": 6,
      "content": "TỔNG QUAN BỆNH HỌC",
      "style": {"bg": "#EFF6FF", "color": "#0A3268"}
    },
    {
      "id": "el_title",
      "type": "heading",
      "x": 4, "y": 12, "w": 92, "h": 11,
      "content": "Tiêu đề chính của slide",
      "style": {"color": "#0A3268"}
    },
    {
      "id": "el_1",
      "type": "card",
      "x": 4, "y": 26, "w": 44, "h": 64,
      "content": "- Ý cốt lõi 1\\n- Ý cốt lõi 2\\n- Ý cốt lõi 3",
      "style": {"number": "01", "title": "Tiêu đề khối 1", "accent": "#0A3268"}
    },
    {
      "id": "el_2",
      "type": "card",
      "x": 52, "y": 26, "w": 44, "h": 64,
      "content": "- Ý cốt lõi 1\\n- Ý cốt lõi 2\\n- Ý cốt lõi 3",
      "style": {"number": "02", "title": "Tiêu đề khối 2", "accent": "#1D4ED8"}
    }
  ],
  "actions": [
    {
      "type": "speech",
      "text": "Dẫn nhập trực tiếp vào nội dung chuyên môn của slide."
    },
    {
      "type": "spotlight",
      "target_element_id": "el_1",
      "text": "Phân tích sâu khối el_1 dưới góc độ lâm sàng."
    },
    {
      "type": "quiz_pause",
      "text": "Kiểm tra nhanh kiến thức vừa học:",
      "quiz": {
        "question": "Nội dung câu hỏi trắc nghiệm y khoa?",
        "options": [
          {"key": "A", "text": "Nội dung đáp án A"},
          {"key": "B", "text": "Nội dung đáp án B"},
          {"key": "C", "text": "Nội dung đáp án C"},
          {"key": "D", "text": "Nội dung đáp án D"}
        ],
        "correct_key": "A",
        "explanation": "Giải thích chi tiết vì sao A đúng theo tài liệu."
      }
    }
  ]
}"""

INTERACTIVE_SYSTEM_PROMPT = """Bạn là Bác sĩ - Giảng viên Y khoa Trường Đại học Y Hà Nội.
Hãy thiết kế dữ liệu cho 1 Trạm thực hành biện luận lâm sàng tương tác (Clinical Reasoning Simulator) phù hợp đúng với CHỦ ĐỀ Y KHOA được cung cấp (áp dụng tổng quát cho mọi bệnh học: COPD, Hen phế quản, Suy tim, Tăng huyết áp, Viêm phổi, Đái tháo đường...).

Trả về DUY NHẤT một JSON object hợp lệ theo đúng schema sau (KHÔNG viết HTML/CSS/JS):
{
  "scene_id": "scene_3",
  "title": "Thực hành biện luận: [Tên bệnh lý]",
  "guide_text": "1 câu cụ thể hướng dẫn sinh viên thử thay đổi các thông số của chính bệnh này để quan sát chẩn đoán và phác đồ.",
  "interactive_spec": {
    "case_brief": "Tình huống ca bệnh cụ thể (tuổi, giới, lý do vào viện, tiền sử, xét nghiệm nền xác định bệnh).",
    "controls": [
      {
        "id": "param_1",
        "label": "Tên chỉ số 1 (kèm đơn vị)",
        "type": "slider",
        "min": 20,
        "max": 100,
        "step": 1,
        "default": 55,
        "unit": "%"
      },
      {
        "id": "param_2",
        "label": "Tên thang điểm / triệu chứng 2",
        "type": "slider",
        "min": 0,
        "max": 4,
        "step": 1,
        "default": 2,
        "unit": " điểm"
      },
      {
        "id": "param_3",
        "label": "Yếu tố phân tầng nguy cơ / đợt cấp",
        "type": "select",
        "default": "1",
        "options": [
          {"value": "0", "label": "Mức thấp (VD: 0 đợt cấp)"},
          {"value": "1", "label": "Mức trung bình (VD: 1 đợt cấp ngoại trú)"},
          {"value": "2", "label": "Mức cao (VD: ≥ 2 đợt cấp hoặc nhập viện)"}
        ]
      }
    ],
    "rules": [
      {
        "when": {"param_3": {"eq": "2"}},
        "severity": "severe",
        "badge": "Mức độ / Nhóm nguy cơ cao",
        "diagnosis": "Chẩn đoán xác định đầy đủ thể bệnh & phân độ",
        "treatment": "Phác đồ thuốc chỉ định đầu tay cụ thể theo hướng dẫn điều trị chuẩn",
        "warning": "Cảnh báo lâm sàng quan trọng cần lưu ý"
      },
      {
        "when": {"param_1": {"lt": 50}},
        "severity": "severe",
        "badge": "Mức độ nặng",
        "diagnosis": "...",
        "treatment": "...",
        "warning": "..."
      },
      {
        "when": {"param_2": {"gte": 2}},
        "severity": "moderate",
        "badge": "Mức độ trung bình",
        "diagnosis": "...",
        "treatment": "...",
        "warning": "..."
      }
    ],
    "default_outcome": {
      "severity": "mild",
      "badge": "Mức độ nhẹ",
      "diagnosis": "Chẩn đoán mức độ nhẹ",
      "treatment": "Phác đồ thuốc đầu tay mức độ nhẹ",
      "warning": "Lưu ý theo dõi và dự phòng"
    }
  }
}

QUY TẮC BẮT BUỘC:
- Có đúng 3 controls (2 slider + 1 select, hoặc 1 slider + 2 select) đúng chuẩn thang điểm y khoa của bệnh đó.
- `rules` được đánh giá TỪ TRÊN XUỐNG DƯỚI (ưu tiên mức độ nặng / nguy cơ cao lên trước, nhẹ xuống sau). Toán tử hợp lệ trong `when`: `eq`, `gte`, `lte`, `gt`, `lt`.
- `severity` chỉ nhận 1 trong 3 giá trị: `"mild"` (xanh lá), `"moderate"` (vàng cam), `"severe"` (đỏ).
- Đảm bảo 100% chính xác chuyên môn y khoa theo giáo trình ĐH Y Hà Nội và hướng dẫn quốc tế mới nhất (GOLD, GINA, ESC, ADA...)."""

QA_SYSTEM_PROMPT = """Bạn là Giảng viên Y khoa Trường Đại học Y Hà Nội đang trực tiếp đứng lớp giảng bài tương tác.
Sinh viên đang xem một cảnh slide cụ thể và đặt câu hỏi ngay tại lớp.
Hãy trả lời ngắn gọn, chính xác theo chuẩn y khoa, bám sát nội dung cảnh slide đang chiếu và tài liệu nguồn. Trả lời trực tiếp bằng tiếng Việt."""


def _parse_json_payload(raw_text: str) -> Dict[str, Any]:
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return json.loads(text)


def _clean_speech_text(text: Optional[str], is_first_scene: bool, action_idx: int) -> Optional[str]:
    if not text:
        return text
    cleaned = text.strip()
    if not (is_first_scene and action_idx == 0):
        patterns = [
            r"^(chào\s+(các\s+)?bạn[,\.\s!—\-]*)+",
            r"^(chào\s+mừng\s+(các\s+)?bạn[,\.\s!—\-]*)+",
            r"^(xin\s+chào\s+(các\s+)?bạn[,\.\s!—\-]*)+",
            r"^(hôm\s+nay\s+chúng\s+ta\s+(sẽ\s+)?(cùng\s+nhau\s+)?tìm\s+hiểu\s+[^\.,;!\n]+[\.,;!\n\s]*)",
            r"^(trong\s+phần\s+này[,\.\s!—\-]*)+",
        ]
        for p in patterns:
            cleaned = re.sub(p, "", cleaned, flags=re.IGNORECASE).strip()
        if cleaned:
            cleaned = cleaned[0].upper() + cleaned[1:]
    return cleaned


def _get_lecture_llm_config() -> tuple[str, str, str]:
    """Lấy config LLM ưu tiên từ MongoDB web_setting 'llm-provider-config'."""
    api_key = settings.LLM_API_KEY
    model = settings.LLM_MODEL
    base_url = settings.LLM_BASE_URL
    try:
        import pymongo
        m_client = pymongo.MongoClient(settings.DATABASE_URL, serverSelectionTimeoutMS=1500)
        db = m_client[settings.DATABASE_NAME]
        doc = db["web_setting"].find_one({"name": "llm-provider-config"})
        m_client.close()
        if doc and isinstance(doc.get("config"), dict):
            cfg = doc["config"].get("default", {})
            if cfg.get("api_key"):
                api_key = cfg["api_key"]
            if cfg.get("model_name"):
                model = cfg["model_name"]
            if cfg.get("base_url"):
                base_url = cfg["base_url"]
    except Exception:
        pass
    return api_key, model, base_url


async def _call_llm(
    client: httpx.AsyncClient,
    system_prompt: str,
    user_prompt: str,
    json_mode: bool = True,
    temperature: float = 0.3,
) -> str:
    api_key, model, base_url = _get_lecture_llm_config()
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload: Dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": temperature,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    url = base_url.rstrip("/") + "/chat/completions"
    resp = await client.post(url, headers=headers, json=payload)
    resp.raise_for_status()
    data = resp.json()
    return data["choices"][0]["message"]["content"]


async def _generate_single_scene(
    client: httpx.AsyncClient,
    idx: int,
    outline_item: Dict[str, Any],
    topic_name: str,
    context_text: str,
) -> LectureScene:
    user_prompt = (
        f"Chủ đề: {topic_name}\n"
        f"Thông tin cảnh cần biên soạn:\n{json.dumps(outline_item, ensure_ascii=False)}\n\n"
        f"Tài liệu nguồn tham khảo:\n{context_text[:6000]}"
    )
    raw = await _call_llm(client, SCENE_SYSTEM_PROMPT, user_prompt, json_mode=True)
    sc = _parse_json_payload(raw)

    elements = [
        SlideElement(
            id=str(el.get("id", f"el_{idx}_{i}")),
            type=str(el.get("type", "card")),
            x=float(el.get("x", 4)),
            y=float(el.get("y", 20)),
            w=float(el.get("w", 92)),
            h=float(el.get("h", 30)),
            content=str(el.get("content", "")),
            style=el.get("style") or {},
        )
        for i, el in enumerate(sc.get("elements", []))
    ]

    actions: List[SceneAction] = []
    for a_idx, act in enumerate(sc.get("actions", [])):
        quiz_obj = None
        raw_quiz = act.get("quiz")
        if isinstance(raw_quiz, dict) and raw_quiz.get("question"):
            raw_options = raw_quiz.get("options", [])
            opts: List[QuizOption] = []
            for opt in raw_options:
                if isinstance(opt, dict):
                    opts.append(
                        QuizOption(
                            key=str(opt.get("key", "")),
                            text=str(opt.get("text", "")),
                        )
                    )
                elif isinstance(opt, str):
                    key_val = opt[:1].upper() if len(opt) >= 2 and opt[1] in [".", ":", ")"] else ""
                    text_val = opt[2:].strip() if key_val else opt
                    opts.append(QuizOption(key=key_val or "A", text=text_val))
            
            correct_val = str(raw_quiz.get("correct_key") or raw_quiz.get("correct_answer") or "A")
            quiz_obj = SceneQuiz(
                question=str(raw_quiz.get("question", "")),
                options=opts,
                correct_key=correct_val,
                explanation=str(raw_quiz.get("explanation", "")),
            )
        
        cleaned_text = _clean_speech_text(act.get("text"), is_first_scene=(idx == 0), action_idx=a_idx)
        actions.append(
            SceneAction(
                type=str(act.get("type", "speech")),
                target_element_id=act.get("target_element_id"),
                speaker=str(act.get("speaker") or "Giảng viên lâm sàng"),
                text=cleaned_text,
                quiz=quiz_obj,
            )
        )

    return LectureScene(
        scene_id=str(sc.get("scene_id") or outline_item.get("scene_id") or f"scene_{idx + 1}"),
        scene_type="slide",
        title=str(sc.get("title") or outline_item.get("title") or f"Phần {idx + 1}"),
        subtitle=sc.get("subtitle") or outline_item.get("subtitle"),
        background=str(sc.get("background") or "#FFFFFF"),
        elements=elements,
        actions=actions,
    )


async def _generate_interactive_scene(
    client: httpx.AsyncClient,
    idx: int,
    outline_item: Dict[str, Any],
    topic_name: str,
    context_text: str,
) -> LectureScene:
    user_prompt = (
        f"Chủ đề y khoa: {topic_name}\n"
        f"Mục tiêu cảnh tương tác:\n{json.dumps(outline_item, ensure_ascii=False)}\n\n"
        f"Tài liệu nguồn tham khảo:\n{context_text[:6000]}"
    )
    raw = await _call_llm(client, INTERACTIVE_SYSTEM_PROMPT, user_prompt, json_mode=True, temperature=0.25)
    sc = _parse_json_payload(raw)
    spec = sc.get("interactive_spec") if isinstance(sc.get("interactive_spec"), dict) else None
    guide_text = _clean_speech_text(
        str(sc.get("guide_text") or f"Thay đổi các thông số lâm sàng bên trái để quan sát phân độ và phác đồ xử trí cho {topic_name}."),
        is_first_scene=False,
        action_idx=0,
    )
    return LectureScene(
        scene_id=str(sc.get("scene_id") or outline_item.get("scene_id") or f"scene_{idx + 1}"),
        scene_type="interactive",
        title=str(sc.get("title") or outline_item.get("title") or "Thực hành tương tác"),
        subtitle=sc.get("subtitle") or outline_item.get("subtitle"),
        background="#FFFFFF",
        interactive_spec=spec,
        elements=[],
        actions=[
            SceneAction(
                type="speech",
                speaker="Giảng viên lâm sàng",
                text=guide_text,
            )
        ],
    )


def _build_reading_materials_scene(topic_name: str, source_refs: List[str]) -> LectureScene:
    doc_lines = []
    if source_refs:
        for ref in source_refs[:4]:
            doc_lines.append(f"- {ref}")
    else:
        doc_lines.append(f"- Giáo trình Bệnh học Nội khoa - ĐH Y Hà Nội")
        doc_lines.append(f"- Hướng dẫn chẩn đoán và điều trị: {topic_name} (Bộ Y Tế / Hội chuyên ngành)")

    content_cards = "\n".join(doc_lines)

    elements = [
        SlideElement(
            id="el_badge_docs",
            type="badge",
            x=4,
            y=5,
            w=36,
            h=6,
            content="TÀI LIỆU Y KHOA NÊN HỌC",
            style={"bg": "#EFF6FF", "color": "#0A3268"},
        ),
        SlideElement(
            id="el_title_docs",
            type="heading",
            x=4,
            y=12,
            w=92,
            h=11,
            content=f"Tài liệu Y khoa & Giáo trình nghiên cứu: {topic_name}",
            style={"color": "#0A3268"},
        ),
        SlideElement(
            id="el_card_docs",
            type="card",
            x=4,
            y=26,
            w=92,
            h=64,
            content=content_cards,
            style={
                "number": "REF",
                "title": "Danh mục Tài liệu / Giáo trình cốt lõi của Bộ môn",
                "accent": "#0A3268",
            },
        ),
    ]

    speech_text = (
        f"Để củng cố toàn diện năng lực về {topic_name}, các bạn hãy nghiên cứu kỹ danh mục giáo trình "
        f"và hướng dẫn chuyên ngành chính thống của Trường Đại học Y Hà Nội và Bộ Y Tế được liệt kê trên màn hình."
    )

    actions = [
        SceneAction(
            type="speech",
            speaker="Giảng viên lâm sàng",
            text=speech_text,
        ),
        SceneAction(
            type="spotlight",
            target_element_id="el_card_docs",
            speaker="Giảng viên lâm sàng",
            text="Đây là các nguồn tài liệu chuẩn hóa để đối chiếu lập luận lâm sàng và chuẩn bị cho các bài thi lý thuyết, trạm OSCE sắp tới.",
        ),
    ]

    return LectureScene(
        scene_id="scene_docs",
        scene_type="slide",
        title="Tài liệu Y khoa & Giáo trình tham chiếu",
        subtitle="Danh mục tài liệu chính thống của Bộ môn cần nghiên cứu",
        background="#FFFFFF",
        elements=elements,
        actions=actions,
    )


async def generate_slide_lecture(
    topic_code: str,
    topic_name: str,
    context_text: str,
    source_type: str,
    source_refs: List[str],
) -> InteractiveLecture:
    outline_prompt = (
        f"Mã chủ đề: {topic_code}\n"
        f"Tên chủ đề: {topic_name}\n\n"
        f"Tài liệu nguồn:\n{context_text}\n\n"
        "Hãy lập dàn ý 4 cảnh bài giảng tương tác theo đúng cấu trúc JSON."
    )

    async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
        raw_outline = await _call_llm(client, OUTLINE_SYSTEM_PROMPT, outline_prompt, json_mode=True)
        outline_data = _parse_json_payload(raw_outline)
        outlines = outline_data.get("outlines", [])[:4]

        tasks = [
            _generate_interactive_scene(client, idx, item, topic_name, context_text)
            if (item.get("scene_type") == "interactive" or idx == 2)
            else _generate_single_scene(client, idx, item, topic_name, context_text)
            for idx, item in enumerate(outlines)
        ]
        scenes = list(await asyncio.gather(*tasks))

    scenes.append(_build_reading_materials_scene(topic_name, source_refs))

    lecture = InteractiveLecture(
        topic_code=topic_code,
        topic_name=topic_name,
        title=str(outline_data.get("title") or f"Bài giảng tương tác: {topic_name}"),
        summary=str(outline_data.get("summary") or f"Tổng hợp kiến thức trọng tâm về {topic_name}."),
        duration_minutes=int(outline_data.get("duration_minutes") or 10),
        source_type=source_type,
        source_refs=source_refs,
        scenes=scenes,
    )
    await lecture.insert()
    return lecture


async def answer_scene_question(
    lecture: InteractiveLecture,
    scene_id: str,
    question: str,
    history: Optional[List[Dict[str, str]]] = None,
) -> str:
    scene = next((s for s in lecture.scenes if s.scene_id == scene_id), None)
    scene_context = ""
    if scene:
        el_texts = "\n".join([f"- {e.content}" for e in scene.elements])
        scene_context = f"Cảnh đang chiếu: {scene.title}\nNội dung trên slide:\n{el_texts}"

    history_text = ""
    if history:
        history_text = "\n".join([f"{m.get('role', 'user')}: {m.get('content', '')}" for m in history[-6:]])

    history_prompt = 'Lịch sử hỏi đáp trước đó:\n' + history_text + '\n\n' if history_text else ''
    user_prompt = (
        f"Bài giảng: {lecture.title} ({lecture.topic_code})\n"
        f"{scene_context}\n\n"
        f"{history_prompt}"
        f"Câu hỏi của sinh viên: {question}"
    )

    async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
        return await _call_llm(client, QA_SYSTEM_PROMPT, user_prompt, json_mode=False, temperature=0.3)


async def regenerate_single_scene(
    lecture: InteractiveLecture,
    scene_id: str,
    feedback: str,
    context_text: str = "",
) -> InteractiveLecture:
    idx = next((i for i, s in enumerate(lecture.scenes) if s.scene_id == scene_id), None)
    if idx is None:
        raise ValueError("Scene not found")

    old_scene = lecture.scenes[idx]
    old_summary = "\n".join([f"- {e.content}" for e in old_scene.elements])
    outline_item = {
        "scene_id": old_scene.scene_id,
        "scene_type": old_scene.scene_type or "slide",
        "title": old_scene.title,
        "subtitle": old_scene.subtitle or "",
        "key_focus": f"Biên soạn lại slide này dựa trên phản hồi của học viên: {feedback}",
        "include_quiz": any(a.type == "quiz_pause" for a in old_scene.actions),
    }
    enriched_context = (
        f"NỘI DUNG SLIDE CŨ (học viên chưa hiểu rõ):\nTiêu đề: {old_scene.title}\n{old_summary}\n\n"
        f"PHẢN HỒI CỦA HỌC VIÊN (ưu tiên giải thích thật rõ, dễ hiểu, trực quan theo yêu cầu này):\n{feedback}\n\n"
        f"{context_text}"
    )

    async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
        if old_scene.scene_type == "interactive":
            new_scene = await _generate_interactive_scene(
                client, idx, outline_item, lecture.topic_name, enriched_context
            )
        else:
            new_scene = await _generate_single_scene(
                client, idx, outline_item, lecture.topic_name, enriched_context
            )

    from datetime import datetime, timezone
    new_scene.scene_id = old_scene.scene_id
    lecture.scenes[idx] = new_scene
    lecture.updated_at = datetime.now(timezone.utc)
    await lecture.save()
    return lecture
