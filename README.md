# GarmentIQ

**Smart Garments Business Analytics & Automation Platform**

GarmentIQ is a portfolio demonstration showing how SQL, Python, analytics, Excel reporting, and automation concepts can support garment-retail operations. It combines a responsive React dashboard with a FastAPI service and a local SQLite database. The sample company, suppliers, customers, orders, and inventory are fictional; no real company system is integrated.

> **Portfolio demo:** This project is not a production-ready ERP or a source of business forecasts. Financial amounts are fictional demo values.

## Overview

Garment businesses need a reliable view of stock, sales, orders, and reporting without reconciling separate spreadsheets manually. GarmentIQ demonstrates a local workflow where these views share one database and data rules.

### Project objectives

- Turn product, order, and stock records into useful operational measures.
- Show completed-order sales performance alongside current inventory health.
- Demonstrate validated stock adjustments and consistent order-status updates.
- Generate downloadable Excel and CSV reports from application data.
- Provide explainable rule-based recommendations and a database-grounded demo assistant.

## Features

| Area | Included |
|---|---|
| Dashboard | Date-filtered KPIs and previous-period comparisons, revenue by day/category, order activity, inventory health, top products, stock alerts, and recent orders |
| Inventory | Search, category/status filters, sorting, pagination, product create/edit, non-negative stock adjustments, and movement history |
| Sales analytics | Date/category filters, daily/monthly trends, category performance, best- and slow-moving products, and a labelled demo target |
| Orders | Searchable and filterable order list, details, status updates, and stock changes when order completion is reversed or applied |
| Reports | On-demand sales, inventory, low-stock, and product-performance Excel/CSV downloads |
| Smart insights | Rule-based observations with periods, reasons, and separate recommended actions |
| Business assistant | Deterministic database-query fallback by default; optional backend-configured OpenAI-compatible provider |
| Settings | Company profile, persistent display currency, light/dark/system theme, and confirmed sample-data reset |
| Responsive UI | Desktop, tablet, and mobile layouts; reduced-motion support; loading, empty, error, and toast states |

Currency is a **display preference**, not an exchange-rate conversion. Selecting INR changes number formatting (including Indian digit grouping) but leaves the fictional numeric sample amounts unchanged.

## Screenshots

Screenshots are not included yet. The available browser capture tool can show screenshots but cannot save them into this workspace, and I did not add fabricated or placeholder images. To add genuine screenshots before publishing:

1. Start GarmentIQ using the steps below and open it in a desktop browser.
2. Capture the dashboard, inventory, sales analytics, orders/reports, assistant, and settings views with **Win + Shift + S**.
3. Save the captured images as `dashboard.png`, `inventory.png`, `sales-analytics.png`, `orders-reports.png`, `assistant.png`, and `settings-currency.png` in `screenshots/`.
4. Add the image links to this section using relative paths, such as `![GarmentIQ dashboard](screenshots/dashboard.png)`.

The app itself can be previewed at `http://localhost:5173/` after startup.

## Technology

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, React Router, Framer Motion, Lucide React, Recharts |
| Backend | Python, FastAPI, Pydantic, SQLAlchemy |
| Data and reporting | SQLite, Pandas, openpyxl |
| Tests | Vitest, Testing Library, pytest |

## Architecture

```text
Browser
  └── React/Vite SPA (frontend/)
        └── /api requests through the Vite development proxy
              └── FastAPI REST API (backend/app/)
                    └── SQLAlchemy → SQLite demo database
                    └── Pandas/openpyxl → CSV and Excel reports
```

The Vite development server proxies `/api` to `http://127.0.0.1:8000`. The FastAPI app creates database tables and seeds fictional data on first startup when the product table is empty. Dashboard and report calculations use the same local database.

## Requirements

- Node.js `^20.19.0`, `^22.13.0`, or `>=24.0.0` and npm
- Python 3.10 or later
- Windows PowerShell for the commands below

## Setup on Windows

Run these commands from the project root:

```powershell
npm --prefix frontend install
Copy-Item backend\.env.example backend\.env
py -3 -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
```

If PowerShell blocks activation, use the venv interpreter directly instead:

```powershell
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

### Start the backend

In a PowerShell terminal from the project root:

```powershell
.\backend\.venv\Scripts\Activate.ps1
Set-Location backend
uvicorn app.main:app --reload
```

The API is at `http://127.0.0.1:8000`; interactive API documentation is at `http://127.0.0.1:8000/docs`.

### Start the frontend

Open a second terminal at the project root:

```powershell
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). If that port is in use, Vite may choose another available port.

## Environment configuration

`backend\.env.example` lists the backend's supported variables. Copy it to `backend\.env` for local overrides. Never commit `.env` or paste provider credentials into frontend code.

| Variable | Purpose | Default |
|---|---|---|
| `DATABASE_URL` | SQLAlchemy database connection | `sqlite:///./garmentiq.db` |
| `FRONTEND_ORIGIN` | Allowed local frontend origin for CORS | `http://localhost:5173` |
| `COMPANY_NAME` | Initial demo company name | `Northstar Garments` |
| `CURRENCY` | Initial display currency | `KWD` |
| `LOW_STOCK_THRESHOLD` | Global low-stock minimum used with product reorder levels | `8` |
| `SLOW_MOVING_DAYS` | Review window for slow-moving stock | `30` |
| `MONTHLY_REVENUE_TARGET` | Labelled demo target for sales analytics | `5000` |
| `LLM_API_KEY` | Optional assistant-provider secret; backend only | unset |
| `LLM_BASE_URL` | Optional OpenAI-compatible API base URL | unset |
| `LLM_MODEL` | Optional provider model name | unset |

The assistant works without provider credentials. It uses deterministic, supported database queries in demo mode. Configure all three `LLM_*` values to enable the optional provider. The model is not allowed to execute SQL, code, or tools; provider failures are reported rather than silently replaced by demo answers.

## Database and demo data

The local database is created at `backend\garmentiq.db` when starting the API from the `backend` directory. Seed records are fictional and repeatable.

To restore the sample catalogue and settings, use **Settings → Reset data** and confirm. Alternatively, stop the API and delete `backend\garmentiq.db`; it will be recreated and seeded on next startup. Do not delete the database while the backend is running.

## Tests and production build

From the project root:

```powershell
npm run build
npm run lint
npm test
.\backend\.venv\Scripts\python.exe -m pytest backend\tests -q
```

Frontend scripts are defined at the root and delegate to the frontend package. Backend tests use an isolated in-memory SQLite database.

## Project structure

```text
.
├── backend/
│   ├── app/                 # API routes, models, validation, DB, and seed logic
│   ├── tests/               # FastAPI and business-rule tests
│   ├── .env.example         # Safe backend environment template
│   └── requirements.txt
├── frontend/
│   ├── src/                 # React app, routes/pages, components, API and tests
│   ├── package.json
│   └── vite.config.ts
├── .gitignore
├── package.json             # Root convenience scripts
└── README.md
```

## Security and limitations

- This is a local portfolio demo, **not** a production-ready enterprise system.
- No authentication or role-based authorization is implemented.
- Use only fictional data in public demos. No live garments-company integration is included.
- Keep provider credentials in `backend\.env`, never in frontend code or Git.
- SQLite is suitable for the local demo, not concurrent production workloads.
- Revenue includes completed orders only; cancelled and processing orders are excluded.
- Inventory value uses current product cost. Historic cost accounting, returns/refunds, and exchange-rate conversion are not modelled.
- Reports are manual/on-demand; scheduled delivery is not implemented.
- Before production, add deployment-grade identity/access controls, TLS, migrations/backups, audit/retention, monitoring, data reconciliation/integrations, and reviewed AI-provider privacy and rate-limit controls.

## Future enhancements

- Add genuine app screenshots and a short demo walkthrough.
- Add import/reconciliation workflows for product and sales data.
- Add user authentication and role-specific access.
- Add reviewed historical cost, returns, and currency conversion support.
- Add scheduled report delivery with a monitored job queue.

## Author

**Nafeeza** — developer and portfolio project owner  
GitHub: [@unafeezaofficial1-cell](https://github.com/unafeezaofficial1-cell)

No license has been selected for this project yet. Add a license after choosing the terms under which others may reuse the code.
