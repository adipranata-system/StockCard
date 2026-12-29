/**
 * ============================================================================
 * KTC STOCK CARD DIGITAL SYSTEM (v3.2 - Modular Architecture)
 * MODULE 2: ACTIVE STOCK CARD LEDGER, QUICK SEARCH (F2), & DAILY CRITICAL REPORT
 * 
 * Author: Adi Pranata (Plant & Logistics Supervisor)
 * Copyright (c) 2026 PT. KTC Coal Mining & Energy. All Rights Reserved.
 * ============================================================================
 */

/**
 * ============================================================================
 * 1. RENDER ACTIVE STOCK CARD (WITH DIRECTION BADGES & 15-ROW LIMIT)
 * ============================================================================
 */
function renderStockCard() {
  const pnElem = document.getElementById('cardPartNumber');
  const descElem = document.getElementById('cardPartDescription');
  const uomElem = document.getElementById('cardUom');
  const binElem = document.getElementById('cardBinLoc');
  const balElem = document.getElementById('cardStockBalance');
  const unitElem = document.getElementById('cardStockUnit');
  const begElem = document.getElementById('cardBeginningStock');
  const inElem = document.getElementById('cardTotalIncoming');
  const outElem = document.getElementById('cardTotalOutgoing');
  const balBox = document.getElementById('cardBalanceBox');
  const tbody = document.getElementById('cardLedgerBody');
  const inp = document.getElementById('partComboboxInput');
  const noticeElem = document.getElementById('cardMutasiLimitNotice');

  const crossNameElem = document.getElementById('crossSiteName');
  const crossQtyElem = document.getElementById('crossSiteQty');
  const crossUomElem = document.getElementById('crossSiteUom');
  const crossBinElem = document.getElementById('crossSiteBin');

  if (currentPartIndex === -1 || !masterStockData || masterStockData.length === 0) {
    if (pnElem) pnElem.textContent = '[SELECT PART NUMBER]';
    if (descElem) descElem.textContent = 'Type in search box or click dropdown above to open active stock card.';
    if (uomElem) uomElem.textContent = '-';
    if (binElem) binElem.textContent = '--';
    if (balElem) balElem.textContent = '0';
    if (unitElem) unitElem.textContent = '-';
    if (begElem) begElem.textContent = '0';
    if (inElem) inElem.textContent = '0';
    if (outElem) outElem.textContent = '0';
    if (crossNameElem) crossNameElem.textContent = currentSite === 'TNPN' ? 'Site TTLP' : 'Site TNPN';
    if (crossQtyElem) crossQtyElem.textContent = '-';
    if (crossUomElem) crossUomElem.textContent = '';
    if (crossBinElem) crossBinElem.textContent = '--';
    if (inp) inp.value = '';
    if (noticeElem) noticeElem.textContent = '*Please select an item above to display stock movement history.';
    if (balBox) {
      balBox.className = "bg-slate-700 text-white border-2 border-slate-900 rounded-2xl px-4 sm:px-6 py-2 text-center sm:text-right shadow-md min-w-[130px]";
    }
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-12 text-slate-400 italic font-semibold text-sm">Please select a Part Number from the search field above.</td></tr>`;
    }
    return;
  }

  const item = masterStockData[currentPartIndex];
  if (!item) return;

  if (inp && (!inp.value || inp.value.trim() === '')) {
    inp.value = `${item.cleanPn || item.partNumber} - ${item.partDescription}`;
  }

  if (pnElem) pnElem.textContent = item.cleanPn || item.partNumber;
  if (descElem) descElem.textContent = item.partDescription;
  if (uomElem) uomElem.textContent = item.uom;
  if (binElem) binElem.textContent = item.binLoc || '--';
  if (balElem) balElem.textContent = item.stockBalance;
  if (unitElem) unitElem.textContent = item.uom;
  if (begElem) begElem.textContent = item.beginningStock;
  if (inElem) inElem.textContent = item.incoming;
  if (outElem) outElem.textContent = item.outgoing;

  if (item.otherSiteStock) {
    if (crossNameElem) crossNameElem.textContent = `Site ${item.otherSiteStock.site}`;
    if (crossQtyElem) crossQtyElem.textContent = item.otherSiteStock.qty;
    if (crossUomElem) crossUomElem.textContent = item.uom || 'PC';
    if (crossBinElem) crossBinElem.textContent = item.otherSiteStock.bin;
  }

  if (balBox) {
    if (item.stockBalance > 5) {
      balBox.className = "bg-emerald-700 text-white border-2 border-emerald-900 rounded-2xl px-4 sm:px-6 py-2 text-center sm:text-right shadow-md min-w-[130px]";
    } else if (item.stockBalance > 0) {
      balBox.className = "bg-amber-600 text-white border-2 border-amber-800 rounded-2xl px-4 sm:px-6 py-2 text-center sm:text-right shadow-md min-w-[130px]";
    } else {
      balBox.className = "bg-rose-700 text-white border-2 border-rose-900 rounded-2xl px-4 sm:px-6 py-2 text-center sm:text-right shadow-md min-w-[130px]";
    }
  }

  if (tbody) {
    tbody.innerHTML = '';
    if (item.historyLoaded === false) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-amber-700 font-bold"><i class="fa-solid fa-spinner animate-spin mr-2"></i>Loading part movement history...</td></tr>`;
      if (noticeElem) noticeElem.textContent = '*Loading transaction history on-demand...';
      loadSinglePartHistory(item).then(() => {
        if (masterStockData[currentPartIndex] === item) renderStockCard();
      });
      return;
    }
    let history = (item.history || []).slice();

    if (history.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-slate-400 italic">No stock movement records found for this part in database.</td></tr>`;
      if (noticeElem) noticeElem.textContent = '*No transaction history recorded yet.';
      return;
    }

    history.sort((a, b) => new Date(b.date) - new Date(a.date));
    const displayHistory = history.slice(0, 15);

    if (noticeElem) {
      if (history.length > 15) {
        noticeElem.textContent = `*Displaying 15 latest stock movement transactions (out of ${history.length} total entries in database).`;
      } else {
        noticeElem.textContent = `*Displaying all ${history.length} latest stock movement transactions.`;
      }
    }

    displayHistory.forEach((row, idx) => {
      const tr = document.createElement('tr');
      tr.className = (idx % 2 === 0 ? 'bg-white/70' : 'bg-amber-50/50') + ' hover:bg-amber-100/60 border-b border-amber-200/80 transition-colors';
      const displayOut = Math.abs(row.outQty || 0);

      const inBadgeHtml = row.inQty > 0 
        ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100/90 text-emerald-950 font-mono font-black text-xs sm:text-sm border border-emerald-300 shadow-sm"><i class="fa-solid fa-arrow-down text-[11px] text-emerald-600"></i>+${row.inQty}</span>`
        : `<span class="text-slate-400 font-mono font-bold">-</span>`;

      const outBadgeHtml = displayOut > 0
        ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100/90 text-rose-950 font-mono font-black text-xs sm:text-sm border border-rose-300 shadow-sm"><i class="fa-solid fa-arrow-up text-[11px] text-rose-600"></i>-${displayOut}</span>`
        : `<span class="text-slate-400 font-mono font-bold">-</span>`;

      // Bedakan visual Allocation: Gudang (IN) vs Unit Alat Berat (OUT)
      const isWarehouseLoc = String(row.unit || '').toUpperCase().startsWith('WAREHOUSE');
      const allocBadgeHtml = isWarehouseLoc
        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-900 border border-blue-200 font-bold text-xs"><i class="fa-solid fa-warehouse text-[10px] text-blue-600"></i>${row.unit}</span>`
        : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 border border-slate-300 font-mono font-bold text-xs">${escapeHtml(row.unit || '-')}</span>`;

      // Mechanic: Asal SKHQ/Vendor untuk IN, Nama Mekanik untuk OUT
      const isIncomingRow = (row.inQty || 0) > 0;
      const mechanicBadgeHtml = isIncomingRow
        ? `<span class="text-xs font-semibold text-slate-700 truncate block max-w-[160px] mx-auto" title="${escapeHtml(row.mechanic || '-')}"><i class="fa-solid fa-truck text-[10px] text-amber-600 mr-1"></i>${escapeHtml(row.mechanic || '-')}</span>`
        : `<span class="text-xs font-bold text-slate-800">${escapeHtml(row.mechanic || '-')}</span>`;

      tr.innerHTML = `
        <td class="py-3 px-3 border-r border-amber-200 text-center font-mono font-bold text-slate-500">${idx + 1}</td>
        <td class="py-3 px-3 border-r border-amber-200 font-mono text-xs sm:text-sm font-semibold whitespace-nowrap">${formatDateIndo(row.date)}</td>
        <td class="py-3 px-3 border-r border-amber-200 font-mono text-xs sm:text-sm font-bold text-slate-900">${escapeHtml(row.docNo)}</td>
        <td class="py-3 px-3 border-r border-amber-200 text-xs sm:text-sm font-semibold">${allocBadgeHtml}</td>
        <td class="py-3 px-3 border-r border-amber-200 text-center">${inBadgeHtml}</td>
        <td class="py-3 px-3 border-r border-amber-200 text-center">${outBadgeHtml}</td>
        <td class="py-3 px-3 border-r border-amber-200 text-center font-mono font-black text-slate-950 bg-amber-100/50 text-sm sm:text-base">${row.balance}</td>
        <td class="py-3 px-3 text-center">${mechanicBadgeHtml}</td>
      `;
      tbody.appendChild(tr);
    });
  }
}

function copyPartNumber() {
  if (currentPartIndex === -1 || !masterStockData[currentPartIndex]) {
    showToast('Please select a part number first!', 'warning');
    return;
  }
  const cur = masterStockData[currentPartIndex];
  const text = cur.cleanPn || cur.partNumber;
  navigator.clipboard.writeText(text).then(() => {
    showToast(`Part Number [${text}] copied!`, 'success');
  });
}

/**
 * ============================================================================
 * 2. ACTIVE STOCK CARD COMBOBOX & GLOBAL QUICK SEARCH (F2)
 * ============================================================================
 */
function initPartCombobox() {
  const inp = document.getElementById('partComboboxInput');
  if (inp) inp.value = '';
  updateClearButtonVisibility();
  filterPartCombobox('');
}

function clearPartComboboxInput() {
  const inp = document.getElementById('partComboboxInput');
  if (inp) {
    inp.value = '';
    inp.focus();
  }
  updateClearButtonVisibility();
  filterPartCombobox('');
  openPartComboboxDropdown();
}

function updateClearButtonVisibility() {
  const inp = document.getElementById('partComboboxInput');
  const btn = document.getElementById('clearPartComboboxBtn');
  if (!inp || !btn) return;
  if (inp.value && inp.value.trim().length > 0) {
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

function togglePartComboboxDropdown() {
  const drop = document.getElementById('partComboboxDropdown');
  if (!drop) return;
  if (drop.classList.contains('hidden')) openPartComboboxDropdown();
  else closePartComboboxDropdown();
}

function openPartComboboxDropdown() {
  const drop = document.getElementById('partComboboxDropdown');
  const arrow = document.getElementById('partComboboxArrow');
  if (!drop) return;
  filterPartCombobox(document.getElementById('partComboboxInput').value);
  drop.classList.remove('hidden');
  if (arrow) arrow.style.transform = 'rotate(180deg)';
}

function closePartComboboxDropdown() {
  const drop = document.getElementById('partComboboxDropdown');
  const arrow = document.getElementById('partComboboxArrow');
  if (!drop) return;
  drop.classList.add('hidden');
  if (arrow) arrow.style.transform = 'rotate(0deg)';
}

function handlePartComboboxInput(val) {
  updateClearButtonVisibility();
  openPartComboboxDropdown();
  filterPartCombobox(val);
}

function filterPartCombobox(query) {
  const q = (query || '').toLowerCase().trim();
  const drop = document.getElementById('partComboboxDropdown');
  if (!drop) return;

  filteredPartList = masterStockData.filter(item => {
    if (!q) return true;
    return String(item.cleanPn || item.partNumber || '').toLowerCase().includes(q) ||
           String(item.partDescription || '').toLowerCase().includes(q) ||
           String(item.binLoc || '').toLowerCase().includes(q);
  });

  drop.innerHTML = '';
  partComboboxIndex = -1;

  if (filteredPartList.length === 0) {
    drop.innerHTML = `<div class="p-4 text-xs sm:text-sm text-slate-500 italic text-center">No matching part found</div>`;
    return;
  }

  filteredPartList.forEach((item, idx) => {
    const origIdx = masterStockData.indexOf(item);
    const div = document.createElement('div');
    div.id = `part-combo-opt-${idx}`;
    div.className = "px-4 py-3 hover:bg-amber-100 cursor-pointer flex items-center justify-between text-left transition-colors border-b border-slate-100 last:border-none";
    div.onclick = () => selectPartFromCombobox(origIdx);
    div.innerHTML = `
      <div>
        <div class="font-mono font-bold text-slate-900 text-sm sm:text-base">${item.cleanPn || item.partNumber}</div>
        <div class="text-xs sm:text-sm font-semibold text-slate-700 leading-snug">${item.partDescription}</div>
        <div class="text-xs font-bold text-amber-800 mt-1"><i class="fa-solid fa-location-dot mr-1 text-amber-600"></i>Bin: ${item.binLoc}</div>
      </div>
      <div class="text-right pl-3 shrink-0">
        <span class="text-[10px] font-bold text-slate-400 block uppercase">SOH</span>
        <span class="font-mono text-base sm:text-lg font-black ${item.stockBalance > 0 ? 'text-emerald-700' : 'text-rose-600'}">${item.stockBalance} ${item.uom}</span>
      </div>
    `;
    drop.appendChild(div);
  });
}

function handlePartComboboxKeydown(e) {
  const drop = document.getElementById('partComboboxDropdown');
  const isVisible = drop && !drop.classList.contains('hidden');

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (!isVisible) {
      openPartComboboxDropdown();
      return;
    }
    if (filteredPartList.length > 0) {
      partComboboxIndex = (partComboboxIndex + 1) % filteredPartList.length;
      highlightComboboxOption('part-combo-opt', partComboboxIndex, filteredPartList.length, 'combobox-item-active');
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (!isVisible) return;
    if (filteredPartList.length > 0) {
      partComboboxIndex = (partComboboxIndex - 1 + filteredPartList.length) % filteredPartList.length;
      highlightComboboxOption('part-combo-opt', partComboboxIndex, filteredPartList.length, 'combobox-item-active');
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (isVisible && partComboboxIndex >= 0 && partComboboxIndex < filteredPartList.length) {
      const chosen = filteredPartList[partComboboxIndex];
      selectPartFromCombobox(masterStockData.indexOf(chosen));
    } else if (isVisible && filteredPartList.length > 0) {
      selectPartFromCombobox(masterStockData.indexOf(filteredPartList[0]));
    } else {
      openPartComboboxDropdown();
    }
  } else if (e.key === 'Escape') {
    closePartComboboxDropdown();
  }
}

function selectPartFromCombobox(origIdx) {
  currentPartIndex = origIdx;
  const cur = masterStockData[currentPartIndex];
  const inp = document.getElementById('partComboboxInput');
  if (inp && cur) {
    inp.value = `${escapeHtml(cur.cleanPn || cur.partNumber)} - ${escapeHtml(cur.partDescription)}`;
  }
  updateClearButtonVisibility();
  closePartComboboxDropdown();
  renderStockCard();
}

function toggleQuickSearchModal() {
  const modal = document.getElementById('searchModal');
  const input = document.getElementById('globalSearchInput');
  if (!modal) return;
  if (modal.classList.contains('hidden')) {
    modal.classList.remove('hidden');
    if (input) {
      input.value = '';
      filterQuickSearch('');
      setTimeout(() => input.focus(), 50);
    }
  } else {
    modal.classList.add('hidden');
  }
}

function filterQuickSearch(query) {
  const container = document.getElementById('quickSearchResults');
  if (!container) return;
  container.innerHTML = '';
  const q = query.toLowerCase().trim();

  const filtered = masterStockData.filter(item => {
    return String(item.cleanPn || item.partNumber || '').toLowerCase().includes(q) ||
           String(item.partDescription || '').toLowerCase().includes(q) ||
           String(item.binLoc || '').toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="p-6 text-center text-slate-400">
        <i class="fa-solid fa-circle-question text-3xl mb-2 text-slate-300"></i>
        <p class="font-bold text-sm">No matching items found</p>
      </div>
    `;
    return;
  }

  filtered.forEach(item => {
    const originalIndex = masterStockData.indexOf(item);
    const div = document.createElement('div');
    div.className = 'p-3 hover:bg-amber-50 cursor-pointer rounded-2xl flex items-center justify-between transition-colors border-b border-slate-100 last:border-none';
    div.onclick = () => {
      switchAppTab('new-part');
      selectPartFromCombobox(originalIndex);
      toggleQuickSearchModal();
    };
    div.innerHTML = `
      <div>
        <div class="font-mono font-bold text-slate-900 text-sm sm:text-base">${item.cleanPn || item.partNumber}</div>
        <div class="text-xs sm:text-sm font-semibold text-slate-700">${item.partDescription}</div>
        <div class="text-xs text-amber-800 font-bold mt-0.5">
          <i class="fa-solid fa-location-dot mr-1 text-amber-600"></i>Bin: ${item.binLoc}
        </div>
      </div>
      <div class="text-right">
        <span class="text-xs font-bold text-slate-400 block uppercase">SOH</span>
        <span class="font-mono text-base sm:text-lg font-black ${item.stockBalance > 0 ? 'text-emerald-700' : 'text-rose-600'}">
          ${item.stockBalance} ${item.uom}
        </span>
      </div>
    `;
    container.appendChild(div);
  });
}

/**
 * ============================================================================
 * 3. DAILY CRITICAL STOCK REPORT (7 ACTIVE DAYS & A4 PRINT / SAVE PDF)
 * ============================================================================
 */
async function openDailyCriticalReportModal() {
  if (typeof ensureAllPartHistoriesLoaded === 'function') await ensureAllPartHistoriesLoaded();
  // Jika belum termuat di memori, coba tarik langsung dari server saat tombol diklik
  if (!criticalPartsList || criticalPartsList.length === 0) {
    showToast('Memuat master CriticalParts dari server...', 'info');
    try {
      const res = await fetch(`${API_URL}?action=GET_CRITICAL_PARTS&site=${encodeURIComponent(currentSite)}&token=${encodeURIComponent(getSessionToken())}`);
      const json = await res.json();
      if (json.status === 'SUCCESS' && Array.isArray(json.data)) {
        backendSupportsCritical = true;
        criticalPartsList = json.data;
      }
    } catch (e) {
      console.warn('Gagal fetch on-demand CriticalParts:', e);
    }
  }

  if (!criticalPartsList || criticalPartsList.length === 0) {
    if (!backendSupportsCritical) {
      showToast('Backend GAS belum di-update ke New Version pada URL API aktif (Manage Deployments -> Edit -> New version).', 'warning');
    } else {
      showToast(`Sheet CriticalParts kosong atau tidak ada item AKTIF untuk site ${currentSite}.`, 'warning');
    }
    return;
  }

  const activeDates = getLastSevenActiveDates();
  const reportRows = buildDailyCriticalReportRows(activeDates);

  renderDailyCriticalReportHeader(activeDates);
  renderDailyCriticalReportTable(activeDates, reportRows);

  const modal = document.getElementById('dailyCriticalReportModal');
  if (modal) modal.classList.remove('hidden');
}

function closeDailyCriticalReportModal() {
  const modal = document.getElementById('dailyCriticalReportModal');
  if (modal) modal.classList.add('hidden');
}

/**
 * Mengambil 7 tanggal kalender berurutan hingga Kemarin (H-1) atau
 * hingga tanggal transaksi terbaru jika hari ini sudah ada data masuk/keluar.
 */
function getLastSevenActiveDates() {
  // Helper format tanggal lokal YYYY-MM-DD (anti pergeseran zona waktu UTC)
  const toLocalYMD = (dObj) => {
    const y = dObj.getFullYear();
    const m = String(dObj.getMonth() + 1).padStart(2, '0');
    const d = String(dObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Hitung tanggal Kemarin (H-1)
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = toLocalYMD(yesterday);

  // Cari tanggal transaksi tertinggi yang tercatat di database
  let maxDbDateStr = '';
  masterStockData.forEach(part => {
    (part.history || []).forEach(h => {
      const d = String(h.date || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > maxDbDateStr) {
        maxDbDateStr = d;
      }
    });
  });

  // Pilih tanggal akhir terbaru antara Kemarin (H-1) dan Transaksi Terakhir Database
  const endDateStr = (maxDbDateStr && maxDbDateStr > yesterdayStr) ? maxDbDateStr : yesterdayStr;

  // Bangun 7 hari kalender berurutan mundur dari endDateStr
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const dates = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(ey, em - 1, ed - i);
    dates.push(toLocalYMD(dt));
  }

  return dates;
}

/**
 * Memeriksa kecocokan satuan antara CriticalParts dan StockCard
 */
function isCompatibleCriticalUom(ruleUom, partUom) {
  const r = String(ruleUom || '').trim().toUpperCase();
  const p = String(partUom || '').trim().toUpperCase();
  if (!r || !p) return true;
  if (r === p) return true;

  const uomAliases = {
    'DRUM': ['DRUM', 'DRM'],
    'PCS': ['PCS', 'PC', 'UNIT', 'EA', 'SET'],
    'PC': ['PCS', 'PC', 'UNIT', 'EA', 'SET'],
    'TBG': ['TBG', 'TBNG', 'TABUNG', 'CYL', 'TUBE']
  };

  const group = uomAliases[r] || [r];
  return group.includes(p);
}

/**
 * Mencocokkan 1 item StockCard dengan aturan keyword/PN dari sheet CriticalParts
 */
function doesStockItemMatchCriticalRule(stockItem, rule) {
  if (!isCompatibleCriticalUom(rule.satuan, stockItem.uom)) {
    return false;
  }

  const pn = String(stockItem.cleanPn || stockItem.partNumber || '').toUpperCase().trim();
  const desc = String(stockItem.partDescription || '').toUpperCase().trim();
  const combined = `${pn} ${desc}`;
  const kategori = String(rule.kategori || '').toUpperCase().trim();

  // Pengecualian khusus kategori TYRE agar O-Ring / Flap / Repair Kit tidak terhitung sebagai ban utuh,
  // namun tetap meloloskan ban utuh paket ("TYRE SET") dan ban repair/vulkanisir ("-REP" / "TYRE REPAIR")
  if (kategori === 'TYRE') {
    const isCompleteTyreSet = /\b(TYRE\s*SET|TIRE\s*SET|INCLUDE\s*TUBE|INC\.?\s*TUBE)\b/.test(combined);
    const isRepairedTyre = /(^|[^A-Z0-9])REP([^A-Z0-9]|$)/.test(pn) || /\bTYRE\s+REPAIR\b/.test(combined);
    if (!isCompleteTyreSet && !isRepairedTyre && /\b(O-RING|ORING|FLAP|PENTIL|VALVE CORE|REPAIR|PATCH|INNER TUBE|BAN DALAM)\b/.test(combined)) {
      return false;
    }
  }

  // Pengecualian khusus kategori TABUNG agar aksesoris las tidak ikut terhitung
  if (kategori === 'TABUNG') {
    if (/\b(REGULATOR|REG|FLASHBACK|ARRESTOR|ARESTER|GAUGE|MANOMETER|VALVE|HOSE|SELANG|NOZZLE|TORCH|CUTTING TIP|ADAPTOR|ADAPTER|FITTING|COUPLING|CLAMP|TROLLEY|KERETA)\b/.test(combined)) {
      return false;
    }
  }

  const keywords = String(rule.partNumber || '')
    .split(',')
    .map(k => k.trim().toUpperCase())
    .filter(Boolean);

  if (keywords.length === 0) return false;

  const combinedNoDash = combined.replace(/[-/]/g, '');

  return keywords.some(rawKw => {
    // Mendukung sintaks kunci Exact Match dengan tanda kurung siku "[...]" (contoh: "[C2H2]") di CriticalParts
    if (rawKw.startsWith('[') && rawKw.endsWith(']') && rawKw.length > 2) {
      const exactTarget = rawKw.slice(1, -1).trim();
      return exactTarget !== '' && pn === exactTarget;
    }

    const kw = rawKw;
    const escapedKw = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // Khusus kode gas tabung utama (O2, C2H2, AR, N2): wajib PN persis atau mengandung kata GAS
    if (kategori === 'TABUNG' && ['O2', 'C2H2', 'AR', 'N2'].includes(kw)) {
      if (pn === kw || pn === `GAS-${kw}` || pn === `GAS ${kw}`) return true;
      const gasDescRegex = new RegExp(`(^|[^A-Z0-9])${escapedKw}([^A-Z0-9]|$)`);
      return /\bGAS\b/.test(desc) && gasDescRegex.test(combined);
    }

    // Pola ukuran ban (mengandung -R, X, atau / seperti 12.00-R24, 12.00-24, 23.1X26, 12.00-20/18)
    // Huruf "R" dan tanda hubung/garis miring dibuat opsional agar ban radial (-R20) & bias (-20/18PR) otomatis tergabung
    if (/-?R\d|\/\d|\dX\d|-\d{2}/.test(kw)) {
      const flexiblePattern = escapedKw
        .replace(/-?R(\d)/g, '[-\\s/]?R?[-\\s]?$1')
        .replace(/(\d)X(\d)/g, '$1[-\\s]?[XR]?[-\\s]?$2')
        .replace(/[-/]/g, '[-\\s/]?');
      const flexibleSizeRegex = new RegExp(`(^|[^0-9])${flexiblePattern}([^0-9]|$)`);
      if (flexibleSizeRegex.test(combined)) return true;

      const kwNoDashNoR = kw.replace(/[-/]/g, '').replace(/R(\d)/g, '$1');
      const combinedNoDashNoR = combinedNoDash.replace(/R(\d)/g, '$1');
      return combinedNoDashNoR.includes(kwNoDashNoR);
    }

    // Pola kode part atau kekentalan oli (batas non-alfanumerik agar O2 tidak cocok ke CO2 & 10W tidak cocok ke 10W40)
    const boundaryRegex = new RegExp(`(^|[^A-Z0-9])${escapedKw}([^A-Z0-9]|$)`);
    return boundaryRegex.test(combined);
  });
}

/**
 * Mengelompokkan item CriticalParts (berdasarkan Kategori + Label Laporan)
 * dan menghitung nilai STOCK & OUT pada masing-masing dari 7 tanggal aktif
 */
function buildDailyCriticalReportRows(activeDates) {
  const groupedMap = new Map();
  const orderedGroups = [];

  criticalPartsList.forEach(rule => {
    const groupKey = `${rule.kategori}__${rule.labelLaporan}`;
    let group = groupedMap.get(groupKey);

    if (!group) {
      group = {
        kategori: rule.kategori || 'GENERAL',
        labelLaporan: rule.labelLaporan,
        aplikasiUnit: rule.aplikasiUnit || '-',
        satuan: rule.satuan || 'PCS',
        matchedPartsMap: new Map()
      };
      groupedMap.set(groupKey, group);
      orderedGroups.push(group);
    }

    masterStockData.forEach((stockItem, idx) => {
      if (doesStockItemMatchCriticalRule(stockItem, rule)) {
        const partKey = `${stockItem.cleanPn || stockItem.partNumber}_${idx}`;
        group.matchedPartsMap.set(partKey, stockItem);
      }
    });
  });

  // Hitung seri STOCK & OUT harian per kelompok item
  return orderedGroups.map(group => {
    const stockByDate = activeDates.map(() => 0);
    const outByDate = activeDates.map(() => 0);

    group.matchedPartsMap.forEach(part => {
      const history = part.history || [];
      let totalNetHistory = 0;

      history.forEach(h => {
        totalNetHistory += (parseFloat(h.inQty) || 0) - Math.abs(parseFloat(h.outQty) || 0);
      });

      // Saldo awal efektif sebelum seluruh transaksi yang tercatat di history
      const effectiveInitialStock = (parseFloat(part.stockBalance) || 0) - totalNetHistory;

      activeDates.forEach((targetDate, dIdx) => {
        let cumulativeNetUpToDate = 0;
        let outOnThisDate = 0;

        history.forEach(h => {
          const hDate = String(h.date || '').trim();
          const inVal = parseFloat(h.inQty) || 0;
          const outVal = Math.abs(parseFloat(h.outQty) || 0);

          if (hDate && hDate <= targetDate) {
            cumulativeNetUpToDate += (inVal - outVal);
          }
          if (hDate === targetDate) {
            outOnThisDate += outVal;
          }
        });

        const closingStock = Math.max(0, Math.round((effectiveInitialStock + cumulativeNetUpToDate) * 100) / 100);
        stockByDate[dIdx] += closingStock;
        outByDate[dIdx] += Math.round(outOnThisDate * 100) / 100;
      });
    });

    return {
      kategori: group.kategori,
      labelLaporan: group.labelLaporan,
      aplikasiUnit: group.aplikasiUnit,
      satuan: group.satuan,
      stockByDate: stockByDate,
      outByDate: outByDate
    };
  });
}

function renderDailyCriticalReportHeader(activeDates) {
  const siteSub = document.getElementById('criticalReportSiteSubtitle');
  const ymElem = document.getElementById('criticalReportYearMonth');
  const rangeElem = document.getElementById('criticalReportDateRangeText');
  const printedByElem = document.getElementById('criticalReportPrintedBy');
  const genAtElem = document.getElementById('criticalReportGeneratedAt');

  if (siteSub) siteSub.textContent = `FORM DAILY STOCK SITE: ${currentSite}`;

  const monthNamesId = [
    'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
    'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
  ];

  if (activeDates.length > 0) {
    const firstParts = activeDates[0].split('-');
    const lastParts = activeDates[activeDates.length - 1].split('-');
    const firstMonthName = monthNamesId[parseInt(firstParts[1], 10) - 1] || '';
    const lastMonthName = monthNamesId[parseInt(lastParts[1], 10) - 1] || '';
    const yearLabel = firstParts[0] === lastParts[0] ? lastParts[0] : `${firstParts[0]}/${lastParts[0]}`;
    const monthLabel = firstMonthName === lastMonthName ? lastMonthName : `${firstMonthName} - ${lastMonthName}`;

    if (ymElem) ymElem.textContent = `TAHUN: ${yearLabel} • BULAN: ${monthLabel}`;
    if (rangeElem) rangeElem.textContent = `${formatDateIndo(activeDates[0])} - ${formatDateIndo(activeDates[activeDates.length - 1])}`;
  }

  const userName = currentUser?.name || 'Adi Pranata';
  const userRole = currentUser?.role || 'Plant Department';
  if (printedByElem) {
    printedByElem.textContent = `${userName} (${userRole}) — Site ${currentSite}`;
  }

  const now = new Date();
  const printTimeStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WIB`;
  if (genAtElem) {
    genAtElem.textContent = printTimeStr;
  }
}

function renderDailyCriticalReportTable(activeDates, reportRows) {
  const thead = document.getElementById('criticalReportTableHead');
  const tbody = document.getElementById('criticalReportTableBody');
  if (!thead || !tbody) return;

  const colCount = activeDates.length;
  const totalDayCols = colCount * 2;
  const dayColWidth = (53.7 / Math.max(totalDayCols, 1)).toFixed(3) + '%';

  const dayHeadersHtml = activeDates.map(d => {
    const dayNum = d.split('-')[2] || d;
    return `<th style="width:${dayColWidth};" class="py-1 px-0.5 border border-slate-900 text-center font-mono font-black text-[10.5px] bg-slate-100">${dayNum}</th>`;
  }).join('');

  thead.innerHTML = `
    <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[10.5px]">
      <th rowspan="2" style="width:3.2%;" class="py-1.5 px-0.5 border border-slate-900 text-center">No</th>
      <th rowspan="2" style="width:19.8%;" class="py-1.5 px-1.5 border border-slate-900 text-left">Item / Size</th>
      <th rowspan="2" style="width:14.5%;" class="py-1.5 px-1.5 border border-slate-900 text-left">Aplikasi / Unit</th>
      <th colspan="${colCount}" class="py-1 px-1 border border-slate-900 text-center bg-amber-100 text-slate-950 tracking-wider">STOCK</th>
      <th rowspan="2" style="width:8.8%;" class="py-1.5 px-0.5 border-y border-x-2 border-slate-900 text-center bg-slate-200 uom-divider-col">UOM</th>
      <th colspan="${colCount}" class="py-1 px-1 border border-slate-900 text-center bg-blue-100 text-slate-950 tracking-wider">OUT</th>
    </tr>
    <tr>
      ${dayHeadersHtml}
      ${dayHeadersHtml}
    </tr>
  `;

  const categoryTitles = {
    'LOG': 'LOG (LUBRICANTS & GREASE)',
    'TYRE': 'TYRE',
    'BATTERY': 'BATTERY',
    'TABUNG': 'TABUNG / GAS'
  };

  tbody.innerHTML = '';
  let lastCategory = null;
  let catSeqNo = 0;

  reportRows.forEach(row => {
    if (row.kategori !== lastCategory) {
      lastCategory = row.kategori;
      catSeqNo = 0;
      const catTitle = categoryTitles[row.kategori] || row.kategori;
      const totalCols = 4 + (colCount * 2);

      const catTr = document.createElement('tr');
      catTr.className = 'bg-slate-800 text-white font-black uppercase text-[10.5px] tracking-wider cat-divider-row';
      catTr.innerHTML = `
        <td colspan="${totalCols}" class="py-1 px-2 border border-slate-900">${catTitle}</td>
      `;
      tbody.appendChild(catTr);
    }

    catSeqNo += 1;

    const stockCellsHtml = row.stockByDate.map(val => {
      const isZero = val === 0;
      const cellClass = isZero
        ? 'bg-emerald-300 text-emerald-950 font-black zero-stock-cell'
        : 'bg-white text-slate-950 font-extrabold';
      return `<td style="width:${dayColWidth};" class="py-1 px-0.5 border border-slate-900 text-center font-mono text-[10.5px] ${cellClass}">${val}</td>`;
    }).join('');

    const outCellsHtml = row.outByDate.map(val => {
      if (val > 0) {
        return `<td style="width:${dayColWidth};" class="py-1 px-0.5 border border-slate-900 text-center font-mono font-black text-[10.5px] text-rose-900 bg-rose-50/60 out-active-cell">${val}</td>`;
      }
      return `<td style="width:${dayColWidth};" class="py-1 px-0.5 border border-slate-900 text-center font-mono text-[10px] text-slate-400">-</td>`;
    }).join('');

    const tr = document.createElement('tr');
    tr.className = 'text-slate-900 border-b border-slate-900';
    tr.innerHTML = `
      <td style="width:3.2%;" class="py-1 px-0.5 border border-slate-900 text-center font-mono font-bold text-slate-700">${catSeqNo}</td>
      <td style="width:19.8%;" class="py-1 px-1.5 border border-slate-900 font-sans font-extrabold text-slate-950 col-nowrap col-item">${row.labelLaporan}</td>
      <td style="width:14.5%;" class="py-1 px-1.5 border border-slate-900 font-sans font-semibold text-slate-800 col-nowrap col-app">${row.aplikasiUnit}</td>
      ${stockCellsHtml}
      <td style="width:8.8%;" class="py-1 px-0.5 border-y border-x-2 border-slate-900 text-center font-sans font-bold text-[9px] bg-slate-100 col-nowrap col-uom uom-divider-col">${row.satuan}</td>
      ${outCellsHtml}
    `;
    tbody.appendChild(tr);
  });
}

function printDailyCriticalReport() {
  const element = document.getElementById('printableCriticalReportDocument');
  if (!element) return;

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    window.print();
    return;
  }

  const todayTag = new Date().toISOString().split('T')[0];

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Daily_Critical_Report_${currentSite}_${todayTag}</title>
      <style>
        @page { size: A4 portrait; margin: 5mm 6mm; }
        * { box-sizing: border-box; }
        body {
          margin: 0;
          padding: 0;
          background: #ffffff;
          color: #0f172a;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .hidden { display: none !important; }
        .flex { display: flex; }
        .flex-col { flex-direction: column; }
        .justify-between { justify-content: space-between; }
        .items-start { align-items: flex-start; }
        .items-center { align-items: center; }
        .justify-center { justify-content: center; }
        .shrink-0 { flex-shrink: 0; }
        .gap-2 { gap: 8px; }
        .gap-3 { gap: 10px; }

        .border-b-4 { border-bottom-width: 3px; }
        .border-double { border-bottom-style: double; }
        .border-2 { border: 1.5px solid #0f172a; }
        .border { border: 1px solid #0f172a; }
        .border-t { border-top: 1px solid #cbd5e1; }
        .border-t-2 { border-top: 1.5px solid #0f172a; }
        .border-slate-900 { border-color: #0f172a; }
        .border-slate-800 { border-color: #1e293b; }
        .border-slate-300 { border-color: #cbd5e1; }
        .rounded-lg { border-radius: 6px; }
        .rounded-xl { border-radius: 8px; }

        .px-3\\.5 { padding-left: 10px; padding-right: 10px; }
        .px-3 { padding-left: 8px; padding-right: 8px; }
        .px-2 { padding-left: 6px; padding-right: 6px; }
        .px-1\\.5 { padding-left: 4px; padding-right: 4px; }
        .px-1 { padding-left: 2.5px; padding-right: 2.5px; }
        .px-0\\.5 { padding-left: 1.5px; padding-right: 1.5px; }
        .py-2 { padding-top: 5px; padding-bottom: 5px; }
        .py-1\\.5 { padding-top: 3.5px; padding-bottom: 3.5px; }
        .py-1 { padding-top: 2.5px; padding-bottom: 2.5px; }
        .pb-2\\.5 { padding-bottom: 6px; }
        .pt-0\\.5 { padding-top: 2px; }
        .pt-2\\.5 { padding-top: 6px; }
        .mb-3 { margin-bottom: 7px; }
        .mt-0\\.5 { margin-top: 2px; }
        .mt-2 { margin-top: 4px; }
        .mt-3 { margin-top: 7px; }

        .bg-white { background-color: #ffffff; }
        .bg-slate-50 { background-color: #f8fafc; }
        .bg-slate-100 { background-color: #f1f5f9; }
        .bg-slate-200 { background-color: #e2e8f0; }
        .bg-slate-800, .cat-divider-row { background-color: #1e293b !important; color: #ffffff !important; }
        .bg-amber-100 { background-color: #fef3c7; }
        .bg-blue-100 { background-color: #dbeafe; }
        .bg-rose-600 { background-color: #e11d48; }
        .zero-stock-cell, .bg-emerald-300 { background-color: #86efac !important; color: #052e16 !important; font-weight: 900 !important; }
        .out-active-cell { background-color: #fff1f2 !important; color: #881337 !important; font-weight: 900 !important; }

        .font-sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
        .font-mono { font-family: 'JetBrains Mono', 'Consolas', 'Courier New', monospace; }
        .font-black { font-weight: 900; }
        .font-extrabold { font-weight: 800; }
        .font-bold { font-weight: 700; }
        .font-semibold { font-weight: 600; }
        .font-medium { font-weight: 500; }
        .italic { font-style: italic; }
        .uppercase { text-transform: uppercase; }
        .text-left { text-align: left; }
        .text-center { text-align: center; }
        .text-right, .sm\\:text-right { text-align: right; }
        .leading-tight { line-height: 1.18; }
        .tracking-tight { letter-spacing: -0.02em; }
        .tracking-wider { letter-spacing: 0.04em; }
        .col-nowrap { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        .text-lg, .sm\\:text-xl { font-size: 15.5px; }
        .text-xs { font-size: 10.5px; }
        .text-\\[11px\\] { font-size: 10px; }
        .text-\\[10\\.5px\\] { font-size: 9.5px; }
        .text-\\[10px\\] { font-size: 9px; }
        .text-\\[9\\.5px\\] { font-size: 8.5px; }
        .text-\\[9px\\] { font-size: 8.5px; }

        .text-white { color: #ffffff; }
        .text-slate-950 { color: #020617; }
        .text-slate-900 { color: #0f172a; }
        .text-slate-800 { color: #1e293b; }
        .text-slate-700 { color: #334155; }
        .text-slate-600 { color: #475569; }
        .text-slate-400 { color: #94a3b8; }
        .text-amber-800 { color: #92400e; }

        .h-12 { height: 38px; }
        .w-12 { width: 38px; }
        .w-auto { width: auto; }
        .object-contain { object-fit: contain; }

        table { width: 100%; table-layout: fixed; border-collapse: collapse; }
        #criticalReportTable th {
          padding: 2.8px 2px !important;
          line-height: 1.15 !important;
          font-size: 9.5px !important;
        }
        #criticalReportTable td {
          padding: 2.3px 2px !important;
          line-height: 1.15 !important;
          font-size: 9.5px !important;
        }
        #criticalReportTable td.col-item {
          padding-left: 4px !important;
          padding-right: 3px !important;
          font-size: 9.5px !important;
          letter-spacing: -0.015em;
        }
        #criticalReportTable td.col-app {
          padding-left: 4px !important;
          padding-right: 3px !important;
          font-size: 9px !important;
          letter-spacing: -0.01em;
        }
        #criticalReportTable td.col-uom {
          padding-left: 1.5px !important;
          padding-right: 1.5px !important;
          font-size: 8.5px !important;
          letter-spacing: -0.02em;
        }
        #criticalReportTable .uom-divider-col {
          border-left: 1.8px solid #0f172a !important;
          border-right: 1.8px solid #0f172a !important;
          background-color: #f1f5f9 !important;
        }
        #criticalReportTable td.font-mono {
          font-size: 10.5px !important;
        }
        #criticalReportTable tr.cat-divider-row td {
          padding: 3px 6px !important;
          font-size: 9.5px !important;
        }
        .space-y-0\\.5 > * + * { margin-top: 2px; }
        .mt-3.pt-2\\.5 { break-inside: avoid; page-break-inside: avoid; }
        @media (min-width: 640px) {
          .sm\\:flex-row { flex-direction: row; }
          .sm\\:items-center { align-items: center; }
        }
      </style>
    </head>
    <body>
      ${element.innerHTML}
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.focus();
            window.print();
            window.close();
          }, 200);
        };
      <\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * ============================================================================
 * 4. FAST-MOVING & RESTOCK REFERENCE REPORT (TOP 50 • ADMIN & SUPERADMIN)
 * ============================================================================
 */
const FM_RESTOCK_CATEGORIES = ['SPARE PART', 'LOG', 'TYRE', 'HOSE & FITTING'];

const FM_CONSUMABLE_KEYWORDS = [
  'BOLT', 'NUT', 'WASHER', 'PLASTIC', 'HOSE', 'GAS', 'OXYGEN', 'ACETYLENE',
  'WELDING', 'BULB', 'FUSE', 'BELT', 'FILTER', 'CAT', 'PAINT', 'CLIP',
  'CLAMP', 'PISTON', 'CLUTCH', 'SEAL', 'O-RING', 'BEARING', 'FLAP', 'AIR ZUUR',
  'THINNER', 'EPOXY', 'GRIND', 'DISC', 'AMPLAS', 'BRUSH', 'TAPE', 'ISOLASI',
  'SCUN', 'CABLE TIE', 'RELAY', 'SEALANT', 'LEM', 'CLEANER', 'MAJUN',
  'GREASE', 'WIPER', 'TUBE', 'UNION', 'NIPPLE', 'ELBOW', 'COUPLING', 'ADAPTOR'
];

let fmSelectedCategories = new Set(['SPARE PART']);
let fmExtraKeywordsRaw = '';

function isExcludedFuelItemForRestock(cleanPn, desc) {
  const p = String(cleanPn || '').toUpperCase().trim();
  const d = String(desc || '').toUpperCase().trim();
  if (['DIESEL', 'SOLAR', 'HSD', 'BIOSOLAR', 'DEXLITE', 'FUEL-DIESEL'].includes(p)) return true;
  if (/^(DIESEL|SOLAR|BIO\s*SOLAR|HIGH\s*SPEED\s*DIESEL)\b/.test(d)) return true;
  return false;
}

function classifyPartCategoryForRestock(cleanPn, desc) {
  const upPn = String(cleanPn || '').toUpperCase().trim();
  if (typeof partValuationMetaMap === 'object' && partValuationMetaMap && partValuationMetaMap[upPn]) {
    const rawCat = String(partValuationMetaMap[upPn].category || '').toUpperCase().trim();
    if (rawCat === 'LOG') return 'LOG';
    if (rawCat === 'TYRE') return 'TYRE';
    if (rawCat === 'HOSE & FITTING') return 'HOSE & FITTING';
    if (rawCat === 'SPARE PART') return 'SPARE PART';
    return 'OTHERS';
  }

  const d = String(desc || '').toUpperCase();
  if (/^(OIL-|LUB-|GREASE-|FLUID-)/.test(upPn) || /\b(OIL|GREASE|LUBRICANT|COOLANT|FLUID|ATF|MEDITRAN|TELLUS|DTE|SPIRAX)\b/.test(d)) {
    const isPhysicalOilPart = /\b(OIL PUMP|PUMP,? OIL|OIL COOLER|COOLER,? OIL|OIL PAN|OIL TANK|OIL LEVEL|OIL PRESSURE|OIL SWITCH|FILTER)\b/.test(d);
    if (!isPhysicalOilPart) return 'LOG';
  }
  if (/\b(TYRE|TIRE|BAN LUAR|BAN DALAM|INNER TUBE|FLAP)\b/.test(d)) return 'TYRE';
  if (/\b(HOSE|FITTING|ADAPTOR|ADAPTER|COUPLING|NIPPLE|ELBOW|CLAMP|CLIP HOSE|HOSE CLIP)\b/.test(d)) return 'HOSE & FITTING';
  return 'SPARE PART';
}

function matchesConsumableKeyword(desc, keyword) {
  const kw = String(keyword || '').toUpperCase().trim();
  if (!kw) return false;
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Mencocokkan batas awal kata agar "BOLT" menangkap "BOLT", "BOLTS", "U-BOLT", "BOLT & NUT", namun tidak salah tangkap bagian tengah kata
  const regex = new RegExp(`(?:^|[^A-Z0-9])${escaped}(?:S|ES)?(?:[^A-Z0-9]|$)`);
  return regex.test(desc);
}

function initFastMovingFilterPanel() {
  fmSelectedCategories = new Set(['SPARE PART']);
  fmExtraKeywordsRaw = '';

  const extraInp = document.getElementById('fmExtraKeywordsInput');
  if (extraInp) extraInp.value = '';

  renderFastMovingFilterChips();
}

function renderFastMovingFilterChips() {
  const catContainer = document.getElementById('fmCategoryChipsContainer');

  if (catContainer) {
    catContainer.innerHTML = FM_RESTOCK_CATEGORIES.map(cat => {
      const isChecked = fmSelectedCategories.has(cat);
      const activeCls = isChecked
        ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-black shadow-sm'
        : 'bg-slate-800 text-slate-400 border-slate-600 font-bold hover:text-white';
      const iconCls = isChecked ? 'fa-square-check' : 'fa-square';
      return `
        <button type="button" onclick="toggleFmCategoryChip('${cat}')" class="px-2.5 py-1 rounded-lg border text-[11px] transition-all inline-flex items-center gap-1.5 ${activeCls}">
          <i class="fa-solid ${iconCls}"></i>
          <span>${cat}</span>
        </button>
      `;
    }).join('');
  }
}

function toggleFmCategoryChip(cat) {
  if (fmSelectedCategories.has(cat)) {
    fmSelectedCategories.delete(cat);
  } else {
    fmSelectedCategories.add(cat);
  }
  renderFastMovingFilterChips();
  refreshFastMovingRestockPreview();
}

function handleFmExtraKeywordsInput(val) {
  fmExtraKeywordsRaw = String(val || '');
  refreshFastMovingRestockPreview();
}

function toggleFmKeywordChip(kw) {
  if (fmSelectedKeywords.has(kw)) {
    fmSelectedKeywords.delete(kw);
  } else {
    fmSelectedKeywords.add(kw);
  }
  renderFastMovingFilterChips();
  refreshFastMovingRestockPreview();
}

function setAllFmKeywords(selectAll) {
  if (selectAll) {
    fmSelectedKeywords = new Set(FM_CONSUMABLE_KEYWORDS);
  } else {
    fmSelectedKeywords.clear();
  }
  renderFastMovingFilterChips();
  refreshFastMovingRestockPreview();
}

function handleFmExtraKeywordsInput(val) {
  fmExtraKeywordsRaw = String(val || '');
  renderFastMovingFilterChips();
  refreshFastMovingRestockPreview();
}

/**
 * Menentukan 3 bulan penuh sebelumnya (M-3, M-2, M-1) + bulan berjalan (M0)
 * serta menghitung pembagi bulan aktif (2 atau 3 bulan) sesuai isi database.
 */
function getFastMovingRestockPeriods() {
  const monthNamesShort = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
  const monthNamesFull = [
    'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
    'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
  ];

  const now = new Date();
  let anchorYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  let earliestYm = '';

  masterStockData.forEach(part => {
    (part.history || []).forEach(h => {
      const d = String(h.date || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        const ym = d.slice(0, 7);
        if (!earliestYm || ym < earliestYm) earliestYm = ym;
        if (ym > anchorYm) anchorYm = ym;
      }
    });
  });

  const [ay, am] = anchorYm.split('-').map(Number);
  const periods = [];
  for (let offset = -3; offset <= 0; offset++) {
    const dt = new Date(ay, (am - 1) + offset, 1);
    const y = dt.getFullYear();
    const mIdx = dt.getMonth();
    const ym = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
    const isInDbRange = !earliestYm || ym >= earliestYm;
    periods.push({
      ym: ym,
      shortLabel: offset === 0 ? `${monthNamesShort[mIdx]} (MTD)` : monthNamesShort[mIdx],
      fullLabel: `${monthNamesFull[mIdx]} ${y}`,
      isCurrentMonth: offset === 0,
      isInDbRange: isInDbRange
    });
  }

  // Hitung berapa bulan penuh dari [M-3, M-2, M-1] yang sudah tercatat di database (misal 2 atau 3 bulan)
  const prevThree = periods.slice(0, 3);
  const activePrevDivisor = Math.max(1, prevThree.filter(p => p.isInDbRange).length);

  return {
    periods: periods,
    activePrevDivisor: activePrevDivisor,
    currentMonthFullLabel: periods[3].fullLabel
  };
}

/**
 * Menyusun Top 50 Fast-Moving Items diurutkan dari Est. Coverage terendah
 * Aturan Baku:
 * - Kecualikan DIESEL / Solar & distribusi LOG ke WORKSHOP
 * - Filter 4 Kategori (SPARE PART, LOG, TYRE, HOSE & FITTING)
 * - Dipakai oleh >= 2 Unit ID berbeda & minimal >= 3x transaksi MR
 * - Deskripsi mengandung kata kunci consumable yang aktif (atau extra keyword)
 * - Avg/Bln dikunci dari 3 bulan penuh sebelumnya (dibagi 2 jika DB baru ada 2 bulan)
 * - Suggested Order dibulatkan ke atas untuk target stok aman 1 bulan
 */
function buildFastMovingRestockRows(periodCtx) {
  const { periods, activePrevDivisor } = periodCtx;
  const ymIndexMap = new Map();
  periods.forEach((p, idx) => ymIndexMap.set(p.ym, idx));

  const searchTerms = fmExtraKeywordsRaw
    .split(',')
    .map(k => k.trim().toUpperCase())
    .filter(Boolean);

  if (fmSelectedCategories.size === 0) {
    return [];
  }

  const candidates = [];

  masterStockData.forEach(part => {
    const cleanPn = String(part.cleanPn || part.partNumber || '').trim();
    const pnUpper = cleanPn.toUpperCase();
    const desc = String(part.partDescription || '').trim();
    const descUpper = desc.toUpperCase();
    const binLoc = String(part.binLoc || '--').trim();
    const uom = String(part.uom || 'PC').trim();
    const currentSoh = Math.max(0, parseFloat(part.stockBalance) || 0);

    // 1. Pengecualian Baku: DIESEL / Solar
    if (isExcludedFuelItemForRestock(cleanPn, desc)) return;

    // 2. Filter 4 Kategori Aktif (Mengacu pada Part_Category database)
    const itemCategory = classifyPartCategoryForRestock(cleanPn, desc);
    if (!fmSelectedCategories.has(itemCategory)) return;

    // 3. Jika kategori SPARE PART, wajib lolos daftar kata kunci consumable internal
    //    Jika kategori LOG / TYRE / HOSE & FITTING, tampilkan semua fast-moving tanpa filter keyword consumable
    if (itemCategory === 'SPARE PART') {
      const isConsumableSp = FM_CONSUMABLE_KEYWORDS.some(kw => matchesConsumableKeyword(descUpper, kw));
      if (!isConsumableSp) return;
    }

    // 4. Filter pencarian opsional jika user mengetik kata kunci di kotak Search/Filter atas
    if (searchTerms.length > 0) {
      const matchesSearch = searchTerms.some(term => pnUpper.includes(term) || descUpper.includes(term));
      if (!matchesSearch) return;
    }

    const isLogItem = itemCategory === 'LOG';
    const outByPeriod = [0, 0, 0, 0];
    const distinctUnits = new Set();
    let totalFreqMr = 0;

    (part.history || []).forEach(h => {
      const outQ = Math.abs(parseFloat(h.outQty) || 0);
      if (outQ <= 0) return;

      const hDate = String(h.date || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(hDate)) return;

      const ym = hDate.slice(0, 7);
      if (!ymIndexMap.has(ym)) return;

      // 5. Pengecualian Baku: Pengeluaran LOG ke WORKSHOP
      const rawUnit = String(h.unit || '').trim().toUpperCase();
      const isWorkshopTarget = rawUnit === 'WORKSHOP' || rawUnit.startsWith('WORKSHOP ');
      if (isLogItem && isWorkshopTarget) return;

      const pIdx = ymIndexMap.get(ym);
      outByPeriod[pIdx] += outQ;
      totalFreqMr += 1;

      if (rawUnit && rawUnit !== '-' && !rawUnit.startsWith('WAREHOUSE')) {
        distinctUnits.add(rawUnit);
      }
    });

    // 6. Syarat Minimal Fast-Moving: >= 3x transaksi MR & dipakai oleh >= 2 Unit ID berbeda
    if (totalFreqMr < 3) return;
    if (distinctUnits.size < 2) return;

    // 7. Rata-rata dikunci dari 3 bulan penuh sebelumnya (dibagi activePrevDivisor: 2 atau 3)
    const prevThreeSum = outByPeriod[0] + outByPeriod[1] + outByPeriod[2];
    const avgPerMonth = prevThreeSum / activePrevDivisor;

    // 8. Est. Coverage (dalam bulan) & Suggested Order (Target 1 bulan, dibulatkan ke atas)
    let estCoverage = 999999;
    if (avgPerMonth > 0) {
      estCoverage = currentSoh / avgPerMonth;
    } else if (currentSoh === 0) {
      estCoverage = 0;
    }

    const rawNeed = Math.max(0, avgPerMonth - currentSoh);
    const suggestedOrder = Math.ceil(rawNeed);

    candidates.push({
      cleanPn: cleanPn,
      desc: desc,
      binLoc: binLoc,
      uom: uom,
      outByPeriod: outByPeriod.map(v => Math.round(v * 100) / 100),
      totalFreqMr: totalFreqMr,
      avgPerMonth: avgPerMonth,
      currentSoh: currentSoh,
      estCoverage: estCoverage,
      suggestedOrder: suggestedOrder
    });
  });

  // Urutkan dari Est. Coverage terendah -> Avg/Bln tertinggi -> Freq MR tertinggi
  candidates.sort((a, b) => {
    if (Math.abs(a.estCoverage - b.estCoverage) > 0.0001) {
      return a.estCoverage - b.estCoverage;
    }
    if (Math.abs(b.avgPerMonth - a.avgPerMonth) > 0.0001) {
      return b.avgPerMonth - a.avgPerMonth;
    }
    return b.totalFreqMr - a.totalFreqMr;
  });

  return candidates.slice(0, 50);
}

function refreshFastMovingRestockPreview() {
  const periodCtx = getFastMovingRestockPeriods();
  const rows = buildFastMovingRestockRows(periodCtx);

  renderFastMovingRestockHeader(periodCtx, rows.length);
  renderFastMovingRestockTable(periodCtx, rows);
}

async function openFastMovingRestockModal() {
  if (typeof ensureAllPartHistoriesLoaded === 'function') await ensureAllPartHistoriesLoaded();
  const roleUpper = String(currentUser?.role || '').toUpperCase().trim();
  const isAllowed = roleUpper === 'ADMIN' || roleUpper.includes('SUPERADMIN');
  if (!isAllowed) {
    showToast('Fast-Moving & Restock Report is restricted to ADMIN & SUPERADMIN.', 'warning');
    return;
  }

  initFastMovingFilterPanel();

  const modal = document.getElementById('fastMovingRestockModal');
  if (modal) modal.classList.remove('hidden');

  // Sinkronkan master Part_Category dari database terlebih dahulu agar pemilahan 4 kategori 100% akurat
  if (typeof ensurePartValuationMetadataLoaded === 'function' &&
      (partValuationLoadedSite !== currentSite || Object.keys(partValuationMetaMap || {}).length === 0)) {
    const tbody = document.getElementById('fmRestockTableBody');
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="14" class="py-8 text-center text-slate-600 font-bold border border-slate-900">
            <i class="fa-solid fa-spinner animate-spin text-cyan-600 mr-2"></i>Memuat master Part_Category dari database (Site ${currentSite})...
          </td>
        </tr>
      `;
    }
    await ensurePartValuationMetadataLoaded();
  }

  refreshFastMovingRestockPreview();
}

function closeFastMovingRestockModal() {
  const modal = document.getElementById('fastMovingRestockModal');
  if (modal) modal.classList.add('hidden');
}

function renderFastMovingRestockHeader(periodCtx, totalShown) {
  const siteSub = document.getElementById('fmRestockSiteSubtitle');
  const periodSub = document.getElementById('fmRestockPeriodSubtitle');
  const badgeText = document.getElementById('fmRestockRangeBadge');
  const printedByElem = document.getElementById('fmRestockPrintedBy');
  const genAtElem = document.getElementById('fmRestockGeneratedAt');

  if (siteSub) siteSub.textContent = `FAST-MOVING & RESTOCK REFERENCE — SITE: ${currentSite}`;
  if (periodSub) {
    periodSub.textContent = `PERIODE: ${periodCtx.currentMonthFullLabel} • TOP ${totalShown} PRIORITAS ORDER (SORTED BY LOWEST COVERAGE)`;
  }
  if (badgeText) {
    const activePrevLabels = periodCtx.periods
      .slice(0, 3)
      .filter(p => p.isInDbRange)
      .map(p => p.shortLabel)
      .join(' - ');
    badgeText.textContent = `Basis Avg: ${activePrevLabels} (${periodCtx.activePrevDivisor} Bln)`;
  }

  const userName = currentUser?.name || 'Adi Pranata';
  const userRole = currentUser?.role || 'ADMIN';
  if (printedByElem) {
    printedByElem.textContent = `${userName} (${userRole}) — Site ${currentSite}`;
  }

  const now = new Date();
  const printTimeStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WIB`;
  if (genAtElem) {
    genAtElem.textContent = printTimeStr;
  }
}

function renderFastMovingRestockTable(periodCtx, rows) {
  const thead = document.getElementById('fmRestockTableHead');
  const tbody = document.getElementById('fmRestockTableBody');
  if (!thead || !tbody) return;

  const pColsHtml = periodCtx.periods.map((p, idx) => {
    const bgCls = idx === 3 ? 'bg-blue-100 text-blue-950' : 'bg-slate-100 text-slate-900';
    return `<th style="width:5.5%;" class="py-1.5 px-1 border border-slate-900 text-center font-mono text-[9.5px] ${bgCls}">${p.shortLabel}</th>`;
  }).join('');

  thead.innerHTML = `
    <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[9.5px]">
      <th rowspan="2" style="width:3.2%;" class="py-1.5 px-1 border border-slate-900 text-center">No</th>
      <th rowspan="2" style="width:13.5%;" class="py-1.5 px-1.5 border border-slate-900 text-left">Part Number</th>
      <th rowspan="2" style="width:24.8%;" class="py-1.5 px-1.5 border border-slate-900 text-left">Component Description</th>
      <th rowspan="2" style="width:8.5%;" class="py-1.5 px-1 border border-slate-900 text-center">Bin Loc</th>
      <th rowspan="2" style="width:4.5%;" class="py-1.5 px-1 border border-slate-900 text-center">UOM</th>
      <th colspan="4" class="py-1 px-1 border border-slate-900 text-center bg-amber-100 text-slate-950 tracking-wider">OUTGOING QTY HISTORY</th>
      <th rowspan="2" style="width:5.5%;" class="py-1.5 px-1 border border-slate-900 text-center">Freq (MR)</th>
      <th rowspan="2" style="width:6.5%;" class="py-1.5 px-1 border border-slate-900 text-center bg-slate-100">Avg / Bln (${periodCtx.activePrevDivisor}M)</th>
      <th rowspan="2" style="width:6.5%;" class="py-1.5 px-1 border border-slate-900 text-center bg-amber-50">Current SOH</th>
      <th rowspan="2" style="width:7.5%;" class="py-1.5 px-1 border border-slate-900 text-center bg-rose-100 text-rose-950">Est. Coverage</th>
      <th rowspan="2" style="width:8.0%;" class="py-1.5 px-1 border border-slate-900 text-center bg-emerald-100 text-emerald-950">Suggested Order (1M)</th>
    </tr>
    <tr>
      ${pColsHtml}
    </tr>
  `;

  if (rows.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="14" class="py-6 text-center text-slate-500 italic border border-slate-900">
          Tidak ada item Fast-Moving (&ge; 3x MR &amp; &ge; 2 Unit) yang cocok dengan filter kategori &amp; kata kunci di atas.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = rows.map((r, idx) => {
    const monthCells = r.outByPeriod.map((val, pIdx) => {
      const pMeta = periodCtx.periods[pIdx];
      if (!pMeta.isInDbRange && val === 0) {
        return `<td class="py-1 px-1 border border-slate-900 text-center font-mono text-slate-400">-</td>`;
      }
      const mtdBg = pIdx === 3 ? 'bg-blue-50/50 font-bold text-blue-950' : '';
      return `<td class="py-1 px-1 border border-slate-900 text-center font-mono ${mtdBg}">${val > 0 ? val : '0'}</td>`;
    }).join('');

    const avgDisplay = r.avgPerMonth.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

    let covText = '-';
    let covClass = 'bg-white text-slate-800';
    if (r.estCoverage >= 999999) {
      covText = '&infin;';
      covClass = 'bg-slate-50 text-slate-500';
    } else {
      covText = `${r.estCoverage.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Bln`;
      if (r.currentSoh === 0 || r.estCoverage < 0.5) {
        covClass = 'bg-rose-200 text-rose-950 font-black critical-cov-cell';
      } else if (r.estCoverage < 1.0) {
        covClass = 'bg-amber-200 text-amber-950 font-black warn-cov-cell';
      } else {
        covClass = 'bg-emerald-50 text-emerald-950 font-bold';
      }
    }

    const sohClass = r.currentSoh === 0 ? 'text-rose-700 font-black bg-rose-50/60' : 'font-extrabold text-slate-950';
    const orderClass = r.suggestedOrder > 0
      ? 'bg-emerald-100/80 text-emerald-950 font-black order-active-cell'
      : 'text-slate-400 font-mono';

    return `
      <tr class="border-b border-slate-900 text-[10px] text-slate-900">
        <td class="py-1 px-1 border border-slate-900 text-center font-mono font-bold text-slate-600">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-900 font-mono font-bold text-slate-950 break-words">${r.cleanPn}</td>
        <td class="py-1 px-1.5 border border-slate-900 font-semibold text-slate-800 break-words">${r.desc}</td>
        <td class="py-1 px-1 border border-slate-900 text-center font-mono font-bold text-[9.5px] break-words">${r.binLoc}</td>
        <td class="py-1 px-1 border border-slate-900 text-center font-bold text-[9.5px]">${r.uom}</td>
        ${monthCells}
        <td class="py-1 px-1 border border-slate-900 text-center font-mono font-bold text-blue-900">${r.totalFreqMr}x</td>
        <td class="py-1 px-1 border border-slate-900 text-center font-mono font-black bg-slate-50">${avgDisplay}</td>
        <td class="py-1 px-1 border border-slate-900 text-center font-mono ${sohClass}">${r.currentSoh}</td>
        <td class="py-1 px-1 border border-slate-900 text-center font-mono whitespace-nowrap ${covClass}">${covText}</td>
        <td class="py-1 px-1 border border-slate-900 text-center font-mono whitespace-nowrap ${orderClass}">${r.suggestedOrder > 0 ? r.suggestedOrder + ' ' + r.uom : '-'}</td>
      </tr>
    `;
  }).join('');
}

function printFastMovingRestockReport() {
  const element = document.getElementById('printableFastMovingRestockDocument');
  if (!element) return;

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    window.print();
    return;
  }

  const todayTag = new Date().toISOString().split('T')[0];

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Fast_Moving_Restock_${currentSite}_${todayTag}</title>
      <style>
        @page { size: A4 landscape; margin: 6mm 7mm; }
        * { box-sizing: border-box; }
        body {
          margin: 0;
          padding: 0;
          background: #ffffff;
          color: #0f172a;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .hidden { display: none !important; }
        .flex { display: flex; }
        .flex-col { flex-direction: column; }
        .justify-between { justify-content: space-between; }
        .items-start { align-items: flex-start; }
        .items-center { align-items: center; }
        .shrink-0 { flex-shrink: 0; }
        .gap-2 { gap: 8px; }
        .gap-3 { gap: 10px; }

        .border-b-4 { border-bottom-width: 3px; }
        .border-double { border-bottom-style: double; }
        .border-2 { border: 1.5px solid #0f172a; }
        .border { border: 1px solid #0f172a; }
        .border-t-2 { border-top: 1.5px solid #0f172a; }
        .border-slate-900 { border-color: #0f172a; }
        .border-slate-800 { border-color: #1e293b; }
        .border-slate-300 { border-color: #cbd5e1; }
        .rounded-lg { border-radius: 6px; }
        .rounded-xl { border-radius: 8px; }

        .px-3\\.5 { padding-left: 9px; padding-right: 9px; }
        .px-2 { padding-left: 5px; padding-right: 5px; }
        .px-1\\.5 { padding-left: 4px; padding-right: 4px; }
        .px-1 { padding-left: 2.5px; padding-right: 2.5px; }
        .py-2 { padding-top: 4px; padding-bottom: 4px; }
        .py-1\\.5 { padding-top: 3px; padding-bottom: 3px; }
        .py-1 { padding-top: 2.2px; padding-bottom: 2.2px; }
        .pb-2\\.5 { padding-bottom: 6px; }
        .pt-0\\.5 { padding-top: 2px; }
        .pt-2\\.5 { padding-top: 6px; }
        .mb-3 { margin-bottom: 7px; }
        .mt-0\\.5 { margin-top: 2px; }
        .mt-2 { margin-top: 4px; }
        .mt-3 { margin-top: 7px; }

        .bg-white { background-color: #ffffff; }
        .bg-slate-50 { background-color: #f8fafc; }
        .bg-slate-100 { background-color: #f1f5f9; }
        .bg-slate-200 { background-color: #e2e8f0; }
        .bg-amber-50 { background-color: #fffbeb; }
        .bg-amber-100 { background-color: #fef3c7; }
        .bg-amber-200, .warn-cov-cell { background-color: #fde68a !important; color: #451a03 !important; }
        .bg-blue-50\\/50 { background-color: #eff6ff; }
        .bg-blue-100 { background-color: #dbeafe; }
        .bg-rose-50\\/60 { background-color: #fff1f2; }
        .bg-rose-100 { background-color: #ffe4e6; }
        .bg-rose-200, .critical-cov-cell { background-color: #fecdd3 !important; color: #4c0519 !important; }
        .bg-emerald-50 { background-color: #ecfdf5; }
        .bg-emerald-100, .bg-emerald-100\\/80, .order-active-cell { background-color: #d1fae5 !important; color: #022c22 !important; }

        .font-sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
        .font-mono { font-family: 'JetBrains Mono', 'Consolas', 'Courier New', monospace; }
        .font-black { font-weight: 900; }
        .font-extrabold { font-weight: 800; }
        .font-bold { font-weight: 700; }
        .font-semibold { font-weight: 600; }
        .italic { font-style: italic; }
        .uppercase { text-transform: uppercase; }
        .text-left { text-align: left; }
        .text-center { text-align: center; }
        .text-right, .sm\\:text-right { text-align: right; }
        .leading-tight { line-height: 1.18; }
        .tracking-tight { letter-spacing: -0.02em; }
        .tracking-wider { letter-spacing: 0.04em; }
        .whitespace-nowrap { white-space: nowrap; }
        .break-words { overflow-wrap: break-word; word-wrap: break-word; }

        .text-lg, .sm\\:text-xl { font-size: 15.5px; }
        .text-xs { font-size: 10px; }
        .text-\\[11px\\] { font-size: 9.5px; }
        .text-\\[10px\\] { font-size: 9px; }
        .text-\\[9\\.5px\\] { font-size: 8.5px; }

        .text-slate-950 { color: #020617; }
        .text-slate-900 { color: #0f172a; }
        .text-slate-800 { color: #1e293b; }
        .text-slate-700 { color: #334155; }
        .text-slate-600 { color: #475569; }
        .text-slate-400 { color: #94a3b8; }
        .text-blue-950, .text-blue-900 { color: #1e3a8a; }
        .text-rose-950, .text-rose-700 { color: #881337; }
        .text-emerald-950 { color: #022c22; }

        .h-12 { height: 38px; }
        .w-auto { width: auto; }
        .object-contain { object-fit: contain; }
        h1, p { margin: 0; }

        table { width: 100%; table-layout: fixed; border-collapse: collapse; }
        thead { display: table-header-group; }
        tr { break-inside: avoid; page-break-inside: avoid; }
        .space-y-0\\.5 > * + * { margin-top: 2px; }
        .mt-3.pt-2\\.5 { break-inside: avoid; page-break-inside: avoid; }
        @media (min-width: 640px) {
          .sm\\:flex-row { flex-direction: row; }
          .sm\\:items-center { align-items: center; }
        }
      </style>
    </head>
    <body>
      ${element.innerHTML}
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.focus();
            window.print();
            window.close();
          }, 220);
        };
      <\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}




