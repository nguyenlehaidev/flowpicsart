# Quy trình Git & Merge Code — FlowPicsart

## 1. Chiến lược nhánh (Branching Strategy)

| Nhánh | Mục đích | Quy tắc |
|---|---|---|
| `main` | Bản ổn định / production | Không push trực tiếp; chỉ merge từ `dev` (hoặc `hotfix/*`) sau khi CI xanh |
| `dev` | Nhánh tích hợp phát triển | Nhận PR từ các nhánh tính năng/sửa lỗi |
| `feat/<ten>` | Phát triển tính năng mới | Tách từ `dev`, tạo PR merge vào `dev` |
| `fix/<ten>` | Sửa lỗi | Tách từ `dev`, tạo PR merge vào `dev` |
| `hotfix/<ten>` | Sửa lỗi khẩn cấp trên production | Tách từ `main`, merge vào cả `main` và `dev` |

---

## 2. Quy ước Commit (Conventional Commits)

```text
<type>(<scope>): <mô tả ngắn>
```

Các `type` phổ biến:
- `feat`: Thêm tính năng mới
- `fix`: Sửa lỗi
- `refactor`: Tái cấu trúc code không đổi hành vi
- `test`: Bổ sung hoặc cập nhật test
- `docs`: Cập nhật tài liệu
- `ci`: Cập nhật workflow CI/CD
- `chore`: Công việc cấu hình, bảo trì

Ví dụ:
```text
feat(picsart): add logout action to CLI adapter
fix(emails): handle empty inbox response
ci: add backend pytest and frontend build workflow
```

---

## 3. Quy trình chuẩn để Merge Code

### Bước 1: Tạo nhánh làm việc từ `dev`
```powershell
git checkout dev
git pull origin dev
git checkout -b feat/ten-tinh-nang
```

### Bước 2: Kiểm tra local trước khi commit
```powershell
# Backend test
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend build
cd ..\frontend
npm run build
```

### Bước 3: Commit và Push nhánh
```powershell
git status
git add <files>
git commit -m "feat(scope): mo ta thay doi"
git push -u origin feat/ten-tinh-nang
```

### Bước 4: Tạo Pull Request & Merge
1. Mở Pull Request từ `feat/ten-tinh-nang` → `dev` (điền đầy đủ theo mẫu PR).
2. Chờ **GitHub Actions CI** (`Backend Tests` và `Frontend Build`) chạy **PASS**.
3. Review code và **Squash and merge** (hoặc **Merge**) vào `dev`.
4. Khi sẵn sàng phát hành, tạo PR từ `dev` → `main` và merge sau khi CI xanh.

---

## 4. Khuyến nghị bảo vệ nhánh trên GitHub

Vào **Settings → Branches → Branch protection rules** cho nhánh `main`:
- Bật **Require a pull request before merging**.
- Bật **Require status checks to pass before merging**, chọn:
  - `Backend Tests (FastAPI + pytest)`
  - `Frontend Build (React + Vite)`
