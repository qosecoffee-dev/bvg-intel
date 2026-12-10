// ==================== PO & VENDOR DIRECTORY TAB ====================
if (STATE.poSearch === undefined) STATE.poSearch = '';

const _escJsPo = typeof escAttrJs === 'function'
  ? escAttrJs
  : (str) => escHtml(String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));

function setPoDateParts(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const maxDay = new Date(y, m, 0).getDate();
  const d = Math.min(Math.max(1, Number(day)), maxDay);
  STATE.poDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  renderCurrentTab();
}

function quickOrderFromAlert(ingId) {
  STATE.activeTab = 'po';
  STATE.poSubTab = 'po';
  STATE.poDate = getLocalTodayStr();
  renderCurrentTab();
  setTimeout(() => openPurchaseOrderModal(null, ingId), 80);
}

function buildPoListHtml() {
  const dailyOrders = STATE.purchaseOrders.filter(o => String(o.poDate || o.date || '').slice(0, 10) === STATE.poDate);
  if (dailyOrders.length === 0) {
    return `
      <div class="bg-white p-7 rounded-2xl text-center border border-dashed border-stone-200 space-y-2.5">
        <p class="text-xs font-semibold text-zinc-500">Belum ada Purchasing Order pada tanggal <b>${escHtml(STATE.poDate)}</b>.</p>
        <button onclick="openPurchaseOrderModal()" class="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold shadow-sm active:scale-95">
          + Buat Order Pertama
        </button>
      </div>
    `;
  }

  const q = String(STATE.poSearch || '').trim().toLowerCase();
  const filteredOrders = dailyOrders.filter(po => {
    return !q ||
      String(po.ingName || '').toLowerCase().includes(q) ||
      String(po.subCategory || '').toLowerCase().includes(q) ||
      String(po.notes || '').toLowerCase().includes(q) ||
      String(po.picName || '').toLowerCase().includes(q);
  });

  if (filteredOrders.length === 0) {
    return `
      <div class="bg-white p-6 rounded-2xl text-center border border-dashed border-stone-200 space-y-2">
        <p class="text-xs text-zinc-500">Tidak ada item PO yang cocok dengan pencarian "<b>${escHtml(STATE.poSearch)}</b>".</p>
        <button type="button" onclick="STATE.poSearch=''; const el=document.getElementById('poSearchInput'); if(el) el.value=''; updatePoListOnly();"
          class="px-3 py-1.5 rounded-xl bg-stone-100 text-zinc-700 text-[11px] font-bold">
          Reset Pencarian
        </button>
      </div>
    `;
  }

  return filteredOrders.map((po, idx) => `
    <div class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 space-y-2.5">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[10px] font-bold text-zinc-400">#${idx + 1}</span>
            <span class="text-[10px] px-2 py-0.5 rounded-md bg-amber-100/90 text-amber-900 font-bold">${escHtml(po.subCategory || 'Bahan Bar')}</span>
            ${po.picName ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 text-zinc-700 font-semibold">${escHtml(po.picName)}</span>` : ''}
          </div>
          <h3 class="text-xs font-bold text-zinc-900 mt-1 leading-snug">${escHtml(po.ingName)}</h3>
        </div>
        <div class="flex gap-1 shrink-0">
          <button onclick="openPurchaseOrderModal('${_escJsPo(po.poId)}')" title="Edit PO"
            class="w-7 h-7 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs flex items-center justify-center active:scale-95">✏️</button>
          <button onclick="deletePoAction('${_escJsPo(po.poId)}')" title="Hapus PO"
            class="w-7 h-7 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs flex items-center justify-center active:scale-95">🗑️</button>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-1.5 pt-2 border-t border-stone-100 text-[11px]">
        <div class="px-2 py-1.5 rounded-xl bg-stone-50">
          <span class="text-zinc-400 block text-[9px] font-semibold uppercase">Sisa Stock</span>
          <b class="text-zinc-800">${formatNum(po.sisaStock)} <span class="font-normal text-zinc-500">${escHtml(po.unit)}</span></b>
        </div>
        <div class="px-2 py-1.5 rounded-xl bg-amber-50/80 border border-amber-200/70">
          <span class="text-amber-800 block text-[9px] font-bold uppercase">Jumlah Order</span>
          <b class="text-amber-900">${formatNum(po.qtyOrder)} <span class="font-semibold">${escHtml(po.unit)}</span></b>
        </div>
        <div class="px-2 py-1.5 rounded-xl bg-stone-50">
          <span class="text-zinc-400 block text-[9px] font-semibold uppercase">Dibutuhkan</span>
          <b class="text-zinc-800">${escHtml(po.neededDate || '-')}</b>
        </div>
      </div>

      ${po.notes ? `
        <div class="text-[11px] text-zinc-600 bg-stone-50/90 border border-stone-100 px-2.5 py-1.5 rounded-xl">
          <span class="font-bold text-zinc-700">Ket:</span> ${escHtml(po.notes)}
        </div>
      ` : ''}
    </div>
  `).join('');
}

function updatePoListOnly() {
  const el = document.getElementById('poListContainer');
  if (el) el.innerHTML = buildPoListHtml();
}

function buildVendorListHtml() {
  const q = String(STATE.vendorSearch || '').trim().toLowerCase();
  const filteredVendors = STATE.vendors.filter(v => {
    return !q ||
      String(v.ingName || '').toLowerCase().includes(q) ||
      String(v.subCategory || '').toLowerCase().includes(q) ||
      String(v.supplier1 || '').toLowerCase().includes(q) ||
      String(v.supplier2 || '').toLowerCase().includes(q) ||
      String(v.supplier3 || '').toLowerCase().includes(q);
  });

  if (filteredVendors.length === 0) {
    return `
      <div class="bg-white p-7 rounded-2xl text-center border border-dashed border-stone-200 space-y-2">
        <p class="text-xs text-zinc-500">Belum ada data supplier ditemukan. Ketuk <b>+ Supplier</b> untuk menambahkan.</p>
      </div>
    `;
  }

  return filteredVendors.map(v => `
    <div class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 space-y-2.5">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <span class="text-[10px] px-2 py-0.5 rounded-md bg-stone-100 text-zinc-600 font-semibold">${escHtml(v.subCategory || 'Bahan Bar')}</span>
          <h3 class="text-xs font-bold text-zinc-900 mt-1 leading-snug">${escHtml(v.ingName)}</h3>
        </div>
        <div class="flex gap-1 shrink-0">
          <button onclick="openAddVendorModal('${_escJsPo(v.vendorId)}')" title="Edit Supplier"
            class="w-7 h-7 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs flex items-center justify-center active:scale-95">✏️</button>
          <button onclick="deleteVendorAction('${_escJsPo(v.vendorId)}')" title="Hapus Supplier"
            class="w-7 h-7 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs flex items-center justify-center active:scale-95">🗑️</button>
        </div>
      </div>

      <div class="space-y-1.5 text-[11px]">
        <div class="px-2.5 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80 text-emerald-950 flex items-center justify-between gap-2">
          <span class="truncate"><b>Supplier 1:</b> ${escHtml(v.supplier1 || '-')}</span>
          <span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold shrink-0">UTAMA</span>
        </div>
        ${v.supplier2 ? `
          <div class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200/80 text-zinc-700">
            <b>Supplier 2:</b> ${escHtml(v.supplier2)}
          </div>
        ` : ''}
        ${v.supplier3 ? `
          <div class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200/80 text-zinc-700">
            <b>Supplier 3:</b> ${escHtml(v.supplier3)}
          </div>
        ` : ''}
      </div>
    </div>
  `).join('');
}

function updateVendorListOnly() {
  const el = document.getElementById('vendorListContainer');
  if (el) el.innerHTML = buildVendorListHtml();
}

function renderPoVendorTab(main) {
  const isPo = (STATE.activeTab === 'vendor') ? false : (STATE.poSubTab !== 'vendor');
  const [yStr, mStr, dStr] = STATE.poDate.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const dailyOrders = STATE.purchaseOrders.filter(o => String(o.poDate || o.date || '').slice(0, 10) === STATE.poDate);

  main.innerHTML = `
    <div class="grid grid-cols-2 gap-1.5 p-1 bg-stone-200/90 rounded-xl mb-3">
      <button onclick="STATE.activeTab='po'; STATE.poSubTab='po'; renderCurrentTab();"
        class="py-2 rounded-lg text-xs font-bold transition ${isPo ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'}">
        Purchasing Order (${dailyOrders.length})
      </button>
      <button onclick="STATE.activeTab='vendor'; STATE.poSubTab='vendor'; renderCurrentTab();"
        class="py-2 rounded-lg text-xs font-bold transition ${!isPo ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'}">
        Vendor (${STATE.vendors.length})
      </button>
    </div>

    ${isPo ? `
      <section class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-bold text-zinc-900">Purchasing Order Bar</h2>
            <p class="text-[10px] text-zinc-500">Order tercatat dengan verifikasi PIC & PIN</p>
          </div>
          <button onclick="openPurchaseOrderModal()"
            class="px-3 py-2 rounded-xl bg-amber-600 text-white text-[11px] font-bold shrink-0 shadow-sm active:scale-95">
            + Buat PO
          </button>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
          <select onchange="setPoDateParts('${yStr}', '${mStr}', this.value)"
            class="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold">
            ${Array.from({ length: 31 }, (_, i) => i + 1).map(d => {
              const val = String(d).padStart(2, '0');
              return `<option value="${val}" ${val === dStr ? 'selected' : ''}>Tgl ${d}</option>`;
            }).join('')}
          </select>
          <select onchange="setPoDateParts('${yStr}', this.value, '${dStr}')"
            class="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold">
            ${months.map((lbl, idx) => {
              const val = String(idx + 1).padStart(2, '0');
              return `<option value="${val}" ${val === mStr ? 'selected' : ''}>${lbl}</option>`;
            }).join('')}
          </select>
          <select onchange="setPoDateParts(this.value, '${mStr}', '${dStr}')"
            class="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold">
            ${[2025, 2026, 2027, 2028].map(yr => `<option value="${yr}" ${String(yr) === yStr ? 'selected' : ''}>${yr}</option>`).join('')}
          </select>
        </div>

        <div class="flex items-center gap-1.5">
          <div class="relative flex-1 flex items-center">
            <input id="poSearchInput" type="text" value="${escHtml(STATE.poSearch)}"
              oninput="STATE.poSearch=this.value; updatePoListOnly();"
              placeholder="Cari bahan, kategori, PIC, atau catatan..."
              class="w-full pl-3 pr-7 py-1.5 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white text-xs focus:border-amber-600 focus:outline-none" />
            <button type="button" onclick="STATE.poSearch=''; const el=document.getElementById('poSearchInput'); if(el) el.value=''; updatePoListOnly();"
              class="absolute right-2 text-zinc-400 hover:text-zinc-700 text-xs font-bold">✕</button>
          </div>
          <button onclick="downloadPoPdf()" title="Download PDF PO"
            class="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-[10px] font-bold shrink-0 active:scale-95">
            PDF
          </button>
        </div>
      </section>

      <section id="poListContainer" class="space-y-2.5">
        ${buildPoListHtml()}
      </section>
    ` : `
      <section class="bg-white p-3.5 rounded-2xl shadow-sm border border-stone-200/90 mb-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-bold text-zinc-900">Vendor Directory</h2>
            <p class="text-[10px] text-zinc-500">Daftar supplier utama & cadangan per bahan</p>
          </div>
          <button onclick="openAddVendorModal()"
            class="px-3 py-2 rounded-xl bg-zinc-900 text-white text-[11px] font-bold shrink-0 active:scale-95">
            + Supplier
          </button>
        </div>
        <div class="flex items-center gap-1.5">
          <div class="relative flex-1 flex items-center">
            <input id="vendorSearchInput" type="text" value="${escHtml(STATE.vendorSearch)}"
              oninput="STATE.vendorSearch=this.value; updateVendorListOnly();"
              placeholder="Cari bahan atau nama supplier..."
              class="w-full pl-3 pr-7 py-1.5 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white text-xs focus:border-amber-600 focus:outline-none" />
            <button type="button" onclick="STATE.vendorSearch=''; const el=document.getElementById('vendorSearchInput'); if(el) el.value=''; updateVendorListOnly();"
              class="absolute right-2 text-zinc-400 text-xs font-bold">✕</button>
          </div>
          <button onclick="downloadVendorPdf()"
            class="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-bold shrink-0 active:scale-95">
            PDF
          </button>
        </div>
      </section>

      <section id="vendorListContainer" class="space-y-2.5">
        ${buildVendorListHtml()}
      </section>
    `}
  `;
}

window._poRowCounter = 0;

function registerPoRowCallback(rowIdx) {
  const prefix = `poAc_${rowIdx}`;
  window._acCallbacks[prefix] = (ing) => {
    const stockEl = document.getElementById(`poSisaStock_${rowIdx}`);
    if (stockEl) stockEl.value = getCurrentStock(ing.id);
    const u1 = document.getElementById(`poUnitLabel1_${rowIdx}`);
    const u2 = document.getElementById(`poUnitLabel2_${rowIdx}`);
    if (u1) u1.textContent = ing.unit;
    if (u2) u2.textContent = ing.unit;
    const qtyEl = document.getElementById(`poQtyOrder_${rowIdx}`);
    if (qtyEl) qtyEl.focus();
  };
}

function buildPoItemRowHtml(rowIdx, prefill = {}, allowRemove = true) {
  const sorted = getSortedIngredients();
  const targetIngId = prefill.ingId || '';
  const selectedIng = targetIngId ? sorted.find(x => String(x.id) === String(targetIngId)) : null;
  const autoStock = prefill.sisaStock !== undefined ? prefill.sisaStock : (selectedIng ? getCurrentStock(selectedIng.id) : 0);
  const unitLabel = selectedIng ? selectedIng.unit : (prefill.unit || 'unit');
  const prefix = `poAc_${rowIdx}`;

  return `
    <div id="poItemRow_${rowIdx}" data-po-row="${rowIdx}" class="p-3 rounded-2xl bg-stone-50/90 border border-stone-200/90 space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold uppercase tracking-wide text-amber-800 po-row-badge">Item Bahan #${rowIdx + 1}</span>
        ${allowRemove ? `
          <button type="button" onclick="removePoItemRow(${rowIdx})"
            class="text-[10px] px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 font-bold hover:bg-rose-100">
            Hapus
          </button>
        ` : ''}
      </div>
      <div>
        <label class="block text-xs font-bold text-zinc-700 mb-1">Nama Bahan Baku (Pencarian Cepat)</label>
        ${renderIngAutocompleteHtml(prefix, selectedIng ? selectedIng.id : '', 'Ketik nama bahan baku bar...')}
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">Sisa Stock (<span id="poUnitLabel1_${rowIdx}">${escHtml(unitLabel)}</span>)</label>
          <input id="poSisaStock_${rowIdx}" type="number" step="any" inputmode="decimal" value="${autoStock}"
            class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs bg-white font-bold" />
        </div>
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">Jumlah Order (<span id="poUnitLabel2_${rowIdx}">${escHtml(unitLabel)}</span>)</label>
          <input id="poQtyOrder_${rowIdx}" type="number" step="any" inputmode="decimal" value="${prefill.qtyOrder !== undefined ? prefill.qtyOrder : ''}" placeholder="Masukkan jumlah"
            class="w-full px-3 py-2 rounded-xl border border-amber-400 bg-amber-50/40 text-xs font-bold focus:bg-white focus:outline-none" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-zinc-700 mb-1">Keterangan Item (Opsional)</label>
        <input id="poItemNotes_${rowIdx}" type="text" value="${escHtml(prefill.notes || '')}" placeholder="Catatan kemasan, merk, atau urgensi..."
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs bg-white" />
      </div>
    </div>
  `;
}

function renumberPoItemRows() {
  const rows = document.querySelectorAll('#poItemsContainer [data-po-row]');
  rows.forEach((el, idx) => {
    const badge = el.querySelector('.po-row-badge');
    if (badge) badge.textContent = `Item Bahan #${idx + 1}`;
  });
}

function addPoItemRow(prefill = {}) {
  const container = document.getElementById('poItemsContainer');
  if (!container) return;
  const rowIdx = window._poRowCounter++;
  registerPoRowCallback(rowIdx);
  container.insertAdjacentHTML('beforeend', buildPoItemRowHtml(rowIdx, prefill, true));
  renumberPoItemRows();
}

function removePoItemRow(rowIdx) {
  const rows = document.querySelectorAll('#poItemsContainer [data-po-row]');
  if (rows.length <= 1) {
    showToast('Minimal harus ada 1 item bahan baku');
    return;
  }
  const el = document.getElementById(`poItemRow_${rowIdx}`);
  if (el) el.remove();
  renumberPoItemRows();
}

function openPurchaseOrderModal(editPoOrId = null, preselectIngId = null) {
  const editPo = (editPoOrId && typeof editPoOrId === 'string')
    ? (STATE.purchaseOrders.find(x => String(x.poId) === String(editPoOrId)) || null)
    : editPoOrId;

  window._poRowCounter = 0;
  const firstIdx = window._poRowCounter++;
  registerPoRowCallback(firstIdx);

  const initialPrefill = editPo
    ? {
        ingId: editPo.ingId,
        sisaStock: editPo.sisaStock,
        qtyOrder: editPo.qtyOrder,
        unit: editPo.unit,
        notes: editPo.notes || ''
      }
    : {
        ingId: preselectIngId || ''
      };

  openModal(editPo ? 'Edit Order Bahan Baku' : '+ Order Bahan Baku Bar', `
    <div class="space-y-3">
      <div id="poItemsContainer" class="space-y-2.5">
        ${buildPoItemRowHtml(firstIdx, initialPrefill, !editPo)}
      </div>

      ${!editPo ? `
        <button type="button" onclick="addPoItemRow()"
          class="w-full py-2.5 rounded-xl border border-dashed border-amber-500 bg-amber-50/60 hover:bg-amber-100/70 text-amber-900 font-bold text-xs active:scale-95">
          + Tambah Baris Bahan
        </button>
      ` : ''}

      <div>
        <label class="block text-xs font-bold text-zinc-700 mb-1">Tanggal yang Dibutuhkan</label>
        <input id="poNeededDate" type="date" value="${editPo ? (editPo.neededDate || STATE.poDate) : STATE.poDate}"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs bg-white font-semibold" />
      </div>

      ${renderPicPinBoxHtml('poAuth', 'PIC Pengaju Purchasing Order')}

      <button onclick="submitPurchaseOrderForm('${editPo ? _escJsPo(editPo.poId) : ''}')"
        class="w-full py-3 rounded-2xl bg-amber-600 text-white font-bold text-xs shadow-sm active:scale-95">
        Save Order (${STATE.poDate})
      </button>
    </div>
  `);
}

async function submitPurchaseOrderForm(editPoId) {
  const neededDate = document.getElementById('poNeededDate')?.value || '';
  const rowEls = Array.from(document.querySelectorAll('#poItemsContainer [data-po-row]'));
  const orders = [];

  for (let i = 0; i < rowEls.length; i++) {
    const rowIdx = rowEls[i].getAttribute('data-po-row');
    const ingId = document.getElementById(`poAc_${rowIdx}_val`)?.value || '';
    const ing = STATE.ingredients.find(x => String(x.id) === String(ingId));
    const sisaStock = Number(document.getElementById(`poSisaStock_${rowIdx}`)?.value) || 0;
    const qtyOrder = Number(document.getElementById(`poQtyOrder_${rowIdx}`)?.value) || 0;
    const notes = (document.getElementById(`poItemNotes_${rowIdx}`)?.value || '').trim();

    if (!ing && qtyOrder <= 0 && rowEls.length > 1) {
      continue;
    }

    if (!ing || qtyOrder <= 0) {
      showToast(`Baris #${i + 1}: pilih bahan dari pencarian dan isi jumlah order > 0`);
      return;
    }

    orders.push({
      poId: editPoId || ('po_' + Date.now() + '_' + i),
      poDate: STATE.poDate,
      ingId: ing.id,
      ingName: ing.name,
      subCategory: ing.subCategory,
      unit: ing.unit,
      sisaStock,
      qtyOrder,
      neededDate,
      notes
    });
  }

  if (orders.length === 0) {
    showToast('Pilih minimal 1 bahan dari pencarian dan isi jumlah order > 0');
    return;
  }

  const auth = getPicPinValues('poAuth');
  if (!auth) return;

  closeModal();

  const labelMsg = orders.length === 1
    ? `Order ${orders[0].ingName} disimpan oleh ${auth.picName}!`
    : `${orders.length} item Purchasing Order disimpan oleh ${auth.picName}!`;

  await postToBackend({
    action: 'savePurchaseOrder',
    picName: auth.picName,
    pin: auth.pin,
    order: orders[0],
    orders
  }, labelMsg);
}

async function deletePoAction(poId) {
  await postToBackend({ action: 'deletePurchaseOrder', poId }, 'Item order dihapus');
}

function openAddVendorModal(editVendorOrId = null) {
  const editVendor = (editVendorOrId && typeof editVendorOrId === 'string')
    ? (STATE.vendors.find(x => String(x.vendorId) === String(editVendorOrId)) || null)
    : editVendorOrId;

  const selId = editVendor ? editVendor.ingId : '';

  window._acCallbacks['vndAc'] = () => {
    const sup1 = document.getElementById('vndSup1');
    if (sup1) sup1.focus();
  };

  openModal(editVendor ? 'Edit Supplier Bahan' : '+ Tambah Supplier Bahan', `
    <div class="space-y-3">
      <div>
        <label class="block text-xs font-bold text-zinc-700 mb-1">Nama Bahan (Pencarian Cepat)</label>
        ${renderIngAutocompleteHtml('vndAc', selId, 'Ketik nama bahan baku...')}
      </div>
      <div>
        <label class="block text-xs font-bold text-zinc-700 mb-1">Supplier 1 (Utama)</label>
        <input id="vndSup1" type="text" value="${escHtml(editVendor ? (editVendor.supplier1 || '') : '')}" placeholder="Nama supplier / toko / kontak WA"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
      </div>
      <div>
        <label class="block text-xs font-bold text-zinc-700 mb-1">Supplier 2 (Opsional)</label>
        <input id="vndSup2" type="text" value="${escHtml(editVendor ? (editVendor.supplier2 || '') : '')}" placeholder="Supplier cadangan 1 (opsional)"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
      </div>
      <div>
        <label class="block text-xs font-bold text-zinc-700 mb-1">Supplier 3 (Opsional)</label>
        <input id="vndSup3" type="text" value="${escHtml(editVendor ? (editVendor.supplier3 || '') : '')}" placeholder="Supplier cadangan 2 (opsional)"
          class="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs" />
      </div>
      <button onclick="submitVendorForm('${editVendor ? _escJsPo(editVendor.vendorId) : ''}')"
        class="w-full py-3 rounded-2xl bg-zinc-900 text-white font-bold text-xs shadow-sm active:scale-95">
        Simpan Supplier
      </button>
    </div>
  `);
}

async function submitVendorForm(editVendorId) {
  const ingId = document.getElementById('vndAc_val')?.value || '';
  const ing = STATE.ingredients.find(x => String(x.id) === String(ingId));
  const supplier1 = (document.getElementById('vndSup1')?.value || '').trim();
  const supplier2 = (document.getElementById('vndSup2')?.value || '').trim();
  const supplier3 = (document.getElementById('vndSup3')?.value || '').trim();

  if (!ing || !supplier1) {
    showToast('Pilih bahan dari pencarian dan isi Supplier 1');
    return;
  }
  closeModal();

  await postToBackend({
    action: 'saveVendor',
    vendor: {
      vendorId: editVendorId || ('vnd_' + Date.now()),
      ingId: ing.id,
      ingName: ing.name,
      subCategory: ing.subCategory,
      supplier1,
      supplier2,
      supplier3
    }
  }, `Supplier untuk ${ing.name} disimpan!`);
}

async function deleteVendorAction(vendorId) {
  await postToBackend({ action: 'deleteVendor', vendorId }, 'Data supplier dihapus');
}

// ==================== PDF GENERATORS ====================
function createPdfDoc(orientation = 'p') {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    showToast('Modul PDF sedang dimuat, coba sesaat lagi');
    return null;
  }
  return new window.jspdf.jsPDF(orientation, 'mm', 'a4');
}

function downloadDailyPdf() {
  const doc = createPdfDoc('p');
  if (!doc) return;
  const dateStr = STATE.selectedDate;
  const sorted = getSortedIngredients();

  const dayLogs = STATE.invDaily.filter(r => String(r.date).slice(0, 10) === dateStr && r.picName);
  const lastPic = dayLogs.length > 0
    ? [...dayLogs].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0].picName
    : '-';

  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  doc.text('QOSE COFFEE — DAILY INVENTORY BAR', 14, 15);
  doc.setFontSize(8.5);
  doc.setFont(undefined, 'normal');
  doc.text(`Tanggal: ${dateStr}   |   Rumus: CL = Awal + IN - OUT - WASTE   |   PIC Terakhir: ${lastPic}`, 14, 21);

  const body = sorted.map((ing, idx) => {
    const rec = getDailyRecord(dateStr, ing.id);
    return [
      idx + 1,
      ing.name,
      ing.subCategory,
      ing.unit,
      formatNum(rec.prevCl),
      formatNum(rec.inQty),
      formatNum(rec.outQty),
      formatNum(rec.wasteQty),
      formatNum(rec.clQty),
      rec.picName || '-'
    ];
  });

  doc.autoTable({
    startY: 25,
    head: [['No', 'Nama Bahan', 'Kategori', 'Sat', 'Awal', 'IN', 'OUT', 'Waste', 'CL', 'PIC']],
    body,
    styles: { fontSize: 7.0, cellPadding: 1.5, lineColor: [220, 220, 220], lineWidth: 0.1 },
    headStyles: { fillColor: [28, 25, 23], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 44 },
      2: { cellWidth: 24 },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 14, halign: 'right' },
      5: { cellWidth: 14, halign: 'right' },
      6: { cellWidth: 14, halign: 'right' },
      7: { cellWidth: 14, halign: 'right', textColor: [190, 18, 60] },
      8: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
      9: { cellWidth: 22, halign: 'center' }
    }
  });

  doc.save(`Daily-Inventory-Qose-${dateStr}.pdf`);
  showToast('PDF Harian berhasil diunduh');
}

function downloadMonthlyPdf() {
  const doc = createPdfDoc('l');
  if (!doc) return;
  const [yStr, mStr] = STATE.selectedDate.split('-');
  const mKey = `${yStr}-${mStr}`;
  const sorted = getSortedIngredients();
  const summaryMap = getMonthlySummaryMap(mKey);

  const monthLogs = STATE.invMonthly.filter(m => String(m.monthKey) === mKey && m.picName);
  const lastSoPic = monthLogs.length > 0
    ? [...monthLogs].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0].picName
    : '-';

  const dayMap = {};
  STATE.invDaily.forEach(r => {
    const rMonth = typeof extractMonthKeyFromRow === 'function'
      ? extractMonthKeyFromRow(r)
      : String(r.monthKey || r.date || '').slice(0, 7);
    if (rMonth !== mKey) return;
    const dayNum = Number(r.day) || Number(String(r.date || '').slice(8, 10)) || 0;
    if (!dayNum) return;
    const key = `${r.ingId}__${dayNum}`;
    if (!dayMap[key]) dayMap[key] = { i: 0, o: 0, w: 0, c: 0 };
    dayMap[key].i += Number(r.inQty) || 0;
    dayMap[key].o += Number(r.outQty) || 0;
    dayMap[key].w += Number(r.wasteQty) || 0;
    dayMap[key].c = dayMap[key].i - dayMap[key].o - dayMap[key].w;
  });

  let grandTotalValueSo = 0;
  let grandTotalPemakaian = 0;
  let grandTotalWasteRp = 0;

  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  doc.text(`QOSE COFFEE — REKAP BULANAN INVENTORY, WASTE & STOCK OPNAME (${mKey})`, 10, 13);
  doc.setFontSize(8.5);
  doc.setFont(undefined, 'normal');
  doc.text(`Bagian 1: Rekap IN / OUT / Waste / CL, Stock Opname (SO), Pemakaian Bar & Waste (Rp)   |   PIC SO Terakhir: ${lastSoPic}`, 10, 18.5);

  const summaryBody = sorted.map((ing, idx) => {
    const s = summaryMap[ing.id] || {
      totalIn: 0, totalOut: 0, totalWaste: 0, totalCl: 0,
      soQty: '', selisih: 0, pemakaianBar: 0, wasteCost: 0, valueSo: 0
    };
    const draft = STATE.draftMonthly[mKey + '__' + ing.id] || {};
    const soVal = draft.soQty !== undefined ? draft.soQty : s.soQty;
    const hasSo = soVal !== '' && soVal !== null && soVal !== undefined;
    const selisih = hasSo ? (Number(soVal) - Number(s.totalCl || 0)) : 0;
    const valSo = hasSo ? (Number(soVal) * getIngUnitCost(ing)) : 0;
    const pemakaianBarRp = Number(s.pemakaianBar) || 0;
    const wasteRp = Number(s.wasteCost) || 0;

    grandTotalValueSo += valSo;
    grandTotalPemakaian += pemakaianBarRp;
    grandTotalWasteRp += wasteRp;

    return [
      idx + 1,
      ing.name,
      ing.subCategory,
      ing.unit,
      formatNum(s.totalIn),
      formatNum(s.totalOut),
      formatNum(s.totalWaste),
      formatNum(s.totalCl),
      hasSo ? formatNum(soVal) : '-',
      hasSo ? formatNum(selisih) : '-',
      formatRp(pemakaianBarRp),
      formatRp(wasteRp),
      formatRp(valSo)
    ];
  });

  const totalRowIdx = summaryBody.length;
  const acuanRowIdx = summaryBody.length + 1;
  const isOverLimit = grandTotalValueSo > 20000000;

  summaryBody.push([
    '',
    'TOTAL PEMAKAIAN, WASTE & NILAI STOK FISIK (SO)',
    '', '', '', '', '', '', '', '',
    formatRp(grandTotalPemakaian),
    formatRp(grandTotalWasteRp),
    formatRp(grandTotalValueSo)
  ]);
  summaryBody.push([
    '',
    'ACUAN / BATAS MAKSIMAL STOK FISIK',
    '', '', '', '', '', '', '', '', '', '',
    'Rp 20.000.000'
  ]);

  doc.autoTable({
    startY: 22,
    margin: { left: 10, right: 10 },
    head: [['No', 'Nama Bahan', 'Kategori', 'Sat', 'Tot IN', 'Tot OUT', 'Tot Waste', 'Tot CL', 'SO', 'Selisih', 'Pemakaian Bar', 'Waste (Rp)', 'Value SO']],
    body: summaryBody,
    styles: { fontSize: 6.6, cellPadding: 1.4, lineColor: [210, 210, 210], lineWidth: 0.1 },
    headStyles: { fillColor: [28, 25, 23], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 46 },
      2: { cellWidth: 25 },
      3: { cellWidth: 13, halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', textColor: [190, 18, 60] },
      7: { halign: 'right', fontStyle: 'bold' },
      8: { halign: 'right' },
      9: { halign: 'right' },
      10: { halign: 'right' },
      11: { halign: 'right', textColor: [190, 18, 60] },
      12: { halign: 'right', fontStyle: 'bold' }
    },
    didParseCell: data => {
      if (data.section === 'body' && data.row.index === totalRowIdx) {
        data.cell.styles.fillColor = [254, 243, 199];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 7.4;
        if (data.column.index === 12) {
          data.cell.styles.textColor = isOverLimit ? [220, 38, 38] : [5, 150, 105];
        } else if (data.column.index === 11) {
          data.cell.styles.textColor = [190, 18, 60];
        } else {
          data.cell.styles.textColor = [120, 53, 15];
        }
      }
      if (data.section === 'body' && data.row.index === acuanRowIdx) {
        data.cell.styles.fillColor = [245, 245, 244];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 7.2;
        data.cell.styles.textColor = [68, 64, 60];
      }
    }
  });

  // Rincian Harian Tanggal 1 - 31 (IN / OUT / WST / CL)
  const dayRanges = [
    { start: 1, end: 11, label: 'Tanggal 1 – 11' },
    { start: 12, end: 21, label: 'Tanggal 12 – 21' },
    { start: 22, end: 31, label: 'Tanggal 22 – 31' }
  ];

  dayRanges.forEach(range => {
    doc.addPage('a4', 'l');
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.text(`QOSE COFFEE — RINCIAN HARIAN IN / OUT / WASTE / CL (${mKey} • ${range.label})`, 10, 12);

    const headRow1 = [
      { content: 'No', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
      { content: 'Nama Bahan', rowSpan: 2, styles: { valign: 'middle' } },
      { content: 'Kategori', rowSpan: 2, styles: { valign: 'middle' } }
    ];
    const headRow2 = [];

    for (let d = range.start; d <= range.end; d++) {
      headRow1.push({ content: `Tgl ${d}`, colSpan: 4, styles: { halign: 'center', fillColor: d % 2 === 0 ? [55, 48, 45] : [28, 25, 23] } });
      headRow2.push(
        { content: 'IN', styles: { halign: 'center', fontSize: 5 } },
        { content: 'OUT', styles: { halign: 'center', fontSize: 5 } },
        { content: 'WST', styles: { halign: 'center', fontSize: 5 } },
        { content: 'CL', styles: { halign: 'center', fontSize: 5 } }
      );
    }

    const rangeBody = sorted.map((ing, idx) => {
      const row = [idx + 1, ing.name, ing.subCategory];
      for (let d = range.start; d <= range.end; d++) {
        const cell = dayMap[`${ing.id}__${d}`];
        const hasAny = cell && (cell.i || cell.o || cell.w);
        row.push(
          cell && cell.i ? formatNum(cell.i) : '-',
          cell && cell.o ? formatNum(cell.o) : '-',
          cell && cell.w ? formatNum(cell.w) : '-',
          hasAny ? formatNum(cell.c) : '-'
        );
      }
      return row;
    });

    doc.autoTable({
      startY: 16,
      margin: { left: 7, right: 7 },
      head: [headRow1, headRow2],
      body: rangeBody,
      styles: { fontSize: 5.2, cellPadding: 0.7, lineColor: [215, 215, 215], lineWidth: 0.1, halign: 'right' },
      headStyles: { fillColor: [28, 25, 23], textColor: 255, fontStyle: 'bold', fontSize: 5.6 },
      alternateRowStyles: { fillColor: [250, 250, 249] },
      columnStyles: {
        0: { cellWidth: 6.5, halign: 'center' },
        1: { cellWidth: 36, halign: 'left', fontStyle: 'bold' },
        2: { cellWidth: 20, halign: 'left' }
      }
    });
  });

  doc.save(`Laporan-Bulanan-Inventory-Qose-${mKey}.pdf`);
  showToast('PDF Bulanan Lengkap berhasil diunduh');
}

function downloadSingleRecipeHppPdf(recipeId) {
  const doc = createPdfDoc('p');
  if (!doc) return;
  const recipes = typeof getNormalizedRecipes === 'function'
    ? getNormalizedRecipes()
    : STATE.recipes.map(normalizeRecipe);
  const r = recipes.find(x => String(x.id) === String(recipeId));
  if (!r) return;

  const profit = r.sellingPrice - r.hpp;
  const cogsPct = r.sellingPrice > 0 ? ((r.hpp / r.sellingPrice) * 100).toFixed(1) : '0.0';
  const marginPct = r.margin.toFixed(1);

  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  doc.text('QOSE COFFEE — KARTU COSTING & HPP (COGS) MENU', 14, 15);
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.text(`Dicetak: ${getLocalTodayStr()}`, 14, 21);

  doc.setDrawColor(210, 210, 210);
  doc.setFillColor(250, 250, 249);
  doc.roundedRect(14, 25, 182, 24, 2, 2, 'FD');

  doc.setFontSize(11);
  doc.setFont(undefined, 'bold');
  doc.text(`${r.name}  [${r.category}]`, 18, 32);

  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.text(`Harga Jual: ${formatRp(r.sellingPrice)}`, 18, 40);
  doc.text(`Total HPP: ${formatRp(r.hpp)} (${cogsPct}%)`, 80, 40);
  doc.text(`Gross Profit: ${formatRp(profit)} (Margin ${marginPct}%)`, 140, 40);

  const body = r.items.map((it, idx) => [
    idx + 1,
    it.name,
    formatNum(it.qty),
    it.unit,
    `${formatRp(it.unitCost)}/${it.unit}`,
    formatRp(it.qty * it.unitCost)
  ]);

  body.push([
    '',
    'TOTAL HPP (COGS) PER CUP',
    '', '', '',
    formatRp(r.hpp)
  ]);

  doc.autoTable({
    startY: 54,
    head: [['No', 'Komposisi Bahan Baku', 'Takaran', 'Satuan', 'Harga Satuan', 'Subtotal HPP']],
    body,
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [28, 25, 23], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      2: { halign: 'right' },
      3: { halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' }
    },
    didParseCell: data => {
      if (data.section === 'body' && data.row.index === body.length - 1) {
        data.cell.styles.fillColor = [254, 243, 199];
        data.cell.styles.textColor = [120, 53, 15];
        data.cell.styles.fontStyle = 'bold';
      }
    }
  });

  if (r.notes) {
    const finalY = (doc.lastAutoTable?.finalY || 110) + 8;
    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    doc.text('Catatan / SOP Penyajian:', 14, finalY);
    doc.setFont(undefined, 'normal');
    doc.text(doc.splitTextToSize(r.notes, 180), 14, finalY + 5);
  }

  const safeSlug = r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`HPP-${safeSlug}-Qose.pdf`);
  showToast(`PDF HPP ${r.name} berhasil diunduh`);
}

function downloadSingleRecipeSopPdf(recipeId) {
  const doc = createPdfDoc('p');
  if (!doc) return;
  const recipes = typeof getNormalizedRecipes === 'function'
    ? getNormalizedRecipes()
    : STATE.recipes.map(normalizeRecipe);
  const r = recipes.find(x => String(x.id) === String(recipeId));
  if (!r) return;

  doc.setFontSize(14);
  doc.setFont(undefined, 'bold');
  doc.text('QOSE COFFEE — STANDARD OPERATING PROCEDURE (SOP) BAR', 14, 16);
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.text(`Panduan Takaran & Penyajian Minuman   |   Dicetak: ${getLocalTodayStr()}`, 14, 22);

  doc.setDrawColor(28, 25, 23);
  doc.setFillColor(245, 245, 244);
  doc.roundedRect(14, 27, 182, 18, 2, 2, 'FD');

  doc.setFontSize(12);
  doc.setFont(undefined, 'bold');
  doc.text(`MENU: ${r.name.toUpperCase()}`, 18, 35);
  doc.setFontSize(9.5);
  doc.setFont(undefined, 'normal');
  doc.text(`Kategori: ${r.category}`, 18, 41);

  const body = r.items.map((it, idx) => [
    idx + 1,
    it.name,
    formatNum(it.qty),
    it.unit
  ]);

  doc.autoTable({
    startY: 50,
    head: [['No', 'Nama Bahan Baku', 'Takaran', 'Satuan']],
    body,
    styles: { fontSize: 9.5, cellPadding: 2.8 },
    headStyles: { fillColor: [28, 25, 23], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: {
      0: { cellWidth: 15, halign: 'center' },
      2: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
      3: { cellWidth: 30, halign: 'center' }
    }
  });

  const finalY = (doc.lastAutoTable?.finalY || 110) + 10;
  doc.setFontSize(10);
  doc.setFont(undefined, 'bold');
  doc.text('LANGKAH & CATATAN PENYAJIAN (SOP BAR):', 14, finalY);

  doc.setDrawColor(210, 210, 210);
  doc.setFillColor(255, 251, 235);
  const noteText = r.notes || 'Siapkan bahan sesuai takaran di atas, pastikan konsistensi rasa dan suhu penyajian sesuai standar Qose Coffee.';
  const wrappedNotes = doc.splitTextToSize(noteText, 174);
  const boxHeight = Math.max(18, wrappedNotes.length * 5.5 + 8);
  doc.roundedRect(14, finalY + 3, 182, boxHeight, 2, 2, 'FD');

  doc.setFontSize(9.5);
  doc.setFont(undefined, 'normal');
  doc.text(wrappedNotes, 18, finalY + 10);

  const safeSlug = r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`SOP-${safeSlug}-Qose.pdf`);
  showToast(`PDF SOP ${r.name} berhasil diunduh`);
}

function downloadParStockPdf() {
  const doc = createPdfDoc('p');
  if (!doc) return;
  const curMonth = getLocalTodayStr().slice(0, 7);
  const mMap = getMonthlySummaryMap(curMonth);
  const sorted = getSortedIngredients();

  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  doc.text('QOSE COFFEE — DAFTAR PAR STOCK & MINIMUM ORDER', 14, 15);
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.text(`Periode Stok: ${curMonth}   |   Tanggal Cetak: ${getLocalTodayStr()}`, 14, 21);

  const body = sorted.map((ing, idx) => {
    const cur = mMap[ing.id] ? mMap[ing.id].totalCl : 0;
    const min = Number(ing.minStock) || 0;
    const status = (min > 0 && cur <= min) ? 'PERLU ORDER' : 'AMAN';
    return [idx + 1, ing.name, ing.subCategory, ing.unit, formatNum(cur), formatNum(min), status];
  });

  doc.autoTable({
    startY: 25,
    head: [['No', 'Nama Bahan', 'Sub Kategori', 'Satuan', 'Sisa Stock', 'Min Stock', 'Status']],
    body,
    styles: { fontSize: 7.5, cellPadding: 1.8 },
    headStyles: { fillColor: [28, 25, 23], textColor: 255 },
    didParseCell: data => {
      if (data.section === 'body' && data.column.index === 6 && data.cell.raw === 'PERLU ORDER') {
        data.cell.styles.textColor = [190, 18, 60];
        data.cell.styles.fontStyle = 'bold';
      }
    }
  });

  doc.save(`Par-Stock-Qose-${getLocalTodayStr()}.pdf`);
  showToast('PDF Par Stock berhasil diunduh');
}

function downloadPoPdf() {
  const doc = createPdfDoc('p');
  if (!doc) return;
  const dailyOrders = STATE.purchaseOrders.filter(o => String(o.poDate || o.date || '').slice(0, 10) === STATE.poDate);
  const lastPic = dailyOrders.length > 0 ? (dailyOrders[dailyOrders.length - 1].picName || '-') : '-';

  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  doc.text('QOSE COFFEE — PURCHASING ORDER (PO) BAR', 14, 15);
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.text(`Tanggal Pengajuan PO: ${STATE.poDate}   |   Total Item: ${dailyOrders.length}   |   PIC: ${lastPic}`, 14, 21);

  const body = dailyOrders.map((po, idx) => [
    idx + 1,
    po.ingName,
    po.subCategory || '-',
    po.unit || '-',
    formatNum(po.sisaStock),
    formatNum(po.qtyOrder),
    po.neededDate || '-',
    po.picName || '-',
    po.notes || '-'
  ]);

  doc.autoTable({
    startY: 26,
    head: [['No', 'Nama Bahan Baku', 'Kategori', 'Sat', 'Sisa', 'Order', 'Tgl Butuh', 'PIC', 'Keterangan']],
    body: body.length ? body : [['-', 'Tidak ada item order pada tanggal ini', '', '', '', '', '', '', '']],
    styles: { fontSize: 7.2, cellPadding: 1.8 },
    headStyles: { fillColor: [180, 83, 9], textColor: 255, fontStyle: 'bold' }
  });

  const finalY = (doc.lastAutoTable?.finalY || 80) + 16;
  doc.setFontSize(8.5);
  doc.text(`Dibuat Oleh (${lastPic}),`, 20, finalY);
  doc.text('Disetujui Oleh (SPV / Manajemen),', 130, finalY);
  doc.text('( ______________________ )', 18, finalY + 18);
  doc.text('( ______________________ )', 128, finalY + 18);

  doc.save(`Purchasing-Order-Qose-${STATE.poDate}.pdf`);
  showToast('PDF Purchasing Order berhasil diunduh');
}

function downloadVendorPdf() {
  const doc = createPdfDoc('p');
  if (!doc) return;

  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  doc.text('QOSE COFFEE — VENDOR DIRECTORY BAHAN BAKU BAR', 14, 15);
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.text(`Total Bahan Terdaftar: ${STATE.vendors.length}   |   Dicetak: ${getLocalTodayStr()}`, 14, 21);

  const body = STATE.vendors.map((v, idx) => [
    idx + 1,
    v.ingName,
    v.subCategory || '-',
    v.supplier1 || '-',
    v.supplier2 || '-',
    v.supplier3 || '-'
  ]);

  doc.autoTable({
    startY: 25,
    head: [['No', 'Nama Bahan', 'Sub Kategori', 'Supplier 1 (Utama)', 'Supplier 2', 'Supplier 3']],
    body: body.length ? body : [['-', 'Belum ada data supplier', '', '', '', '']],
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [28, 25, 23], textColor: 255, fontStyle: 'bold' }
  });

  doc.save(`Vendor-Directory-Qose-${getLocalTodayStr()}.pdf`);
  showToast('PDF Vendor Directory berhasil diunduh');
}
