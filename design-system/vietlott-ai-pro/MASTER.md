# Design System Master — Vietlott AI Pro

## 1. Visual Direction
- **Theme**: Modern Vietlott Crimson & Imperial Gold with Glassmorphism (Supports both **Dark Mode** default and **Light Mode** toggle).
- **UI Framework**: React 18 + Vite + Ant Design 5 (`antd`) + `@ant-design/icons` + Lucide Icons.

## 2. Color Tokens
| Role | Dark Mode | Light Mode | Usage |
| :--- | :--- | :--- | :--- |
| Primary Brand | `#E11D48` | `#E11D48` | Primary buttons, active navigation, Mega 6/45 accent |
| Jackpot Gold | `#F59E0B` / `#FDE047` | `#D97706` / `#F59E0B` | Jackpot prize counters, special balls, VIP tags |
| Power 6/55 Accent | `#F97316` | `#EA580C` | Power 6/55 badges and highlights |
| Max 3D Accent | `#8B5CF6` | `#7C3AED` | Max 3D / Max 3D Pro badges |
| Keno Accent | `#06B6D4` | `#0891B2` | Keno fast-draw badges |
| Surface Background | `#0B0F19` | `#F8FAFC` | Main layout background |
| Glass Card | `rgba(17, 24, 39, 0.78)` | `rgba(255, 255, 255, 0.90)` | Cards, modals, tables |

## 3. Component Rules
- Use `tabular-nums` for all lottery numbers, draw IDs, countdowns, and VND currency amounts.
- Provide smooth hover transitions (`transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1)`).
- Never use raw emojis as functional navigation icons; use `@ant-design/icons`.
