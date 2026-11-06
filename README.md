# HMU-Tutor (vMedTAS)

Hệ thống cố vấn và lượng giá học tập y khoa trực tuyến (Nafosted-2026).

## Cấu trúc dự án (Monorepo)

```text
HMU-Tutor/
├── apps/
│   ├── web/               # Frontend Next.js (App Router, Tailwind CSS)
│   ├── api-tutor/         # Backend HMU-Tutor (FastAPI, Mini-CEX, Quiz, Learning Profile)
│   └── api-osce/          # Backend OSCE Engine (FastAPI, Trạm thi, Video Checkpoint, Audio STT/TTS)
├── docs/                  # Tài liệu kiến trúc và hướng dẫn
├── .gitignore
└── README.md
```

## Hướng dẫn chạy môi trường cục bộ (Local Development)

### 1. Frontend Web (`apps/web`)
```bash
cd apps/web
npm install
npm run dev
# Web chạy tại: http://localhost:3000
```

### 2. Backend Tutor Core (`apps/api-tutor`)
```bash
cd apps/api-tutor
pip install -r requirements.txt
uvicorn main:app --port 8000 --reload
# API Docs tại: http://localhost:8000/docs
```

### 3. Backend OSCE Engine (`apps/api-osce`)
```bash
cd apps/api-osce
pip install -r requirements.txt
uvicorn app:app --port 8001 --reload
# API Docs tại: http://localhost:8001/docs
```
