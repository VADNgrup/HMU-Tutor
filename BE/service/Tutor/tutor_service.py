import httpx
import json

class TutorService:
    def __init__(self):
        self.api_url = ""
        self.system_prompt = (
            "Bạn là Cố vấn học tập AI của HMU."
            "Nhiệm vụ: Phân tích năng lực sinh viên thông qua các bài tập OSCE."
            "Hãy đưa ra nhận xét chuyên môn y khoa, đánh giá về điểm mạnh yếu của sinh viên, gợi ý bài tập cải thiện. "
        )
        