"""
Stress test: nhiều user cùng upvote/downvote một post trong thời gian ngắn.

Usage:
  python BE/tests/test_mass_vote.py --url http://localhost:8000 \
    --post-id 69bfaa00c8be7c74e2531a68 \
    --tokens-file tokens.txt \
    --action upvote \
    --per-user 2 \
    --concurrency 20

File tokens.txt: mỗi dòng một JWT Bearer token (đã login sẵn cho các user khác nhau).
"""

import argparse
import asyncio
import random
import httpx


async def fire_vote(client: httpx.AsyncClient, base_url: str, post_id: str, action: str, token: str):
    url = f"{base_url.rstrip('/')}/posts/{post_id}/{action}"
    headers = {"Authorization": f"Bearer {token.strip()}"}
    try:
        resp = await client.post(url, headers=headers)
        return resp.status_code, resp.text[:200]
    except Exception as exc:
        return 0, f"ERROR {exc}"


async def run_load(base_url: str, post_id: str, action: str, tokens: list[str], per_user: int, concurrency: int):
    tasks = []
    limiter = asyncio.Semaphore(concurrency)

    async with httpx.AsyncClient(timeout=10) as client:
        async def worker(token: str, idx: int):
            async with limiter:
                return await fire_vote(client, base_url, post_id, action, token)

        for i, tk in enumerate(tokens):
            for _ in range(per_user):
                tasks.append(worker(tk, i))

        random.shuffle(tasks)  # xáo để giống thực tế
        results = await asyncio.gather(*tasks)

    # In kết quả
    for i, (code, body) in enumerate(results, 1):
        print(f"{i:02d} | {code} | {body}")


def parse_args():
    parser = argparse.ArgumentParser(description="Nhiều user vote cùng lúc để test throttler.")
    parser.add_argument("--url", default="http://localhost:8000", help="Base URL API (mặc định http://localhost:8000)")
    parser.add_argument("--post-id", required=True, help="ID bài post")
    parser.add_argument("--action", choices=["upvote", "downvote"], default="upvote", help="Hành động vote")
    parser.add_argument("--tokens-file", required=True, help="Đường dẫn file chứa JWT, mỗi dòng một token")
    parser.add_argument("--per-user", type=int, default=1, help="Mỗi user gửi bao nhiêu request")
    parser.add_argument("--concurrency", type=int, default=20, help="Số request chạy song song tối đa")
    return parser.parse_args()


def main():
    args = parse_args()
    with open(args.tokens_file, "r", encoding="utf-8") as f:
        tokens = [line.strip() for line in f if line.strip()]
    if not tokens:
        print("File token trống.")
        return
    asyncio.run(
        run_load(
            base_url=args.url,
            post_id=args.post_id,
            action=args.action,
            tokens=tokens,
            per_user=args.per_user,
            concurrency=args.concurrency,
        )
    )


if __name__ == "__main__":
    main()
