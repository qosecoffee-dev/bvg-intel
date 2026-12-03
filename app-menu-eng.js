// ==================== MENU ENGINEERING MATRIX (KASAVANA & SMITH) ====================
STATE.menuEngCat = STATE.menuEngCat || 'ALL';
STATE.menuEngQuad = STATE.menuEngQuad || 'ALL';
STATE.menuEngSearch = STATE.menuEngSearch || '';

if (!STATE.menuEngMonth || !STATE.menuEngYear) {
  const _todayParts = (typeof getLocalTodayStr === 'function'
    ? getLocalTodayStr()
    : new Date().toISOString().slice(0, 10)
  ).split('-');
  STATE.menuEngYear = STATE.menuEngYear || _todayParts[0];
  STATE.menuEngMonth = STATE.menuEngMonth || _todayParts[1];
}

const _escJsMe = typeof escAttrJs === 'function'
  ? escAttrJs
  : (str) => escHtml(String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));

const MENU_ENG_MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function getMenuEngCurrentMonthKey() {
  return typeof getLocalTodayStr === 'function'
    ? getLocalTodayStr().slice(0, 7)
    : new Date().toISOString().slice(0, 7);
}

function getMenuEngPeriodKey() {
  return `${STATE.menuEngYear}-${STATE.menuEngMonth}`;
}

function getMenuEngPeriodLabel() {
  const mIdx = Math.max(0, Math.min(11, Number(STATE.menuEngMonth) - 1));
  return `${MENU_ENG_MONTH_NAMES[mIdx]} ${STATE.menuEngYear}`;
}

function getAllPeriodMenuSalesStore() {
  try {
    return JSON.parse(localStorage.getItem('bvg_intel_menu_sales_by_period') || '{}');
  } catch (e) {
    return {};
  }
}

function getSavedMenuSalesMap(periodKey) {
  const pKey = periodKey || getMenuEngPeriodKey();
  const store = getAllPeriodMenuSalesStore();
  if (store[pKey]) return store[pKey];

  const curKey = getMenuEngCurrentMonthKey();
  if (pKey === curKey) {
    try {
      const legacy = JSON.parse(localStorage.getItem('bvg_intel_menu_sales') || 'null');
      if (legacy && typeof legacy === 'object') return legacy;
    } catch (e) {}
  }
  return {};
}

function setSavedMenuSales(recipeId, qty, periodKey) {
  const pKey = periodKey || getMenuEngPeriodKey();
  const store = getAllPeriodMenuSalesStore();
  if (!store[pKey]) store[pKey] = {};
  store[pKey][String(recipeId)] = Number(qty) || 0;
  try {
    localStorage.setItem('bvg_intel_menu_sales_by_period', JSON.stringify(store));
  } catch (e) {}
}

function getDailyPosMonthlyAggMap(periodKey) {
  const pKey = periodKey || getMenuEngPeriodKey();
  const agg = {};
  (STATE.dailySales || []).forEach(row => {
    const dMonth = String(row.date || '').slice(0, 7);
    if (dMonth === pKey) {
      const rId = String(row.recipeId || '');
      if (!rId) return;
      agg[rId] = (agg[rId] || 0) + (Number(row.soldQty) || 0);
    }
  });
  return agg;
}

function syncMenuEngFromDailyPos() {
  const pKey = getMenuEngPeriodKey();
  const posAgg = getDailyPosMonthlyAggMap(pKey);
  const keys = Object.keys(posAgg);
  if (keys.length === 0) {
    showToast(`Belum ada catatan Penjualan Menu harian pada ${getMenuEngPeriodLabel()}`);
    return;
  }
  keys.forEach(rId => {
    setSavedMenuSales(rId, posAgg[rId], pKey);
  });
  renderCurrentTab();
  scheduleMenuEngAutoSave();
  showToast(`Data ${keys.length} menu ditarik dari Penjualan Harian (${getMenuEngPeriodLabel()})`);
}

function setMenuEngPeriod(monthVal, yearVal) {
  STATE.menuEngMonth = String(monthVal).padStart(2, '0');
  STATE.menuEngYear = String(yearVal);
  renderCurrentTab();
}

function getMenuEngineeringAnalysis() {
  const pKey = getMenuEngPeriodKey();
  const salesMap = getSavedMenuSalesMap(pKey);
  const posAggMap = getDailyPosMonthlyAggMap(pKey);
  const curKey = getMenuEngCurrentMonthKey();

  const normalizedList = typeof getNormalizedRecipes === 'function'
    ? getNormalizedRecipes()
    : STATE.recipes.map((raw, idx) =>
        typeof normalizeRecipe === 'function'
          ? normalizeRecipe(raw, idx)
          : {
              id: String(raw.id || raw.ID || ('rcp_' + idx)),
              name: String(raw.name || raw['Nama Menu'] || 'Menu'),
              category: String(raw.category || raw['Kategori'] || 'Signature'),
              sellingPrice: Number(raw.sellingPrice || raw['Harga Jual'] || 0) || 0,
              hpp: Number(raw.hpp || raw['HPP'] || 0) || 0
            }
      );

  const baseList = normalizedList.map((r, idx) => {
    const raw = STATE.recipes[idx] || {};
    let savedQty = 0;
    if (salesMap[r.id] !== undefined) {
      savedQty = Number(salesMap[r.id]) || 0;
    } else if (raw.salesByMonth && raw.salesByMonth[pKey] !== undefined) {
      savedQty = Number(raw.salesByMonth[pKey]) || 0;
    } else if (posAggMap[r.id] !== undefined) {
      savedQty = Number(posAggMap[r.id]) || 0;
    } else if (pKey === curKey) {
      savedQty = Number(raw.salesQty !== undefined ? raw.salesQty : (raw['Terjual'] || raw['Sales'] || 0)) || 0;
    }

    const cm = r.sellingPrice - r.hpp;
    const totalRevenue = r.sellingPrice * savedQty;
    const totalProfit = cm * savedQty;
    return { ...r, salesQty: savedQty, cm, totalRevenue, totalProfit };
  });

  const filtered = baseList.filter(item => STATE.menuEngCat === 'ALL' || item.category === STATE.menuEngCat);
  const totalUnits = filtered.reduce((s, x) => s + x.salesQty, 0);
  const totalProfitAll = filtered.reduce((s, x) => s + x.totalProfit, 0);
  const totalRevenueAll = filtered.reduce((s, x) => s + x.totalRevenue, 0);

  const avgCm = totalUnits > 0
    ? (totalProfitAll / totalUnits)
    : (filtered.length > 0 ? filtered.reduce((s, x) => s + x.cm, 0) / filtered.length : 0);
  const popBenchmark = filtered.length > 0 ? ((100 / filtered.length) * 0.7) : 0;

  const analyzed = filtered.map(item => {
    const salesMix = totalUnits > 0 ? ((item.salesQty / totalUnits) * 100) : 0;
    const isHighPop = totalUnits > 0 ? (salesMix >= popBenchmark) : false;
    const isHighMargin = item.cm >= avgCm;

    let quadrant = 'DOG';
    let badge = '🐕 DOG';
    let badgeClass = 'bg-rose-100 text-rose-800 border-rose-200';
    let cardAccent = 'border-l-4 border-l-rose-400';
    let actionHint = 'Evaluasi resep, ganti menu baru, atau hapus jika membebani stok.';

    if (isHighPop && isHighMargin) {
      quadrant = 'STAR';
      badge = '⭐ STAR';
      badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
      cardAccent = 'border-l-4 border-l-emerald-500';
      actionHint = 'Menu andalan! Jaga konsistensi resep & tonjolkan di buku menu.';
    } else if (isHighPop && !isHighMargin) {
      quadrant = 'PLOWHORSE';
      badge = '🐎 PLOWHORSE';
      badgeClass = 'bg-amber-100 text-amber-900 border-amber-200';
      cardAccent = 'border-l-4 border-l-amber-500';
      actionHint = 'Laris tapi margin tipis. Optimalkan takaran HPP, upsell topping, atau naikkan harga bertahap.';
    } else if (!isHighPop && isHighMargin) {
      quadrant = 'PUZZLE';
      badge = '🧩 PUZZLE';
      badgeClass = 'bg-indigo-100 text-indigo-800 border-indigo-200';
      cardAccent = 'border-l-4 border-l-indigo-500';
      actionHint = 'Margin tebal tapi kurang laku. Dorong rekomendasi kasir/barista & promo bundling.';
    }

    return { ...item, salesMix, isHighPop, isHighMargin, quadrant, badge, badgeClass, cardAccent, actionHint };
  });

  return { items: analyzed, baseList, totalUnits, totalProfitAll, totalRevenueAll, avgCm, popBenchmark };
}

function updateMenuEngLiveMetrics() {
  const { items, totalUnits, totalProfitAll, avgCm, popBenchmark } = getMenuEngineeringAnalysis();

  const uEl = document.getElementById('meTotalUnits');
  const mEl = document.getElementById('meAvgCm');
  const pEl = document.getElementById('meTotalProfit');
  if (uEl) uEl.textContent = `${formatNum(totalUnits)} cup`;
  if (mEl) mEl.textContent = formatRp(avgCm);
  if (pEl) pEl.textContent = formatRp(totalProfitAll);

  const counts = {
    STAR: items.filter(x => x.quadrant === 'STAR').length,
    PLOWHORSE: items.filter(x => x.quadrant === 'PLOWHORSE').length,
    PUZZLE: items.filter(x => x.quadrant === 'PUZZLE').length,
    DOG: items.filter(x => x.quadrant === 'DOG').length
  };
  ['STAR', 'PLOWHORSE', 'PUZZLE', 'DOG'].forEach(q => {
    const cEl = document.getElementById('meCount_' + q);
    if (cEl) cEl.textContent = counts[q];
  });

  items.forEach(item => {
    const badgeEl = document.getElementById('meBadge_' + item.id);
    if (badgeEl) {
      badgeEl.textContent = item.badge;
      badgeEl.className = `text-[10px] px-2 py-0.5 rounded-full border font-bold ${item.badgeClass}`;
    }
    const mixEl = document.getElementById('meMix_' + item.id);
    if (mixEl) mixEl.textContent = `${item.salesMix.toFixed(1)}%`;
    const stdEl = document.getElementById('meStd_' + item.id);
    if (stdEl) stdEl.textContent = `std ${popBenchmark.toFixed(0)}%`;
    const profEl = document.getElementById('meProfit_' + item.id);
    if (profEl) profEl.textContent = formatRp(item.totalProfit);
    const hintEl = document.getElementById('meHint_' + item.id);
    if (hintEl) hintEl.textContent = `💡 ${item.actionHint}`;
  });
}

function scheduleMenuEngAutoSave() {
  const statusEl = document.getElementById('meAutoSaveStatus');
  if (statusEl) {
    statusEl.textContent = '↻ Menyimpan ke Sheets...';
    statusEl.className = 'text-[10px] font-bold text-amber-700';
  }
  clearTimeout(window._meAutoSaveTimer);
  window._meAutoSaveTimer = setTimeout(async () => {
    const ok = await saveMenuSalesToSheets(true);
    const sEl = document.getElementById('meAutoSaveStatus');
    if (sEl) {
      if (ok) {
        sEl.textContent = `✓ Tersimpan otomatis (${getMenuEngPeriodLabel()})`;
        sEl.className = 'text-[10px] font-bold text-emerald-700';
      } else {
        sEl.textContent = '⚠️ Tersimpan lokal (ketuk Sync Sekarang)';
        sEl.className = 'text-[10px] font-bold text-rose-700';
      }
    }
  }, 1200);
}

function onMenuSalesInput(recipeId, val) {
  setSavedMenuSales(recipeId, val === '' ? 0 : (Number(val) || 0), getMenuEngPeriodKey());
  updateMenuEngLiveMetrics();
  scheduleMenuEngAutoSave();
}

async function saveMenuSalesToSheets(silent = false) {
  const pKey = getMenuEngPeriodKey();
  const salesMap = getSavedMenuSalesMap(pKey);
  const posAggMap = getDailyPosMonthlyAggMap(pKey);

  const updates = STATE.recipes.map((r, idx) => {
    const id = String(r.id || r.ID || ('rcp_' + idx));
    const qty = salesMap[id] !== undefined
      ? Number(salesMap[id]) || 0
      : (posAggMap[id] !== undefined ? Number(posAggMap[id]) || 0 : (Number(r.salesQty) || 0));
    return { recipeId: id, id: id, salesQty: qty };
  });

  STATE.recipes.forEach((r, idx) => {
    const id = String(r.id || r.ID || ('rcp_' + idx));
    const qty = salesMap[id] !== undefined
      ? Number(salesMap[id]) || 0
      : (posAggMap[id] !== undefined ? Number(posAggMap[id]) || 0 : (Number(r.salesQty) || 0));
    r.salesQty = qty;
    r.salesByMonth = { ...(r.salesByMonth || {}), [pKey]: qty };
  });

  return await postToBackend(
    {
      action: 'saveMenuEngineering',
      monthKey: pKey,
      updates: updates
    },
    silent ? '' : `Data penjualan Menu Eng (${getMenuEngPeriodLabel()}) tersimpan!`,
    silent
  );
}

function buildMenuEngCardsHtml() {
  const { items, popBenchmark } = getMenuEngineeringAnalysis();
  const qSearch = String(STATE.menuEngSearch || '').trim().toLowerCase();

  const visibleItems = items.filter(item => {
    const matchQuad = STATE.menuEngQuad === 'ALL' || item.quadrant === STATE.menuEngQuad;
    const matchSearch = !qSearch || item.name.toLowerCase().includes(qSearch) || item.category.toLowerCase().includes(qSearch);
    return matchQuad && matchSearch;
  });

  if (visibleItems.length === 0) {
    return `
      <div class="bg-white p-6 rounded-2xl text-center border border-stone-200 text-xs text-zinc-500">
        Tidak ada menu yang cocok dengan filter kuadran atau pencarian saat ini.
      </div>
    `;
  }

  return visibleItems.map(item => `
    <div class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 ${item.cardAccent} space-y-2.5">
      <div class="flex items-start justify-between gap-2.5">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span id="meBadge_${escHtml(item.id)}" class="text-[10px] px-2 py-0.5 rounded-full border font-bold ${item.badgeClass}">${item.badge}</span>
            <span class="text-[10px] px-2 py-0.5 rounded bg-stone-100 text-zinc-600 font-semibold">${escHtml(item.category)}</span>
          </div>
          <h3 class="text-sm font-bold text-zinc-900 mt-1.5 leading-snug">${escHtml(item.name)}</h3>
          <p class="text-[10px] text-zinc-500 mt-0.5">
            Jual <b>${formatRp(item.sellingPrice)}</b> • HPP <b>${formatRp(item.hpp)}</b>
          </p>
        </div>

        <div class="w-24 shrink-0">
          <label class="block text-[9px] font-bold text-amber-800 uppercase text-right mb-0.5">Terjual (Cup)</label>
          <input type="number" inputmode="numeric" value="${item.salesQty || ''}" placeholder="0"
            oninput="onMenuSalesInput('${_escJsMe(item.id)}', this.value)"
            class="w-full px-2.5 py-2 rounded-xl border-2 border-amber-400 bg-amber-50/50 text-sm font-extrabold text-right text-zinc-900 focus:outline-none focus:border-amber-600" />
        </div>
      </div>

      <div class="grid grid-cols-3 gap-1.5 pt-2 border-t border-stone-100 text-[11px]">
        <div class="p-2 rounded-xl bg-emerald-50/60">
          <span class="text-emerald-800 block text-[9px] font-bold">Margin / Cup</span>
          <b class="text-emerald-900">${formatRp(item.cm)}</b>
        </div>
        <div class="p-2 rounded-xl bg-stone-50">
          <span class="text-zinc-500 block text-[9px] font-bold">Sales Mix</span>
          <b id="meMix_${escHtml(item.id)}" class="text-zinc-900">${item.salesMix.toFixed(1)}%</b>
          <span id="meStd_${escHtml(item.id)}" class="block text-[8px] text-zinc-400">std ${popBenchmark.toFixed(0)}%</span>
        </div>
        <div class="p-2 rounded-xl bg-amber-50/60">
          <span class="text-amber-900 block text-[9px] font-bold">Total Profit</span>
          <b id="meProfit_${escHtml(item.id)}" class="text-zinc-900">${formatRp(item.totalProfit)}</b>
        </div>
      </div>

      <p id="meHint_${escHtml(item.id)}" class="text-[10px] leading-relaxed text-zinc-600 bg-stone-50 px-2.5 py-1.5 rounded-xl border border-stone-100">
        💡 ${item.actionHint}
      </p>
    </div>
  `).join('');
}

function updateMenuEngCardsOnly() {
  const box = document.getElementById('menuEngCardsContainer');
  if (box) box.innerHTML = buildMenuEngCardsHtml();
}

function renderMenuEngPage(main) {
  const { items, baseList, totalUnits, totalProfitAll, avgCm } = getMenuEngineeringAnalysis();
  const counts = {
    STAR: items.filter(x => x.quadrant === 'STAR').length,
    PLOWHORSE: items.filter(x => x.quadrant === 'PLOWHORSE').length,
    PUZZLE: items.filter(x => x.quadrant === 'PUZZLE').length,
    DOG: items.filter(x => x.quadrant === 'DOG').length
  };
  const periodLabel = getMenuEngPeriodLabel();
  const dynamicCats = ['ALL', ...new Set(
    (baseList && baseList.length > 0
      ? baseList.map(r => String(r.category || 'Signature').trim())
      : ['Signature', 'Coffee', 'Non-Coffee', 'Matcha & Tea', 'Mocktail', 'Seasonal']
    ).filter(Boolean)
  )];

  main.innerHTML = `
    <div class="grid grid-cols-3 gap-1 p-1 bg-stone-200 rounded-xl mb-3">
      <button onclick="STATE.masterSubTab='ingredients'; renderCurrentTab();"
        class="py-2 rounded-lg text-[11px] font-bold text-zinc-600">
        🧪 Master (${STATE.ingredients.length})
      </button>
      <button onclick="STATE.masterSubTab='recipes'; renderCurrentTab();"
        class="py-2 rounded-lg text-[11px] font-bold text-zinc-600">
        ☕ Resep (${STATE.recipes.length})
      </button>
      <button onclick="STATE.masterSubTab='menu_eng'; renderCurrentTab();"
        class="py-2 rounded-lg text-[11px] font-bold bg-white text-zinc-900 shadow-sm">
        📈 Menu Eng
      </button>
    </div>

    <section class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-zinc-900">📈 Menu Engineering Matrix</h2>
          <p class="text-[11px] text-zinc-500">Analisis Kasavana & Smith • <b>${periodLabel}</b></p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="syncMenuEngFromDailyPos()" title="Tarik total cup dari Penjualan Menu Harian"
            class="px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-bold active:scale-95">
            ↻ POS Harian
          </button>
          <button onclick="downloadMenuEngPdf()" class="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-[11px] font-bold active:scale-95">
            PDF
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <select onchange="setMenuEngPeriod(this.value, '${_escJsMe(STATE.menuEngYear)}')"
          class="px-2.5 py-2 rounded-xl border border-stone-300 bg-stone-50 text-xs font-bold">
          ${MENU_ENG_MONTH_NAMES.map((lbl, idx) => {
            const val = String(idx + 1).padStart(2, '0');
            return `<option value="${val}" ${val === STATE.menuEngMonth ? 'selected' : ''}>Bulan: ${lbl}</option>`;
          }).join('')}
        </select>
        <select onchange="setMenuEngPeriod('${_escJsMe(STATE.menuEngMonth)}', this.value)"
          class="px-2.5 py-2 rounded-xl border border-stone-300 bg-stone-50 text-xs font-bold">
          ${[2025, 2026, 2027, 2028].map(yr =>
            `<option value="${yr}" ${String(yr) === String(STATE.menuEngYear) ? 'selected' : ''}>Tahun: ${yr}</option>`
          ).join('')}
        </select>
      </div>

      <div class="grid grid-cols-3 gap-1.5 text-[11px]">
        <div class="p-2.5 rounded-xl bg-zinc-900 text-white">
          <span class="text-[9px] text-zinc-400 block">Total Terjual</span>
          <b id="meTotalUnits" class="text-xs text-amber-300">${formatNum(totalUnits)} cup</b>
        </div>
        <div class="p-2.5 rounded-xl bg-stone-50 border border-stone-200">
          <span class="text-zinc-500 block text-[9px] font-bold">Std Margin</span>
          <b id="meAvgCm" class="text-xs text-emerald-700">${formatRp(avgCm)}</b>
        </div>
        <div class="p-2.5 rounded-xl bg-stone-50 border border-stone-200">
          <span class="text-zinc-500 block text-[9px] font-bold">Total Profit</span>
          <b id="meTotalProfit" class="text-xs text-zinc-900">${formatRp(totalProfitAll)}</b>
        </div>
      </div>

      <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
        <span id="meAutoSaveStatus" class="text-[10px] font-bold text-emerald-700">✓ Tersimpan otomatis (${periodLabel})</span>
        <button onclick="saveMenuSalesToSheets(false)" class="text-[10px] font-bold text-amber-800 underline">Sync Sekarang</button>
      </div>

      <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        ${dynamicCats.map(cat => `
          <button onclick="STATE.menuEngCat='${_escJsMe(cat)}'; renderCurrentTab();"
            class="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${STATE.menuEngCat === cat ? 'bg-amber-600 text-white' : 'bg-stone-100 text-zinc-600'}">
            ${cat === 'ALL' ? 'Semua Kategori' : escHtml(cat)}
          </button>
        `).join('')}
      </div>

      <div class="relative flex items-center">
        <input id="menuEngSearchInput" type="text" value="${escHtml(STATE.menuEngSearch)}"
          oninput="STATE.menuEngSearch=this.value; updateMenuEngCardsOnly();"
          placeholder="Cari nama menu dari ESB POS..."
          class="w-full pl-3 pr-8 py-2 rounded-xl border border-stone-300 bg-stone-50 focus:bg-white text-xs focus:border-amber-600 focus:outline-none" />
        <button type="button" onclick="STATE.menuEngSearch=''; const el=document.getElementById('menuEngSearchInput'); if(el) el.value=''; updateMenuEngCardsOnly();"
          class="absolute right-2.5 text-zinc-400 text-xs font-bold">✕</button>
      </div>
    </section>

    <section class="mb-3">
      <div class="flex items-center justify-between mb-1.5 px-0.5">
        <span class="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Filter Kuadran Matriks 2×2</span>
        ${STATE.menuEngQuad !== 'ALL' ? `
          <button onclick="STATE.menuEngQuad='ALL'; renderCurrentTab();" class="text-[10px] font-bold text-amber-700 underline">
            Tampilkan Semua (${items.length})
          </button>
        ` : `<span class="text-[10px] text-zinc-400">Ketuk kotak untuk filter</span>`}
      </div>
      <div class="grid grid-cols-2 gap-2">
        <button onclick="STATE.menuEngQuad = STATE.menuEngQuad === 'PLOWHORSE' ? 'ALL' : 'PLOWHORSE'; renderCurrentTab();"
          class="p-2.5 rounded-2xl border text-left transition ${STATE.menuEngQuad === 'PLOWHORSE' ? 'bg-amber-600 text-white border-amber-700 shadow-sm' : 'bg-white border-amber-200 text-amber-950'}">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold">🐎 Plowhorse</span>
            <span id="meCount_PLOWHORSE" class="text-sm font-black">${counts.PLOWHORSE}</span>
          </div>
          <p class="text-[9px] mt-0.5 ${STATE.menuEngQuad === 'PLOWHORSE' ? 'text-amber-100' : 'text-zinc-500'}">Laris Tinggi • Margin Rendah</p>
        </button>

        <button onclick="STATE.menuEngQuad = STATE.menuEngQuad === 'STAR' ? 'ALL' : 'STAR'; renderCurrentTab();"
          class="p-2.5 rounded-2xl border text-left transition ${STATE.menuEngQuad === 'STAR' ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm' : 'bg-white border-emerald-200 text-emerald-950'}">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold">⭐ Star</span>
            <span id="meCount_STAR" class="text-sm font-black">${counts.STAR}</span>
          </div>
          <p class="text-[9px] mt-0.5 ${STATE.menuEngQuad === 'STAR' ? 'text-emerald-100' : 'text-zinc-500'}">Laris Tinggi • Margin Tinggi</p>
        </button>

        <button onclick="STATE.menuEngQuad = STATE.menuEngQuad === 'DOG' ? 'ALL' : 'DOG'; renderCurrentTab();"
          class="p-2.5 rounded-2xl border text-left transition ${STATE.menuEngQuad === 'DOG' ? 'bg-rose-600 text-white border-rose-700 shadow-sm' : 'bg-white border-rose-200 text-rose-950'}">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold">🐕 Dog</span>
            <span id="meCount_DOG" class="text-sm font-black">${counts.DOG}</span>
          </div>
          <p class="text-[9px] mt-0.5 ${STATE.menuEngQuad === 'DOG' ? 'text-rose-100' : 'text-zinc-500'}">Kurang Laris • Margin Rendah</p>
        </button>

        <button onclick="STATE.menuEngQuad = STATE.menuEngQuad === 'PUZZLE' ? 'ALL' : 'PUZZLE'; renderCurrentTab();"
          class="p-2.5 rounded-2xl border text-left transition ${STATE.menuEngQuad === 'PUZZLE' ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm' : 'bg-white border-indigo-200 text-indigo-950'}">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold">🧩 Puzzle</span>
            <span id="meCount_PUZZLE" class="text-sm font-black">${counts.PUZZLE}</span>
          </div>
          <p class="text-[9px] mt-0.5 ${STATE.menuEngQuad === 'PUZZLE' ? 'text-indigo-100' : 'text-zinc-500'}">Kurang Laris • Margin Tinggi</p>
        </button>
      </div>
    </section>

    ${items.length === 0 ? `
      <div class="bg-white p-8 rounded-2xl text-center border border-stone-200">
        <p class="text-xs text-zinc-500 mb-2.5">Belum ada data resep untuk dianalisis.</p>
        <button onclick="STATE.masterSubTab='recipes'; renderCurrentTab();" class="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">
          + Buat Resep HPP Dulu
        </button>
      </div>
    ` : `
      <section id="menuEngCardsContainer" class="space-y-2.5 mb-3">
        ${buildMenuEngCardsHtml()}
      </section>

      <button onclick="saveMenuSalesToSheets(false)" class="w-full py-3 rounded-2xl bg-zinc-900 text-white font-bold text-xs shadow-sm active:scale-95">
        Simpan & Sinkronkan Periode ${periodLabel}
      </button>
    `}
  `;
}

function downloadMenuEngPdf() {
  const doc = typeof createPdfDoc === 'function' ? createPdfDoc('l') : null;
  if (!doc) return;
  const periodLabel = getMenuEngPeriodLabel();
  const periodKey = getMenuEngPeriodKey();
  const { items, totalUnits, totalProfitAll, totalRevenueAll, avgCm, popBenchmark } = getMenuEngineeringAnalysis();

  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  doc.text(`QOSE COFFEE — LAPORAN MENU ENGINEERING MATRIX (${periodLabel.toUpperCase()})`, 12, 14);
  doc.setFontSize(8.5);
  doc.setFont(undefined, 'normal');
  doc.text(`Periode: ${periodLabel}  |  Total Terjual: ${formatNum(totalUnits)} cup  |  Total Omzet: ${formatRp(totalRevenueAll)}  |  Total Profit: ${formatRp(totalProfitAll)}  |  Std Margin: ${formatRp(avgCm)}  |  Std Popularitas: ${popBenchmark.toFixed(1)}%`, 12, 20);

  const body = items.map((it, idx) => [
    idx + 1,
    it.name,
    it.category,
    formatRp(it.sellingPrice),
    formatRp(it.hpp),
    formatRp(it.cm),
    formatNum(it.salesQty),
    it.salesMix.toFixed(1) + '%',
    formatRp(it.totalProfit),
    it.quadrant,
    it.actionHint
  ]);

  doc.autoTable({
    startY: 24,
    margin: { left: 10, right: 10 },
    head: [['No', 'Nama Menu', 'Kategori', 'Harga Jual', 'HPP', 'Margin/Cup', 'Terjual', 'Mix %', 'Total Profit', 'Kuadran', 'Rekomendasi Aksi']],
    body,
    styles: { fontSize: 7, cellPadding: 1.6 },
    headStyles: { fillColor: [28, 25, 23], textColor: 255, fontStyle: 'bold' },
    didParseCell: data => {
      if (data.section === 'body' && data.column.index === 9) {
        const q = data.cell.raw;
        data.cell.styles.fontStyle = 'bold';
        if (q === 'STAR') data.cell.styles.textColor = [4, 120, 87];
        else if (q === 'PLOWHORSE') data.cell.styles.textColor = [180, 83, 9];
        else if (q === 'PUZZLE') data.cell.styles.textColor = [67, 56, 202];
        else if (q === 'DOG') data.cell.styles.textColor = [190, 18, 60];
      }
    }
  });

  doc.save(`Menu-Engineering-Qose-${periodKey}.pdf`);
  showToast(`PDF Menu Engineering (${periodLabel}) berhasil diunduh`);
}

// Hook cleanly into existing Master & HPP tab
(function attachMenuEngineeringTab() {
  function wrapMasterTab() {
    const baseRender = window.renderMasterTab;
    if (typeof baseRender !== 'function' || baseRender._hasMenuEng) return;
    const wrapped = function(main) {
      if (STATE.masterSubTab === 'menu_eng') {
        renderMenuEngPage(main);
        return;
      }
      baseRender(main);
      const switcher = main.querySelector('.grid.grid-cols-2');
      if (switcher) {
        switcher.className = 'grid grid-cols-3 gap-1 p-1 bg-stone-200 rounded-xl mb-3';
        switcher.querySelectorAll('button').forEach(b => {
          b.className = b.className.replace('text-xs', 'text-[11px]');
        });
        const btn = document.createElement('button');
        btn.className = 'py-2 rounded-lg text-[11px] font-bold text-zinc-600';
        btn.textContent = '📈 Menu Eng';
        btn.onclick = () => { STATE.masterSubTab = 'menu_eng'; renderCurrentTab(); };
        switcher.appendChild(btn);
      }
    };
    wrapped._hasMenuEng = true;
    window.renderMasterTab = wrapped;
  }
  wrapMasterTab();
  window.addEventListener('DOMContentLoaded', wrapMasterTab);
})();
