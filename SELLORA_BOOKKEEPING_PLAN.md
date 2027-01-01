# Rencana Pengembangan Sistem Pembukuan Sellora

## 1. Tujuan

Mengembangkan pembukuan UMKM berbasis double-entry yang terintegrasi dengan transaksi, katalog menu, persetujuan, agen, dan laporan Sellora. Pertahankan seluruh fitur, navigasi, data, dan identitas UI/UX yang sudah ada. Tambahkan kemampuan secara bertahap melalui migrasi dan endpoint yang kompatibel.

## 2. Kondisi awal

Frontend telah memiliki halaman Transaksi & Jurnal, Persetujuan, dan Laporan. UI mencakup impor CSV mutasi dan penjualan, hasil pencocokan, draf jurnal, persetujuan jurnal, ringkasan omzet dan laba, estimasi pajak, serta aktivitas agen.

Pada peninjauan kode lokal, implementasi endpoint `/api/v1/admin/bookkeeping/*` yang dipanggil frontend dan tabel pembukuan belum ditemukan dalam backend dan skema yang diperiksa. Verifikasi kontrak dan kondisi database aktual sebelum migrasi.

| Bagian | Pengembangan |
|---|---|
| Transaksi & Jurnal | Pertahankan halaman, tambah transaksi manual dan daftar akun |
| CSV dan rekonsiliasi | Tambah preview, validasi, deduplikasi, dan pencocokan manual |
| Persetujuan | Pertahankan alur draf jurnal dan penguncian |
| Laporan | Tambah laporan berdasarkan jurnal terkunci dan filter periode |
| Agen | Pertahankan tombol dan log, tambahkan usulan dengan alasan |
| Dashboard | Tambahkan ringkasan keuangan tanpa menghapus kartu lama |

## 3. Struktur navigasi

Pertahankan sidebar saat ini. Gunakan tab di dalam halaman agar navigasi tetap ringkas.

- Beranda: ringkasan keuangan dengan periode yang jelas.
- Transaksi & Jurnal: Ringkasan, Transaksi, Mutasi Bank, Rekonsiliasi, Jurnal, Daftar Akun.
- Persetujuan: draf konten dan jurnal.
- Laporan: Ringkasan, Laba Rugi, Neraca, Arus Kas, Buku Besar, Neraca Saldo, Estimasi Pajak.
- Pengaturan: konfigurasi pembukuan dan periode.

## 4. Transaksi

Dukung penjualan tunai dan kredit, pembelian, pengeluaran, penerimaan, transfer kas atau bank, setoran modal, prive, piutang dan pelunasannya, utang dan pelunasannya, biaya platform, retur, serta penyesuaian.

Form menampilkan jenis, tanggal, nominal, akun, kategori, deskripsi, referensi, dan bukti opsional. Field tambahan mengikuti jenis transaksi, misalnya pelanggan dan jatuh tempo untuk penjualan kredit, atau akun asal dan tujuan untuk transfer.

Alur transaksi adalah Draf → Menunggu persetujuan → Tercatat, dengan cabang Ditolak. Koreksi transaksi tercatat memakai jurnal pembalikan dan pencatatan pengganti dengan jejak audit.

## 5. Jurnal double-entry

- Total debit harus sama dengan total kredit.
- Akun harus valid dan milik usaha yang sama.
- Nominal harus valid, tidak negatif, dan menggunakan satuan rupiah integer.
- Periode harus terbuka dan jurnal terkunci tidak dapat diedit langsung.
- Identitas transaksi sumber mencegah jurnal ganda.
- Persetujuan mencatat pengguna dan waktu.

Contoh penjualan tunai Rp150.000

| Akun | Debit | Kredit |
|---|---:|---:|
| Kas | 150.000 | — |
| Pendapatan Penjualan | — | 150.000 |

Contoh penjualan marketplace Rp100.000 dengan biaya Rp5.000 saat dana diterima

| Akun | Debit | Kredit |
|---|---:|---:|
| Bank | 95.000 | — |
| Biaya Marketplace | 5.000 | — |
| Pendapatan Penjualan | — | 100.000 |

Gunakan akun penampung marketplace ketika dana belum dicairkan. Mutasi bank yang cocok dengan penjualan tidak menghasilkan pendapatan kedua.

## 6. Daftar akun

Buat akun awal per usaha dan izinkan penambahan akun. Contoh kode

| Kode | Nama | Jenis |
|---|---|---|
| 1101 | Kas Tunai | Aset |
| 1102 | Bank | Aset |
| 1103 | Dana Marketplace | Aset |
| 1201 | Piutang Usaha | Aset |
| 1301 | Persediaan | Aset |
| 2101 | Utang Usaha | Liabilitas |
| 3101 | Modal Pemilik | Ekuitas |
| 3102 | Prive | Ekuitas |
| 4101 | Pendapatan Penjualan | Pendapatan |
| 5101 | Harga Pokok Penjualan | Beban |
| 6101 | Beban Operasional | Beban |
| 6102 | Biaya Marketplace | Beban |

Tampilkan saldo dan buku besar per akun. Akun yang sudah dipakai tidak boleh dihapus. Sediakan penonaktifan dengan riwayat tetap dapat dibaca.

## 7. Impor dan rekonsiliasi

Pertahankan panel CSV mutasi dan penjualan. Alur yang disarankan adalah pilih CSV, preview, validasi, pemeriksaan duplikat, konfirmasi, impor, pencocokan, lalu draf jurnal.

Validasi tanggal, nominal, arah mutasi, referensi dan kanal. Tampilkan baris bermasalah dan jumlah berhasil, dilewati, serta gagal. Jangan mengganti data lama tanpa tindakan eksplisit. Gunakan identitas sumber untuk deduplikasi dan tampilkan hasil parsial bila terjadi.

Status pencocokan mencakup Cocok, Perlu diperiksa, Selisih, Belum cocok, dan Dicocokkan manual. Pertimbangkan referensi, tanggal, nominal, kanal, serta biaya. Jika kandidat ambigu, minta pemilik memilih. Dukung pencairan gabungan jika sumber menyediakan detail yang cukup.

## 8. Agen pembukuan

Pertahankan tombol Jalankan Agen Pembukuan dan panel Aktivitas Agen. Agen mengusulkan kategori dan akun, menandai selisih atau duplikat, menyiapkan draf, serta menjelaskan alasan rekomendasi.

Alur agen meliputi perencanaan, analisis, validasi aturan, draf, persetujuan pemilik, lalu penguncian jurnal. Perhitungan dan validasi dilakukan secara deterministik di backend. Agen tidak mengunci jurnal tanpa persetujuan.

## 9. Laporan

- Laba rugi menampilkan pendapatan, retur, HPP, beban, dan laba bersih.
- Neraca menampilkan aset, liabilitas, ekuitas, serta pemeriksaan keseimbangan.
- Arus kas menampilkan saldo awal, masuk, keluar, dan saldo akhir. Transfer antar akun kas tidak dihitung sebagai pendapatan atau beban.
- Buku besar menampilkan saldo awal, debit, kredit, saldo berjalan, dan tautan jurnal sumber.
- Neraca saldo menampilkan saldo debit dan kredit per akun serta total.
- Estimasi pajak menampilkan periode, profil wajib pajak, dasar omzet, parameter, sumber aturan, dan tanggal berlaku. Verifikasi aturan sebelum penggunaan produksi.

Sediakan filter periode dan ekspor CSV. Laporan keuangan utama bersumber dari jurnal terkunci, dengan data draf ditampilkan terpisah.

## 10. UI/UX

Gunakan komponen dan tema Sellora yang sudah ada, termasuk `DashPanel`, `DashConfirm`, `DashStatusBadge`, dan `DashIcons`.

- Oranye untuk aksi utama, hijau untuk berhasil, kuning untuk perlu diperiksa, merah untuk kesalahan, dan ungu untuk aktivitas agen.
- Gunakan tabel pada desktop dan kartu ringkas pada layar kecil.
- Sediakan pencarian, filter periode, pagination, serta state loading, kosong, dan error.
- Popup detail jurnal menampilkan sumber, status, periode, baris debit kredit, total, dan riwayat persetujuan.
- Dashboard menambahkan penjualan, pengeluaran, estimasi laba, dan saldo kas atau bank dengan periode yang jelas.
- Pertahankan akses keyboard, fokus terlihat, label form, dan konfirmasi tindakan penting.

## 11. Rancangan backend

Backend menggunakan Go, Fiber, dan SQLite. Tambahkan migrasi kompatibel untuk tabel berikut sesuai kebutuhan tahap implementasi.

| Tabel | Fungsi |
|---|---|
| `accounting_accounts` | Daftar akun per usaha |
| `financial_transactions` | Transaksi sumber |
| `financial_transaction_lines` | Detail transaksi |
| `bank_mutations` | Mutasi bank |
| `sales_records` | Penjualan |
| `reconciliation_matches` | Hubungan pencocokan |
| `journal_entries` | Header jurnal |
| `journal_lines` | Baris debit kredit |
| `accounting_periods` | Periode pembukuan |
| `accounting_audit_logs` | Riwayat perubahan |
| `bookkeeping_agent_logs` | Aktivitas agen |
| `accounting_settings` | Konfigurasi usaha |

Gunakan `business_id` untuk isolasi data. Validasi hak akses setiap endpoint, gunakan transaksi database untuk pencatatan dan penguncian, serta sediakan backup dan pemulihan.

### Kontrak API yang direncanakan

Pertahankan namespace `/api/v1/admin/bookkeeping`. Nama dan bentuk respons final mengikuti kontrak frontend dan router aktual.

| Metode | Path relatif |
|---|---|
| GET | `/state` |
| GET, POST | `/accounts` |
| GET, POST | `/transactions` |
| POST | `/mutations/import` |
| POST | `/sales/import` |
| POST | `/reconciliation/run`, `/reconciliation/match` |
| GET | `/journals` |
| PUT | `/journals/:id` |
| POST | `/journals/:id/approve`, `/journals/:id/reject` |
| POST | `/agent/run`, `/pause`, `/settings` |
| GET | `/reports/profit-loss`, `/reports/balance-sheet`, `/reports/cash-flow`, `/reports/general-ledger`, `/reports/trial-balance` |

## 12. Integrasi Sellora

- Katalog menu menjadi referensi produk penjualan.
- Rekonsiliasi dan penjualan memberi dasar rekomendasi promosi.
- Tombol Buat Konten membuka alur kalender atau Studio Poster yang sudah ada.
- Persetujuan jurnal tetap muncul di antrean persetujuan.
- Aktivitas agen menggunakan panel yang sudah tersedia.
- Super Admin memantau kesehatan sistem sesuai hak akses.

## 13. Tahapan implementasi

1. **Fondasi** — verifikasi kontrak API, migrasi, daftar akun, transaksi manual, validasi jurnal dan persetujuan.
2. **Impor dan rekonsiliasi** — preview CSV, deduplikasi, hasil parsial, pencocokan otomatis dan manual.
3. **Laporan** — laporan dari jurnal terkunci, filter periode, ekspor, dan ringkasan dashboard.
4. **Agen** — rekomendasi kategori dan jurnal, alasan, log, persetujuan, integrasi promosi.
5. **Fitur lanjutan** — piutang, utang, persediaan, HPP, retur, penutupan periode, dan estimasi pajak yang diverifikasi.
6. **Penyempurnaan** — responsivitas, aksesibilitas, pagination, penanganan error, serta pemeriksaan regresi.

## 14. Kriteria penerimaan

- Transaksi dan jurnal tidak tercatat ganda.
- Jurnal seimbang, terkunci setelah persetujuan, dan dapat dikoreksi melalui pembalikan.
- Impor dapat ditinjau dan hasil parsial dilaporkan dengan jelas.
- Rekonsiliasi otomatis dan manual dapat ditelusuri ke sumber.
- Laporan hanya memasukkan jurnal sah dan mengikuti periode.
- Data antar usaha terisolasi.
- UI nyaman digunakan pada desktop dan ponsel.
- Fitur konten, poster, katalog, dan persetujuan yang sudah ada tetap berfungsi.
