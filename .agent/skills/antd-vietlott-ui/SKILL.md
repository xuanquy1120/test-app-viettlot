---
name: antd-vietlott-ui
description: >-
  Ant Design 5 + Modern Glassmorphism UI/UX Design System for Vietlott AI Pro.
  Use this skill whenever designing, creating, or refactoring React + Ant Design (antd)
  components, pages, dashboards, lottery ball visualizations, or theme tokens.
---

# Ant Design 5 — Vietlott AI Pro Design System Skill

This skill defines the visual language, token system, component recipes, and UX standards for **Vietlott AI Pro** built with **React + Vite + Ant Design 5 (`antd`)**.

## 1. Brand Palette & Theme Tokens (Dark & Light Mode)

- **Primary Crimson (Vietlott Signature Red)**: `#E11D48` (Hover: `#F43F5E`, Active: `#BE123C`)
- **Imperial Jackpot Gold (CTA / Secondary)**: `#F59E0B` (Gradient: `linear-gradient(135deg, #F59E0B 0%, #FBBF24 50%, #D97706 100%)`)
- **Power Ball / Special Accent**: `#FB7185` / Gold Rim `#FDE047`
- **Dark Mode Surfaces**:
  - Background Base: `#0B0F19` (Deep Midnight Slate)
  - Elevated Card / Container: `rgba(17, 24, 39, 0.78)` with `backdrop-filter: blur(16px)`
  - Subtle Border: `rgba(255, 255, 255, 0.08)` (Gold highlight border: `rgba(245, 158, 11, 0.35)`)
- **Light Mode Surfaces**:
  - Background Base: `#F8FAFC`
  - Elevated Card / Container: `rgba(255, 255, 255, 0.88)` with `backdrop-filter: blur(16px)`
  - Subtle Border: `rgba(226, 232, 240, 0.9)`

## 2. Typography & Hierarchy

- **Primary Font**: `'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif`
- **Monospace / Numbers Font (Jackpot counters, Draw IDs, Ball Numbers, Prize Tables)**: `'JetBrains Mono', 'Fira Code', monospace` with `font-variant-numeric: tabular-nums`
- **Jackpot Display**: Bold gradient text (`background: linear-gradient(90deg, #FDE047, #F59E0B, #FB7185); -webkit-background-clip: text; color: transparent;`)

## 3. Ant Design 5 (`ConfigProvider`) Token Configuration

Always configure `ConfigProvider` with `theme.algorithm` switching between `theme.darkAlgorithm` and `theme.defaultAlgorithm`:

```tsx
token: {
  colorPrimary: '#E11D48',
  colorInfo: '#E11D48',
  colorSuccess: '#10B981',
  colorWarning: '#F59E0B',
  colorError: '#EF4444',
  borderRadius: 14,
  borderRadiusLG: 18,
  fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif",
}
```

## 4. Signature UI Components Guidelines

1. **3D Sphere Lottery Balls (`LotteryBall`)**:
   - Render with radial 3D glossy gradient, inner specular highlight, subtle drop shadow, and `tabular-nums` bold typography.
   - Distinguish normal balls (Crimson Red `#E11D48` or Royal Blue `#2563EB` or Amber `#D97706` depending on game mode) and special Power 6/55 bonus ball (Gold/Emerald with glowing ring).
2. **Jackpot Hero Banner**:
   - Glassmorphic card with animated glowing aura, live countdown timer to the next draw (18:00), and real-time formatted VND jackpot values (`125.450.000.000 đ`).
3. **Interactive Ticket Builder & Checker**:
   - Grid of selectable numbers (1–45 or 1–55) with instant visual feedback, "Chọn nhanh (Quick Pick)", "AI Gợi ý (Smart Pick)", and live ticket preview slip formatted like an authentic modern Vietlott ticket.
4. **Analytics & AI Soi Cầu Cards**:
   - Hot/Cold number badges, overdue cycle bars (`Chu kỳ chưa về`), odd/even ratio, sum distribution, and AI-weighted recommendation cards.
