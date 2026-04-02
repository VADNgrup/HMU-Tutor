"""
Stress test WebSocket Tutor với nhiều user đồng thời, dùng chế độ MOCK_TUTOR_MODEL để tránh gọi model thật.

Yêu cầu: gói websockets đã có trong requirements.

Chạy ví dụ:
  python BE/tests/test_ws_tutor_load.py --url ws://localhost:8000/ws/tutor \
    --users 20 --messages 3 --delay 0.2
"""

import argparse
import asyncio
import json
import random
import websockets

SAMPLE_QUESTIONS = [
    "Chào bot, giúp tôi ôn kỹ thuật khám tim?",
    "Mình cần nhắc lại quy trình đặt ống nội khí quản.",
    "Hỏi nhanh: dấu hiệu viêm ruột thừa cấp?",
    "Tóm tắt bước khám hô hấp cơ bản.",
    "Gợi ý cách luyện OSCE tại nhà?",
]


async def chat_once(base_url: str, student_id: str, messages: int, delay: float):
    uri = f"{base_url.rstrip('/')}/{student_id}"
    async with websockets.connect(uri) as ws:
        for i in range(messages):
            payload = {"text": random.choice(SAMPLE_QUESTIONS), "image_b64": None}
            await ws.send(json.dumps(payload))
            # Nhận stream đến khi server gửi type=end
            full = ""
            while True:
                msg = await ws.recv()
                data = json.loads(msg)
                if data.get("type") == "chunk":
                    full += data.get("content", "")
                elif data.get("type") == "end":
                    break
                elif data.get("type") == "error":
                    print(f"[{student_id}] ERROR: {data.get('content')}")
                    break
            print(f"[{student_id}] msg{i+1}: {full[:80]}...")
            if delay > 0:
                await asyncio.sleep(delay)


async def main():
    parser = argparse.ArgumentParser(description="WS Tutor load test")
    parser.add_argument("--url", default="ws://localhost:8000/ws/tutor", help="Base WS URL (không kèm student_id)")
    parser.add_argument("--users", type=int, default=10, help="Số user (kết nối) giả lập")
    parser.add_argument("--messages", type=int, default=2, help="Số tin nhắn mỗi user gửi")
    parser.add_argument("--delay", type=float, default=0.0, help="Delay giữa các tin của cùng user (giây)")
    args = parser.parse_args()

    tasks = []
    for i in range(args.users):
        student_id = f"stress_user_{i+1}"
        tasks.append(chat_once(args.url, student_id, args.messages, args.delay))

    await asyncio.gather(*tasks)


if __name__ == "__main__":
    asyncio.run(main())
