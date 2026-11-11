# HMU-Tutor (vMedTAS)

Hệ thống cố vấn và lượng giá học tập y khoa trực tuyến (Nafosted-2026).

## Cấu trúc dự án (Monorepo)

```text
HMU-Tutor/
├── apps/
│   ├── web/               # Frontend Next.js 16 (App Router, Tailwind CSS)
│   ├── api-tutor/         # Backend HMU-Tutor (FastAPI, Mini-CEX, Quiz, Learning Profile)
│   ├── api-osce/          # Backend OSCE Engine (FastAPI, Trạm thi, Audio STT/TTS)
│   └── api-advisor/       # Backend Cố vấn học tập ảo đa tác tử (Go Gin, MiniRAG, Neo4j, MongoDB)
├── docker-compose.yml     # Khởi chạy toàn bộ hệ thống bằng Docker
├── docs/                  # Tài liệu kiến trúc và hướng dẫn
├── .gitignore
└── README.md
```

## Các cổng dịch vụ (Port Mapping)

| Dịch vụ | Công nghệ | Cổng (Port) | Đường dẫn tài liệu / Web |
| :--- | :--- | :---: | :--- |
| **`web`** | Next.js 16 | **3000** | http://localhost:3000 |
| **`api-tutor`** | Python FastAPI | **8000** | http://localhost:8000/docs |
| **`api-osce`** | Python FastAPI | **8001** | http://localhost:8001/docs |
| **`api-advisor`** | Go (Golang) | **8002** | http://localhost:8002/healthz |
| **`neo4j`** | Graph DB | **7474** (Web UI) / **7687** (Bolt) | http://localhost:7474 |
| **`mongo`** | MongoDB | **33034** | mongodb://localhost:33034 |

---

## Hướng dẫn chạy hệ thống

### Cách 1: Khởi chạy bằng Docker Compose (Khuyến nghị)

Khởi động các dịch vụ phụ trợ và backend cố vấn:
```bash
# Khởi động Neo4j (Đồ thị tri thức)
docker run -d \
  --name hmu-neo4j-kg \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/12345678 \
  -v ~/HMU/neo4j_data:/data \
  neo4j:5-community

# Khởi chạy toàn bộ microservices HMU bằng Docker Compose
docker compose up -d
```

---

### Cách 2: Khởi chạy từng dịch vụ cục bộ (Local Development)

#### 1. Khởi chạy Backend Cố vấn học tập ảo (`apps/api-advisor`) - Go
Đảm bảo đã cấu hình file `apps/api-advisor/.env` kết nối MongoDB và Neo4j:
```bash
cd apps/api-advisor
go run cmd/server/main.go
# Service lắng nghe tại: http://localhost:8002
```

#### 2. Khởi chạy Backend Tutor Core (`apps/api-tutor`) - Python
```bash
cd apps/api-tutor
pip install -r requirements.txt
uvicorn main:app --port 8000 --reload
# API Docs tại: http://localhost:8000/docs
```

#### 3. Khởi chạy Backend OSCE Engine (`apps/api-osce`) - Python
```bash
cd apps/api-osce
pip install -r requirements.txt
uvicorn app:app --port 8001 --reload
# API Docs tại: http://localhost:8001/docs
```

#### 4. Khởi chạy Frontend Web (`apps/web`) - Next.js
```bash
cd apps/web
npm install
npm run dev
# Web truy cập tại: http://localhost:3000 (Màn hình cố vấn: http://localhost:3000/advisor)
```
