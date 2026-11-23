#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-3000}"

cd "$PROJECT_DIR"

if ! command -v npm >/dev/null 2>&1; then
  echo "Lỗi: chưa tìm thấy npm. Hãy cài Node.js và npm trước." >&2
  exit 1
fi

if [[ ! -x "$PROJECT_DIR/node_modules/.bin/next" ]]; then
  echo "Chưa cài dependency. Chạy 'npm ci' trong thư mục dự án rồi thử lại." >&2
  exit 1
fi

echo "Khởi chạy trạm học (Next.js phục vụ giao diện và xử lý phía server)"
echo "Địa chỉ: http://${HOST}:${PORT}"
echo "Dừng bằng Ctrl+C"

exec npm run dev -- --hostname "$HOST" --port "$PORT"
