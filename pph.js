/* =====================================================================
   PPh · alur mengikuti aplikasi TaxDepartment
   Permintaan BPPU -> Isi Jenis & Kode Jasa -> Validasi BPPU -> Draft SPT Masa -> Pengiriman BPPU
   + Rekap Bulanan, Histori Vendor, Report Lintas Entitas, Master Data, Persetujuan Revisi, Pengaturan.
   Warna mengikuti tema dashboard (var --plum dst). Data disimpan di peramban (localStorage + IndexedDB
   untuk lampiran) sampai backend (n8n / Google Sheet) disambungkan.
   Modul ini menggantikan tampilan PPh lama lewat pph3Root / pph3Render / pphShow.
   ===================================================================== */
(() => {
'use strict';

/* ---------- konstanta ---------- */
const LSK = { db: 'pphtd.db.v1', ui: 'pphtd.ui.v1' };
const ST = { KJ: 'MENUNGGU_KODE_JASA', MV: 'MENUNGGU_VALIDASI', TV: 'TERVALIDASI', SK: 'SIAP_DIKIRIM', TK: 'TERKIRIM', DT: 'DITOLAK', DB: 'DIBATALKAN' };
const STL = { MENUNGGU_KODE_JASA: 'Menunggu Kode Jasa', MENUNGGU_VALIDASI: 'Menunggu Validasi', TERVALIDASI: 'Tervalidasi / Draft', SIAP_DIKIRIM: 'Siap Dikirim', TERKIRIM: 'Terkirim', DITOLAK: 'Ditolak', DIBATALKAN: 'Dibatalkan' };
const STC = { MENUNGGU_KODE_JASA: 'o', MENUNGGU_VALIDASI: 'b', TERVALIDASI: 'g', SIAP_DIKIRIM: 'p', TERKIRIM: 'n', DITOLAK: 'r', DIBATALKAN: 'x' };
const STDOT = { MENUNGGU_KODE_JASA: '#e08a1e', MENUNGGU_VALIDASI: '#3b63d6', TERVALIDASI: '#2f8f5b', SIAP_DIKIRIM: '#8a4fb8', TERKIRIM: '#6b5f73', DITOLAK: '#c0392b', DIBATALKAN: '#aaa' };
const JENIS = ['PPH23', 'PPH42', 'PPH15', 'PPH22', 'PPH26'];
const JL = { PPH23: 'PPh 23', PPH42: 'PPh 4(2)', PPH15: 'PPh 15', PPH22: 'PPh 22', PPH26: 'PPh 26' };
const REPORTED = [ST.TV, ST.SK, ST.TK];
const ROLES = { owner: 'Super Admin', admin: 'Admin', user: 'User' };
const BLN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const BLS = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const ACCEPT = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAXF = 10 * 1024 * 1024, MAXN = 5;

const IC = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  filePlus: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6M9 15h6"/>',
  tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  sheet: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h8M12 13v4"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 15h8"/>',
  hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17v-7M13 17V6M18 17v-4"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
  pr: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M6 9v12"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  pct: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  alert: '<path d="m10.3 3.9-8.2 14A2 2 0 0 0 3.8 21h16.4a2 2 0 0 0 1.7-3.1l-8.2-14a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16V4a2 2 0 0 1 2-2h12"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>'
};
const svg = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`;

const PAGES = [
  { k: 'dashboard', l: 'Dashboard', ic: 'grid', d: 'Ringkasan alur kerja entitas aktif', r: ['owner', 'admin'] },
  { k: 'permintaan', l: 'Permintaan BPPU', ic: 'filePlus', d: 'Catat data awal transaksi & lampiran', step: 1, r: ['owner', 'admin', 'user'] },
  { k: 'kodejasa', l: 'Isi Jenis dan Kode Jasa', ic: 'tag', d: 'Lengkapi kode jasa & jenis PPh', step: 2, r: ['owner', 'admin'] },
  { k: 'validasi', l: 'Validasi BPPU', ic: 'shield', d: 'Periksa dan validasi BPPU', step: 3, r: ['owner', 'admin'] },
  { k: 'draft', l: 'Draft SPT Masa', ic: 'sheet', d: 'Bukti potong tervalidasi & No BPPU', step: 4, r: ['owner', 'admin'] },
  { k: 'pengiriman', l: 'Pengiriman BPPU', ic: 'send', d: 'Kirim bukti potong yang siap', step: 5, r: ['owner', 'admin'] },
  { k: 'rekap', l: 'Rekap Bulanan', ic: 'cal', d: 'Rekap PPh bulanan entitas', r: ['owner', 'admin'] },
  { k: 'histori', l: 'Histori Vendor', ic: 'hist', d: 'Jejak transaksi per vendor', r: ['owner', 'admin'] },
  { k: 'report', l: 'Report Lintas Entitas', ic: 'chart', d: 'Rekap PPh per entitas', r: ['owner', 'admin'] },
  { k: 'master', l: 'Master Data', ic: 'db', d: 'Vendor, SKB, kode jasa', r: ['owner', 'admin'] },
  { k: 'revisi', l: 'Persetujuan Revisi', ic: 'pr', d: 'Setujui permintaan revisi', r: ['owner'] },
  { k: 'pengaturan', l: 'Pengaturan', ic: 'cog', d: 'Entitas, pengguna & cadangan data', r: ['owner'] }
];

const ENT0 = [
  ['en_4fd40a94fce945c7', 'PT. Pelayaran Multi Jaya Samudera', 'MJS'],
  ['en_6129c50bc8104851', 'PT. Global Maritim Indusitri', 'GMI'],
  ['en_72f7290344f54f10', 'PT. Gas Utama Nusantara', 'GUN'],
  ['en_79419079f6ee4c96', 'PT. Asia Mulia Transpasifik', 'AMT'],
  ['en_948615c9cdb44935', 'PT. Tanker Total Pasifik', 'TTP'],
  ['en_b162df95b1d042a6', 'PT. Waruna Shipyard Indonesia', 'WSI'],
  ['en_cb05ec6223214861', 'PT. Waruna Nusa Sentana', 'WNS'],
  ['en_e6a1549fae5c4aeb', 'PT. Indo Mulia Indah', 'IMI']
];
/* Master kode objek pajak (sumber: master kode jasa aplikasi TaxDepartment). [kode, jenis, uraian] */
const KODE0 = [
  ["22-100-06","PPH22","Pembayaran atas Pembelian Barang dan/atau Bahan untuk Kegiatan Usahanya oleh BUMN/Badan Usaha Tertentu"],
  ["22-100-07","PPH22","Penjualan Hasil Produksi Kepada Distributor di Dalam Negeri oleh Badan Usaha/Industri Tertentu (Industri Semen)"],
  ["22-100-08","PPH22","Penjualan Hasil Produksi Kepada Distributor di Dalam Negeri oleh Badan Usaha/Industri Tertentu (Industri Baja)"],
  ["22-100-09","PPH22","Penjualan Hasil Produksi Kepada Distributor di Dalam Negeri oleh Badan Usaha/Industri Tertentu (Industri Otomotif)"],
  ["22-100-10","PPH22","Penjualan Hasil Produksi Kepada Distributor di Dalam Negeri oleh Badan Usaha/Industri Tertentu (Industri Farmasi)"],
  ["22-100-11","PPH22","Penjualan Hasil Produksi Kepada Distributor di Dalam Negeri oleh Badan Usaha/Industri Tertentu (industri Kertas)"],
  ["22-100-12","PPH22","Penjualan Kendaraan Bermotor di Dalam Negeri oleh ATPM, APM dan Importir Umum Kendaraan Bermotor"],
  ["22-100-13","PPH22","Pembelian oleh Badan Usaha Berupa Komoditas Tambang Batubara, Mineral Logam dan Mineral Bukan Logam dari Badan atau Orang Pribadi Pemegang IUP"],
  ["22-100-14","PPH22","Penjualan Emas Batangan di Dalam Negeri oleh Badan Usaha"],
  ["22-100-15","PPH22","Pembelian Bahan Hasil Kehutanan yang Belum Melalui Proses Industri Manufaktur, untuk Keperluan Industrinya/Ekspornya oleh Badan Usaha Industri/Eksportir"],
  ["22-100-16","PPH22","Pembelian Bahan Hasil Perkebunan yang Belum Melalui Proses Industri Manufaktur, untuk Keperluan Industrinya/Ekspornya Oleh Badan Usaha Industri/Eksportir"],
  ["22-100-17","PPH22","Pembelian Bahan Hasil Pertanian yang Belum Melalui Proses Industri Manufaktur, untuk Keperluan Industrinya/Ekspornya Oleh Badan Usaha Industri/Eksportir"],
  ["22-100-18","PPH22","Pembelian Bahan Hasil Peternakan yang Belum Melalui Proses Industri Manufaktur, untuk Keperluan Industrinya/Ekspornya Oleh Badan Usaha Industri/Eksportir"],
  ["22-100-19","PPH22","Pembelian Bahan Hasil Perikanan yang Belum Melalui Proses Industri Manufaktur, untuk Keperluan Industrinya/Ekspornya Oleh Badan Usaha Industri/Eksportir"],
  ["22-100-20","PPH22","Penjualan BBM oleh Pertamina atau Anak Perusahaan Pertamina Kepada Selain SPBU/Agen/Penyalur (Tidak Final)"],
  ["22-100-21","PPH22","Penjualan BBM oleh Badan Usaha Selain Pertamina atau Anak Perusahaan Pertamina Kepada Selain SPBU/Agen/Penyalur (Tidak Final)"],
  ["22-100-22","PPH22","Penjualan Pelumas oleh Importir/Produsen"],
  ["22-100-23","PPH22","Penjualan Pulsa dan Kartu Perdana oleh Penyelenggara Distribusi Tingkat Kedua"],
  ["22-100-24","PPH22","Penjualan BBG oleh Produsen/Importir Kepada Selain SPBU/Agen/Penyalur (Tidak Final)"],
  ["22-401-01","PPH22","Penjualan BBM oleh Pertamina atau Anak Perusahaan Pertamina Kepada SPBU/Agen/Penyalur (Final)"],
  ["22-401-02","PPH22","Penjualan BBM oleh Badan Usaha Selain Pertamina atau Anak Perusahaan Pertamina Kepada SPBU/Agen/Penyalur (Final)"],
  ["22-401-03","PPH22","Penjualan BBG oleh produsen/importir Kepada SPBU/Agen/Penyalur (Final)"],
  ["22-403-01","PPH22","Penjualan Barang yang Tergolong Sangat Mewah"],
  ["22-403-02","PPH22","Penjualan Barang yang Tergolong Sangat Mewah Untuk Rumah Beserta Tanahnya, Apartemen, Kondominium dan Sejenisnya"],
  ["22-404-01","PPH22","Ekspor Komoditas Tambang Batubara, Mineral Logam, dan Mineral Bukan Logam yang Dilakukan Oleh Eksportir, Kecuali WP yang Terikat Dalam PKP2B dan KK"],
  ["22-900-01","PPH22","Pembayaran atas Pembelian Barang dan/atau Bahan untuk Kegiatan Usahanya oleh BUMN/Badan Usaha Tertentu"],
  ["23-100-01","PPH22","Impor yang Dipungut Ditjen Bea dan Cukai yang Dikenakan tarif 10%"],
  ["23-100-02","PPH22","Impor yang Dipungut Ditjen Bea dan Cukai yang Dikenakan tarif 7,5%"],
  ["23-100-03","PPH22","Impor yang Dipungut Ditjen Bea dan Cukai yang Dikenakan tarif 0,5%"],
  ["23-100-04","PPH22","Impor yang Dipungut Ditjen Bea dan Cukai atas Importir/Pemilik Barang yang Memiliki API"],
  ["23-100-05","PPH22","Impor yang Dipungut Ditjen Bea dan Cukai atas Importir/Pemilik Barang yang Tidak Memiliki API"],
  ["24-100-01","PPH23","Hadiah, Penghargaan, Bonus dan Lainnya Selain yang Telah Dipotong PPh Pasal 21 Ayat (1) Huruf E UU PPh"],
  ["24-100-02","PPH23","Sewa dan Penghasilan Lain Sehubungan dengan Penggunaan Harta Kecuali Sewa Tanah dan/atau Bangunan yang Telah Dikenai PPh Pasal 4 Ayat (2) UU PPh."],
  ["24-101-01","PPH23","Dividen"],
  ["24-102-01","PPH23","Bunga Selain yang Dikenakan PPh Pasal 4 ayat (2)"],
  ["24-103-01","PPH23","Royalti"],
  ["24-104-01","PPH23","Jasa Teknik"],
  ["24-104-02","PPH23","Jasa Manajemen"],
  ["24-104-03","PPH23","Jasa Konsultan"],
  ["24-104-04","PPH23","Jasa Penilai (Appraisal)"],
  ["24-104-05","PPH23","Jasa Aktuaris"],
  ["24-104-06","PPH23","Jasa Akuntansi, Pembukuan, dan Atestasi Laporan Keuangan"],
  ["24-104-07","PPH23","Jasa Hukum"],
  ["24-104-08","PPH23","Jasa Arsitektur"],
  ["24-104-09","PPH23","Jasa Perencanaan Kota dan Arsitektur Landscape;"],
  ["24-104-10","PPH23","Jasa Perancang (Design)"],
  ["24-104-11","PPH23","Jasa Pengeboran (Drilling) di Bidang Penambangan Minyak dan Gas Bumi (Migas) Kecuali yang Dilakukan oleh Badan Usaha Tetap (BUT)"],
  ["24-104-12","PPH23","Jasa Penunjang di Bidang Usaha Panas Bumi dan Penambangan Minyak dan Gas Bumi (Migas)"],
  ["24-104-13","PPH23","Jasa Penambangan dan Jasa Penunjang di Bidang Usaha Panas Bumi dan Penambangan Minyak dan Gas Bumi (Migas)"],
  ["24-104-14","PPH23","Jasa Penunjang di Bidang Penerbangan dan Bandar Udara"],
  ["24-104-15","PPH23","Jasa Penebangan Hutan"],
  ["24-104-16","PPH23","Jasa Pengolahan Limbah"],
  ["24-104-17","PPH23","Jasa Penyedia Tenaga Kerja dan/atau Tenaga Ahli (Outsourcing Services)"],
  ["24-104-18","PPH23","Jasa Perantara dan/atau Keagenan"],
  ["24-104-19","PPH23","Jasa Bidang Perdagangan Surat-Surat Berharga, Kecuali yang Dilakukan Bursa Efek, Kustodian Sentral Efek Indonesia (KSEI) dan Kliring Penjaminan Efek Indonesia (KPEI)"],
  ["24-104-20","PPH23","Jasa Kustodian/Penyimpanan/Penitipan, Kecuali yang Dilakukan Oleh KSEI"],
  ["24-104-21","PPH23","Jasa Pengisian Suara (Dubbing) dan/atau Sulih Suara"],
  ["24-104-22","PPH23","Jasa Mixing Film"],
  ["24-104-23","PPH23","Jasa Pembuatan Sarana Promosi Film, Iklan, Poster, Foto, Slide, Klise, Banner, Pamphlet, Baliho dan Folder"],
  ["24-104-24","PPH23","Jasa Sehubungan Dengan Software Atau Hardware Atau Sistem Komputer, Termasuk Perawatan, Pemeliharaan dan Perbaikan."],
  ["24-104-25","PPH23","Jasa Pembuatan dan/atau Pengelolaan Website"],
  ["24-104-26","PPH23","Jasa Internet Termasuk Sambungannya"],
  ["24-104-27","PPH23","Jasa Penyimpanan, Pengolahan dan/atau Penyaluran Data, Informasi, dan/atau Program"],
  ["24-104-28","PPH23","Jasa Instalasi/Pemasangan Mesin, Peralatan, Listrik, Telepon, Air, Gas, Ac dan/atau Tv Kabel, Selain Yang Dilakukan Oleh Wajib Pajak Yang Ruang Lingkupnya Di Bidang Konstruksi dan Mempunyai Izin dan/atau Sertifikasi Sebagai Pengusaha Konstruksi;"],
  ["24-104-29","PPH23","Jasa Perawatan/Perbaikan/Pemeliharaan Mesin, Peralatan, Listrik, Telepon, Air, Gas, Ac dan/atau Tv Kabel, Selain Yang Dilakukan Oleh Wajib Pajak Yang Ruang Lingkupnya di Bidang Konstruksi dan Mempunyai Izin dan/atau Sertifikasi Sebagai Pengusaha Konstruksi"],
  ["24-104-30","PPH23","Jasa Perawatan Kendaraan dan/atau Alat Transportasi Darat, Laut dan Udara"],
  ["24-104-31","PPH23","Jasa Maklon"],
  ["24-104-32","PPH23","Jasa Penyelidikan dan Keamanan"],
  ["24-104-33","PPH23","Jasa Penyelenggara Kegiatan Atau Event Organizer"],
  ["24-104-34","PPH23","Jasa Penyediaan Tempat dan/atau Waktu Dalam Media Massa, Media Luar Ruang Atau Media Lain Untuk Penyampaian Informasi, dan/atau Jasa Periklanan"],
  ["24-104-35","PPH23","Jasa Pembasmian Hama"],
  ["24-104-36","PPH23","Jasa Kebersihan Atau Cleaning Service"],
  ["24-104-37","PPH23","Jasa Sedot Septic Tank"],
  ["24-104-38","PPH23","Jasa Pemeliharaan Kolam"],
  ["24-104-39","PPH23","Jasa Katering Atau Tata Boga"],
  ["24-104-40","PPH23","Jasa Freight Forwarding"],
  ["24-104-41","PPH23","Jasa Logistik"],
  ["24-104-42","PPH23","Jasa Pengurusan Dokumen"],
  ["24-104-43","PPH23","Jasa Pengepakan"],
  ["24-104-44","PPH23","Jasa Loading dan Unloading"],
  ["24-104-45","PPH23","Jasa Laboratorium dan/atau Pengujian Kecuali yang Dilakukan Oleh Lembaga atau Institusi Pendidikan Dalam Rangka Penelitian Akademis"],
  ["24-104-46","PPH23","Jasa Pengelolaan Parkir"],
  ["24-104-47","PPH23","Jasa Penyondiran Tanah"],
  ["24-104-48","PPH23","Jasa Penyiapan dan/atau Pengolahan Lahan"],
  ["24-104-49","PPH23","Jasa Pembibitan dan/atau Penanaman Bibit"],
  ["24-104-50","PPH23","Jasa Pemeliharaan Tanaman"],
  ["24-104-51","PPH23","Jasa Pemanenan"],
  ["24-104-52","PPH23","Jasa Pengolahan Hasil Pertanian, Perkebunan, Perikanan, Peternakan dan/atau Perhutanan"],
  ["24-104-53","PPH23","Jasa Dekorasi"],
  ["24-104-54","PPH23","Jasa Pencetakan/Penerbitan"],
  ["24-104-55","PPH23","Jasa Penerjemahan"],
  ["24-104-56","PPH23","Jasa Pengangkutan/Ekspedisi Kecuali Yang Telah Diatur Dalam Pasal 15 Undang-Undang Pajak Penghasilan"],
  ["24-104-57","PPH23","Jasa Pelayanan Pelabuhan"],
  ["24-104-58","PPH23","Jasa Pengangkutan Melalui Jalur Pipa"],
  ["24-104-59","PPH23","Jasa Pengelolaan Penitipan Anak"],
  ["24-104-60","PPH23","Jasa Pelatihan dan/atau Kursus"],
  ["24-104-61","PPH23","Jasa Pengiriman dan Pengisian Uang Ke ATM"],
  ["24-104-62","PPH23","Jasa Sertifikasi"],
  ["24-104-63","PPH23","Jasa Survey"],
  ["24-104-64","PPH23","Jasa Tester"],
  ["24-104-65","PPH23","Jasa Selain Jasa-Jasa Tersebut di Atas yang Pembayarannya Dibebankan pada APBN (Anggaran Pendapatan dan Belanja Negara) Atau APBD (Anggaran Pendapatan dan Belanja Daerah)."],
  ["24-104-66","PPH23","Jasa Penyelenggaraan Layanan Transaksi Pembayaran Terkait dengan Distribusi Token Oleh Penyelenggara Distribusi"],
  ["24-104-67","PPH23","Jasa Pemasaran dengan Media Voucer Oleh Penyelenggara Voucer"],
  ["24-104-68","PPH23","Jasa Penyelenggaraan Layanan Transaksi Pembayaran Terkait dengan Distribusi Voucer Oleh Penyelenggara Voucer dan Penyelenggara Distribusi"],
  ["24-104-69","PPH23","Jasa Penyelenggaraan Program Loyalitas dan Penghargaan Pelanggan (Consumer Loyalty/Reward Program) Oleh Penyelenggara Voucer"],
  ["24-105-01","PPH23","Bunga pinjaman yang dibayarkan oleh penerima pinjaman melalui Penyelenggara Layanan Pinjam Meminjam yang diterima atau diperoleh pemberi pinjaman (Fintech)"],
  ["27-100-01","PPH26","Sewa dan Penghasilan Lain Sehubungan dengan Penggunaan Harta (PPh Pasal 26)"],
  ["27-100-02","PPH26","Hadiah dan Penghargaan (PPh Pasal 26)"],
  ["27-100-03","PPH26","Pensiun dan Pembayaran Berkala Lainnya"],
  ["27-100-04","PPH26","Keuntungan Karena Pembebasan Utang (PPh Pasal 26)"],
  ["27-100-05","PPH26","Penghasilan Dari Penjualan atau Pengalihan Harta di Indonesia (PPh Pasal 26)"],
  ["27-100-06","PPH26","Premi Asuransi/Reasuransi (PPh Pasal 26)"],
  ["27-101-01","PPH26","Dividen (PPh Pasal 26)"],
  ["27-102-01","PPH26","Bunga Selain Bunga Obligasi (PPh Pasal 26)"],
  ["27-102-02","PPH26","Premi Swap dan Transaksi Lindung Nilai Lainnya (PPh Pasal 26)"],
  ["27-103-01","PPH26","Royalti (PPh Pasal 26)"],
  ["27-104-01","PPH26","Imbalan Sehubungan dengan Jasa, Pekerjaan dan Kegiatan (PPh Pasal 26)"],
  ["27-105-01","PPH26","Penghasilan Kena Pajak BUT Setelah Pajak (PPh Pasal 26)"],
  ["27-107-01","PPH26","Bunga pinjaman yang dibayarkan oleh penerima pinjaman melalui Penyelenggara Layanan Pinjam Meminjam yang diterima atau diperoleh pemberi pinjaman (Fintech)"],
  ["28-402-01","PPH42","Pengalihan Hak atas Tanah dan/atau Bangunan"],
  ["28-402-02","PPH42","Pengalihan Rumah Sederhana dan Rumah Susun Sederhana yang Dilakukan oleh WP yang Usaha Pokoknya Mengalihkan Hak atas Tanah dan/atau Bangunan"],
  ["28-402-03","PPH42","Pengalihan Hak atas Tanah dan/atau Bangunan kepada Pemerintah, BUMN yang Mendapat Penugasan Khusus dari Pemerintah, atau BUMD yang Mendapat Penugasan Khusus dari Kepala Daerah, sesuai UU mengenai Pengadaan Tanah bagi Pembangunan untuk Kepentingan Umum"],
  ["28-403-01","PPH42","Persewaan Tanah dan/atau Bangunan"],
  ["28-403-02","PPH42","Persewaan Tanah dan/atau Bangunan"],
  ["28-405-01","PPH42","Hadiah Undian (yang diterima Wajib Pajak dalam negeri)"],
  ["28-405-02","PPH42","Hadiah Undian (yang diterima Wajib Pajak luar negeri)"],
  ["28-409-01","PPH42","Perencanaan Konstruksi (Dengan Kualifikasi Usaha)"],
  ["28-409-02","PPH42","Perencanaan Konstruksi (Tanpa Kualifikasi Usaha)"],
  ["28-409-03","PPH42","Pelaksanaan Konstruksi (Kualifikasi Usaha Kecil)"],
  ["28-409-04","PPH42","Pelaksanaan Konstruksi (Kualifikasi Usaha Menengah dan Besar)"],
  ["28-409-05","PPH42","Pelaksanaan Konstruksi (Tanpa Kualifikasi Usaha)"],
  ["28-409-06","PPH42","Pengawasan Konstruksi (Dengan Kualifikasi Usaha)"],
  ["28-409-07","PPH42","Pengawasan Konstruksi (Tanpa Kualifikasi Usaha)"],
  ["28-409-08","PPH42","Perencanaan Konstruksi (Dengan Kualifikasi Usaha)"],
  ["28-409-09","PPH42","Perencanaan Konstruksi (Tanpa Kualifikasi Usaha)"],
  ["28-409-10","PPH42","Pelaksanaan Konstruksi (Kualifikasi Usaha Kecil)"],
  ["28-409-11","PPH42","Pelaksanaan Konstruksi (Kualifikasi Usaha Menengah dan Besar)"],
  ["28-409-12","PPH42","Pelaksanaan Konstruksi (Tanpa Kualifikasi Usaha)"],
  ["28-409-13","PPH42","Pengawasan Konstruksi (Dengan Kualifikasi Usaha)"],
  ["28-409-14","PPH42","Pengawasan Konstruksi (Tanpa Kualifikasi Usaha)"],
  ["28-409-22","PPH42","Pekerjaan Konstruksi yang Dilakukan oleh Penyedia Jasa yang Memiliki Sertifikat Badan Usaha Kualifikasi Kecil atau Sertifikat Kompetensi Kerja untuk Usaha Orang Perseorangan"],
  ["28-409-23","PPH42","Pekerjaan Konstruksi yang Dilakukan oleh Penyedia Jasa yang Tidak Memiliki Sertifikat Badan Usaha Atau Sertifikat Kompetensi Kerja untuk Usaha Orang Perseorangan"],
  ["28-409-24","PPH42","Pekerjaan Konstruksi yang Dilakukan oleh Penyedia Jasa yang Memiliki Sertifikat Selain Sertifikat Badan Usaha Kualifikasi Kecil atau Sertifikat Kompetensi Kerja untuk Usaha Orang Perseorangan"],
  ["28-409-25","PPH42","Pekerjaan Konstruksi Terintegrasi yang Dilakukan oleh Penyedia Jasa yang Memiliki Sertifikat Badan Usaha"],
  ["28-409-26","PPH42","Pekerjaan Konstruksi Terintegrasi yang Dilakukan oleh Penyedia Jasa yang Tidak Memiliki Sertifikat Badan Usaha"],
  ["28-409-27","PPH42","Jasa Konsultansi Konstruksi yang Dilakukan oleh Penyedia Jasa yang Memiliki Sertifikat Badan Usaha atau Sertifikat Kompetensi Kerja untuk Usaha Orang Perseorangan"],
  ["28-409-28","PPH42","Jasa Konsultansi Konstruksi yang Dilakukan oleh Penyedia Jasa yang Tidak Memiliki Sertifikat Badan Usaha atau Sertifikat Kompetensi Kerja untuk Usaha Orang Perseorangan"],
  ["28-410-01","PPH15","Imbalan yang Diterima/Diperoleh Sehubungan dengan Pengangkutan Orang dan/atau Barang Termasuk Penyewaan Kapal Laut Oleh Perusahaan Pelayaran Dalam Negeri"],
  ["28-410-02","PPH15","Imbalan yang Dibayarkan/Terutang kepada Perusahaan Pelayaran Dalam Negeri"],
  ["28-411-01","PPH15","Imbalan yang Dibayarkan/Terutang kepada Perusahaan Pelayaran dan/atau Penerbangan Luar Negeri Sehubungan dengan Pengangkutan Orang dan/atau Barang (Selain Berdasarkan Perjanjian Charter)"],
  ["28-411-02","PPH15","Imbalan Charter Kapal Laut dan/atau Pesawat Udara yang Dibayarkan/Terutang kepada Perusahaan Pelayaran dan/atau Penerbangan Luar Negeri melalui BUT di Indonesia"],
  ["28-413-01","PPH15","Penghasilan Wajib Pajak Luar Negeri yang Mempunyai Kantor Perwakilan Dagang di Indonesia"],
  ["28-417-01","PPH42","Bunga Simpanan yang Dibayarkan oleh Koperasi kepada Anggota Wajib Pajak Orang Pribadi (bunga sampai dengan Rp240.000,00)"],
  ["28-417-02","PPH42","Bunga Simpanan yang Dibayarkan oleh Koperasi kepada Anggota Wajib Pajak Orang Pribadi (bunga di atas Rp240.000,00)"],
  ["28-419-01","PPH42","Dividen yang Diterima/Diperoleh Wajib Pajak Orang Pribadi Dalam Negeri"],
  ["28-421-01","PPH42","Uplift Hulu Migas"],
  ["28-421-02","PPH42","Participating Interest Eksplorasi Hulu Migas"],
  ["28-421-03","PPH42","Participating Interest Eksploitasi Hulu Migas"],
  ["28-421-04","PPH42","Participating Interest Ekplorasi Hulu Migas"],
  ["28-421-05","PPH42","Participating Interest Eksploitasi Hulu Migas"],
  ["28-423-01","PPH42","Transaksi dengan Wajib Pajak yang menggunakan tarif Peraturan Pemerintah Nomor 23 Tahun 2018"],
  ["28-499-01","PPH15","Penghasilan Wajib Pajak yang Melakukan Kegiatan Usaha Jasa Maklon (Contract Manufacturing) Internasional di Bidang Produksi Mainan Anak-Anak"],
  ["28-499-02","PPH42","Penghasilan yang Diterima atau Diperoleh Sehubungan dengan Kerja Sama dengan Lembaga Pengelola Investasi (LPI)"]
];

/* ---------- util ---------- */
const H = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('id-ID');
const RP = v => v == null || v === '' || isNaN(v) ? '-' : 'Rp ' + nf.format(Math.round(v));
const PCT = v => v == null || v === '' ? '-' : String(v).replace('.', ',') + '%';
const uid = p => p + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 16) : Math.random().toString(16).slice(2) + Date.now().toString(16)).slice(0, 16);
const nowIso = () => new Date().toISOString();
const todayWib = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 10);
const per = d => String(d || '').slice(0, 7);
const perLabel = p => { if (!p) return '-'; const [y, m] = p.split('-'); return `${BLN[+m - 1]} ${y}`; };
const dLabel = d => { if (!d) return '-'; const [y, m, x] = d.slice(0, 10).split('-'); return `${+x} ${BLS[+m - 1]} ${y}`; };
const dtLabel = iso => { if (!iso) return '-'; const d = new Date(iso); return d.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace('.', ':'); };
const normDok = s => String(s || '').trim().toUpperCase().replace(/\s+/g, '');
const normKode = s => String(s || '').replace(/\D/g, '');
const fmtKode = s => { const d = normKode(s); return d.length === 9 ? `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}` : String(s || '').trim(); };
const digits = s => String(s || '').replace(/\D/g, '');
const fmtNpwp = s => { const d = digits(s); return d ? d.replace(/(.{4})/g, '$1 ').trim() : '-'; };
const parseNum = s => { if (s == null) return NaN; let t = String(s).trim().replace(/[^\d.,-]/g, ''); if (!t) return NaN; if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); return parseFloat(t); };
const calcPph = (dpp, tarif) => Math.round((Number(dpp) || 0) * (Number(tarif) || 0) / 100);
const fsize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const toastx = (m, k) => { if (typeof toast === 'function') toast(m, k); else console.log(m); };

/* ---------- penyimpanan (localStorage) ---------- */
function seedDb() {
  const db = { v: 1, entities: {}, vendors: {}, skb: {}, kodejasa: {}, tx: {}, rev: {}, seq: {}, users: {} };
  const t = nowIso();
  ENT0.forEach(([id, nama, kode]) => db.entities[id] = { nama, kode, npwp: '', aktif: true, createdAt: t, updatedAt: t });
  KODE0.forEach(([kode, jenis, uraian, aktif]) => db.kodejasa[normKode(kode)] = { kode, jenis, uraian, aktif: aktif !== 0, updatedAt: t });
  return db;
}
let DB = (() => { try { const s = JSON.parse(localStorage.getItem(LSK.db)); if (s && s.entities) return s; } catch (e) {} return seedDb(); })();
function saveLocal() { try { localStorage.setItem(LSK.db, JSON.stringify(DB)); return true; } catch (e) { toastx('Gagal menyimpan ke peramban: ' + e.message, 'err'); return false; } }
function save() { const ok = saveLocal(); schedulePush(); return ok; }

/* ---------- sinkron ke server (n8n "PPh BPPU API" -> tab "PPH BPPU DB" di Google Sheet) ---------- */
// Webhook workflow n8n "PPh BPPU API (dashboard)". Kosongkan ('') untuk kembali ke mode lokal (data hanya di peramban ini).
const API = 'https://n8.waruna-group.co.id/webhook/pph-bppu-api';
const SCOLS = ['entities', 'vendors', 'skb', 'kodejasa', 'tx', 'rev'];
const SY = { mode: 'init', snap: {}, ver: {}, busy: false, again: false, err: '', at: '', lastPull: 0, t: null, retry: null };
try { const s0 = JSON.parse(localStorage.getItem('pphtd.sync.v1')); if (s0) { SY.snap = s0.snap || {}; SY.ver = s0.ver || {}; } } catch (e) {}
const saveSync = () => { try { localStorage.setItem('pphtd.sync.v1', JSON.stringify({ snap: SY.snap, ver: SY.ver })); } catch (e) {} };
const online = () => SY.mode === 'online';
function flat(db) { const o = {}; SCOLS.forEach(c => Object.entries(db[c] || {}).forEach(([id, v]) => { o[c + '/' + id] = v; })); return o; }
const splitKey = k => { const i = k.indexOf('/'); return [k.slice(0, i), k.slice(i + 1)]; };
const clean = d => { const { _assignNo, ...rest } = d || {}; return rest; };
const dirtyKeys = () => { const F = flat(DB); return Object.keys(F).filter(k => JSON.stringify(clean(F[k])) !== SY.snap[k] || (F[k] && F[k]._assignNo)); };
async function api(method, body) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 120000);
  try {
    const r = await fetch(API + (method === 'GET' ? '?t=' + Date.now() : ''), { method, signal: ctl.signal, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch (e) { throw new Error(r.ok ? 'respons server bukan JSON' : 'HTTP ' + r.status); }
    return j;
  } catch (e) { throw new Error(e.name === 'AbortError' ? 'waktu habis' : e.message); } finally { clearTimeout(tm); }
}
const redrawSafe = () => { if (ROOT && ROOT.isConnected && !modalOpen() && !(ROOT.contains(document.activeElement) && document.activeElement.matches('input,textarea,select'))) draw(); else if (ROOT) { const i = q('#px-sync'); if (i) i.innerHTML = syncInfo(); } };
async function pull() {
  if (!API) { SY.mode = 'local'; return; }
  if (SY.busy) return; SY.lastPull = Date.now();
  try {
    let j = await api('GET');
    // Tab "PPH BPPU DB" belum ada di Sheet: buat otomatis sekali (action setup), lalu muat ulang.
    if (!j.ok && !SY.setupTried && /belum dibuat|parse range|bad request/i.test(j.error || '')) {
      SY.setupTried = true; const s = await api('POST', { action: 'setup', by: me() });
      if (s && s.ok) j = await api('GET');
    }
    if (!j.ok) throw new Error(j.error || 'gagal memuat data server');
    const recs = j.records || {}; const F = flat(DB); const dirty = dirtyKeys();
    const nd = { v: 1, entities: {}, vendors: {}, skb: {}, kodejasa: {}, tx: {}, rev: {}, seq: DB.seq || {}, users: DB.users || {} };
    const snap = {}, ver = {};
    Object.entries(recs).forEach(([k, r]) => { const [c, id] = splitKey(k); if (!nd[c] || !r || !r.data) return; nd[c][id] = r.data; snap[k] = JSON.stringify(clean(r.data)); ver[k] = r.version; });
    const empty = !Object.keys(recs).length; const first = !Object.keys(SY.ver).length;
    // perubahan lokal yang belum terkirim tetap dipakai. Server kosong = unggah data awal dari peramban.
    // Peramban yang baru pertama tersambung hanya membawa data buatannya sendiri (bukan data awal entitas/kode jasa).
    const keepLocal = empty ? Object.keys(F) : first ? Object.keys(F).filter(k => !recs[k] && ['tx', 'rev', 'vendors', 'skb'].includes(splitKey(k)[0])) : dirty;
    keepLocal.forEach(k => { const [c, id] = splitKey(k); if (nd[c]) nd[c][id] = F[k]; });
    DB = nd; SY.snap = snap; SY.ver = ver; SY.mode = 'online'; SY.err = ''; SY.at = j.generated_at || '';
    saveLocal(); saveSync(); redrawSafe();
    if (dirtyKeys().length) push();
  } catch (e) { SY.mode = 'offline'; SY.err = e.message; redrawSafe(); }
}
function schedulePush() { clearTimeout(SY.t); SY.t = setTimeout(push, 250); }
async function push() {
  if (!online()) return; if (SY.busy) { SY.again = true; return; }
  const keys = dirtyKeys(); if (!keys.length) return;
  SY.busy = true; SY.again = false; const F = flat(DB);
  const ops = keys.slice(0, 300).map(k => { const d = F[k]; const op = { key: k, data: clean(d), baseVersion: SY.ver[k] ?? null }; if (d && d._assignNo) op.assignNo = d._assignNo; return op; });
  const sent = {}; ops.forEach(o => { sent[o.key] = JSON.stringify(F[o.key]); });
  try {
    const j = await api('POST', { action: 'save', by: me(), ops });
    if (j.ok) {
      const nos = [];
      (j.saved || []).forEach(sv => {
        const [c, id] = splitKey(sv.key); const local = DB[c] && DB[c][id];
        SY.snap[sv.key] = JSON.stringify(clean(sv.data)); SY.ver[sv.key] = sv.version;
        if (local && local._assignNo) nos.push(sv.data.no);
        if (!local || JSON.stringify(local) === sent[sv.key]) DB[c][id] = sv.data;
        else { const keep = clean(local); if (local._assignNo) keep.no = sv.data.no; DB[c][id] = keep; }
      });
      SY.err = ''; saveLocal(); saveSync();
      if (nos.length) toastx(`Tersimpan ke server · ${nos.join(', ')}`);
    } else if (j.conflict) {
      (j.conflicts || []).forEach(cf => { const [c, id] = splitKey(cf.key); if (cf.data) DB[c][id] = cf.data; else delete DB[c][id]; SY.snap[cf.key] = cf.data ? JSON.stringify(clean(cf.data)) : undefined; SY.ver[cf.key] = cf.version; });
      saveLocal(); saveSync(); toastx('Data sudah diubah pengguna lain; tampilan diperbarui dengan data terbaru. Silakan ulangi tindakan Anda.', 'err');
    } else throw new Error(j.error || 'server menolak');
  } catch (e) { SY.err = e.message; clearTimeout(SY.retry); SY.retry = setTimeout(push, 30000); }
  SY.busy = false; redrawSafe();
  if (SY.again || (online() && !SY.err && dirtyKeys().length)) schedulePush();
}
function syncInfo() {
  const n = dirtyKeys().length;
  if (!API) return 'Data PPh tersimpan di <b>peramban ini</b> (server belum disambungkan). Cadangkan lewat <b>Pengaturan → Ekspor cadangan</b>.';
  if (SY.mode === 'init') return 'Menghubungkan ke server PPh…';
  if (!online()) return `<b>Server PPh belum bisa dihubungi</b> (${H(SY.err)}). Data disimpan di peramban ini dan akan dikirim otomatis saat server aktif. <button class="btn sm" data-x="sync">Coba lagi</button>`;
  if (SY.err) return `<b style="color:var(--bad)">${n} perubahan belum tersimpan ke server</b> (${H(SY.err)}). <button class="btn sm" data-x="sync">Coba lagi</button>`;
  if (n || SY.busy) return `Menyimpan ${n} perubahan ke server…`;
  return `Tersinkron dengan Google Sheet <b>PPH BPPU DB</b> · dimuat ${H(SY.at || '-')} WIB · lampiran di Google Drive <b>Request PPH</b>. <button class="btn sm" data-x="sync">Muat ulang</button>`;
}
const U = Object.assign({ page: 'dashboard', ent: '', role: 'owner', user: '', m: '', y: String(new Date().getFullYear()), q: '', chip: {}, sub: {}, sort: {}, mine: false, dup: false, vendor: '', fj: '', fk: '', fs: '' },
  (() => { try { return JSON.parse(localStorage.getItem(LSK.ui)) || {}; } catch (e) { return {}; } })());
U.sel = new Set();
const saveUi = () => { try { const { sel, ...o } = U; localStorage.setItem(LSK.ui, JSON.stringify(o)); } catch (e) {} };
const me = () => U.user || (typeof S !== 'undefined' && S.user) || 'Tim Tax';

/* ---------- lampiran (IndexedDB) ---------- */
const IDB = {
  p: null,
  open() { if (!this.p) this.p = new Promise((res, rej) => { const r = indexedDB.open('pphtd-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); return this.p; },
  async run(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('f', mode); const st = t.objectStore('f'); let out; const r = fn(st); if (r) r.onsuccess = () => out = r.result; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); }); },
  put(id, rec) { return this.run('readwrite', s => s.put(rec, id)); },
  get(id) { return this.run('readonly', s => s.get(id)); },
  del(id) { return this.run('readwrite', s => s.delete(id)); },
  clear() { return this.run('readwrite', s => s.clear()); }
};
// SHA-256 sidik lampiran. crypto.subtle hanya ada di https/localhost; di alamat http dipakai versi JS murni.
function sha256js(u8) {
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const n = u8.length, total = Math.ceil((n + 9) / 64) * 64, m = new Uint8Array(total);
  m.set(u8); m[n] = 0x80; const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor(n / 0x20000000)); dv.setUint32(total - 4, (n * 8) >>> 0);
  const W = new Uint32Array(64); const r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = W[i - 15], b = W[i - 2]; W[i] = (W[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + W[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) >>> 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map(x => x.toString(16).padStart(8, '0')).join('');
}
async function sha256(blob) {
  try {
    const buf = await blob.arrayBuffer();
    if (typeof crypto !== 'undefined' && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
    return sha256js(new Uint8Array(buf));
  } catch (e) { return ''; }
}
async function storeFile(f) {
  if (online()) {
    const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(fr.error); fr.readAsDataURL(f); });
    const type = f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : /\.png$/i.test(f.name) ? 'image/png' : /\.webp$/i.test(f.name) ? 'image/webp' : 'image/jpeg');
    const j = await api('POST', { action: 'upload', by: me(), name: f.name, type, b64, prefix: 'BPPU' });
    if (!j.ok) throw new Error(j.error || 'upload gagal');
    return { assetId: j.id, link: j.link, driveName: j.name, name: f.name, type, size: f.size, sha: await sha256(f), at: nowIso(), by: me() };
  }
  const id = uid('as_'); await IDB.put(id, { name: f.name, type: f.type, size: f.size, blob: f }); return { assetId: id, name: f.name, type: f.type, size: f.size, sha: await sha256(f), at: nowIso(), by: me() }; }
function assetMeta(id) {
  for (const t of Object.values(DB.tx)) { const a = (t.lampiran || []).concat(t.bupot ? [t.bupot] : []).find(x => x && x.assetId === id); if (a) return a; }
  for (const k of Object.values(DB.skb)) if (k.file && k.file.assetId === id) return k.file;
  for (const r of Object.values(DB.rev)) { const a = (r.attachAdd || []).find(x => x.assetId === id); if (a) return a; }
  return null;
}
async function openFile(id, download) {
  const m = assetMeta(id);
  if (m && m.link) { window.open(download ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}` : m.link, '_blank', 'noopener'); return; }
  const r = await IDB.get(id).catch(() => null);
  if (!r) { toastx('File tidak ditemukan di peramban ini', 'err'); return; }
  const url = URL.createObjectURL(r.blob);
  if (download) { const a = document.createElement('a'); a.href = url; a.download = r.name; a.click(); } else window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- akses data ---------- */
const ents = () => Object.entries(DB.entities).map(([id, e]) => ({ id, ...e })).sort((a, b) => a.nama.localeCompare(b.nama));
const ent = id => DB.entities[id] ? { id, ...DB.entities[id] } : null;
const entShort = id => (DB.entities[id] && DB.entities[id].kode) || (DB.entities[id] ? DB.entities[id].nama.replace(/^PT\.?\s*/i, '').split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase() : '?');
const vendor = id => DB.vendors[id] ? { id, ...DB.vendors[id] } : null;
const vendors = () => Object.entries(DB.vendors).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.nama.localeCompare(b.nama));
const vName = t => (DB.vendors[t.vendorId] || {}).nama || '-';
const vIdent = v => v ? (digits(v.npwp) ? fmtNpwp(v.npwp) : digits(v.nik) ? fmtNpwp(v.nik) : '-') : '-';
const kodeOf = k => DB.kodejasa[normKode(k)] || null;
const txs = () => Object.entries(DB.tx).map(([id, t]) => ({ id, ...t }));
const tx = id => DB.tx[id] ? { id, ...DB.tx[id] } : null;
const revs = () => Object.entries(DB.rev).map(([id, r]) => ({ id, ...r })).sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));
const allowedEnts = () => { if (U.role !== 'user') return ents().filter(e => e.aktif !== false); const u = DB.users[me()]; return ents().filter(e => e.aktif !== false && (!u || !u.entities || !u.entities.length || u.entities.includes(e.id))); };
function curEnt() { const a = allowedEnts(); if (!a.find(e => e.id === U.ent)) U.ent = a[0] ? a[0].id : ''; return U.ent; }
const entTx = () => txs().filter(t => t.entityId === curEnt());
const skbFor = (vendorId, tgl) => Object.entries(DB.skb).map(([id, s]) => ({ id, ...s })).find(s => s.vendorId === vendorId && s.aktif !== false && s.mulai <= tgl && tgl <= s.akhir) || null;
function hitung(t, kode) {
  const k = kodeOf(kode); if (!k) return { ok: false, reason: 'Kode jasa tidak ditemukan di master' };
  if (!k.aktif) return { ok: false, reason: 'Kode jasa nonaktif di master' };
  const s = skbFor(t.vendorId, t.tglPotong); const tarif = s ? 0 : Number(t.tarifAwal) || 0;
  return { ok: true, kode: k.kode, jenis: k.jenis, tarifAkhir: tarif, pph: calcPph(t.dpp, tarif), skbId: s ? s.id : null, skbNomor: s ? s.nomor : null };
}
const kodeValid = t => !t.kodeJasa || (kodeOf(t.kodeJasa) && kodeOf(t.kodeJasa).aktif);
const lampiran = t => (t.lampiran || []).filter(x => !x.removed);
function dupOf(t, list) {
  const L = list || txs(); const n = t.nomorDokNorm || normDok(t.nomorDok); const shas = new Set(lampiran(t).map(x => x.sha).filter(Boolean));
  return L.filter(o => o.id !== t.id && o.status !== ST.DB && ((n && o.entityId === t.entityId && o.vendorId === t.vendorId && (o.nomorDokNorm || normDok(o.nomorDok)) === n) || (shas.size && lampiran(o).some(x => x.sha && shas.has(x.sha)))));
}
const pendingRev = t => revs().find(r => r.txId === t.id && r.status === 'MENUNGGU');
const lastAct = t => (t.history || []).slice(-1)[0] || {};
const can = p => (PAGES.find(x => x.k === p) || { r: [] }).r.includes(U.role);

/* ---------- mutasi ---------- */
function hist(action, from, to, note) { return { action, at: nowIso(), by: me(), from, to, note: note || '' }; }
function mut(id, patch, action, note) {
  const o = DB.tx[id]; if (!o) return;
  const to = patch.status || o.status;
  DB.tx[id] = { ...o, ...patch, updatedAt: nowIso(), updatedBy: me(), version: (o.version || 0) + 1, history: (o.history || []).concat([hist(action, o.status, to, note)]) };
}
function nextNo(entityId) {
  const p = per(todayWib()); const k = `${entityId}_${p}`; const n = ((DB.seq[k] && DB.seq[k].n) || 0) + 1; DB.seq[k] = { n };
  return `REQ-${p}-${String(n).padStart(4, '0')}`;
}

/* ---------- DOM ---------- */
let ROOT = null;
const q = s => ROOT && ROOT.querySelector(s);
const qa = s => ROOT ? [...ROOT.querySelectorAll(s)] : [];
function root() {
  if (ROOT) return ROOT;
  if (!document.querySelector('link[data-pph-css]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'pph.css?v=1'; l.dataset.pphCss = '1'; document.head.appendChild(l); }
  ROOT = document.createElement('div');
  ROOT.className = 'px-root';
  ROOT.innerHTML = '<div class="px" id="px-app"></div><div class="px-modal" id="px-modal"><div class="px-mbox" id="px-mbox"></div></div><div class="px-modal" id="px-modal2"><div class="px-mbox sm" id="px-mbox2"></div></div>';
  ROOT.addEventListener('click', onClick);
  ROOT.addEventListener('change', onChange);
  ROOT.addEventListener('input', onInput);
  ROOT.addEventListener('keydown', e => { if (e.key === 'Escape') { if (q('#px-modal2.on')) close2(); else if (q('#px-modal.on')) close1(); } if (e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-open]')) openTx(e.target.dataset.open); });
  ROOT.addEventListener('dragover', e => { const d = e.target.closest && e.target.closest('.px-drop'); if (d) { e.preventDefault(); d.classList.add('on'); } });
  ROOT.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('.px-drop'); if (d) d.classList.remove('on'); });
  ROOT.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('.px-drop'); if (d) { e.preventDefault(); d.classList.remove('on'); addFormFiles([...e.dataTransfer.files]); } });
  return ROOT;
}
const modalOpen = () => !!(ROOT && (q('#px-modal.on') || q('#px-modal2.on')));
function draw() {
  if (!ROOT) return;
  if (!can(U.page)) U.page = PAGES.find(p => can(p.k)).k;
  curEnt();
  const P = PAGES.find(p => p.k === U.page);
  const e = ent(U.ent);
  const nRev = revs().filter(r => r.status === 'MENUNGGU').length;
  const cnt = { kodejasa: entTx().filter(t => t.status === ST.KJ).length, validasi: entTx().filter(t => t.status === ST.MV).length, draft: entTx().filter(t => t.status === ST.TV && !t.noBppu).length, pengiriman: entTx().filter(t => t.status === ST.SK).length, revisi: nRev };
  const side = `<aside class="px-side"><div class="px-brand"><i>${svg('money', 16)}</i>PPh · BPPU</div>
    ${PAGES.filter(p => can(p.k)).map(p => `<button class="${p.k === U.page ? 'on' : ''}" data-x="page" data-v="${p.k}" title="${H(p.d)}">${svg(p.ic)}<span>${H(p.l)}</span>${cnt[p.k] ? `<em>${cnt[p.k]}</em>` : ''}</button>`).join('')}
    <div class="px-who"><i>${H(me().slice(0, 1).toUpperCase())}</i><div><b>${H(me())}</b>${ROLES[U.role]}</div></div></aside>`;
  const head = `<div class="px-head"><div class="px-hic">${svg(P.ic, 24)}</div><div><h2>${H(P.l)}</h2><p>${['report', 'master', 'revisi', 'pengaturan'].includes(U.page) ? 'Semua entitas' : e ? H(e.nama) : 'Belum ada entitas'}${P.step ? ` · Langkah ${P.step} dari 5` : ''} · ${H(P.d)}</p></div>
    <div class="px-role">Masuk sebagai <select data-x="role" aria-label="Peran">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${k === U.role ? 'selected' : ''}>${l} · ${H(me())}</option>`).join('')}</select></div></div>
    ${['report', 'master', 'revisi', 'pengaturan'].includes(U.page) ? '' : `<div class="px-ents">${allowedEnts().map(x => `<button class="px-ent ${x.id === U.ent ? 'on' : ''}" data-x="ent" data-v="${x.id}"><i>${H(entShort(x.id))}</i><span><b>${H(x.nama)}</b><small>${x.npwp ? fmtNpwp(x.npwp) : 'Tanpa NPWP'}</small></span></button>`).join('')}</div>`}`;
  let body = '';
  try { body = VIEWS[U.page](); } catch (err) { console.error(err); body = `<div class="px-card"><div class="px-bad">Terjadi kesalahan tampilan: ${H(err.message)}</div></div>`; }
  const fa = document.activeElement, fid = fa && ROOT.contains(fa) && fa.id, pos = fid && fa.selectionStart;
  q('#px-app').innerHTML = side + `<div class="px-main">${head}${body}<div class="px-info" id="px-sync">${syncInfo()}</div></div>`;
  if (fid) { const n = q('#' + fid); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch (e) {} } }
  saveUi();
}

/* ---------- komponen ---------- */
const badge = s => `<span class="px-badge ${STC[s] || ''}"><span class="px-dot" style="background:${STDOT[s] || '#999'}"></span>${STL[s] || H(s)}</span>`;
const jen = j => j ? `<span class="px-j ${j}">${JL[j] || H(j)}</span>` : '-';
const pill = (cls, t) => `<span class="px-badge ${cls}">${t}</span>`;
function monthTools(extra = '', opt = {}) {
  const ys = []; const y0 = new Date().getFullYear(); for (let y = y0 + 1; y >= y0 - 4; y--) ys.push(y);
  const mm = U.m || (opt.noAll ? curPeriod().slice(5, 7) : '');
  return `<div class="px-tools"><select data-x="m" aria-label="Bulan">${opt.noAll ? '' : `<option value="">Semua bulan</option>`}${BLN.map((b, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}" ${mm === v ? 'selected' : ''}>${b}</option>`; }).join('')}</select>
    <select data-x="y" aria-label="Tahun">${ys.map(y => `<option ${String(y) === U.y ? 'selected' : ''}>${y}</option>`).join('')}</select>${extra}</div>`;
}
const inPeriod = t => (!U.y || per(t.tglPotong).slice(0, 4) === U.y) && (!U.m || per(t.tglPotong).slice(5, 7) === U.m);
const curPeriod = () => `${U.y}-${U.m || String(new Date().getMonth() + 1).padStart(2, '0')}`;
const searchBox = ph => `<input type="search" id="px-q" data-x="q" placeholder="${H(ph)}" value="${H(U.q)}">`;
function matchQ(t) {
  if (!U.q) return true; const s = U.q.toLowerCase(); const v = DB.vendors[t.vendorId] || {};
  return [t.no, t.nomorDok, v.nama, v.npwp, v.nik, t.pic, t.ket, t.kodeJasa, t.noBppu].some(x => String(x || '').toLowerCase().includes(s)) || (digits(s) && [v.npwp, v.nik].some(x => digits(x).includes(digits(s))));
}
function chips(key, list, def) {
  const cur = U.chip[key] ?? def;
  return `<div class="px-chips">${list.map(([k, l, n, dot]) => `<button class="px-chip ${cur === k ? 'on' : ''}" data-x="chip" data-k="${key}" data-v="${k}">${dot ? `<span class="px-dot" style="background:${dot}"></span>` : ''}${l}<u>${n}</u></button>`).join('')}</div>`;
}
const COLS = {
  no: { l: 'No. Permintaan', r: t => `<b class="mono">${H(t.no)}</b>`, s: t => t.no },
  ent: { l: 'Entitas', r: t => H((DB.entities[t.entityId] || {}).nama || '-'), s: t => (DB.entities[t.entityId] || {}).nama },
  tgl: { l: 'Tgl Pemotongan', r: t => dLabel(t.tglPotong), s: t => t.tglPotong },
  vendor: { l: 'Vendor', r: t => `<span class="clip">${H(vName(t))}</span>`, s: t => vName(t) },
  ident: { l: 'NIK/NPWP', r: t => `<span class="mono">${vIdent(vendor(t.vendorId))}</span>`, s: t => vIdent(vendor(t.vendorId)) },
  dok: { l: 'No Dokumen', r: t => H(t.nomorDok || '-'), s: t => t.nomorDok },
  dpp: { l: 'DPP', n: 1, r: t => `<span class="mono">${RP(t.dpp)}</span>`, s: t => t.dpp },
  tarifAwal: { l: 'Tarif Awal', n: 1, r: t => PCT(t.tarifAwal), s: t => t.tarifAwal },
  pphS: { l: 'PPh Sementara', n: 1, r: t => `<span class="mono">${RP(t.pphSementara)}</span>`, s: t => t.pphSementara },
  pic: { l: 'PIC/Divisi', r: t => H(t.pic || '-'), s: t => t.pic },
  ket: { l: 'Keterangan', r: t => `<span class="clip" title="${H(t.ket)}">${H(t.ket || '-')}</span>`, s: t => t.ket },
  lamp: { l: 'Lampiran', n: 1, r: t => lampiran(t).length, s: t => lampiran(t).length },
  kode: { l: 'Kode Jasa', r: t => t.kodeJasa ? `<span class="mono">${H(t.kodeJasa)}</span>${kodeValid(t) ? '' : ' ' + pill('bad', 'tidak valid')}` : pill('warn', 'Belum diisi'), s: t => t.kodeJasa },
  jenis: { l: 'Jenis PPh', r: t => jen(t.jenis), s: t => t.jenis },
  tarif: { l: 'Tarif Akhir', n: 1, r: t => t.tarifAkhir == null ? '-' : PCT(t.tarifAkhir), s: t => t.tarifAkhir },
  pph: { l: 'Nilai PPh', n: 1, r: t => `<span class="mono px-j ${t.jenis || ''}">${RP(t.pph)}</span>`, s: t => t.pph },
  skb: { l: 'SKB', r: t => t.skbNomor ? pill('ok', H(t.skbNomor)) : '-', s: t => t.skbNomor },
  bppu: { l: 'No BPPU', r: t => t.noBppu ? `<b class="mono">${H(t.noBppu)}</b>` : pill('warn', 'Belum ada'), s: t => t.noBppu },
  bupot: { l: 'Bukti Potong', r: t => t.bupot ? `<span class="clip">${H(t.bupot.name)}</span>` : pill('warn', 'Belum diunggah'), s: t => t.bupot && t.bupot.name },
  kirim: { l: 'Waktu Kirim', r: t => t.sentAt ? dtLabel(t.sentAt) : '-', s: t => t.sentAt },
  ind: { l: 'Indikator', r: t => { const d = dupOf(t).length; const r = pendingRev(t); return [d ? pill('bad', `Duplikat (${d})`) : '', r ? pill('warn', 'Revisi menunggu') : '', t.skbId ? pill('ok', 'SKB') : ''].join(' ') || '-'; }, s: t => dupOf(t).length },
  status: { l: 'Status', r: t => badge(t.status) + (dupOf(t).length ? ' ' + pill('bad', 'Duplikat') : '') + (pendingRev(t) ? ' ' + pill('warn', 'Revisi') : ''), s: t => STL[t.status] }
};
function table(key, cols, rows, o = {}) {
  const so = U.sort[key] || o.sort || { k: cols[0], d: 1 };
  const C = COLS[so.k];
  if (C) rows = rows.slice().sort((a, b) => { const x = C.s(a), y = C.s(b); return (x == null ? '' : x) > (y == null ? '' : y) ? so.d : (x == null ? '' : x) < (y == null ? '' : y) ? -so.d : 0; });
  const selAll = o.sel && rows.length && rows.every(r => U.sel.has(r.id));
  return `<div class="px-tw"><table class="px-t"><thead><tr>${o.sel ? `<th class="nos"><input type="checkbox" class="px-sel" data-x="selall" data-v="${rows.map(r => r.id).join(',')}" ${selAll ? 'checked' : ''} aria-label="Pilih semua"></th>` : ''}${cols.map(k => `<th class="${COLS[k].n ? 'n' : ''}" data-x="sort" data-k="${key}" data-v="${k}">${COLS[k].l}<s>${so.k === k ? (so.d > 0 ? '▲' : '▼') : '↕'}</s></th>`).join('')}</tr></thead>
    <tbody>${rows.length ? rows.map(t => `<tr data-open="${t.id}" tabindex="0">${o.sel ? `<td><input type="checkbox" class="px-sel" data-x="sel" data-v="${t.id}" ${U.sel.has(t.id) ? 'checked' : ''} aria-label="Pilih ${H(t.no)}"></td>` : ''}${cols.map(k => `<td class="${COLS[k].n ? 'n' : ''}">${COLS[k].r(t)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length + (o.sel ? 1 : 0)}" class="px-empty">${o.empty || 'Tidak ada data.'}</td></tr>`}</tbody></table></div>`;
}
function tiles(list) {
  const sum = (j) => list.filter(t => !j || t.jenis === j).reduce((a, t) => a + (Number(t.pph) || 0), 0);
  return `<div class="px-tiles"><div class="px-tile"><span>Dokumen</span><b>${list.length}</b></div><div class="px-tile"><span>Total DPP</span><b>${RP(list.reduce((a, t) => a + (Number(t.dpp) || 0), 0))}</b></div>
    ${JENIS.map(j => `<div class="px-tile"><span>${JL[j]}</span><b class="px-j ${j}">${RP(sum(j))}</b></div>`).join('')}<div class="px-tile hl"><span>PPh Dilaporkan</span><b>${RP(sum())}</b></div></div>`;
}

/* ---------- halaman ---------- */
const VIEWS = {};
VIEWS.dashboard = () => {
  const L = entTx(); const p = curPeriod(); const rep = L.filter(t => REPORTED.includes(t.status) && per(t.tglPotong) === p);
  const dups = L.filter(t => t.status !== ST.DB && dupOf(t).length).length;
  const stat = (go, ic, k, n, s) => `<button class="px-stat" data-x="page" data-v="${go}"><div class="k"><i>${svg(ic, 17)}</i>${k}</div><b>${n}</b><small>${s}</small></button>`;
  return `<div class="px-g4">${stat('kodejasa', 'tag', 'Menunggu Kode Jasa', L.filter(t => t.status === ST.KJ).length, 'Langkah 2 · Isi Jenis dan Kode Jasa')}${stat('validasi', 'shield', 'Menunggu Validasi', L.filter(t => t.status === ST.MV).length, 'Langkah 3 · Validasi BPPU')}
    ${stat('draft', 'sheet', 'Draft · Tanpa No BPPU', L.filter(t => t.status === ST.TV && !t.noBppu).length, 'Langkah 4 · Draft SPT Masa')}${stat('pengiriman', 'send', 'Siap Dikirim', L.filter(t => t.status === ST.SK).length, `Langkah 5 · ${L.filter(t => t.status === ST.TK).length} sudah terkirim`)}</div>
    <div class="px-card"><div class="px-ct"><div><h3>PPh Dilaporkan · ${perLabel(p)}</h3><p class="px-sub">Transaksi Tervalidasi, Siap Dikirim, dan Terkirim berdasarkan tanggal pemotongan.</p></div>${monthTools('', { noAll: true }).replace('px-tools', 'px-tools" style="margin-top:0')}</div>${tiles(rep)}</div>
    <div class="px-g3">${stat('permintaan', 'alert', 'Ditolak', L.filter(t => t.status === ST.DT).length, 'Perlu perbaikan lewat Request Revision')}${can('revisi') ? stat('revisi', 'pr', 'Revisi Menunggu', revs().filter(r => r.status === 'MENUNGGU' && r.entityId === U.ent).length, 'Persetujuan Revisi') : ''}${stat('permintaan', 'copy', 'Indikasi Duplikat', dups, 'Nomor dokumen / lampiran sama')}</div>`;
};
VIEWS.permintaan = () => {
  const sub = U.sub.permintaan || 'list';
  const head = `<div class="px-ct"><div><h3>Permintaan BPPU</h3><p class="px-sub">Catat data awal transaksi. Kode jasa dan jenis PPh diisi di modul berikutnya.</p></div><div class="px-btns"><button class="btn" data-x="export" data-v="permintaan">Ekspor Excel</button><button class="btn dark" data-x="new">+ Permintaan Baru</button></div></div>`;
  const myRev = revs().filter(r => r.requestedBy === me() && r.entityId === U.ent);
  const tabs = `<div class="px-tabs"><button class="${sub === 'list' ? 'on' : ''}" data-x="sub" data-k="permintaan" data-v="list">Daftar Permintaan</button><button class="${sub === 'rev' ? 'on' : ''}" data-x="sub" data-k="permintaan" data-v="rev">Revisi Saya (${myRev.filter(r => r.status === 'MENUNGGU').length} menunggu)</button></div>`;
  if (sub === 'rev') return `<div class="px-card">${head}${tabs}${revList(myRev, false)}</div>`;
  let L = entTx().filter(inPeriod).filter(matchQ);
  if (U.mine) L = L.filter(t => t.createdBy === me());
  const nd = L.filter(t => t.status !== ST.DB && dupOf(t).length).length;
  if (U.dup) L = L.filter(t => t.status !== ST.DB && dupOf(t).length);
  const c = s => L.filter(t => t.status === s).length;
  const cur = U.chip.perm ?? 'ALL';
  const rows = cur === 'ALL' ? L.filter(t => t.status !== ST.DB) : L.filter(t => t.status === cur);
  return `<div class="px-card">${head}${tabs}${monthTools(`${searchBox('Cari No. permintaan / No dokumen / vendor / NPWP / PIC…')}<label><input type="checkbox" class="px-sel" data-x="mine" ${U.mine ? 'checked' : ''}> Dibuat oleh saya</label><label><input type="checkbox" class="px-sel" data-x="dup" ${U.dup ? 'checked' : ''}> Indikasi duplikat (${nd})</label>`)}
    ${chips('perm', [['ALL', 'Semua Status', L.filter(t => t.status !== ST.DB).length], [ST.KJ, 'Menunggu Pengisian Kode Jasa', c(ST.KJ), STDOT[ST.KJ]], [ST.MV, 'Menunggu Validasi', c(ST.MV), STDOT[ST.MV]], [ST.TV, 'Tervalidasi / Draft', c(ST.TV), STDOT[ST.TV]], [ST.SK, 'Siap Dikirim', c(ST.SK), STDOT[ST.SK]], [ST.TK, 'Terkirim', c(ST.TK), STDOT[ST.TK]], [ST.DT, 'Ditolak', c(ST.DT), STDOT[ST.DT]], [ST.DB, 'Dibatalkan', c(ST.DB), STDOT[ST.DB]]], 'ALL')}
    ${table('perm', ['no', 'tgl', 'vendor', 'ident', 'dok', 'dpp', 'tarifAwal', 'pphS', 'pic', 'ket', 'lamp', 'status'], rows, { sort: { k: 'no', d: -1 }, empty: 'Belum ada permintaan untuk filter ini.' })}</div>`;
};
VIEWS.kodejasa = () => {
  let L = entTx().filter(t => [ST.KJ, ST.MV].includes(t.status)).filter(inPeriod).filter(matchQ);
  if (U.fk) L = L.filter(t => normKode(t.kodeJasa) === U.fk);
  const isRej = t => t.status === ST.KJ && lastAct(t).action === 'TOLAK_VALIDASI';
  const F = { KOSONG: t => t.status === ST.KJ && !isRej(t), TOLAK: isRej, MV: t => t.status === ST.MV, INVALID: t => !kodeValid(t), SKB: t => !!t.skbId, ALL: () => true };
  const cur = U.chip.kode ?? 'KOSONG';
  const usedK = [...new Set(entTx().map(t => normKode(t.kodeJasa)).filter(Boolean))].sort();
  return `<div class="px-card"><h3>Isi Jenis dan Kode Jasa</h3><p class="px-sub">Pilih kode jasa dari master. Jenis PPh terisi otomatis dan SKB diperiksa berdasarkan tanggal pemotongan. Perubahan kode yang sudah terisi melalui Request Revision (disetujui Super Admin).</p>
    ${monthTools(`<select data-x="fk" aria-label="Kode"><option value="">Semua kode</option>${usedK.map(k => `<option value="${k}" ${U.fk === k ? 'selected' : ''}>${fmtKode(k)}</option>`).join('')}</select>${searchBox('Cari no., vendor, NPWP/NIK, PIC…')}`)}
    ${chips('kode', [['KOSONG', 'Belum diisi', L.filter(F.KOSONG).length, STDOT[ST.KJ]], ['TOLAK', 'Ditolak di Validasi', L.filter(F.TOLAK).length, STDOT[ST.DT]], ['MV', 'Menunggu validasi', L.filter(F.MV).length, STDOT[ST.MV]], ['INVALID', 'Kode tidak valid', L.filter(F.INVALID).length, STDOT[ST.DT]], ['SKB', `SKB aktif · 0%`, L.filter(F.SKB).length, STDOT[ST.TV]], ['ALL', 'Semua', L.length]], 'KOSONG')}
    <p class="px-sub" style="margin-top:10px">Klik baris transaksi untuk mengisi kode jasa.</p>
    ${table('kode', ['no', 'vendor', 'ident', 'tgl', 'dok', 'dpp', 'tarifAwal', 'pic', 'ket', 'kode', 'jenis', 'tarif', 'pph', 'ind', 'status'], L.filter(F[cur] || F.ALL), { empty: 'Tidak ada transaksi untuk filter ini.' })}</div>`;
};
VIEWS.validasi = () => {
  const L = entTx().filter(t => t.status === ST.MV && kodeValid(t)).filter(inPeriod).filter(matchQ);
  const n = L.filter(t => U.sel.has(t.id)).length;
  return `<div class="px-card"><h3>Validasi BPPU</h3><p class="px-sub">Transaksi Menunggu Validasi yang sudah memiliki kode jasa valid. Periode SPT mengikuti tanggal pemotongan.</p>
    ${monthTools(`${searchBox('Cari no., vendor, NPWP/NIK, kode…')}<span class="px-sub" style="margin:0">${n} dipilih</span><button class="btn dark" data-x="valsel" ${n ? '' : 'disabled'}>Validasi terpilih</button>`)}
    ${table('val', ['no', 'vendor', 'ident', 'tgl', 'dok', 'dpp', 'kode', 'jenis', 'tarif', 'pph', 'skb', 'lamp', 'pic'], L, { sel: true, sort: { k: 'tgl', d: 1 }, empty: 'Tidak ada transaksi yang menunggu validasi.' })}</div>`;
};
VIEWS.draft = () => {
  const L = entTx().filter(t => [ST.TV, ST.SK].includes(t.status)).filter(inPeriod).filter(matchQ);
  const cur = U.chip.draft ?? 'ALL';
  const rows = cur === 'BELUM' ? L.filter(t => !t.noBppu) : cur === 'SUDAH' ? L.filter(t => t.noBppu) : L;
  return `<div class="px-card"><div class="px-ct"><div><h3>Draft SPT Masa</h3><p class="px-sub">Bukti potong tervalidasi untuk periode SPT (tanggal pemotongan). Isi No BPPU dari Coretax di detail transaksi; setelah tersimpan, transaksi tetap di sini dan disalin ke Pengiriman BPPU.</p></div><div class="px-btns"><button class="btn" data-x="export" data-v="draft">Ekspor Excel</button></div></div>
    ${monthTools(searchBox('Cari no., vendor, No BPPU…'))}
    ${chips('draft', [['ALL', 'Semua', L.length], ['BELUM', 'Belum ada No BPPU', L.filter(t => !t.noBppu).length, STDOT[ST.KJ]], ['SUDAH', 'Sudah ada No BPPU', L.filter(t => t.noBppu).length, STDOT[ST.TV]]], 'ALL')}
    ${tiles(rows)}${table('draft', ['no', 'vendor', 'ident', 'tgl', 'dok', 'dpp', 'kode', 'jenis', 'tarif', 'pph', 'skb', 'bppu', 'status'], rows, { sort: { k: 'tgl', d: 1 }, empty: 'Belum ada transaksi tervalidasi untuk periode ini.' })}</div>`;
};
VIEWS.pengiriman = () => {
  const L = entTx().filter(t => [ST.SK, ST.TK].includes(t.status)).filter(inPeriod).filter(matchQ);
  const cur = U.chip.kirim ?? ST.SK;
  const rows = cur === 'ALL' ? L : L.filter(t => t.status === cur);
  const sel = rows.filter(t => U.sel.has(t.id) && t.status === ST.SK);
  return `<div class="px-card"><div class="px-ct"><div><h3>Pengiriman BPPU</h3><p class="px-sub">Bukti potong yang sudah memiliki No BPPU dan siap dikirim. Aplikasi ini tidak terhubung ke Coretax/DJP: “Kirim” menandai status di sistem internal setelah bukti potong Anda kirim di Coretax.</p></div>
    <div class="px-btns"><button class="btn" data-x="bupotbulk">Unggah Bukti Potong</button><button class="btn" data-x="export" data-v="pengiriman">Ekspor Excel</button></div></div>
    ${monthTools(`${searchBox('Cari no., vendor, No BPPU…')}<span class="px-sub" style="margin:0">${sel.length} dipilih</span><button class="btn dark" data-x="kirimsel" ${sel.length ? '' : 'disabled'}>Kirim terpilih</button>`)}
    ${chips('kirim', [['ALL', 'Semua Status', L.length], [ST.SK, 'Siap Dikirim', L.filter(t => t.status === ST.SK).length, STDOT[ST.SK]], [ST.TK, 'Terkirim', L.filter(t => t.status === ST.TK).length, STDOT[ST.TK]]], ST.SK)}
    ${tiles(rows)}${table('kirim', ['no', 'vendor', 'ident', 'tgl', 'bppu', 'kode', 'jenis', 'dpp', 'tarif', 'pph', 'bupot', 'status', 'kirim'], rows, { sel: true, sort: { k: 'tgl', d: 1 }, empty: 'Belum ada bukti potong untuk filter ini.' })}
    <input type="file" id="px-bupot-bulk" multiple accept=".pdf,image/*" hidden></div>`;
};
VIEWS.rekap = () => {
  const p = curPeriod(); const e = ent(U.ent);
  const L = entTx().filter(t => REPORTED.includes(t.status) && per(t.tglPotong) === p);
  const rows = JENIS.map(j => { const x = L.filter(t => t.jenis === j); return { j, n: x.length, dpp: x.reduce((a, t) => a + (+t.dpp || 0), 0), pph: x.reduce((a, t) => a + (+t.pph || 0), 0) }; });
  return `<div class="px-card"><div class="px-ct"><div><h3>Rekap Bulanan · ${e ? H(e.nama) : '-'}</h3><p class="px-sub">Menghitung transaksi Tervalidasi, Siap Dikirim, dan Terkirim berdasarkan periode tanggal pemotongan.</p></div><div class="px-btns"><button class="btn" data-x="export" data-v="rekap">Ekspor Excel</button></div></div>
    ${monthTools('', { noAll: true })}${tiles(L)}
    <div class="px-tw"><table class="px-t"><thead><tr><th class="nos">Jenis PPh</th><th class="n nos">Jumlah Dokumen</th><th class="n nos">DPP</th><th class="n nos">PPh</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${jen(r.j)}</td><td class="n">${r.n}</td><td class="n mono">${RP(r.dpp)}</td><td class="n mono">${RP(r.pph)}</td></tr>`).join('')}
    <tr class="tot"><td>Total</td><td class="n">${L.length}</td><td class="n mono">${RP(rows.reduce((a, r) => a + r.dpp, 0))}</td><td class="n mono">${RP(rows.reduce((a, r) => a + r.pph, 0))}</td></tr></tbody></table></div></div>`;
};
VIEWS.histori = () => {
  const V = vendors(); let L = U.vendor ? entTx().filter(t => t.vendorId === U.vendor).filter(inPeriod) : [];
  if (U.fj) L = L.filter(t => t.jenis === U.fj); if (U.fk) L = L.filter(t => normKode(t.kodeJasa) === U.fk); if (U.fs) L = L.filter(t => t.status === U.fs);
  const v = vendor(U.vendor);
  return `<div class="px-card"><div class="px-ct"><div><h3>Histori Vendor</h3><p class="px-sub">Transaksi vendor di entitas aktif beserta jejak perubahan status. Klik baris untuk melihat riwayat lengkap.</p></div><div class="px-btns"><button class="btn" data-x="export" data-v="histori" ${U.vendor ? '' : 'disabled'}>Ekspor Excel</button></div></div>
    <div class="px-tools"><select data-x="vendor" aria-label="Vendor" style="min-width:240px"><option value="">Pilih vendor…</option>${V.map(x => `<option value="${x.id}" ${x.id === U.vendor ? 'selected' : ''}>${H(x.nama)} · ${vIdent(x)}</option>`).join('')}</select></div>
    ${monthTools(`<select data-x="fj"><option value="">Semua jenis</option>${JENIS.map(j => `<option value="${j}" ${U.fj === j ? 'selected' : ''}>${JL[j]}</option>`).join('')}</select><select data-x="fk"><option value="">Semua kode</option>${[...new Set(txs().map(t => normKode(t.kodeJasa)).filter(Boolean))].sort().map(k => `<option value="${k}" ${U.fk === k ? 'selected' : ''}>${fmtKode(k)}</option>`).join('')}</select><select data-x="fs"><option value="">Semua status</option>${Object.values(ST).map(s => `<option value="${s}" ${U.fs === s ? 'selected' : ''}>${STL[s]}</option>`).join('')}</select>`)}
    ${v ? `<div class="px-tiles"><div class="px-tile"><span>Vendor</span><b style="font-size:13px">${H(v.nama)}</b></div><div class="px-tile"><span>NPWP / NIK</span><b class="mono" style="font-size:13px">${vIdent(v)}</b></div><div class="px-tile"><span>Transaksi</span><b>${L.length}</b></div><div class="px-tile"><span>Total DPP</span><b>${RP(L.reduce((a, t) => a + (+t.dpp || 0), 0))}</b></div><div class="px-tile hl"><span>Total PPh</span><b>${RP(L.reduce((a, t) => a + (+t.pph || 0), 0))}</b></div></div>` : ''}
    ${U.vendor ? table('hist', ['no', 'tgl', 'dok', 'dpp', 'kode', 'jenis', 'tarif', 'pph', 'bppu', 'status'], L, { sort: { k: 'tgl', d: -1 }, empty: 'Tidak ada transaksi vendor ini untuk filter.' }) : '<div class="px-empty">Pilih vendor untuk melihat historinya.</div>'}</div>`;
};
VIEWS.report = () => {
  const p = curPeriod(); const E = ents();
  const R = E.map(e => { const L = txs().filter(t => t.entityId === e.id && REPORTED.includes(t.status) && per(t.tglPotong) === p); const o = { e, dpp: L.reduce((a, t) => a + (+t.dpp || 0), 0), tot: 0 }; JENIS.forEach(j => { o[j] = L.filter(t => t.jenis === j).reduce((a, t) => a + (+t.pph || 0), 0); o.tot += o[j]; }); return o; });
  const G = { dpp: R.reduce((a, r) => a + r.dpp, 0), tot: R.reduce((a, r) => a + r.tot, 0) }; JENIS.forEach(j => G[j] = R.reduce((a, r) => a + r[j], 0));
  return `<div class="px-card"><div class="px-ct"><div><h3>Report Lintas Entitas</h3><p class="px-sub">Rekap PPh per Entitas dari seluruh entitas. Hanya transaksi Tervalidasi, Siap Dikirim, dan Terkirim; periode = tanggal pemotongan.</p></div><div class="px-btns"><button class="btn" data-x="export" data-v="report">Ekspor Excel</button></div></div>
    ${monthTools('', { noAll: true })}<h3 style="margin-top:16px;font-size:14px">Rekap PPh per Entitas · ${perLabel(p)}</h3>
    <div class="px-tw"><table class="px-t"><thead><tr><th class="nos">Entitas</th><th class="n nos">DPP</th>${JENIS.map(j => `<th class="n nos">${JL[j]}</th>`).join('')}<th class="n nos">PPh Dilaporkan</th></tr></thead><tbody>
    ${R.map(r => `<tr><td>${H(r.e.nama)}</td><td class="n mono">${RP(r.dpp)}</td>${JENIS.map(j => `<td class="n mono">${RP(r[j])}</td>`).join('')}<td class="n mono"><b>${RP(r.tot)}</b></td></tr>`).join('')}
    <tr class="tot"><td>Grand Total</td><td class="n mono">${RP(G.dpp)}</td>${JENIS.map(j => `<td class="n mono">${RP(G[j])}</td>`).join('')}<td class="n mono">${RP(G.tot)}</td></tr></tbody></table></div></div>`;
};
VIEWS.master = () => {
  const sub = U.sub.master || 'vendor';
  const tabs = `<div class="px-tabs"><button class="${sub === 'vendor' ? 'on' : ''}" data-x="sub" data-k="master" data-v="vendor">Vendor / Lawan Transaksi</button><button class="${sub === 'skb' ? 'on' : ''}" data-x="sub" data-k="master" data-v="skb">SKB</button><button class="${sub === 'kode' ? 'on' : ''}" data-x="sub" data-k="master" data-v="kode">Kode Jasa &amp; Jenis PPh</button></div>`;
  const s = U.q.toLowerCase(); let body = '';
  if (sub === 'vendor') {
    const L = vendors().filter(v => !s || [v.nama, v.npwp, v.nik, v.email].some(x => String(x || '').toLowerCase().includes(s)));
    body = `<div class="px-tools">${searchBox('Cari nama, NPWP, NIK, email…')}<button class="btn" data-x="export" data-v="vendor">Ekspor</button><button class="btn dark" data-x="vform">+ Vendor</button></div>
      <div class="px-tw"><table class="px-t"><thead><tr><th class="nos">Nama</th><th class="nos">NPWP</th><th class="nos">NIK</th><th class="nos">Email</th><th class="nos">SKB aktif hari ini</th><th class="n nos">Transaksi (entitas aktif)</th><th class="nos">Status</th><th class="nos"></th></tr></thead><tbody>
      ${L.length ? L.map(v => { const k = skbFor(v.id, todayWib()); return `<tr><td><b>${H(v.nama)}</b></td><td class="mono">${digits(v.npwp) ? fmtNpwp(v.npwp) : '-'}</td><td class="mono">${digits(v.nik) ? fmtNpwp(v.nik) : '-'}</td><td>${H(v.email || '-')}</td><td>${k ? pill('ok', H(k.nomor)) : '-'}</td><td class="n">${entTx().filter(t => t.vendorId === v.id).length}</td><td>${v.aktif === false ? pill('x', 'Nonaktif') : pill('ok', 'Aktif')}</td><td><button class="btn sm" data-x="vform" data-v="${v.id}">Ubah</button> <button class="btn sm" data-x="vhist" data-v="${v.id}">Histori</button></td></tr>`; }).join('') : '<tr><td colspan="8" class="px-empty">Belum ada vendor.</td></tr>'}</tbody></table></div>`;
  } else if (sub === 'skb') {
    const L = Object.entries(DB.skb).map(([id, x]) => ({ id, ...x })).filter(x => !s || [x.nomor, (DB.vendors[x.vendorId] || {}).nama].some(y => String(y || '').toLowerCase().includes(s)));
    body = `<div class="px-tools">${searchBox('Cari nomor SKB / vendor…')}<button class="btn dark" data-x="skbform">+ SKB</button></div>
      <div class="px-tw"><table class="px-t"><thead><tr><th class="nos">Nomor SKB</th><th class="nos">Vendor</th><th class="nos">Berlaku mulai</th><th class="nos">Berlaku sampai</th><th class="nos">Status hari ini</th><th class="nos">File</th><th class="nos"></th></tr></thead><tbody>
      ${L.length ? L.map(x => { const t = todayWib(); const st = x.aktif === false ? pill('x', 'Nonaktif') : t < x.mulai ? pill('warn', 'Belum berlaku') : t > x.akhir ? pill('bad', 'Kedaluwarsa') : pill('ok', 'Aktif'); return `<tr><td class="mono"><b>${H(x.nomor)}</b></td><td>${H((DB.vendors[x.vendorId] || {}).nama || '-')}</td><td>${dLabel(x.mulai)}</td><td>${dLabel(x.akhir)}</td><td>${st}</td><td>${x.file ? `<button class="btn sm" data-x="file" data-v="${x.file.assetId}">${H(x.file.name)}</button>` : '-'}</td><td><button class="btn sm" data-x="skbform" data-v="${x.id}">Ubah</button></td></tr>`; }).join('') : '<tr><td colspan="7" class="px-empty">Belum ada SKB. SKB aktif membuat tarif akhir 0% saat kode jasa diisi.</td></tr>'}</tbody></table></div>`;
  } else {
    const L = Object.values(DB.kodejasa).filter(k => (!U.fj || k.jenis === U.fj) && (!s || [k.kode, k.uraian, JL[k.jenis]].some(y => String(y || '').toLowerCase().includes(s)))).sort((a, b) => a.kode.localeCompare(b.kode));
    body = `<div class="px-tools"><select data-x="fj"><option value="">Semua jenis</option>${JENIS.map(j => `<option value="${j}" ${U.fj === j ? 'selected' : ''}>${JL[j]} (${Object.values(DB.kodejasa).filter(k => k.jenis === j).length})</option>`).join('')}</select>${searchBox('Cari kode / uraian…')}<button class="btn" data-x="export" data-v="kode">Ekspor</button><button class="btn dark" data-x="kform">+ Kode Jasa</button></div>
      <div class="px-tw"><table class="px-t"><thead><tr><th class="nos">Kode</th><th class="nos">Jenis PPh</th><th class="nos">Uraian</th><th class="nos">Status</th><th class="nos"></th></tr></thead><tbody>
      ${L.map(k => `<tr><td class="mono"><b>${H(k.kode)}</b></td><td>${jen(k.jenis)}</td><td style="white-space:normal;min-width:320px">${H(k.uraian)}</td><td>${k.aktif ? pill('ok', 'Aktif') : pill('x', 'Nonaktif')}</td><td><button class="btn sm" data-x="kform" data-v="${normKode(k.kode)}">Ubah</button></td></tr>`).join('') || '<tr><td colspan="5" class="px-empty">Tidak ada kode untuk filter ini.</td></tr>'}</tbody></table></div>`;
  }
  return `<div class="px-card"><h3>Master Data</h3><p class="px-sub">Data global yang dipakai bersama seluruh entitas.</p>${tabs}${body}</div>`;
};
function revList(L, approve) {
  if (!L.length) return '<div class="px-empty">Belum ada revisi.</div>';
  const lbl = { nomorDok: 'Nomor dokumen', dpp: 'DPP', tarifAwal: 'Tarif awal', tglPotong: 'Tanggal pemotongan', vendorId: 'Vendor', pic: 'PIC / divisi', ket: 'Keterangan', kodeJasa: 'Kode jasa' };
  const show = (k, v) => k === 'vendorId' ? H((DB.vendors[v] || {}).nama || v || '-') : k === 'dpp' ? RP(v) : k === 'tarifAwal' ? PCT(v) : k === 'tglPotong' ? dLabel(v) : H(v ?? '-');
  return L.map(r => { const t = tx(r.txId); const ch = Object.keys(r.after || {});
    return `<div class="px-rev"><div class="px-ct"><div><b class="mono">${H(r.txNo)}</b> · ${r.type === 'KODE_JASA' ? 'Revisi kode jasa' : 'Revisi data permintaan'} · ${H((DB.entities[r.entityId] || {}).nama || '')}<div class="px-sub">Diajukan ${dtLabel(r.requestedAt)} oleh ${H(r.requestedBy)} · Alasan: ${H(r.reason)}</div></div>
      <div>${r.status === 'MENUNGGU' ? pill('warn', 'Menunggu persetujuan') : r.status === 'DISETUJUI' ? pill('ok', 'Disetujui') : r.status === 'DITOLAK' ? pill('bad', 'Ditolak') : pill('x', 'Dibatalkan')}</div></div>
      <table>${ch.map(k => `<tr><td>${lbl[k] || k}</td><td><del>${show(k, (r.before || {})[k])}</del></td><td>→</td><td><ins>${show(k, r.after[k])}</ins></td></tr>`).join('')}${(r.attachAdd || []).length ? `<tr><td>Lampiran baru</td><td colspan="3">${r.attachAdd.map(a => H(a.name)).join(', ')}</td></tr>` : ''}</table>
      ${t ? `<div class="px-sub">Status transaksi saat ini: ${badge(t.status)}</div>` : ''}${r.reviewNote ? `<div class="px-sub">Catatan: ${H(r.reviewNote)} ${r.reviewedBy ? `(${H(r.reviewedBy)}, ${dtLabel(r.reviewedAt)})` : ''}</div>` : ''}
      <div class="px-btns" style="margin-top:8px">${r.status === 'MENUNGGU' && approve ? `<button class="btn ok" data-x="revok" data-v="${r.id}">Setujui</button><button class="btn bad" data-x="revno" data-v="${r.id}">Tolak</button>` : ''}${r.status === 'MENUNGGU' && r.requestedBy === me() ? `<button class="btn" data-x="revcancel" data-v="${r.id}">Batalkan revisi</button>` : ''}${t ? `<button class="btn" data-x="open" data-v="${t.id}">Lihat transaksi</button>` : ''}</div></div>`; }).join('');
}
VIEWS.revisi = () => {
  const cur = U.chip.rev ?? 'MENUNGGU'; const A = revs();
  const L = cur === 'ALL' ? A : A.filter(r => r.status === cur);
  return `<div class="px-card"><h3>Persetujuan Revisi</h3><p class="px-sub">Super Admin menyetujui revisi data permintaan dan revisi kode jasa.</p>
    ${chips('rev', [['MENUNGGU', 'Menunggu persetujuan', A.filter(r => r.status === 'MENUNGGU').length, '#e08a1e'], ['ALL', 'Semua', A.length], ['DISETUJUI', 'Disetujui', A.filter(r => r.status === 'DISETUJUI').length, '#2f8f5b'], ['DITOLAK', 'Ditolak', A.filter(r => r.status === 'DITOLAK').length, '#c0392b'], ['DIBATALKAN', 'Dibatalkan', A.filter(r => r.status === 'DIBATALKAN').length, '#aaa']], 'MENUNGGU')}
    ${revList(L, true)}</div>`;
};
VIEWS.pengaturan = () => {
  const E = ents();
  return `<div class="px-card"><div class="px-ct"><div><h3>Entitas</h3><p class="px-sub">Daftar perusahaan pemotong. Singkatan dipakai di chip entitas dan nama file BUPOT.</p></div><div class="px-btns"><button class="btn dark" data-x="eform">+ Entitas</button></div></div>
    <div class="px-tw"><table class="px-t"><thead><tr><th class="nos">Singkatan</th><th class="nos">Nama entitas</th><th class="nos">NPWP entitas</th><th class="n nos">Transaksi</th><th class="nos">Status</th><th class="nos"></th></tr></thead><tbody>
    ${E.map(e => `<tr><td><b>${H(entShort(e.id))}</b></td><td>${H(e.nama)}</td><td class="mono">${e.npwp ? fmtNpwp(e.npwp) : pill('warn', 'Belum diisi')}</td><td class="n">${txs().filter(t => t.entityId === e.id).length}</td><td>${e.aktif === false ? pill('x', 'Nonaktif') : pill('ok', 'Aktif')}</td><td><button class="btn sm" data-x="eform" data-v="${e.id}">Ubah</button></td></tr>`).join('')}</tbody></table></div></div>
    <div class="px-card"><h3>Pengguna</h3><p class="px-sub">Dashboard belum memakai login. Nama di bawah dicatat di histori setiap tindakan, dan peran dipilih di kanan atas (Super Admin / Admin / User). Peran hanya membatasi tampilan di peramban ini, bukan pengamanan.</p>
    <div class="px-form" style="margin-top:12px;max-width:620px"><label class="px-f"><span>Nama Anda (dicatat di histori)</span><input id="px-uname" value="${H(me())}"></label><div class="px-f"><span>&nbsp;</span><button class="btn dark" data-x="uname" style="align-self:flex-start">Simpan nama</button></div></div></div>
    <div class="px-card"><h3>Data &amp; Cadangan</h3><p class="px-sub">Saat ini data PPh hanya tersimpan di peramban ini. Ekspor cadangan secara berkala, atau pindahkan data dari file salinan TaxDepartment.</p>
    <div class="px-btns" style="margin-top:12px"><button class="btn dark" data-x="backup">Ekspor cadangan (.json)</button><button class="btn" data-x="restore">Impor cadangan (.json)</button><button class="btn" data-x="importtd">Impor dari file TaxDepartment (.html)</button><button class="btn bad" data-x="wipe">Hapus semua data PPh</button></div>
    <input type="file" id="px-restore" accept=".json,application/json" hidden><input type="file" id="px-importtd" accept=".html,text/html" hidden>
    <div class="px-tiles"><div class="px-tile"><span>Transaksi</span><b>${txs().length}</b></div><div class="px-tile"><span>Vendor</span><b>${vendors().length}</b></div><div class="px-tile"><span>SKB</span><b>${Object.keys(DB.skb).length}</b></div><div class="px-tile"><span>Kode jasa</span><b>${Object.keys(DB.kodejasa).length}</b></div><div class="px-tile"><span>Revisi</span><b>${revs().length}</b></div></div></div>`;
};

/* ---------- modal ---------- */
function open1(html, sm) { const b = q('#px-mbox'); b.className = 'px-mbox' + (sm ? ' sm' : ''); b.innerHTML = html; q('#px-modal').classList.add('on'); }
function close1() { q('#px-modal').classList.remove('on'); q('#px-mbox').innerHTML = ''; FORM = null; draw(); }
function open2(html) { q('#px-mbox2').innerHTML = html; q('#px-modal2').classList.add('on'); const f = q('#px-mbox2 textarea, #px-mbox2 input'); if (f) f.focus(); }
function close2() { q('#px-modal2').classList.remove('on'); q('#px-mbox2').innerHTML = ''; ASK = null; }
const mhead = t => `<div class="px-mh"><h3>${t}</h3><button class="px-x" data-x="close" aria-label="Tutup">×</button></div>`;
let ASK = null;
function ask(title, label, okLabel, cb, o = {}) {
  ASK = cb;
  open2(`<div class="px-mh"><h3>${H(title)}</h3><button class="px-x" data-x="close2" aria-label="Tutup">×</button></div><div class="px-mb">${o.msg ? `<p class="px-sub" style="margin:0 0 10px">${o.msg}</p>` : ''}${label ? `<label class="px-f"><span>${H(label)}</span>${o.input ? `<input id="px-ask" value="${H(o.value || '')}" placeholder="${H(o.ph || '')}">` : `<textarea id="px-ask" placeholder="${H(o.ph || '')}">${H(o.value || '')}</textarea>`}</label>` : ''}</div>
    <div class="px-mf"><button class="btn" data-x="close2">Batal</button><button class="btn ${o.danger ? 'bad' : 'dark'}" data-x="askok" data-req="${label && o.req !== false ? 1 : 0}">${H(okLabel)}</button></div>`);
}

/* --- form permintaan (baru / revisi) --- */
let FORM = null;
function formHtml() {
  const F = FORM; const t = F.tx; const e = ent(F.entityId); const v = vendor(F.vendorId);
  const pphS = calcPph(parseNum(F.dpp), parseNum(F.tarif));
  const cand = F.entityId && F.vendorId && normDok(F.nomorDok) ? txs().filter(o => o.id !== (t && t.id) && o.status !== ST.DB && o.entityId === F.entityId && o.vendorId === F.vendorId && (o.nomorDokNorm || normDok(o.nomorDok)) === normDok(F.nomorDok)) : [];
  const shaDup = F.files.filter(f => f.sha).flatMap(f => txs().filter(o => o.id !== (t && t.id) && o.status !== ST.DB && lampiran(o).some(x => x.sha === f.sha)).map(o => ({ f, o })));
  F.dups = cand; F.shaDups = shaDup;
  const lamp = (t ? lampiran(t).filter(x => !F.remove.includes(x.assetId)) : []);
  const nLamp = lamp.length + F.files.length;
  const errs = F.errs || {};
  const ef = k => errs[k] ? ' err' : '';
  const title = t ? `Request Revision · ${H(t.no)}` : 'Permintaan BPPU Baru';
  return `${mhead(title)}<div class="px-mb"><div class="px-form">
    <label class="px-f${ef('entityId')}"><span>Entitas</span><select id="pf-ent" ${t ? 'disabled' : ''}>${allowedEnts().map(x => `<option value="${x.id}" ${x.id === F.entityId ? 'selected' : ''}>${H(x.nama)}</option>`).join('')}</select></label>
    <div class="px-f${ef('vendorId')}"><span>Vendor / lawan transaksi</span><div class="px-ac"><input id="pf-vq" autocomplete="off" placeholder="Cari nama, NPWP, atau NIK…" value="${H(v ? `${v.nama} · ${vIdent(v)}` : F.vq || '')}"><div class="px-acl" id="pf-vl"></div></div>
      <small>${v ? `NPWP/NIK: <span class="mono">${vIdent(v)}</span>${skbFor(v.id, F.tgl) ? ' · ' + pill('ok', 'SKB aktif') : ''}` : 'Vendor belum ada? <a href="#" data-x="vform" data-v="" data-from="form">+ Tambah vendor</a>'}</small></div>
    <label class="px-f${ef('tgl')}"><span>Tanggal pemotongan</span><input type="date" id="pf-tgl" value="${H(F.tgl)}"><small>Periode SPT: ${perLabel(per(F.tgl))}</small></label>
    <label class="px-f${ef('nomorDok')}"><span>Nomor dokumen (invoice/kontrak)</span><input id="pf-dok" placeholder="mis. INV/2026/001" value="${H(F.nomorDok)}"></label>
    <label class="px-f${ef('dpp')}"><span>DPP (Rp)</span><input id="pf-dpp" inputmode="numeric" placeholder="0" value="${H(F.dpp)}"></label>
    <label class="px-f${ef('tarif')}"><span>Tarif PPh awal (%)</span><input id="pf-tarif" inputmode="decimal" placeholder="mis. 2" value="${H(F.tarif)}"></label>
    <label class="px-f${ef('pic')}"><span>PIC / divisi</span><input id="pf-pic" list="pf-pics" value="${H(F.pic)}"><datalist id="pf-pics">${[...new Set(txs().map(x => (x.pic || '').trim()).filter(Boolean).map(x => x.toUpperCase()))].sort().map(x => `<option value="${H(x)}">`).join('')}</datalist></label>
    <label class="px-f"><span>PPh sementara</span><input id="pf-pphs" disabled value="${pphS ? RP(pphS) : '-'}"></label>
    <label class="px-f full"><span>Keterangan</span><textarea id="pf-ket">${H(F.ket)}</textarea></label>
    ${cand.length ? `<div class="px-f full"><div class="px-warn"><b>Indikasi duplikat:</b> nomor dokumen yang sama sudah dipakai untuk vendor ini di entitas ini (${cand.map(o => `${H(o.no)} · ${STL[o.status]}`).join(', ')}).</div><label class="px-f${ef('dupReason')}" style="margin-top:8px"><span>Alasan nomor dokumen ganda (wajib)</span><input id="pf-dupr" value="${H(F.dupReason)}" placeholder="mis. invoice sama untuk kapal yang berbeda"></label></div>` : ''}
    ${shaDup.length ? `<div class="px-f full"><div class="px-bad"><b>File lampiran sudah dipakai</b> di permintaan lain: ${shaDup.map(({ f, o }) => `${H(f.name)} → ${H(o.no)} (${H((DB.entities[o.entityId] || {}).nama || '')}, ${STL[o.status]})`).join('; ')}. Periksa agar tidak dipotong dua kali.</div></div>` : ''}
    ${t ? `<label class="px-f full${ef('reason')}"><span>Alasan revisi (wajib)</span><textarea id="pf-reason" placeholder="Jelaskan apa yang diperbaiki">${H(F.reason)}</textarea></label>` : ''}
    <div class="px-f full${ef('files')}"><span>Lampiran (wajib, PDF/JPG/PNG/WebP, maks. 10 MB, ${MAXN} file)</span>
      <div class="px-drop" data-x="pick">Seret file ke sini atau <b>klik untuk memilih</b></div><input type="file" id="pf-files" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" hidden>
      <div class="px-files">${lamp.map(x => `<div class="px-file">📎 <span>${H(x.name)}</span><small>${fsize(x.size || 0)}</small><button class="btn sm" data-x="file" data-v="${x.assetId}">Lihat</button><button class="btn sm bad" data-x="pfrm" data-v="${x.assetId}">Hapus</button></div>`).join('')}
      ${F.files.map((f, i) => `<div class="px-file">🆕 <span>${H(f.name)}</span><small>${fsize(f.size)}</small><button class="btn sm bad" data-x="pfdel" data-v="${i}">Hapus</button></div>`).join('')}</div></div>
  </div></div>
  <div class="px-mf"><span class="grow">${nLamp ? `${nLamp} lampiran siap.` : 'Lampiran wajib: unggah minimal 1 file untuk bisa menyimpan.'}${F.msg ? ` <b style="color:var(--bad)">${H(F.msg)}</b>` : ''}</span><button class="btn" data-x="close">Batal</button><button class="btn dark" data-x="pfsave" ${nLamp && !F.busy ? '' : 'disabled'}>${F.busy ? 'Menyimpan…' : t ? 'Simpan Revisi' : 'Simpan Permintaan'}</button></div>`;
}
function openForm(id) {
  const t = id ? tx(id) : null;
  FORM = t ? { tx: t, entityId: t.entityId, vendorId: t.vendorId, vq: '', tgl: t.tglPotong, nomorDok: t.nomorDok || '', dpp: nf.format(t.dpp || 0), tarif: String(t.tarifAwal ?? '').replace('.', ','), pic: t.pic || '', ket: t.ket || '', files: [], remove: [], reason: '', dupReason: (t.dupConfirm && t.dupConfirm.reason) || '' }
    : { tx: null, entityId: curEnt(), vendorId: '', vq: '', tgl: todayWib(), nomorDok: '', dpp: '', tarif: '', pic: '', ket: '', files: [], remove: [], reason: '', dupReason: '' };
  open1(formHtml());
}
function redrawForm() {
  if (!FORM) return; const a = document.activeElement; const id = a && a.id; const pos = a && a.selectionStart;
  q('#px-mbox').innerHTML = formHtml();
  if (id) { const n = q('#' + id); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch (e) {} } }
}
function readForm() {
  const F = FORM; const g = id => { const n = q('#' + id); return n ? n.value : undefined; };
  if (!F.tx) F.entityId = g('pf-ent') ?? F.entityId;
  F.tgl = g('pf-tgl') ?? F.tgl; F.nomorDok = g('pf-dok') ?? F.nomorDok; F.dpp = g('pf-dpp') ?? F.dpp; F.tarif = g('pf-tarif') ?? F.tarif;
  F.pic = g('pf-pic') ?? F.pic; F.ket = g('pf-ket') ?? F.ket; F.reason = g('pf-reason') ?? F.reason; F.dupReason = g('pf-dupr') ?? F.dupReason;
}
async function addFormFiles(list) {
  if (!FORM) return; readForm();
  const kept = FORM.tx ? lampiran(FORM.tx).filter(x => !FORM.remove.includes(x.assetId)).length : 0;
  const bad = [];
  for (const f of list) {
    if (kept + FORM.files.length >= MAXN) { bad.push(`${f.name}: maksimal ${MAXN} file`); continue; }
    if (!ACCEPT.includes(f.type) && !/\.(pdf|jpe?g|png|webp)$/i.test(f.name)) { bad.push(`${f.name}: format tidak didukung`); continue; }
    if (f.size > MAXF) { bad.push(`${f.name}: lebih dari 10 MB`); continue; }
    f.sha = await sha256(f); FORM.files.push(f);
  }
  FORM.msg = bad.join(' · '); redrawForm();
}
function validateForm() {
  const F = FORM; const e = {}; const dpp = parseNum(F.dpp), tarif = parseNum(F.tarif);
  if (!F.entityId) e.entityId = 'Entitas wajib';
  if (!F.vendorId) e.vendorId = 'Pilih vendor dari daftar';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(F.tgl || '')) e.tgl = 'Tanggal wajib';
  if (!String(F.nomorDok || '').trim()) e.nomorDok = 'Nomor dokumen wajib';
  if (!(dpp > 0)) e.dpp = 'DPP harus lebih dari 0';
  if (!(tarif >= 0 && tarif <= 100) || String(F.tarif).trim() === '') e.tarif = 'Tarif 0–100%';
  if (!String(F.pic || '').trim()) e.pic = 'PIC wajib';
  if ((F.dups || []).length && !String(F.dupReason || '').trim()) e.dupReason = 'Alasan wajib';
  if (F.tx && !String(F.reason || '').trim()) e.reason = 'Alasan wajib';
  const n = (F.tx ? lampiran(F.tx).filter(x => !F.remove.includes(x.assetId)).length : 0) + F.files.length;
  if (!n) e.files = 'Lampiran wajib'; if (n > MAXN) e.files = `Maksimal ${MAXN} file`;
  return e;
}
async function saveForm() {
  readForm(); redrawForm(); const F = FORM; const e = validateForm(); F.errs = e;
  if (Object.keys(e).length) { F.msg = Object.values(e).join(' · '); redrawForm(); return; }
  F.busy = true; F.msg = ''; redrawForm();
  try {
    const add = []; for (const f of F.files) add.push(await storeFile(f));
    const data = { vendorId: F.vendorId, tglPotong: F.tgl, nomorDok: F.nomorDok.trim(), nomorDokNorm: normDok(F.nomorDok), dpp: parseNum(F.dpp), tarifAwal: parseNum(F.tarif), pic: F.pic.trim(), ket: F.ket.trim() };
    const dupConfirm = (F.dups || []).length ? { reason: F.dupReason.trim(), matches: F.dups.map(o => o.id) } : null;
    if (!F.tx) {
      const id = uid('tx_'); const no = online() ? `REQ-${per(todayWib())}-…` : nextNo(F.entityId);
      DB.tx[id] = { entityId: F.entityId, no, ...data, periode: per(F.tgl), pphSementara: calcPph(data.dpp, data.tarifAwal), status: ST.KJ, kodeJasa: '', jenis: '', tarifAkhir: null, pph: null, skbId: null, skbNomor: null, lampiran: add, dupConfirm, createdAt: nowIso(), createdBy: me(), updatedAt: nowIso(), updatedBy: me(), version: 1, history: [hist('BUAT', null, ST.KJ, dupConfirm ? `Duplikat dikonfirmasi: ${dupConfirm.reason}` : '')] };
      if (online()) DB.tx[id]._assignNo = { entityId: F.entityId, periode: per(todayWib()) };
      save(); toastx(online() ? 'Permintaan tersimpan, nomor dibuat oleh server…' : `Permintaan ${no} tersimpan di peramban`); F.busy = false; close1();
    } else {
      const t = F.tx; const before = {}, after = {};
      Object.keys(data).filter(k => k !== 'nomorDokNorm').forEach(k => { if (String(t[k] ?? '') !== String(data[k] ?? '')) { before[k] = t[k]; after[k] = data[k]; } });
      if (!Object.keys(after).length && !add.length && !F.remove.length) { F.busy = false; F.msg = 'Tidak ada perubahan.'; redrawForm(); return; }
      const direct = U.role === 'owner' || [ST.KJ, ST.DT].includes(t.status);
      const rid = uid('rv_');
      DB.rev[rid] = { txId: t.id, txNo: t.no, entityId: t.entityId, type: 'PERMINTAAN', before, after, attachAdd: add, attachRemove: F.remove.slice(), reason: F.reason.trim(), dupConfirm, direct, baseVersion: t.version, requestedAt: nowIso(), requestedBy: me(), status: 'MENUNGGU' };
      mut(t.id, {}, 'AJUKAN_REVISI', `Data permintaan: ${F.reason.trim()}`);
      if (direct) applyRev(rid, true, 'Diterapkan langsung oleh pengaju yang berwenang');
      save(); toastx(direct ? 'Revisi diterapkan' : 'Revisi diajukan, menunggu persetujuan Super Admin'); F.busy = false; close1();
    }
  } catch (err) { F.busy = false; F.msg = 'Gagal menyimpan: ' + err.message; redrawForm(); }
}
function applyRev(rid, ok, note) {
  const r = DB.rev[rid]; if (!r || r.status !== 'MENUNGGU') return;
  r.status = ok ? 'DISETUJUI' : 'DITOLAK'; r.reviewedAt = nowIso(); r.reviewedBy = me(); r.reviewNote = note || '';
  const t = DB.tx[r.txId]; if (!t) return;
  if (!ok) { mut(r.txId, {}, 'REVISI_DITOLAK', note); return; }
  if (r.type === 'KODE_JASA') {
    const h = hitung({ ...t }, r.after.kodeJasa);
    const back = [ST.TV, ST.SK].includes(t.status);
    mut(r.txId, { kodeJasa: h.kode, jenis: h.jenis, tarifAkhir: h.tarifAkhir, pph: h.pph, skbId: h.skbId, skbNomor: h.skbNomor, ...(back ? { status: ST.MV, noBppu: '', noBppuNorm: '' } : {}) }, r.direct ? 'REVISI_DITERAPKAN_LANGSUNG' : 'REVISI_DISETUJUI', `Kode jasa ${r.before.kodeJasa || '-'} → ${h.kode}`);
    return;
  }
  const patch = { ...r.after }; if ('nomorDok' in patch) patch.nomorDokNorm = normDok(patch.nomorDok);
  const L = (t.lampiran || []).map(x => r.attachRemove.includes(x.assetId) ? { ...x, removed: true } : x).concat(r.attachAdd || []);
  const m = { ...t, ...patch };
  patch.lampiran = L; patch.periode = per(m.tglPotong); patch.pphSementara = calcPph(m.dpp, m.tarifAwal);
  if (r.dupConfirm) patch.dupConfirm = r.dupConfirm;
  if (t.kodeJasa && ('dpp' in patch || 'tarifAwal' in patch || 'tglPotong' in patch || 'vendorId' in patch)) { const h = hitung(m, t.kodeJasa); if (h.ok) Object.assign(patch, { tarifAkhir: h.tarifAkhir, pph: h.pph, skbId: h.skbId, skbNomor: h.skbNomor }); }
  mut(r.txId, patch, r.direct ? 'REVISI_DITERAPKAN_LANGSUNG' : 'REVISI_DISETUJUI', Object.keys(r.after).map(k => ({ nomorDok: 'Nomor Dokumen', dpp: 'DPP', tarifAwal: 'Tarif awal', tglPotong: 'Tanggal pemotongan', vendorId: 'Vendor', pic: 'PIC', ket: 'Keterangan' }[k] || k)).join(', ') + ((r.attachAdd || []).length || (r.attachRemove || []).length ? (Object.keys(r.after).length ? ', ' : '') + 'Lampiran' : ''));
}

/* --- detail transaksi --- */
let DTAB = 'data';
function openTx(id, tab) { DTAB = tab || 'data'; const t = tx(id); if (!t) return; open1(detailHtml(t)); }
function redrawTx(id) { const t = tx(id); if (t && q('#px-modal.on') && !FORM) q('#px-mbox').innerHTML = detailHtml(t); }
function detailHtml(t) {
  const v = vendor(t.vendorId) || {}; const L = lampiran(t); const R = revs().filter(r => r.txId === t.id); const d = dupOf(t); const pr = pendingRev(t);
  const tabs = [['data', 'Data'], ['lampiran', `Lampiran (${L.length})`], ['histori', 'Histori'], ['revisi', `Revisi (${R.length})`]];
  let body = '';
  if (DTAB === 'data') {
    const row = (k, x) => `<dt>${k}</dt><dd>${x}</dd>`;
    body = `<dl class="px-dl">${row('Entitas', H((DB.entities[t.entityId] || {}).nama || '-'))}${row('Vendor', H(v.nama || '-'))}${row('NIK/NPWP', `<span class="mono">${vIdent(v)}</span>`)}${row('Email vendor', H(v.email || '-'))}
      ${row('Tanggal pemotongan', `${dLabel(t.tglPotong)} <span class="px-sub">(periode ${perLabel(per(t.tglPotong))})</span>`)}${row('Nomor dokumen', H(t.nomorDok || '-'))}${row('DPP', `<span class="mono">${RP(t.dpp)}</span>`)}${row('Tarif awal', PCT(t.tarifAwal))}${row('PPh sementara', `<span class="mono">${RP(t.pphSementara)}</span>`)}
      ${row('PIC / divisi', H(t.pic || '-'))}${row('Keterangan', H(t.ket || '-'))}${row('Kode jasa', t.kodeJasa ? `<span class="mono">${H(t.kodeJasa)}</span> ${kodeOf(t.kodeJasa) ? `<span class="px-sub">${H(kodeOf(t.kodeJasa).uraian)}</span>` : ''}${kodeValid(t) ? '' : ' ' + pill('bad', 'tidak valid di master')}` : pill('warn', 'Belum diisi'))}
      ${row('Jenis PPh', jen(t.jenis))}${row('Tarif akhir', t.tarifAkhir == null ? '-' : PCT(t.tarifAkhir))}${row('Nilai PPh', `<span class="mono">${RP(t.pph)}</span>`)}${row('SKB', t.skbNomor ? pill('ok', H(t.skbNomor)) : '-')}
      ${row('No BPPU', t.noBppu ? `<b class="mono">${H(t.noBppu)}</b>` : '-')}${t.bupot ? row('Bukti potong', `<button class="btn sm" data-x="file" data-v="${t.bupot.assetId}">${H(t.bupot.name)}</button>`) : ''}${t.sentAt ? row('Terkirim', `${dtLabel(t.sentAt)} oleh ${H(t.sentBy)}`) : ''}
      ${row('Dibuat', `${H(t.createdBy || '-')} · ${dtLabel(t.createdAt)}`)}${t.validatedAt ? row('Validasi', `Tervalidasi ${dtLabel(t.validatedAt)} oleh ${H(t.validatedBy)}`) : ''}${t.rejectReason && t.status === ST.DT ? row('Alasan penolakan', `<b style="color:var(--bad)">${H(t.rejectReason)}</b>`) : ''}</dl>
      ${d.length ? `<div class="px-warn"><b>Indikasi duplikat (${d.length}):</b> ${d.map(o => `${H(o.no)} · ${H((DB.entities[o.entityId] || {}).nama || '')} · ${STL[o.status]}`).join('; ')}${t.dupConfirm ? `<br>Konfirmasi: ${H(t.dupConfirm.reason)}` : ''}</div>` : ''}${pr ? `<div class="px-warn">Ada revisi menunggu persetujuan Super Admin (${H(pr.reason)}).</div>` : ''}`;
  } else if (DTAB === 'lampiran') {
    body = `<div class="px-files">${L.map(x => `<div class="px-file">📎 <span>${H(x.name)}</span><small>${fsize(x.size || 0)} · ${dtLabel(x.at)}</small><button class="btn sm" data-x="file" data-v="${x.assetId}">Lihat</button><button class="btn sm" data-x="filedl" data-v="${x.assetId}">Unduh</button></div>`).join('') || '<div class="px-empty">Tidak ada lampiran.</div>'}</div>`;
  } else if (DTAB === 'histori') {
    body = `<ul class="px-tl">${(t.history || []).slice().reverse().map(h => `<li><b>${H(h.action.replace(/_/g, ' '))}</b>${h.to ? ` → ${STL[h.to] || H(h.to)}` : ''}${h.note ? ` · ${H(h.note)}` : ''}<small>${dtLabel(h.at)} · ${H(h.by || '-')}</small></li>`).join('')}</ul>`;
  } else body = revList(R, U.role === 'owner');
  const S0 = t.status; const A = [];
  const wf = U.role !== 'user';
  let note = '';
  if ([ST.KJ, ST.DT].includes(S0) && !pr) A.push(`<button class="btn" data-x="rev" data-v="${t.id}">Request Revision</button>`);
  if (S0 === ST.MV && !pr) A.push(`<button class="btn" data-x="rev" data-v="${t.id}">Request Revision</button>`);
  if ([ST.TV, ST.SK, ST.TK].includes(S0)) note = 'Sudah tervalidasi: untuk merevisi data permintaan, transaksi perlu ditolak bertahap (Draft → Validasi → Isi Kode Jasa → Permintaan).';
  if (S0 === ST.DT) A.push(`<button class="btn dark" data-x="resubmit" data-v="${t.id}">Ajukan ulang</button>`);
  if ([ST.KJ, ST.DT].includes(S0)) A.push(`<button class="btn bad" data-x="cancel" data-v="${t.id}">Batalkan</button>`);
  if (wf && S0 === ST.KJ) A.push(`<button class="btn bad" data-x="rejectto" data-v="${t.id}" data-to="PERMINTAAN">Tolak ke Permintaan BPPU</button><button class="btn dark" data-x="kodeopen" data-v="${t.id}">Isi Jenis dan Kode Jasa</button>`);
  if (wf && S0 === ST.MV) A.push(`<button class="btn" data-x="kodeopen" data-v="${t.id}">Revisi kode jasa</button><button class="btn bad" data-x="rejectto" data-v="${t.id}" data-to="KODE">Tolak ke Isi Kode Jasa</button>${kodeValid(t) ? `<button class="btn dark" data-x="validate" data-v="${t.id}">Validasi</button>` : ''}`);
  if (wf && S0 === ST.TV) A.push(`<button class="btn bad" data-x="rejectto" data-v="${t.id}" data-to="VALIDASI">Tolak ke Validasi BPPU</button><button class="btn dark" data-x="bppu" data-v="${t.id}">Isi No BPPU</button>`);
  if (wf && S0 === ST.SK) A.push(`<button class="btn" data-x="bppu" data-v="${t.id}">Ubah No BPPU</button><button class="btn bad" data-x="rejectto" data-v="${t.id}" data-to="DRAFT">Tolak ke Draft SPT Masa</button><button class="btn" data-x="bupot1" data-v="${t.id}">${t.bupot ? 'Ganti' : 'Unggah'} bukti potong</button><button class="btn dark" data-x="kirim1" data-v="${t.id}">Kirim</button><input type="file" id="px-bupot1" accept=".pdf,image/*" hidden>`);
  if (wf && S0 === ST.TK) A.push(`<button class="btn" data-x="unsend" data-v="${t.id}">Batalkan status terkirim</button>`);
  return `<div class="px-mh"><h3 class="mono">${H(t.no)}</h3><button class="px-x" data-x="close" aria-label="Tutup">×</button></div>
    <div class="px-mb"><div class="px-btns">${badge(S0)}${d.length ? pill('bad', `Indikasi duplikat (${d.length})`) : ''}${t.skbId ? pill('ok', 'SKB aktif') : ''}</div>
    <div class="px-tabs" style="display:flex">${tabs.map(([k, l]) => `<button class="${DTAB === k ? 'on' : ''}" data-x="dtab" data-v="${k}" data-id="${t.id}">${l}</button>`).join('')}</div><div style="margin-top:12px">${body}</div></div>
    <div class="px-mf">${note ? `<span class="grow">${note}</span>` : '<span class="grow"></span>'}${A.join('')}<button class="btn" data-x="close">Tutup</button></div>`;
}

/* --- isi kode jasa --- */
let KF = null;
function kodeHtml() {
  const t = tx(KF.id); const h = KF.kode ? hitung(t, KF.kode) : null; const k = kodeOf(KF.kode);
  const s = KF.q.toLowerCase();
  const list = Object.values(DB.kodejasa).filter(x => x.aktif && (!s || x.kode.includes(s) || normKode(x.kode).includes(normKode(s) || '##') || x.uraian.toLowerCase().includes(s) || JL[x.jenis].toLowerCase().includes(s))).sort((a, b) => a.kode.localeCompare(b.kode)).slice(0, 60);
  const isRev = t.status !== ST.KJ;
  return `${mhead(`${isRev ? 'Revisi Kode Jasa' : 'Isi Jenis dan Kode Jasa'} · <span class="mono">${H(t.no)}</span>`)}<div class="px-mb">
    <dl class="px-dl"><dt>Vendor</dt><dd>${H(vName(t))} · <span class="mono">${vIdent(vendor(t.vendorId))}</span></dd><dt>Tanggal pemotongan</dt><dd>${dLabel(t.tglPotong)}</dd><dt>DPP · tarif awal</dt><dd><span class="mono">${RP(t.dpp)}</span> · ${PCT(t.tarifAwal)}</dd><dt>Keterangan</dt><dd>${H(t.ket || '-')}</dd>${t.kodeJasa ? `<dt>Kode jasa saat ini</dt><dd class="mono">${H(t.kodeJasa)}</dd>` : ''}</dl>
    <div class="px-form" style="margin-top:10px">
    <div class="px-f full"><span>${isRev ? 'Kode jasa baru' : 'Kode jasa'}</span><input id="kf-q" placeholder="Cari kode (mis. 24-104-14) atau uraian…" value="${H(KF.q)}" autocomplete="off">
      <div class="px-tw" style="max-height:220px;margin-top:6px"><table class="px-t"><tbody>${list.map(x => `<tr data-kode="${normKode(x.kode)}" style="cursor:pointer" ${normKode(x.kode) === normKode(KF.kode) ? 'class="tot"' : ''}><td class="mono">${H(x.kode)}</td><td>${jen(x.jenis)}</td><td style="white-space:normal">${H(x.uraian)}</td></tr>`).join('') || '<tr><td class="px-empty">Kode tidak ditemukan.</td></tr>'}</tbody></table></div></div>
    <label class="px-f"><span>Jenis PPh (otomatis dari master)</span><input disabled value="${h && h.ok ? JL[h.jenis] : '-'}"></label>
    <label class="px-f"><span>Tarif akhir · PPh</span><input disabled value="${h && h.ok ? `${PCT(h.tarifAkhir)} · ${RP(h.pph)}${h.skbId ? ' (SKB aktif)' : ''}` : '-'}"><small>${h && h.ok ? (h.skbId ? `SKB ${H(h.skbNomor)} aktif → 0%` : 'Tarif awal permintaan') : ''}</small></label>
    ${k ? `<div class="px-f full"><small>${H(k.kode)} · ${H(k.uraian)}</small></div>` : ''}${h && !h.ok ? `<div class="px-f full"><div class="px-bad">${H(h.reason)}</div></div>` : ''}
    ${isRev ? `<label class="px-f full"><span>Alasan revisi (wajib)</span><textarea id="kf-reason">${H(KF.reason)}</textarea></label>${[ST.TV, ST.SK].includes(t.status) ? '<div class="px-f full"><div class="px-warn">Transaksi ini sudah tervalidasi. Jika revisi disetujui, transaksi otomatis kembali ke Menunggu Validasi dan keluar dari Draft SPT Masa.</div></div>' : ''}` : ''}
    </div></div><div class="px-mf"><span class="grow">${isRev && U.role !== 'owner' ? 'Revisi kode jasa perlu persetujuan Super Admin.' : ''}</span><button class="btn" data-x="kfback" data-v="${t.id}">Kembali</button><button class="btn dark" data-x="kfsave" ${h && h.ok ? '' : 'disabled'}>${isRev ? 'Ajukan revisi' : 'Simpan kode jasa'}</button></div>`;
}
function openKode(id) { const t = tx(id); KF = { id, q: '', kode: t.kodeJasa ? normKode(t.kodeJasa) : '', reason: '' }; open1(kodeHtml()); }
function redrawKode() { const a = document.activeElement; const id = a && a.id; const pos = a && a.selectionStart; q('#px-mbox').innerHTML = kodeHtml(); if (id) { const n = q('#' + id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } } }
function saveKode() {
  const t = tx(KF.id); const h = hitung(t, KF.kode); if (!h.ok) return;
  if (t.status === ST.KJ) {
    mut(t.id, { kodeJasa: h.kode, jenis: h.jenis, tarifAkhir: h.tarifAkhir, pph: h.pph, skbId: h.skbId, skbNomor: h.skbNomor, status: ST.MV, rejectReason: '' }, 'ISI_KODE_JASA', `${h.kode} → ${JL[h.jenis]}${h.skbId ? ' (SKB)' : ''}`);
    save(); toastx(`Kode jasa ${h.kode} tersimpan · ${JL[h.jenis]}`); KF = null; close1(); return;
  }
  const reason = (q('#kf-reason') || {}).value || KF.reason; if (!reason.trim()) { toastx('Alasan revisi wajib diisi', 'err'); return; }
  if (normKode(h.kode) === normKode(t.kodeJasa)) { toastx('Kode jasa sama dengan saat ini', 'err'); return; }
  const rid = uid('rv_'); const direct = U.role === 'owner';
  DB.rev[rid] = { txId: t.id, txNo: t.no, entityId: t.entityId, type: 'KODE_JASA', before: { kodeJasa: t.kodeJasa }, after: { kodeJasa: h.kode }, attachAdd: [], attachRemove: [], reason: reason.trim(), direct, baseVersion: t.version, requestedAt: nowIso(), requestedBy: me(), status: 'MENUNGGU' };
  mut(t.id, {}, 'AJUKAN_REVISI', `Kode jasa: ${reason.trim()}`);
  if (direct) applyRev(rid, true, 'Diterapkan langsung oleh Super Admin');
  save(); toastx(direct ? 'Revisi kode jasa diterapkan' : 'Revisi kode jasa diajukan'); KF = null; close1();
}

/* --- master forms --- */
function vendorForm(id, fromForm) {
  const v = id ? vendor(id) : { nama: '', npwp: '', nik: '', email: '', alamat: '', aktif: true };
  const html = `<div class="px-mh"><h3>${id ? 'Ubah Vendor' : 'Vendor Baru'}</h3><button class="px-x" data-x="close2">×</button></div><div class="px-mb"><div class="px-form">
    <label class="px-f full"><span>Nama</span><input id="vf-nama" value="${H(v.nama)}"></label>
    <label class="px-f"><span>NPWP (16 digit)</span><input id="vf-npwp" inputmode="numeric" value="${H(v.npwp)}"></label><label class="px-f"><span>NIK (16 digit)</span><input id="vf-nik" inputmode="numeric" value="${H(v.nik)}"></label>
    <label class="px-f"><span>Alamat email</span><input id="vf-email" type="email" value="${H(v.email)}"></label><label class="px-f"><span>Status</span><select id="vf-aktif"><option value="1">Aktif</option><option value="0" ${v.aktif === false ? 'selected' : ''}>Nonaktif</option></select></label>
    <label class="px-f full"><span>Alamat (opsional)</span><textarea id="vf-alamat">${H(v.alamat)}</textarea></label></div><p class="px-sub" id="vf-msg"></p></div>
    <div class="px-mf"><button class="btn" data-x="close2">Batal</button><button class="btn dark" data-x="vsave" data-v="${id || ''}" data-from="${fromForm ? 1 : ''}">Simpan</button></div>`;
  open2(html);
}
function vendorSave(id, fromForm) {
  const g = s => (q(s) || {}).value || ''; const nama = g('#vf-nama').trim(), npwp = digits(g('#vf-npwp')), nik = digits(g('#vf-nik'));
  const err = !nama ? 'Nama wajib diisi' : (!npwp && !nik) ? 'Isi NPWP atau NIK' : (npwp && npwp.length !== 16 && npwp.length !== 15) ? 'NPWP harus 15/16 digit' : (nik && nik.length !== 16) ? 'NIK harus 16 digit' : '';
  const dupV = vendors().find(v => v.id !== id && ((npwp && digits(v.npwp) === npwp) || (nik && digits(v.nik) === nik)));
  if (err || dupV) { q('#vf-msg').innerHTML = `<b style="color:var(--bad)">${H(err || `NPWP/NIK sudah dipakai vendor ${dupV.nama}`)}</b>`; return; }
  const vid = id || uid('vd_');
  DB.vendors[vid] = { ...(DB.vendors[vid] || {}), nama: nama.toUpperCase(), npwp, nik, email: g('#vf-email').trim(), alamat: g('#vf-alamat').trim(), aktif: g('#vf-aktif') !== '0', updatedAt: nowIso() };
  save(); close2(); toastx('Vendor tersimpan');
  if (fromForm && FORM) { FORM.vendorId = vid; readForm(); redrawForm(); } else draw();
}
function skbForm(id) {
  const s = id ? { id, ...DB.skb[id] } : { nomor: '', vendorId: '', mulai: todayWib(), akhir: '', aktif: true };
  open2(`<div class="px-mh"><h3>${id ? 'Ubah SKB' : 'SKB Baru'}</h3><button class="px-x" data-x="close2">×</button></div><div class="px-mb"><div class="px-form">
    <label class="px-f full"><span>Nomor SKB</span><input id="sf-no" value="${H(s.nomor)}"></label>
    <label class="px-f full"><span>Vendor</span><select id="sf-v"><option value="">Pilih vendor…</option>${vendors().map(v => `<option value="${v.id}" ${v.id === s.vendorId ? 'selected' : ''}>${H(v.nama)} · ${vIdent(v)}</option>`).join('')}</select></label>
    <label class="px-f"><span>Berlaku mulai</span><input type="date" id="sf-m" value="${H(s.mulai)}"></label><label class="px-f"><span>Berlaku sampai</span><input type="date" id="sf-a" value="${H(s.akhir)}"></label>
    <label class="px-f"><span>Status</span><select id="sf-aktif"><option value="1">Aktif</option><option value="0" ${s.aktif === false ? 'selected' : ''}>Nonaktif</option></select></label>
    <label class="px-f"><span>File SKB (opsional)</span><input type="file" id="sf-f" accept=".pdf,image/*"></label></div><p class="px-sub" id="sf-msg">SKB aktif pada tanggal pemotongan membuat tarif akhir 0% saat kode jasa diisi.</p></div>
    <div class="px-mf"><button class="btn" data-x="close2">Batal</button><button class="btn dark" data-x="skbsave" data-v="${id || ''}">Simpan</button></div>`);
}
async function skbSave(id) {
  const g = s => (q(s) || {}).value || ''; const nomor = g('#sf-no').trim(), vendorId = g('#sf-v'), mulai = g('#sf-m'), akhir = g('#sf-a');
  if (!nomor || !vendorId || !mulai || !akhir || akhir < mulai) { q('#sf-msg').innerHTML = '<b style="color:var(--bad)">Lengkapi nomor, vendor, dan masa berlaku (akhir ≥ mulai).</b>'; return; }
  const f = q('#sf-f').files[0]; const file = f ? await storeFile(f) : (id && DB.skb[id].file) || null;
  const sid = id || uid('skb_'); DB.skb[sid] = { nomor, vendorId, mulai, akhir, aktif: g('#sf-aktif') !== '0', file, updatedAt: nowIso() };
  save(); close2(); toastx('SKB tersimpan'); draw();
}
function kodeForm(k) {
  const x = k ? DB.kodejasa[k] : { kode: '', jenis: 'PPH23', uraian: '', aktif: true };
  open2(`<div class="px-mh"><h3>${k ? 'Ubah Kode Jasa' : 'Kode Jasa Baru'}</h3><button class="px-x" data-x="close2">×</button></div><div class="px-mb"><div class="px-form">
    <label class="px-f"><span>Kode jasa (unik)</span><input id="kq-k" value="${H(x.kode)}" ${k ? 'disabled' : ''} placeholder="24-104-01"></label><label class="px-f"><span>Jenis PPh</span><select id="kq-j">${JENIS.map(j => `<option value="${j}" ${x.jenis === j ? 'selected' : ''}>${JL[j]}</option>`).join('')}</select></label>
    <label class="px-f full"><span>Uraian</span><textarea id="kq-u">${H(x.uraian)}</textarea></label><label class="px-f"><span>Status</span><select id="kq-a"><option value="1">Aktif</option><option value="0" ${x.aktif ? '' : 'selected'}>Nonaktif</option></select></label></div><p class="px-sub" id="kq-msg"></p></div>
    <div class="px-mf"><button class="btn" data-x="close2">Batal</button><button class="btn dark" data-x="ksave" data-v="${k || ''}">Simpan</button></div>`);
}
function kodeSave(k) {
  const g = s => (q(s) || {}).value || ''; const kode = k ? DB.kodejasa[k].kode : fmtKode(g('#kq-k')); const nk = normKode(kode);
  if (nk.length !== 9) { q('#kq-msg').innerHTML = '<b style="color:var(--bad)">Kode harus 9 digit (format 24-104-01).</b>'; return; }
  if (!k && DB.kodejasa[nk]) { q('#kq-msg').innerHTML = '<b style="color:var(--bad)">Kode sudah ada.</b>'; return; }
  if (!g('#kq-u').trim()) { q('#kq-msg').innerHTML = '<b style="color:var(--bad)">Uraian wajib.</b>'; return; }
  DB.kodejasa[nk] = { kode, jenis: g('#kq-j'), uraian: g('#kq-u').trim(), aktif: g('#kq-a') !== '0', updatedAt: nowIso() };
  save(); close2(); toastx('Kode jasa tersimpan'); draw();
}
function entForm(id) {
  const e = id ? DB.entities[id] : { nama: '', kode: '', npwp: '', aktif: true };
  open2(`<div class="px-mh"><h3>${id ? 'Ubah Entitas' : 'Entitas Baru'}</h3><button class="px-x" data-x="close2">×</button></div><div class="px-mb"><div class="px-form">
    <label class="px-f full"><span>Nama entitas</span><input id="ef-n" value="${H(e.nama)}"></label><label class="px-f"><span>Singkatan BUPOT</span><input id="ef-k" maxlength="5" value="${H(e.kode || '')}"></label>
    <label class="px-f"><span>NPWP entitas</span><input id="ef-p" inputmode="numeric" value="${H(e.npwp)}"></label><label class="px-f"><span>Status</span><select id="ef-a"><option value="1">Aktif</option><option value="0" ${e.aktif === false ? 'selected' : ''}>Nonaktif</option></select></label></div><p class="px-sub" id="ef-msg"></p></div>
    <div class="px-mf"><button class="btn" data-x="close2">Batal</button><button class="btn dark" data-x="esave" data-v="${id || ''}">Simpan</button></div>`);
}
function entSave(id) {
  const g = s => (q(s) || {}).value || ''; const nama = g('#ef-n').trim(); if (!nama) { q('#ef-msg').innerHTML = '<b style="color:var(--bad)">Nama wajib.</b>'; return; }
  const eid = id || uid('en_'); DB.entities[eid] = { ...(DB.entities[eid] || { createdAt: nowIso() }), nama, kode: g('#ef-k').trim().toUpperCase(), npwp: digits(g('#ef-p')), aktif: g('#ef-a') !== '0', updatedAt: nowIso() };
  save(); close2(); toastx('Entitas tersimpan'); draw();
}

/* --- aksi alur --- */
const REJ = {
  PERMINTAAN: { from: [ST.KJ], to: ST.DT, act: 'TOLAK_KODE_JASA', t: 'Tolak ke Permintaan BPPU', clear: {} },
  KODE: { from: [ST.MV], to: ST.KJ, act: 'TOLAK_VALIDASI', t: 'Tolak ke Isi Kode Jasa', clear: {} },
  VALIDASI: { from: [ST.TV], to: ST.MV, act: 'TOLAK_DRAFT', t: 'Tolak ke Validasi BPPU', clear: { validatedAt: null, validatedBy: null } },
  DRAFT: { from: [ST.SK], to: ST.TV, act: 'TOLAK_PENGIRIMAN', t: 'Tolak ke Draft SPT Masa', clear: { noBppu: '', noBppuNorm: '' } }
};
function rejectTo(id, k) {
  const R = REJ[k]; const t = tx(id); if (!t || !R.from.includes(t.status)) return;
  ask(R.t, 'Alasan penolakan', R.t, note => { mut(id, { ...R.clear, status: R.to, rejectReason: note }, R.act, note); save(); toastx(`${t.no} dikembalikan · ${STL[R.to]}`); openTx(id); }, { danger: true });
}
function validate(ids) {
  let n = 0; ids.forEach(id => { const t = tx(id); if (t && t.status === ST.MV && kodeValid(t)) { mut(id, { status: ST.TV, validatedAt: nowIso(), validatedBy: me(), rejectReason: '' }, 'VALIDASI', ''); n++; } });
  U.sel.clear(); save(); toastx(`${n} transaksi tervalidasi`);
}
function bppuForm(id) {
  const t = tx(id);
  ask(`No BPPU · ${t.no}`, 'No BPPU (dari Coretax)', 'Simpan No BPPU', val => {
    const no = val.trim().toUpperCase(); const nn = no.replace(/\s+/g, '');
    const clash = txs().find(o => o.id !== id && o.entityId === t.entityId && o.noBppuNorm === nn && o.status !== ST.DB);
    if (clash) { toastx(`No BPPU ${no} sudah dipakai ${clash.no}`, 'err'); return false; }
    mut(id, { noBppu: no, noBppuNorm: nn, noBppuAt: nowIso(), noBppuBy: me(), status: ST.SK }, 'ISI_NO_BPPU', no); save(); toastx(`No BPPU ${no} tersimpan · Siap Dikirim`); openTx(id);
  }, { input: true, value: t.noBppu || '', ph: 'mis. 2606QA72S' });
}
async function attachBupot(id, f) {
  if (!f) return; if (f.size > MAXF) { toastx('File lebih dari 10 MB', 'err'); return; }
  const a = await storeFile(f); mut(id, { bupot: a }, 'UNGGAH_BUKTI_POTONG', f.name); save();
}
function kirim(ids) {
  const ok = ids.map(tx).filter(t => t && t.status === ST.SK); const noFile = ok.filter(t => !t.bupot);
  if (noFile.length) { toastx(`${noFile.length} transaksi belum punya file bukti potong: ${noFile.map(t => t.no).join(', ')}`, 'err'); return; }
  ok.forEach(t => mut(t.id, { status: ST.TK, sentAt: nowIso(), sentBy: me() }, 'KIRIM', t.noBppu));
  U.sel.clear(); save(); toastx(`${ok.length} bukti potong ditandai terkirim`);
}
async function bupotBulk(files) {
  const L = entTx().filter(t => t.status === ST.SK && t.noBppu); let n = 0; const miss = [];
  for (const f of files) { const nm = f.name.toUpperCase().replace(/\s+/g, ''); const t = L.find(x => nm.includes(x.noBppuNorm)); if (t) { await attachBupot(t.id, f); n++; } else miss.push(f.name); }
  toastx(`${n} bukti potong dicocokkan dengan No BPPU${miss.length ? ` · tidak cocok: ${miss.join(', ')}` : ''}`, miss.length ? 'err' : ''); draw();
}

/* --- ekspor --- */
let XL = null;
function loadXlsx() { if (window.XLSX) return Promise.resolve(window.XLSX); if (XL) return XL; XL = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = () => res(window.XLSX); s.onerror = () => { XL = null; rej(new Error('gagal memuat pustaka Excel')); }; document.head.appendChild(s); }); return XL; }
async function exportRows(name, head, rows) {
  const file = `PPh-${name}-${(ent(U.ent) || {}).kode || 'ALL'}-${todayWib()}`;
  try { const X = await loadXlsx(); const ws = X.utils.aoa_to_sheet([head, ...rows]); ws['!cols'] = head.map(h => ({ wch: Math.max(10, String(h).length + 2) })); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, name.slice(0, 31)); X.writeFile(wb, file + '.xlsx'); }
  catch (e) { const csv = [head, ...rows].map(r => r.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = file + '.csv'; a.click(); toastx('Excel tidak tersedia, diekspor sebagai CSV'); }
}
function txRow(t) { const v = vendor(t.vendorId) || {}; return [t.no, (DB.entities[t.entityId] || {}).nama, t.tglPotong, perLabel(per(t.tglPotong)), v.nama, digits(v.npwp) || digits(v.nik), t.nomorDok, t.dpp, t.tarifAwal, t.pphSementara, t.pic, t.ket, t.kodeJasa, JL[t.jenis] || '', t.tarifAkhir, t.pph, t.skbNomor || '', t.noBppu || '', STL[t.status], lampiran(t).length, t.bupot ? t.bupot.name : '', t.sentAt || '']; }
const TXH = ['No. Permintaan', 'Entitas', 'Tgl Pemotongan', 'Periode SPT', 'Vendor', 'NPWP/NIK', 'No Dokumen', 'DPP', 'Tarif Awal (%)', 'PPh Sementara', 'PIC/Divisi', 'Keterangan', 'Kode Jasa', 'Jenis PPh', 'Tarif Akhir (%)', 'Nilai PPh', 'SKB', 'No BPPU', 'Status', 'Jumlah Lampiran', 'Bukti Potong', 'Waktu Kirim'];
function doExport(k) {
  if (k === 'permintaan') return exportRows('Permintaan', TXH, entTx().filter(inPeriod).filter(matchQ).map(txRow));
  if (k === 'draft') return exportRows('Draft SPT Masa', TXH, entTx().filter(t => [ST.TV, ST.SK].includes(t.status)).filter(inPeriod).map(txRow));
  if (k === 'pengiriman') return exportRows('Pengiriman BPPU', TXH, entTx().filter(t => [ST.SK, ST.TK].includes(t.status)).filter(inPeriod).map(txRow));
  if (k === 'histori') return exportRows('Histori Vendor', TXH, entTx().filter(t => t.vendorId === U.vendor).filter(inPeriod).map(txRow));
  if (k === 'rekap') { const p = curPeriod(); const L = entTx().filter(t => REPORTED.includes(t.status) && per(t.tglPotong) === p); return exportRows('Rekap ' + p, ['Jenis PPh', 'Jumlah Dokumen', 'DPP', 'PPh'], JENIS.map(j => { const x = L.filter(t => t.jenis === j); return [JL[j], x.length, x.reduce((a, t) => a + (+t.dpp || 0), 0), x.reduce((a, t) => a + (+t.pph || 0), 0)]; })); }
  if (k === 'report') { const p = curPeriod(); return exportRows('Report ' + p, ['Entitas', 'DPP', ...JENIS.map(j => JL[j]), 'PPh Dilaporkan'], ents().map(e => { const L = txs().filter(t => t.entityId === e.id && REPORTED.includes(t.status) && per(t.tglPotong) === p); const v = JENIS.map(j => L.filter(t => t.jenis === j).reduce((a, t) => a + (+t.pph || 0), 0)); return [e.nama, L.reduce((a, t) => a + (+t.dpp || 0), 0), ...v, v.reduce((a, b) => a + b, 0)]; })); }
  if (k === 'vendor') return exportRows('Vendor', ['Nama', 'NPWP', 'NIK', 'Email', 'Alamat', 'Status'], vendors().map(v => [v.nama, v.npwp, v.nik, v.email, v.alamat, v.aktif === false ? 'Nonaktif' : 'Aktif']));
  if (k === 'kode') return exportRows('Kode Jasa', ['Kode', 'Jenis PPh', 'Uraian', 'Status'], Object.values(DB.kodejasa).sort((a, b) => a.kode.localeCompare(b.kode)).map(x => [x.kode, JL[x.jenis], x.uraian, x.aktif ? 'Aktif' : 'Nonaktif']));
}

/* --- cadangan & impor --- */
async function backup() {
  const files = {}; const ids = new Set();
  txs().forEach(t => { lampiran(t).forEach(x => ids.add(x.assetId)); if (t.bupot) ids.add(t.bupot.assetId); }); Object.values(DB.skb).forEach(s => s.file && ids.add(s.file.assetId));
  for (const id of ids) { const r = await IDB.get(id).catch(() => null); if (r) files[id] = { name: r.name, type: r.type, data: await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(r.blob); }) }; }
  const blob = new Blob([JSON.stringify({ app: 'pph-td', exportedAt: nowIso(), db: DB, files })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `PPh-cadangan-${todayWib()}.json`; a.click();
}
const dataUrlBlob = async u => (await fetch(u)).blob();
async function putFiles(files) { let n = 0; for (const [id, f] of Object.entries(files || {})) { const d = typeof f === 'string' ? f : f.data; const blob = await dataUrlBlob(d); await IDB.put(id, { name: f.name || id, type: blob.type, size: blob.size, blob }); n++; } return n; }
async function restore(file) {
  try { const j = JSON.parse(await file.text()); if (!j.db || !j.db.entities) throw new Error('bukan file cadangan PPh');
    ask('Impor cadangan', '', 'Ganti data', async () => { DB = j.db; save(); const n = await putFiles(j.files); toastx(`Cadangan diimpor · ${Object.keys(DB.tx).length} transaksi · ${n} file`); draw(); }, { msg: `Data PPh di peramban ini akan <b>diganti</b> dengan cadangan (${Object.keys(j.db.tx || {}).length} transaksi, diekspor ${dtLabel(j.exportedAt)}).`, danger: true });
  } catch (e) { toastx('Gagal membaca cadangan: ' + e.message, 'err'); }
}
async function importTd(file) {
  try {
    const text = await file.text();
    const grab = name => { const i = text.indexOf(`window.${name}=`); if (i < 0) return null; let s = text.slice(i + name.length + 8); const e = s.indexOf('\n'); s = e >= 0 ? s.slice(0, e) : s; s = s.replace(/<\/script>\s*$/, '').trim().replace(/;$/, ''); return JSON.parse(s); };
    const seed = grab('__DEMO_SEED'); if (!seed) throw new Error('data TaxDepartment tidak ditemukan di file ini');
    const files = grab('__DEMO_FILES') || {}; const people = grab('__DEMO_PEOPLE') || {};
    const who = id => (people[id] && (people[id].name || people[id].email)) || id;
    const n = { tx: 0, vendors: 0, skb: 0, kode: 0, rev: 0, ent: 0 };
    const assetMap = {};
    Object.entries(seed).forEach(([k, v]) => {
      const [col, ...rest] = k.split('/'); const id = rest.join('/');
      if (col === 'entities') { const e = ENT0.find(x => x[0] === id); DB.entities[id] = { ...(DB.entities[id] || {}), nama: v.nama, npwp: v.npwp || (DB.entities[id] || {}).npwp || '', kode: (DB.entities[id] || {}).kode || (e && e[2]) || v.singkatan || '', aktif: v.aktif !== false, updatedAt: v.updatedAt }; n.ent++; }
      else if (col === 'vendors') { DB.vendors[id] = { nama: v.nama, npwp: v.npwp || '', nik: v.nik || '', email: v.email || '', alamat: v.alamat || '', aktif: v.aktif !== false, updatedAt: v.updatedAt }; n.vendors++; }
      else if (col === 'skb') { DB.skb[id] = { nomor: v.nomor, vendorId: v.vendorId, mulai: v.mulai, akhir: v.akhir, aktif: v.aktif !== false, file: v.file || null }; n.skb++; }
      else if (col === 'kodejasa') { DB.kodejasa[normKode(v.kode)] = { kode: v.kode, jenis: v.jenis, uraian: v.uraian, aktif: v.aktif !== false, updatedAt: v.updatedAt }; n.kode++; }
      else if (col === 'seq') { DB.seq[id] = v; }
      else if (col === 'tx') {
        const lam = (v.lampiran || []).map(a => { assetMap[a.assetId] = a; return { ...a, by: who(a.by) }; });
        DB.tx[id] = { ...v, lampiran: lam, createdBy: who(v.createdBy), updatedBy: who(v.updatedBy), validatedBy: v.validatedBy ? who(v.validatedBy) : v.validatedBy, noBppuBy: v.noBppuBy ? who(v.noBppuBy) : v.noBppuBy, history: (v.history || []).map(h => ({ ...h, by: who(h.by) })) };
        if (v.bupot || v.buktiPotong) DB.tx[id].bupot = v.bupot || v.buktiPotong; n.tx++;
      } else if (col === 'rev') { DB.rev[id] = { ...v, requestedBy: who(v.requestedBy), reviewedBy: v.reviewedBy ? who(v.reviewedBy) : v.reviewedBy }; n.rev++; }
    });
    let nf2 = 0;
    for (const [aid, d] of Object.entries(files)) {
      const meta = assetMap[aid] || {}; const blob = await dataUrlBlob(d);
      if (online()) {
        try {
          const up = await storeFile(new File([blob], meta.name || aid, { type: blob.type }));
          Object.values(DB.tx).forEach(t => { t.lampiran = (t.lampiran || []).map(a => a.assetId === aid ? { ...a, assetId: up.assetId, link: up.link, driveName: up.driveName } : a); if (t.bupot && t.bupot.assetId === aid) t.bupot = { ...t.bupot, assetId: up.assetId, link: up.link }; });
          Object.values(DB.rev).forEach(r => { r.attachAdd = (r.attachAdd || []).map(a => a.assetId === aid ? { ...a, assetId: up.assetId, link: up.link } : a); });
        } catch (e) { toastx(`Lampiran ${meta.name || aid} gagal diunggah: ${e.message}`, 'err'); await IDB.put(aid, { name: meta.name || aid, type: blob.type, size: blob.size, blob }); }
      } else await IDB.put(aid, { name: meta.name || aid, type: blob.type, size: blob.size, blob });
      nf2++;
    }
    save(); toastx(`Impor selesai: ${n.tx} transaksi, ${n.vendors} vendor, ${n.kode} kode jasa, ${n.rev} revisi, ${nf2} file`); draw();
  } catch (e) { toastx('Gagal impor: ' + e.message, 'err'); }
}

/* ---------- event ---------- */
function vendorSuggest(qs) {
  const l = q('#pf-vl'); if (!l) return; const s = qs.trim().toLowerCase();
  const L = vendors().filter(v => v.aktif !== false && (!s || v.nama.toLowerCase().includes(s) || (digits(s) && (digits(v.npwp).includes(digits(s)) || digits(v.nik).includes(digits(s)))))).slice(0, 12);
  l.innerHTML = L.map(v => `<button type="button" data-x="pickv" data-v="${v.id}">${H(v.nama)}<small>${vIdent(v)}${v.email ? ' · ' + H(v.email) : ''}</small></button>`).join('') + `<button type="button" data-x="vform" data-v="" data-from="form"><b>+ Tambah vendor baru</b><small>Belum ada di master</small></button>`;
  l.classList.add('on');
}
function onClick(e) {
  const t = e.target;
  if (t.id === 'px-modal') { close1(); return; } if (t.id === 'px-modal2') { close2(); return; }
  const kr = t.closest('tr[data-kode]'); if (kr && KF) { KF.kode = kr.dataset.kode; KF.reason = (q('#kf-reason') || {}).value ?? KF.reason; redrawKode(); return; }
  const b = t.closest('[data-x]');
  if (!b) { const tr = t.closest('tr[data-open]'); if (tr && !t.closest('input,button,a')) openTx(tr.dataset.open); if (!t.closest('.px-ac')) { const l = q('#pf-vl'); if (l) l.classList.remove('on'); } return; }
  const x = b.dataset.x, v = b.dataset.v;
  if (['INPUT', 'SELECT'].includes(b.tagName) && !['sel', 'selall'].includes(x)) return;
  if (b.tagName === 'A') e.preventDefault();
  switch (x) {
    case 'page': U.page = v; U.q = ''; U.sel.clear(); window.scrollTo(0, 0); draw(); break;
    case 'ent': U.ent = v; U.sel.clear(); draw(); break;
    case 'chip': U.chip[b.dataset.k] = v; U.sel.clear(); draw(); break;
    case 'sub': U.sub[b.dataset.k] = v; U.q = ''; draw(); break;
    case 'sort': { const k = b.dataset.k; const c = U.sort[k]; U.sort[k] = { k: v, d: c && c.k === v ? -c.d : 1 }; draw(); break; }
    case 'new': openForm(); break;
    case 'close': if (KF && !FORM) KF = null; close1(); break;
    case 'close2': close2(); break;
    case 'askok': { const n = q('#px-ask'); const val = n ? n.value : ''; if (b.dataset.req === '1' && !val.trim()) { n.focus(); n.closest('.px-f').classList.add('err'); return; } const cb = ASK; close2(); if (cb) { const r = cb(val); if (r !== false) draw(); } break; }
    case 'pick': { const f = q('#pf-files'); if (f) f.click(); break; }
    case 'pfdel': readForm(); FORM.files.splice(+v, 1); redrawForm(); break;
    case 'pfrm': readForm(); FORM.remove.push(v); redrawForm(); break;
    case 'pfsave': saveForm(); break;
    case 'pickv': readForm(); FORM.vendorId = v; FORM.vq = ''; redrawForm(); break;
    case 'vform': if (b.dataset.from === 'form' && FORM) readForm(); vendorForm(v, b.dataset.from === 'form'); break;
    case 'vsave': vendorSave(v, b.dataset.from === '1'); break;
    case 'vhist': U.page = 'histori'; U.vendor = v; draw(); break;
    case 'skbform': skbForm(v); break;
    case 'skbsave': skbSave(v); break;
    case 'kform': kodeForm(v); break;
    case 'ksave': kodeSave(v); break;
    case 'eform': entForm(v); break;
    case 'esave': entSave(v); break;
    case 'file': openFile(v, false); break;
    case 'filedl': openFile(v, true); break;
    case 'open': openTx(v); break;
    case 'dtab': DTAB = v; redrawTx(b.dataset.id); break;
    case 'rev': openForm(v); break;
    case 'resubmit': { const o = tx(v); mut(v, { status: ST.KJ, rejectReason: '', kodeJasa: '', jenis: '', tarifAkhir: null, pph: null, skbId: null, skbNomor: null }, 'AJUKAN_ULANG', ''); save(); toastx(`${o.no} diajukan ulang`); openTx(v); break; }
    case 'cancel': ask('Batalkan permintaan', 'Alasan pembatalan', 'Batalkan permintaan', note => { mut(v, { status: ST.DB }, 'BATAL', note); save(); toastx('Permintaan dibatalkan'); close1(); }, { danger: true }); break;
    case 'rejectto': rejectTo(v, b.dataset.to); break;
    case 'kodeopen': openKode(v); break;
    case 'kfback': KF = null; openTx(v); break;
    case 'kfsave': saveKode(); break;
    case 'validate': validate([v]); openTx(v); break;
    case 'valsel': validate([...U.sel]); draw(); break;
    case 'bppu': bppuForm(v); break;
    case 'bupot1': { const f = q('#px-bupot1'); f.dataset.id = v; f.click(); break; }
    case 'kirim1': kirim([v]); redrawTx(v); break;
    case 'kirimsel': kirim([...U.sel]); draw(); break;
    case 'unsend': ask('Batalkan status terkirim', 'Alasan', 'Kembalikan ke Siap Dikirim', note => { mut(v, { status: ST.SK, sentAt: null, sentBy: null }, 'BATAL_KIRIM', note); save(); openTx(v); }); break;
    case 'bupotbulk': q('#px-bupot-bulk').click(); break;
    case 'export': doExport(v); break;
    case 'revok': applyRev(v, true, 'Disetujui'); save(); toastx('Revisi disetujui'); if (q('#px-modal.on')) redrawTx(DB.rev[v].txId); draw(); break;
    case 'revno': ask('Tolak revisi', 'Catatan penolakan', 'Tolak revisi', note => { applyRev(v, false, note); save(); toastx('Revisi ditolak'); }, { danger: true }); break;
    case 'revcancel': { const r = DB.rev[v]; r.status = 'DIBATALKAN'; r.reviewedAt = nowIso(); r.reviewedBy = me(); mut(r.txId, {}, 'REVISI_DIBATALKAN', ''); save(); draw(); if (q('#px-modal.on')) redrawTx(r.txId); break; }
    case 'uname': { const n = (q('#px-uname') || {}).value || ''; U.user = n.trim(); saveUi(); toastx('Nama tersimpan'); draw(); break; }
    case 'backup': backup(); break;
    case 'restore': q('#px-restore').click(); break;
    case 'importtd': q('#px-importtd').click(); break;
    case 'sync': pull(); break;
    case 'wipe': if (online()) { toastx('Data di server tidak bisa dihapus dari sini. Hapus baris di tab PPH BPPU DB bila memang perlu.', 'err'); break; } ask('Hapus semua data PPh', 'Ketik HAPUS untuk konfirmasi', 'Hapus semua', async val => { if (val.trim().toUpperCase() !== 'HAPUS') { toastx('Konfirmasi tidak cocok', 'err'); return false; } DB = seedDb(); save(); await IDB.clear().catch(() => {}); toastx('Data PPh dihapus'); draw(); }, { input: true, danger: true }); break;
  }
}
function onChange(e) {
  const t = e.target; const x = t.dataset && t.dataset.x;
  if (t.id === 'pf-files') { addFormFiles([...t.files]); t.value = ''; return; }
  if (t.id === 'pf-ent' || t.id === 'pf-tgl') { readForm(); redrawForm(); return; }
  if (t.id === 'px-bupot1') { const id = t.dataset.id; attachBupot(id, t.files[0]).then(() => { toastx('Bukti potong diunggah'); redrawTx(id); }); return; }
  if (t.id === 'px-bupot-bulk') { bupotBulk([...t.files]); t.value = ''; return; }
  if (t.id === 'px-restore') { if (t.files[0]) restore(t.files[0]); t.value = ''; return; }
  if (t.id === 'px-importtd') { if (t.files[0]) importTd(t.files[0]); t.value = ''; return; }
  if (!x) return;
  if (x === 'role') { U.role = t.value; U.sel.clear(); draw(); return; }
  if (['m', 'y', 'fk', 'fj', 'fs', 'vendor'].includes(x)) { U[x] = t.value; U.sel.clear(); draw(); return; }
  if (x === 'mine') { U.mine = t.checked; draw(); return; }
  if (x === 'dup') { U.dup = t.checked; draw(); return; }
  if (x === 'sel') { if (t.checked) U.sel.add(t.dataset.v); else U.sel.delete(t.dataset.v); draw(); return; }
  if (x === 'selall') { t.dataset.v.split(',').filter(Boolean).forEach(id => t.checked ? U.sel.add(id) : U.sel.delete(id)); draw(); return; }
}
let qT = null;
function onInput(e) {
  const t = e.target;
  if (t.dataset && t.dataset.x === 'q') { U.q = t.value; clearTimeout(qT); qT = setTimeout(draw, 160); return; }
  if (t.id === 'pf-vq') { if (FORM) { FORM.vendorId = ''; FORM.vq = t.value; } vendorSuggest(t.value); return; }
  if (t.id === 'pf-dpp') { const d = digits(t.value); const nv = d ? nf.format(+d) : ''; if (nv !== t.value) { t.value = nv; t.setSelectionRange(nv.length, nv.length); } }
  if (['pf-dpp', 'pf-tarif'].includes(t.id) && FORM) { readForm(); const n = q('#pf-pphs'); const p = calcPph(parseNum(FORM.dpp), parseNum(FORM.tarif)); if (n) n.value = p ? RP(p) : '-'; return; }
  if (t.id === 'pf-dok' && FORM) { readForm(); clearTimeout(qT); qT = setTimeout(redrawForm, 400); return; }
  if (t.id === 'kf-q' && KF) { KF.q = t.value; KF.reason = (q('#kf-reason') || {}).value ?? KF.reason; redrawKode(); return; }
}
document.addEventListener('focusin', e => { if (e.target && e.target.id === 'pf-vq' && ROOT && ROOT.contains(e.target)) vendorSuggest(FORM && FORM.vendorId ? '' : e.target.value); });

/* ---------- integrasi dengan index.html ---------- */
window.pph3Root = () => root();
window.pph3Render = () => { if (!ROOT || modalOpen()) return; if (ROOT.contains(document.activeElement) && document.activeElement.matches('input,textarea,select')) return; draw(); };
window.pphShow = () => { if (Date.now() - SY.lastPull > 20000) pull(); };
window.pphLoadHist = () => pull();
setInterval(() => { if (typeof S !== 'undefined' && S.page === 'pph' && !document.hidden && !modalOpen() && !SY.busy && !dirtyKeys().length) pull(); }, 60000);
window.PPHTD = { get DB() { return DB; }, U, draw, save, importTd, backup };
})();
