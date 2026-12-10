## Mô tả thay đổi
<!-- Tóm tắt ngắn gọn tính năng hoặc lỗi được xử lý trong PR này -->

## Loại thay đổi
- [ ] Tính năng mới (`feat`)
- [ ] Sửa lỗi (`fix`)
- [ ] Tái cấu trúc / tối ưu (`refactor`)
- [ ] Tài liệu / cấu hình / CI (`docs` / `chore` / `ci`)

## Cách kiểm thử
<!-- Nêu các bước hoặc lệnh đã chạy để kiểm chứng -->
- [ ] Backend tests: `cd backend && pytest -v`
- [ ] Frontend build: `cd frontend && npm run build`

## Checklist trước khi merge
- [ ] Không commit file `.env`, key/token, database local hoặc `node_modules`/`.venv`
- [ ] GitHub Actions CI (`Backend Tests` & `Frontend Build`) đều **PASS**
- [ ] Đã cập nhật tài liệu / migration Alembic (nếu thay đổi DB schema)
