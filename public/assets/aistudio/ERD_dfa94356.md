# ERD — MMS SMT

Grup tabel: **Master**, **Inventory**, **Transaction**, **Traceability**, **Model Change**, **System** (sesuai roadmap Phase 1).

## 1. ERD Inti (Mermaid)
```mermaid
erDiagram
  M_CATEGORY ||--o{ M_MATERIAL : has
  M_SUPPLIER ||--o{ M_MATERIAL : supplies
  M_MATERIAL ||--o{ M_PART_NUMBER : has
  M_MODEL ||--o{ M_BOM : has
  M_PART_NUMBER ||--o{ M_BOM : used_in
  M_ROLE ||--o{ M_USER : assigned
  M_LOCATION ||--o{ M_MACHINE : contains

  M_PART_NUMBER ||--o{ T_STOCK : stocked
  M_PART_NUMBER ||--o{ T_STOCK_BY_LOCATION : at
  M_LOCATION ||--o{ T_STOCK_BY_LOCATION : holds
  T_STOCK_BY_LOCATION ||--o{ T_STOCK_SERIAL : tracks
  T_STOCK_BY_LOCATION ||--o{ T_STOCK_LOCK : locked_by

  M_MODEL ||--o{ T_PR : requested_for
  T_PR ||--|{ T_PR_DETAIL : contains
  T_PR ||--o{ T_KITTING_HEADER : fulfilled_by
  T_KITTING_HEADER ||--|{ T_KITTING_DETAIL : contains
  T_KITTING_HEADER ||--|| T_QR_LABEL : labeled
  T_KITTING_HEADER ||--o{ T_ISSUE_TO_LINE : issued
  T_ISSUE_TO_LINE ||--o{ T_USAGE : consumed
  T_ISSUE_TO_LINE ||--o{ T_RETURN : returned
  M_PART_NUMBER ||--o{ T_STOCK_MOVEMENT : moves
  M_PART_NUMBER ||--o{ T_ADJUSTMENT : adjusted

  T_QR_LABEL ||--o{ T_TRACE_HEADER : traced
  T_TRACE_HEADER ||--|{ T_TRACE_DETAIL : events
  T_TRACE_HEADER ||--o{ T_LOCATION_HISTORY : locs
  T_TRACE_HEADER ||--o{ T_LINE_HISTORY : lines
  T_TRACE_HEADER ||--o{ T_SERIAL_TRACKING : serials

  M_MODEL ||--o{ T_MODEL_CHANGE : from_to
  T_MODEL_CHANGE ||--|{ T_MODEL_CHANGE_DETAIL : items
  T_MODEL_CHANGE ||--o{ T_MODEL_CHANGE_APPROVAL : approvals
  T_MODEL_CHANGE ||--o{ T_MODEL_CHANGE_HISTORY : logs

  M_USER ||--o{ T_AUDIT_TRAIL : acts
  M_USER ||--o{ T_NOTIFICATION : receives
  M_PART_NUMBER ||--o{ T_ALERT : triggers
```

## 2. Relasi Kunci
| Relasi | Kardinalitas | Catatan |
|---|---|---|
| PR → PR Detail | 1:N | Item per part |
| PR → Kitting Header | 1:N | Satu PR bisa banyak kitting (partial) |
| Kitting Header → Kitting Detail | 1:N | Item & lot |
| Kitting Header → QR Label | 1:1 | **QR hanya untuk 1 kitting** |
| Kitting Header → Issue | 1:N | Normalnya 1 |
| Issue → Usage / Return | 1:N | Backflush & return |
| QR Label → Trace Header | 1:1 | Titik awal traceability |
| Model Change → Detail/Approval/History | 1:N | |

## 3. Daftar Entitas per Grup
- **Master:** M_Material, M_PartNumber, M_Category, M_Supplier, M_Location, M_Machine, M_User, M_Role, M_Model, M_BOM, M_KittingStandard, M_QRTemplate
- **Inventory:** T_Stock, T_StockByLocation, T_StockLock, T_StockSerial, T_StockBalance
- **Transaction:** T_PR, T_PRDetail, T_KittingHeader, T_KittingDetail, T_QRLabel, T_IssueToLine, T_StockMovement, T_Usage, T_Return, T_Adjustment, T_Incoming
- **Traceability:** T_TraceHeader, T_TraceDetail, T_SerialTracking, T_LocationHistory, T_LineHistory
- **Model Change:** T_ModelChange, T_ModelChangeDetail, T_ModelChangeApproval, T_ModelChangeHistory
- **System:** T_Alert, T_Notification, T_AuditTrail, T_Document

> DDL lengkap ada di DATABASE.md. Konvensi: snake_case di database, PK `id` (UUID), semua tabel punya `created_at`, `created_by`.
