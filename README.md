# Suparmall Workforce Prototype

Frontend prototype for **Suparmall Workforce OS** (Suparmall-branded workforce operations console).

## What this is
- React + Vite + TypeScript frontend demo/prototype.
- Suparmall branding (indigo/terra/green), responsive login and dashboard UI.
- Built to connect to the Suparmall Workforce OS API (/api/v1).

## Run locally
`ash
npm install
npm run dev
`

For a production build:
`ash
npm run build
npm run preview
`

## API connection
Set the API base URL in .env:
`env
VITE_API_BASE_URL=http://localhost:4000/api/v1
`

## Notes
- This repository is the **prototype/frontend demo**.
- The full operating system (frontend + backend) is maintained in the main operating-system repository.
