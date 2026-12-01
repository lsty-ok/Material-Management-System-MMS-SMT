# DESIGN — UI/UX MMS SMT

## 1. Prinsip
- Operasional pabrik: layar besar, tombol besar, minim ketikan, **scan-first**.
- Satu halaman = satu tugas. Status selalu terlihat (badge warna).
- Responsif (desktop warehouse/PPIC, tablet/HP untuk line).
- Bahasa UI: Indonesia.

## 2. Design Tokens
| Token | Nilai |
|---|---|
| Primary | `#1E40AF` (biru tua) |
| Success | `#15803D` (hijau) |
| Warning | `#EA580C` (oranye) |
| Info/Accent | `#6D28D9` (ungu) |
| Danger | `#DC2626` |
| Background | `#F8FAFC` |
| Font | Inter / system-ui |
| Radius | 8px; Spacing 4px grid |

Warna fase di roadmap (biru Phase 0, hijau Phase 1/4, oranye Phase 2, ungu Phase 3) dapat dipakai untuk kategori modul.

## 3. Status Badge
| Status | Warna |
|---|---|
| DRAFT | abu |
| SUBMITTED / KITTING | biru |
| KITTED / ISSUED | oranye |
| RECEIVED / CLOSED | hijau |
| VOID / CANCELLED / SHORTAGE | merah |

## 4. Layout
- **Sidebar** kiri (modul sesuai role) + **Topbar** (cari cepat QR/part, notifikasi, profil).
- Konten: breadcrumb → judul → aksi utama → tabel/form.

## 5. Navigasi (per role)
| Menu | Admin | PPIC | Warehouse | Line | Mgmt |
|---|---|---|---|---|---|
| Dashboard | ✓ | ✓ | ✓ | ✓ | ✓ |
| Master Data | ✓ | – | – | – | – |
| Incoming | ✓ | – | ✓ | – | – |
| Stock | ✓ | ✓ | ✓ | – | ✓ |
| Production Request | ✓ | ✓ | ✓(view) | – | – |
| Kitting & QR | ✓ | – | ✓ | – | – |
| Issue to Line | ✓ | – | ✓ | ✓(terima) | – |
| Usage / Return | ✓ | – | – | ✓ | – |
| Traceability | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reports | ✓ | ✓ | ✓ | – | ✓ |
| Model Change | ✓ | ✓ | ✓ | – | ✓(view/approve) |
| Admin (User/Role/Audit) | ✓ | – | – | – | – |

## 6. Wireframe Halaman Kunci (ASCII)

### 6.1 Dashboard
```
[KPI: Stok total | Shortage | PR Open | Issue hari ini]
[Chart: Usage per Line (7 hari)]   [Tabel: Alert Shortage]
[Chart: Aging inventory]            [Timeline aktivitas terbaru]
```

### 6.2 Production Request
```
[+ Buat PR]  [Filter: status, line, tanggal]
| PR No | Model | Line | Tgl | Status | Aksi |
Form PR: Model, Line, WO, Tgl butuh → tabel item (Part, Qty) → [Simpan Draft][Submit]
```

### 6.3 Kitting (Warehouse)
```
Pilih PR → daftar item PR
| Part | Qty Request | Qty Kitted | Lot | Lokasi ambil | Aksi |
Validasi live: Qty Kitted ≤ Qty Request (merah jika lebih)
[Simpan Kitting] → [Generate & Print QR]
```

### 6.4 Print QR Label
```
┌───────────────┐
│ [  QR CODE  ] │  Kitting: KIT-20261201-0001
│               │  PR: PR-0123 | Line: SMT-02
└───────────────┘  Tgl: 01/12/2026  Qty item: 12
```

### 6.5 Issue to Line
```
Scan/Pilih QR Kitting → ringkasan isi → Pilih Line → [Issue]
```

### 6.6 Terima di Line (Line Operator)
```
[ KAMERA / INPUT SCANNER ]  → Scan QR → detail kitting → [Konfirmasi Terima]
Tab: Usage | Return
```

### 6.7 Traceability
```
Cari: QR / Lot / Part / Serial
Timeline vertikal: Incoming → Stock → Kitting → Issue → Line → Machine
(tiap node: waktu, lokasi, user, qty)
```

### 6.8 Model Change
```
Pilih Model Lama & Baru → [Bandingkan BOM]
Tab: Common Part | Material Dibutuhkan | Excess | Saran Kitting | Reuse | Jadwal | Approval
```

## 7. Komponen Reusable
DataTable (server pagination, sort, filter, export), StatusBadge, ScanInput (fokus otomatis, enter = submit), QRLabelPreview, Timeline, ConfirmDialog, Toast, EmptyState, KPI Card.

## 8. UX Detail
- ScanInput selalu autofocus; dukung scanner USB (keyboard wedge) + kamera.
- Feedback bunyi/warna saat scan sukses/gagal.
- Pesan error spesifik (mis. "QR sudah dipakai kitting KIT-…").
- Aksi destruktif wajib konfirmasi + alasan (disimpan di audit).
- Aksesibilitas: kontras AA, ukuran target sentuh ≥ 44px.
