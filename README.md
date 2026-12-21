# Suparmall Workforce Prototype

Frontend prototype for **Suparmall Workforce OS** — a Suparmall-branded workforce operations console.

## What's included
- React + Vite + TypeScript frontend demo/prototype
- Suparmall branding (indigo / terra / emerald green)
- Responsive login and workforce console UI (desktop + mobile)
- Built to connect to the Suparmall Workforce OS API (`/api/v1`)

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
Create a `.env` file:
```env
VITE_API_BASE_URL=http://localhost:4000/api/v1
```

## Deploy (Vercel)
- Framework preset: **Vite**
- Build command: `npm run build`
- Output directory: `dist`
- Add env var `VITE_API_BASE_URL` pointing to your backend API.
- `vercel.json` is included for SPA route rewrites.

## Notes
This repository is the **prototype/frontend demo**. The full operating system (frontend + backend) is in the main operating-system repository.