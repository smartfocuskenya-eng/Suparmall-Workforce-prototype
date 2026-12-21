# Suparmall Workforce Prototype

Standalone frontend prototype for **Suparmall Workforce OS** — a Suparmall-branded workforce operations console.

## What's included
- React + Vite + TypeScript frontend demo/prototype
- **Standalone demo mode with built-in demo data** (works on Vercel with no backend)
- Suparmall branding (indigo / terra / emerald green)
- Responsive login and workforce console UI (desktop + mobile)
- Demo modules: dashboard, employees, departments, projects, tasks, calendar, attendance, leave, timesheets, daily reports, field ops, approvals, comms, notifications, reports, agent, admin, audit

## Demo login
Demo mode is enabled by default (`VITE_DEMO_MODE=true`).  
Open the app and sign in with **any email/password** to explore the demo.

## Run locally
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Environment
```env
# Standalone demo (default)
VITE_DEMO_MODE=true

# To connect a real backend instead:
# VITE_DEMO_MODE=false
# VITE_API_BASE_URL=https://your-api-domain/api/v1
```

## Deploy (Vercel)
- Framework preset: **Vite**
- Build command: `npm run build`
- Output directory: `dist`
- `vercel.json` is included for SPA route rewrites.
- For a fully working standalone demo on Vercel, keep `VITE_DEMO_MODE=true`.

## Notes
This repository is the **prototype/demo**. The full operating system (frontend + backend, real workflows) is in the main operating-system repository.