/* =====================================================================
   FP Ascend · review No PO / No PI / No Faktur Pajak sebelum ditulis ke database live Ascend.
   Sumber: file HTML audit di Google Drive (folder audit) + AP_Purchases di database live.
   API: workflow n8n "FP Review API (dashboard)", dipanggil lewat proxy Coolify (CONFIG.FP_REVIEW_API),
   proxy yang menambahkan header token. Token tidak ada di file ini.
   GET  ?from=YYYY-MM-DD&to=YYYY-MM-DD  -> baris review
   POST {action:'apply', items:[{pi, fp}]} -> tulis FPNo/FPDate/TaxInvoiceType (hanya bila WRITE_ENABLED di n8n)
   ===================================================================== */
(function () {
  const API = () => (window.CONFIG && CONFIG.FP_REVIEW_API) || '/api/fp-review';
  const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = (m, k) => { if (typeof toast === 'function') toast(m, k); else console.log(m); };
  const wibMonth = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
  // Periode terakhir yang dimuat disimpan di browser, supaya saat tab dibuka lagi langsung memuat periode itu.
  const SAVE_KEY = 'fpr.period';
  const saved = (() => { try { const v = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return v && /^\d{4}-\d{2}$/.test(v.m1) && /^\d{4}-\d{2}$/.test(v.m2) ? v : null; } catch (x) { return null; } })();
  const F = { m1: saved ? saved.m1 : wibMonth(), m2: saved ? saved.m2 : wibMonth(), data: null, loading: false, err: '', sel: new Set(), pick: {}, filt: 'SIAP', pt: 'ALL', q: '', cf: {}, sortBy: '', sortDir: 1, results: {}, sending: false, tries: 0, lastPending: -1, timeouts: 0, wait: '', root: null, adv: false, lim: 0, sig: '' };
  // HP: tabel 13 kolom diganti kartu per PI. Batas lebar harus sama dengan @media di CSS bawah dan di index.html.
  const MOB = window.matchMedia('(max-width:760px)');
  const MOB_STEP = 50;

  const DB_ST = {
    KOSONG: ['Siap tulis', 'ok', 'FP di Ascend masih kosong, PO cocok'],
    SUDAH_SAMA: ['Sudah sama', 'mute', 'FP di Ascend sudah sama dengan HTML'],
    FP_TERISI_BEDA: ['FP beda', 'bad', 'FP di Ascend sudah terisi nomor lain'],
    PO_TIDAK_COCOK: ['PO beda', 'bad', 'No PO di Ascend tidak sama dengan HTML'],
    NOT_FOUND: ['PI tidak ada', 'bad', 'No PI tidak ditemukan di AP_Purchases'],
    PI_DOBEL: ['PI dobel', 'bad', 'No PI muncul lebih dari 1 kali di AP_Purchases'],
    DB_BELUM_DIIZINKAN: ['DB belum diizinkan', 'warn', 'Akun SQL n8n belum punya akses ke database PT ini'],
    ERROR_DB: ['Error DB', 'bad', 'Query ke database live gagal'],
    BELUM_DICEK: ['Belum dicek', 'warn', 'Belum ada hasil dari database']
  };
  const HTML_ST = { OK: ['OK', 'ok'], PERLU_CEK: ['Perlu cek', 'warn'], NO_FP: ['Tanpa FP', 'mute'] };
  const FILTERS = [
    ['SIAP', 'Siap tulis', r => r.db_status === 'KOSONG' && fpOf(r)],
    ['CEK', 'Perlu cek (HTML)', r => r.html_status === 'PERLU_CEK'],
    ['UPD', 'Sudah ditulis ke Ascend', r => isUpd(r)],
    ['SAMA', 'Sudah sama (dari awal)', r => r.db_status === 'SUDAH_SAMA' && !isUpd(r)],
    ['BEDA', 'FP / PO beda', r => ['FP_TERISI_BEDA', 'PO_TIDAK_COCOK', 'PI_DOBEL', 'NOT_FOUND'].includes(r.db_status)],
    ['NOFP', 'Tanpa FP', r => r.html_status === 'NO_FP'],
    ['IZIN', 'DB belum diizinkan', r => r.db_status === 'DB_BELUM_DIIZINKAN'],
    ['ALL', 'Semua', () => true]
  ];

  const key = r => r.pt + '|' + r.pi;
  function fpOf(r) { return F.pick[key(r)] || r.fp || ''; }
  function dateOf(r) { const f = fpOf(r); return f === r.fp ? (r.fp_date || '') : ((F.data && F.data.cand_dates || {})[f] || ''); }
  // Ditulis lewat halaman ini: tercatat di CO_ChangesLog (UPDATE_FP), atau barusan berhasil dikirim.
  function isUpd(r) { const x = F.results[key(r)]; return !!(r.db_upd_at || (x && x.status === 'UPDATED')); }
  function canSend(r) { return r.pi && r.db_status === 'KOSONG' && /^\d{17}$/.test(fpOf(r)) && !!dateOf(r) && !F.results[key(r)]; }
  function rows() { return (F.data && F.data.rows) || []; }
  // Kolom tabel: [id, judul, nilai untuk filter/sort, jenis filter ('sel' = pilihan, selain itu teks)]
  function hasilOf(r) { const x = F.results[key(r)]; return x ? x.status : (r.db_upd_at ? 'UPDATED' : ''); }
  const COLS = [
    ['pt', 'PT', r => r.pt || '', 'sel'],
    ['po', 'No PO (HTML)', r => (r.po_all || []).join(', ')],
    ['dbpo', 'No PO (DB live)', r => r.db_po || ''],
    ['pi', 'No PI', r => r.pi || ''],
    ['fp', 'No FP (HTML)', r => fpOf(r)],
    ['tgl', 'Tgl FP', r => dateOf(r)],
    ['dbfp', 'FP di DB live', r => (r.db_fp || '') + (r.db_fp_date ? ' ' + r.db_fp_date : '')],
    ['html', 'HTML', r => (HTML_ST[r.html_status] || [r.html_status || ''])[0], 'sel'],
    ['db', 'DB live', r => (DB_ST[r.db_status] || [r.db_status || ''])[0], 'sel'],
    ['note', 'Catatan', r => r.note || ''],
    ['file', 'File', r => (r.files || []).join(' ')],
    ['hasil', 'Hasil', r => { const h = hasilOf(r); return h ? h + (r.db_upd_at && !F.results[key(r)] ? ' ' + r.db_upd_at : '') : ''; }, 'sel']
  ];
  const colVal = (c, r) => String(c[2](r) || '');
  function colMatch(c, r) {
    const want = F.cf[c[0]]; if (!want) return true;
    if (c[3] === 'sel') return want === '(kosong)' ? !colVal(c, r) : (c[0] === 'hasil' ? hasilOf(r) : colVal(c, r)) === want;
    return colVal(c, r).toUpperCase().includes(want.trim().toUpperCase());
  }
  function view() {
    const f = (FILTERS.find(x => x[0] === F.filt) || FILTERS[FILTERS.length - 1])[2];
    const q = F.q.trim().toUpperCase();
    return rows().filter(r => (F.pt === 'ALL' || r.pt === F.pt) && f(r) &&
      (!q || [r.pi, r.po, r.db_po, r.fp, fpOf(r), (r.files || []).join(' ')].join(' ').toUpperCase().includes(q)) &&
      COLS.every(c => colMatch(c, r)))
      .sort((a, b) => {
        const c = F.sortBy && COLS.find(x => x[0] === F.sortBy);
        if (c) {
          const x = colVal(c, a), y = colVal(c, b);
          if (x !== y) { if (!x) return 1; if (!y) return -1; return F.sortDir * x.localeCompare(y, 'id', { numeric: true }); }
        }
        return (a.pt + a.po + a.pi).localeCompare(b.pt + b.po + b.pi);
      });
  }
  function range() {
    const [y, m] = F.m2.split('-').map(Number);
    const to = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    return { from: `${F.m1}-01`, to };
  }

  async function load(force) {
    if (F.loading) return;
    F.loading = true; F.err = ''; F.wait = ''; if (force) { F.tries = 0; F.lastPending = -1; F.timeouts = 0; } paint();
    try {
      const { from, to } = range();
      const res = await fetch(`${API()}?from=${from}&to=${to}`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      // 524/504/502 = batas waktu proxy (Cloudflare ~100 dtk). n8n tetap jalan di belakang dan menyimpan cache,
      // jadi tunggu sebentar lalu coba lagi (maks 8 kali berturut-turut).
      if ([502, 504, 524].includes(res.status) && F.timeouts < 8) {
        F.timeouts++; F.loading = false; F.wait = `Server butuh waktu lama (HTTP ${res.status}), coba lagi otomatis dalam 60 detik (${F.timeouts}/8)…`; paint();
        setTimeout(() => load(false), 60000); return;
      }
      const txt = await res.text();
      if (!txt.trim()) throw new Error(`n8n tidak mengirim jawaban (HTTP ${res.status}). Biasanya workflow error di tengah jalan, misalnya login Google Drive di n8n putus. Cek eksekusi Error terbaru di n8n.`);
      let j; try { j = JSON.parse(txt); } catch (x) { throw new Error(`HTTP ${res.status}: ${txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)}`); }
      if (!res.ok || !j.ok) throw new Error(j.error || `HTTP ${res.status}`);
      F.data = j; F.timeouts = 0;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ m1: F.m1, m2: F.m2 })); } catch (x) { /* abaikan */ }
      // buang pilihan yang tidak ada lagi
      const keys = new Set(rows().map(key)); [...F.sel].forEach(k => { if (!keys.has(k)) F.sel.delete(k); });
      // lanjut otomatis selama jumlah file yang belum diproses masih turun
      F.lastPending = j.pending;
      // file baru diunduh & dibaca oleh n8n di latar belakang (Jadwal), halaman cukup memuat ulang tiap 60 detik
      if (j.pending > 0 && F.tries < 160) { F.tries++; F.loading = false; F.wait = `${j.pending} file masih diproses n8n di latar belakang. Proses tetap jalan walau halaman ditutup; data di sini dimuat ulang otomatis tiap 3 menit.`; paint(); setTimeout(() => load(false), 180000); return; }
    } catch (x) { F.err = String(x.message || x); }
    F.loading = false; paint();
  }

  async function send() {
    const pick = rows().filter(r => F.sel.has(key(r)) && canSend(r));
    if (!pick.length) { say('Belum ada baris yang dicentang.', 'err'); return; }
    if (!F.data.write_enabled) { say('Tulis ke database live belum diaktifkan di n8n (WRITE_ENABLED=false).', 'err'); return; }
    const sample = pick.slice(0, 5).map(r => `${r.pi} -> ${fpOf(r)}`).join('\n');
    if (!confirm(`Tulis ${pick.length} No FP ke database live Ascend?\n\n${sample}${pick.length > 5 ? '\n…' : ''}\n\nFPNo, FPDate dan TaxInvoiceType akan diisi, dan tiap perubahan dicatat di CO_ChangesLog.`)) return;
    F.sending = true; paint();
    try {
      // Kirim per 50 baris (batas n8n MAX_APPLY dan batas ukuran request di proxy). Tiap kiriman satu transaksi sendiri.
      const user = (window.S && S.user) || 'Tim Tax';
      const post = async body => {
        const res = await fetch(API(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const txt = await res.text();
        let j; try { j = JSON.parse(txt); } catch (x) { throw new Error(`HTTP ${res.status}: ${txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)}`); }
        return { res, j };
      };
      const asItems = list => list.map(r => ({ pi: r.pi, fp: fpOf(r) }));
      // Lebih dari 50 baris: kirim ke server sekaligus (per 500). n8n langsung menjawab "diterima" lalu menulis
      // sendiri di server, jadi halaman / HP boleh ditutup. Kalau n8n belum mendukung, pakai cara lama per 50.
      let bgOk = false;
      if (pick.length > 50) {
        const B = 500; let queued = 0;
        try {
          for (let i = 0; i < pick.length; i += B) {
            const part = pick.slice(i, i + B);
            say(`Mengirim ${Math.min(i + B, pick.length)} dari ${pick.length} baris ke server…`, 'ok');
            const { res, j } = await post({ action: 'apply', bg: true, user, items: asItems(part) });
            if (!res.ok || !j.background) { if (i === 0) break; throw new Error((j && j.error) || `HTTP ${res.status}`); }
            for (const r of part) F.results[key(r)] = { pi: r.pi, status: 'DIPROSES', reason: 'Sedang ditulis di server. Klik Muat beberapa menit lagi.' };
            queued += j.queued || part.length; bgOk = true; paint();
          }
        } catch (x) { if (!bgOk) throw x; throw new Error(`${x.message || x} (${queued} baris sebelumnya sudah diterima server)`); }
        if (bgOk) {
          F.sel.clear();
          say(`${queued} baris diterima server dan sedang ditulis ke Ascend. Halaman / HP boleh ditutup. Klik Muat 5-10 menit lagi, lalu cek tab "Sudah ditulis ke Ascend".`, 'ok');
        }
      }
      if (!bgOk) {
        // Kirim per 50 baris (batas n8n MAX_APPLY dan batas ukuran request di proxy). Tiap kiriman satu transaksi sendiri.
        const N = 50;
        let updated = 0, done = 0, hadErr = false;
        for (let i = 0; i < pick.length; i += N) {
          const part = pick.slice(i, i + N);
          say(`Mengirim ${Math.min(i + N, pick.length)} dari ${pick.length} baris…`, 'ok');
          let res, j;
          try { ({ res, j } = await post({ action: 'apply', user, items: asItems(part) })); } catch (x) { throw new Error((x.message || x) + (done ? ` (${updated} baris sebelumnya sudah tertulis)` : '')); }
          if (!res.ok || j.ok === false && !j.results) throw new Error((j.error || `HTTP ${res.status}`) + (done ? ` (${updated} baris sebelumnya sudah tertulis)` : ''));
          for (const x of j.results || []) { const r = rows().find(y => y.pi === x.pi); if (r) { F.results[key(r)] = x; F.sel.delete(key(r)); } }
          updated += j.updated || 0; done += part.length;
          if ((j.errors || []).length) hadErr = true;
          paint();
        }
        F.sel.clear();
        say(`${updated} dari ${pick.length} baris ditulis ke Ascend.` + (hadErr ? ' Ada error, cek kolom hasil.' : ''), updated ? 'ok' : 'err');
      }
    } catch (x) { say('Gagal kirim: ' + (x.message || x), 'err'); }
    F.sending = false; paint();
  }

  function badge(map, k, title) { const v = map[k] || [k || '-', 'mute']; return `<span class="fr-b ${v[1]}" title="${e(title || v[2] || '')}">${e(v[0])}</span>`; }
  function fileLinks(r) {
    return (r.fileIds || []).map((id, i) => `<a href="https://drive.google.com/file/d/${encodeURIComponent(id)}/view" target="_blank" rel="noopener" title="${e((r.files || [])[i] || '')}">HTML${(r.fileIds.length > 1) ? ' ' + (i + 1) : ''} ↗</a>`).join(' ');
  }
  function fpCell(r) {
    const c = r.candidates || [];
    if (r.html_status === 'PERLU_CEK' && c.length > 1 && r.db_status === 'KOSONG') {
      const cur = fpOf(r);
      return `<select class="fr-pick" data-fk="${e(key(r))}"><option value="">Pilih FP…</option>${c.map(f => `<option value="${e(f)}" ${f === cur ? 'selected' : ''}>${e(f)}</option>`).join('')}</select>`;
    }
    return `<b class="mono">${e(fpOf(r) || '-')}</b>`;
  }
  function poCell(r) {
    const db = String(r.db_po || '');
    const hit = (r.po_all || []).some(q => db.includes(q));
    return `<td class="mono">${e((r.po_all || []).join(', ') || '-')}</td><td class="mono ${db && !hit ? 'fr-red' : ''}">${e(db || '-')}</td>`;
  }

  function hasilCell(r) {
    const res = F.results[key(r)];
    if (res) return `<span class="fr-b ${res.status === 'UPDATED' ? 'ok' : res.status === 'DIPROSES' ? 'warn' : 'bad'}" title="${e(res.reason || '')}">${e(res.status)}</span>`;
    return r.db_upd_at ? `<span class="fr-b ok" title="Ditulis ke Ascend lewat halaman ini (CO_ChangesLog)">UPDATED</span><br><small>${e(r.db_upd_at)}</small>` : '';
  }
  function colFilter(c) {
    const v = F.cf[c[0]] || '';
    if (c[3] === 'sel') {
      const opts = [...new Set(rows().map(r => c[0] === 'hasil' ? hasilOf(r) : colVal(c, r)))].map(x => x || '(kosong)').sort();
      return `<select data-fcol="${c[0]}" aria-label="Filter ${c[1]}"><option value="">Semua</option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${e(o)}</option>`).join('')}</select>`;
    }
    return `<input type="search" data-fcol="${c[0]}" value="${e(v)}" placeholder="Filter…" aria-label="Filter ${c[1]}">`;
  }

  // ---- Tampilan HP ----
  function cardHtml(r) {
    const k = key(r), res = F.results[k], db = String(r.db_po || ''), po = r.po_all || [];
    const poBeda = db && !po.some(q => db.includes(q));
    const hasil = hasilCell(r), links = fileLinks(r);
    const line = (l, v) => `<div class="fr-kv"><span>${l}</span><div>${v}</div></div>`;
    return `<article class="fr-c ${F.sel.has(k) ? 'sel' : ''}">
      <label class="fr-ch"><input type="checkbox" data-frk="${e(k)}" ${F.sel.has(k) ? 'checked' : ''} ${canSend(r) ? '' : 'disabled'}><b class="mono">${e(r.pi || 'Tanpa No PI')}</b><em>${e(r.pt)}</em></label>
      ${line('No FP', fpCell(r) + (dateOf(r) ? ` <small>${e(dateOf(r))}</small>` : ''))}
      ${line('No PO', `<span class="mono">${e(po.join(', ') || '-')}</span>`)}
      ${poBeda ? line('PO di DB', `<span class="mono fr-red">${e(db)}</span>`) : ''}
      ${r.db_fp ? line('FP di DB', `<span class="mono">${e(r.db_fp)}</span>${r.db_fp_date ? ` <small>${e(r.db_fp_date)}</small>` : ''}`) : ''}
      ${r.note ? line('Catatan', e(r.note)) : ''}
      ${hasil ? line('Hasil', hasil + (res && res.reason ? `<br><small>${e(res.reason)}</small>` : '')) : ''}
      <div class="fr-cf">${badge(DB_ST, r.db_status)}${r.html_status !== 'OK' ? badge(HTML_ST, r.html_status, r.note) : ''}<span class="fr-lk">${links}</span></div>
    </article>`;
  }
  function mobileList(V, sendable, allOn) {
    const nf = Object.values(F.cf).filter(Boolean).length;
    const shown = V.slice(0, F.lim);
    return `<details class="fr-adv" ${F.adv ? 'open' : ''}><summary>Filter dan urutkan${nf ? ` (${nf} filter aktif)` : ''}</summary>
      <div class="fr-advg">
        <label>Urutkan<select id="fr-sort"><option value="">PT, lalu No PO</option>${COLS.map(c => `<option value="${c[0]}" ${F.sortBy === c[0] ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></label>
        <label>Arah<select id="fr-dir" ${F.sortBy ? '' : 'disabled'}><option value="1">Naik</option><option value="-1" ${F.sortDir < 0 ? 'selected' : ''}>Turun</option></select></label>
        ${COLS.map(c => `<label>${c[1]}${colFilter(c)}</label>`).join('')}
      </div>${nf ? '<button class="btn" data-fr="cfclr">Hapus semua filter kolom</button>' : ''}</details>
    ${sendable.length ? `<label class="fr-allm"><input type="checkbox" id="fr-all" ${allOn ? 'checked' : ''}>Centang semua yang siap tulis (${sendable.length})</label>` : ''}
    <div class="fr-list">${shown.map(cardHtml).join('') || `<p class="empty">${F.loading ? 'Memuat…' : 'Tidak ada baris untuk filter ini.'}</p>`}</div>
    ${V.length ? `<p class="fr-count">Menampilkan ${shown.length} dari ${V.length} baris</p>` : ''}
    ${V.length > shown.length ? '<button class="btn fr-more" data-fr="lebih">Tampilkan lebih banyak</button>' : ''}`;
  }

  function stats() {
    const R = rows(); const c = {};
    for (const [k, , f] of FILTERS) c[k] = R.filter(f).length;
    return c;
  }

  function paint() {
    if (!F.root) return;
    const d = F.data, V = view(), c = stats();
    const pts = [...new Set(rows().map(r => r.pt))].sort();
    const selN = rows().filter(r => F.sel.has(key(r)) && canSend(r)).length;
    const sendable = V.filter(canSend);
    const mob = MOB.matches;
    // Filter / urutan berubah: mulai dari atas. Selain itu posisi gulir tabel dipertahankan saat digambar ulang.
    const sig = JSON.stringify([F.filt, F.pt, F.q, F.cf, F.sortBy, F.sortDir, F.m1, F.m2]), same = sig === F.sig;
    if (!same || !F.lim) { F.sig = sig; F.lim = MOB_STEP; }
    const tw = F.root.querySelector('.tablewrap'), sx = tw ? tw.scrollLeft : 0, sy = tw && same ? tw.scrollTop : 0;
    const allOn = sendable.length && sendable.every(r => F.sel.has(key(r)));
    const dbs = d ? Object.entries(d.dbs || {}).map(([p, db]) => mob ? p : `${p}=${db}`).join(', ') : '';
    const info = !d ? (F.loading ? 'Memuat data dari Drive dan database live…' : F.err ? '' : 'Pilih periode file di kanan atas, lalu klik <b>Muat</b>.')
      : `${d.files} file HTML · ${rows().length} PI · dimuat ${e(new Date(d.generated_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }))}` +
        (d.pending ? (F.loading ? ` · <b class="fr-warn">${d.pending} file belum diproses, memuat putaran ${F.tries + 1}…</b>` : ` · <b class="fr-warn">${d.pending} file belum diproses, angka belum lengkap.</b> <button class="btn sm" data-fr="more">Lanjutkan muat</button>`) : '') +
        ` · database dicek: <b>${e(dbs || '-')}</b>`;
    F.root.innerHTML = `
<div class="card fr-card">
  <div class="head2 fr-head" style="padding:14px 16px 6px"><h3>FP Ascend · Review No FP dari HTML audit</h3>
    <label class="small">File diupload dari <input type="month" id="fr-m1" value="${e(F.m1)}"></label>
    <label class="small">sampai <input type="month" id="fr-m2" value="${e(F.m2)}"></label>
    <button class="btn" data-fr="csv" ${rows().length ? '' : 'disabled'}>Unduh CSV</button>
    <button class="btn dark" data-fr="reload" ${F.loading ? 'disabled' : ''}>${F.loading ? 'Memuat…' : '↻ Muat'}</button>
  </div>
  <div class="fr-info">${info}${F.wait ? `<div class="warnbar">${e(F.wait)}</div>` : ''}${F.err ? `<div class="warnbar bad">Gagal memuat: ${e(F.err)}</div>` : ''}
    ${d && !d.write_enabled ? `<div class="warnbar">Mode baca saja: tulis ke database live masih dikunci di n8n (WRITE_ENABLED=false). Baris bisa direview, tombol kirim belum aktif.</div>` : ''}
    ${d && (d.db_errors || []).length ? `<div class="warnbar bad">Error database: ${e(d.db_errors.join('; '))}</div>` : ''}
  </div>
  <div class="fr-tools">
    ${FILTERS.map(([k, l]) => `<button class="tab ${F.filt === k ? 'on' : ''}" data-frf="${k}" aria-pressed="${F.filt === k}">${l} <span>${c[k] || 0}</span></button>`).join('')}
    <select id="fr-pt"><option value="ALL">Semua PT</option>${pts.map(p => `<option ${p === F.pt ? 'selected' : ''}>${e(p)}</option>`).join('')}</select>
    <input type="search" id="fr-q" aria-label="Cari PI, PO, FP, atau file" placeholder="Cari PI / PO / FP / file" value="${e(F.q)}">
  </div>
  <div class="selbar">
    <span class="fr-seln"><b>${selN}</b> baris dicentang</span>
    <button class="btn dark" data-fr="send" ${!selN || F.sending || !(d && d.write_enabled) ? 'disabled' : ''}>${F.sending ? 'Mengirim…' : 'Kirim ke Ascend'}</button>
    <button class="btn" data-fr="clr" ${selN ? '' : 'disabled'}>Kosongkan</button>
    <span class="small fr-hint">Yang bisa dicentang: status DB <b>Siap tulis</b> dan No FP + tanggal FP jelas. Baris <b>Perlu cek</b> dibuka dulu file HTML-nya.</span>
  </div>
  ${mob ? mobileList(V, sendable, allOn) : `<div class="tablewrap" style="padding:0 14px 14px">
  <table class="fr-t"><thead><tr>
    <th><input type="checkbox" id="fr-all" ${allOn ? 'checked' : ''} ${sendable.length ? '' : 'disabled'} title="Centang semua yang siap tulis di tampilan ini"></th>
    ${COLS.map(c => `<th class="fr-sort" data-frs="${c[0]}" title="Klik untuk urutkan">${c[1]}<span class="fr-arr">${F.sortBy === c[0] ? (F.sortDir > 0 ? ' ▲' : ' ▼') : ' ↕'}</span></th>`).join('')}
  </tr><tr class="fr-frow"><th>${Object.values(F.cf).some(Boolean) ? '<button class="btn sm" data-fr="cfclr" title="Hapus semua filter kolom">✕</button>' : ''}</th>
    ${COLS.map(c => `<th>${colFilter(c)}</th>`).join('')}
  </tr></thead><tbody>
  ${V.length ? V.slice(0, 600).map(r => {
    const k = key(r), ok = canSend(r);
    return `<tr class="${F.sel.has(k) ? 'sel' : ''}">
      <td><input type="checkbox" data-frk="${e(k)}" ${F.sel.has(k) ? 'checked' : ''} ${ok ? '' : 'disabled'}></td>
      <td>${e(r.pt)}</td>${poCell(r)}<td class="mono">${e(r.pi || '-')}</td><td>${fpCell(r)}</td>
      <td>${e(dateOf(r) || '-')}</td>
      <td class="mono">${e(r.db_fp || '')}${r.db_fp_date ? `<br><small>${e(r.db_fp_date)}</small>` : ''}</td>
      <td>${badge(HTML_ST, r.html_status, r.note)}</td><td>${badge(DB_ST, r.db_status)}</td>
      <td class="wrapc small">${e(r.note || '')}</td>
      <td>${fileLinks(r)}</td>
      <td>${hasilCell(r)}</td>
    </tr>`;
  }).join('') : `<tr><td colspan="13" class="empty">${F.loading ? 'Memuat…' : 'Tidak ada baris untuk filter ini.'}</td></tr>`}
  </tbody></table>${V.length > 600 ? `<p class="small">Menampilkan 600 dari ${V.length} baris. Pakai filter / cari.</p>` : ''}</div>`}
</div>`;
    const nw = F.root.querySelector('.tablewrap'); if (nw) { nw.scrollLeft = sx; nw.scrollTop = sy; }
  }

  function csv() {
    const H = ['PT', 'No PO (HTML)', 'No PO (DB live)', 'No PI', 'No FP (HTML)', 'Tgl FP', 'FP di DB live', 'Status HTML', 'Status DB', 'Catatan', 'Kandidat FP', 'File', 'Ditulis ke Ascend'];
    const L = [H].concat(rows().map(r => [r.pt, (r.po_all || []).join(' | '), r.db_po || '', r.pi, fpOf(r), dateOf(r), r.db_fp || '', r.html_status, r.db_status, r.note || '', (r.candidates || []).join(' | '), (r.files || []).join(' | '), r.db_upd_at || (isUpd(r) ? 'ya' : '')]));
    const txt = L.map(l => l.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/csv' }));
    a.download = `fp-ascend-${F.m1}_${F.m2}.csv`; a.click();
  }
  function onClick(ev) {
    const t = ev.target;
    const b = t.closest('[data-fr]');
    if (b) { const a = b.dataset.fr; if (a === 'reload' || a === 'more') load(true); else if (a === 'csv') csv(); else if (a === 'send') send(); else if (a === 'clr') { F.sel.clear(); paint(); } else if (a === 'cfclr') { F.cf = {}; paint(); } else if (a === 'lebih') { F.lim += MOB_STEP; paint(); } return; }
    // Klik judul kolom: urut naik -> turun -> kembali ke urutan awal
    const s = t.closest('[data-frs]');
    if (s) { const k = s.dataset.frs; if (F.sortBy !== k) { F.sortBy = k; F.sortDir = 1; } else if (F.sortDir > 0) F.sortDir = -1; else F.sortBy = ''; paint(); return; }
    const f = t.closest('[data-frf]'); if (f) { F.filt = f.dataset.frf; paint(); }
  }
  function onChange(ev) {
    const t = ev.target;
    if (t.id === 'fr-m1' || t.id === 'fr-m2') {
      if (!/^\d{4}-\d{2}$/.test(t.value)) return;
      if (t.id === 'fr-m1') F.m1 = t.value; else F.m2 = t.value;
      if (F.m1 > F.m2) { if (t.id === 'fr-m1') F.m2 = F.m1; else F.m1 = F.m2; }
      F.data = null; F.sel.clear(); F.pick = {}; F.results = {}; paint();
      return;
    }
    if (t.id === 'fr-sort') { F.sortBy = t.value; F.sortDir = 1; paint(); return; }
    if (t.id === 'fr-dir') { F.sortDir = +t.value; paint(); return; }
    if (t.id === 'fr-pt') { F.pt = t.value; paint(); return; }
    if (t.tagName === 'SELECT' && t.dataset.fcol) { F.cf[t.dataset.fcol] = t.value; paint(); return; }
    if (t.id === 'fr-all') { view().filter(canSend).forEach(r => t.checked ? F.sel.add(key(r)) : F.sel.delete(key(r))); paint(); return; }
    if (t.dataset.frk) { t.checked ? F.sel.add(t.dataset.frk) : F.sel.delete(t.dataset.frk); paint(); return; }
    if (t.dataset.fk) { if (t.value) F.pick[t.dataset.fk] = t.value; else { delete F.pick[t.dataset.fk]; F.sel.delete(t.dataset.fk); } paint(); }
  }
  function onInput(ev) {
    const t = ev.target;
    let sel;
    if (t.id === 'fr-q') { F.q = t.value; sel = '#fr-q'; }
    else if (t.tagName === 'INPUT' && t.dataset.fcol) { F.cf[t.dataset.fcol] = t.value; sel = `input[data-fcol="${t.dataset.fcol}"]`; }
    else return;
    const pos = t.selectionStart; paint();
    const n = F.root.querySelector(sel); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
  }

  const CSS = `.fr-card .small{font-size:10.5px;color:var(--muted)}
.fr-info{padding:0 16px 8px;font-size:11.5px;color:var(--plum2)}.fr-info .warnbar{margin:8px 0 0}
.fr-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:0 14px 10px}.fr-tools input[type=search]{min-width:220px;margin-left:auto}.fr-hint{margin-left:auto}
.fr-t .mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px}.fr-t td a{color:var(--plum);font-weight:600;text-decoration:none;white-space:nowrap}
.fr-b{display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:600;white-space:nowrap}
.fr-b.ok{background:#dff3e7;color:var(--ok)}.fr-b.warn{background:#fff3d1;color:var(--warn)}.fr-b.bad{background:#fde3df;color:var(--bad)}.fr-b.mute{background:#eee8ee;color:var(--muted)}
.fr-red{color:var(--bad);font-weight:600}.fr-warn{color:var(--warn)}.fr-pick{max-width:190px;font-family:ui-monospace,Menlo,Consolas,monospace}
.fr-t th.fr-sort{cursor:pointer;user-select:none;white-space:nowrap}.fr-t th.fr-sort:hover{color:var(--plum)}.fr-arr{opacity:.55;font-size:10px}
.fr-frow th{padding-top:0;font-weight:400}.fr-frow input,.fr-frow select{width:100%;min-width:70px;font:inherit;font-size:10.5px;padding:3px 6px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--plum)}
input[type=month]{font:inherit;font-size:11.5px;color:var(--plum);border:1px solid var(--line);background:#fff;border-radius:10px;padding:5px 8px}
@media(max-width:760px){
.fr{padding-bottom:calc(84px + env(safe-area-inset-bottom))}
.fr input:not([type=checkbox]),.fr select{font-size:16px;min-height:44px;width:100%;min-width:0;max-width:none;margin:0}
.fr .btn{min-height:44px;font-size:13px}
.fr input[type=checkbox]{width:22px;height:22px;flex:none;margin:0;accent-color:var(--plum)}
.fr-head{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.fr-head h3{grid-column:1/-1;font-size:16px}
.fr-card .fr-head .small{display:flex;flex-direction:column;gap:4px;font-size:12px}
.fr input[type=month]{-webkit-appearance:none;appearance:none}
.fr-info{font-size:12.5px;line-height:1.5}.fr-info .warnbar{font-size:12.5px;overflow-wrap:anywhere}
.fr-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.fr-tools .tab{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:44px;border-radius:12px;text-align:left;font-size:12.5px;line-height:1.25;padding:6px 10px}
.fr-tools .tab span{margin:0;font-size:12px}
.fr-tools input[type=search],#fr-pt{grid-column:1/-1}
.fr .selbar{position:fixed;left:0;right:0;bottom:0;z-index:40;margin:0;border-width:1px 0 0;border-radius:16px 16px 0 0;padding:10px 14px calc(10px + env(safe-area-inset-bottom));flex-wrap:nowrap;box-shadow:0 -6px 20px rgba(90,48,90,.16)}
.fr-seln{margin-right:auto;font-size:12.5px;line-height:1.25}.fr-seln b{font-size:16px}
.fr .selbar .btn{white-space:nowrap}.fr-hint{display:none}
.fr-adv{margin:0 14px 10px;border:1px solid var(--line);border-radius:12px;padding:0 12px}
.fr-adv summary{padding:12px 0;font-size:13px;font-weight:600;color:var(--plum);cursor:pointer}
.fr-advg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;padding-bottom:12px}
.fr-advg label{font-size:12px;color:var(--plum2)}.fr-adv .btn{width:100%;margin-bottom:12px}
.fr-allm{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 26px;font-size:13px;font-weight:600;color:var(--plum)}
.fr-list{display:grid;gap:10px;padding:0 14px}
.fr-c{background:#fff;border:1px solid var(--line);border-radius:14px;padding:0 12px 12px;font-size:13px;min-width:0}
.fr-c.sel{background:#fbf3ff;border-color:var(--plum2)}
.fr-ch{display:flex;align-items:center;gap:12px;min-height:48px}.fr-ch b{flex:1;min-width:0;overflow-wrap:anywhere;font-size:14px;color:var(--plum)}.fr-ch em{font-style:normal;font-size:12px;font-weight:600;color:var(--plum2)}
.fr-c .mono{font-family:ui-monospace,Menlo,Consolas,monospace}
.fr-kv{display:grid;grid-template-columns:64px minmax(0,1fr);gap:10px;padding:3px 0;line-height:1.45}.fr-kv>span{font-size:12px;color:var(--muted)}.fr-kv>div{overflow-wrap:anywhere}.fr-kv small{font-size:12px;color:var(--muted);white-space:nowrap}.fr-kv br+small{white-space:normal}
.fr-cf{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:6px}.fr-cf .fr-b{font-size:12px}
.fr-lk{margin-left:auto;display:flex;flex-wrap:wrap;gap:4px 14px}.fr-lk a{color:var(--plum);font-weight:600;font-size:13px;padding:10px 0;text-decoration:none}
.fr-count{text-align:center;font-size:12px;color:var(--muted);margin:12px 14px}.fr-more{display:block;width:calc(100% - 28px);margin:0 14px 14px}
}`;

  window.fprRoot = function () {
    if (!F.root) {
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      F.root = document.createElement('div'); F.root.className = 'fr';
      F.root.addEventListener('click', onClick); F.root.addEventListener('change', onChange); F.root.addEventListener('input', onInput);
      F.root.addEventListener('toggle', ev => { if (ev.target.classList.contains('fr-adv')) F.adv = ev.target.open; }, true);
      MOB.addEventListener('change', paint);
    }
    return F.root;
  };
  // Halaman utama memanggil ini tiap data PPN disegarkan. Jangan gambar ulang tanpa perlu, supaya pilihan yang
  // sedang dibuka di HP tidak tertutup sendiri. Semua perubahan di F sudah memanggil paint() sendiri.
  // Belum pernah memuat: tunggu user pilih periode lalu klik Muat. Sudah pernah: langsung muat periode terakhir.
  window.fprShow = function () { if (saved && !F.data && !F.loading && !F.err) load(true); else if (!F.root.firstChild) paint(); };
  window.FPR = F;
})();
