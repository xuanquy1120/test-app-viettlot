---
trigger: always_on
description: UI/UX & Fullstack Architecture Standards for Vietlott AI Pro
---

# Vietlott AI Pro — Workspace UI/UX & Engineering Rules

1. **Design System Compliance**:
   - Follow `.agent/skills/antd-vietlott-ui/SKILL.md` and `.agent/skills/ui-ux-pro-max/SKILL.md` for all frontend components.
   - Maintain full compatibility with both **Dark Mode** (`theme.darkAlgorithm`) and **Light Mode** (`theme.defaultAlgorithm`) in Ant Design 5.
   - Use 3D glossy sphere visuals for lottery balls (`Mega 6/45`, `Power 6/55`, `Max 3D`, `Keno`).
   - Format all VND currency values clearly (e.g., `48.520.000.000 ₫`) with `font-variant-numeric: tabular-nums`.
2. **Tech Stack**:
   - Package manager: `pnpm` (workspace monorepo with `backend` and `frontend`).
   - Backend: Node.js + Express + Mongoose (`mongodb://127.0.0.1:27017/vietlott_ai`).
   - Frontend: React + Vite + Ant Design 5 (`antd`) + `@ant-design/icons`.
