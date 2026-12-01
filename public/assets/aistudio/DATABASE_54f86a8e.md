# DATABASE — PostgreSQL (MMS SMT)

Konvensi: `snake_case`, PK `id uuid default gen_random_uuid()`, timestamp `timestamptz`, soft-delete `is_active` untuk master. Aktifkan `CREATE EXTENSION IF NOT EXISTS pgcrypto;`

## 1. Enum
```sql
CREATE TYPE pr_status AS ENUM ('DRAFT','SUBMITTED','KITTING','ISSUED','CLOSED','CANCELLED');
CREATE TYPE kitting_status AS ENUM ('DRAFT','KITTED','ISSUED','CLOSED','CANCELLED');
CREATE TYPE qr_status AS ENUM ('ACTIVE','USED','VOID');
CREATE TYPE movement_type AS ENUM ('INCOMING','PUTAWAY','KITTING','ISSUE','USAGE','RETURN','ADJUSTMENT','TRANSFER');
CREATE TYPE location_type AS ENUM ('WAREHOUSE','LINE','AREA');
CREATE TYPE mc_status AS ENUM ('DRAFT','PLANNED','SUBMITTED','APPROVED','REJECTED','DONE');
CREATE TYPE alert_type AS ENUM ('SHORTAGE','LOW_STOCK','AGING','QR_ERROR');
```

## 2. Master
```sql
CREATE TABLE m_role (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,           -- ADMIN, PPIC, WAREHOUSE, LINE, MANAGEMENT
  name text NOT NULL,
  permissions jsonb NOT NULL DEFAULT '[]'
);

CREATE TABLE m_user (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text UNIQUE NOT NULL,
  full_name text NOT NULL,
  email text,
  password_hash text NOT NULL,
  role_id uuid NOT NULL REFERENCES m_role(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE m_category (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL, name text NOT NULL
);

CREATE TABLE m_supplier (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL, name text NOT NULL, contact text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE m_material (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  category_id uuid REFERENCES m_category(id),
  supplier_id uuid REFERENCES m_supplier(id),
  uom text NOT NULL DEFAULT 'PCS',
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE m_part_number (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part_no text UNIQUE NOT NULL,
  material_id uuid NOT NULL REFERENCES m_material(id),
  description text,
  min_stock numeric(14,3) NOT NULL DEFAULT 0,
  is_serialized boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE m_location (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL, name text NOT NULL,
  type location_type NOT NULL,
  parent_id uuid REFERENCES m_location(id),
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE m_machine (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL, name text NOT NULL,
  line_location_id uuid NOT NULL REFERENCES m_location(id),
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE m_model (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL, name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE m_bom (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id uuid NOT NULL REFERENCES m_model(id),
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  qty_per numeric(14,4) NOT NULL CHECK (qty_per > 0),
  ref_designator text,
  UNIQUE (model_id, part_number_id)
);

CREATE TABLE m_kitting_standard (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id uuid REFERENCES m_model(id),
  part_number_id uuid REFERENCES m_part_number(id),
  std_qty numeric(14,3), container_type text, notes text
);

CREATE TABLE m_qr_template (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  prefix text NOT NULL DEFAULT 'KIT',
  layout jsonb NOT NULL,               -- field & ukuran label
  is_default boolean NOT NULL DEFAULT false
);
```

## 3. Inventory
```sql
CREATE TABLE t_stock (                  -- on hand total per part
  part_number_id uuid PRIMARY KEY REFERENCES m_part_number(id),
  qty_on_hand numeric(14,3) NOT NULL DEFAULT 0 CHECK (qty_on_hand >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_stock_by_location (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  location_id uuid NOT NULL REFERENCES m_location(id),
  lot_no text NOT NULL DEFAULT '-',
  qty numeric(14,3) NOT NULL DEFAULT 0 CHECK (qty >= 0),
  received_at timestamptz,             -- untuk aging
  UNIQUE (part_number_id, location_id, lot_no)
);

CREATE TABLE t_stock_lock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_by_location_id uuid NOT NULL REFERENCES t_stock_by_location(id),
  qty numeric(14,3) NOT NULL CHECK (qty > 0),
  reason text, ref_type text, ref_id uuid,
  locked_at timestamptz NOT NULL DEFAULT now(), released_at timestamptz
);

CREATE TABLE t_stock_serial (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  serial_no text UNIQUE NOT NULL,
  location_id uuid REFERENCES m_location(id),
  status text NOT NULL DEFAULT 'IN_STOCK'
);

CREATE TABLE t_stock_balance (          -- snapshot harian
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  balance_date date NOT NULL,
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  location_id uuid NOT NULL REFERENCES m_location(id),
  opening numeric(14,3), incoming numeric(14,3), issued numeric(14,3),
  used numeric(14,3), returned numeric(14,3), adjusted numeric(14,3), closing numeric(14,3),
  UNIQUE (balance_date, part_number_id, location_id)
);
```

## 4. Transaction
```sql
CREATE TABLE t_incoming (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_no text UNIQUE NOT NULL,
  supplier_id uuid REFERENCES m_supplier(id),
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  lot_no text NOT NULL, qty numeric(14,3) NOT NULL CHECK (qty > 0),
  location_id uuid NOT NULL REFERENCES m_location(id),
  received_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES m_user(id)
);

CREATE TABLE t_pr (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pr_no text UNIQUE NOT NULL,
  model_id uuid NOT NULL REFERENCES m_model(id),
  line_id uuid NOT NULL REFERENCES m_location(id),
  work_order text, qty_plan numeric(14,3),
  need_date date, status pr_status NOT NULL DEFAULT 'DRAFT',
  created_by uuid REFERENCES m_user(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_pr_detail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pr_id uuid NOT NULL REFERENCES t_pr(id) ON DELETE CASCADE,
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  qty_request numeric(14,3) NOT NULL CHECK (qty_request > 0),
  UNIQUE (pr_id, part_number_id)
);

CREATE TABLE t_kitting_header (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kitting_no text UNIQUE NOT NULL,
  pr_id uuid NOT NULL REFERENCES t_pr(id),
  warehouse_id uuid NOT NULL REFERENCES m_location(id),
  status kitting_status NOT NULL DEFAULT 'DRAFT',
  created_by uuid REFERENCES m_user(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_kitting_detail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kitting_id uuid NOT NULL REFERENCES t_kitting_header(id) ON DELETE CASCADE,
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  lot_no text NOT NULL,                -- wajib diisi
  qty_kitted numeric(14,3) NOT NULL CHECK (qty_kitted > 0),
  uom text NOT NULL DEFAULT 'PCS',
  from_location_id uuid REFERENCES m_location(id)
);

CREATE TABLE t_qr_label (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kitting_id uuid UNIQUE NOT NULL REFERENCES t_kitting_header(id),  -- 1 QR = 1 kitting
  qr_code text UNIQUE NOT NULL,
  template_id uuid REFERENCES m_qr_template(id),
  print_count int NOT NULL DEFAULT 0,
  printed_at timestamptz, printed_by uuid REFERENCES m_user(id),
  status qr_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_issue_to_line (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_no text UNIQUE NOT NULL,
  kitting_id uuid NOT NULL REFERENCES t_kitting_header(id),
  line_id uuid NOT NULL REFERENCES m_location(id),
  issued_by uuid REFERENCES m_user(id), issued_at timestamptz NOT NULL DEFAULT now(),
  received_by uuid REFERENCES m_user(id), received_at timestamptz,
  status text NOT NULL DEFAULT 'ISSUED'   -- ISSUED | RECEIVED
);

CREATE TABLE t_stock_movement (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type movement_type NOT NULL,
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  lot_no text, qty numeric(14,3) NOT NULL,
  from_location_id uuid REFERENCES m_location(id),
  to_location_id uuid REFERENCES m_location(id),
  ref_type text, ref_id uuid, qr_code text,
  created_by uuid REFERENCES m_user(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_usage (                   -- backflush / usage
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL REFERENCES t_issue_to_line(id),
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  lot_no text, qty numeric(14,3) NOT NULL CHECK (qty > 0),
  machine_id uuid REFERENCES m_machine(id),
  used_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES m_user(id)
);

CREATE TABLE t_return (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL REFERENCES t_issue_to_line(id),
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  lot_no text, qty numeric(14,3) NOT NULL CHECK (qty > 0),
  to_location_id uuid NOT NULL REFERENCES m_location(id),
  reason text, returned_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES m_user(id)
);

CREATE TABLE t_adjustment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  location_id uuid NOT NULL REFERENCES m_location(id),
  lot_no text, qty_diff numeric(14,3) NOT NULL,
  reason text NOT NULL,
  created_by uuid REFERENCES m_user(id), created_at timestamptz NOT NULL DEFAULT now()
);
```

## 5. Traceability
```sql
CREATE TABLE t_trace_header (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_label_id uuid UNIQUE NOT NULL REFERENCES t_qr_label(id),
  current_location_id uuid REFERENCES m_location(id),
  current_status text, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_trace_detail (           -- timeline event
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id uuid NOT NULL REFERENCES t_trace_header(id) ON DELETE CASCADE,
  event text NOT NULL,                  -- INCOMING|STOCK|KITTING|ISSUE|LINE|MACHINE|USAGE|RETURN
  part_number_id uuid REFERENCES m_part_number(id),
  lot_no text, qty numeric(14,3),
  location_id uuid REFERENCES m_location(id),
  machine_id uuid REFERENCES m_machine(id),
  user_id uuid REFERENCES m_user(id),
  event_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb
);

CREATE TABLE t_serial_tracking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id uuid NOT NULL REFERENCES t_trace_header(id),
  serial_no text NOT NULL, status text, event_at timestamptz DEFAULT now()
);

CREATE TABLE t_location_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id uuid NOT NULL REFERENCES t_trace_header(id),
  location_id uuid NOT NULL REFERENCES m_location(id), moved_at timestamptz DEFAULT now()
);

CREATE TABLE t_line_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id uuid NOT NULL REFERENCES t_trace_header(id),
  line_id uuid NOT NULL REFERENCES m_location(id),
  machine_id uuid REFERENCES m_machine(id), at timestamptz DEFAULT now()
);
```

## 6. Model Change
```sql
CREATE TABLE t_model_change (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mc_no text UNIQUE NOT NULL,
  line_id uuid NOT NULL REFERENCES m_location(id),
  prev_model_id uuid NOT NULL REFERENCES m_model(id),
  next_model_id uuid NOT NULL REFERENCES m_model(id),
  planned_at timestamptz, status mc_status NOT NULL DEFAULT 'DRAFT',
  created_by uuid REFERENCES m_user(id), created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (prev_model_id <> next_model_id)
);

CREATE TABLE t_model_change_detail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mc_id uuid NOT NULL REFERENCES t_model_change(id) ON DELETE CASCADE,
  part_number_id uuid NOT NULL REFERENCES m_part_number(id),
  qty_prev numeric(14,4) DEFAULT 0, qty_next numeric(14,4) DEFAULT 0,
  is_common boolean NOT NULL DEFAULT false,
  qty_excess numeric(14,4) DEFAULT 0, qty_shortage numeric(14,4) DEFAULT 0,
  recommendation text                   -- REUSE | RETURN | KIT
);

CREATE TABLE t_model_change_approval (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mc_id uuid NOT NULL REFERENCES t_model_change(id) ON DELETE CASCADE,
  approver_id uuid NOT NULL REFERENCES m_user(id),
  decision text NOT NULL, notes text, decided_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_model_change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mc_id uuid NOT NULL REFERENCES t_model_change(id),
  action text NOT NULL, detail jsonb, user_id uuid REFERENCES m_user(id),
  at timestamptz NOT NULL DEFAULT now()
);
```

## 7. System
```sql
CREATE TABLE t_alert (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type alert_type NOT NULL,
  part_number_id uuid REFERENCES m_part_number(id),
  message text NOT NULL, severity text DEFAULT 'WARNING',
  is_resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_notification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES m_user(id),
  alert_id uuid REFERENCES t_alert(id),
  title text NOT NULL, body text, is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_audit_trail (             -- append-only
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES m_user(id),
  action text NOT NULL, entity text NOT NULL, entity_id text,
  before jsonb, after jsonb, ip text,
  at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t_document (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref_type text, ref_id uuid, file_name text NOT NULL,
  file_url text NOT NULL, uploaded_by uuid REFERENCES m_user(id),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
```

## 8. Index Penting
```sql
CREATE INDEX idx_qr_code ON t_qr_label(qr_code);
CREATE INDEX idx_kit_pr ON t_kitting_header(pr_id);
CREATE INDEX idx_kitd_part_lot ON t_kitting_detail(part_number_id, lot_no);
CREATE INDEX idx_sbl_part ON t_stock_by_location(part_number_id);
CREATE INDEX idx_move_part_time ON t_stock_movement(part_number_id, created_at DESC);
CREATE INDEX idx_trace_detail ON t_trace_detail(trace_id, event_at);
CREATE INDEX idx_audit_time ON t_audit_trail(at DESC);
```

## 9. View Laporan (contoh)
```sql
-- Shortage / Low Stock
CREATE VIEW v_low_stock AS
SELECT p.part_no, p.min_stock, COALESCE(s.qty_on_hand,0) AS qty_on_hand
FROM m_part_number p LEFT JOIN t_stock s ON s.part_number_id = p.id
WHERE COALESCE(s.qty_on_hand,0) < p.min_stock;

-- Inventory Aging
CREATE VIEW v_inventory_aging AS
SELECT p.part_no, l.code AS location, sbl.lot_no, sbl.qty,
       now()::date - sbl.received_at::date AS age_days
FROM t_stock_by_location sbl
JOIN m_part_number p ON p.id = sbl.part_number_id
JOIN m_location l ON l.id = sbl.location_id
WHERE sbl.qty > 0;
```

## 10. Aturan Integritas di Level DB
- `CHECK (qty >= 0)` mencegah stok negatif.
- `UNIQUE (kitting_id)` di `t_qr_label` menjamin 1 QR = 1 kitting.
- `t_audit_trail`: cabut `UPDATE/DELETE` dari role aplikasi.
- Penomoran dokumen (PR/KIT/ISS) via sequence per hari: format `PREFIX-YYYYMMDD-NNNN`.
