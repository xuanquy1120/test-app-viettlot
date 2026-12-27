# Vietlott AI Pro

Hệ thống tra cứu kết quả xổ số điện toán Vietlott (Power 6/55, Mega 6/45, Max 3D / 3D+ / 3D Pro, Keno), phân tích thống kê & soi cầu AI, giả lập mua vé, trường quay 3D và trung tâm bảo mật WAF.

## Cấu trúc Monorepo

- `backend/` — Node.js (ESM) + Express + Mongoose (MongoDB) + WAF/Security Middleware
- `frontend/` — React 18 + Vite 6 + Ant Design 5 + Three.js + Sass
- `deploy/` — Cấu hình Nginx chống lộ IP gốc (`nginx-anti-ip-leak.conf`)
- `design-system/` — Tài liệu hệ thống giao diện (`MASTER.md`)

## Yêu cầu môi trường

- Node.js >= 20
- `pnpm`
- MongoDB (mặc định `mongodb://127.0.0.1:27017/vietlott_ai`)

## Cài đặt & Khởi chạy

1. Cài đặt dependencies:
   ```bash
   pnpm install
   ```

2. Tạo file cấu hình `backend/.env` từ mẫu `backend/.env.example`:
   ```bash
   cp backend/.env.example backend/.env
   ```

3. Chạy đồng thời Backend (`:5000`) và Frontend (`:5173`):
   ```bash
   pnpm dev
   ```

4. Build production cho Frontend:
   ```bash
   pnpm build
   ```
