// ==================== PASTRY & CAKE DISPLAY TRACKER + ALERT SETTINGS ====================
if (typeof SUB_CATEGORIES !== 'undefined' && Array.isArray(SUB_CATEGORIES)) {
  if (!SUB_CATEGORIES.includes('Pastry & Bakery')) {
    SUB_CATEGORIES.push('Pastry & Bakery');
  }
}

STATE.pastryDisplay = STATE.pastryDisplay || JSON.parse(localStorage.getItem('bvg_intel_pastry_cache') || '[]');
STATE.serverSettings = STATE.serverSettings || JSON.parse(localStorage.getItem('bvg_intel_settings_cache') || '{}');
STATE.pastryStatusFilter = STATE.pastryStatusFilter || 'ALL';

const _escJsPst = typeof escAttrJs === 'function'
  ? escAttrJs
  : (str) => escHtml(String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));

const PASTRY_TAB_ALIASES = ['pastry', 'pastry_display', 'display', 'cake'];

function isPastryTabActive(tabName) {
  return PASTRY_TAB_ALIASES.includes(String(tabName || STATE.activeTab || '').toLowerCase());
}

// Tangkap otomatis data pastryDisplay & settings dari GAS tanpa memutus ketikan di tab lain
(function interceptGasSync() {
  if (window._pastryFetchHooked) return;
  window._pastryFetchHooked = true;
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await origFetch.apply(this, args);
    try {
      const url = String(args[0] || '');
      const opts = args[1] || {};
      if ((!opts.method || opts.method.toUpperCase() === 'GET') && url.includes('script.google.com')) {
        res.clone().json().then(data => {
          if (data && data.status === 'ok') {
            STATE.pastryDisplay = Array.isArray(data.pastryDisplay) ? data.pastryDisplay : (STATE.pastryDisplay || []);
            STATE.serverSettings = data.settings || STATE.serverSettings || {};
            localStorage.setItem('bvg_intel_pastry_cache', JSON.stringify(STATE.pastryDisplay));
            localStorage.setItem('bvg_intel_settings_cache', JSON.stringify(STATE.serverSettings));

            const host = document.getElementById('homePastrySection');
            if (host) {
              const tmp = document.createElement('div');
              tmp.innerHTML = buildHomePastrySectionHtml();
              host.replaceWith(tmp.firstElementChild);
            }
            if (isPastryTabActive() && typeof renderCurrentTab === 'function') {
              renderCurrentTab();
            }
          }
        }).catch(() => {});
      }
    } catch (e) {}
    return res;
  };
})();

function parseWibLocal(str) {
  if (!str) return null;
  const s = String(str).trim().replace('T', ' ');
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) {
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  return new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4] || 0),
    Number(m[5] || 0),
    Number(m[6] || 0)
  );
}

function getNowWibInputStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function evaluatePastryBatch(batch) {
  const now = Date.now();
  const startDt = parseWibLocal(batch.startedAt);
  const expDt = parseWibLocal(batch.expiresAt);
  const yelDt = parseWibLocal(batch.yellowAt);

  const expMs = expDt ? expDt.getTime() : now + 86400000;
  const yelMs = yelDt ? yelDt.getTime() : expMs;
  const startMs = startDt ? startDt.getTime() : (expMs - 86400000);

  const totalSpan = Math.max(1, expMs - startMs);
  const elapsed = Math.max(0, Math.min(totalSpan, now - startMs));
  const lifePct = Math.max(5, Math.min(100, Math.round(((totalSpan - elapsed) / totalSpan) * 100)));

  const diffMs = expMs - now;
  const absHours = Math.max(1, Math.round(Math.abs(diffMs) / 3600000));
  const absDays = Math.floor(absHours / 24);
  const remHours = absHours % 24;
  const timeText = absDays > 0 ? `${absDays} hr ${remHours} jam` : `${absHours} jam`;

  if (now >= expMs) {
    return {
      level: 'RED',
      priority: 1,
      lifePct: 100,
      barClass: 'bg-rose-600',
      badge: '🔴 EXPIRED • WAJIB TARIK',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
      cardClass: 'bg-rose-50/75 border-rose-300',
      hintText: `Lewat batas ${timeText} lalu (${batch.expiresAt}). Segera cek fisik & tarik ke Waste!`
    };
  }
  if (now >= yelMs) {
    return {
      level: 'YELLOW',
      priority: 2,
      lifePct,
      barClass: 'bg-amber-500',
      badge: '🟡 PROMO B1G1',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
      cardClass: 'bg-amber-50/70 border-amber-300',
      hintText: `Sisa ±${timeText} sebelum expired (${batch.expiresAt}). Tawarkan promo Buy 1 Get 1 hari ini!`
    };
  }
  return {
    level: 'GREEN',
    priority: 3,
    lifePct,
    barClass: 'bg-emerald-500',
    badge: '🟢 FRESH DISPLAY',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    cardClass: 'bg-white border-stone-200/90',
    hintText: `Aman • Sisa waktu ±${timeText} (Batas: ${batch.expiresAt})`
  };
}

function getPastryItemsMaster() {
  return (STATE.ingredients || []).filter(ing => {
    const cat = String(ing.subCategory || '').toLowerCase();
    return cat.includes('pastry') || cat.includes('bakery') || Number(ing.maxDisplay || 0) > 0;
  });
}

function getActivePastrySummary() {
  const allBatches = Array.isArray(STATE.pastryDisplay) ? STATE.pastryDisplay : [];
  const activeBatches = allBatches
    .filter(b => String(b.status || '').toUpperCase() === 'ACTIVE' && Number(b.qtyRemaining || 0) > 0)
    .map(b => ({ ...b, eval: evaluatePastryBatch(b) }))
    .sort((a, b) => a.eval.priority - b.eval.priority);

  return {
    activeBatches,
    redCount: activeBatches.filter(b => b.eval.level === 'RED').length,
    yelCount: activeBatches.filter(b => b.eval.level === 'YELLOW').length,
    grnCount: activeBatches.filter(b => b.eval.level === 'GREEN').length,
    totalPcs: activeBatches.reduce((s, b) => s + (Number(b.qtyRemaining) || 0), 0)
  };
}

window.openPastryNavTab = function (filterLevel = 'ALL') {
  STATE.pastryStatusFilter = filterLevel || 'ALL';
  if (typeof window.switchTab === 'function') {
    window.switchTab('pastry');
  } else {
    STATE.activeTab = 'pastry';
    if (typeof renderCurrentTab === 'function') renderCurrentTab();
  }
};

window.setPastryStatusFilter = function (lvl) {
  STATE.pastryStatusFilter = (STATE.pastryStatusFilter === lvl && lvl !== 'ALL') ? 'ALL' : lvl;
  if (typeof renderCurrentTab === 'function') renderCurrentTab();
};

// ==================== RINGKASAN PASTRY DI HOME DASHBOARD (HANYA 4 COUNTER) ====================
function buildHomePastrySectionHtml() {
  const { redCount, yelCount, grnCount, totalPcs } = getActivePastrySummary();

  return `
    <section id="homePastrySection" class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-bold text-zinc-900">🥐 Pastry & Cake Display</h2>
        <span class="text-[10px] font-semibold text-zinc-400">Ketuk untuk detail →</span>
      </div>

      <div class="grid grid-cols-4 gap-1.5 text-center">
        <button type="button" onclick="openPastryNavTab('RED')"
          class="p-2 rounded-xl border bg-rose-50/90 border-rose-200 transition active:scale-95">
          <div class="text-xs font-extrabold text-rose-700">🔴 ${redCount}</div>
          <div class="text-[9px] font-bold text-rose-900">Expired</div>
        </button>

        <button type="button" onclick="openPastryNavTab('YELLOW')"
          class="p-2 rounded-xl border bg-amber-50/90 border-amber-200 transition active:scale-95">
          <div class="text-xs font-extrabold text-amber-800">🟡 ${yelCount}</div>
          <div class="text-[9px] font-bold text-amber-950">Promo B1G1</div>
        </button>

        <button type="button" onclick="openPastryNavTab('GREEN')"
          class="p-2 rounded-xl border bg-emerald-50/90 border-emerald-200 transition active:scale-95">
          <div class="text-xs font-extrabold text-emerald-700">🟢 ${grnCount}</div>
          <div class="text-[9px] font-bold text-emerald-900">Aman</div>
        </button>

        <button type="button" onclick="openPastryNavTab('ALL')"
          class="p-2 rounded-xl border bg-stone-100 border-stone-200 transition active:scale-95">
          <div class="text-xs font-extrabold text-zinc-900">${formatNum(totalPcs)} pcs</div>
          <div class="text-[9px] font-bold text-zinc-600">Total Semua</div>
        </button>
      </div>
    </section>
  `;
}

// ==================== HALAMAN PENUH TAB NAVIGASI PASTRY & CAKE DISPLAY ====================
function renderPastryTab(main) {
  if (!main) return;
  const { activeBatches, redCount, yelCount, grnCount, totalPcs } = getActivePastrySummary();
  const activeFilter = STATE.pastryStatusFilter || 'ALL';
  const displayedBatches = activeFilter === 'ALL'
    ? activeBatches
    : activeBatches.filter(b => b.eval.level === activeFilter);

  main.innerHTML = `
    <section class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-zinc-900">🥐 Pastry & Cake Display</h2>
          <p class="text-[10px] text-zinc-500">Input display keluar, pantau B1G1 & tarik Waste</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="openPastryManagerModal('history')"
            class="px-2.5 py-1.5 rounded-xl bg-stone-100 text-zinc-700 text-[11px] font-bold active:scale-95">
            Riwayat
          </button>
          <button type="button" onclick="openAddPastryBatchModal()"
            class="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-bold shadow-sm active:scale-95">
            + Display
          </button>
        </div>
      </div>

      <div class="grid grid-cols-4 gap-1.5 text-center">
        <button type="button" onclick="setPastryStatusFilter('RED')"
          class="p-2 rounded-xl border transition active:scale-95 ${
            activeFilter === 'RED' ? 'bg-rose-600 text-white border-rose-600 shadow-xs' : 'bg-rose-50/90 border-rose-200'
          }">
          <div class="text-xs font-extrabold ${activeFilter === 'RED' ? 'text-white' : 'text-rose-700'}">🔴 ${redCount}</div>
          <div class="text-[9px] font-bold ${activeFilter === 'RED' ? 'text-rose-100' : 'text-rose-900'}">Expired</div>
        </button>

        <button type="button" onclick="setPastryStatusFilter('YELLOW')"
          class="p-2 rounded-xl border transition active:scale-95 ${
            activeFilter === 'YELLOW' ? 'bg-amber-600 text-white border-amber-600 shadow-xs' : 'bg-amber-50/90 border-amber-200'
          }">
          <div class="text-xs font-extrabold ${activeFilter === 'YELLOW' ? 'text-white' : 'text-amber-800'}">🟡 ${yelCount}</div>
          <div class="text-[9px] font-bold ${activeFilter === 'YELLOW' ? 'text-amber-100' : 'text-amber-950'}">Promo B1G1</div>
        </button>

        <button type="button" onclick="setPastryStatusFilter('GREEN')"
          class="p-2 rounded-xl border transition active:scale-95 ${
            activeFilter === 'GREEN' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-emerald-50/90 border-emerald-200'
          }">
          <div class="text-xs font-extrabold ${activeFilter === 'GREEN' ? 'text-white' : 'text-emerald-700'}">🟢 ${grnCount}</div>
          <div class="text-[9px] font-bold ${activeFilter === 'GREEN' ? 'text-emerald-100' : 'text-emerald-900'}">Aman</div>
        </button>

        <button type="button" onclick="setPastryStatusFilter('ALL')"
          class="p-2 rounded-xl border transition active:scale-95 ${
            activeFilter === 'ALL' ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs' : 'bg-stone-100 border-stone-200'
          }">
          <div class="text-xs font-extrabold ${activeFilter === 'ALL' ? 'text-white' : 'text-zinc-900'}">${formatNum(totalPcs)} pcs</div>
          <div class="text-[9px] font-bold ${activeFilter === 'ALL' ? 'text-zinc-300' : 'text-zinc-600'}">Total Semua</div>
        </button>
      </div>

      <div class="flex items-center justify-between pt-1.5 border-t border-stone-100 text-[10px]">
        <button type="button" onclick="openPastryManagerModal('config')" class="font-bold text-amber-800 hover:underline">
          Atur Durasi & Item Pastry
        </button>
        <button type="button" onclick="openEmailAlertSettingsModal()" class="font-bold text-zinc-600 hover:underline">
          Email Alert (10.00 WIB)
        </button>
      </div>
    </section>

    <section class="space-y-2.5 mb-24">
      ${activeBatches.length === 0 ? `
        <div class="bg-white p-6 rounded-2xl border border-dashed border-stone-300 text-center space-y-2.5">
          <p class="text-xs text-zinc-500">Belum ada batch pastry/cake aktif di etalase saat ini.</p>
          <div class="flex justify-center gap-2">
            <button type="button" onclick="openAddPastryBatchModal()" class="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold shadow-sm active:scale-95">
              + Catat Pastry Keluar Display
            </button>
            <button type="button" onclick="openPastryManagerModal('config')" class="px-3 py-2 rounded-xl bg-stone-100 text-zinc-800 text-xs font-bold active:scale-95">
              Atur Durasi
            </button>
          </div>
        </div>
      ` : displayedBatches.length === 0 ? `
        <div class="bg-white p-5 rounded-2xl border border-dashed border-stone-200 text-center space-y-2">
          <p class="text-xs text-zinc-500">Tidak ada batch pada filter status ini.</p>
          <button type="button" onclick="setPastryStatusFilter('ALL')" class="px-3.5 py-1.5 rounded-xl bg-zinc-900 text-white text-[11px] font-bold">
            Tampilkan Semua (${activeBatches.length})
          </button>
        </div>
      ` : displayedBatches.map(b => `
        <div class="p-3.5 rounded-2xl border shadow-sm ${b.eval.cardClass} space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-[10px] px-2 py-0.5 rounded-full border font-bold ${b.eval.badgeClass}">${b.eval.badge}</span>
                <span class="text-[10px] text-zinc-500 font-semibold">${escHtml(b.picInput || '-')}</span>
              </div>
              <h3 class="text-xs font-bold text-zinc-900 mt-1 leading-snug">${escHtml(b.ingName)}</h3>
            </div>
            <div class="text-right shrink-0">
              <span class="text-sm font-extrabold text-zinc-900">${formatNum(b.qtyRemaining)}</span>
              <span class="text-[10px] text-zinc-500 font-bold">/ ${formatNum(b.qtyInitial)} pcs</span>
            </div>
          </div>

          <div class="w-full h-1.5 rounded-full bg-stone-200/80 overflow-hidden">
            <div class="h-full rounded-full ${b.eval.barClass}" style="width: ${b.eval.lifePct}%"></div>
          </div>

          <p class="text-[11px] font-medium ${b.eval.level === 'RED' ? 'text-rose-800' : (b.eval.level === 'YELLOW' ? 'text-amber-900' : 'text-zinc-600')}">
            ${escHtml(b.eval.hintText)}
          </p>

          ${b.notes ? `<p class="text-[10px] text-zinc-500 italic bg-white/60 px-2 py-1 rounded-lg">Catatan: ${escHtml(b.notes)}</p>` : ''}

          <div class="grid grid-cols-4 gap-1 pt-1.5 border-t border-stone-200/70">
            <button type="button" onclick="openUpdatePastryModal('${_escJsPst(b.batchId)}', 'PARTIAL')"
              class="py-1.5 px-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-zinc-800 text-[10px] font-bold active:scale-95">
              - Terjual
            </button>
            <button type="button" onclick="openUpdatePastryModal('${_escJsPst(b.batchId)}', 'SOLD')"
              class="py-1.5 px-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold active:scale-95">
              Habis
            </button>
            <button type="button" onclick="openUpdatePastryModal('${_escJsPst(b.batchId)}', 'B1G1')"
              class="py-1.5 px-1 rounded-lg bg-amber-600 text-white text-[10px] font-bold active:scale-95">
              B1G1
            </button>
            <button type="button" onclick="openUpdatePastryModal('${_escJsPst(b.batchId)}', 'WASTE')"
              class="py-1.5 px-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold active:scale-95">
              Waste
            </button>
          </div>
        </div>
      `).join('')}
    </section>
  `;
}

// ==================== PENCARIAN CEPAT KHUSUS ITEM PASTRY ====================
function buildPastrySearchResultsHtml(queryText = '', selectedId = '') {
  const allPastry = getPastryItemsMaster();
  if (allPastry.length === 0) {
    return `
      <div class="p-3 rounded-xl bg-stone-50 border border-dashed border-stone-300 text-center space-y-2">
        <p class="text-[11px] text-zinc-600">Belum ada item khusus <b>Pastry & Bakery</b> terdaftar (bahan baku Bar disembunyikan otomatis).</p>
        <button type="button" onclick="openPastryManagerModal('config')"
          class="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-[11px] font-bold">
          + Tambah Item Pastry Pertama
        </button>
      </div>
    `;
  }

  const q = String(queryText || '').trim().toLowerCase();
  const filtered = allPastry.filter(it => !q || String(it.name || '').toLowerCase().includes(q));

  if (filtered.length === 0) {
    return `
      <div class="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-center space-y-1.5">
        <p class="text-[11px] text-zinc-500">Pastry "<b>${escHtml(queryText)}</b>" tidak ditemukan.</p>
        <button type="button" onclick="openPastryManagerModal('config')"
          class="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-bold">
          + Daftarkan Item Pastry Baru
        </button>
      </div>
    `;
  }

  return filtered.map(it => {
    const isSel = String(it.id) === String(selectedId);
    const maxD = Number(it.maxDisplay || 0) || 1;
    const uD = it.displayUnit || 'Hari';
    const yL = Number(it.yellowLead || 0);
    return `
      <button type="button" onclick="selectPastrySearchItem('${_escJsPst(it.id)}')"
        class="w-full text-left px-3 py-2 rounded-xl border transition flex items-center justify-between gap-2 ${
          isSel
            ? 'bg-amber-50 border-amber-500 text-amber-950 font-bold'
            : 'bg-white border-stone-200 hover:bg-stone-50 text-zinc-800'
        }">
        <div class="min-w-0">
          <div class="text-xs font-bold truncate">${isSel ? '✓ ' : ''}${escHtml(it.name)}</div>
          <div class="text-[10px] text-zinc-500">Max ${maxD} ${escHtml(uD)} • Promo B1G1 (-${yL} ${escHtml(uD)})</div>
        </div>
        <span class="text-[10px] px-2 py-0.5 rounded-full ${isSel ? 'bg-amber-600 text-white' : 'bg-stone-100 text-zinc-600'} font-bold shrink-0">
          ${isSel ? 'Dipilih' : 'Pilih'}
        </span>
      </button>
    `;
  }).join('');
}

window.filterPastrySearchList = function (val) {
  const allPastry = getPastryItemsMaster();
  const q = String(val || '').trim().toLowerCase();
  const filtered = allPastry.filter(it => !q || String(it.name || '').toLowerCase().includes(q));

  const hiddenEl = document.getElementById('pstSelectedIngId');
  let selId = hiddenEl ? hiddenEl.value : '';

  if (filtered.length === 1) {
    selId = String(filtered[0].id);
    if (hiddenEl) hiddenEl.value = selId;
  }

  const container = document.getElementById('pstSearchResults');
  if (container) {
    container.innerHTML = buildPastrySearchResultsHtml(val, selId);
  }
  updatePastryRulePreviewBox(selId);
};

function updatePastryRulePreviewBox(ingId) {
  const el = document.getElementById('pstRulePreview');
  if (!el) return;
  const ing = (STATE.ingredients || []).find(x => String(x.id) === String(ingId));
  if (!ing) {
    el.classList.add('hidden');
    return;
  }
  const maxD = Number(ing.maxDisplay || 0) || 1;
  const uD = ing.displayUnit || 'Hari';
  const yL = Number(ing.yellowLead || 0);
  el.classList.remove('hidden');
  el.innerHTML = `✅ <b>${escHtml(ing.name)}</b> • Maksimal display <b>${maxD} ${escHtml(uD)}</b> • Alert Kuning (B1G1) mulai <b>${yL} ${escHtml(uD)}</b> sebelum expired.`;
}

window.selectPastrySearchItem = function (ingId) {
  const hiddenEl = document.getElementById('pstSelectedIngId');
  if (hiddenEl) hiddenEl.value = ingId;

  const searchVal = document.getElementById('pstSearchInput')?.value || '';
  const container = document.getElementById('pstSearchResults');
  if (container) {
    container.innerHTML = buildPastrySearchResultsHtml(searchVal, ingId);
  }
  updatePastryRulePreviewBox(ingId);

  const qtyEl = document.getElementById('pstQtyInput');
  if (qtyEl) qtyEl.focus();
};

window.stepPastryQtyInput = function (delta) {
  const el = document.getElementById('pstQtyInput');
  if (!el) return;
  const cur = Number(el.value) || 0;
  const next = Math.max(1, cur + delta);
  el.value = next;
};

// ==================== MODAL: TAMBAH BATCH PASTRY KE DISPLAY ====================
window.openAddPastryBatchModal = function () {
  try {
    const allPastry = getPastryItemsMaster();
    const defaultSelId = allPastry.length === 1 ? String(allPastry[0].id) : '';
    const defaultIng = defaultSelId ? allPastry[0] : null;
    const defaultPreviewHtml = defaultIng
      ? `✅ <b>${escHtml(defaultIng.name)}</b> • Maksimal display <b>${Number(defaultIng.maxDisplay || 1)} ${escHtml(defaultIng.displayUnit || 'Hari')}</b> • Alert Kuning (B1G1) mulai <b>${Number(defaultIng.yellowLead || 0)} ${escHtml(defaultIng.displayUnit || 'Hari')}</b> sebelum expired.`
      : '';

    openModal('🥐 Keluarkan Pastry / Cake ke Display', `
      <div class="space-y-3">
        <div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
          <span>Kelola daftar & durasi item pastry:</span>
          <button type="button" onclick="openPastryManagerModal('config')" class="font-bold underline text-amber-800">
            + Tambah / Edit / Hapus
          </button>
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">Cari & Pilih Item Pastry / Cake</label>
          <div class="relative flex items-center mb-1.5">
            <input id="pstSearchInput" type="text" oninput="filterPastrySearchList(this.value)"
              placeholder="Ketik nama croissant, danish, cake..."
              class="w-full pl-3 pr-8 py-2 rounded-xl border border-stone-300 bg-stone-50 focus:bg-white text-xs focus:border-amber-600 focus:outline-none" />
            <button type="button" onclick="const el=document.getElementById('pstSearchInput'); if(el) el.value=''; filterPastrySearchList('');"
              class="absolute right-2.5 text-zinc-400 text-xs font-bold">✕</button>
          </div>
          <input id="pstSelectedIngId" type="hidden" value="${escHtml(defaultSelId)}" />
          <div id="pstSearchResults" class="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
            ${buildPastrySearchResultsHtml('', defaultSelId)}
          </div>
        </div>

        <div id="pstRulePreview" class="${defaultSelId ? '' : 'hidden'} px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950">
          ${defaultPreviewHtml}
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">Jumlah Keluar (pcs)</label>
            <div class="flex items-center gap-1">
              <button type="button" onclick="stepPastryQtyInput(-1)"
                class="w-8 h-9 rounded-xl bg-stone-100 text-zinc-800 font-bold text-sm shrink-0 active:bg-stone-200">-</button>
              <input id="pstQtyInput" type="number" inputmode="numeric" placeholder="6"
                class="w-full px-2 py-2 rounded-xl border border-amber-400 text-xs font-extrabold text-center focus:outline-none" />
              <button type="button" onclick="stepPastryQtyInput(1)"
                class="w-8 h-9 rounded-xl bg-amber-100 text-amber-900 font-bold text-sm shrink-0 active:bg-amber-200">+</button>
            </div>
          </div>
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">Waktu Mulai Display</label>
            <input id="pstStartInput" type="datetime-local" value="${getNowWibInputStr()}"
              class="w-full px-2 py-2 rounded-xl border border-stone-300 text-[11px] bg-white" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">Catatan (Opsional)</label>
          <input id="pstNotesInput" type="text" placeholder="Contoh: Kloter pagi etalase atas"
            class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
        </div>

        ${renderPicPinBoxHtml('pstAddAuth', 'PIC Pengeluar Display')}

        <button id="btnSubmitAddPastry" type="button" onclick="submitAddPastryBatch()"
          class="w-full py-3 rounded-2xl bg-amber-600 text-white font-bold text-xs shadow-sm active:scale-95">
          Catat ke Display Sekarang
        </button>
      </div>
    `);
  } catch (err) {
    alert('Gagal membuka form display pastry: ' + (err && err.message ? err.message : err));
  }
};

window.submitAddPastryBatch = async function () {
  try {
    const ingId = document.getElementById('pstSelectedIngId')?.value || '';
    const qty = Number(document.getElementById('pstQtyInput')?.value) || 0;
    const startedAt = document.getElementById('pstStartInput')?.value || '';
    const notes = (document.getElementById('pstNotesInput')?.value || '').trim();

    if (!ingId) {
      showToast('Ketuk dan pilih item pastry dari daftar terlebih dahulu');
      return;
    }
    if (qty <= 0) {
      showToast('Isi jumlah keluar display > 0 pcs');
      return;
    }
    const auth = getPicPinValues('pstAddAuth');
    if (!auth) return;

    closeModal();
    await postToBackend({
      action: 'addPastryBatch',
      ingId,
      qty,
      startedAt,
      notes,
      picName: auth.picName,
      pin: auth.pin
    }, 'Pastry berhasil dicatat ke display!');
  } catch (err) {
    alert('Error simpan display pastry: ' + (err && err.message ? err.message : err));
  }
};

// ==================== MODAL: UPDATE STATUS / SISA BATCH PASTRY ====================
window.openUpdatePastryModal = function (batchId, mode) {
  const batch = (STATE.pastryDisplay || []).find(b => String(b.batchId) === String(batchId));
  if (!batch) return;

  const titles = {
    PARTIAL: 'Catat Penjualan Sebagian (Partial)',
    SOLD: 'Konfirmasi Habis Terjual (Normal)',
    B1G1: 'Konfirmasi Terjual Promo B1G1',
    WASTE: 'Tarik Sisa Display ke Waste'
  };
  const btnColors = {
    PARTIAL: 'bg-zinc-900',
    SOLD: 'bg-emerald-600',
    B1G1: 'bg-amber-600',
    WASTE: 'bg-rose-600'
  };

  openModal(titles[mode] || 'Update Status Pastry', `
    <div class="space-y-3">
      <div class="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1">
        <div class="font-bold text-zinc-900">${escHtml(batch.ingName)}</div>
        <div class="text-[11px] text-zinc-600">Sisa di etalase saat ini: <b>${formatNum(batch.qtyRemaining)} pcs</b> (Awal: ${formatNum(batch.qtyInitial)} pcs)</div>
        <div class="text-[11px] text-zinc-500">Batas Expired: <b>${escHtml(batch.expiresAt)}</b></div>
      </div>

      ${mode === 'PARTIAL' ? `
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">Jumlah Terjual Sekarang (pcs)</label>
          <input id="pstSoldQtyInput" type="number" inputmode="numeric" max="${batch.qtyRemaining}" min="1" placeholder="1 - ${batch.qtyRemaining}"
            class="w-full px-3 py-2 rounded-xl border border-amber-400 text-xs font-extrabold" />
        </div>
      ` : `
        <p class="text-xs text-zinc-700 bg-amber-50/70 border border-amber-200 p-2.5 rounded-xl">
          Seluruh sisa <b>${formatNum(batch.qtyRemaining)} pcs</b> akan ditutup dengan status <b>${mode}</b>.
        </p>
      `}

      <div>
        <label class="block text-xs font-bold text-zinc-700 mb-1">Keterangan (Opsional)</label>
        <input id="pstUpdNote" type="text" placeholder="Contoh: Promo B1G1 shift sore / berjamur"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
      </div>

      ${renderPicPinBoxHtml('pstUpdAuth', 'PIC Konfirmasi Update')}

      <button id="btnSubmitUpdPastry" type="button" onclick="submitUpdatePastryBatch('${_escJsPst(batch.batchId)}', '${mode}')"
        class="w-full py-3 rounded-2xl ${btnColors[mode] || 'bg-zinc-900'} text-white font-bold text-xs shadow-sm active:scale-95">
        Simpan Update Status
      </button>
    </div>
  `);
};

window.submitUpdatePastryBatch = async function (batchId, mode) {
  const batch = (STATE.pastryDisplay || []).find(b => String(b.batchId) === String(batchId));
  const soldQty = mode === 'PARTIAL' ? (Number(document.getElementById('pstSoldQtyInput')?.value) || 0) : 0;
  if (mode === 'PARTIAL') {
    if (soldQty <= 0) {
      showToast('Masukkan jumlah pcs terjual > 0');
      return;
    }
    if (batch && soldQty > Number(batch.qtyRemaining || 0)) {
      showToast(`Maksimal ${batch.qtyRemaining} pcs sesuai sisa etalase`);
      return;
    }
  }
  const notes = (document.getElementById('pstUpdNote')?.value || '').trim();
  const auth = getPicPinValues('pstUpdAuth');
  if (!auth) return;

  closeModal();
  await postToBackend({
    action: 'updatePastryBatch',
    batchId,
    mode,
    soldQty,
    notes,
    picName: auth.picName,
    pin: auth.pin
  }, 'Status display pastry diperbarui!');
};

// ==================== MODAL: ATUR DURASI, EDIT & HAPUS ITEM PASTRY ====================
window.openPastryManagerModal = function (tab = 'config') {
  const pastryItems = getPastryItemsMaster();
  const historyList = [...(STATE.pastryDisplay || [])].reverse();

  openModal('🥐 Manajemen & Aturan Display Pastry', `
    <div class="space-y-3">
      <div class="grid grid-cols-2 gap-1 p-1 bg-stone-200 rounded-xl">
        <button type="button" onclick="openPastryManagerModal('config')"
          class="py-1.5 rounded-lg text-xs font-bold ${tab === 'config' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'}">
          Item & Durasi (${pastryItems.length})
        </button>
        <button type="button" onclick="openPastryManagerModal('history')"
          class="py-1.5 rounded-lg text-xs font-bold ${tab === 'history' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'}">
          Riwayat Display (${historyList.length})
        </button>
      </div>

      ${tab === 'config' ? `
        <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
          <p class="text-[11px] font-bold text-amber-950">+ Tambah Item Pastry Baru (Terpisah dari Bahan Bar)</p>
          <input id="newPstName" type="text" placeholder="Nama Pastry / Cake (misal: Butter Croissant)"
            class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs" />
          <div class="grid grid-cols-3 gap-1.5">
            <div>
              <label class="block text-[9px] font-bold text-zinc-500">Max Display</label>
              <input id="newPstMax" type="number" value="5"
                class="w-full px-2 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold" />
            </div>
            <div>
              <label class="block text-[9px] font-bold text-zinc-500">Satuan</label>
              <select id="newPstUnit" class="w-full px-2 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold">
                <option value="Hari">Hari</option>
                <option value="Jam">Jam</option>
              </select>
            </div>
            <div>
              <label class="block text-[9px] font-bold text-zinc-500">Alert B1G1 (-)</label>
              <input id="newPstYel" type="number" value="1"
                class="w-full px-2 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold" />
            </div>
          </div>
          <button type="button" onclick="submitNewPastryMasterItem()"
            class="w-full py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold active:scale-95">
            + Simpan Item Pastry Baru
          </button>
        </div>

        <div class="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
          ${pastryItems.length === 0 ? `
            <p class="text-xs text-zinc-500 text-center py-4">Belum ada item kategori Pastry & Bakery. Tambahkan di form atas.</p>
          ` : pastryItems.map(it => `
            <div class="p-3 rounded-xl border border-stone-200 bg-white space-y-2 shadow-xs">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-bold text-amber-800 uppercase">Edit Nama & Durasi Item</span>
                <button type="button" onclick="deletePastryMasterItem('${_escJsPst(it.id)}', '${_escJsPst(it.name)}')"
                  class="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-700 text-[10px] font-bold active:scale-95">
                  Hapus
                </button>
              </div>
              <input id="cfgName_${escHtml(it.id)}" type="text" value="${escHtml(it.name)}"
                class="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50 focus:bg-white text-xs font-bold text-zinc-900 focus:border-amber-600 focus:outline-none" />
              <div class="grid grid-cols-3 gap-1.5">
                <div>
                  <label class="block text-[9px] text-zinc-400 font-bold">Max Display</label>
                  <input id="cfgMax_${escHtml(it.id)}" type="number" value="${Number(it.maxDisplay) || 5}"
                    class="w-full px-2 py-1 rounded-lg border border-stone-300 text-xs font-bold" />
                </div>
                <div>
                  <label class="block text-[9px] text-zinc-400 font-bold">Satuan</label>
                  <select id="cfgUnit_${escHtml(it.id)}" class="w-full px-1.5 py-1 rounded-lg border border-stone-300 text-xs font-bold">
                    <option value="Hari" ${(it.displayUnit || 'Hari') === 'Hari' ? 'selected' : ''}>Hari</option>
                    <option value="Jam" ${it.displayUnit === 'Jam' ? 'selected' : ''}>Jam</option>
                  </select>
                </div>
                <div>
                  <label class="block text-[9px] text-zinc-400 font-bold">Alert B1G1 (-)</label>
                  <input id="cfgYel_${escHtml(it.id)}" type="number" value="${Number(it.yellowLead) || 1}"
                    class="w-full px-2 py-1 rounded-lg border border-stone-300 text-xs font-bold" />
                </div>
              </div>
              <button type="button" onclick="saveExistingPastryConfig('${_escJsPst(it.id)}')"
                class="w-full py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold active:scale-95">
                Simpan Perubahan
              </button>
            </div>
          `).join('')}
        </div>
      ` : `
        <button type="button" onclick="downloadPastryHistoryPdf()" class="w-full py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold">
          PDF Laporan Display Pastry
        </button>
        <div class="space-y-2 max-h-80 overflow-y-auto">
          ${historyList.length === 0 ? `
            <p class="text-xs text-zinc-500 text-center py-6">Belum ada riwayat display pastry.</p>
          ` : historyList.map(h => `
            <div class="p-2.5 rounded-xl border border-stone-200 bg-stone-50 text-[11px] space-y-1">
              <div class="flex items-center justify-between">
                <b class="text-zinc-900">${escHtml(h.ingName)}</b>
                <span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-stone-200 text-zinc-800">${escHtml(h.status)}</span>
              </div>
              <div class="text-zinc-600">Awal: <b>${h.qtyInitial} pcs</b> • Sisa: <b>${h.qtyRemaining} pcs</b> • PIC: ${escHtml(h.picUpdate || h.picInput || '-')}</div>
              <div class="text-[10px] text-zinc-400">Mulai: ${escHtml(h.startedAt)} • Exp: ${escHtml(h.expiresAt)}</div>
            </div>
          `).join('')}
        </div>
      `}
    </div>
  `);
};

window.submitNewPastryMasterItem = async function () {
  const name = (document.getElementById('newPstName')?.value || '').trim();
  const maxDisplay = Number(document.getElementById('newPstMax')?.value) || 5;
  const displayUnit = document.getElementById('newPstUnit')?.value || 'Hari';
  const yellowLead = Number(document.getElementById('newPstYel')?.value) || 1;
  if (!name) {
    showToast('Isi nama item pastry terlebih dahulu');
    return;
  }
  const newId = 'ing_' + Date.now();
  const newItem = {
    id: newId,
    name,
    subCategory: 'Pastry & Bakery',
    buyPrice: 0,
    packSize: 1,
    unit: 'pcs',
    unitCost: 0,
    minStock: 0,
    maxDisplay,
    displayUnit,
    yellowLead
  };

  STATE.ingredients = [...(STATE.ingredients || []), newItem];

  await postToBackend({
    action: 'saveIngredient',
    ingredient: newItem
  }, `Item ${name} ditambahkan!`);

  openPastryManagerModal('config');
};

window.saveExistingPastryConfig = async function (ingId) {
  const existing = (STATE.ingredients || []).find(x => String(x.id) === String(ingId));
  const newName = (document.getElementById('cfgName_' + ingId)?.value || (existing ? existing.name : '')).trim();
  const maxDisplay = Number(document.getElementById('cfgMax_' + ingId)?.value) || 1;
  const displayUnit = document.getElementById('cfgUnit_' + ingId)?.value || 'Hari';
  const yellowLead = Number(document.getElementById('cfgYel_' + ingId)?.value) || 0;

  if (!newName) {
    showToast('Nama item pastry tidak boleh kosong');
    return;
  }

  if (existing) {
    existing.name = newName;
    existing.maxDisplay = maxDisplay;
    existing.displayUnit = displayUnit;
    existing.yellowLead = yellowLead;
  }

  await postToBackend({
    action: 'saveIngredient',
    ingredient: {
      ...(existing || {}),
      id: ingId,
      name: newName,
      subCategory: 'Pastry & Bakery',
      unit: (existing && existing.unit) ? existing.unit : 'pcs',
      maxDisplay,
      displayUnit,
      yellowLead
    }
  }, `Perubahan "${newName}" tersimpan!`);

  openPastryManagerModal('config');
};

window.deletePastryMasterItem = async function (ingId, ingName) {
  const confirmed = window.confirm(`Hapus item pastry "${ingName}" dari daftar pastry?`);
  if (!confirmed) return;

  STATE.ingredients = (STATE.ingredients || []).filter(x => String(x.id) !== String(ingId));
  await postToBackend({
    action: 'deleteIngredient',
    id: ingId
  }, `Item "${ingName}" dihapus!`);

  openPastryManagerModal('config');
};

window.downloadPastryHistoryPdf = function () {
  const doc = typeof createPdfDoc === 'function' ? createPdfDoc('l') : null;
  if (!doc) return;
  const todayStr = typeof getLocalTodayStr === 'function'
    ? getLocalTodayStr()
    : new Date().toISOString().slice(0, 10);

  const rows = (STATE.pastryDisplay || []).map((b, idx) => [
    idx + 1,
    b.ingName,
    `${b.qtyInitial} pcs`,
    `${b.qtyRemaining} pcs`,
    b.startedAt,
    b.expiresAt,
    b.status,
    b.picInput || '-',
    b.picUpdate || '-',
    b.notes || '-'
  ]);

  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  doc.text('QOSE COFFEE — LAPORAN DISPLAY PASTRY & CAKE', 12, 14);
  doc.setFontSize(8.5);
  doc.setFont(undefined, 'normal');
  doc.text(`Dicetak: ${todayStr}   |   Total Batch Tercatat: ${rows.length}`, 12, 20);

  doc.autoTable({
    startY: 24,
    margin: { left: 10, right: 10 },
    head: [['No', 'Nama Pastry / Cake', 'Awal', 'Sisa', 'Waktu Mulai', 'Batas Expired', 'Status', 'PIC Awal', 'PIC Update', 'Catatan']],
    body: rows.length ? rows : [['-', 'Belum ada data display pastry', '', '', '', '', '', '', '', '']],
    styles: { fontSize: 7.5, cellPadding: 1.8 },
    headStyles: { fillColor: [28, 25, 23], textColor: 255, fontStyle: 'bold' }
  });

  doc.save(`Laporan-Pastry-Display-Qose-${todayStr}.pdf`);
  showToast('PDF Display Pastry berhasil diunduh');
};

// ==================== MODAL: PENGATURAN 4 EMAIL ALERT (10.00 WIB) ====================
window.openEmailAlertSettingsModal = function () {
  const s = STATE.serverSettings || {};
  const enabled = String(s.ALERT_ENABLED || 'TRUE').toUpperCase() !== 'FALSE';

  openModal('Pengaturan Email Alert Otomatis (10.00 WIB)', `
    <div class="space-y-3">
      <p class="text-[11px] text-zinc-600 bg-stone-50 p-2.5 rounded-xl border border-stone-200">
        Setiap pukul <b>10.00 WIB</b>, sistem mengirim 1 email gabungan berisi daftar <b>Pastry B1G1 / Expired</b> dan <b>Par Stock kritis</b> ke maksimal 4 email berikut (tidak mengirim jika semua aman).
      </p>

      <label class="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs font-bold text-zinc-900">
        <input id="setAlertEnabled" type="checkbox" ${enabled ? 'checked' : ''} class="w-4 h-4 accent-amber-600" />
        Aktifkan Notifikasi Email Pagi (10.00 WIB)
      </label>

      <div>
        <label class="block text-[11px] font-bold text-zinc-700 mb-1">1. Email Utama (Head Bar)</label>
        <input id="setEmail1" type="email" value="${escHtml(s.ALERT_EMAIL_1 || 'qosecoffeeinventory@gmail.com')}"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
      </div>
      <div>
        <label class="block text-[11px] font-bold text-zinc-700 mb-1">2. Email SPV / Manager</label>
        <input id="setEmail2" type="email" value="${escHtml(s.ALERT_EMAIL_2 || '')}" placeholder="opsional@gmail.com"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
      </div>
      <div>
        <label class="block text-[11px] font-bold text-zinc-700 mb-1">3. Email Owner / Manajemen</label>
        <input id="setEmail3" type="email" value="${escHtml(s.ALERT_EMAIL_3 || '')}" placeholder="opsional@gmail.com"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
      </div>
      <div>
        <label class="block text-[11px] font-bold text-zinc-700 mb-1">4. Email Cadangan / Outlet</label>
        <input id="setEmail4" type="email" value="${escHtml(s.ALERT_EMAIL_4 || '')}" placeholder="opsional@gmail.com"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
      </div>

      <button type="button" onclick="submitEmailAlertSettings()"
        class="w-full py-3 rounded-2xl bg-zinc-900 text-white font-bold text-xs shadow-sm active:scale-95">
        Simpan 4 Penerima Email Alert
      </button>
    </div>
  `);
};

window.submitEmailAlertSettings = async function () {
  const payloadSettings = {
    ALERT_ENABLED: document.getElementById('setAlertEnabled')?.checked ? 'TRUE' : 'FALSE',
    ALERT_EMAIL_1: (document.getElementById('setEmail1')?.value || '').trim(),
    ALERT_EMAIL_2: (document.getElementById('setEmail2')?.value || '').trim(),
    ALERT_EMAIL_3: (document.getElementById('setEmail3')?.value || '').trim(),
    ALERT_EMAIL_4: (document.getElementById('setEmail4')?.value || '').trim()
  };
  closeModal();
  STATE.serverSettings = { ...(STATE.serverSettings || {}), ...payloadSettings };
  localStorage.setItem('bvg_intel_settings_cache', JSON.stringify(STATE.serverSettings));
  await postToBackend({
    action: 'saveSettings',
    settings: payloadSettings
  }, 'Pengaturan 4 email alert berhasil disimpan!');
};

// ==================== HOOK KE TAB NAVIGASI PASTRY, HOME & PENGATURAN ====================
(function attachPastryHooks() {
  function applyHooks() {
    // 1. Tangkap tab navigasi Pastry & Cake Display
    const origRenderCurrent = window.renderCurrentTab;
    if (typeof origRenderCurrent === 'function' && !origRenderCurrent._hasPastryTabHook) {
      const wrappedCurrent = function () {
        if (isPastryTabActive(STATE.activeTab)) {
          const main = document.getElementById('mainContent') || document.querySelector('main');
          if (main) {
            renderPastryTab(main);
            return;
          }
        }
        origRenderCurrent.apply(this, arguments);
      };
      wrappedCurrent._hasPastryTabHook = true;
      window.renderCurrentTab = wrappedCurrent;
    }

    // 2. Sisipkan kartu ringkasan 4 status di Home Dashboard
    const origRenderHome = window.renderHomeTab;
    if (typeof origRenderHome === 'function' && !origRenderHome._hasPastryHook) {
      const wrappedHome = function (main) {
        origRenderHome(main);
        if (main && !document.getElementById('homePastrySection')) {
          const wrapper = document.createElement('div');
          wrapper.innerHTML = buildHomePastrySectionHtml();
          const firstChild = main.firstElementChild;
          if (firstChild && firstChild.nextSibling) {
            main.insertBefore(wrapper.firstElementChild, firstChild.nextSibling);
          } else {
            main.appendChild(wrapper.firstElementChild);
          }
        }
      };
      wrappedHome._hasPastryHook = true;
      window.renderHomeTab = wrappedHome;
    }

    // 3. Tambahkan tombol pengaturan 4 Email Alert di modal Pengaturan
    const origOpenSettings = window.openSettingsModal;
    if (typeof origOpenSettings === 'function' && !origOpenSettings._hasPastryHook) {
      const wrappedSettings = function () {
        origOpenSettings();
        const body = document.getElementById('modalBody');
        if (body && !document.getElementById('btnOpenEmailAlertsFromSettings')) {
          const btn = document.createElement('button');
          btn.id = 'btnOpenEmailAlertsFromSettings';
          btn.type = 'button';
          btn.className = 'w-full py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-bold text-xs mt-2';
          btn.textContent = 'Atur 4 Penerima Email Alert (10.00 WIB)';
          btn.onclick = () => openEmailAlertSettingsModal();
          body.appendChild(btn);
        }
      };
      wrappedSettings._hasPastryHook = true;
      window.openSettingsModal = wrappedSettings;
    }
  }

  applyHooks();
  window.addEventListener('DOMContentLoaded', applyHooks);
})();
