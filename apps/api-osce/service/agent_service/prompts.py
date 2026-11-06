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


def format_interview_context(patient, station, dialog: list) -> str:
    return (
        f"THÔNG TIN BỆNH NHÂN:\n{json.dumps(patient_data(patient), ensure_ascii=False, indent=2)}\n\n"
        f"BỐI CẢNH TRẠM: {station.instruction or ''}\n\n"
        f"LỊCH SỬ HỘI THOẠI:\n{json.dumps(dialog, ensure_ascii=False, indent=2)}"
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
