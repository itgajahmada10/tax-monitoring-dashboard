/* =====================================================================
   PPh 21 · Gaji Pegawai Tetap & Crew
   Import Excel payroll -> preview + validasi -> simpan ke n8n "PPh 21 API"
   (Sheet "Report PPh 21": Upload Log, PPH21 DB, Status Log, Rekap; file asli ke Drive AP FB Test/PPh 21/Upload).
   Rumus lama (non-TER), metode GROSS, disetahunkan × bulan kerja.
   ===================================================================== */
(() => {
'use strict';
const API = 'https://n8.waruna-group.co.id/webhook/pph21-api';
const TEST_MODE = /[?&]pph21test=1/.test(location.search);
const PTS21 = ['AMT', 'GMI', 'MJS', 'TTP', 'WNS', 'WSI'].concat(TEST_MODE ? ['TEST'] : []);
const LSK = { cfg: 'pph21.cfg.v1', name: 'pph21.name.v1', ui: 'pph21.ui.v1' };
const STL = { DRAFT: 'Draft', SIAP_DIKIRIM: 'Siap Dikirim', TERKIRIM: 'Terkirim', DITOLAK: 'Ditolak' };
const KATL = { TETAP: 'Pegawai Tetap', CREW: 'Crew' };
/* Satu saklar: 'ORANG' = baris crew pindah kapal digabung per orang (NIK, cadangan: nama) sebelum dihitung; 'KAPAL' = dihitung per baris/kapal. */
const MERGE_DEFAULT = 'ORANG';
const DEF = {
  merge: MERGE_DEFAULT,
  ptkp: { 'TK/0': 54000000, 'TK/1': 58500000, 'TK/2': 63000000, 'TK/3': 67500000, 'K/0': 58500000, 'K/1': 63000000, 'K/2': 67500000, 'K/3': 72000000 },
  brackets: [[60000000, 5], [250000000, 15], [500000000, 25], [5000000000, 30], [0, 35]], // batas atas 0 = tak terbatas
  bjRate: 5, bjMaxMonth: 500000
};
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
let CFG = Object.assign(JSON.parse(JSON.stringify(DEF)), ls.get(LSK.cfg, {}));
const ui0 = ls.get(LSK.ui, {});
const P = { tab: ui0.tab || 'TETAP', pt: ui0.pt || 'ALL', masa: ui0.masa || 'all', q: '', f: {}, rows: [], uploads: [], masas: [], loaded: false, loading: false, err: '', at: '', sel: new Set(), limit: 300, imp: null, busy: false, node: null, detail: null, modal: null };
const saveUi = () => ls.set(LSK.ui, { tab: P.tab, pt: P.pt, masa: P.masa });
const role = () => { try { return (JSON.parse(localStorage.getItem('pphtd.ui.v1') || '{}').role) || 'owner'; } catch (e) { return 'owner'; } };
const viewOnly = () => role() === 'user';

/* ---------- util ---------- */
const H = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const rp = v => 'Rp ' + Math.round(N(v)).toLocaleString('id-ID');
const nf = v => Math.round(N(v)).toLocaleString('id-ID');
const BLN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const masaL = m => { const x = /^(\d{4})-(\d{2})$/.exec(String(m || '')); return x ? BLN[+x[2] - 1] + ' ' + x[1] : String(m || ''); };
const curMasa = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 7);
const msg = (m, k) => { if (typeof toast === 'function') toast(m, k); else alert(m); };
const q = s => P.node.querySelector(s);
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const dmy = s => { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return x ? x[3] + '/' + x[2] + '/' + x[1] : String(s || ''); };
let XL = null;
function loadXlsx() { if (window.XLSX) return Promise.resolve(window.XLSX); if (XL) return XL; XL = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = () => res(window.XLSX); s.onerror = () => { XL = null; rej(new Error('gagal memuat pustaka Excel')); }; document.head.appendChild(s); }); return XL; }

/* ---------- rumus PPh 21 (lama, non-TER, gross) ---------- */
const normPtkp = s => { const t = String(s || '').toUpperCase().replace(/\s+/g, '').replace(/[-_\\.]/g, '/'); const m = /^(TK|K)\/?([0-3])$/.exec(t); return m ? m[1] + '/' + m[2] : ''; };
function pasal17(pkp) { let sisa = pkp, prev = 0, tax = 0; for (const [lim, rate] of CFG.brackets) { const top = N(lim) > 0 ? N(lim) : Infinity; const part = Math.max(0, Math.min(pkp, top) - prev); tax += part * N(rate) / 100; prev = top; if (pkp <= top) break; } return tax; }
function bulanKerja(tmk, keluar, masa) {
  const Y = +String(masa).slice(0, 4), M = +String(masa).slice(5, 7); const w = [];
  let s = 1, e = 12;
  if (tmk) { const ty = +tmk.slice(0, 4), tm = +tmk.slice(5, 7); if (ty === Y) s = tm; else if (ty > Y) { s = M; w.push('TMK setelah tahun pajak'); } }
  if (keluar) { const ky = +keluar.slice(0, 4), km = +keluar.slice(5, 7); if (ky === Y) e = km; else if (ky < Y) { e = M; w.push('tanggal keluar sebelum tahun pajak'); } }
  if (e < s) { w.push('bulan kerja tidak valid, dipakai 1'); return { bk: 1, w }; }
  return { bk: e - s + 1, w };
}
function hitung(p, masa) {
  const bruto = N(p.gaji) + N(p.tj_jabatan) + N(p.tj_seniority) + N(p.lembur_additional);
  const { bk, w } = bulanKerja(p.tmk, p.tgl_keluar, masa);
  const bs = bruto * bk; const bj = Math.min(bs * N(CFG.bjRate) / 100, N(CFG.bjMaxMonth) * bk);
  const neto = bs - bj; const ptkpN = N(CFG.ptkp[p.ptkp] ?? CFG.ptkp['TK/0']);
  const pkp = Math.max(0, Math.floor((neto - ptkpN) / 1000) * 1000);
  const pphY = Math.round(pasal17(pkp)); const hit = Math.round(pphY / bk);
  return { bruto_bulan: bruto, bulan_kerja: bk, biaya_jabatan: Math.round(bj), neto_setahun: Math.round(neto), ptkp_nilai: ptkpN, pkp, pph_setahun: pphY, pph21_hitung: hit, _w: w };
}
function finalize(p, mode) {
  const ex = p.pph21_excel === '' || p.pph21_excel == null ? null : N(p.pph21_excel);
  let m = mode, fin = p.pph21_hitung;
  if (m === 'EXCEL') { if (ex == null) m = 'AUTO'; else fin = Math.round(ex); }
  p.mode = m; p.pph21_final = fin; p.gaji_payroll = Math.round(p.bruto_bulan - N(p.pinjaman) - fin); return p;
}

/* ---------- parser Excel (header 2 baris, dicocokkan dengan kata kunci) ---------- */
const nh = v => String(v ?? '').toLowerCase().replace(/[^a-z0-9/+ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const KEYS = [['tj_jabatan', /tunjangan jabatan|^tj jabatan/], ['tj_seniority', /seniorit/], ['lembur_additional', /lembur|additional|overtime|premi/], ['pph21_excel', /pph ?21|potongan pph/],
  ['pinjaman', /pinjaman|kasbon|cicilan/], ['payroll', /gaji payroll|take home|\bthp\b|gaji bersih/], ['bank_no', /rekening/], ['bank_jenis', /jenis bank|bank jenis|^bank$/], ['bank_nama', /^bank nama$|atas nama|nama pemilik/],
  ['total', /^total|bruto/], ['tgl_keluar', /keluar|resign/], ['tgl_naik', /naik/], ['tgl_turun', /turun/], ['nik', /^nik\b|ktp/], ['npwp', /npwp/], ['pt', /^pt$|^perusahaan|^entitas/],
  ['masa', /^masa|^periode/], ['nama', /^nama( karyawan| pegawai| lengkap)?$/], ['agama', /agama/], ['tmk', /^tmk|tanggal masuk|tgl masuk|mulai kerja/], ['jabatan', /^jabatan|^posisi/],
  ['kapal', /^kapal|vessel/], ['lokasi', /lokasi|penempatan/], ['ptkp', /^status|ptkp/], ['gaji', /^gaji( pokok)?$|^salary|^upah/], ['no', /^no$|^no urut$/]];
const numV = v => { if (typeof v === 'number') return v; let s = String(v ?? '').replace(/rp/ig, '').replace(/\s/g, ''); if (!s || s === '-') return null; if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1); if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.'); else s = s.replace(/,/g, ''); const n = Number(s); return isFinite(n) ? n : null; };
const dateV = v => { if (v instanceof Date && !isNaN(v)) return ymd(new Date(v.getTime() + 12 * 3600e3)); if (typeof v === 'number' && v > 20000 && v < 80000) return ymd(new Date(Math.round((v - 25569) * 864e5) + 12 * 3600e3)); const s = String(v ?? '').trim(); let m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s); if (m) return m[3] + '-' + pad2(m[2]) + '-' + pad2(m[1]); m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return m[1] + '-' + m[2] + '-' + m[3]; return s ? null : ''; };
const strV = v => v instanceof Date ? ymd(v) : typeof v === 'number' ? String(Math.round(v)) : String(v ?? '').trim();
const masaV = v => { if (v instanceof Date) return ymd(v).slice(0, 7); const s = String(v ?? '').trim(); let m = /^(\d{4})[-\/](\d{1,2})/.exec(s); if (m) return m[1] + '-' + pad2(m[2]); m = /^(\d{1,2})[-\/](\d{4})$/.exec(s); if (m) return m[2] + '-' + pad2(m[1]); return s; };
function parseWorkbook(X, wb, kat, pt, masa) {
  const names = wb.SheetNames.filter(n => !/petunjuk|instruksi|readme/i.test(n));
  const pick = names.find(n => kat === 'CREW' ? /crew|abk|awak/i.test(n) : /tetap|pegawai|staff|darat|kantor/i.test(n)) || (names.length === 1 ? names[0] : names.find(n => /payroll|data|sheet1/i.test(n)) || names[0]);
  if (!pick) throw new Error('Sheet data tidak ditemukan');
  const aoa = X.utils.sheet_to_json(wb.Sheets[pick], { header: 1, raw: true, defval: '' });
  let hr = -1; for (let i = 0; i < Math.min(aoa.length, 30); i++) { const r = (aoa[i] || []).map(nh); if (r.some(x => /^nama\b/.test(x)) && r.some(x => /gaji|salary|upah/.test(x))) { hr = i; break; } }
  if (hr < 0) throw new Error('Header (kolom Nama & Gaji) tidak ditemukan di sheet "' + pick + '"');
  const top = (aoa[hr] || []).map(nh), sub = (aoa[hr + 1] || []).map(nh);
  const hasSub = sub.some(x => /^(jabatan|seniority|senioritas|pinjaman|pph ?21|nomor rekening|no rekening|nama|jenis bank)$/.test(x)) && sub.filter(x => /^\d+$/.test(x)).length < 3;
  const map = {}; let grp = '';
  for (let c = 0; c < Math.max(top.length, hasSub ? sub.length : 0); c++) {
    const a = top[c] || '', l = hasSub ? sub[c] || '' : ''; if (a) grp = a; const h = l ? ((a || grp) + ' ' + l).trim() : a; if (!h) continue;
    const k = (KEYS.find(([key, re]) => !(key in map) && re.test(h)) || (l ? KEYS.find(([key, re]) => !(key in map) && re.test(l)) : null) || [])[0];
    if (k) map[k] = c;
  }
  const g = (row, k) => k in map ? row[map[k]] : '';
  const warns = [], lines = []; let skipped = 0;
  for (let i = hr + (hasSub ? 2 : 1); i < aoa.length; i++) {
    const row = aoa[i] || []; if (!row.some(v => String(v ?? '').trim() !== '')) continue;
    const ln = i + 1, nama = strV(g(row, 'nama')), noC = strV(g(row, 'no'));
    if (/^(sub ?total|total|jumlah|grand)/i.test(nama) || /^(sub ?total|total|jumlah|grand)/i.test(noC) || (!nama && row.some(v => /total|jumlah/i.test(String(v))))) { skipped++; continue; }
    if (!nama) { warns.push(`Baris ${ln}: Nama kosong — dilewati`); skipped++; continue; }
    const rpt = strV(g(row, 'pt')).toUpperCase();
    if (rpt && rpt !== pt) { warns.push(`Baris ${ln} (${nama}): PT "${rpt}" ≠ ${pt} — dilewati`); skipped++; continue; }
    const rm = 'masa' in map ? masaV(g(row, 'masa')) : '';
    if (rm && rm !== masa) { warns.push(`Baris ${ln} (${nama}): masa ${rm} ≠ ${masa} — dilewati`); skipped++; continue; }
    const ptkp = normPtkp(g(row, 'ptkp'));
    if (!ptkp) { warns.push(`Baris ${ln} (${nama}): status PTKP "${strV(g(row, 'ptkp')) || '—'}" tidak valid (wajib TK/0–K/3) — dilewati`); skipped++; continue; }
    const gaji = numV(g(row, 'gaji'));
    if (!gaji) { warns.push(`Baris ${ln} (${nama}): Gaji kosong / 0 — dilewati`); skipped++; continue; }
    const o = { ln, nama, nik: strV(g(row, 'nik')).replace(/\s/g, ''), npwp: strV(g(row, 'npwp')), agama: strV(g(row, 'agama')), jabatan: strV(g(row, 'jabatan')), kapal: strV(g(row, 'kapal')), lokasi: strV(g(row, 'lokasi')), ptkp,
      gaji, tj_jabatan: numV(g(row, 'tj_jabatan')) || 0, tj_seniority: numV(g(row, 'tj_seniority')) || 0, lembur_additional: numV(g(row, 'lembur_additional')) || 0, pinjaman: numV(g(row, 'pinjaman')) || 0,
      pph21_excel: numV(g(row, 'pph21_excel')), bank_no: strV(g(row, 'bank_no')).replace(/\.0+$/, ''), bank_nama: strV(g(row, 'bank_nama')), bank_jenis: strV(g(row, 'bank_jenis')), _w: [] };
    for (const [k, lbl] of [['tmk', 'TMK'], ['tgl_keluar', 'Tanggal keluar'], ['tgl_naik', 'Tgl naik kapal'], ['tgl_turun', 'Tgl turun kapal']]) { const d = dateV(g(row, k)); if (d === null) { o._w.push(`${lbl} "${strV(g(row, k))}" tidak terbaca`); o[k] = ''; } else o[k] = d; }
    if (/e\+/i.test(o.nik)) o._w.push('NIK rusak (format angka ilmiah) — ketik NIK sebagai teks');
    else if (!/^\d{16}$/.test(o.nik)) o._w.push(o.nik ? 'NIK bukan 16 digit' : 'NIK kosong');
    const tot = numV(g(row, 'total')); const sumT = o.gaji + o.tj_jabatan + o.tj_seniority + o.lembur_additional;
    if (tot != null && Math.abs(tot - sumT) > 1) o._w.push(`Total di Excel ${nf(tot)} ≠ Gaji + Tunjangan${o.lembur_additional ? ' + Lembur' : ''} ${nf(sumT)} — dihitung ulang`);
    o._w.forEach(w => warns.push(`Baris ${ln} (${nama}): ${w}`));
    lines.push(o);
  }
  if (!lines.length) throw new Error('Tidak ada baris karyawan yang valid di sheet "' + pick + '"' + (warns.length ? ': ' + warns[0] : ''));
  return { sheet: pick, lines, warns, skipped, cols: Object.keys(map) };
}
function mergeLines(lines) {
  if (CFG.merge !== 'ORANG') return lines.map(x => Object.assign({}, x, { _rows: 1 }));
  const by = new Map();
  for (const x of lines) {
    const k = /^\d{16}$/.test(x.nik) ? 'NIK:' + x.nik : 'NAMA:' + x.nama.toUpperCase().replace(/\s+/g, ' ');
    const o = by.get(k);
    if (!o) { by.set(k, Object.assign({}, x, { _rows: 1, _kapal: x.kapal ? [x.kapal] : [] })); continue; }
    o._rows++; ['gaji', 'tj_jabatan', 'tj_seniority', 'lembur_additional', 'pinjaman'].forEach(f => { o[f] = N(o[f]) + N(x[f]); });
    if (x.pph21_excel != null) o.pph21_excel = N(o.pph21_excel) + N(x.pph21_excel);
    if (x.kapal && !o._kapal.includes(x.kapal)) o._kapal.push(x.kapal);
    if (x.tmk && (!o.tmk || x.tmk < o.tmk)) o.tmk = x.tmk; if (x.tgl_keluar) o.tgl_keluar = x.tgl_keluar;
    ['npwp', 'agama', 'jabatan', 'lokasi', 'bank_no', 'bank_nama', 'bank_jenis'].forEach(f => { if (!o[f] && x[f]) o[f] = x[f]; });
    if (x.ptkp !== o.ptkp) o._w.push(`PTKP berbeda antar baris (${o.ptkp} vs ${x.ptkp}) — dipakai ${o.ptkp}`);
  }
  return [...by.values()].map(o => { o.kapal = o._kapal.join(' / '); if (o._rows > 1) o._w.push(`${o._rows} baris digabung (pindah kapal: ${o.kapal || '-'})`); return o; });
}
function buildPersons(parsed, masa, mode) {
  return mergeLines(parsed.lines).map(x => { const c = hitung(x, masa); const p = Object.assign(x, c); p._w = (x._w || []).concat(c._w); return finalize(p, mode); });
}

/* ---------- API ---------- */
async function apiGet() {
  P.loading = true; P.err = ''; draw();
  try {
    const r = await fetch(API + '?t=' + Date.now(), { cache: 'no-store' }); const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'HTTP ' + r.status);
    P.rows = j.rows || []; P.uploads = j.uploads || []; P.masas = j.masas || []; P.at = j.generated_at || ''; P.loaded = true;
  } catch (e) { P.err = 'Gagal memuat data PPh 21: ' + (e.message || e); }
  P.loading = false; draw();
}
async function apiPost(body) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch (e) { j = { ok: false, error: 'HTTP ' + r.status }; }
  return j;
}
const myName = () => String(ls.get(LSK.name, '') || '').trim();

/* ---------- filter & ringkasan ---------- */
function scoped() { return P.rows.filter(r => (P.pt === 'ALL' || r.pt === P.pt) && (P.masa === 'all' || String(r.masa) === P.masa) && (TEST_MODE || r.pt !== 'TEST')); }
function visible() {
  const qq = P.q.toLowerCase(), f = P.f;
  return scoped().filter(r => r.kategori === P.tab && (!qq || [r.nama, r.nik, r.npwp, r.jabatan, r.kapal, r.no_bukti_potong].join(' ').toLowerCase().includes(qq))
    && (!f.kapal || String(r.kapal).split(' / ').includes(f.kapal)) && (!f.jabatan || r.jabatan === f.jabatan) && (!f.lokasi || r.lokasi === f.lokasi)
    && (!f.ptkp || r.ptkp === f.ptkp) && (!f.bank || r.bank_jenis === f.bank) && (!f.status || r.status === f.status));
}
const tot = list => ({ n: list.length, bruto: list.reduce((a, r) => a + N(r.bruto_bulan), 0), pph: list.reduce((a, r) => a + N(r.pph21_final), 0), thp: list.reduce((a, r) => a + N(r.gaji_payroll), 0) });
const cards = t => `<div class="p21-cards"><div class="p21-kpi"><span>Jumlah karyawan</span><b>${nf(t.n)}</b></div><div class="p21-kpi"><span>Total gaji bruto</span><b>${rp(t.bruto)}</b></div><div class="p21-kpi hl"><span>Total PPh 21</span><b>${rp(t.pph)}</b></div><div class="p21-kpi"><span>Take home pay</span><b>${rp(t.thp)}</b></div></div>`;
const badge = s => `<span class="p21-st ${H(s)}">${H(STL[s] || s)}</span>`;
const modeB = m => `<span class="p21-mode ${H(m)}">${H(m)}</span>`;
const uniq = (list, k) => [...new Set(list.flatMap(r => k === 'kapal' ? String(r.kapal || '').split(' / ') : [r[k]]).filter(Boolean))].sort();

/* ---------- render ---------- */
function root() {
  if (P.node) return P.node;
  const n = document.createElement('div'); n.className = 'p21'; n.innerHTML = '<div id="p21-main"></div><div class="p21-modal" id="p21-modal"><div class="p21-mbox" id="p21-mbox"></div></div>';
  n.addEventListener('click', onClick); n.addEventListener('change', onChange); n.addEventListener('input', onInput);
  P.node = n; return n;
}
function draw() {
  if (!P.node) return;
  const vo = viewOnly(); if (vo) P.tab = 'RINGKASAN'; else if (P.tab === 'RINGKASAN') P.tab = 'TETAP';
  const tabs = vo ? [['RINGKASAN', 'Ringkasan']] : [['TETAP', 'Pegawai Tetap'], ['CREW', 'Crew'], ['UPLOAD', 'Riwayat Upload'], ['SET', 'Pengaturan']];
  const masas = [...new Set(P.masas.concat(P.masa !== 'all' ? [P.masa] : []))].sort().reverse();
  const head = `<div class="p21-head"><div><h2>PPh 21 · Gaji Pegawai &amp; Crew</h2><p>Rumus lama (non-TER), metode gross, disetahunkan × masa kerja · data di Sheet <b>Report PPh 21</b>${P.at ? ' · dimuat ' + H(P.at) + ' WIB' : ''}</p></div>
    <div class="p21-hact"><button class="btn" data-p21="reload">↻ Muat ulang</button>${vo ? '' : '<a class="btn" href="assets/template-pph21.xlsx?v=1" download="Template Import PPh 21.xlsx">⬇ Template Excel</a>'}</div></div>
    <nav class="p21-tabs">${tabs.map(([k, l]) => `<button class="${P.tab === k ? 'on' : ''}" data-p21-tab="${k}">${l}${k === 'TETAP' || k === 'CREW' ? ` <em>${scoped().filter(r => r.kategori === k).length}</em>` : ''}</button>`).join('')}</nav>
    <div class="p21-bar"><div class="p21-pts">${[['ALL', 'Semua PT']].concat(PTS21.map(p => [p, p])).map(([k, l]) => `<button class="${P.pt === k ? 'on' : ''}" data-p21-pt="${k}">${l}</button>`).join('')}</div>
    <select id="p21-masa" aria-label="Masa"><option value="all">Semua masa</option>${masas.map(m => `<option value="${m}" ${m === P.masa ? 'selected' : ''}>Masa ${masaL(m)}</option>`).join('')}</select></div>`;
  let body = '';
  if (P.err) body += `<div class="p21-err">${H(P.err)}</div>`;
  if (!P.loaded && P.loading) body += `<div class="p21-card p21-empty">Memuat data PPh 21…</div>`;
  else if (P.tab === 'UPLOAD') body += viewUpload();
  else if (P.tab === 'SET') body += viewSet();
  else if (P.tab === 'RINGKASAN') body += viewRingkasan();
  else body += viewList();
  q('#p21-main').innerHTML = head + body;
  saveUi();
}
function viewRingkasan() {
  const list = scoped(); const g = {};
  list.forEach(r => { const k = r.pt + '|' + r.masa + '|' + r.kategori; (g[k] = g[k] || []).push(r); });
  const rows = Object.entries(g).sort((a, b) => b[0].localeCompare(a[0]));
  return cards(tot(list)) + `<div class="p21-card"><h3>Rekap per PT · masa · kategori</h3><div class="p21-tw"><table class="p21-t"><thead><tr><th>PT</th><th>Masa</th><th>Kategori</th><th class="r">Orang</th><th class="r">Bruto</th><th class="r">PPh 21</th><th>Status</th></tr></thead><tbody>
    ${rows.map(([k, l]) => { const [pt, m, kat] = k.split('|'); const t = tot(l); const st = Object.entries(l.reduce((a, r) => (a[r.status] = (a[r.status] || 0) + 1, a), {})).map(([s, n]) => `${badge(s)} ${n}`).join(' '); return `<tr><td>${H(pt)}</td><td>${masaL(m)}</td><td>${KATL[kat] || H(kat)}</td><td class="r">${t.n}</td><td class="r">${nf(t.bruto)}</td><td class="r">${nf(t.pph)}</td><td>${st}</td></tr>`; }).join('') || '<tr><td colspan="7" class="p21-empty">Belum ada data.</td></tr>'}</tbody></table></div></div>`;
}
function viewList() {
  const all = visible(), list = all.slice(0, P.limit), base = scoped().filter(r => r.kategori === P.tab), f = P.f, crew = P.tab === 'CREW';
  const sel = [...P.sel].map(id => P.rows.find(r => r.id === id)).filter(Boolean); const ss = new Set(sel.map(r => r.status));
  const opt = (k, lbl, vals, fmt) => `<select data-p21-f="${k}" aria-label="${lbl}"><option value="">${lbl}: semua</option>${vals.map(v => `<option value="${H(v)}" ${f[k] === v ? 'selected' : ''}>${H(fmt ? fmt(v) : v)}</option>`).join('')}</select>`;
  const tools = `<div class="p21-tools"><input id="p21-q" type="search" placeholder="Cari nama, NIK, jabatan, kapal…" value="${H(P.q)}">
    ${crew ? opt('kapal', 'Kapal', uniq(base, 'kapal')) : ''}${opt('jabatan', 'Jabatan', uniq(base, 'jabatan'))}${opt('lokasi', 'Lokasi', uniq(base, 'lokasi'))}${opt('ptkp', 'PTKP', uniq(base, 'ptkp'))}${opt('bank', 'Bank', uniq(base, 'bank_jenis'))}${opt('status', 'Status', Object.keys(STL), s => STL[s])}
    <span class="grow"></span><button class="btn dark" data-p21="import">⬆ Import Excel</button><button class="btn" data-p21="export">Export Excel</button><button class="btn" data-p21="coretax">Export Coretax</button></div>`;
  const bulk = sel.length ? `<div class="p21-bulk"><b>${sel.length} dipilih</b>${ss.has('DRAFT') ? '<button class="btn ok sm" data-p21-st="SIAP_DIKIRIM">Siap Dikirim</button>' : ''}${ss.has('SIAP_DIKIRIM') ? '<button class="btn dark sm" data-p21="terkirim">Tandai Terkirim…</button>' : ''}${ss.has('SIAP_DIKIRIM') || ss.has('DITOLAK') ? '<button class="btn sm" data-p21-st="DRAFT">Kembalikan ke Draft</button>' : ''}${ss.has('DRAFT') || ss.has('SIAP_DIKIRIM') ? '<button class="btn bad sm" data-p21="tolak">Tolak…</button>' : ''}<button class="btn sm" data-p21="unsel">Batal pilih</button></div>` : '';
  const allOn = list.length && list.every(r => P.sel.has(r.id));
  const rows = list.map(r => { const d = r.pph21_excel === '' || r.pph21_excel == null ? null : N(r.pph21_final) - N(r.pph21_excel);
    return `<tr class="${P.sel.has(r.id) ? 'sel' : ''}"><td><input type="checkbox" data-p21-sel="${H(r.id)}" ${P.sel.has(r.id) ? 'checked' : ''} aria-label="Pilih"></td>
    <td><a href="#" class="p21-nm" data-p21-open="${H(r.id)}">${H(r.nama)}</a><small>${H(r.nik || 'NIK kosong')} · ${H(r.pt)} · ${masaL(r.masa)}</small></td>
    <td>${H(r.jabatan || '-')}<small>${H(crew ? r.kapal || '-' : r.lokasi || '-')}</small></td><td>${H(r.ptkp)}<small>${N(r.bulan_kerja)} bln</small></td>
    <td class="r">${nf(r.bruto_bulan)}</td><td class="r"><b>${nf(r.pph21_final)}</b> ${modeB(r.mode)}${d ? `<small class="p21-diff">selisih Excel ${d > 0 ? '+' : ''}${nf(d)}</small>` : ''}</td>
    <td class="r">${nf(r.gaji_payroll)}</td><td>${badge(r.status)}${r.no_bukti_potong ? `<small>${H(r.no_bukti_potong)}</small>` : ''}</td><td><button class="btn sm" data-p21-open="${H(r.id)}">Detail</button></td></tr>`; }).join('');
  return cards(tot(all)) + `<div class="p21-card">${tools}${bulk}<div class="p21-tw"><table class="p21-t"><thead><tr><th><input type="checkbox" data-p21="selall" ${allOn ? 'checked' : ''} aria-label="Pilih semua"></th><th>Nama / NIK</th><th>Jabatan / ${crew ? 'Kapal' : 'Lokasi'}</th><th>PTKP</th><th class="r">Bruto sebulan</th><th class="r">PPh 21</th><th class="r">Take home</th><th>Status</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="9" class="p21-empty">${P.loading ? 'Memuat…' : 'Belum ada data ' + KATL[P.tab] + ' untuk pilihan ini. Klik <b>Import Excel</b> untuk mengunggah payroll.'}</td></tr>`}</tbody></table></div>
    ${all.length > list.length ? `<div class="p21-more"><button class="btn" data-p21="more">Tampilkan lebih banyak (${all.length - list.length} lagi)</button></div>` : ''}</div>`;
}
function viewUpload() {
  const list = P.uploads.filter(u => (P.pt === 'ALL' || u.pt === P.pt) && (P.masa === 'all' || String(u.masa) === P.masa) && (TEST_MODE || u.pt !== 'TEST'));
  return `<div class="p21-card"><h3>Riwayat upload</h3><p class="p21-sub">Semua file Excel yang diunggah tersimpan di Google Drive <b>AP FB Test › PPh 21 › Upload</b>. Upload ulang untuk PT + masa + kategori yang sama mengganti data lama (status lama jadi DIGANTI).</p>
    <div class="p21-tw"><table class="p21-t"><thead><tr><th>Waktu (WIB)</th><th>Pengunggah</th><th>PT</th><th>Masa</th><th>Kategori</th><th>File</th><th class="r">Baris</th><th class="r">Warning</th><th class="r">Bruto</th><th class="r">PPh 21</th><th>Status</th><th>Catatan</th></tr></thead><tbody>
    ${list.map(u => `<tr><td>${H(u.waktu)}</td><td>${H(u.uploader)}</td><td>${H(u.pt)}</td><td>${masaL(u.masa)}</td><td>${KATL[u.kategori] || H(u.kategori)}</td><td>${u.drive_link ? `<a href="${H(u.drive_link)}" target="_blank" rel="noopener">${H(u.nama_file_asli)}</a>` : H(u.nama_file_asli)}</td><td class="r">${nf(u.jumlah_baris)}</td><td class="r">${nf(u.jumlah_warning)}</td><td class="r">${nf(u.total_bruto)}</td><td class="r">${nf(u.total_pph21)}</td><td><span class="p21-up ${H(u.status)}">${H(u.status)}</span></td><td class="p21-note">${H(u.catatan)}</td></tr>`).join('') || '<tr><td colspan="12" class="p21-empty">Belum ada upload.</td></tr>'}</tbody></table></div></div>`;
}
function viewSet() {
  return `<div class="p21-card"><h3>Pengaturan perhitungan</h3><p class="p21-sub">Disimpan di peramban ini dan dipakai saat import berikutnya (data yang sudah tersimpan tidak dihitung ulang).</p>
    <div class="p21-set"><section><h4>Crew pindah kapal di masa yang sama</h4><label><input type="radio" name="p21-merge" value="ORANG" ${CFG.merge === 'ORANG' ? 'checked' : ''}> Digabung per orang (NIK, cadangan nama)</label><label><input type="radio" name="p21-merge" value="KAPAL" ${CFG.merge !== 'ORANG' ? 'checked' : ''}> Dihitung per kapal (per baris)</label>
    <h4>Biaya jabatan</h4><label class="p21-in">Tarif (%) <input type="number" step="0.01" data-p21-cfg="bjRate" value="${CFG.bjRate}"></label><label class="p21-in">Maks per bulan kerja (Rp) <input type="number" data-p21-cfg="bjMaxMonth" value="${CFG.bjMaxMonth}"></label></section>
    <section><h4>PTKP setahun (Rp)</h4>${Object.keys(DEF.ptkp).map(k => `<label class="p21-in">${k} <input type="number" data-p21-ptkp="${k}" value="${CFG.ptkp[k]}"></label>`).join('')}</section>
    <section><h4>Tarif Pasal 17</h4>${CFG.brackets.map(([lim, r], i) => `<label class="p21-in">Lapisan ${i + 1}: s.d. <input type="number" data-p21-br="${i}" data-p21-brk="0" value="${lim}" title="0 = tak terbatas"> tarif % <input type="number" step="0.01" class="sm" data-p21-br="${i}" data-p21-brk="1" value="${r}"></label>`).join('')}<small>Batas 0 = tak terbatas.</small></section></div>
    <div class="p21-foot"><button class="btn" data-p21="cfgreset">Kembalikan default</button><button class="btn dark" data-p21="cfgsave">Simpan pengaturan</button></div></div>`;
}

/* ---------- modal ---------- */
function open(html, wide) { const b = q('#p21-mbox'); b.className = 'p21-mbox' + (wide ? ' wide' : ''); b.innerHTML = html; q('#p21-modal').classList.add('on'); }
function close() { q('#p21-modal').classList.remove('on'); q('#p21-mbox').innerHTML = ''; P.imp = null; P.modal = null; }
const nameField = id => `<label class="p21-lb" for="${id}">Nama Anda (wajib) <b>*</b></label><input class="p21-inp" id="${id}" maxlength="80" placeholder="Ketik nama Anda" value="${H(myName())}">`;
const takeName = id => { const v = (q('#' + id) || {}).value || ''; const n = v.trim(); if (!n) { msg('Nama Anda wajib diisi', 'err'); return ''; } ls.set(LSK.name, n); return n; };

function openImport() {
  const pt = P.pt !== 'ALL' ? P.pt : '', masa = P.masa !== 'all' ? P.masa : curMasa();
  P.imp = { pt, masa, kat: P.tab === 'CREW' ? 'CREW' : 'TETAP', mode: 'AUTO', file: null, parsed: null, persons: null, err: '' };
  drawImport();
}
function drawImport() {
  const I = P.imp; const ps = I.persons;
  const t = ps ? tot(ps.map(p => ({ bruto_bulan: p.bruto_bulan, pph21_final: p.pph21_final, gaji_payroll: p.gaji_payroll }))) : null;
  const warns = ps ? I.parsed.warns.length + ps.filter(p => p._w.some(w => /digabung|PTKP berbeda|bulan kerja|TMK setelah|keluar sebelum/.test(w))).length : 0;
  const prev = ps ? `<div class="p21-pv"><div class="p21-pvh"><b>${ps.length} orang</b> dari ${I.parsed.lines.length} baris (sheet "${H(I.parsed.sheet)}")${I.parsed.skipped ? ` · ${I.parsed.skipped} baris dilewati` : ''} · bruto ${rp(t.bruto)} · PPh 21 ${rp(t.pph)}</div>
    ${I.parsed.warns.length ? `<details class="p21-warn" open><summary>${I.parsed.warns.length} peringatan</summary><ul>${I.parsed.warns.slice(0, 200).map(w => `<li>${H(w)}</li>`).join('')}</ul></details>` : '<div class="p21-ok">Tidak ada peringatan.</div>'}
    <div class="p21-tw sm"><table class="p21-t"><thead><tr><th>Nama</th><th>NIK</th><th>${I.kat === 'CREW' ? 'Kapal' : 'Jabatan'}</th><th>PTKP</th><th class="r">Bln kerja</th><th class="r">Bruto</th><th class="r">PPh rumus</th><th class="r">PPh Excel</th><th class="r">Selisih</th><th class="r">PPh final</th></tr></thead><tbody>
    ${ps.slice(0, 100).map(p => { const ex = p.pph21_excel == null ? null : N(p.pph21_excel); return `<tr title="${H(p._w.join('; '))}"><td>${H(p.nama)}${p._w.length ? ' <span class="p21-wi">!</span>' : ''}</td><td>${H(p.nik)}</td><td>${H(I.kat === 'CREW' ? p.kapal : p.jabatan)}</td><td>${H(p.ptkp)}</td><td class="r">${p.bulan_kerja}</td><td class="r">${nf(p.bruto_bulan)}</td><td class="r">${nf(p.pph21_hitung)}</td><td class="r">${ex == null ? '-' : nf(ex)}</td><td class="r ${ex != null && ex !== p.pph21_hitung ? 'p21-diff' : ''}">${ex == null ? '-' : nf(p.pph21_hitung - ex)}</td><td class="r"><b>${nf(p.pph21_final)}</b> ${modeB(p.mode)}</td></tr>`; }).join('')}</tbody></table></div>${ps.length > 100 ? `<small>Menampilkan 100 dari ${ps.length} orang.</small>` : ''}</div>` : '';
  open(`<div class="p21-mh"><h3>Import Excel payroll · ${KATL[I.kat]}</h3><button class="p21-x" data-p21="close" aria-label="Tutup">×</button></div>
    <div class="p21-grid"><div><label class="p21-lb" for="p21-ipt">PT <b>*</b></label><select class="p21-inp" id="p21-ipt"><option value="">Pilih PT</option>${PTS21.map(p => `<option ${p === I.pt ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
    <div><label class="p21-lb" for="p21-imasa">Masa <b>*</b></label><input class="p21-inp" type="month" id="p21-imasa" value="${H(I.masa)}"></div>
    <div><label class="p21-lb" for="p21-ikat">Kategori</label><select class="p21-inp" id="p21-ikat"><option value="TETAP" ${I.kat === 'TETAP' ? 'selected' : ''}>Pegawai Tetap</option><option value="CREW" ${I.kat === 'CREW' ? 'selected' : ''}>Crew</option></select></div>
    <div><label class="p21-lb" for="p21-imode">Sumber PPh 21</label><select class="p21-inp" id="p21-imode"><option value="AUTO" ${I.mode === 'AUTO' ? 'selected' : ''}>AUTO · hitung rumus</option><option value="EXCEL" ${I.mode === 'EXCEL' ? 'selected' : ''}>EXCEL · pakai nilai di file</option></select></div>
    <div>${nameField('p21-iname')}</div>
    <div><label class="p21-lb" for="p21-ifile">File Excel / CSV <b>*</b></label><input class="p21-inp" type="file" id="p21-ifile" accept=".xlsx,.xls,.csv">${I.file ? `<small>${H(I.file.name)}</small>` : ''}</div></div>
    <label class="p21-lb" for="p21-inote">Catatan (opsional)</label><input class="p21-inp" id="p21-inote" maxlength="300" value="${H(I.note || '')}">
    ${I.err ? `<div class="p21-err">${H(I.err)}</div>` : ''}${prev}
    <div class="p21-foot"><a class="btn" href="assets/template-pph21.xlsx?v=1" download="Template Import PPh 21.xlsx">⬇ Template</a><span class="grow"></span><button class="btn" data-p21="close">Batal</button><button class="btn dark" data-p21="impsave" ${ps && !P.busy ? '' : 'disabled'}>${P.busy ? 'Menyimpan…' : 'Simpan ke Sheet'}</button></div>`, true);
  P.modal = 'import';
}
async function reparse() {
  const I = P.imp; I.err = ''; I.parsed = null; I.persons = null;
  if (!I.file) return drawImport();
  if (!I.pt) { I.err = 'Pilih PT dulu.'; return drawImport(); }
  if (!/^\d{4}-\d{2}$/.test(I.masa)) { I.err = 'Pilih masa dulu.'; return drawImport(); }
  try { const X = await loadXlsx(); const wb = X.read(await I.file.arrayBuffer(), { type: 'array', cellDates: true }); I.parsed = parseWorkbook(X, wb, I.kat, I.pt, I.masa); I.persons = buildPersons(I.parsed, I.masa, I.mode); }
  catch (e) { I.err = 'File tidak bisa dibaca: ' + (e.message || e); }
  drawImport();
}
const fileB64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
async function saveImport(force) {
  const I = P.imp; const by = takeName('p21-iname'); if (!by || !I.persons) return;
  I.note = (q('#p21-inote') || {}).value || '';
  const rows = I.persons.map(p => ({ nama: p.nama, nik: p.nik, npwp: p.npwp, agama: p.agama, tmk: p.tmk, tgl_keluar: p.tgl_keluar, jabatan: p.jabatan, kapal: p.kapal, lokasi: p.lokasi, ptkp: p.ptkp, gaji: p.gaji, tj_jabatan: p.tj_jabatan, tj_seniority: p.tj_seniority, lembur_additional: p.lembur_additional,
    bruto_bulan: p.bruto_bulan, bulan_kerja: p.bulan_kerja, biaya_jabatan: p.biaya_jabatan, neto_setahun: p.neto_setahun, ptkp_nilai: p.ptkp_nilai, pkp: p.pkp, pph_setahun: p.pph_setahun, pph21_hitung: p.pph21_hitung, pph21_excel: p.pph21_excel == null ? '' : p.pph21_excel, pph21_final: p.pph21_final, mode: p.mode,
    pinjaman: p.pinjaman, gaji_payroll: p.gaji_payroll, bank_no: p.bank_no, bank_nama: p.bank_nama, bank_jenis: p.bank_jenis }));
  P.busy = true; drawImport();
  try {
    const j = await apiPost({ action: 'upload', by, pt: I.pt, masa: I.masa, kategori: I.kat, rows, force: !!force, jumlah_warning: I.parsed.warns.length, catatan: (I.note ? I.note + ' · ' : '') + 'Sheet ' + I.parsed.sheet + ', ' + I.parsed.lines.length + ' baris, rumus ' + (CFG.merge === 'ORANG' ? 'gabung per orang' : 'per kapal'),
      file: { name: I.file.name, type: I.file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', b64: await fileB64(I.file) } });
    P.busy = false;
    if (!j.ok && j.need_force) { if (confirm(j.error + '\n\nTetap ganti data lama?')) return saveImport(true); drawImport(); return; }
    if (!j.ok) { I.err = j.error || 'Gagal menyimpan'; drawImport(); msg('Upload gagal', 'err'); return; }
    msg(`Tersimpan: ${j.saved} orang${j.replaced ? ` (mengganti ${j.replaced} baris lama)` : ''}`, 'ok');
    P.pt = I.pt; P.masa = I.masa; P.tab = I.kat; P.sel.clear(); close(); await apiGet();
  } catch (e) { P.busy = false; I.err = 'Gagal mengirim: ' + (e.message || e); drawImport(); }
}

function openDetail(id) {
  const r = P.rows.find(x => x.id === id); if (!r) return; P.detail = id; const vo = viewOnly();
  const row = (l, v, cls) => `<div class="p21-r ${cls || ''}"><span>${l}</span><b>${v}</b></div>`;
  const ex = r.pph21_excel === '' || r.pph21_excel == null ? null : N(r.pph21_excel);
  open(`<div class="p21-mh"><h3>${H(r.nama)} ${badge(r.status)}</h3><button class="p21-x" data-p21="close" aria-label="Tutup">×</button></div>
    <p class="p21-sub">${H(r.pt)} · ${masaL(r.masa)} · ${KATL[r.kategori] || ''} · NIK ${H(r.nik || '-')}${r.npwp ? ' · NPWP ' + H(r.npwp) : ''}${r.no_bukti_potong ? ' · Bukti potong <b>' + H(r.no_bukti_potong) + '</b>' : ''}</p>
    <div class="p21-dg"><section><h4>Data karyawan</h4>${row('Jabatan', H(r.jabatan || '-'))}${row('Kapal', H(r.kapal || '-'))}${row('Lokasi', H(r.lokasi || '-'))}${row('Agama', H(r.agama || '-'))}${row('TMK', H(dmy(r.tmk) || '-'))}${row('Tanggal keluar', H(dmy(r.tgl_keluar) || '-'))}${row('Status PTKP', H(r.ptkp))}${row('Bank', H([r.bank_jenis, r.bank_no, r.bank_nama].filter(Boolean).join(' · ') || '-'))}</section>
    <section><h4>Penghasilan sebulan</h4>${row('Gaji', nf(r.gaji))}${row('Tunjangan jabatan', nf(r.tj_jabatan))}${row('Tunjangan seniority', nf(r.tj_seniority))}${row('Lembur / additional', nf(r.lembur_additional))}${row('Bruto sebulan', nf(r.bruto_bulan), 'tt')}${row('Potongan pinjaman', nf(r.pinjaman))}${row('PPh 21', nf(r.pph21_final))}${row('Take home pay', nf(r.gaji_payroll), 'tt')}</section>
    <section><h4>Perhitungan PPh 21 (rumus lama, gross)</h4>${row('Bruto × ' + N(r.bulan_kerja) + ' bulan kerja', nf(N(r.bruto_bulan) * N(r.bulan_kerja)))}${row('Biaya jabatan', '− ' + nf(r.biaya_jabatan))}${row('Neto setahun', nf(r.neto_setahun), 'tt')}${row('PTKP ' + H(r.ptkp), '− ' + nf(r.ptkp_nilai))}${row('PKP (dibulatkan ribuan)', nf(r.pkp), 'tt')}${row('PPh 21 setahun (Pasal 17)', nf(r.pph_setahun))}${row('PPh 21 sebulan (÷ ' + N(r.bulan_kerja) + ')', nf(r.pph21_hitung), 'tt')}${row('PPh 21 di Excel', ex == null ? '-' : nf(ex) + (ex !== N(r.pph21_hitung) ? ` <small class="p21-diff">selisih ${nf(N(r.pph21_hitung) - ex)}</small>` : ''))}${row('PPh 21 final', nf(r.pph21_final) + ' ' + modeB(r.mode), 'tt')}</section></div>
    ${!vo && r.status === 'DRAFT' ? `<div class="p21-ov"><h4>Ubah sumber PPh 21</h4><select class="p21-inp" id="p21-omode"><option value="AUTO">AUTO · rumus (${nf(r.pph21_hitung)})</option>${ex == null ? '' : `<option value="EXCEL">EXCEL · nilai file (${nf(ex)})</option>`}<option value="MANUAL" ${r.mode === 'MANUAL' ? 'selected' : ''}>MANUAL · isi sendiri</option></select><input class="p21-inp" id="p21-oval" type="number" min="0" placeholder="Nilai MANUAL" value="${r.mode === 'MANUAL' ? N(r.pph21_final) : ''}"><input class="p21-inp" id="p21-onote" placeholder="Alasan (opsional)"><button class="btn" data-p21="override">Simpan</button></div>` : ''}
    ${vo ? '' : `<div class="p21-dn">${nameField('p21-dname')}</div>`}
    <div class="p21-foot">${r.status === 'TERKIRIM' ? `<button class="btn" data-p21="print">🖨 Cetak Bukti Potong</button>` : ''}<span class="grow"></span>${vo ? '' : (r.status === 'DRAFT' ? '<button class="btn bad" data-p21="dtolak">Tolak…</button><button class="btn ok" data-p21-dst="SIAP_DIKIRIM">Siap Dikirim</button>' : r.status === 'SIAP_DIKIRIM' ? '<button class="btn bad" data-p21="dtolak">Tolak…</button><button class="btn" data-p21-dst="DRAFT">Kembalikan ke Draft</button><button class="btn dark" data-p21="dkirim">Tandai Terkirim…</button>' : r.status === 'DITOLAK' ? '<button class="btn" data-p21-dst="DRAFT">Kembalikan ke Draft</button>' : '')}</div>`, true);
  P.modal = 'detail';
}
async function doStatus(items, to, catatan, by) {
  if (!by) return false;
  P.busy = true;
  const j = await apiPost({ action: 'status', by, to, catatan: catatan || '', items }).catch(e => ({ ok: false, error: e.message }));
  P.busy = false;
  if (!j.ok) { msg('Gagal: ' + (j.error || ''), 'err'); return false; }
  msg(`${j.updated} data → ${STL[to]}` + (j.skipped && j.skipped.length ? ` · ${j.skipped.length} dilewati (${j.skipped[0].reason})` : ''), 'ok');
  P.sel.clear(); await apiGet(); return true;
}
function askTolak(ids) {
  open(`<div class="p21-mh"><h3>Tolak ${ids.length} data</h3><button class="p21-x" data-p21="close">×</button></div>${nameField('p21-aname')}<label class="p21-lb" for="p21-areason">Alasan tolak (wajib) <b>*</b></label><textarea class="p21-inp" id="p21-areason" rows="3"></textarea>
    <div class="p21-foot"><span class="grow"></span><button class="btn" data-p21="close">Batal</button><button class="btn bad" data-p21="dotolak">Tolak</button></div>`);
  P.modal = { k: 'tolak', ids };
}
function askKirim(ids) {
  const list = ids.map(id => P.rows.find(r => r.id === id)).filter(r => r && r.status === 'SIAP_DIKIRIM');
  if (!list.length) { msg('Pilih data berstatus Siap Dikirim', 'err'); return; }
  open(`<div class="p21-mh"><h3>Tandai Terkirim · ${list.length} bukti potong</h3><button class="p21-x" data-p21="close">×</button></div>${nameField('p21-kname')}
    <div class="p21-auto"><label class="p21-lb" for="p21-kstart">Isi otomatis dari nomor awal (angka di akhir dinaikkan)</label><input class="p21-inp" id="p21-kstart" placeholder="contoh 2600000001"><button class="btn sm" data-p21="kfill">Isi</button></div>
    <div class="p21-tw sm"><table class="p21-t"><thead><tr><th>Nama</th><th class="r">PPh 21</th><th>No bukti potong *</th></tr></thead><tbody>${list.map(r => `<tr><td>${H(r.nama)}<small>${H(r.pt)} · ${masaL(r.masa)}</small></td><td class="r">${nf(r.pph21_final)}</td><td><input class="p21-inp" data-p21-nb="${H(r.id)}" maxlength="60"></td></tr>`).join('')}</tbody></table></div>
    <div class="p21-foot"><span class="grow"></span><button class="btn" data-p21="close">Batal</button><button class="btn dark" data-p21="dokirim">Simpan Terkirim</button></div>`, true);
  P.modal = { k: 'kirim' };
}

/* ---------- export ---------- */
async function exportXlsx() {
  const X = await loadXlsx(); const list = visible();
  const head = ['PT', 'Masa', 'Kategori', 'Nama', 'NIK', 'NPWP', 'Agama', 'TMK', 'Tgl Keluar', 'Jabatan', 'Kapal', 'Lokasi', 'PTKP', 'Gaji', 'Tj Jabatan', 'Tj Seniority', 'Lembur/Additional', 'Bruto Sebulan', 'Bulan Kerja', 'Biaya Jabatan', 'Neto Setahun', 'PTKP Nilai', 'PKP', 'PPh Setahun', 'PPh 21 Rumus', 'PPh 21 Excel', 'PPh 21 Final', 'Mode', 'Pinjaman', 'Take Home', 'Bank', 'No Rekening', 'Nama Rekening', 'Status', 'No Bukti Potong', 'Update', 'Oleh'];
  const rows = list.map(r => [r.pt, r.masa, KATL[r.kategori] || r.kategori, r.nama, r.nik, r.npwp, r.agama, r.tmk, r.tgl_keluar, r.jabatan, r.kapal, r.lokasi, r.ptkp, N(r.gaji), N(r.tj_jabatan), N(r.tj_seniority), N(r.lembur_additional), N(r.bruto_bulan), N(r.bulan_kerja), N(r.biaya_jabatan), N(r.neto_setahun), N(r.ptkp_nilai), N(r.pkp), N(r.pph_setahun), N(r.pph21_hitung), r.pph21_excel, N(r.pph21_final), r.mode, N(r.pinjaman), N(r.gaji_payroll), r.bank_jenis, r.bank_no, r.bank_nama, STL[r.status] || r.status, r.no_bukti_potong, r.updated_at, r.updated_by]);
  const ws = X.utils.aoa_to_sheet([head].concat(rows)); ws['!cols'] = head.map(h => ({ wch: Math.max(10, h.length + 2) }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'PPh 21'); X.writeFile(wb, `PPh21_${P.tab}_${P.pt}_${P.masa}.xlsx`);
}
async function exportCoretax() {
  const list = visible().filter(r => r.status !== 'DITOLAK');
  if (!list.length) { msg('Tidak ada data untuk diekspor', 'err'); return; }
  const X = await loadXlsx();
  const last = m => { const y = +m.slice(0, 4), mo = +m.slice(5, 7); return dmy(ymd(new Date(y, mo, 0))); };
  const head = ['Masa Pajak', 'Tahun Pajak', 'Status Pegawai', 'NPWP/NIK/TIN', 'Nomor Passport', 'Status', 'Posisi', 'Sertifikat/Fasilitas', 'Kode Objek Pajak', 'Penghasilan Kotor', 'Tarif', 'ID TKU', 'Tgl Pemotongan', 'PPh Dipotong (cek)', 'Nama (cek)', 'PT (cek)'];
  const rows = list.map(r => [+String(r.masa).slice(5, 7), +String(r.masa).slice(0, 4), 'Resident', String(r.npwp || r.nik || '').replace(/\D/g, ''), '', r.ptkp, r.jabatan || (r.kategori === 'CREW' ? 'Crew' : 'Pegawai'), 'N/A', '21-100-01', N(r.bruto_bulan), N(r.bruto_bulan) ? Math.round(N(r.pph21_final) / N(r.bruto_bulan) * 10000) / 100 : 0, '', last(String(r.masa)), N(r.pph21_final), r.nama, r.pt]);
  const ws = X.utils.aoa_to_sheet([head].concat(rows)); ws['!cols'] = head.map(h => ({ wch: Math.max(12, h.length + 2) }));
  const note = X.utils.aoa_to_sheet([['PERLU DICEK sebelum import ke Coretax'], ['Format mengikuti template impor Bukti Potong PPh 21 Bulanan (BPMP) Coretax sejauh yang diketahui. Cocokkan urutan & nama kolom dengan template terbaru dari DJP.'], ['Tarif = tarif efektif (PPh final ÷ bruto × 100) karena perhitungan memakai rumus lama, bukan TER. Coretax menghitung PPh dari tarif TER; selisih perlu dicek.'], ['ID TKU pemotong (NPWP 16 digit + 000000) belum diisi — isi sesuai PT.'], ['Kolom bertanda (cek) hanya untuk pengecekan, hapus sebelum import.'], ['Kode objek pajak 21-100-01 = pegawai tetap; ubah bila crew memakai kode lain.']]);
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'DATA'); X.utils.book_append_sheet(wb, note, 'CATATAN'); X.writeFile(wb, `Coretax_BPMP_${P.pt}_${P.masa}_${P.tab}_PERLU-DICEK.xlsx`);
}
function printBupot(r) {
  const w = window.open('', '_blank'); if (!w) { msg('Pop-up diblokir peramban', 'err'); return; }
  const row = (l, v) => `<tr><td>${l}</td><td class="r">${v}</td></tr>`;
  w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Bukti Potong PPh 21 ${H(r.nama)} ${H(r.masa)}</title><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap" rel="stylesheet">
    <style>body{font-family:Poppins,sans-serif;color:#3b2340;margin:28px;font-size:12px}h1{color:#5A305A;font-size:18px;margin:0}h2{font-size:13px;color:#73507B;margin:18px 0 6px;border-bottom:2px solid #5A305A;padding-bottom:3px}table{width:100%;border-collapse:collapse}td{padding:4px 6px;border-bottom:1px solid #eadcea}.r{text-align:right}.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #5A305A;padding-bottom:10px}.tt td{font-weight:700;background:#f6eef6}.sig{margin-top:40px;display:flex;justify-content:flex-end}.sig div{width:220px;text-align:center}.note{color:#8a6f86;font-size:10px;margin-top:24px}@media print{button{display:none}}</style></head><body>
    <div class="hd"><div><h1>BUKTI PEMOTONGAN PPh PASAL 21</h1><div>Pegawai tetap · bulanan · masa ${masaL(r.masa)}</div></div><div style="text-align:right">Nomor: <b>${H(r.no_bukti_potong || '-')}</b><br>PT ${H(r.pt)}</div></div>
    <h2>A. Identitas penerima penghasilan</h2><table>${row('Nama', H(r.nama))}${row('NIK', H(r.nik || '-'))}${row('NPWP', H(r.npwp || '-'))}${row('Status PTKP', H(r.ptkp))}${row('Jabatan', H(r.jabatan || '-'))}${row('Kapal / Lokasi', H([r.kapal, r.lokasi].filter(Boolean).join(' · ') || '-'))}</table>
    <h2>B. Penghasilan &amp; PPh 21 dipotong</h2><table>${row('Gaji', nf(r.gaji))}${row('Tunjangan jabatan', nf(r.tj_jabatan))}${row('Tunjangan seniority', nf(r.tj_seniority))}${row('Lembur / additional', nf(r.lembur_additional))}<tr class="tt"><td>Penghasilan bruto sebulan</td><td class="r">${nf(r.bruto_bulan)}</td></tr>${row('Bulan kerja di tahun pajak', N(r.bulan_kerja))}${row('Biaya jabatan (setahun)', nf(r.biaya_jabatan))}${row('Neto setahun', nf(r.neto_setahun))}${row('PTKP', nf(r.ptkp_nilai))}${row('PKP', nf(r.pkp))}${row('PPh 21 setahun', nf(r.pph_setahun))}<tr class="tt"><td>PPh 21 dipotong masa ini</td><td class="r">Rp ${nf(r.pph21_final)}</td></tr></table>
    <div class="sig"><div>Pemotong,<br><br><br><br>______________________<br>PT ${H(r.pt)}</div></div>
    <div class="note">Dicetak dari dashboard PPh 21 · ${H(new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }))} WIB · Dokumen internal; bukti potong resmi diterbitkan melalui Coretax.</div>
    <button onclick="print()" style="margin-top:16px;padding:8px 16px;background:#5A305A;color:#fff;border:0;border-radius:8px;font-family:inherit">Cetak</button></body></html>`);
  w.document.close(); setTimeout(() => { try { w.print(); } catch (e) {} }, 600);
}

/* ---------- event ---------- */
async function onClick(e) {
  const t = e.target;
  if (t.id === 'p21-modal') { close(); return; }
  const tb = t.closest('[data-p21-tab]'); if (tb) { P.tab = tb.dataset.p21Tab; P.sel.clear(); P.f = {}; P.limit = 300; draw(); return; }
  const pt = t.closest('[data-p21-pt]'); if (pt) { P.pt = pt.dataset.p21Pt; P.sel.clear(); draw(); return; }
  const op = t.closest('[data-p21-open]'); if (op) { e.preventDefault(); openDetail(op.dataset.p21Open); return; }
  const ds = t.closest('[data-p21-dst]'); if (ds) { const by = takeName('p21-dname'); if (by && await doStatus([{ id: P.detail }], ds.dataset.p21Dst, '', by)) close(); return; }
  const bs = t.closest('[data-p21-st]'); if (bs) { if (!myName()) { msg('Isi nama Anda dulu (buka Detail atau Import sekali).', 'err'); const n = prompt('Nama Anda:'); if (!n || !n.trim()) return; ls.set(LSK.name, n.trim()); } await doStatus([...P.sel].map(id => ({ id })), bs.dataset.p21St, '', myName()); return; }
  const a = t.closest('[data-p21]'); if (!a) return; const k = a.dataset.p21;
  if (k === 'reload') apiGet();
  else if (k === 'close') close();
  else if (k === 'import') openImport();
  else if (k === 'impsave') saveImport(false);
  else if (k === 'export') exportXlsx().catch(err => msg(err.message, 'err'));
  else if (k === 'coretax') exportCoretax().catch(err => msg(err.message, 'err'));
  else if (k === 'more') { P.limit += 300; draw(); }
  else if (k === 'selall') { const l = visible().slice(0, P.limit); const on = l.every(r => P.sel.has(r.id)); l.forEach(r => on ? P.sel.delete(r.id) : P.sel.add(r.id)); draw(); }
  else if (k === 'unsel') { P.sel.clear(); draw(); }
  else if (k === 'tolak') askTolak([...P.sel]);
  else if (k === 'terkirim') askKirim([...P.sel]);
  else if (k === 'dtolak') askTolak([P.detail]);
  else if (k === 'dkirim') askKirim([P.detail]);
  else if (k === 'dotolak') { const by = takeName('p21-aname'); const why = (q('#p21-areason').value || '').trim(); if (!by) return; if (!why) { msg('Alasan tolak wajib diisi', 'err'); return; } const ids = P.modal.ids; if (await doStatus(ids.map(id => ({ id })), 'DITOLAK', why, by)) close(); }
  else if (k === 'kfill') { const s = (q('#p21-kstart').value || '').trim(); const m = /^(.*?)(\d+)$/.exec(s); if (!m) { msg('Nomor awal harus diakhiri angka', 'err'); return; } let n = BigInt(m[2]); P.node.querySelectorAll('[data-p21-nb]').forEach(i => { i.value = m[1] + String(n).padStart(m[2].length, '0'); n++; }); }
  else if (k === 'dokirim') { const by = takeName('p21-kname'); if (!by) return; const items = [...P.node.querySelectorAll('[data-p21-nb]')].map(i => ({ id: i.dataset.p21Nb, no_bukti_potong: i.value.trim() })); if (items.some(x => !x.no_bukti_potong)) { msg('Semua nomor bukti potong wajib diisi', 'err'); return; } if (await doStatus(items, 'TERKIRIM', '', by)) close(); }
  else if (k === 'override') { const by = takeName('p21-dname'); if (!by) return; const mode = q('#p21-omode').value, v = q('#p21-oval').value; if (mode === 'MANUAL' && (v === '' || N(v) < 0)) { msg('Isi nilai PPh 21 MANUAL', 'err'); return; } const j = await apiPost({ action: 'override', by, mode, catatan: q('#p21-onote').value || '', items: [{ id: P.detail, pph21_final: N(v) }] }).catch(er => ({ ok: false, error: er.message })); if (!j.ok) { msg('Gagal: ' + (j.error || ''), 'err'); return; } msg('PPh 21 diperbarui (' + mode + ')', 'ok'); const id = P.detail; await apiGet(); openDetail(id); }
  else if (k === 'print') { const r = P.rows.find(x => x.id === P.detail); if (r) printBupot(r); }
  else if (k === 'cfgsave') { readCfg(); ls.set(LSK.cfg, CFG); msg('Pengaturan disimpan', 'ok'); draw(); }
  else if (k === 'cfgreset') { CFG = JSON.parse(JSON.stringify(DEF)); ls.set(LSK.cfg, CFG); msg('Pengaturan kembali ke default', 'ok'); draw(); }
}
function readCfg() {
  const n = P.node; const m = n.querySelector('input[name="p21-merge"]:checked'); if (m) CFG.merge = m.value;
  n.querySelectorAll('[data-p21-cfg]').forEach(i => { CFG[i.dataset.p21Cfg] = N(i.value); });
  n.querySelectorAll('[data-p21-ptkp]').forEach(i => { CFG.ptkp[i.dataset.p21Ptkp] = N(i.value); });
  n.querySelectorAll('[data-p21-br]').forEach(i => { CFG.brackets[+i.dataset.p21Br][+i.dataset.p21Brk] = N(i.value); });
}
function onChange(e) {
  const t = e.target;
  if (t.id === 'p21-masa') { P.masa = t.value; P.sel.clear(); draw(); return; }
  if (t.dataset.p21F !== undefined) { P.f[t.dataset.p21F] = t.value; P.limit = 300; draw(); return; }
  if (t.dataset.p21Sel !== undefined) { t.checked ? P.sel.add(t.dataset.p21Sel) : P.sel.delete(t.dataset.p21Sel); draw(); return; }
  if (P.imp && ['p21-ipt', 'p21-imasa', 'p21-ikat', 'p21-imode', 'p21-ifile'].includes(t.id)) {
    const I = P.imp; I.note = (q('#p21-inote') || {}).value || '';
    const nm = (q('#p21-iname') || {}).value; if (nm != null && nm.trim()) ls.set(LSK.name, nm.trim());
    if (t.id === 'p21-ipt') I.pt = t.value; if (t.id === 'p21-imasa') I.masa = t.value; if (t.id === 'p21-ikat') I.kat = t.value; if (t.id === 'p21-imode') I.mode = t.value;
    if (t.id === 'p21-ifile') I.file = t.files && t.files[0] || null;
    reparse();
  }
}
let qT = null;
function onInput(e) {
  const t = e.target;
  if (t.id === 'p21-q') { P.q = t.value; clearTimeout(qT); qT = setTimeout(() => { const pos = t.selectionStart; draw(); const n = q('#p21-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } }, 200); }
}

window.pph21Root = () => root();
window.pph21Show = () => { if (!P.loaded && !P.loading) apiGet(); else draw(); };
window.PPH21_TEST = { hitung, parseWorkbook, mergeLines, buildPersons, CFG: () => CFG };
})();
