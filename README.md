# Faktur Pajak Monitoring

Dasbor statis (satu file `index.html`) untuk memantau faktur pajak. Tanpa build, tanpa data contoh.

**Live:** https://itgajahmada10.github.io/tax-monitoring-dashboard/

## Menu
- **Dashboard** – judul + pilihan masa, 4 kartu kaca (Waiting / Draf / Approved / PPN Ditunda; klik = buka tab di PPN), donut pembagian status dengan total faktur di tengah, tren PPN Masukan 6 masa, ring % Approved, tabel 5 faktur terbaru (klik = popup Tindakan), dan bar faktur per status. PPN Keluaran & PPh: data menyusul.
- **PPN** – sub-tab *PPN Keluaran* (panel link sistem Clara, `CONFIG.CLARA_URL`) dan *PPN Masukan* (tampilan kartu: tab PPN MASUKAN / PPN DITUNDA / REKAPAN, status chips, banner duplikat, Print & Approve, saran sistem cut-off tanggal 25).
  - Satu daftar semua faktur dari CSV publikasi *AP FP Test Report* (tab WNS/WSI/TTP/MJS/GMI/AMT + ERROR_LOG + Report Pecahan).
  - Tim tax memilih **PPN MASUKAN / PPN DITUNDA** + **masa**, per baris atau multi-select (bulk).
  - 5 sub-tab: Semua / PPN Masukan / PPN Ditunda / Waiting / Edited (+ filter edit menunggu head).
  - Peringatan duplikat (8 digit belakang serial) dengan aksi **Double** / **Pembetulan**.
  - **Print PDF / Unduh PDF** (PDF pecahan di Drive) otomatis menandai *Printed + Approved*.
  - **Approved tidak bisa dibatalkan.** Edit tetap bisa lewat `edit_request` yang harus disetujui (edit_approve/edit_reject).
- **PPh** – modul `pph.js` + `pph.css`, alur mengikuti aplikasi TaxDepartment: Dashboard, Permintaan BPPU → Isi Jenis dan Kode Jasa → Validasi BPPU → Draft SPT Masa (No BPPU) → Pengiriman BPPU (bukti potong, Kirim), plus Rekap Bulanan, Histori Vendor, Report Lintas Entitas, Master Data (vendor, SKB, 163 kode jasa), Persetujuan Revisi, Pengaturan.
  - Form *Permintaan BPPU Baru*: entitas, vendor (cari nama/NPWP/NIK), tanggal pemotongan (periode SPT otomatis), nomor dokumen, DPP, tarif awal, PIC, PPh sementara (otomatis), keterangan, lampiran wajib (PDF/JPG/PNG/WebP, maks 10 MB, 5 file).
  - Indikasi duplikat: nomor dokumen sama (entitas + vendor) atau file lampiran sama (SHA-256) di permintaan lain.
  - SKB aktif pada tanggal pemotongan → tarif akhir 0%.
  - **Status:** konstanta `API` di `pph.js` berisi URL webhook, jadi data PPh dibagi bersama lewat Google Sheet. Saat dimuat pertama kali dan tab belum ada, halaman menjalankan `setup` otomatis. Kosongkan `API` untuk kembali ke mode lokal (data hanya di peramban).
  - **Data bersama** lewat workflow n8n **PPh BPPU API (dashboard)** (`/webhook/pph-bppu-api`): GET = semua record, POST `save` (dengan cek versi, nomor REQ dibuat server), `upload` (lampiran ke Google Drive folder Request PPH), `setup` (buat tab). Data disimpan per baris di tab **PPH BPPU DB** (spreadsheet Request PPH): kolom key, tipe, version, updatedAt, updatedBy, json + kolom ringkas untuk dibaca.
  - Bila server tidak bisa dihubungi, data disimpan sementara di peramban (localStorage + IndexedDB) dan dikirim otomatis saat server aktif. Cadangan JSON dan impor dari file salinan TaxDepartment (.html) ada di *Pengaturan*.
- **REPORT** – Neraca (Aktiva vs Pasiva) dan Laba Rugi sesuai template, data menyusul.
- **SKTD** – panel link Purchasing Team (`CONFIG.SKTD_URL`), link menyusul.

## Sumber data
- Faktur: CSV publikasi Google Sheet (bisa tertinggal ±5 menit). Muat ulang otomatis tiap 5 menit, cache localStorage. Bar info sumber data (dengan tombol *Muat ulang*) hanya muncul bila data gagal dimuat atau memakai cache lama.
- Status aksi: n8n webhook **AP FP Action API** (`CONFIG.ACTION_API`). GET = status per faktur (log di-fold), POST = tambah aksi (append-only ke tab `FP Action`).
  Aksi: `classify, masa, print, approve, batal, unbatal, pembetulan, dup_double, dup_pembetulan, dup_diganti, dup_reset, edit_request, edit_approve, edit_reject`. `unapprove` ditolak.
- Kunci faktur: `PT|kode(4)|serial(13)`.

## Pengguna
Belum ada login: semua aksi dicatat sebagai user "Tim Tax" (role "head" dikirim otomatis). Semua pengguna bisa memakai semua aksi, termasuk menyetujui/menolak edit. Akses dasbor belum dibatasi.

## Konfigurasi
Edit objek `CONFIG` di `index.html`: `CLARA_URL`, `SKTD_URL`, `ACTION_API`, `CSV_BASE`, `TABS`.

## Alur PPN Masukan (30 Nov 2026)
1. Pilih **PPN Masukan / PPN Ditunda** + **masa** di layar (belum tersimpan; hanya di peramban). *Saran* sistem hanya usulan.
2. **Credited** (aktif bila kategori DAN masa terisi) → baris ditambah ke tab **FP Draf**; faktur pindah ke tab **DRAF**.
3. Di **DRAF**: **Approve** (satuan/multi) → baris snapshot ke tab **FP Approved**; faktur terkunci (tidak bisa unapprove/uncredit).
4. **Uncredit** hanya selama Draf (baris baru di FP Draf, tidak menghapus) → kembali ke Waiting.
5. Faktur Approved: **Edit** → `edit_request` → Setujui/Tolak (`edit_approve`/`edit_reject`) di FP Approved.
- Kartu faktur hanya menampilkan status + tombol **Tindakan**. Klik membuka popup: *Uraian* (detail faktur: NSFP, tanggal, supplier, pembeli, harga jual, DPP, PPN, selisih, kategori, masa, credited/approved) lalu *Tindakan* bertahap (1 Kategori, 2 Masa, 3 Credited/Approve/Uncredit/Edit) + Print.
- **Print/Unduh** hanya membuka PDF; tidak mencatat apa pun.
- Dashboard & REKAPAN hanya menghitung faktur Credited (Draf + Approved). Tab lama **FP Action** tidak dipakai/dibaca lagi.
- API GET membaca FP Draf + FP Approved saja (cache 60 dtk, dibuang saat POST). Tidak pernah HTTP 502 (selalu 200 `{ok:false,errors}` atau 400, CORS *).
