# API — REST (MMS SMT)

Base URL: `/api/v1` · Format: JSON · Auth: `Authorization: Bearer <JWT>`

## 1. Konvensi
**Sukses**
```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 100 } }
```
**Error**
```json
{ "success": false, "error": { "code": "QTY_EXCEEDS_REQUEST", "message": "Qty kitting melebihi qty request", "details": [] } }
```
Paginasi: `?page=1&limit=20&sort=created_at:desc&q=keyword`. Tanggal ISO-8601.

**HTTP:** 200 OK · 201 Created · 400 Validasi · 401 Unauthenticated · 403 Forbidden · 404 · 409 Conflict (rule bisnis) · 422 · 500.

**Kode error bisnis:** `QTY_EXCEEDS_REQUEST`, `PART_NOT_IN_BOM`, `LOT_REQUIRED`, `QR_ALREADY_USED`, `QR_NOT_FOUND`, `QR_VOID`, `KITTING_NOT_READY`, `ISSUE_WITHOUT_QR`, `INSUFFICIENT_STOCK`, `INVALID_STATUS_TRANSITION`.

## 2. Auth
| Method | Path | Deskripsi |
|---|---|---|
| POST | `/auth/login` | `{username,password}` → `{accessToken,refreshToken,user}` |
| POST | `/auth/refresh` | Refresh token |
| POST | `/auth/logout` | |
| GET | `/auth/me` | Profil + permission |

## 3. Master Data
Pola CRUD sama untuk: `materials`, `part-numbers`, `categories`, `suppliers`, `locations`, `machines`, `models`, `users`, `roles`, `kitting-standards`, `qr-templates`.

| Method | Path | Deskripsi |
|---|---|---|
| GET | `/{resource}` | List (paginasi, filter, search) |
| GET | `/{resource}/:id` | Detail |
| POST | `/{resource}` | Buat |
| PUT | `/{resource}/:id` | Ubah |
| DELETE | `/{resource}/:id` | Nonaktifkan (soft) |
| POST | `/{resource}/import` | Import Excel |
| GET | `/{resource}/export` | Export Excel |

BOM: `GET/POST /models/:id/bom`, `PUT/DELETE /models/:id/bom/:bomId`.

## 4. Incoming & Stock
| Method | Path | Deskripsi |
|---|---|---|
| POST | `/incoming` | `{supplierId, partNumberId, lotNo, qty, locationId}` → stok + movement |
| GET | `/incoming` | Daftar penerimaan |
| GET | `/stock` | Stok on-hand per part |
| GET | `/stock/by-location` | Filter `locationId`, `partNumberId` |
| GET | `/stock/by-part/:partNumberId` | Per lot & lokasi |
| POST | `/stock/adjustments` | `{partNumberId, locationId, lotNo, qtyDiff, reason}` |
| POST | `/stock/locks` | Kunci stok |
| DELETE | `/stock/locks/:id` | Lepas kunci |
| GET | `/stock/movements` | Riwayat pergerakan |

## 5. Production Request
| Method | Path | Deskripsi |
|---|---|---|
| POST | `/production-requests` | Buat PR (DRAFT) |
| GET | `/production-requests` | List |
| GET | `/production-requests/:id` | Detail + items + progres kitting |
| PUT | `/production-requests/:id` | Ubah (hanya DRAFT) |
| POST | `/production-requests/:id/submit` | DRAFT → SUBMITTED |
| POST | `/production-requests/:id/cancel` | Batalkan |

Contoh body:
```json
{ "modelId":"…", "lineId":"…", "workOrder":"WO-001", "needDate":"2026-12-05",
  "items":[{"partNumberId":"…","qtyRequest":1200}] }
```

## 6. Kitting & QR
| Method | Path | Deskripsi |
|---|---|---|
| POST | `/kittings` | Buat kitting dari PR |
| GET | `/kittings` | List |
| GET | `/kittings/:id` | Detail + QR |
| PUT | `/kittings/:id` | Ubah (hanya DRAFT) |
| POST | `/kittings/:id/finalize` | DRAFT → KITTED (validasi rule), kurangi stok lokasi gudang |
| POST | `/kittings/:id/qr` | Generate QR (unik, 1 per kitting) |
| POST | `/kittings/:id/qr/print` | Catat cetak / reprint (`print_count++`) |
| POST | `/qr/:code/void` | Void QR + alasan |
| GET | `/qr/:code` | Scan lookup: kitting, isi, status, trace ringkas |

Body kitting:
```json
{ "prId":"…", "warehouseId":"…",
  "items":[{"partNumberId":"…","lotNo":"LOT-A1","qtyKitted":500,"fromLocationId":"…"}] }
```

## 7. Issue, Usage, Return
| Method | Path | Deskripsi |
|---|---|---|
| POST | `/issues` | `{qrCode, lineId}` → ISSUED (tolak jika tanpa QR/ belum KITTED) |
| GET | `/issues` | List |
| POST | `/issues/:id/receive` | Line scan QR → RECEIVED |
| POST | `/usages` | `{issueId, partNumberId, lotNo, qty, machineId}` |
| GET | `/usages` | List |
| POST | `/returns` | `{issueId, partNumberId, lotNo, qty, toLocationId, reason}` (scan QR) |
| GET | `/returns` | List |

## 8. Traceability
| Method | Path | Deskripsi |
|---|---|---|
| GET | `/traceability/qr/:code` | Timeline lengkap |
| GET | `/traceability/lot/:lotNo` | Semua kitting/line/mesin yang memakai lot |
| GET | `/traceability/serial/:serialNo` | Riwayat serial |
| GET | `/traceability/part/:partNumberId` | Filter periode |

Respons timeline:
```json
{ "qrCode":"KIT-…", "events":[
  {"event":"INCOMING","at":"…","location":"WH-A1","qty":5000,"user":"…"},
  {"event":"KITTING","at":"…"}, {"event":"ISSUE","at":"…","line":"SMT-02"},
  {"event":"LINE","at":"…"}, {"event":"MACHINE","machine":"MOUNTER-3"} ] }
```

## 9. Reports (10 laporan)
Semua: `GET /reports/{slug}?from=&to=&lineId=&partNumberId=&format=json|xlsx|pdf`

| Slug | Laporan |
|---|---|
| `incoming-material` | Incoming Material |
| `stock-overview` | Stock Overview |
| `stock-by-location` | Stock by Location |
| `stock-by-part` | Stock by Part Number |
| `issue-to-line` | Issue to Line |
| `shortage` | Shortage / Low Stock |
| `usage-by-line` | Material Usage by Line |
| `usage-by-machine` | Material Usage by Machine |
| `traceability` | Material Traceability |
| `inventory-aging` | Inventory Aging |

Dashboard: `GET /dashboard/summary`.

## 10. Model Change (11 fitur)
| Method | Path | Fitur |
|---|---|---|
| POST | `/model-changes` | Buat (prev & next model, line, jadwal) — #10 |
| GET | `/model-changes`, `/:id` | List/detail |
| GET | `/model-changes/matching?prev=&next=` | #1 Previous ↔ Next Matching |
| GET | `/model-changes/:id/common-parts` | #2 Common Part |
| GET | `/model-changes/:id/preparation-list` | #3 Preparation List |
| GET | `/model-changes/:id/required-material` | #4 Required Material Comparison |
| GET | `/model-changes/:id/excess-material` | #5 Excess Material |
| GET | `/model-changes/:id/history` | #6 History Record |
| GET | `/model-changes/:id/bom-comparison` | #7 BOM Comparison |
| GET | `/model-changes/:id/kitting-suggestion` | #8 Kitting Suggestion |
| GET | `/model-changes/:id/reuse-recommendation` | #9 Material Reuse |
| PUT | `/model-changes/:id/schedule` | #10 Planning & Schedule |
| POST | `/model-changes/:id/submit` | Ajukan validasi |
| POST | `/model-changes/:id/approve` / `/reject` | #11 Validation & Approval |

## 11. Notifikasi, Alert, Audit, Export
| Method | Path | Deskripsi |
|---|---|---|
| GET | `/alerts` | Alert aktif (shortage dll) |
| POST | `/alerts/:id/resolve` | |
| GET | `/notifications` | Milik user |
| POST | `/notifications/:id/read` | |
| GET | `/audit-trails` | Filter user/entity/tanggal (Admin, Management) |
| POST | `/documents` | Upload lampiran |

## 12. Matriks Permission (ringkas)
| Resource | ADMIN | PPIC | WAREHOUSE | LINE | MANAGEMENT |
|---|---|---|---|---|---|
| master | CRUD | R | R | R | R |
| incoming/stock adj | CRUD | R | CRU | – | R |
| PR | CRUD | CRU | R | R | R |
| kitting/QR | CRUD | R | CRU | R | R |
| issue | CRUD | R | C | Receive | R |
| usage/return | CRUD | R | R | C | R |
| traceability/reports | R | R | R | R(terbatas) | R |
| model change | CRUD | CRU | R | – | R + Approve |
| user/role/audit | CRUD | – | – | – | R(audit) |
