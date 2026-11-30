#!/bin/bash

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="${ROOT_DIR}/.logs"
mkdir -p "${LOG_DIR}"

CONDA_BASE="${HOME}/miniconda3"
if [ -f "${CONDA_BASE}/etc/profile.d/conda.sh" ]; then
    source "${CONDA_BASE}/etc/profile.d/conda.sh"
else
    echo "Khong tim thay conda.sh tai ${CONDA_BASE}/etc/profile.d/conda.sh"
    exit 1
fi

echo "=========================================================="
echo "      KHOI DONG TOAN BO HE THONG HMU-TUTOR (DEV)"
echo "=========================================================="

echo "[1/4] Khoi dong api-tutor (Conda: hmu-tutor, Port: 8000)..."
(
    cd "${ROOT_DIR}/apps/api-tutor"
    conda activate hmu-tutor
    uvicorn main:app --host 0.0.0.0 --port 8000 --reload
) > "${LOG_DIR}/api-tutor.log" 2>&1 &
PID_TUTOR=$!
echo "  -> PID: $PID_TUTOR | Logs: .logs/api-tutor.log"

echo "[2/4] Khoi dong api-osce (Conda: hmu-osce, Port: 8001)..."
(
    cd "${ROOT_DIR}/apps/api-osce"
    conda activate hmu-osce
    uvicorn app:app --host 0.0.0.0 --port 8001 --reload
) > "${LOG_DIR}/api-osce.log" 2>&1 &
PID_OSCE=$!
echo "  -> PID: $PID_OSCE | Logs: .logs/api-osce.log"

echo "[3/5] Khoi dong api-advisor (Golang Gin, Port: 8002)..."
(
    cd "${ROOT_DIR}/apps/api-advisor"
    go run cmd/server/main.go
) > "${LOG_DIR}/api-advisor.log" 2>&1 &
PID_ADVISOR=$!
echo "  -> PID: $PID_ADVISOR | Logs: .logs/api-advisor.log"

echo "[4/5] Khoi dong api-lecture (Conda: hmu-tutor, Port: 8004)..."
(
    cd "${ROOT_DIR}/apps/api-lecture"
    conda activate hmu-tutor
    uvicorn main:app --host 0.0.0.0 --port 8004 --reload
) > "${LOG_DIR}/api-lecture.log" 2>&1 &
PID_LECTURE=$!
echo "  -> PID: $PID_LECTURE | Logs: .logs/api-lecture.log"

echo "[5/5] Khoi dong Frontend Web (Next.js, Port: 3000)..."
(
    cd "${ROOT_DIR}/apps/web"
    npm run dev -- -H 0.0.0.0
) > "${LOG_DIR}/web.log" 2>&1 &
PID_WEB=$!
echo "  -> PID: $PID_WEB | Logs: .logs/web.log"

echo "$PID_TUTOR" > "${LOG_DIR}/pids.pid"
echo "$PID_OSCE" >> "${LOG_DIR}/pids.pid"
echo "$PID_ADVISOR" >> "${LOG_DIR}/pids.pid"
echo "$PID_LECTURE" >> "${LOG_DIR}/pids.pid"
echo "$PID_WEB" >> "${LOG_DIR}/pids.pid"

echo "=========================================================="
echo "Tat ca cac service da duoc khoi dong ngam thanh cong!"
echo "  - Web Frontend:  http://localhost:3000"
echo "  - API Tutor:     http://localhost:8000/docs"
echo "  - API OSCE:      http://localhost:8001/docs"
echo "  - API Advisor:   http://localhost:8002/healthz"
echo "  - API Lecture:   http://localhost:8004/docs"
echo "=========================================================="
echo "De dung tat ca service, chay: ./stop-dev.sh"

wait
