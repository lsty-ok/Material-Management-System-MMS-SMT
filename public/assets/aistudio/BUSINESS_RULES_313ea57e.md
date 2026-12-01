# BUSINESS RULES — MMS SMT

Rule ditandai ID agar dapat dirujuk di kode, test, dan prompt. Implementasikan di **service layer backend** (FE hanya validasi UX tambahan).

## 1. Rule Utama Alur (wajib)
| ID | Rule |
|---|---|
| BR-01 | Kitting **wajib** dilakukan sebelum issue ke line. |
| BR-02 | Setiap kitting **memiliki QR Code unik**. |
| BR-03 | QR Code adalah **poin awal traceability**. |
| BR-04 | **Semua pergerakan material wajib dicatat** dan dapat ditelusuri (`t_stock_movement` + `t_trace_detail`). |

## 2. Validasi Utama
| ID | Rule | Kode error |
|---|---|---|
| BR-10 | Qty kitting ≤ Qty request (akumulatif seluruh kitting per PR item) | `QTY_EXCEEDS_REQUEST` |
| BR-11 | Part number harus sesuai BOM/PR | `PART_NOT_IN_BOM` |
| BR-12 | Lot/Batch wajib diisi | `LOT_REQUIRED` |
| BR-13 | QR Code hanya untuk 1 kitting (UNIQUE kitting_id) | `QR_ALREADY_USED` |
| BR-14 | Material tidak boleh issue tanpa QR Code | `ISSUE_WITHOUT_QR` |

## 3. Stok
| ID | Rule |
|---|---|
| BR-20 | Stok tidak boleh negatif (DB CHECK + validasi service). |
| BR-21 | Kitting hanya boleh mengambil dari stok tersedia = on hand − locked. |
| BR-22 | Finalize kitting mengurangi stok gudang secara atomik dalam satu transaksi. |
| BR-23 | Return menambah stok ke lokasi tujuan yang valid (tipe WAREHOUSE). |
| BR-24 | Adjustment wajib alasan; selisih besar (ambang konfigurasi) butuh approval Admin. |
| BR-25 | Pengambilan stok disarankan FIFO berdasarkan `received_at` (sistem menyarankan lot tertua). |
| BR-26 | Stok `min_stock` terlampaui ke bawah → buat alert LOW_STOCK/SHORTAGE. |

## 4. Status & Transisi
| ID | Rule |
|---|---|
| BR-30 | Hanya status `DRAFT` yang boleh diubah/dihapus (PR, kitting). |
| BR-31 | Transisi status harus sesuai state machine di FLOW.md; selain itu `INVALID_STATUS_TRANSITION`. |
| BR-32 | Issue hanya untuk kitting berstatus `KITTED` dengan QR `ACTIVE`. |
| BR-33 | Setelah issue, QR berstatus `USED`; tidak bisa dipakai issue lagi. |
| BR-34 | QR `VOID` tidak dapat di-scan untuk transaksi (hanya lookup). |
| BR-35 | Kitting `CLOSED` otomatis saat total usage + return = total issued. |

## 5. QR Code
| ID | Rule |
|---|---|
| BR-40 | Format kode: `KIT-YYYYMMDD-NNNN` (urut harian), unik global. |
| BR-41 | Isi QR hanya kode (bukan data sensitif); detail diambil dari server. |
| BR-42 | Reprint diperbolehkan, `print_count` dicatat; reprint > ambang perlu alasan. |
| BR-43 | QR hilang/rusak → void + QR baru, histori terhubung via kitting_id. |
| BR-44 | Label minimal memuat: QR, kitting no, PR no, line, tanggal. |

## 6. Usage & Return
| ID | Rule |
|---|---|
| BR-50 | Usage hanya dari issue berstatus `RECEIVED` di line yang sama. |
| BR-51 | Σ usage + Σ return per part/lot ≤ qty yang di-issue. |
| BR-52 | Usage wajib mencatat mesin bila part dipasang ke mesin. |
| BR-53 | Return wajib scan QR kitting asal dan alasan. |

## 7. Model Change
| ID | Rule |
|---|---|
| BR-60 | Model lama ≠ model baru. |
| BR-61 | Common part = part ada di BOM kedua model; qty reuse = min(qty_prev, qty_next) dari stok di line. |
| BR-62 | Excess = kelebihan material model lama yang tidak dibutuhkan model baru → rekomendasi RETURN. |
| BR-63 | Shortage = kebutuhan model baru − (stok line + reuse) → rekomendasi KIT. |
| BR-64 | Eksekusi model change butuh status `APPROVED` oleh Management. |
| BR-65 | Semua perubahan tercatat di `t_model_change_history`. |

## 8. Hak Akses (RBAC)
| ID | Rule |
|---|---|
| BR-70 | Hak akses mengikuti matriks di API.md §12. |
| BR-71 | Line Operator hanya melihat data line yang ditugaskan (scope by line). |
| BR-72 | Management bersifat viewer (kecuali approval model change). |
| BR-73 | Hanya Admin mengelola master, user, role. |

## 9. Audit & Data
| ID | Rule |
|---|---|
| BR-80 | Setiap mutasi data dicatat di `t_audit_trail` (siapa, kapan, sebelum/sesudah). |
| BR-81 | Audit trail append-only, tidak dapat diubah/dihapus. |
| BR-82 | Master data tidak dihapus fisik jika sudah dipakai transaksi (soft delete). |
| BR-83 | Semua waktu disimpan UTC, ditampilkan Asia/Jakarta. |
| BR-84 | Export (Excel/PDF) mengikuti hak akses pengguna & mencatat audit. |

## 10. Notifikasi
| ID | Rule |
|---|---|
| BR-90 | Shortage/low stock → notifikasi ke PPIC & Warehouse. |
| BR-91 | Kitting belum di-issue > X jam → alert ke Warehouse. |
| BR-92 | Stok aging melebihi ambang → alert ke PPIC. |

## 11. Contoh Pseudocode Validasi Kitting
```ts
async function finalizeKitting(id: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const k = await tx.kittingHeader.findUnique({ where: { id }, include: { details: true, pr: { include: { details: true } } } });
    if (k.status !== 'DRAFT') throw new AppError('INVALID_STATUS_TRANSITION');
    for (const d of k.details) {
      if (!d.lotNo) throw new AppError('LOT_REQUIRED');                                  // BR-12
      const prItem = k.pr.details.find(x => x.partNumberId === d.partNumberId);
      if (!prItem) throw new AppError('PART_NOT_IN_BOM');                                // BR-11
      const already = await sumKitted(tx, k.prId, d.partNumberId);
      if (already + d.qtyKitted > prItem.qtyRequest) throw new AppError('QTY_EXCEEDS_REQUEST'); // BR-10
      await decreaseStock(tx, d, userId);                                                // BR-20..22
    }
    return tx.kittingHeader.update({ where: { id }, data: { status: 'KITTED' } });
  });
}
```
