# ARCHITECTURE — MMS SMT

## 1. Tech Stack
| Layer | Pilihan |
|---|---|
| Frontend | React 18 + TypeScript + Vite |
| UI | Tailwind CSS + shadcn/ui (atau Radix), Lucide icons |
| State/Data | TanStack Query (server state), Zustand (UI state) |
| Form/Validasi | React Hook Form + Zod |
| Routing | React Router |
| Charts | Recharts |
| QR | `qrcode` (generate), `html5-qrcode` / scanner USB (scan) |
| Backend | Node.js + Express (TypeScript) |
| ORM | Prisma |
| Database | PostgreSQL |
| Auth | JWT (access + refresh) + RBAC |
| Export | `exceljs` (Excel), `pdfmake` (PDF) |
| Deploy | Docker Compose (web, api, db, nginx) |

> Catatan: jika ingin full-stack serverless, backend + DB bisa diganti Supabase (Postgres + Auth + RLS) tanpa mengubah skema di DATABASE.md.

## 2. Diagram Arsitektur
```mermaid
flowchart LR
  subgraph Client
    WEB[React SPA]
    SCN[QR Scanner / Kamera]
    PRN[Label Printer]
  end
  WEB -->|HTTPS REST/JSON| API[Express API]
  SCN --> WEB
  WEB --> PRN
  API --> AUTH[Auth & RBAC]
  API --> SVC[Service Layer]
  SVC --> DB[(PostgreSQL)]
  SVC --> JOB[Job/Scheduler: alert shortage]
  JOB --> NTF[Notifikasi in-app/email]
  SVC --> FILE[Export Excel/PDF]
```

## 3. Struktur Folder
```
mms-smt/
├─ apps/
│  ├─ web/                  # React + Vite
│  │  └─ src/
│  │     ├─ app/            # router, providers
│  │     ├─ features/
│  │     │  ├─ master/ ├─ incoming/ ├─ stock/ ├─ pr/
│  │     │  ├─ kitting/ ├─ qr/ ├─ issue/ ├─ usage/ ├─ return/
│  │     │  ├─ traceability/ ├─ reports/ ├─ model-change/
│  │     │  └─ admin/ (user, role, audit)
│  │     ├─ components/     # UI reusable
│  │     ├─ lib/            # api client, utils
│  │     └─ types/
│  └─ api/                  # Express
│     └─ src/
│        ├─ modules/<modul>/ (routes, controller, service, schema)
│        ├─ middlewares/ (auth, rbac, error, audit)
│        ├─ jobs/
│        ├─ prisma/
│        └─ utils/
├─ docker-compose.yml
└─ docs/ (file .md ini)
```

## 4. Layering Backend
Route → Controller (validasi Zod) → Service (business rules, transaksi) → Repository/Prisma → PostgreSQL.
- Semua operasi stok dilakukan dalam **DB transaction**.
- Middleware `audit` otomatis mencatat aksi mutasi ke `audit_trail`.
- Middleware `rbac` memeriksa permission per endpoint.

## 5. Modul
| Modul | Tanggung jawab |
|---|---|
| master | CRUD master data |
| incoming | Penerimaan material, put-away |
| stock | Stok on-hand, by location, lock, serial, balance, movement |
| pr | Production Request |
| kitting | Kitting header/detail, validasi qty vs PR/BOM |
| qr | Generate, print, void, scan QR |
| issue | Issue to line |
| usage/return | Backflush/usage & return |
| traceability | Query & timeline history |
| report | 10 laporan + export |
| model-change | 11 fitur model change |
| notification | Alert shortage, notifikasi |
| admin | User, role, audit |

## 6. Keamanan
- JWT + refresh token, password hash (argon2/bcrypt).
- RBAC berbasis permission; semua endpoint wajib auth.
- Validasi input (Zod) di FE & BE; query via Prisma (anti SQL injection).
- Rate limiting login, CORS terbatas, HTTPS.
- Audit trail immutable (append-only).

## 7. Non-Functional
- Respons scan QR < 2 detik; list report < 3 detik (paginasi server-side).
- Index pada `qr_code`, `part_no`, `lot_no`, `created_at`.
- Backup DB harian; retensi audit minimal 1 tahun.
- Real-time ringan: polling TanStack Query (10–30 dtk) atau SSE untuk alert.

## 8. Environment
`DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN`, `PORT`.
