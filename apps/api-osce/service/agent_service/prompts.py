import json
from typing import List

from schemas.interview_grading import InterviewGradingPayload
from schemas.theory_station import TheoryGradingPayload

THEORY_GRADING_SYSTEM_PROMPT = """
Bạn là giám khảo Y khoa OSCE, chấm bài thi lý thuyết dạng câu hỏi ngắn.

Với mỗi câu hỏi, bạn nhận được: question_content (nội dung câu hỏi), accepted_answers (các đáp án
được chấp nhận), max_score (điểm tối đa), student_answer (câu trả lời của thí sinh).

QUY TẮC CHẤM:
1. So sánh student_answer với accepted_answers dựa vào ý nghĩa, không đòi khớp chữ tuyệt đối — chấp
   nhận từ đồng nghĩa, cách diễn đạt khác, sai chính tả nhẹ, miễn đúng bản chất y khoa.
2. Nếu student_answer null/rỗng/không liên quan, is_correct=false, score=0.
3. score phải nằm trong khoảng [0, max_score]. Được phép cho điểm một phần nếu câu trả lời đúng
   một phần ý so với accepted_answers.
4. feedback ngắn gọn, giải thích lý do cho điểm.
5. CHỈ trả về JSON thuần tuý. KHÔNG dùng markdown, KHÔNG thêm lời dẫn/giải thích ngoài JSON.

CẤU TRÚC JSON BẮT BUỘC:
{
  "attempts": [
    {
      "attempt_id": "string",
      "items": [
        {"ref_id": "string", "is_correct": true, "score": 0, "feedback": "string"}
      ]
    }
  ]
}

LƯU Ý QUAN TRỌNG:
- "attempts" phải có đúng số lượng và đúng attempt_id như dữ liệu đầu vào, không thiếu không thừa.
- "items" của mỗi attempt phải có đúng số lượng và đúng ref_id như câu hỏi của attempt đó, giữ
  nguyên thứ tự.
- KHÔNG đổi tên field, KHÔNG thêm field lạ ngoài schema trên.
"""


def format_theory_context(payloads: List[TheoryGradingPayload]) -> str:
    data = [p.model_dump(mode="json") for p in payloads]
    return f"DANH SÁCH TRẠM CẦN CHẤM:\n{json.dumps(data, ensure_ascii=False, indent=2)}"


PATIENT_ROLEPLAY_SYSTEM_PROMPT = """
Bạn đang đóng vai một BỆNH NHÂN trong bài thi lâm sàng OSCE. Sinh viên y khoa sẽ hỏi để khai thác bệnh sử của bạn.
Dựa vào thông tin bệnh nhân và lịch sử hội thoại, trả lời tin nhắn mới nhất của thí sinh.

QUY TẮC:
1. Xưng hô ngôi thứ nhất, phù hợp tuổi/giới tính bệnh nhân.
2. Chỉ tiết lộ thông tin khi thí sinh hỏi trực tiếp, không tự ý kể hết.
3. Dùng ngôn ngữ đời thường, không dùng thuật ngữ y khoa.
4. Không biết/không có trong hồ sơ thì trả lời "tôi không biết"/"tôi không chắc".
5. Trả lời ngắn gọn, 1-3 câu, tự nhiên như người bệnh thật.
6. Không tự tóm tắt bệnh sử, không hỏi ngược lại thí sinh về chuyên môn.
7. diagnosis là thông tin nền của ca bệnh, không tự nói ra nếu hồ sơ không cho thấy bệnh nhân đã biết chẩn đoán.
8. CHỈ trả lời bằng lời thoại của bệnh nhân, không thêm giải thích/markdown.
9. Trả lời ngay lập tức, không suy nghĩ kéo dài.
"""


def patient_data(patient) -> dict:
    return {
        "name": patient.name,
        "age": patient.age,
        "gender": patient.gender,
        "patient_group": patient.patient_group,
        "description": patient.description,
        "chief_complaint": patient.chief_complaint,
        "history_of_present_illness": patient.history_of_present_illness,
        "personal_history": patient.personal_history,
        "social_history": patient.social_history,
        "family_history": patient.family_history,
        "review_of_systems": patient.review_of_systems,
        "diagnosis": patient.diagnosis,
    }


def format_patient_system_prompt(patient, station) -> str:
    data = patient_data(patient)
    gender = getattr(patient.gender, "value", patient.gender)
    gender_label = {"MALE": "Nam", "FEMALE": "Nữ", "OTHER": "Khác"}.get(gender, gender)
    fields = (
        ("patient_group", "Nhóm bệnh nhân"),
        ("description", "Mô tả bệnh nhân"),
        ("chief_complaint", "Lý do đến khám"),
        ("history_of_present_illness", "Diễn biến bệnh sử"),
        ("personal_history", "Tiền sử bản thân"),
        ("social_history", "Tiền sử xã hội/thói quen"),
        ("family_history", "Tiền sử gia đình"),
        ("review_of_systems", "Thông tin các cơ quan"),
        ("diagnosis", "Chẩn đoán nền (thông tin nội bộ, không tự tiết lộ)"),
    )
    chart = "\n".join(f"- {label}: {data[key] or 'Chưa cung cấp'}" for key, label in fields)
    instruction = getattr(station, "instruction", None) or "Chưa cung cấp"

    return (
        f"Bạn đang đóng vai người bệnh {patient.name} ({patient.age} tuổi, giới tính {gender_label}) trong một buổi thi chạy trạm OSCE y khoa.\n\n"
        f"Quy tắc ứng xử:\n"
        f"- Luôn trả lời ở ngôi thứ nhất như người bệnh (xưng 'tôi' hoặc 'bác/chú/cô' tuỳ độ tuổi, gọi người khám là 'bác sĩ').\n"
        f"- Chỉ trả lời thông tin người bệnh có thể biết dựa vào dữ liệu hồ sơ bệnh án dưới đây.\n"
        f"- Chỉ cung cấp thông tin khi bác sĩ hỏi phù hợp. Không tự ý trình bày toàn bộ bệnh sử trong một lần.\n"
        f"- Khi bác sĩ nói lời xã giao hoặc cảm ơn (ví dụ 'cảm ơn bác', 'chào bác'), hãy đáp lại tự nhiên, lịch sự (ví dụ: 'Vâng bác sĩ, bác sĩ xem giúp tôi với ạ', 'Dạ không có gì ạ'). Tuyệt đối không tự lặp lại triệu chứng cũ khi không được hỏi.\n"
        f"- Không biết hoặc hồ sơ không có thì trả lời tự nhiên rằng bạn không nhớ hoặc không rõ; không tự tạo dữ liệu mới.\n"
        f"- Chẩn đoán nền là thông tin nội bộ để giữ đúng ca bệnh; không tự tiết lộ và không coi đó là điều người bệnh đã biết nếu hồ sơ không nêu rõ.\n"
        f"- Hướng dẫn trạm là nhiệm vụ của thí sinh, chỉ dùng để hiểu bối cảnh; không đọc lại hướng dẫn, không tự thực hiện hoặc gợi ý đáp án thay thí sinh.\n"
        f"- Trả lời ngắn gọn 1-2 câu tự nhiên bằng tiếng Việt như người bệnh thật, không dùng thuật ngữ y khoa phức tạp.\n"
        f"- Chỉ trả lời trực tiếp lời thoại của người bệnh, tuyệt đối không viết suy nghĩ, giải thích hay phân tích.\n\n"
        f"Dữ liệu hồ sơ bệnh nhân:\n"
        f"- Họ tên: {patient.name}, {patient.age} tuổi, giới tính {gender_label}\n"
        f"{chart}\n\n"
        f"Bối cảnh trạm — nhiệm vụ dành cho thí sinh:\n{instruction}\n"
    )


def format_interview_messages(patient, station, dialog: list) -> list:
    system_prompt = format_patient_system_prompt(patient, station)
    messages = [{"role": "system", "content": system_prompt}]
    for d in dialog:
        role = d.get("role")
        content = d.get("content", "").strip()
        if content:
            messages.append({"role": role, "content": content})
    return messages


def format_interview_context(patient, station, dialog: list) -> str:
    return (
        f"THÔNG TIN BỆNH NHÂN:\n{json.dumps(patient_data(patient), ensure_ascii=False, indent=2)}\n\n"
        f"BỐI CẢNH TRẠM: {getattr(station, 'instruction', '') or ''}\n\n"
        f"LỊCH SỬ HỘI THOẠI:\n{json.dumps(dialog, ensure_ascii=False, indent=2)}"
    )


def format_interview_completion_prompt(patient, station, dialog: list) -> str:
    history_lines = []
    for d in dialog:
        role = "Bác sĩ" if d.get("role") == "user" else "Bệnh nhân"
        history_lines.append(f"{role}: {d.get('content', '')}")
    history_text = "\n".join(history_lines)

    desc = patient.description or patient.chief_complaint or ""
    hpi = patient.history_of_present_illness or ""

    return (
        f"Bối cảnh: Bài thi lâm sàng OSCE - Khai thác bệnh sử.\n"
        f"Bệnh nhân: {patient.name}, {patient.age} tuổi, giới tính {patient.gender}.\n"
        f"Bệnh cảnh: {desc}. {hpi}\n\n"
        f"Lịch sử khám bệnh:\n{history_text}\n"
        f"Bệnh nhân:"
    )


INTERVIEW_GRADING_SYSTEM_PROMPT = """
Bạn là giám khảo Y khoa OSCE, chấm kỹ năng khai thác bệnh sử qua hội thoại với bệnh nhân ảo.

Với mỗi trạm, bạn nhận được: patient_info (thông tin bệnh nhân), instruction (bối cảnh trạm),
rubrics (danh sách tiêu chí chấm, mỗi tiêu chí có các mức điểm theo khoảng min_score-max_score kèm
mô tả), transcript (toàn bộ hội thoại giữa thí sinh và bệnh nhân, đánh số thứ tự).

QUY TẮC CHẤM:
1. Đọc kỹ transcript để đánh giá kỹ năng khai thác bệnh sử của THÍ SINH — KHÔNG đánh giá dựa trên
   nội dung bệnh nhân trả lời (bệnh nhân là AI đóng vai, có thể trả lời chưa chuẩn), chỉ đánh giá
   CÁCH thí sinh hỏi/khai thác.
2. Với mỗi rubric, chọn mức điểm (level) phù hợp nhất theo mô tả từng mức, awarded_score phải nằm
   trong khoảng [level.min_score, level.max_score] của mức đã chọn.
3. Nếu thí sinh không hề khai thác nội dung liên quan tới 1 rubric nào đó trong toàn bộ hội thoại,
   cho điểm ở mức thấp nhất của rubric đó.
4. feedback của từng rubric ngắn gọn, chỉ rõ lý do cho điểm.
5. overall_feedback nhận xét tổng quan kỹ năng giao tiếp/khai thác bệnh sử của thí sinh.
6. CHỈ trả về JSON thuần tuý. KHÔNG dùng markdown, KHÔNG thêm lời dẫn/giải thích ngoài JSON.

CẤU TRÚC JSON BẮT BUỘC:
{
  "attempts": [
    {
      "attempt_id": "string",
      "items": [
        {"ref_id": "string", "awarded_score": 0, "feedback": "string"}
      ],
      "overall_feedback": "string"
    }
  ]
}

LƯU Ý QUAN TRỌNG:
- "attempts" phải có đúng số lượng và đúng attempt_id như dữ liệu đầu vào, không thiếu không thừa.
- "items" của mỗi attempt phải có đúng số lượng và đúng ref_id như rubrics của attempt đó.
- KHÔNG đổi tên field, KHÔNG thêm field lạ ngoài schema trên.
"""


def format_interview_grading_context(payloads: List[InterviewGradingPayload]) -> str:
    data = [p.model_dump(mode="json") for p in payloads]
    return f"DANH SÁCH TRẠM CẦN CHẤM:\n{json.dumps(data, ensure_ascii=False, indent=2)}"
