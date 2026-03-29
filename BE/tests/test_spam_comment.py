"""
Spam comment để kiểm tra throttler comment:

Ví dụ:
python BE/tests/test_spam_comment.py --url http://localhost:8000 --token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiT1NDRV8wMDEiLCJleHBpcmVzIjoxNzc0NTM1Nzk3LjAyMzQxOX0.Mcw7m4r0pY-WQJmk9OJMpZxO0WkfVINA8JyQiX1pEkA --post-id 69bfaa00c8be7c74e2531a68 --count 5 --delay 0.5
"""

import argparse
import asyncio
import httpx
import random

SAMPLE_COMMENTS = [
    "Test comment 1",
    "Another quick comment",
    "Load test comment",
    "Ping",
    "Lorem ipsum dolor sit amet",
]


async def spam_comments(base_url: str, token: str, post_id: str, count: int, delay: float):
    url = f"{base_url.rstrip('/')}/forum/post/{post_id}/comment/"
    headers = {"Authorization": f"Bearer {token}"} if token else {}

    async with httpx.AsyncClient(timeout=10) as client:
        for i in range(count):
            payload = {"content": random.choice(SAMPLE_COMMENTS)}
            try:
                resp = await client.post(url, headers=headers, json=payload)
                print(f"{i+1:02d} | {resp.status_code} | {resp.text[:200]}")
            except Exception as exc:
                print(f"{i+1:02d} | ERROR | {exc}")
            if delay > 0:
                await asyncio.sleep(delay)


def parse_args():
    parser = argparse.ArgumentParser(description="Spam comment để test throttler comment.")
    parser.add_argument("--url", default="http://localhost:8000", help="Base URL API (mặc định http://localhost:8000)")
    parser.add_argument("--token", required=True, help="JWT Bearer token")
    parser.add_argument("--post-id", required=True, help="ID bài post cần comment")
    parser.add_argument("--count", type=int, default=5, help="Số request gửi liên tiếp")
    parser.add_argument("--delay", type=float, default=0.0, help="Độ trễ giữa các request (giây)")
    return parser.parse_args()


def main():
    args = parse_args()
    asyncio.run(
        spam_comments(
            base_url=args.url,
            token=args.token,
            post_id=args.post_id,
            count=args.count,
            delay=args.delay,
        )
    )


if __name__ == "__main__":
    main()
