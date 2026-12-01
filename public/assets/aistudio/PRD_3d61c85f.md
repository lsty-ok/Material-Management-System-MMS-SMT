# PRD — Material Management System (MMS) SMT

## 1. Ringkasan
MMS SMT adalah sistem web untuk mengelola material di area SMT (Surface Mount Technology) dari incoming sampai dipakai di produksi, dengan fokus pada **Issue to Line berbasis Kitting + QR Code** sebagai **poin awal traceability**.

Target: sistem siap dipakai harian di produksi SMT dalam **4 bulan (16 minggu)**.

## 2. Masalah
- Traceability material tidak akurat (data tersebar di Excel/form manual).
- Shortage material tidak terkontrol, produksi sering terhenti.
- Model change lambat dan rawan salah (material sisa/kurang tidak terlihat).
- Data tidak real-time dan tidak terintegrasi.

## 3. Tujuan
1. Traceability end-to-end: Incoming → Stock → Kitting → Issue → Line → Machine.
2. Shortage terkontrol lewat alert dan laporan.
3. Model change lebih cepat dan akurat (11 fitur dukungan).
4. Data valid dan real-time.
5. Produktivitas dan efisiensi meningkat; audit dan compliance lebih mudah.

## 4. Non-Goals (di luar scope)
- Integrasi ERP/SAP penuh (hanya export/import Excel di tahap awal).
- Manajemen finansial/costing.
- Aplikasi mobile native (cukup web responsif, scan QR via kamera/scanner).

## 5. Pengguna (Persona)
| Role | Deskripsi | Kebutuhan utama |
|---|---|---|
| Produksi (Planner/PPIC) | Membuat Production Request | Buat PR, pantau status & shortage |
| Warehouse (Operator) | Menyiapkan kitting, generate QR, issue | Kitting cepat, print QR, issue ke line |
| Line (Operator) | Menerima & memakai material | Scan QR terima, catat usage & return |
| Management (Viewer) | Monitoring | Dashboard, laporan, traceability |
| Admin | Kelola master & user | Master data, role, hak akses |

## 6. Ruang Lingkup Fitur

### 6.1 Master Data
Material, Part Number, Category, Supplier, Location (Warehouse/Line/Area), Machine (Line/Machine), User, Role, BOM (per model), Kitting Standard, QR Template.

### 6.2 Incoming & Warehouse
Catat material datang, simpan ke lokasi, stok terupdate (on hand, by location, lock, serial, balance).

### 6.3 Issue to Line (Kitting + QR Code) — **inti sistem**
1. Production Request (PR) dibuat Produksi.
2. Warehouse terima PR dan menyiapkan kitting sesuai kebutuhan (BOM/WO).
3. Sistem generate & print QR Code unik per kitting/lot.
4. QR ditempel di kitting box/label/trolley.
5. Material dikirim ke line; dicatat sebagai Issue.
6. Line scan QR saat terima.
7. Pemakaian (backflush/usage) dan return (scan QR) dicatat.
8. Traceability tersimpan otomatis.

### 6.4 Traceability
History per QR / Lot / Serial: In → Stock → Kitting → Issue → Line → Machine, lengkap dengan lokasi, waktu, user.

### 6.5 Monitoring Report (10 laporan)
1. Incoming Material 2. Stock Overview 3. Stock by Location 4. Stock by Part Number 5. Issue to Line 6. Shortage / Low Stock 7. Material Usage by Line 8. Material Usage by Machine 9. Material Traceability 10. Inventory Aging.

### 6.6 Model Change Support (11 fitur)
1. Previous ↔ Next Model Matching 2. Common Part Identification 3. Model Change Preparation List 4. Required Material Comparison 5. Excess Material Identification 6. Model Change History Record 7. BOM Comparison (Prev vs Next) 8. Kitting Suggestion for Change Model 9. Material Reuse Recommendation 10. Model Change Planning & Schedule 11. Model Change Validation & Approval.

### 6.7 Sistem Pendukung
Notifikasi & alert (shortage), history & audit trail, export Excel/PDF, user & role management (hak akses), dashboard.

## 7. User Stories (ringkas)
- Sebagai PPIC, saya ingin membuat PR agar warehouse menyiapkan material.
- Sebagai Warehouse, saya ingin kitting + cetak QR agar setiap kitting punya identitas unik.
- Sebagai Line Operator, saya ingin scan QR saat terima agar penerimaan tercatat.
- Sebagai Management, saya ingin melihat traceability material sampai line/mesin.
- Sebagai PPIC, saya ingin membandingkan BOM model lama vs baru agar model change cepat.

## 8. Acceptance Criteria Utama
- Kitting tidak bisa disimpan jika qty > qty request.
- Issue ditolak jika kitting belum punya QR.
- QR yang sudah dipakai tidak bisa dipakai kitting lain.
- Setiap pergerakan material menghasilkan record di `stock_movement` dan `audit_trail`.
- Scan QR menampilkan history lengkap < 2 detik.
- Semua 10 laporan dapat di-export Excel/PDF.

## 9. Metrik Keberhasilan
- 100% material issue ke line ber-QR.
- Waktu pencarian traceability turun dari menit/jam menjadi detik.
- Pengurangan kejadian line stop akibat shortage.
- Waktu persiapan model change berkurang.

## 10. Timeline (16 minggu)
| Phase | Nama | Durasi |
|---|---|---|
| 0 | Persiapan | Minggu 1 |
| 1 | Design & Perancangan | Minggu 2–3 (s/d 3) |
| 2 | Development Core System | Minggu 4–8 |
| 3 | Fitur Lengkap | Minggu 9–14 (target 9–12) |
| 4 | Testing, UAT & Go-Live | Minggu 13–16 |

Per bulan: B1 Persiapan & Desain · B2 Core System (master, incoming/warehouse, issue to line, traceability dasar) · B3 Fitur Lengkap (monitoring, model change, notifikasi, export) · B4 Testing, UAT, training, go-live.

## 11. Risiko
| Risiko | Mitigasi |
|---|---|
| Data master Excel kotor | Fase cleansing + template import |
| Operator tidak disiplin scan | Rule sistem: tanpa QR tidak bisa issue |
| Scanner/printer tidak kompatibel | Uji perangkat di Phase 1 |
| Scope membengkak | Prioritas MoSCoW, freeze setelah Phase 1 |

## 12. Dokumen Terkait
ARCHITECTURE.md · DESIGN.md · ERD.md · DATABASE.md · API.md · FLOW.md · BUSINESS_RULES.md
