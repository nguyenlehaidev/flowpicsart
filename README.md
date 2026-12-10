# FlowPicsart — Hệ thống Quản trị & Tự động hóa Email, Tài khoản Picsart & Credit

Ứng dụng web full-stack (FastAPI + PostgreSQL + ReactJS + SweetAlert2) hỗ trợ quản trị và tự động hóa quy trình:
1. Sinh địa chỉ email & mật khẩu mới.
2. Đăng ký / liên kết tài khoản Picsart thông qua lớp adapter tương thích với **Picsart `gen-ai` CLI** (`https://picsart.com/gen-ai-cli/`).
3. Theo dõi credit, cấp credit cho khách hàng và lưu toàn bộ lịch sử thực thi (`job_logs`).

---

## 1. Cấu trúc thư mục

```text
flowpicsart/
├── docker-compose.yml              # Khởi chạy PostgreSQL 16
├── README.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   │       └── 0001_initial_schema.py
│   ├── app/
│   │   ├── main.py                 # Entrypoint FastAPI + CORS + seed admin
│   │   ├── core/
│   │   │   ├── config.py           # Pydantic Settings
│   │   │   └── security.py         # bcrypt + JWT
│   │   ├── db/
│   │   │   ├── base.py
│   │   │   ├── session.py
│   │   │   └── init_db.py          # Seed tài khoản admin mặc định
│   │   ├── models/                 # SQLAlchemy ORM models (PostgreSQL)
│   │   │   ├── admin_user.py
│   │   │   ├── email_account.py
│   │   │   ├── picsart_account.py
│   │   │   ├── customer_credit.py
│   │   │   └── job_log.py
│   │   ├── schemas/                # Pydantic v2 schemas + PaginatedResponse
│   │   ├── services/
│   │   │   ├── email_service.py         # Sinh email & mật khẩu mạnh
│   │   │   ├── picsart_cli_adapter.py   # Adapter Mock & Subprocess (gen-ai CLI)
│   │   │   └── automation_worker.py     # Worker orchestration & ghi JobLog
│   │   └── api/
│   │       ├── deps.py             # JWT Bearer dependency
│   │       └── v1/
│   │           ├── auth.py
│   │           ├── dashboard.py
│   │           ├── emails.py
│   │           ├── picsart_accounts.py
│   │           ├── customer_credits.py
│   │           ├── job_logs.py
│   │           └── router.py
│   └── tests/
│       ├── conftest.py
│       └── test_api.py
└── frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── api/client.js           # Axios + JWT interceptor
        ├── services/index.js       # Service layer cho từng module
        ├── context/AuthContext.jsx # Quản lý phiên đăng nhập
        ├── utils/swal.js           # SweetAlert2 modal form / detail / confirm / toast
        ├── components/
        │   ├── ProtectedRoute.jsx
        │   ├── Layout/             # AdminLayout, Sidebar, Header
        │   └── Common/             # DataTable, StatusBadge
        └── pages/
            ├── LoginPage.jsx
            ├── DashboardPage.jsx
            ├── EmailsPage.jsx
            ├── PicsartAccountsPage.jsx
            ├── CustomerCreditsPage.jsx
            └── JobLogsPage.jsx
```

---

## 2. Hướng dẫn cài đặt & chạy nhanh

### Bước 1: Khởi chạy PostgreSQL (Docker)
```powershell
docker compose up -d
```

### Bước 2: Chạy Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
- Swagger UI: `http://127.0.0.1:8000/docs`
- Tài khoản quản trị mặc định: `admin` / `admin123`

### Bước 3: Chạy Frontend (ReactJS + Vite)
```powershell
cd frontend
npm install
npm run dev
```
- Truy cập giao diện tại: `http://localhost:5173`

---

## 3. Tích hợp Picsart `gen-ai` CLI

- Mặc định `PICSART_CLI_MODE=mock` để chạy và test toàn bộ luồng mà không cần cài CLI.
- Khi muốn chạy với CLI thật trên Windows:
  1. Cài đặt CLI:
     ```powershell
     irm https://picsart.com/gen-ai-cli/install.ps1 | iex
     ```
     (hoặc `npm install -g @picsart/gen-ai`)
  2. Xác thực phiên CLI:
     ```powershell
     gen-ai login
     gen-ai whoami
     gen-ai credits
     ```
  3. Đặt `PICSART_CLI_MODE=cli` trong `backend/.env` và khởi động lại backend.
