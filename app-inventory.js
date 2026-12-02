// ==================== DAILY & MONTHLY INVENTORY TAB ====================
STATE.dailyOnlyActive = Boolean(STATE.dailyOnlyActive);
STATE.dailyFilterOpen = STATE.dailyFilterOpen !== undefined ? Boolean(STATE.dailyFilterOpen) : true;
STATE.monthlyOnlyActive = Boolean(STATE.monthlyOnlyActive);
STATE.monthlyFilterOpen = STATE.monthlyFilterOpen !== undefined ? Boolean(STATE.monthlyFilterOpen) : true;

function getDailySavedSummary(dateStr, ingId) {
  const rows = (STATE.invDaily || []).filter(
    r => String(r.date).slice(0, 10) === dateStr && String(r.ingId) === String(ingId)
  );
  let inQty = 0;
  let outQty = 0;
  let wasteQty = 0;
  const picMap = {};

  rows.forEach(r => {
    const rIn = Number(r.inQty) || 0;
    const rOut = Number(r.outQty) || 0;
    const rWaste = Number(r.wasteQty) || 0;
    inQty += rIn;
    outQty += rOut;
    wasteQty += rWaste;

    const p = String(r.picName || '').trim();
    if (p) {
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
    wasteQty: Math.round(wasteQty * 10000) / 10000,
    netQty: Math.round((inQty - outQty - wasteQty) * 10000) / 10000,
    picName,
    picLogs
  };
}

function getDailyPrevCl(dateStr, ingId) {
  const mKey = String(dateStr || '').slice(0, 7);
  const targetDate = String(dateStr || '').slice(0, 10);
  const ingKey = String(ingId);

  const dateSet = new Set();
  (STATE.invDaily || []).forEach(r => {
    const d = String(r.date || '').slice(0, 10);
    if (String(r.ingId) === ingKey && d.slice(0, 7) === mKey && d < targetDate) {
      dateSet.add(d);
    }
  });
  Object.keys(STATE.draftDaily || {}).forEach(k => {
    const [d, id] = k.split('__');
    if (String(id) === ingKey && d && d.slice(0, 7) === mKey && d < targetDate) {
      dateSet.add(d);
    }
  });

  let prevCl = 0;
  dateSet.forEach(d => {
    const saved = getDailySavedSummary(d, ingKey);
    const draft = STATE.draftDaily[`${d}__${ingKey}`];
    if (draft) {
      prevCl += (Number(draft.inQty) || 0) - (Number(draft.outQty) || 0) - (Number(draft.wasteQty) || 0);
    } else {
      prevCl += saved.inQty - saved.outQty - saved.wasteQty;
    }
  });

  return Math.round(prevCl * 10000) / 10000;
}

function getDailyRecord(dateStr, ingId) {
  const prevCl = getDailyPrevCl(dateStr, ingId);
  const saved = getDailySavedSummary(dateStr, ingId);
  const draft = STATE.draftDaily[`${dateStr}__${ingId}`];
  if (draft) {
    const inQty = Number(draft.inQty) || 0;
    const outQty = Number(draft.outQty) || 0;
    const wasteQty = Number(draft.wasteQty) || 0;
    return {
      prevCl,
      inQty,
      outQty,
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
    wasteQty: saved.wasteQty,
    clQty: Math.round((prevCl + saved.inQty - saved.outQty - saved.wasteQty) * 10000) / 10000,
    picName: saved.picName,
    picLogs: saved.picLogs,
    isDirty: false
  };
}

function setDailyDateParts(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const maxDay = new Date(y, m, 0).getDate();
  const d = Math.min(Math.max(1, Number(day)), maxDay);
  STATE.selectedDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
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

function countMonthlyDraftsForMonth(mKey) {
  const prefix = `${mKey}__`;
  return Object.keys(STATE.draftMonthly).filter(k => k.startsWith(prefix)).length;
}

function isDiscreteUnit(unit) {
  const u = String(unit || '').trim().toLowerCase();
  return ['pcs', 'shot', 'scoop', 'pack', 'btl', 'botol', 'kaleng', 'box'].includes(u);
}

function updateDailyDirtyBadge() {
  const cnt = countDailyDraftsForDate(STATE.selectedDate);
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
      if (stickyCnt) stickyCnt.textContent = `${cnt} bahan siap disimpan`;
    } else {
      stickyBar.classList.add('hidden');
    }
  }
}

function stepDailyCellInput(ingId, field, delta) {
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
  const dateStr = STATE.selectedDate;
  const current = getDailyRecord(dateStr, ingId);
  const numVal = rawVal === '' ? 0 : (Number(rawVal) || 0);

  const updated = {
    inQty: field === 'inQty' ? numVal : current.inQty,
    outQty: field === 'outQty' ? numVal : current.outQty,
    wasteQty: field === 'wasteQty' ? numVal : current.wasteQty
  };

  STATE.draftDaily[`${dateStr}__${ingId}`] = updated;

  const cl = Math.round((current.prevCl + updated.inQty - updated.outQty - updated.wasteQty) * 10000) / 10000;
  const clEl = document.getElementById(`dailyCl_${ingId}`);
  if (clEl) {
    clEl.textContent = formatNum(cl);
    clEl.className = `w-full px-2 py-2 rounded-xl border text-xs font-extrabold text-right ${
      cl < 0
        ? 'bg-rose-50 border-rose-300 text-rose-700'
        : 'bg-stone-100/90 border-stone-200 text-stone-900'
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
  const sorted = getSortedIngredients();
  const q = String(STATE.dailySearch || '').trim().toLowerCase();

  const filtered = sorted.filter(ing => {
    const matchCat = STATE.dailyCatFilter === 'ALL' || ing.subCategory === STATE.dailyCatFilter;
    const matchQ = !q || ing.name.toLowerCase().includes(q) || ing.subCategory.toLowerCase().includes(q);
    if (!matchCat || !matchQ) return false;
    if (STATE.dailyOnlyActive) {
      const rec = getDailyRecord(dateStr, ing.id);
      return rec.inQty !== 0 || rec.outQty !== 0 || rec.wasteQty !== 0 || rec.isDirty;
    }
    return true;
  });

  if (filtered.length === 0) {
    return `
      <div class="bg-white p-6 rounded-2xl text-center border border-dashed border-stone-200 space-y-2">
        <p class="text-xs text-stone-500">
          ${STATE.dailyOnlyActive
            ? 'Belum ada bahan yang diisi pada tanggal ini.'
            : 'Tidak ada bahan baku yang cocok dengan filter pencarian.'}
        </p>
        ${STATE.dailyOnlyActive ? `
          <button type="button" onclick="STATE.dailyOnlyActive=false; renderCurrentTab();"
            class="px-3 py-1.5 rounded-xl bg-stone-900 text-white text-[11px] font-bold">
            Tampilkan Semua Bahan
          </button>
        ` : ''}
      </div>
    `;
  }

  return filtered.map((ing, idx) => {
    const rec = getDailyRecord(dateStr, ing.id);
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
        if (p.outQty) parts.push(`-${formatNum(p.outQty)}`);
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
              <span class="text-[10px] font-bold text-stone-400">#${idx + 1}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 font-semibold">${escHtml(ing.subCategory)}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold">${escHtml(ing.unit)}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded-md ${rec.prevCl < 0 ? 'bg-rose-50 text-rose-700' : 'bg-stone-100 text-stone-600'} font-bold">
                Awal: ${formatNum(rec.prevCl)}
              </span>
            </div>
            <h3 class="text-xs font-extrabold text-stone-900 mt-1 leading-snug">${escHtml(ing.name)}</h3>
          </div>
          ${picBadgeLabel ? `
            <span class="text-[9px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-semibold shrink-0 max-w-[45%] truncate" title="${escHtml(picBadgeLabel)}">
              👤 ${escHtml(picBadgeLabel)}
            </span>
          ` : ''}
        </div>

        <div class="grid grid-cols-4 gap-1.5 items-end">
          <div>
            <label class="block text-[9px] font-extrabold text-emerald-700 uppercase mb-1">IN (+)</label>
            <input id="dailyInp_inQty_${escHtml(ing.id)}" type="number" step="any" inputmode="decimal"
              value="${hasActivity && rec.inQty !== 0 ? rec.inQty : ''}" placeholder="0"
              oninput="onDailyCellInput('${escHtml(ing.id)}', 'inQty', this.value)"
              class="w-full px-2 py-2 rounded-xl border border-emerald-300/90 bg-emerald-50/30 text-xs font-bold text-right text-stone-900 focus:border-emerald-600 focus:bg-white focus:outline-none" />
            ${useStepper ? `
              <div class="grid grid-cols-2 gap-1 mt-1">
                <button type="button" onclick="stepDailyCellInput('${escHtml(ing.id)}', 'inQty', -1)"
                  class="py-0.5 rounded-lg bg-stone-100 text-stone-700 text-[10px] font-extrabold active:bg-stone-200">-</button>
                <button type="button" onclick="stepDailyCellInput('${escHtml(ing.id)}', 'inQty', 1)"
                  class="py-0.5 rounded-lg bg-emerald-100/80 text-emerald-800 text-[10px] font-extrabold active:bg-emerald-200">+</button>
              </div>
            ` : ''}
          </div>

          <div>
            <label class="block text-[9px] font-extrabold text-amber-800 uppercase mb-1">OUT (-)</label>
            <input id="dailyInp_outQty_${escHtml(ing.id)}" type="number" step="any" inputmode="decimal"
              value="${hasActivity && rec.outQty !== 0 ? rec.outQty : ''}" placeholder="0"
              oninput="onDailyCellInput('${escHtml(ing.id)}', 'outQty', this.value)"
              class="w-full px-2 py-2 rounded-xl border border-amber-300/90 bg-amber-50/30 text-xs font-bold text-right text-stone-900 focus:border-amber-600 focus:bg-white focus:outline-none" />
            ${useStepper ? `
              <div class="grid grid-cols-2 gap-1 mt-1">
                <button type="button" onclick="stepDailyCellInput('${escHtml(ing.id)}', 'outQty', -1)"
                  class="py-0.5 rounded-lg bg-stone-100 text-stone-700 text-[10px] font-extrabold active:bg-stone-200">-</button>
                <button type="button" onclick="stepDailyCellInput('${escHtml(ing.id)}', 'outQty', 1)"
                  class="py-0.5 rounded-lg bg-amber-100/80 text-amber-900 text-[10px] font-extrabold active:bg-amber-200">+</button>
              </div>
            ` : ''}
          </div>

          <div>
            <label class="block text-[9px] font-extrabold text-rose-700 uppercase mb-1">WASTE (-)</label>
            <input id="dailyInp_wasteQty_${escHtml(ing.id)}" type="number" step="any" inputmode="decimal"
              value="${hasActivity && rec.wasteQty !== 0 ? rec.wasteQty : ''}" placeholder="0"
              oninput="onDailyCellInput('${escHtml(ing.id)}', 'wasteQty', this.value)"
              class="w-full px-2 py-2 rounded-xl border border-rose-300/90 bg-rose-50/40 text-xs font-bold text-right text-rose-900 focus:border-rose-600 focus:bg-white focus:outline-none" />
            ${useStepper ? `
              <div class="grid grid-cols-2 gap-1 mt-1">
                <button type="button" onclick="stepDailyCellInput('${escHtml(ing.id)}', 'wasteQty', -1)"
                  class="py-0.5 rounded-lg bg-stone-100 text-stone-700 text-[10px] font-extrabold active:bg-stone-200">-</button>
                <button type="button" onclick="stepDailyCellInput('${escHtml(ing.id)}', 'wasteQty', 1)"
                  class="py-0.5 rounded-lg bg-rose-100/80 text-rose-800 text-[10px] font-extrabold active:bg-rose-200">+</button>
              </div>
            ` : ''}
          </div>

          <div>
            <label class="block text-[9px] font-extrabold text-stone-500 uppercase mb-1 text-right">CL (Sisa)</label>
            <div id="dailyCl_${escHtml(ing.id)}"
              class="w-full px-2 py-2 rounded-xl border text-xs font-extrabold text-right ${
                isNeg
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : 'bg-stone-100/90 border-stone-200 text-stone-900'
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

function scrollToDailyAuthSection() {
  const el = document.getElementById('dailyAuthSaveSection');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const pinEl = document.getElementById('dailyAuth_pin');
    if (pinEl) setTimeout(() => pinEl.focus(), 350);
  }
}

function renderDailyTab(main) {
  const [yStr, mStr, dStr] = STATE.selectedDate.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const dirtyCount = countDailyDraftsForDate(STATE.selectedDate);

  const dayLogs = STATE.invDaily.filter(r => String(r.date).slice(0, 10) === STATE.selectedDate && r.picName);
  const uniquePics = [...new Set(dayLogs.map(r => String(r.picName).trim()).filter(Boolean))];

  main.innerHTML = `
    <section class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-extrabold text-stone-900">📋 Daily Inventory Bar</h2>
          <p class="text-[10px] text-stone-500">CL = Awal + IN - OUT - WASTE ${uniquePics.length > 0 ? `• PIC: <b class="text-stone-700">${escHtml(uniquePics.join(', '))}</b>` : ''}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <span id="dailyDirtyBadge" class="text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
            dirtyCount > 0 ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-emerald-100 text-emerald-800'
          }">
            ${dirtyCount > 0 ? `${dirtyCount} diubah` : '✓ Tersinkron'}
          </span>
          <button type="button" onclick="STATE.dailyFilterOpen=!STATE.dailyFilterOpen; renderCurrentTab();"
            class="px-2 py-1 rounded-lg bg-stone-100 text-stone-700 text-[10px] font-bold">
            ${STATE.dailyFilterOpen ? '▲ Tutup' : '▼ Filter'}
          </button>
        </div>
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

        <div class="flex items-center gap-1.5">
          <div class="relative flex-1 flex items-center">
            <input id="dailySearchInput" type="text" value="${escHtml(STATE.dailySearch)}"
              oninput="STATE.dailySearch=this.value; updateDailyListOnly();"
              placeholder="Cari nama bahan..."
              class="w-full pl-3 pr-7 py-1.5 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white text-xs focus:border-amber-600 focus:outline-none" />
            <button type="button" onclick="STATE.dailySearch=''; const el=document.getElementById('dailySearchInput'); if(el) el.value=''; updateDailyListOnly();"
              class="absolute right-2 text-stone-400 text-xs font-bold">✕</button>
          </div>
          <button type="button" onclick="STATE.dailyOnlyActive=!STATE.dailyOnlyActive; renderCurrentTab();"
            class="px-2.5 py-1.5 rounded-xl text-[10px] font-bold shrink-0 border ${
              STATE.dailyOnlyActive
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-stone-50 text-stone-700 border-stone-200'
            }">
            ${STATE.dailyOnlyActive ? '✓ Diisi Saja' : 'Diisi Saja'}
          </button>
          <button type="button" onclick="downloadDailyPdf()" title="Download PDF Harian"
            class="px-2.5 py-1.5 rounded-xl bg-stone-900 text-white text-[10px] font-bold shrink-0 active:scale-95">
            📄 PDF
          </button>
        </div>

        <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${['ALL', ...SUB_CATEGORIES].map(cat => `
            <button onclick="STATE.dailyCatFilter='${cat}'; renderCurrentTab();"
              class="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                STATE.dailyCatFilter === cat ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
              }">
              ${cat === 'ALL' ? 'Semua' : cat}
            </button>
          `).join('')}
        </div>
      ` : ''}
    </section>

    <section id="dailyListContainer" class="space-y-2 mb-3">
      ${buildDailyListHtml()}
    </section>

    <!-- Verifikasi PIC + PIN & Simpan Daily Inventory -->
    <section id="dailyAuthSaveSection" class="bg-white p-3.5 rounded-2xl shadow-md border border-stone-200 space-y-2.5 mb-14">
      ${renderPicPinBoxHtml('dailyAuth', 'PIC Penginput Daily Inventory')}
      <button onclick="submitDailyInventoryBatch()"
        class="w-full py-3 rounded-2xl bg-amber-600 text-white font-extrabold text-xs shadow-md active:scale-95">
        💾 Simpan Data Harian (${STATE.selectedDate})
      </button>
    </section>

    <!-- Sticky Bottom Bar saat ada draft perubahan -->
    <div id="dailyStickySaveBar" class="${dirtyCount > 0 ? '' : 'hidden'} fixed bottom-16 left-0 right-0 z-40 px-3 pointer-events-none">
      <div class="max-w-lg mx-auto bg-stone-900/95 backdrop-blur text-white px-3.5 py-2.5 rounded-2xl shadow-xl border border-white/10 flex items-center justify-between gap-2 pointer-events-auto">
        <span id="dailyStickyCount" class="text-[11px] font-bold text-amber-300">${dirtyCount} bahan siap disimpan</span>
        <button type="button" onclick="scrollToDailyAuthSection()"
          class="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-extrabold active:scale-95">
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
      const saved = getDailySavedSummary(dateStr, ing.id);
      const rec = getDailyRecord(dateStr, ing.id);
      const deltaIn = Math.round((rec.inQty - saved.inQty) * 10000) / 10000;
      const deltaOut = Math.round((rec.outQty - saved.outQty) * 10000) / 10000;
      const deltaWaste = Math.round((rec.wasteQty - saved.wasteQty) * 10000) / 10000;

      if (deltaIn !== 0 || deltaOut !== 0 || deltaWaste !== 0) {
        entries.push({
          ingId: ing.id,
          ingName: ing.name,
          subCategory: ing.subCategory,
          unit: ing.unit,
          inQty: deltaIn,
          outQty: deltaOut,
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
    showToast('Tidak ada selisih perubahan angka baru untuk disimpan.');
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
      !hasSo ? 'text-stone-400' : (selisih < 0 ? 'text-rose-600' : (selisih > 0 ? 'text-amber-700' : 'text-emerald-700'))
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
    grandEl.className = `text-base font-extrabold ${isOver ? 'text-rose-600' : 'text-emerald-700'}`;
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
      return (s.totalIn || 0) !== 0 || (s.totalOut || 0) !== 0 || (s.totalWaste || 0) !== 0 || hasSo;
    }
    return true;
  });

  if (filtered.length === 0) {
    return `
      <div class="bg-white p-6 rounded-2xl text-center border border-dashed border-stone-200 space-y-2">
        <p class="text-xs text-stone-500">
          ${STATE.monthlyOnlyActive
            ? 'Belum ada bahan dengan mutasi atau SO pada periode ini.'
            : 'Tidak ada bahan baku yang cocok dengan pencarian.'}
        </p>
        ${STATE.monthlyOnlyActive ? `
          <button type="button" onclick="STATE.monthlyOnlyActive=false; renderCurrentTab();"
            class="px-3 py-1.5 rounded-xl bg-stone-900 text-white text-[11px] font-bold">
            Tampilkan Semua Bahan
          </button>
        ` : ''}
      </div>
    `;
  }

  return filtered.map((ing, idx) => {
    const s = summaryMap[ing.id] || {
      totalIn: 0, totalOut: 0, totalWaste: 0, totalCl: 0,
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
              <span class="text-[10px] font-bold text-stone-400">#${idx + 1}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 font-semibold">${escHtml(ing.subCategory)}</span>
              <span class="text-[10px] text-stone-400 font-semibold">${escHtml(ing.unit)}</span>
            </div>
            <h3 class="text-xs font-extrabold text-stone-900 mt-1 leading-snug">${escHtml(ing.name)}</h3>
          </div>
          <div class="w-24 shrink-0">
            <label class="block text-[9px] font-extrabold text-amber-800 uppercase text-right mb-0.5">SO Fisik (${escHtml(ing.unit)})</label>
            <input type="number" step="any" inputmode="decimal"
              value="${hasSo ? activeSo : ''}" placeholder="-"
              oninput="onMonthlySoInput('${escHtml(ing.id)}', this.value)"
              class="w-full px-2 py-1.5 rounded-xl border border-amber-400 bg-amber-50/50 text-xs font-extrabold text-right text-stone-900 focus:border-amber-600 focus:bg-white focus:outline-none" />
          </div>
        </div>

        <!-- Baris Ringkas: Total IN, OUT, Waste, CL -->
        <div class="grid grid-cols-4 gap-1.5 pt-2 border-t border-stone-100 text-[11px]">
          <div class="px-2 py-1 rounded-lg bg-emerald-50/60">
            <span class="text-[9px] text-emerald-800 block font-bold">Total IN</span>
            <b class="text-stone-900">${formatNum(s.totalIn)}</b>
          </div>
          <div class="px-2 py-1 rounded-lg bg-amber-50/60">
            <span class="text-[9px] text-amber-800 block font-bold">Total OUT</span>
            <b class="text-stone-900">${formatNum(s.totalOut)}</b>
          </div>
          <div class="px-2 py-1 rounded-lg bg-rose-50/70">
            <span class="text-[9px] text-rose-800 block font-bold">Total Waste</span>
            <b class="text-rose-700">${formatNum(s.totalWaste)}</b>
          </div>
          <div class="px-2 py-1 rounded-lg ${isNegCl ? 'bg-rose-100/80' : 'bg-stone-100'}">
            <span class="text-[9px] text-stone-600 block font-bold">Total CL</span>
            <b class="${isNegCl ? 'text-rose-700' : 'text-stone-900'}">${formatNum(s.totalCl)}</b>
          </div>
        </div>

        <!-- Strip Selisih & Tombol Expand Rincian Rupiah -->
        <div class="flex items-center justify-between text-[10px] pt-0.5">
          <div class="flex items-center gap-3">
            <span class="text-stone-500">Selisih: <b id="monthlySelisih_${escHtml(ing.id)}" class="font-extrabold ${
              !hasSo ? 'text-stone-400' : (s.selisih < 0 ? 'text-rose-600' : (s.selisih > 0 ? 'text-amber-700' : 'text-emerald-700'))
            }">${hasSo ? formatNum(s.selisih) : '-'}</b></span>
            <span class="text-stone-500">Val SO: <b id="monthlyValSo_${escHtml(ing.id)}" class="text-stone-900">${formatRp(s.valueSo)}</b></span>
          </div>
          <button type="button" id="monthlyArrow_${escHtml(ing.id)}" onclick="toggleMonthlyDetailCard('${escHtml(ing.id)}')"
            class="text-amber-800 font-bold">
            ▼ Rincian Rp
          </button>
        </div>

        <!-- Rincian Rupiah (Expandable) -->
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
  const [yStr, mStr] = STATE.selectedDate.split('-');
  const mKey = `${yStr}-${mStr}`;
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const summaryMap = getMonthlySummaryMap(mKey);
  const dirtyCount = countMonthlyDraftsForMonth(mKey);

  let grandValueSo = 0;
  let grandPemakaian = 0;
  let grandWasteRp = 0;
  Object.values(summaryMap).forEach(s => {
    grandValueSo += s.valueSo;
    grandPemakaian += s.pemakaianBar;
    grandWasteRp += s.wasteCost;
  });

  const isOver = grandValueSo > 20000000;

  const monthLogs = STATE.invMonthly.filter(m => String(m.monthKey) === mKey && m.picName);
  const lastSoLog = monthLogs.length > 0
    ? [...monthLogs].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0]
    : null;

  main.innerHTML = `
    <section class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-extrabold text-stone-900">📊 Rekap Bulanan & SO</h2>
          <p class="text-[10px] text-stone-500">Periode ${mKey} ${lastSoLog ? `• SO: <b class="text-stone-700">${escHtml(lastSoLog.picName)}</b>` : ''}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="downloadMonthlyPdf()" class="px-2.5 py-1.5 rounded-xl bg-stone-900 text-white text-[10px] font-bold active:scale-95">
            📄 PDF
          </button>
          <button type="button" onclick="STATE.monthlyFilterOpen=!STATE.monthlyFilterOpen; renderCurrentTab();"
            class="px-2 py-1.5 rounded-xl bg-stone-100 text-stone-700 text-[10px] font-bold">
            ${STATE.monthlyFilterOpen ? '▲' : '▼ Filter'}
          </button>
        </div>
      </div>

      <!-- Ringkasan Rupiah Bulanan -->
      <div class="p-3 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold text-stone-600">Total Value Stok Fisik (SO):</span>
          <span id="monthlyGrandValSo" class="text-base font-extrabold ${isOver ? 'text-rose-600' : 'text-emerald-700'}">
            ${formatRp(grandValueSo)}
          </span>
        </div>
        <p id="monthlyLimitHint" class="text-[10px] font-bold ${isOver ? 'text-rose-600' : 'text-emerald-700'}">
          ${isOver ? '⚠️ Melebihi batas maksimal acuan Rp 20.000.000' : '✓ Aman di bawah batas maksimal Rp 20.000.000'}
        </p>
        <div class="grid grid-cols-2 gap-2 pt-1.5 border-t border-stone-200 text-[11px]">
          <div>
            <span class="text-[10px] text-stone-500 block">Total Pemakaian Bar</span>
            <b class="text-amber-900">${formatRp(grandPemakaian)}</b>
          </div>
          <div>
            <span class="text-[10px] text-stone-500 block">Total Waste Bar</span>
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
              class="absolute right-2 text-stone-400 text-xs font-bold">✕</button>
          </div>
          <button type="button" onclick="STATE.monthlyOnlyActive=!STATE.monthlyOnlyActive; renderCurrentTab();"
            class="px-2.5 py-1.5 rounded-xl text-[10px] font-bold shrink-0 border ${
              STATE.monthlyOnlyActive
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-stone-50 text-stone-700 border-stone-200'
            }">
            ${STATE.monthlyOnlyActive ? '✓ Ada Mutasi' : 'Ada Mutasi'}
          </button>
        </div>

        <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${['ALL', ...SUB_CATEGORIES].map(cat => `
            <button onclick="STATE.monthlyCatFilter='${cat}'; renderCurrentTab();"
              class="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                STATE.monthlyCatFilter === cat ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
              }">
              ${cat === 'ALL' ? 'Semua' : cat}
            </button>
          `).join('')}
        </div>
      ` : ''}
    </section>

    <section id="monthlyListContainer" class="space-y-2.5 mb-3">
      ${buildMonthlyListHtml()}
    </section>

    <!-- Verifikasi PIC + PIN & Simpan Stock Opname -->
    <section id="monthlyAuthSaveSection" class="bg-white p-3.5 rounded-2xl shadow-md border border-stone-200 space-y-2.5 mb-14">
      ${renderPicPinBoxHtml('monthlyAuth', 'PIC Penginput Stock Opname (SO)')}
      <button onclick="submitMonthlyAuditBatch()"
        class="w-full py-3 rounded-2xl bg-stone-900 text-white font-extrabold text-xs shadow-md active:scale-95">
        💾 Simpan Stock Opname (${mKey})
      </button>
    </section>

    <!-- Sticky Bottom Bar saat ada draft SO -->
    <div id="monthlyStickySaveBar" class="${dirtyCount > 0 ? '' : 'hidden'} fixed bottom-16 left-0 right-0 z-40 px-3 pointer-events-none">
      <div class="max-w-lg mx-auto bg-stone-900/95 backdrop-blur text-white px-3.5 py-2.5 rounded-2xl shadow-xl border border-white/10 flex items-center justify-between gap-2 pointer-events-auto">
        <span id="monthlyStickyCount" class="text-[11px] font-bold text-amber-300">${dirtyCount} angka SO siap disimpan</span>
        <button type="button" onclick="scrollToMonthlyAuthSection()"
          class="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-extrabold active:scale-95">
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
