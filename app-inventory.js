// ==================== DAILY & MONTHLY INVENTORY TAB (POS-DEDUCTION) ====================
STATE.dailyOnlyActive = Boolean(STATE.dailyOnlyActive);
STATE.dailyFilterOpen = STATE.dailyFilterOpen !== undefined ? Boolean(STATE.dailyFilterOpen) : true;
STATE.monthlyOnlyActive = Boolean(STATE.monthlyOnlyActive);
STATE.monthlyFilterOpen = STATE.monthlyFilterOpen !== undefined ? Boolean(STATE.monthlyFilterOpen) : true;
STATE.dailySubMode = STATE.dailySubMode || 'stock'; // 'stock' | 'sales'
STATE.dailySalesSearch = STATE.dailySalesSearch || '';
STATE.dailySalesCatFilter = STATE.dailySalesCatFilter || 'ALL';
STATE.draftDailySales = STATE.draftDailySales || {};

const _escJs = typeof escAttrJs === 'function'
  ? escAttrJs
  : (str) => escHtml(String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));

function _getTodayLocalSafe() {
  if (typeof getLocalTodayStr === 'function') return getLocalTodayStr();
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

if (!STATE.selectedDate) {
  STATE.selectedDate = _getTodayLocalSafe();
}

function normalizeInvDateStr(raw) {
  if (typeof normalizeDateToLocalYmd === 'function') return normalizeDateToLocalYmd(raw);
  if (!raw) return '';
  const s = String(raw).trim();
  if (s.includes('T')) {
    const dt = new Date(s);
    if (!isNaN(dt.getTime())) {
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    }
  }
  const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  return m ? `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}` : s.slice(0, 10);
}

function _matchIngRow(row, ingId, ingName) {
  const rId = String(row.ingId ?? row.ingredientId ?? row.idBahan ?? row.id ?? '').trim();
  const targetId = String(ingId ?? '').trim();
  if (rId && targetId && rId === targetId) return true;

  const rName = String(row.ingName ?? row.namaBahan ?? row.name ?? '').trim().toLowerCase();
  const targetName = String(ingName ?? '').trim().toLowerCase();
  if (rName && targetName && rName === targetName) return true;

  return false;
}

if (!Array.isArray(STATE.dailySales) || STATE.dailySales.length === 0) {
  try {
    const cachedSales = JSON.parse(localStorage.getItem('bvg_daily_sales_cache') || '[]');
    if (Array.isArray(cachedSales) && cachedSales.length > 0) {
      STATE.dailySales = cachedSales;
    }
  } catch (e) {
    STATE.dailySales = STATE.dailySales || [];
  }
}

function getDailySavedSummary(dateStr, ingId, ingName = '') {
  const targetDate = normalizeInvDateStr(dateStr);
  const resolvedName = ingName || ((STATE.ingredients || []).find(x => String(x.id) === String(ingId))?.name || '');

  const rows = (STATE.invDaily || []).filter(
    r => normalizeInvDateStr(r.date) === targetDate && _matchIngRow(r, ingId, resolvedName)
  );
  let inQty = 0;
  let outQty = 0;
  let posOutQty = 0;
  let manualOutQty = 0;
  let wasteQty = 0;
  const picMap = {};

  rows.forEach(r => {
    const rIn = Number(r.inQty ?? r.in ?? r.IN ?? 0) || 0;
    const rOut = Number(r.outQty ?? r.out ?? r.OUT ?? 0) || 0;
    const rWaste = Number(r.wasteQty ?? r.waste ?? r.WASTE ?? 0) || 0;
    const p = String(r.picName ?? r.pic ?? r.PIC ?? '').trim();
    const isPos = p.startsWith('POS Auto');

    inQty += rIn;
    outQty += rOut;
    if (isPos) posOutQty += rOut;
    else manualOutQty += rOut;
    wasteQty += rWaste;

    if (p && !isPos) {
      if (!picMap[p]) picMap[p] = { name: p, inQty: 0, outQty: 0, wasteQty: 0 };
      picMap[p].inQty += rIn;
      picMap[p].outQty += rOut;
      picMap[p].wasteQty += rWaste;
    }
  });

  const picLogs = Object.values(picMap);
  const picName = picLogs.map(x => x.name).join(' • ');
  return {
    inQty: Math.round(inQty * 10000) / 10000,
    outQty: Math.round(outQty * 10000) / 10000,
    posOutQty: Math.round(posOutQty * 10000) / 10000,
    manualOutQty: Math.round(manualOutQty * 10000) / 10000,
    wasteQty: Math.round(wasteQty * 10000) / 10000,
    netQty: Math.round((inQty - outQty - wasteQty) * 10000) / 10000,
    picName,
    picLogs
  };
}

// Hitung Closing Stock (CL) terakhir sebelum targetDate lintas tanggal & lintas bulan
function getDailyPrevCl(dateStr, ingId, ingName = '') {
  const targetDate = normalizeInvDateStr(dateStr);
  const targetMonth = targetDate.slice(0, 7);
  const ingKey = String(ingId).trim();
  const resolvedName = ingName || ((STATE.ingredients || []).find(x => String(x.id) === ingKey)?.name || '');

  // Cek apakah ada Stock Opname (SO) fisik pada bulan-bulan sebelumnya sebagai baseline akurat
  let baselineStock = 0;
  let cutoffDate = ''; // mutasi setelah cutoffDate akan dijumlahkan di atas baselineStock

  const validSoMonths = (STATE.invMonthly || [])
    .filter(m => {
      const mMon = String(m.monthKey || m.month || '').trim().slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(mMon) || mMon >= targetMonth) return false;
      const rawSo = m.soQty !== undefined ? m.soQty : m.so;
      if (rawSo === '' || rawSo === null || rawSo === undefined) return false;
      return _matchIngRow(m, ingKey, resolvedName);
    })
    .sort((a, b) => String(a.monthKey || a.month).localeCompare(String(b.monthKey || b.month)));

  if (validSoMonths.length > 0) {
    const latestSo = validSoMonths[validSoMonths.length - 1];
    const soMon = String(latestSo.monthKey || latestSo.month).trim().slice(0, 7);
    const rawSo = latestSo.soQty !== undefined ? latestSo.soQty : latestSo.so;
    baselineStock = Number(rawSo) || 0;
    cutoffDate = `${soMon}-31`;
  }

  const dateSet = new Set();
  (STATE.invDaily || []).forEach(r => {
    const d = normalizeInvDateStr(r.date);
    if (d && d < targetDate && (!cutoffDate || d > cutoffDate) && _matchIngRow(r, ingKey, resolvedName)) {
      dateSet.add(d);
    }
  });
  Object.keys(STATE.draftDaily || {}).forEach(k => {
    const [d, id] = k.split('__');
    const normD = normalizeInvDateStr(d);
    if (String(id).trim() === ingKey && normD && normD < targetDate && (!cutoffDate || normD > cutoffDate)) {
      dateSet.add(normD);
    }
  });

  let prevCl = baselineStock;
  Array.from(dateSet).sort().forEach(d => {
    const saved = getDailySavedSummary(d, ingKey, resolvedName);
    const draft = STATE.draftDaily[`${d}__${ingKey}`];
    if (draft) {
      const dIn = draft.inQty !== undefined ? Number(draft.inQty) : saved.inQty;
      const dWaste = draft.wasteQty !== undefined ? Number(draft.wasteQty) : saved.wasteQty;
      prevCl += dIn - saved.outQty - dWaste;
    } else {
      prevCl += saved.inQty - saved.outQty - saved.wasteQty;
    }
  });

  return Math.round(prevCl * 10000) / 10000;
}

function getDailyRecord(dateStr, ingId, ingName = '') {
  const normDate = normalizeInvDateStr(dateStr);
  const prevCl = getDailyPrevCl(normDate, ingId, ingName);
  const saved = getDailySavedSummary(normDate, ingId, ingName);
  const draft = STATE.draftDaily[`${normDate}__${ingId}`];
  if (draft) {
    const inQty = draft.inQty !== undefined ? (Number(draft.inQty) || 0) : saved.inQty;
    const outQty = saved.outQty;
    const wasteQty = draft.wasteQty !== undefined ? (Number(draft.wasteQty) || 0) : saved.wasteQty;
    return {
      prevCl,
      inQty,
      outQty,
      posOutQty: saved.posOutQty,
      wasteQty,
      clQty: Math.round((prevCl + inQty - outQty - wasteQty) * 10000) / 10000,
      picName: saved.picName,
      picLogs: saved.picLogs,
      isDirty: true
    };
  }
  return {
    prevCl,
    inQty: saved.inQty,
    outQty: saved.outQty,
    posOutQty: saved.posOutQty,
    wasteQty: saved.wasteQty,
    clQty: Math.round((prevCl + saved.inQty - saved.outQty - saved.wasteQty) * 10000) / 10000,
    picName: saved.picName,
    picLogs: saved.picLogs,
    isDirty: false
  };
}

// Selaraskan kalkulasi bulanan dengan carryover stok awal dari bulan sebelumnya
if (typeof getMonthlySummaryMap === 'function') {
  const _origGetMonthlySummaryMap = getMonthlySummaryMap;
  getMonthlySummaryMap = function(mKey) {
    const targetMonth = String(mKey || '').trim().slice(0, 7);
    const map = _origGetMonthlySummaryMap(targetMonth);
    const firstDayOfMonth = `${targetMonth}-01`;

    (STATE.ingredients || []).forEach(ing => {
      const s = map[ing.id];
      if (!s) return;
      const openingStock = getDailyPrevCl(firstDayOfMonth, ing.id, ing.name);
      const unitCost = typeof getIngUnitCost === 'function' ? getIngUnitCost(ing) : 0;
      s.openingStock = openingStock;
      s.totalCl = Math.round((openingStock + s.totalIn - s.totalOut - s.totalWaste) * 10000) / 10000;

      const draft = STATE.draftMonthly[`${targetMonth}__${ing.id}`];
      const activeSo = draft && draft.soQty !== undefined ? draft.soQty : s.soQty;
      if (activeSo !== '' && activeSo !== null && activeSo !== undefined) {
        const soNum = Number(activeSo) || 0;
        s.selisih = Math.round((soNum - s.totalCl) * 10000) / 10000;
        s.valueSo = soNum * unitCost;
      }
    });

    return map;
  };
}

function setDailyDateParts(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const maxDay = new Date(y, m, 0).getDate();
  const d = Math.min(Math.max(1, Number(day)), maxDay);
  STATE.selectedDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  STATE._userPickedDailyDate = true;
  renderCurrentTab();
}

function setMonthlyPeriodParts(year, month) {
  const [, , dStr] = STATE.selectedDate.split('-');
  setDailyDateParts(year, month, dStr || '01');
}

function countDailyDraftsForDate(dateStr) {
  const prefix = `${dateStr}__`;
  return Object.keys(STATE.draftDaily).filter(k => k.startsWith(prefix)).length;
}

function countDailySalesDraftsForDate(dateStr) {
  const prefix = `${dateStr}__`;
  return Object.keys(STATE.draftDailySales).filter(k => k.startsWith(prefix)).length;
}

function countMonthlyDraftsForMonth(mKey) {
  const prefix = `${mKey}__`;
  return Object.keys(STATE.draftMonthly).filter(k => k.startsWith(prefix)).length;
}

function isDiscreteUnit(unit) {
  const u = String(unit || '').trim().toLowerCase();
  return ['pcs', 'shot', 'scoop', 'pack', 'btl', 'botol', 'kaleng', 'box'].includes(u);
}

function updateDailyDirtyBadge() {
  const isSalesMode = STATE.dailySubMode === 'sales';
  const cnt = isSalesMode
    ? countDailySalesDraftsForDate(STATE.selectedDate)
    : countDailyDraftsForDate(STATE.selectedDate);

  const el = document.getElementById('dailyDirtyBadge');
  if (el) {
    if (cnt > 0) {
      el.textContent = `${cnt} diubah`;
      el.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300';
    } else {
      el.textContent = '✓ Tersinkron';
      el.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800';
    }
  }

  const stickyBar = document.getElementById('dailyStickySaveBar');
  const stickyCnt = document.getElementById('dailyStickyCount');
  if (stickyBar) {
    if (cnt > 0) {
      stickyBar.classList.remove('hidden');
      if (stickyCnt) {
        stickyCnt.textContent = isSalesMode
          ? `${cnt} menu siap dipotong ke stok`
          : `${cnt} bahan siap disimpan`;
      }
    } else {
      stickyBar.classList.add('hidden');
    }
  }
}

function stepDailyCellInput(ingId, field, delta) {
  if (field === 'outQty') return;
  const current = getDailyRecord(STATE.selectedDate, ingId);
  const curVal = Number(current[field]) || 0;
  const nextVal = Math.max(0, Math.round((curVal + delta) * 100) / 100);
  const inputEl = document.getElementById(`dailyInp_${field}_${ingId}`);
  if (inputEl) {
    inputEl.value = nextVal === 0 ? '' : nextVal;
  }
  onDailyCellInput(ingId, field, nextVal === 0 ? '' : String(nextVal));
}

function onDailyCellInput(ingId, field, rawVal) {
  if (field === 'outQty') return;
  const dateStr = STATE.selectedDate;
  const current = getDailyRecord(dateStr, ingId);
  const numVal = rawVal === '' ? 0 : (Number(rawVal) || 0);

  const updated = {
    inQty: field === 'inQty' ? numVal : current.inQty,
    wasteQty: field === 'wasteQty' ? numVal : current.wasteQty
  };

  STATE.draftDaily[`${dateStr}__${ingId}`] = updated;

  const cl = Math.round((current.prevCl + updated.inQty - current.outQty - updated.wasteQty) * 10000) / 10000;
  const clEl = document.getElementById(`dailyCl_${ingId}`);
  if (clEl) {
    clEl.textContent = formatNum(cl);
    clEl.className = `w-full px-2 py-2 rounded-xl border text-xs font-extrabold text-right ${
      cl < 0
        ? 'bg-rose-50 border-rose-300 text-rose-700'
        : 'bg-stone-100/90 border-stone-200 text-zinc-900'
    }`;
  }

  const cardEl = document.getElementById(`dailyCard_${ingId}`);
  if (cardEl) {
    cardEl.className = `bg-white p-3 rounded-2xl shadow-sm border transition ${
      cl < 0
        ? 'border-rose-300 bg-rose-50/20'
        : 'border-amber-400 bg-amber-50/10'
    }`;
  }

  updateDailyDirtyBadge();
}

function buildDailyListHtml() {
  const dateStr = STATE.selectedDate;
  const sorted = typeof getSortedIngredients === 'function'
    ? getSortedIngredients()
    : (STATE.ingredients || []);

  if (!Array.isArray(sorted) || sorted.length === 0) {
    return `
      <div class="bg-white p-6 rounded-2xl text-center border border-dashed border-stone-300 space-y-2.5">
        <p class="text-xs font-semibold text-zinc-600">Data master bahan baku belum termuat dari Google Sheets.</p>
        <button type="button" onclick="if(typeof syncAllData==='function'){syncAllData(true);}else{location.reload();}"
          class="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold shadow-sm active:scale-95">
          ↻ Sinkronkan Data Sekarang
        </button>
      </div>
    `;
  }

  const q = String(STATE.dailySearch || '').trim().toLowerCase();

  const filtered = sorted.filter(ing => {
    const matchCat = STATE.dailyCatFilter === 'ALL' || String(ing.subCategory || '') === STATE.dailyCatFilter;
    const matchQ = !q || String(ing.name || '').toLowerCase().includes(q) || String(ing.subCategory || '').toLowerCase().includes(q);
    if (!matchCat || !matchQ) return false;
    if (STATE.dailyOnlyActive) {
      const rec = getDailyRecord(dateStr, ing.id, ing.name);
      return rec.inQty !== 0 || rec.outQty !== 0 || rec.wasteQty !== 0 || rec.isDirty;
    }
    return true;
  });

  if (filtered.length === 0) {
    return `
      <div class="bg-white p-6 rounded-2xl text-center border border-dashed border-stone-200 space-y-2">
        <p class="text-xs text-zinc-500">
          ${STATE.dailyOnlyActive
            ? 'Belum ada bahan dengan mutasi IN, OUT, atau Waste pada tanggal ini.'
            : 'Tidak ada bahan baku yang cocok dengan filter pencarian.'}
        </p>
        ${STATE.dailyOnlyActive ? `
          <button type="button" onclick="STATE.dailyOnlyActive=false; renderCurrentTab();"
            class="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-[11px] font-bold">
            Tampilkan Semua Bahan (${sorted.length})
          </button>
        ` : ''}
      </div>
    `;
  }

  return filtered.map((ing, idx) => {
    const rec = getDailyRecord(dateStr, ing.id, ing.name);
    const isNeg = rec.clQty < 0;
    const hasActivity = rec.inQty !== 0 || rec.outQty !== 0 || rec.wasteQty !== 0 || rec.isDirty;
    const useStepper = isDiscreteUnit(ing.unit);

    const cardBorder = isNeg
      ? 'border-rose-300 bg-rose-50/20'
      : (rec.isDirty ? 'border-amber-400 bg-amber-50/10' : 'border-stone-200/90');

    let picBadgeLabel = '';
    if (rec.picLogs && rec.picLogs.length > 1) {
      picBadgeLabel = rec.picLogs.map(p => {
        const parts = [];
        if (p.inQty) parts.push(`+${formatNum(p.inQty)}`);
        if (p.wasteQty) parts.push(`W:${formatNum(p.wasteQty)}`);
        return `${p.name}${parts.length ? ` (${parts.join(',')})` : ''}`;
      }).join(' • ');
    } else if (rec.picName) {
      picBadgeLabel = rec.picName;
    }

    return `
      <div id="dailyCard_${escHtml(ing.id)}" class="bg-white p-3 rounded-2xl shadow-sm border ${cardBorder} transition">
        <div class="flex items-start justify-between gap-2 mb-2.5">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-bold text-zinc-400">#${idx + 1}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-md bg-stone-100 text-zinc-600 font-semibold">${escHtml(ing.subCategory)}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold">${escHtml(ing.unit)}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded-md ${rec.prevCl < 0 ? 'bg-rose-50 text-rose-700' : 'bg-stone-100 text-zinc-700'} font-bold">
                Awal: ${formatNum(rec.prevCl)}
              </span>
            </div>
            <h3 class="text-xs font-bold text-zinc-900 mt-1 leading-snug">${escHtml(ing.name)}</h3>
          </div>
          ${picBadgeLabel ? `
            <span class="text-[9px] px-2 py-0.5 rounded-full bg-stone-100 text-zinc-600 font-semibold shrink-0 max-w-[45%] truncate" title="${escHtml(picBadgeLabel)}">
              👤 ${escHtml(picBadgeLabel)}
            </span>
          ` : ''}
        </div>

        <div class="grid grid-cols-4 gap-1.5 items-end">
          <div>
            <label class="block text-[9px] font-extrabold text-emerald-700 uppercase mb-1">IN (+)</label>
            <input id="dailyInp_inQty_${escHtml(ing.id)}" type="number" step="any" inputmode="decimal"
              value="${hasActivity && rec.inQty !== 0 ? rec.inQty : ''}" placeholder="0"
              oninput="onDailyCellInput('${_escJs(ing.id)}', 'inQty', this.value)"
              class="w-full px-2 py-2 rounded-xl border border-emerald-300/90 bg-emerald-50/30 text-xs font-bold text-right text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-none" />
            ${useStepper ? `
              <div class="grid grid-cols-2 gap-1 mt-1">
                <button type="button" onclick="stepDailyCellInput('${_escJs(ing.id)}', 'inQty', -1)"
                  class="py-0.5 rounded-lg bg-stone-100 text-zinc-700 text-[10px] font-extrabold active:bg-stone-200">-</button>
                <button type="button" onclick="stepDailyCellInput('${_escJs(ing.id)}', 'inQty', 1)"
                  class="py-0.5 rounded-lg bg-emerald-100/80 text-emerald-800 text-[10px] font-extrabold active:bg-emerald-200">+</button>
              </div>
            ` : ''}
          </div>

          <div>
            <label class="block text-[9px] font-extrabold text-indigo-700 uppercase mb-1 text-right" title="Otomatis dari Penjualan Menu">
              OUT (POS)
            </label>
            <div class="w-full px-2 py-2 rounded-xl border border-indigo-200 bg-indigo-50/60 text-xs font-extrabold text-right text-indigo-900">
              ${formatNum(rec.outQty)}
            </div>
            ${useStepper ? `<div class="h-[22px] mt-1"></div>` : ''}
          </div>

          <div>
            <label class="block text-[9px] font-extrabold text-rose-700 uppercase mb-1">WASTE (-)</label>
            <input id="dailyInp_wasteQty_${escHtml(ing.id)}" type="number" step="any" inputmode="decimal"
              value="${hasActivity && rec.wasteQty !== 0 ? rec.wasteQty : ''}" placeholder="0"
              oninput="onDailyCellInput('${_escJs(ing.id)}', 'wasteQty', this.value)"
              class="w-full px-2 py-2 rounded-xl border border-rose-300/90 bg-rose-50/40 text-xs font-bold text-right text-rose-900 focus:border-rose-600 focus:bg-white focus:outline-none" />
            ${useStepper ? `
              <div class="grid grid-cols-2 gap-1 mt-1">
                <button type="button" onclick="stepDailyCellInput('${_escJs(ing.id)}', 'wasteQty', -1)"
                  class="py-0.5 rounded-lg bg-stone-100 text-zinc-700 text-[10px] font-extrabold active:bg-stone-200">-</button>
                <button type="button" onclick="stepDailyCellInput('${_escJs(ing.id)}', 'wasteQty', 1)"
                  class="py-0.5 rounded-lg bg-rose-100/80 text-rose-800 text-[10px] font-extrabold active:bg-rose-200">+</button>
              </div>
            ` : ''}
          </div>

          <div>
            <label class="block text-[9px] font-extrabold text-zinc-500 uppercase mb-1 text-right">CL (Sisa)</label>
            <div id="dailyCl_${escHtml(ing.id)}"
              class="w-full px-2 py-2 rounded-xl border text-xs font-extrabold text-right ${
                isNeg
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : 'bg-stone-100/90 border-stone-200 text-zinc-900'
              }">
              ${formatNum(rec.clQty)}
            </div>
            ${useStepper ? `<div class="h-[22px] mt-1"></div>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function updateDailyListOnly() {
  const el = document.getElementById('dailyListContainer');
  if (el) el.innerHTML = buildDailyListHtml();
}

// ==================== DAILY MENU SALES (POS AUTO-OUT) ====================
function getActiveNormalizedRecipes() {
  if (typeof getNormalizedRecipes === 'function') return getNormalizedRecipes();
  return Array.isArray(STATE.recipes) ? STATE.recipes : [];
}

function getSavedMenuSalesForDate(dateStr) {
  const targetDate = normalizeInvDateStr(dateStr);
  const map = {};
  (STATE.dailySales || []).forEach(s => {
    if (normalizeInvDateStr(s.date) === targetDate) {
      map[String(s.recipeId)] = {
        soldQty: Number(s.soldQty ?? s.qty ?? 0) || 0,
        picName: String(s.picName || '').trim()
      };
    }
  });
  return map;
}

function getEffectiveMenuSoldQty(dateStr, recipeId) {
  const draft = STATE.draftDailySales[`${dateStr}__${recipeId}`];
  if (draft !== undefined) return Number(draft) || 0;
  const savedMap = getSavedMenuSalesForDate(dateStr);
  return savedMap[String(recipeId)] ? savedMap[String(recipeId)].soldQty : 0;
}

function stepDailySalesInput(recipeId, delta) {
  const cur = getEffectiveMenuSoldQty(STATE.selectedDate, recipeId);
  const next = Math.max(0, Math.round(cur + delta));
  const inp = document.getElementById(`dailySalesInp_${recipeId}`);
  if (inp) inp.value = next === 0 ? '' : next;
  onDailySalesInput(recipeId, next === 0 ? '' : String(next));
}

function onDailySalesInput(recipeId, rawVal) {
  const dateStr = STATE.selectedDate;
  const numVal = rawVal === '' ? 0 : Math.max(0, Number(rawVal) || 0);
  STATE.draftDailySales[`${dateStr}__${recipeId}`] = numVal;

  const card = document.getElementById(`dailySalesCard_${recipeId}`);
  if (card) {
    card.className = `bg-white p-3 rounded-2xl shadow-sm border transition ${
      numVal > 0 ? 'border-indigo-400 bg-indigo-50/15' : 'border-stone-200/90'
    }`;
  }

  let totalCup = 0;
  getActiveNormalizedRecipes().forEach(rcp => {
    totalCup += getEffectiveMenuSoldQty(dateStr, rcp.id);
  });
  const totalEl = document.getElementById('dailySalesTotalCupBadge');
  if (totalEl) totalEl.textContent = `${formatNum(totalCup)} cup`;

  updateDailyDirtyBadge();
}

function buildDailySalesListHtml() {
  const dateStr = STATE.selectedDate;
  const recipes = getActiveNormalizedRecipes();
  const savedMap = getSavedMenuSalesForDate(dateStr);
  const q = String(STATE.dailySalesSearch || '').trim().toLowerCase();

  const filtered = recipes.filter(rcp => {
    const matchCat = STATE.dailySalesCatFilter === 'ALL' || String(rcp.category) === STATE.dailySalesCatFilter;
    const matchQ = !q || String(rcp.name).toLowerCase().includes(q) || String(rcp.category).toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  if (filtered.length === 0) {
    return `
      <div class="bg-white p-6 rounded-2xl text-center border border-dashed border-stone-200">
        <p class="text-xs text-zinc-500">Tidak ada menu yang cocok dengan filter pencarian.</p>
      </div>
    `;
  }

  return filtered.map((rcp, idx) => {
    const qty = getEffectiveMenuSoldQty(dateStr, rcp.id);
    const hasDraft = STATE.draftDailySales[`${dateStr}__${rcp.id}`] !== undefined;
    const savedInfo = savedMap[String(rcp.id)];
    const ingList = Array.isArray(rcp.items) ? rcp.items : (Array.isArray(rcp.ingredients) ? rcp.ingredients : []);
    const ingCount = ingList.length;

    return `
      <div id="dailySalesCard_${escHtml(rcp.id)}" class="bg-white p-3 rounded-2xl shadow-sm border ${
        hasDraft ? 'border-amber-400 bg-amber-50/15' : (qty > 0 ? 'border-indigo-300 bg-indigo-50/10' : 'border-stone-200/90')
      } transition">
        <div class="flex items-center justify-between gap-2.5">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-bold text-zinc-400">#${idx + 1}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-md bg-stone-100 text-zinc-600 font-semibold">${escHtml(rcp.category || 'Menu')}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded-md ${
                ingCount > 0 ? 'bg-indigo-50 text-indigo-700' : 'bg-rose-50 text-rose-700'
              } font-bold">
                ${ingCount > 0 ? `${ingCount} bahan resep` : '⚠️ Tanpa resep'}
              </span>
            </div>
            <h3 class="text-xs font-bold text-zinc-900 mt-1 leading-snug">${escHtml(rcp.name)}</h3>
            <p class="text-[10px] text-zinc-500 mt-0.5">
              ${formatRp(rcp.sellingPrice || 0)}
              ${savedInfo && savedInfo.picName ? ` • Input: <b>${escHtml(savedInfo.picName)}</b>` : ''}
            </p>
          </div>

          <div class="w-28 shrink-0">
            <label class="block text-[9px] font-extrabold text-indigo-700 uppercase text-right mb-1">Qty Terjual</label>
            <div class="flex items-center gap-1">
              <button type="button" onclick="stepDailySalesInput('${_escJs(rcp.id)}', -1)"
                class="w-7 h-8 rounded-xl bg-stone-100 text-zinc-700 text-xs font-extrabold active:bg-stone-200 shrink-0">-</button>
              <input id="dailySalesInp_${escHtml(rcp.id)}" type="number" min="0" step="1" inputmode="numeric"
                value="${qty > 0 ? qty : ''}" placeholder="0"
                oninput="onDailySalesInput('${_escJs(rcp.id)}', this.value)"
                class="w-full px-1.5 py-1.5 rounded-xl border border-indigo-300 bg-indigo-50/30 text-xs font-extrabold text-center text-zinc-900 focus:border-indigo-600 focus:bg-white focus:outline-none" />
              <button type="button" onclick="stepDailySalesInput('${_escJs(rcp.id)}', 1)"
                class="w-7 h-8 rounded-xl bg-indigo-100 text-indigo-800 text-xs font-extrabold active:bg-indigo-200 shrink-0">+</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function updateDailySalesListOnly() {
  const el = document.getElementById('dailySalesListContainer');
  if (el) el.innerHTML = buildDailySalesListHtml();
}

function scrollToDailyAuthSection() {
  const targetId = STATE.dailySubMode === 'sales' ? 'dailySalesAuthSaveSection' : 'dailyAuthSaveSection';
  const pinId = STATE.dailySubMode === 'sales' ? 'dailySalesAuth_pin' : 'dailyAuth_pin';
  const el = document.getElementById(targetId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const pinEl = document.getElementById(pinId);
    if (pinEl) setTimeout(() => pinEl.focus(), 350);
  }
}

function renderDailyTab(main) {
  if (!STATE.selectedDate) STATE.selectedDate = _getTodayLocalSafe();

  const allDaily = Array.isArray(STATE.invDaily) ? STATE.invDaily : [];
  const availableDates = [...new Set(allDaily.map(r => normalizeInvDateStr(r.date)).filter(Boolean))].sort();
  const latestAvailableDate = availableDates.length > 0 ? availableDates[availableDates.length - 1] : '';

  // Auto-lompat ke tanggal terakhir yang punya data saat pertama buka jika hari ini belum ada mutasi
  if (!STATE._userPickedDailyDate && latestAvailableDate) {
    const hasTodayData = allDaily.some(r => normalizeInvDateStr(r.date) === STATE.selectedDate);
    if (!hasTodayData) {
      STATE.selectedDate = latestAvailableDate;
    }
  }

  const [yStr, mStr, dStr] = STATE.selectedDate.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const isSalesMode = STATE.dailySubMode === 'sales';
  const dirtyCount = isSalesMode
    ? countDailySalesDraftsForDate(STATE.selectedDate)
    : countDailyDraftsForDate(STATE.selectedDate);

  const rowsOnSelectedDate = allDaily.filter(r => normalizeInvDateStr(r.date) === STATE.selectedDate);
  const uniquePics = [...new Set(rowsOnSelectedDate.map(r => String(r.picName || '').trim()).filter(Boolean))];

  const recipes = getActiveNormalizedRecipes();
  let totalCupSold = 0;
  recipes.forEach(rcp => {
    totalCupSold += getEffectiveMenuSoldQty(STATE.selectedDate, rcp.id);
  });

  const ingCats = typeof getAllIngredientCategories === 'function'
    ? getAllIngredientCategories()
    : (typeof SUB_CATEGORIES !== 'undefined' ? SUB_CATEGORIES : []);
  if (STATE.dailyCatFilter !== 'ALL' && !ingCats.includes(STATE.dailyCatFilter)) {
    STATE.dailyCatFilter = 'ALL';
  }
  const recipeCats = ['ALL', ...new Set(recipes.map(r => String(r.category || 'Signature').trim()).filter(Boolean))];

  main.innerHTML = `
    <section class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-zinc-900">Daily Inventory Bar</h2>
          <p class="text-[10px] text-zinc-500">
            ${rowsOnSelectedDate.length} mutasi tgl ini (Total ${allDaily.length} log)
            ${uniquePics.length > 0 ? `• PIC: <b class="text-zinc-700">${escHtml(uniquePics.join(', '))}</b>` : ''}
          </p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <span id="dailyDirtyBadge" class="text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
            dirtyCount > 0 ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-emerald-100 text-emerald-800'
          }">
            ${dirtyCount > 0 ? `${dirtyCount} diubah` : '✓ Tersinkron'}
          </span>
          <button type="button" onclick="STATE.dailyFilterOpen=!STATE.dailyFilterOpen; renderCurrentTab();"
            class="px-2 py-1 rounded-lg bg-stone-100 text-zinc-700 text-[10px] font-bold">
            ${STATE.dailyFilterOpen ? '▲ Tutup' : '▼ Filter'}
          </button>
        </div>
      </div>

      ${rowsOnSelectedDate.length === 0 ? `
        <div class="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-[11px]">
          ${allDaily.length === 0 ? `
            <span class="text-amber-950">⚠️ <b>0 log mutasi</b> diterima dari Google Sheets. Pastikan <b>Code.gs</b> mengirim data mutasi harian.</span>
          ` : `
            <span class="text-amber-950">Belum ada input di <b>${STATE.selectedDate}</b>. Stok awal tetap otomatis mengambil sisa akhir terakhir.</span>
            ${latestAvailableDate && latestAvailableDate !== STATE.selectedDate ? `
              <button type="button" onclick="STATE.selectedDate='${latestAvailableDate}'; STATE._userPickedDailyDate=true; renderCurrentTab();"
                class="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-bold shrink-0 active:scale-95">
                Buka ${latestAvailableDate}
              </button>
            ` : ''}
          `}
        </div>
      ` : ''}

      <div class="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-stone-100 border border-stone-200/80">
        <button type="button" onclick="STATE.dailySubMode='stock'; renderCurrentTab();"
          class="py-2 px-2 rounded-xl text-[11px] font-bold transition ${
            !isSalesMode ? 'bg-zinc-900 text-white shadow-sm' : 'text-zinc-600'
          }">
          Stok Bahan (IN & Waste)
        </button>
        <button type="button" onclick="STATE.dailySubMode='sales'; renderCurrentTab();"
          class="py-2 px-2 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1.5 ${
            isSalesMode ? 'bg-indigo-600 text-white shadow-sm' : 'text-zinc-600'
          }">
          <span>Penjualan Menu</span>
          <span id="dailySalesTotalCupBadge" class="px-1.5 py-0.5 rounded-full text-[9px] ${
            isSalesMode ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-800'
          }">${formatNum(totalCupSold)} cup</span>
        </button>
      </div>

      ${STATE.dailyFilterOpen ? `
        <div class="grid grid-cols-3 gap-1.5">
          <select onchange="setDailyDateParts('${yStr}', '${mStr}', this.value)"
            class="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold">
            ${Array.from({ length: 31 }, (_, i) => i + 1).map(d => {
              const val = String(d).padStart(2, '0');
              return `<option value="${val}" ${val === dStr ? 'selected' : ''}>Tgl ${d}</option>`;
            }).join('')}
          </select>
          <select onchange="setDailyDateParts('${yStr}', this.value, '${dStr}')"
            class="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold">
            ${months.map((lbl, idx) => {
              const val = String(idx + 1).padStart(2, '0');
              return `<option value="${val}" ${val === mStr ? 'selected' : ''}>${lbl}</option>`;
            }).join('')}
          </select>
          <select onchange="setDailyDateParts(this.value, '${mStr}', '${dStr}')"
            class="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold">
            ${[2025, 2026, 2027, 2028].map(yr =>
              `<option value="${yr}" ${String(yr) === yStr ? 'selected' : ''}>${yr}</option>`
            ).join('')}
          </select>
        </div>

        ${!isSalesMode ? `
          <div class="flex items-center gap-1.5">
            <div class="relative flex-1 flex items-center">
              <input id="dailySearchInput" type="text" value="${escHtml(STATE.dailySearch)}"
                oninput="STATE.dailySearch=this.value; updateDailyListOnly();"
                placeholder="Cari nama bahan..."
                class="w-full pl-3 pr-7 py-1.5 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white text-xs focus:border-amber-600 focus:outline-none" />
              <button type="button" onclick="STATE.dailySearch=''; const el=document.getElementById('dailySearchInput'); if(el) el.value=''; updateDailyListOnly();"
                class="absolute right-2 text-zinc-400 text-xs font-bold">✕</button>
            </div>
            <button type="button" onclick="STATE.dailyOnlyActive=!STATE.dailyOnlyActive; renderCurrentTab();"
              class="px-2.5 py-1.5 rounded-xl text-[10px] font-bold shrink-0 border ${
                STATE.dailyOnlyActive
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-stone-50 text-zinc-700 border-stone-200'
              }">
              ${STATE.dailyOnlyActive ? '✓ Ada Mutasi' : 'Ada Mutasi'}
            </button>
            <button type="button" onclick="downloadDailyPdf()" title="Download PDF Harian"
              class="px-2.5 py-1.5 rounded-xl bg-zinc-900 text-white text-[10px] font-bold shrink-0 active:scale-95">
              PDF
            </button>
          </div>

          <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            ${['ALL', ...ingCats].map(cat => `
              <button onclick="STATE.dailyCatFilter='${_escJs(cat)}'; renderCurrentTab();"
                class="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                  STATE.dailyCatFilter === cat ? 'bg-zinc-900 text-white' : 'bg-stone-100 text-zinc-600'
                }">
                ${cat === 'ALL' ? 'Semua' : escHtml(cat)}
              </button>
            `).join('')}
          </div>
        ` : `
          <div class="flex items-center gap-1.5">
            <div class="relative flex-1 flex items-center">
              <input id="dailySalesSearchInput" type="text" value="${escHtml(STATE.dailySalesSearch)}"
                oninput="STATE.dailySalesSearch=this.value; updateDailySalesListOnly();"
                placeholder="Cari nama menu terjual..."
                class="w-full pl-3 pr-7 py-1.5 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white text-xs focus:border-indigo-600 focus:outline-none" />
              <button type="button" onclick="STATE.dailySalesSearch=''; const el=document.getElementById('dailySalesSearchInput'); if(el) el.value=''; updateDailySalesListOnly();"
                class="absolute right-2 text-zinc-400 text-xs font-bold">✕</button>
            </div>
            <button type="button" onclick="downloadDailyPdf()" title="Download PDF Harian"
              class="px-2.5 py-1.5 rounded-xl bg-zinc-900 text-white text-[10px] font-bold shrink-0 active:scale-95">
              PDF
            </button>
          </div>

          <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            ${recipeCats.map(cat => `
              <button onclick="STATE.dailySalesCatFilter='${_escJs(cat)}'; renderCurrentTab();"
                class="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                  STATE.dailySalesCatFilter === cat ? 'bg-indigo-600 text-white' : 'bg-stone-100 text-zinc-600'
                }">
                ${cat === 'ALL' ? 'Semua Menu' : escHtml(cat)}
              </button>
            `).join('')}
          </div>
        `}
      ` : ''}
    </section>

    ${!isSalesMode ? `
      <section id="dailyListContainer" class="space-y-2 mb-3">
        ${buildDailyListHtml()}
      </section>

      <section id="dailyAuthSaveSection" class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200 space-y-2.5 mb-24">
        ${renderPicPinBoxHtml('dailyAuth', 'PIC Penginput IN & Waste Harian')}
        <button onclick="submitDailyInventoryBatch()"
          class="w-full py-3 rounded-2xl bg-amber-600 text-white font-bold text-xs shadow-sm active:scale-95">
          Simpan IN & Waste (${STATE.selectedDate})
        </button>
      </section>
    ` : `
      <div class="bg-indigo-50/80 border border-indigo-200 rounded-2xl px-3.5 py-2.5 mb-3 text-[11px] text-indigo-950">
        <b>Mode POS Deduction:</b> Isi jumlah penjualan per menu untuk tanggal <b>${STATE.selectedDate}</b>. Kolom <b>OUT</b> dan <b>CL</b> pada setiap bahan baku akan terpotong & terhubung otomatis.
      </div>

      <section id="dailySalesListContainer" class="space-y-2 mb-3">
        ${buildDailySalesListHtml()}
      </section>

      <section id="dailySalesAuthSaveSection" class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200 space-y-2.5 mb-24">
        ${renderPicPinBoxHtml('dailySalesAuth', 'PIC Penginput Penjualan Menu')}
        <button onclick="submitDailyMenuSalesBatch()"
          class="w-full py-3 rounded-2xl bg-indigo-600 text-white font-bold text-xs shadow-sm active:scale-95">
          Simpan Penjualan & Potong Stok Otomatis (${STATE.selectedDate})
        </button>
      </section>
    `}

    <div id="dailyStickySaveBar" class="${dirtyCount > 0 ? '' : 'hidden'} fixed bottom-20 left-0 right-0 z-20 px-3 pointer-events-none">
      <div class="max-w-lg mx-auto bg-zinc-900/95 backdrop-blur text-white px-3.5 py-2.5 rounded-2xl shadow-xl border border-white/10 flex items-center justify-between gap-2 pointer-events-auto">
        <span id="dailyStickyCount" class="text-[11px] font-bold text-amber-300">
          ${isSalesMode ? `${dirtyCount} menu siap dipotong ke stok` : `${dirtyCount} bahan siap disimpan`}
        </span>
        <button type="button" onclick="scrollToDailyAuthSection()"
          class="px-3 py-1.5 rounded-xl ${isSalesMode ? 'bg-indigo-600' : 'bg-amber-600'} text-white text-[11px] font-bold active:scale-95">
          Verifikasi & Simpan ↓
        </button>
      </div>
    </div>
  `;
}

async function submitDailyInventoryBatch() {
  const auth = getPicPinValues('dailyAuth');
  if (!auth) return;

  const dateStr = STATE.selectedDate;
  const sorted = getSortedIngredients();
  const entries = [];

  sorted.forEach(ing => {
    const draftKey = `${dateStr}__${ing.id}`;
    const draft = STATE.draftDaily[draftKey];

    if (draft) {
      const saved = getDailySavedSummary(dateStr, ing.id, ing.name);
      const rec = getDailyRecord(dateStr, ing.id, ing.name);
      const deltaIn = Math.round((rec.inQty - saved.inQty) * 10000) / 10000;
      const deltaWaste = Math.round((rec.wasteQty - saved.wasteQty) * 10000) / 10000;

      if (deltaIn !== 0 || deltaWaste !== 0) {
        entries.push({
          ingId: ing.id,
          ingName: ing.name,
          subCategory: ing.subCategory,
          unit: ing.unit,
          inQty: deltaIn,
          outQty: 0,
          wasteQty: deltaWaste
        });
      }
    }
  });

  if (entries.length === 0) {
    const prefix = `${dateStr}__`;
    Object.keys(STATE.draftDaily).forEach(k => {
      if (k.startsWith(prefix)) delete STATE.draftDaily[k];
    });
    renderCurrentTab();
    showToast('Tidak ada selisih perubahan IN atau Waste baru untuk disimpan.');
    return;
  }

  const ok = await postToBackend({
    action: 'saveDailyBatch',
    date: dateStr,
    picName: auth.picName,
    pin: auth.pin,
    entries
  }, `Log harian ${dateStr} (${entries.length} item) dicatat oleh ${auth.picName}!`);

  if (ok) {
    const prefix = `${dateStr}__`;
    Object.keys(STATE.draftDaily).forEach(k => {
      if (k.startsWith(prefix)) delete STATE.draftDaily[k];
    });
    renderCurrentTab();
  }
}

async function submitDailyMenuSalesBatch() {
  const auth = getPicPinValues('dailySalesAuth');
  if (!auth) return;

  const dateStr = STATE.selectedDate;
  const recipes = getActiveNormalizedRecipes();
  const sales = [];

  recipes.forEach(rcp => {
    const draftKey = `${dateStr}__${rcp.id}`;
    const hasDraft = STATE.draftDailySales[draftKey] !== undefined;
    const qty = getEffectiveMenuSoldQty(dateStr, rcp.id);
    if (hasDraft || qty > 0) {
      sales.push({
        recipeId: rcp.id,
        recipeName: rcp.name,
        category: rcp.category || 'Signature',
        soldQty: qty
      });
    }
  });

  if (sales.length === 0) {
    showToast('Isi minimal 1 menu terjual terlebih dahulu.');
    return;
  }

  const ok = await postToBackend({
    action: 'saveDailyMenuSales',
    date: dateStr,
    picName: auth.picName,
    pin: auth.pin,
    sales
  }, `Penjualan menu ${dateStr} tersimpan & OUT bahan terhitung otomatis!`);

  if (ok) {
    const prefix = `${dateStr}__`;
    Object.keys(STATE.draftDailySales).forEach(k => {
      if (k.startsWith(prefix)) delete STATE.draftDailySales[k];
    });
    try {
      localStorage.setItem('bvg_daily_sales_cache', JSON.stringify(STATE.dailySales || []));
    } catch (e) {}
    STATE.dailySubMode = 'stock';
    renderCurrentTab();
  }
}

// ==================== MONTHLY REKAP & STOCK OPNAME TAB ====================
function toggleMonthlyDetailCard(ingId) {
  const el = document.getElementById(`monthlyDetail_${ingId}`);
  const arrow = document.getElementById(`monthlyArrow_${ingId}`);
  if (!el) return;
  const hidden = el.classList.toggle('hidden');
  if (arrow) arrow.textContent = hidden ? '▼ Rincian Rp' : '▲ Tutup Rp';
}

function updateMonthlyDirtyBar() {
  const mKey = STATE.selectedDate.slice(0, 7);
  const cnt = countMonthlyDraftsForMonth(mKey);
  const bar = document.getElementById('monthlyStickySaveBar');
  const lbl = document.getElementById('monthlyStickyCount');
  if (bar) {
    if (cnt > 0) {
      bar.classList.remove('hidden');
      if (lbl) lbl.textContent = `${cnt} angka SO siap disimpan`;
    } else {
      bar.classList.add('hidden');
    }
  }
}

function scrollToMonthlyAuthSection() {
  const el = document.getElementById('monthlyAuthSaveSection');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const pinEl = document.getElementById('monthlyAuth_pin');
    if (pinEl) setTimeout(() => pinEl.focus(), 350);
  }
}

function onMonthlySoInput(ingId, rawVal) {
  const mKey = STATE.selectedDate.slice(0, 7);
  STATE.draftMonthly[`${mKey}__${ingId}`] = {
    soQty: rawVal === '' ? '' : (Number(rawVal) || 0)
  };

  const summaryMap = getMonthlySummaryMap(mKey);
  const s = summaryMap[ingId];
  const ing = STATE.ingredients.find(x => String(x.id) === String(ingId));
  const unitCost = getIngUnitCost(ing);
  const hasSo = rawVal !== '' && rawVal !== null && rawVal !== undefined;
  const soNum = hasSo ? (Number(rawVal) || 0) : 0;
  const selisih = hasSo ? (soNum - (s ? s.totalCl : 0)) : 0;
  const valSo = hasSo ? (soNum * unitCost) : 0;

  const selEl = document.getElementById(`monthlySelisih_${ingId}`);
  if (selEl) {
    selEl.textContent = hasSo ? formatNum(selisih) : '-';
    selEl.className = `font-extrabold ${
      !hasSo ? 'text-zinc-400' : (selisih < 0 ? 'text-rose-600' : (selisih > 0 ? 'text-amber-700' : 'text-emerald-700'))
    }`;
  }

  const valEl = document.getElementById(`monthlyValSo_${ingId}`);
  if (valEl) {
    valEl.textContent = hasSo ? formatRp(valSo) : 'Rp 0';
  }

  let grandTotal = 0;
  STATE.ingredients.forEach(item => {
    const itemSum = summaryMap[item.id];
    if (itemSum) grandTotal += itemSum.valueSo;
  });

  const grandEl = document.getElementById('monthlyGrandValSo');
  const hintEl = document.getElementById('monthlyLimitHint');
  const isOver = grandTotal > 20000000;
  if (grandEl) {
    grandEl.textContent = formatRp(grandTotal);
    grandEl.className = `text-base font-bold ${isOver ? 'text-rose-600' : 'text-emerald-700'}`;
  }
  if (hintEl) {
    hintEl.textContent = isOver
      ? '⚠️ Melebihi batas maksimal acuan Rp 20.000.000'
      : '✓ Aman di bawah batas maksimal Rp 20.000.000';
    hintEl.className = `text-[10px] font-bold ${isOver ? 'text-rose-600' : 'text-emerald-700'}`;
  }

  updateMonthlyDirtyBar();
}

function buildMonthlyListHtml() {
  const mKey = STATE.selectedDate.slice(0, 7);
  const sorted = getSortedIngredients();
  const summaryMap = getMonthlySummaryMap(mKey);
  const q = String(STATE.monthlySearch || '').trim().toLowerCase();

  const filtered = sorted.filter(ing => {
    const matchCat = STATE.monthlyCatFilter === 'ALL' || ing.subCategory === STATE.monthlyCatFilter;
    const matchQ = !q || ing.name.toLowerCase().includes(q) || ing.subCategory.toLowerCase().includes(q);
    if (!matchCat || !matchQ) return false;
    if (STATE.monthlyOnlyActive) {
      const s = summaryMap[ing.id] || {};
      const draft = STATE.draftMonthly[`${mKey}__${ing.id}`];
      const activeSo = draft && draft.soQty !== undefined ? draft.soQty : s.soQty;
      const hasSo = activeSo !== '' && activeSo !== null && activeSo !== undefined;
      return (s.openingStock || 0) !== 0 || (s.totalIn || 0) !== 0 || (s.totalOut || 0) !== 0 || (s.totalWaste || 0) !== 0 || hasSo;
    }
    return true;
  });

  if (filtered.length === 0) {
    return `
      <div class="bg-white p-6 rounded-2xl text-center border border-dashed border-stone-200 space-y-2">
        <p class="text-xs text-zinc-500">
          ${STATE.monthlyOnlyActive
            ? 'Belum ada bahan dengan mutasi atau SO pada periode ini.'
            : 'Tidak ada bahan baku yang cocok dengan pencarian.'}
        </p>
        ${STATE.monthlyOnlyActive ? `
          <button type="button" onclick="STATE.monthlyOnlyActive=false; renderCurrentTab();"
            class="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-[11px] font-bold">
            Tampilkan Semua Bahan
          </button>
        ` : ''}
      </div>
    `;
  }

  return filtered.map((ing, idx) => {
    const s = summaryMap[ing.id] || {
      openingStock: 0, totalIn: 0, totalOut: 0, totalWaste: 0, totalCl: 0,
      soQty: '', selisih: 0, pemakaianBar: 0, wasteCost: 0, valueSo: 0, picName: ''
    };
    const draft = STATE.draftMonthly[`${mKey}__${ing.id}`];
    const activeSo = draft && draft.soQty !== undefined ? draft.soQty : s.soQty;
    const hasSo = activeSo !== '' && activeSo !== null && activeSo !== undefined;
    const isNegCl = s.totalCl < 0;

    return `
      <div class="bg-white p-3.5 rounded-2xl shadow-sm border ${
        isNegCl ? 'border-rose-300 bg-rose-50/15' : (draft ? 'border-amber-400' : 'border-stone-200/90')
      } space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-bold text-zinc-400">#${idx + 1}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-md bg-stone-100 text-zinc-600 font-semibold">${escHtml(ing.subCategory)}</span>
              <span class="text-[10px] text-zinc-400 font-semibold">${escHtml(ing.unit)}</span>
              ${s.openingStock ? `<span class="text-[10px] px-1.5 py-0.5 rounded-md bg-stone-100 text-zinc-700 font-bold">Awal: ${formatNum(s.openingStock)}</span>` : ''}
            </div>
            <h3 class="text-xs font-bold text-zinc-900 mt-1 leading-snug">${escHtml(ing.name)}</h3>
          </div>
          <div class="w-24 shrink-0">
            <label class="block text-[9px] font-extrabold text-amber-800 uppercase text-right mb-0.5">SO Fisik (${escHtml(ing.unit)})</label>
            <input type="number" step="any" inputmode="decimal"
              value="${hasSo ? activeSo : ''}" placeholder="-"
              oninput="onMonthlySoInput('${_escJs(ing.id)}', this.value)"
              class="w-full px-2 py-1.5 rounded-xl border border-amber-400 bg-amber-50/50 text-xs font-extrabold text-right text-zinc-900 focus:border-amber-600 focus:bg-white focus:outline-none" />
          </div>
        </div>

        <div class="grid grid-cols-4 gap-1.5 pt-2 border-t border-stone-100 text-[11px]">
          <div class="px-2 py-1 rounded-lg bg-emerald-50/60">
            <span class="text-[9px] text-emerald-800 block font-bold">Total IN</span>
            <b class="text-zinc-900">${formatNum(s.totalIn)}</b>
          </div>
          <div class="px-2 py-1 rounded-lg bg-amber-50/60">
            <span class="text-[9px] text-amber-800 block font-bold">Total OUT</span>
            <b class="text-zinc-900">${formatNum(s.totalOut)}</b>
          </div>
          <div class="px-2 py-1 rounded-lg bg-rose-50/70">
            <span class="text-[9px] text-rose-800 block font-bold">Total Waste</span>
            <b class="text-rose-700">${formatNum(s.totalWaste)}</b>
          </div>
          <div class="px-2 py-1 rounded-lg ${isNegCl ? 'bg-rose-100/80' : 'bg-stone-100'}">
            <span class="text-[9px] text-zinc-600 block font-bold">Total CL</span>
            <b class="${isNegCl ? 'text-rose-700' : 'text-zinc-900'}">${formatNum(s.totalCl)}</b>
          </div>
        </div>

        <div class="flex items-center justify-between text-[10px] pt-0.5">
          <div class="flex items-center gap-3">
            <span class="text-zinc-500">Selisih: <b id="monthlySelisih_${escHtml(ing.id)}" class="font-extrabold ${
              !hasSo ? 'text-zinc-400' : (s.selisih < 0 ? 'text-rose-600' : (s.selisih > 0 ? 'text-amber-700' : 'text-emerald-700'))
            }">${hasSo ? formatNum(s.selisih) : '-'}</b></span>
            <span class="text-zinc-500">Val SO: <b id="monthlyValSo_${escHtml(ing.id)}" class="text-zinc-900">${formatRp(s.valueSo)}</b></span>
          </div>
          <button type="button" id="monthlyArrow_${escHtml(ing.id)}" onclick="toggleMonthlyDetailCard('${_escJs(ing.id)}')"
            class="text-amber-800 font-bold">
            ▼ Rincian Rp
          </button>
        </div>

        <div id="monthlyDetail_${escHtml(ing.id)}" class="hidden grid grid-cols-2 gap-1.5 text-[11px] pt-1 border-t border-stone-100">
          <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-50/50 border border-amber-100">
            <span class="text-[10px] text-amber-900">Pemakaian:</span>
            <b class="text-amber-900">${formatRp(s.pemakaianBar)}</b>
          </div>
          <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-rose-50/50 border border-rose-100">
            <span class="text-[10px] text-rose-900">Waste (Rp):</span>
            <b class="text-rose-700">${formatRp(s.wasteCost)}</b>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function updateMonthlyListOnly() {
  const el = document.getElementById('monthlyListContainer');
  if (el) el.innerHTML = buildMonthlyListHtml();
}

function renderMonthlyTab(main) {
  if (!STATE.selectedDate) STATE.selectedDate = _getTodayLocalSafe();
  const [yStr, mStr] = STATE.selectedDate.split('-');
  const mKey = `${yStr}-${mStr}`;
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const summaryMap = getMonthlySummaryMap(mKey);
  const dirtyCount = countMonthlyDraftsForMonth(mKey);
  const ingCats = typeof getAllIngredientCategories === 'function' ? getAllIngredientCategories() : SUB_CATEGORIES;

  let grandValueSo = 0;
  let grandPemakaian = 0;
  let grandWasteRp = 0;
  Object.values(summaryMap).forEach(s => {
    grandValueSo += s.valueSo;
    grandPemakaian += s.pemakaianBar;
    grandWasteRp += s.wasteCost;
  });

  const isOver = grandValueSo > 20000000;

  const monthLogs = (STATE.invMonthly || []).filter(m => String(m.monthKey) === mKey && m.picName);
  const lastSoLog = monthLogs.length > 0
    ? [...monthLogs].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0]
    : null;

  main.innerHTML = `
    <section class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-zinc-900">Rekap Bulanan & SO</h2>
          <p class="text-[10px] text-zinc-500">Periode ${mKey} ${lastSoLog ? `• SO: <b class="text-zinc-700">${escHtml(lastSoLog.picName)}</b>` : ''}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="downloadMonthlyPdf()" class="px-2.5 py-1.5 rounded-xl bg-zinc-900 text-white text-[10px] font-bold active:scale-95">
            PDF
          </button>
          <button type="button" onclick="STATE.monthlyFilterOpen=!STATE.monthlyFilterOpen; renderCurrentTab();"
            class="px-2 py-1.5 rounded-xl bg-stone-100 text-zinc-700 text-[10px] font-bold">
            ${STATE.monthlyFilterOpen ? '▲' : '▼ Filter'}
          </button>
        </div>
      </div>

      <div class="p-3 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold text-zinc-600">Total Value Stok Fisik (SO):</span>
          <span id="monthlyGrandValSo" class="text-base font-bold ${isOver ? 'text-rose-600' : 'text-emerald-700'}">
            ${formatRp(grandValueSo)}
          </span>
        </div>
        <p id="monthlyLimitHint" class="text-[10px] font-bold ${isOver ? 'text-rose-600' : 'text-emerald-700'}">
          ${isOver ? '⚠️ Melebihi batas maksimal acuan Rp 20.000.000' : '✓ Aman di bawah batas maksimal Rp 20.000.000'}
        </p>
        <div class="grid grid-cols-2 gap-2 pt-1.5 border-t border-stone-200 text-[11px]">
          <div>
            <span class="text-[10px] text-zinc-500 block">Total Pemakaian Bar</span>
            <b class="text-amber-900">${formatRp(grandPemakaian)}</b>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 block">Total Waste Bar</span>
            <b class="text-rose-700">${formatRp(grandWasteRp)}</b>
          </div>
        </div>
      </div>

      ${STATE.monthlyFilterOpen ? `
        <div class="grid grid-cols-2 gap-2">
          <select onchange="setMonthlyPeriodParts('${yStr}', this.value)"
            class="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold">
            ${months.map((lbl, idx) => {
              const val = String(idx + 1).padStart(2, '0');
              return `<option value="${val}" ${val === mStr ? 'selected' : ''}>Bulan: ${lbl}</option>`;
            }).join('')}
          </select>
          <select onchange="setMonthlyPeriodParts(this.value, '${mStr}')"
            class="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold">
            ${[2025, 2026, 2027, 2028].map(yr =>
              `<option value="${yr}" ${String(yr) === yStr ? 'selected' : ''}>Tahun: ${yr}</option>`
            ).join('')}
          </select>
        </div>

        <div class="flex items-center gap-1.5">
          <div class="relative flex-1 flex items-center">
            <input id="monthlySearchInput" type="text" value="${escHtml(STATE.monthlySearch)}"
              oninput="STATE.monthlySearch=this.value; updateMonthlyListOnly();"
              placeholder="Cari nama bahan baku..."
              class="w-full pl-3 pr-7 py-1.5 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white text-xs focus:border-amber-600 focus:outline-none" />
            <button type="button" onclick="STATE.monthlySearch=''; const el=document.getElementById('monthlySearchInput'); if(el) el.value=''; updateMonthlyListOnly();"
              class="absolute right-2 text-zinc-400 text-xs font-bold">✕</button>
          </div>
          <button type="button" onclick="STATE.monthlyOnlyActive=!STATE.monthlyOnlyActive; renderCurrentTab();"
            class="px-2.5 py-1.5 rounded-xl text-[10px] font-bold shrink-0 border ${
              STATE.monthlyOnlyActive
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-stone-50 text-zinc-700 border-stone-200'
            }">
            ${STATE.monthlyOnlyActive ? '✓ Ada Mutasi' : 'Ada Mutasi'}
          </button>
        </div>

        <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${['ALL', ...ingCats].map(cat => `
            <button onclick="STATE.monthlyCatFilter='${_escJs(cat)}'; renderCurrentTab();"
              class="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                STATE.monthlyCatFilter === cat ? 'bg-zinc-900 text-white' : 'bg-stone-100 text-zinc-600'
              }">
              ${cat === 'ALL' ? 'Semua' : escHtml(cat)}
            </button>
          `).join('')}
        </div>
      ` : ''}
    </section>

    <section id="monthlyListContainer" class="space-y-2.5 mb-3">
      ${buildMonthlyListHtml()}
    </section>

    <section id="monthlyAuthSaveSection" class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200 space-y-2.5 mb-24">
      ${renderPicPinBoxHtml('monthlyAuth', 'PIC Penginput Stock Opname (SO)')}
      <button onclick="submitMonthlyAuditBatch()"
        class="w-full py-3 rounded-2xl bg-zinc-900 text-white font-bold text-xs shadow-sm active:scale-95">
        Simpan Stock Opname (${mKey})
      </button>
    </section>

    <div id="monthlyStickySaveBar" class="${dirtyCount > 0 ? '' : 'hidden'} fixed bottom-20 left-0 right-0 z-20 px-3 pointer-events-none">
      <div class="max-w-lg mx-auto bg-zinc-900/95 backdrop-blur text-white px-3.5 py-2.5 rounded-2xl shadow-xl border border-white/10 flex items-center justify-between gap-2 pointer-events-auto">
        <span id="monthlyStickyCount" class="text-[11px] font-bold text-amber-300">${dirtyCount} angka SO siap disimpan</span>
        <button type="button" onclick="scrollToMonthlyAuthSection()"
          class="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-bold active:scale-95">
          Verifikasi & Simpan ↓
        </button>
      </div>
    </div>
  `;
}

async function submitMonthlyAuditBatch() {
  const auth = getPicPinValues('monthlyAuth');
  if (!auth) return;

  const mKey = STATE.selectedDate.slice(0, 7);
  const summaryMap = getMonthlySummaryMap(mKey);
  const entries = [];

  STATE.ingredients.forEach(ing => {
    const s = summaryMap[ing.id] || { soQty: '', pemakaianBar: 0 };
    const draft = STATE.draftMonthly[`${mKey}__${ing.id}`];
    const finalSo = draft && draft.soQty !== undefined ? draft.soQty : s.soQty;

    if (draft !== undefined || (finalSo !== '' && finalSo !== null && finalSo !== undefined) || s.pemakaianBar > 0) {
      entries.push({
        ingId: ing.id,
        soQty: finalSo === '' ? '' : Number(finalSo),
        pemakaianBar: Number(s.pemakaianBar) || 0
      });
    }
  });

  const ok = await postToBackend({
    action: 'saveMonthlyAudit',
    monthKey: mKey,
    picName: auth.picName,
    pin: auth.pin,
    entries
  }, `Stock Opname ${mKey} disimpan oleh ${auth.picName}!`);

  if (ok) {
    const prefix = `${mKey}__`;
    Object.keys(STATE.draftMonthly).forEach(k => {
      if (k.startsWith(prefix)) delete STATE.draftMonthly[k];
    });
    renderCurrentTab();
  }
}
