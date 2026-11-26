#!/bin/bash

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="${ROOT_DIR}/.logs/pids.pid"

echo "=== Dang dung cac service HMU-Tutor ==="

if [ -f "$PID_FILE" ]; then
    while read -r pid; do
        if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
            kill "$pid" 2>/dev/null
            echo "Da tat tien trinh PID: $pid"
        fi
    done < "$PID_FILE"
    rm -f "$PID_FILE"
fi

lsof -ti :3000 | xargs kill -9 2>/dev/null
lsof -ti :8000 | xargs kill -9 2>/dev/null
lsof -ti :8001 | xargs kill -9 2>/dev/null
lsof -ti :8002 | xargs kill -9 2>/dev/null
lsof -ti :8004 | xargs kill -9 2>/dev/null

echo "Tat ca cac service da duoc dung sach se."
