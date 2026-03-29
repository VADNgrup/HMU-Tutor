"""
Script đơn giản để bắn nhiều request liên tiếp kiểm tra throttler.

Ví dụ:
  python BE/tests/test_spam.py --url http://localhost:8000 --token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiT1NDRV8wMDEiLCJleHBpcmVzIjoxNzc0NTMyNjQ1LjM2NjE5NzZ9.EDCpXSJQ5Drsauiz7706ujETM1qBqqx0ot37KQeSvT4 --post-id 69bfaa00c8be7c74e2531a68 --action upvote --count 10 --delay 0
"""

import argparse
import asyncio
import httpx


async def spam_votes(base_url: str, token: str, post_id: str, action: str, count: int, delay: float):
    url = f"{base_url.rstrip('/')}/forum/posts/{post_id}/{action}"
    headers = {"Authorization": f"Bearer {token}"} if token else {}

    async with httpx.AsyncClient(timeout=10) as client:
        for i in range(count):
            try:
                resp = await client.post(url, headers=headers)
                print(f"{i+1:02d} | {resp.status_code} | {resp.text[:200]}")
            except Exception as exc:
                print(f"{i+1:02d} | ERROR | {exc}")
            if delay > 0:
                await asyncio.sleep(delay)


def parse_args():
    parser = argparse.ArgumentParser(description="Thử spam vote để test throttler.")
    parser.add_argument("--url", default="http://localhost:8000", help="Base URL của API (mặc định http://localhost:8000)")
    parser.add_argument("--token", required=True, help="JWT Bearer token")
    parser.add_argument("--post-id", required=True, help="ID bài post cần vote")
    parser.add_argument("--action", choices=["upvote", "downvote"], default="upvote", help="Hành động vote")
    parser.add_argument("--count", type=int, default=10, help="Số request gửi liên tiếp")
    parser.add_argument("--delay", type=float, default=0.0, help="Độ trễ giữa các request (giây)")
    return parser.parse_args()


def main():
    args = parse_args()
    asyncio.run(
        spam_votes(
            base_url=args.url,
            token=args.token,
            post_id=args.post_id,
            action=args.action,
            count=args.count,
            delay=args.delay,
        )
    )


if __name__ == "__main__":
    main()
