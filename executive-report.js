/**
 * ============================================================================
 * KTC STOCK CARD DIGITAL SYSTEM (v3.2 - Modular Architecture)
 * MODULE 4: EXECUTIVE REPORT ENGINE (SUPERADMIN ONLY)
 * 
 * Fitur:
 * 1. On-Demand Server-Side Join Metadata Part_Category (IDR Valuation)
 * 2. Summary 5 Kelompok Baku: SPARE PART | LOG | TYRE | HOSE & FITTING | OTHERS
 * 3. Analisa Pareto 80/20: Top 10 High-Value Inventory & Top 10 Cost Consumption
 * 4. Rekap Old Core Dispatched (Status SENT Only - Lightweight No-Photo Table)
 * 5. Edit Manual Narasi Bab I - IV (Customize Chapter Narratives)
 * 6. Gemini AI Executive Summary + Smart Rule Engine Fallback & A4 Landscape Print
 * ============================================================================
 */

// Menyimpan narasi manual per Bab (I - IV) jika diedit oleh SUPERADMIN
let customChapterNarratives = {
  bab1: '',
  bab2: '',
  bab3: '',
  bab4: ''
};

/**
 * Format angka ke mata uang Rupiah (IDR)
 */
function formatRupiah(amount) {
  const num = Math.round((parseFloat(amount) || 0) * 100) / 100;
  return 'Rp ' + num.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

/**
 * Inisialisasi tanggal bawaan (Bulan berjalan) saat tab Executive Report dibuka
 */
function initExecutiveReportDefaults() {
  const monthInp = document.getElementById('execQuickMonth');
  const fromInp = document.getElementById('execFromDate');
  const toInp = document.getElementById('execToDate');
  if (!fromInp || !toInp) return;

  if (!fromInp.value || !toInp.value) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
    if (monthInp) monthInp.value = `${y}-${m}`;
    fromInp.value = `${y}-${m}-01`;
    toInp.value = `${y}-${m}-${String(lastDay).padStart(2, '0')}`;
  }
  setExecutiveReportMode(executiveReportMode, true);
}

/**
 * Mengatur mode laporan: Weekly Tactical vs Monthly Comprehensive
 */
function setExecutiveReportMode(mode, silent = false) {
  executiveReportMode = mode === 'WEEKLY' ? 'WEEKLY' : 'MONTHLY';
  const cardWeekly = document.getElementById('execModeCardWeekly');
  const cardMonthly = document.getElementById('execModeCardMonthly');
  const badgeWeekly = document.getElementById('execModeBadgeWeekly');
  const badgeMonthly = document.getElementById('execModeBadgeMonthly');

  if (cardWeekly && cardMonthly) {
    if (executiveReportMode === 'WEEKLY') {
      cardWeekly.className = "text-left p-4 rounded-2xl border-2 border-amber-400 bg-amber-50/95 shadow-sm transition-all cursor-pointer";
      cardMonthly.className = "text-left p-4 rounded-2xl border-2 border-slate-600 bg-slate-800/70 hover:border-slate-500 transition-all cursor-pointer";
      if (badgeWeekly) {
        badgeWeekly.textContent = 'Active • Tactical';
        badgeWeekly.className = "px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase";
      }
      if (badgeMonthly) {
        badgeMonthly.textContent = 'Comprehensive';
        badgeMonthly.className = "px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-700 text-slate-300 uppercase";
      }
      const titleWeekly = cardWeekly.querySelector('.exec-mode-title');
      const descWeekly = cardWeekly.querySelector('.exec-mode-desc');
      const titleMonthly = cardMonthly.querySelector('.exec-mode-title');
      const descMonthly = cardMonthly.querySelector('.exec-mode-desc');
      if (titleWeekly) titleWeekly.className = "exec-mode-title font-black text-xs sm:text-sm text-slate-950";
      if (descWeekly) descWeekly.className = "exec-mode-desc text-xs text-slate-700 mt-1.5 leading-relaxed";
      if (titleMonthly) titleMonthly.className = "exec-mode-title font-black text-xs sm:text-sm text-white";
      if (descMonthly) descMonthly.className = "exec-mode-desc text-xs text-slate-300 mt-1.5 leading-relaxed";
    } else {
      cardMonthly.className = "text-left p-4 rounded-2xl border-2 border-amber-400 bg-amber-50/95 shadow-sm transition-all cursor-pointer";
      cardWeekly.className = "text-left p-4 rounded-2xl border-2 border-slate-600 bg-slate-800/70 hover:border-slate-500 transition-all cursor-pointer";
      if (badgeMonthly) {
        badgeMonthly.textContent = 'Active • Full Audit';
        badgeMonthly.className = "px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase";
      }
      if (badgeWeekly) {
        badgeWeekly.textContent = 'Tactical Focus';
        badgeWeekly.className = "px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-700 text-slate-300 uppercase";
      }
      const titleWeekly = cardWeekly.querySelector('.exec-mode-title');
      const descWeekly = cardWeekly.querySelector('.exec-mode-desc');
      const titleMonthly = cardMonthly.querySelector('.exec-mode-title');
      const descMonthly = cardMonthly.querySelector('.exec-mode-desc');
      if (titleMonthly) titleMonthly.className = "exec-mode-title font-black text-xs sm:text-sm text-slate-950";
      if (descMonthly) descMonthly.className = "exec-mode-desc text-xs text-slate-700 mt-1.5 leading-relaxed";
      if (titleWeekly) titleWeekly.className = "exec-mode-title font-black text-xs sm:text-sm text-white";
      if (descWeekly) descWeekly.className = "exec-mode-desc text-xs text-slate-300 mt-1.5 leading-relaxed";
    }
  }

  if (!silent && lastExecutiveComputedData) {
    renderExecutiveReportPreview(lastExecutiveComputedData);
  }
}

/**
 * Mengubah rentang tanggal otomatis saat Quick Month dipilih
 */
function handleExecQuickMonthChange(ymVal) {
  if (!ymVal || !ymVal.includes('-')) return;
  const [yStr, mStr] = ymVal.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const lastDay = new Date(y, m, 0).getDate();
  const fromInp = document.getElementById('execFromDate');
  const toInp = document.getElementById('execToDate');
  if (fromInp) fromInp.value = `${yStr}-${mStr}-01`;
  if (toInp) toInp.value = `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
}

/**
 * Preset cepat rentang tanggal: Last 7 Days, MTD, Full Last Month
 */
function applyExecDatePreset(preset) {
  const toLocalYMD = (dObj) => {
    const y = dObj.getFullYear();
    const m = String(dObj.getMonth() + 1).padStart(2, '0');
    const d = String(dObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const now = new Date();
  const fromInp = document.getElementById('execFromDate');
  const toInp = document.getElementById('execToDate');
  const monthInp = document.getElementById('execQuickMonth');
  if (!fromInp || !toInp) return;

  if (preset === 'LAST_7') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    fromInp.value = toLocalYMD(start);
    toInp.value = toLocalYMD(now);
    setExecutiveReportMode('WEEKLY', true);
  } else if (preset === 'MTD') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    fromInp.value = toLocalYMD(start);
    toInp.value = toLocalYMD(now);
    if (monthInp) monthInp.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    setExecutiveReportMode('MONTHLY', true);
  } else if (preset === 'LAST_MONTH') {
    const firstPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastPrev = new Date(now.getFullYear(), now.getMonth(), 0);
    fromInp.value = toLocalYMD(firstPrev);
    toInp.value = toLocalYMD(lastPrev);
    if (monthInp) monthInp.value = `${firstPrev.getFullYear()}-${String(firstPrev.getMonth() + 1).padStart(2, '0')}`;
    setExecutiveReportMode('MONTHLY', true);
  }

  loadExecutiveReportData();
}

/**
 * Toggle panel lipat edit manual narasi Bab I - IV
 */
function toggleCustomizeNarrativesPanel() {
  const panel = document.getElementById('execCustomNarrativesPanel');
  if (!panel) return;
  panel.classList.toggle('hidden');
}

function handleCustomNarrativeInput() {
  customChapterNarratives.bab1 = (document.getElementById('execCustomBab1')?.value || '').trim();
  customChapterNarratives.bab2 = (document.getElementById('execCustomBab2')?.value || '').trim();
  customChapterNarratives.bab3 = (document.getElementById('execCustomBab3')?.value || '').trim();
  customChapterNarratives.bab4 = (document.getElementById('execCustomBab4')?.value || '').trim();

  if (lastExecutiveComputedData) {
    renderExecutiveReportPreview(lastExecutiveComputedData);
  }
}

function resetCustomNarratives() {
  customChapterNarratives = { bab1: '', bab2: '', bab3: '', bab4: '' };
  ['execCustomBab1', 'execCustomBab2', 'execCustomBab3', 'execCustomBab4'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  if (lastExecutiveComputedData) {
    renderExecutiveReportPreview(lastExecutiveComputedData);
  }
  showToast('Custom chapter narratives cleared.', 'info');
}

/**
 * Menarik peta harga & kategori dari server (On-Demand Server-Side Join)
 */
async function ensurePartValuationMetadataLoaded() {
  if (partValuationLoadedSite === currentSite && Object.keys(partValuationMetaMap).length > 0) {
    return { ok: true };
  }

  try {
    const res = await fetch(`${API_URL}?action=GET_PART_VALUATION_META&site=${currentSite}`);
    const json = await res.json();
    if (json.status === 'SUCCESS' && json.data && typeof json.data === 'object') {
      partValuationMetaMap = json.data;
      partValuationLoadedSite = currentSite;
      return { ok: true };
    }
    return {
      ok: false,
      reason: json.message || 'Backend GAS belum di-update ke New Version pada URL API aktif.'
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'Gagal terhubung ke server untuk memuat Part_Category.'
    };
  }
}

/**
 * Pemetaan 5 kelompok baku di sisi klien menggunakan hasil Server-Side Join
 */
function classifyPartGroupClient(cleanPn, desc) {
  const upPn = String(cleanPn || '').toUpperCase().trim();
  const meta = partValuationMetaMap[upPn];
  if (meta && meta.category) {
    return {
      category: meta.category,
      unitCost: parseFloat(meta.unitCost) || 0,
      hasMasterCost: (parseFloat(meta.unitCost) || 0) > 0
    };
  }

  // Fallback jika PN belum terdaftar di Part_Category
  const d = String(desc || '').toUpperCase();
  let fallbackCat = 'OTHERS';
  if (/\b(OIL|GREASE|LUBRICANT|COOLANT|FLUID)\b/.test(d)) fallbackCat = 'LOG';
  else if (/\b(TYRE|TIRE|BAN)\b/.test(d)) fallbackCat = 'TYRE';
  else if (/\b(HOSE|FITTING|ADAPTOR|ADAPTER|COUPLING|NIPPLE)\b/.test(d)) fallbackCat = 'HOSE & FITTING';

  return {
    category: fallbackCat,
    unitCost: 0,
    hasMasterCost: false
  };
}

/**
 * Memuat & menghitung seluruh data laporan eksekutif (Bab I - Bab V + Pareto 80/20)
 */
async function loadExecutiveReportData() {
  const fromDate = document.getElementById('execFromDate')?.value || '';
  const toDate = document.getElementById('execToDate')?.value || '';
  const catFilter = document.getElementById('execCategoryFilter')?.value || 'ALL';
  const statusEl = document.getElementById('execReportStatusText');

  if (!fromDate || !toDate) {
    showToast('Please select From Date and To Date!', 'warning');
    return;
  }
  if (fromDate > toDate) {
    showToast('From Date cannot be later than To Date!', 'warning');
    return;
  }

  if (statusEl) {
    statusEl.innerHTML = `<i class="fa-solid fa-spinner animate-spin text-amber-400 mr-1.5"></i>Synchronizing Part_Category valuation & computing Pareto 80/20 balances...`;
  }

  try {
    const metaStatus = await ensurePartValuationMetadataLoaded();

    const groupsOrder = ['SPARE PART', 'LOG', 'TYRE', 'HOSE & FITTING', 'OTHERS'];
    const groupSummaryMap = new Map();
    groupsOrder.forEach(g => {
      groupSummaryMap.set(g, {
        group: g,
        itemCount: 0,
        begQty: 0,
        inQty: 0,
        outQty: 0,
        endQty: 0,
        begValue: 0,
        inValue: 0,
        outValue: 0,
        endValue: 0
      });
    });

    const itemRows = [];
    const dailyTransactions = [];
    let unpricedCount = 0;

    masterStockData.forEach(part => {
      const cleanPn = String(part.cleanPn || part.partNumber || '').trim();
      const desc = String(part.partDescription || '').trim();
      const uom = String(part.uom || 'PC').trim();
      const binLoc = String(part.binLoc || '--').trim();
      const meta = classifyPartGroupClient(cleanPn, desc);

      if (!meta.hasMasterCost) unpricedCount++;

      const history = part.history || [];
      let totalNetAllHistory = 0;
      history.forEach(h => {
        totalNetAllHistory += (parseFloat(h.inQty) || 0) - Math.abs(parseFloat(h.outQty) || 0);
      });

      const initialStockBeforeHistory = (parseFloat(part.stockBalance) || 0) - totalNetAllHistory;

      let netBeforePeriod = 0;
      let periodInQty = 0;
      let periodOutQty = 0;

      history.forEach(h => {
        const hDate = String(h.date || '').trim();
        const inQ = parseFloat(h.inQty) || 0;
        const outQ = Math.abs(parseFloat(h.outQty) || 0);

        if (hDate && hDate < fromDate) {
          netBeforePeriod += (inQ - outQ);
        } else if (hDate && hDate >= fromDate && hDate <= toDate) {
          periodInQty += inQ;
          periodOutQty += outQ;

          if (catFilter === 'ALL' || meta.category === catFilter) {
            const txQty = inQ > 0 ? inQ : outQ;
            dailyTransactions.push({
              date: hDate,
              type: inQ > 0 ? 'IN' : 'OUT',
              docNo: h.docNo || '-',
              cleanPn: cleanPn,
              desc: desc,
              category: meta.category,
              unitOrVendor: inQ > 0 ? (h.mechanic || '-') : (h.unit || '-'),
              qty: txQty,
              uom: uom,
              unitCost: meta.unitCost,
              totalValue: Math.round(txQty * meta.unitCost)
            });
          }
        }
      });

      const begQty = Math.max(0, Math.round((initialStockBeforeHistory + netBeforePeriod) * 1000) / 1000);
      const endQty = Math.max(0, Math.round((begQty + periodInQty - periodOutQty) * 1000) / 1000);

      const unitCost = meta.unitCost;
      const begVal = Math.round(begQty * unitCost);
      const inVal = Math.round(periodInQty * unitCost);
      const outVal = Math.round(periodOutQty * unitCost);
      const endVal = Math.round(endQty * unitCost);

      // Akumulasikan ke Summary 5 Kelompok Utama
      const grpObj = groupSummaryMap.get(meta.category) || groupSummaryMap.get('OTHERS');
      grpObj.itemCount += 1;
      grpObj.begQty += begQty;
      grpObj.inQty += periodInQty;
      grpObj.outQty += periodOutQty;
      grpObj.endQty += endQty;
      grpObj.begValue += begVal;
      grpObj.inValue += inVal;
      grpObj.outValue += outVal;
      grpObj.endValue += endVal;

      // Masukkan ke rincian item jika sesuai filter & memiliki saldo atau mutasi pada periode
      if ((catFilter === 'ALL' || meta.category === catFilter) && (begQty > 0 || periodInQty > 0 || periodOutQty > 0 || endQty > 0)) {
        itemRows.push({
          cleanPn: cleanPn,
          desc: desc,
          category: meta.category,
          uom: uom,
          binLoc: binLoc,
          unitCost: unitCost,
          begQty: begQty,
          inQty: periodInQty,
          outQty: periodOutQty,
          endQty: endQty,
          begValue: begVal,
          inValue: inVal,
          outValue: outVal,
          endValue: endVal
        });
      }
    });

    // Urutkan rincian item berdasarkan Ending Stock Value terbesar
    itemRows.sort((a, b) => b.endValue - a.endValue || b.outValue - a.outValue);
    dailyTransactions.sort((a, b) => b.date.localeCompare(a.date) || a.docNo.localeCompare(b.docNo));

    // Kalkulasi Pareto 80/20: Top 10 High-Value Inventory (Ending Stock Value)
    const totalFilteredEndVal = itemRows.reduce((s, r) => s + r.endValue, 0);
    let cumEndVal = 0;
    const top10HighValue = itemRows
      .filter(r => r.endValue > 0)
      .slice(0, 10)
      .map(r => {
        cumEndVal += r.endValue;
        const sharePct = totalFilteredEndVal > 0 ? ((r.endValue / totalFilteredEndVal) * 100).toFixed(1) : '0.0';
        const cumPct = totalFilteredEndVal > 0 ? ((cumEndVal / totalFilteredEndVal) * 100).toFixed(1) : '0.0';
        return { ...r, sharePct, cumPct };
      });

    // Kalkulasi Pareto 80/20: Top 10 Cost Consumption (Outgoing Value)
    const sortedByOutCost = [...itemRows]
      .filter(r => r.outValue > 0)
      .sort((a, b) => b.outValue - a.outValue);
    const totalFilteredOutVal = sortedByOutCost.reduce((s, r) => s + r.outValue, 0);
    let cumOutVal = 0;
    const top10Consumption = sortedByOutCost.slice(0, 10).map(r => {
      cumOutVal += r.outValue;
      const sharePct = totalFilteredOutVal > 0 ? ((r.outValue / totalFilteredOutVal) * 100).toFixed(1) : '0.0';
      const cumPct = totalFilteredOutVal > 0 ? ((cumOutVal / totalFilteredOutVal) * 100).toFixed(1) : '0.0';
      return { ...r, sharePct, cumPct };
    });

    // Filter Old Core: HANYA status 'SENT' (item PENDING disembunyikan total)
    const dispatchedOldCores = oldCoreRegisterData.filter(c => {
      if (String(c.status || '').toUpperCase().trim() !== 'SENT') return false;
      const dCheck = String(c.dateSent || c.date || '').trim();
      if (!dCheck) return true;
      return dCheck >= fromDate && dCheck <= toDate;
    });

    const summaryList = groupsOrder.map(g => groupSummaryMap.get(g));
    const totals = summaryList.reduce((acc, row) => {
      acc.itemCount += row.itemCount;
      acc.begValue += row.begValue;
      acc.inValue += row.inValue;
      acc.outValue += row.outValue;
      acc.endValue += row.endValue;
      acc.begQty += row.begQty;
      acc.inQty += row.inQty;
      acc.outQty += row.outQty;
      acc.endQty += row.endQty;
      return acc;
    }, { itemCount: 0, begValue: 0, inValue: 0, outValue: 0, endValue: 0, begQty: 0, inQty: 0, outQty: 0, endQty: 0 });

    lastExecutiveComputedData = {
      site: currentSite,
      fromDate: fromDate,
      toDate: toDate,
      catFilter: catFilter,
      summaryList: summaryList,
      totals: totals,
      itemRows: itemRows,
      top10HighValue: top10HighValue,
      top10Consumption: top10Consumption,
      dailyTransactions: dailyTransactions,
      dispatchedOldCores: dispatchedOldCores,
      unpricedCount: unpricedCount,
      aiHtml: buildSmartRuleExecutiveSummary({
        site: currentSite,
        fromDate,
        toDate,
        summaryList,
        totals,
        top10HighValue,
        top10Consumption,
        dispatchedOldCores
      }),
      aiEngineLabel: 'Smart Rule Engine'
    };

    const badgeEl = document.getElementById('execAiEngineBadge');
    if (badgeEl) badgeEl.textContent = 'Analysis Engine: Smart Rule Engine';

    renderExecutiveReportPreview(lastExecutiveComputedData);

    if (statusEl) {
      const metaNotice = !metaStatus.ok
        ? ` <span class="text-amber-300 font-bold">(Catatan: ${metaStatus.reason})</span>`
        : '';
      statusEl.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400 mr-1.5"></i>Report ready: <strong>${itemRows.length} active valuation items</strong> &amp; <strong>${dispatchedOldCores.length} dispatched Old Core records</strong> (${formatDateIndo(fromDate)} – ${formatDateIndo(toDate)}).${metaNotice}`;
    }

    if (!metaStatus.ok) {
      showToast('Pastikan Code.gs & ExecutiveReport.gs sudah di-deploy ke New Version.', 'warning');
    } else {
      showToast(`Executive Report loaded for Site ${currentSite}!`, 'success');
    }
  } catch (err) {
    console.error('Error loading executive report:', err);
    if (statusEl) {
      statusEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-rose-400 mr-1.5"></i>Failed to compute report: ${err.message}`;
    }
    showToast('Failed to load Executive Report: ' + err.message, 'warning');
  }
}

/**
 * Mesin Analisa Lokal Berbasis Aturan (Smart Rule Engine)
 */
function buildSmartRuleExecutiveSummary(ctx) {
  const { site, fromDate, toDate, summaryList, totals, top10HighValue, top10Consumption, dispatchedOldCores } = ctx;
  const netDelta = totals.inValue - totals.outValue;
  const netDirection = netDelta >= 0
    ? `kenaikan bersih nilai persediaan sebesar <strong>+${formatRupiah(netDelta)}</strong>`
    : `penurunan bersih nilai persediaan sebesar <strong>-${formatRupiah(Math.abs(netDelta))}</strong>`;

  const sortedGroups = [...summaryList].sort((a, b) => b.endValue - a.endValue);
  const topGroup = sortedGroups[0] || { group: 'SPARE PART', endValue: 0, outValue: 0 };
  const topGroupShare = totals.endValue > 0 ? ((topGroup.endValue / totals.endValue) * 100).toFixed(1) : '0.0';

  const topOutGroup = [...summaryList].sort((a, b) => b.outValue - a.outValue)[0] || { group: '-', outValue: 0 };

  const topInvText = (top10HighValue || []).slice(0, 2).map(it =>
    `<code>${it.cleanPn}</code> (${it.desc}: <strong>${formatRupiah(it.endValue)}</strong>)`
  ).join(' dan ');

  const topCostText = (top10Consumption || []).slice(0, 2).map(it =>
    `<code>${it.cleanPn}</code> (${it.desc}: <strong>${formatRupiah(it.outValue)}</strong>)`
  ).join(' dan ');

  const totalCoreSentQty = (dispatchedOldCores || []).reduce((acc, c) => acc + (parseFloat(c.qty) || 1), 0);

  return `
    <ul class="list-disc pl-5 space-y-1.5 text-slate-800">
      <li>
        <strong>Posisi Valuasi Persediaan (Site ${site}):</strong> Selama periode <strong>${formatDateIndo(fromDate)} s/d ${formatDateIndo(toDate)}</strong>, nilai saldo persediaan akhir (<em>Ending Stock Value</em>) tercatat sebesar <strong>${formatRupiah(totals.endValue)}</strong> (dari saldo awal <strong>${formatRupiah(totals.begValue)}</strong>), dengan total penerimaan <strong>+${formatRupiah(totals.inValue)}</strong> dan beban pemakaian <strong>-${formatRupiah(totals.outValue)}</strong> (${netDirection}).
      </li>
      <li>
        <strong>Dominasi Kategori &amp; Pareto 80/20:</strong> Kelompok <strong>${topGroup.group}</strong> mendominasi struktur aset gudang sebesar <strong>${topGroupShare}%</strong> (<strong>${formatRupiah(topGroup.endValue)}</strong>)${topInvText ? `, dengan item bernilai aset tertinggi meliputi ${topInvText}` : ''}. Sementara itu, serapan biaya tertinggi terjadi pada kelompok <strong>${topOutGroup.group}</strong> sebesar <strong>${formatRupiah(topOutGroup.outValue)}</strong>${topCostText ? ` (pemakaian terbesar: ${topCostText})` : ''}.
      </li>
      <li>
        <strong>Realisasi Pengembalian Old Core (SKHQ):</strong> Tercatat sebanyak <strong>${dispatchedOldCores.length} dokumen/baris pengiriman</strong> (total <strong>${totalCoreSentQty} PC</strong>) komponen bekas berstatus <strong>SENT</strong> telah diberangkatkan ke gudang pusat SKHQ pada periode laporan ini.
      </li>
      <li>
        <strong>Rekomendasi Tindakan Manajerial:</strong> Lakukan pemantauan ketat terhadap daftar <em>Top 10 High-Value Inventory</em> dan <em>Top 10 Cost Consumption</em> untuk mengoptimalkan perputaran modal kerja serta menjaga akurasi harga satuan pada master <code>Part_Category</code>.
      </li>
    </ul>
  `;
}

/**
 * Menghasilkan Analisa Eksekutif Menggunakan Gemini AI (Server-Side GAS)
 * dengan Fallback Otomatis ke Smart Rule Engine
 */
async function generateExecutiveAiWithGemini() {
  if (!lastExecutiveComputedData) {
    await loadExecutiveReportData();
    if (!lastExecutiveComputedData) return;
  }

  const btn = document.getElementById('btnGenerateGeminiAi');
  const badgeEl = document.getElementById('execAiEngineBadge');
  const aiContentEl = document.getElementById('execPaperAiContent');

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> <span>Analyzing with Gemini AI...</span>`;
  }

  try {
    const d = lastExecutiveComputedData;
    const compactPayload = {
      site: d.site,
      period: `${d.fromDate} to ${d.toDate}`,
      totalsIDR: {
        beginningValue: d.totals.begValue,
        incomingValue: d.totals.inValue,
        outgoingCost: d.totals.outValue,
        endingValue: d.totals.endValue
      },
      categories: d.summaryList.map(g => ({
        group: g.group,
        skuCount: g.itemCount,
        endingValueIDR: g.endValue,
        outgoingCostIDR: g.outValue
      })),
      top5HighValueInventory: d.top10HighValue.slice(0, 5).map(it => ({
        pn: it.cleanPn,
        desc: it.desc,
        category: it.category,
        endQty: it.endQty,
        endValueIDR: it.endValue,
        paretoSharePct: it.sharePct
      })),
      top5CostConsumption: d.top10Consumption.slice(0, 5).map(it => ({
        pn: it.cleanPn,
        desc: it.desc,
        category: it.category,
        outQty: it.outQty,
        outValueIDR: it.outValue,
        paretoSharePct: it.sharePct
      })),
      dispatchedOldCoreCount: d.dispatchedOldCores.length
    };

    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'GENERATE_EXECUTIVE_AI',
        site: d.site,
        summaryPayload: compactPayload
      })
    });

    const json = await res.json();
    if (json.status === 'SUCCESS' && json.data && json.data.analysisHtml) {
      d.aiHtml = json.data.analysisHtml;
      d.aiEngineLabel = json.data.source || 'GEMINI_AI';
      if (badgeEl) badgeEl.textContent = `Analysis Engine: ${d.aiEngineLabel}`;
      if (aiContentEl) aiContentEl.innerHTML = d.aiHtml;
      renderExecutiveReportPreview(d);
      showToast('Executive AI Analysis generated by Gemini!', 'success');
    } else {
      throw new Error(json.message || 'Empty Gemini AI response');
    }
  } catch (err) {
    console.warn('Gemini AI fallback:', err);
    if (lastExecutiveComputedData) {
      lastExecutiveComputedData.aiHtml = buildSmartRuleExecutiveSummary(lastExecutiveComputedData);
      lastExecutiveComputedData.aiEngineLabel = 'Smart Rule Engine';
      if (badgeEl) badgeEl.textContent = 'Analysis Engine: Smart Rule Engine';
      renderExecutiveReportPreview(lastExecutiveComputedData);
    }
    showToast('Using Smart Rule Engine analysis (offline/quota fallback).', 'info');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> <span>Generate AI Analysis (Gemini)</span>`;
    }
  }
}

/**
 * Helper pemformat narasi kustom HTML aman
 */
function formatCustomNarrativeHtml(rawText) {
  if (!rawText) return '';
  const escaped = rawText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<div class="mb-2 p-2 bg-amber-50/90 border-l-4 border-amber-500 text-slate-900 text-[11px] leading-relaxed whitespace-pre-line font-medium">${escaped}</div>`;
}

/**
 * Render pratinjau dokumen laporan eksekutif lengkap (Bab I - Bab V)
 */
function renderExecutiveReportPreview(data) {
  const container = document.getElementById('execPaperPreviewContainer');
  if (!container) return;

  const includeDailyLedger = document.getElementById('execIncludeDailyLedger')?.checked ?? true;
  const includeManualSign = document.getElementById('execIncludeManualSignature')?.checked ?? false;
  const specialNotes = (document.getElementById('execSpecialNotesInput')?.value || '').trim();

  const modeTitle = executiveReportMode === 'WEEKLY'
    ? 'WEEKLY OPERATIONAL & INVENTORY VALUATION REPORT (TACTICAL)'
    : 'MONTHLY MANAGEMENT INVENTORY VALUATION & COST REPORT';

  const now = new Date();
  const printTimeStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WIB`;
  const userName = currentUser?.name || 'Adi Pranata';

  // Bab II: Summary Stock Balance Total WH (5 Kelompok Baku)
  const summaryRowsHtml = data.summaryList.map((row, idx) => {
    const sharePct = data.totals.endValue > 0 ? ((row.endValue / data.totals.endValue) * 100).toFixed(1) : '0.0';
    return `
      <tr class="border-b border-slate-800">
        <td class="py-1.5 px-2 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1.5 px-2.5 border border-slate-800 font-black text-slate-950">${row.group}</td>
        <td class="py-1.5 px-2 border border-slate-800 text-center font-mono">${row.itemCount}</td>
        <td class="py-1.5 px-2.5 border border-slate-800 text-right font-mono">${formatRupiah(row.begValue)}</td>
        <td class="py-1.5 px-2.5 border border-slate-800 text-right font-mono text-emerald-900 font-bold">${formatRupiah(row.inValue)}</td>
        <td class="py-1.5 px-2.5 border border-slate-800 text-right font-mono text-rose-900 font-bold">${formatRupiah(row.outValue)}</td>
        <td class="py-1.5 px-2.5 border border-slate-800 text-right font-mono font-black bg-amber-50/70">${formatRupiah(row.endValue)}</td>
        <td class="py-1.5 px-2 border border-slate-800 text-center font-mono font-bold">${sharePct}%</td>
      </tr>
    `;
  }).join('');

  // Bab III-A: Pareto 80/20 - Top 10 High-Value Inventory
  const top10HighValueHtml = data.top10HighValue.length === 0
    ? `<tr><td colspan="6" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada saldo bernilai pada periode ini.</td></tr>`
    : data.top10HighValue.map((it, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-bold text-slate-950">${it.cleanPn}</td>
        <td class="py-1 px-2 border border-slate-800 font-semibold text-slate-800">${it.desc}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${it.endQty} ${it.uom}</td>
        <td class="py-1 px-2 border border-slate-800 text-right font-mono font-black bg-amber-50/60">${formatRupiah(it.endValue)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${it.sharePct}% <span class="text-slate-500 font-normal">(${it.cumPct}%)</span></td>
      </tr>
    `).join('');

  // Bab III-B: Pareto 80/20 - Top 10 Cost Consumption
  const top10ConsumptionHtml = data.top10Consumption.length === 0
    ? `<tr><td colspan="6" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada pemakaian keluar (Outgoing) bernilai pada periode ini.</td></tr>`
    : data.top10Consumption.map((it, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-bold text-slate-950">${it.cleanPn}</td>
        <td class="py-1 px-2 border border-slate-800 font-semibold text-slate-800">${it.desc}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${it.outQty} ${it.uom}</td>
        <td class="py-1 px-2 border border-slate-800 text-right font-mono font-black text-rose-950 bg-rose-50/60">${formatRupiah(it.outValue)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${it.sharePct}% <span class="text-slate-500 font-normal">(${it.cumPct}%)</span></td>
      </tr>
    `).join('');

  // Bab III-C: Tabel Rincian Lengkap Valuasi Persediaan per Item (Qty x Unit Cost)
  const detailRowsHtml = data.itemRows.length === 0
    ? `<tr><td colspan="11" class="py-4 text-center text-slate-500 italic border border-slate-800">Tidak ada mutasi atau saldo item pada periode & filter yang dipilih.</td></tr>`
    : data.itemRows.map((item, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${idx + 1}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-bold text-slate-950">${item.cleanPn}</td>
        <td class="py-1 px-2 border border-slate-800 font-semibold text-slate-800">${item.desc}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-bold text-[9px]">${item.category}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${item.uom}</td>
        <td class="py-1 px-2 border border-slate-800 text-right font-mono">${formatRupiah(item.unitCost)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${item.begQty}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono text-emerald-900 font-bold">${item.inQty > 0 ? '+' + item.inQty : '-'}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono text-rose-900 font-bold">${item.outQty > 0 ? '-' + item.outQty : '-'}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black bg-slate-50">${item.endQty}</td>
        <td class="py-1 px-2 border border-slate-800 text-right font-mono font-black bg-amber-50/60">${formatRupiah(item.endValue)}</td>
      </tr>
    `).join('');

  // Bab IV: Laporan Pengiriman Old Core ke SKHQ (HANYA STATUS SENT — Tanpa Foto Berat, Pakai Indikator Status)
  const totalDispatchedCoreQty = data.dispatchedOldCores.reduce((s, c) => s + (parseFloat(c.qty) || 1), 0);
  const oldCoreSentHtml = data.dispatchedOldCores.length === 0
    ? `<tr><td colspan="8" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada pengiriman Old Core berstatus SENT pada rentang tanggal ini.</td></tr>`
    : data.dispatchedOldCores.map((c, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${idx + 1}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono whitespace-nowrap">${formatDateIndo(c.dateSent || c.date)}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-black text-blue-950">${c.sjSiteNumber || '-'}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-bold">${c.cleanPn || c.partNumber}</td>
        <td class="py-1 px-2 border border-slate-800 font-semibold">${c.partDescription}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${c.unitId}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-black">${c.qty || 1} PC</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-bold text-[9px] ${c.photoUrl ? 'text-emerald-800 bg-emerald-50/60' : 'text-slate-400'}">
          ${c.photoUrl ? '&#10003; Photo Attached' : '-'}
        </td>
      </tr>
    `).join('');

  // Bab V (Opsional): Daily Transaction Ledger
  const dailyLedgerSectionHtml = includeDailyLedger ? `
    <div class="mt-4 break-before-auto">
      <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
        BAB V. LAMPIRAN DAILY TRANSACTION LEDGER (MUTASI IN &amp; OUT PERIODE BERJALAN)
      </h3>
      <table class="w-full border-collapse border border-slate-800 text-[10px]">
        <thead>
          <tr class="bg-slate-200 text-slate-950 font-black uppercase">
            <th class="py-1.5 px-1.5 border border-slate-800 w-9 text-center">No</th>
            <th class="py-1.5 px-2 border border-slate-800 w-24">Tanggal</th>
            <th class="py-1.5 px-1.5 border border-slate-800 w-14 text-center">Tipe</th>
            <th class="py-1.5 px-2 border border-slate-800 w-36">No Dokumen</th>
            <th class="py-1.5 px-2 border border-slate-800 w-32">Part Number</th>
            <th class="py-1.5 px-2 border border-slate-800">Deskripsi</th>
            <th class="py-1.5 px-2 border border-slate-800 w-32">Alokasi / Sumber</th>
            <th class="py-1.5 px-1.5 border border-slate-800 w-16 text-right">Qty</th>
            <th class="py-1.5 px-2 border border-slate-800 w-28 text-right">Nilai (Rp)</th>
          </tr>
        </thead>
        <tbody>
          ${data.dailyTransactions.length === 0
            ? `<tr><td colspan="9" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada transaksi harian pada periode ini.</td></tr>`
            : data.dailyTransactions.map((tx, idx) => `
              <tr class="border-b border-slate-300">
                <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${idx + 1}</td>
                <td class="py-1 px-2 border border-slate-800 font-mono whitespace-nowrap">${formatDateIndo(tx.date)}</td>
                <td class="py-1 px-1.5 border border-slate-800 text-center font-black ${tx.type === 'IN' ? 'text-emerald-800 bg-emerald-50' : 'text-rose-800 bg-rose-50'}">${tx.type}</td>
                <td class="py-1 px-2 border border-slate-800 font-mono font-bold">${tx.docNo}</td>
                <td class="py-1 px-2 border border-slate-800 font-mono font-bold">${tx.cleanPn}</td>
                <td class="py-1 px-2 border border-slate-800">${tx.desc}</td>
                <td class="py-1 px-2 border border-slate-800 font-semibold">${tx.unitOrVendor}</td>
                <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-bold">${tx.qty} ${tx.uom}</td>
                <td class="py-1 px-2 border border-slate-800 text-right font-mono font-bold">${formatRupiah(tx.totalValue)}</td>
              </tr>
            `).join('')
          }
        </tbody>
      </table>
    </div>
  ` : '';

  // Blok Pengesahan (Digital Stamp vs Manual Signature)
  const signatureSectionHtml = includeManualSign ? `
    <div class="grid grid-cols-3 gap-4 text-center text-xs mt-4 pt-2 avoid-break">
      <div class="border border-slate-800 rounded-lg p-3">
        <div class="font-bold text-slate-700 text-[10.5px]">Disiapkan Oleh:</div>
        <div class="mt-10 border-b border-slate-800 w-4/5 mx-auto"></div>
        <div class="font-black text-slate-950 text-[10.5px] mt-1">${userName}</div>
        <div class="text-[9.5px] text-slate-600">Plant &amp; Logistics Supervisor</div>
      </div>
      <div class="border border-slate-800 rounded-lg p-3">
        <div class="font-bold text-slate-700 text-[10.5px]">Diperiksa Oleh:</div>
        <div class="mt-10 border-b border-slate-800 w-4/5 mx-auto"></div>
        <div class="font-black text-slate-950 text-[10.5px] mt-1">Site Manager / PJO</div>
        <div class="text-[9.5px] text-slate-600">Site ${data.site} Operations</div>
      </div>
      <div class="border border-slate-800 rounded-lg p-3">
        <div class="font-bold text-slate-700 text-[10.5px]">Disetujui Oleh:</div>
        <div class="mt-10 border-b border-slate-800 w-4/5 mx-auto"></div>
        <div class="font-black text-slate-950 text-[10.5px] mt-1">Management / Head Office</div>
        <div class="text-[9.5px] text-slate-600">PT. KTC Coal Mining &amp; Energy</div>
      </div>
    </div>
  ` : `
    <div class="mt-4 pt-2.5 border-t-2 border-slate-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 bg-slate-50 border border-slate-800 rounded-lg px-3.5 py-2 text-xs avoid-break">
      <div>
        <span class="text-slate-600 font-bold uppercase text-[9.5px] block">Electronic Verification Stamp (SUPERADMIN):</span>
        <span class="font-black text-slate-950">${userName} (Plant &amp; Logistics Supervisor) — Site ${data.site}</span>
      </div>
      <div class="sm:text-right">
        <span class="text-slate-600 font-bold uppercase text-[9.5px] block">Generated Timestamp &amp; Engine:</span>
        <span class="font-mono font-bold text-slate-950">${printTimeStr} • ${data.aiEngineLabel}</span>
      </div>
    </div>
  `;

  container.innerHTML = `
    <div id="printableExecutiveReportDocument" class="bg-white text-slate-900 p-5 sm:p-7 rounded-2xl border-2 border-slate-300 shadow-sm font-sans">
      <!-- KOP SURAT KORPORAT -->
      <div class="border-b-4 border-double border-slate-900 pb-3 mb-4 flex justify-between items-start gap-3">
        <div class="flex items-center gap-3">
          <img src="logo-ktc.png" alt="KTC" class="h-12 w-auto object-contain" onerror="this.style.display='none'">
          <div>
            <h1 class="text-lg sm:text-xl font-black tracking-tight text-slate-950 leading-tight">PT. KTC COAL MINING &amp; ENERGY</h1>
            <p class="text-xs font-extrabold text-amber-800 uppercase tracking-wide mt-0.5">${modeTitle}</p>
            <p class="text-[11px] font-bold text-slate-600">Warehouse &amp; Inventory Valuation Site : ${data.site} &bull; Currency: IDR (Rupiah)</p>
          </div>
        </div>
        <div class="border-2 border-slate-900 rounded-lg px-3.5 py-2 bg-slate-50 text-right shrink-0">
          <div class="text-[10px] font-black uppercase text-slate-600">REPORTING PERIOD</div>
          <div class="text-xs font-mono font-black text-slate-950 mt-0.5">${formatDateIndo(data.fromDate)} — ${formatDateIndo(data.toDate)}</div>
          <div class="text-[10px] font-bold text-slate-700 mt-0.5">Category Filter: ${data.catFilter}</div>
        </div>
      </div>

      <!-- KARTU KPI EKSEKUTIF (4 PILAR VALUASI RUPIAH) -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
        <div class="border-2 border-slate-800 rounded-xl p-2.5 bg-slate-50">
          <div class="text-[9.5px] font-black uppercase text-slate-600">BEGINNING BALANCE</div>
          <div class="text-sm sm:text-base font-mono font-black text-slate-950 mt-0.5">${formatRupiah(data.totals.begValue)}</div>
        </div>
        <div class="border-2 border-emerald-800 rounded-xl p-2.5 bg-emerald-50/70">
          <div class="text-[9.5px] font-black uppercase text-emerald-900">TOTAL INCOMING (+)</div>
          <div class="text-sm sm:text-base font-mono font-black text-emerald-950 mt-0.5">${formatRupiah(data.totals.inValue)}</div>
        </div>
        <div class="border-2 border-rose-800 rounded-xl p-2.5 bg-rose-50/70">
          <div class="text-[9.5px] font-black uppercase text-rose-900">TOTAL OUTGOING (-)</div>
          <div class="text-sm sm:text-base font-mono font-black text-rose-950 mt-0.5">${formatRupiah(data.totals.outValue)}</div>
        </div>
        <div class="border-2 border-amber-600 rounded-xl p-2.5 bg-amber-100/80">
          <div class="text-[9.5px] font-black uppercase text-amber-950">ENDING STOCK BALANCE</div>
          <div class="text-sm sm:text-base font-mono font-black text-slate-950 mt-0.5">${formatRupiah(data.totals.endValue)}</div>
        </div>
      </div>

      <!-- BAB I: RINGKASAN KPI EKSEKUTIF & ANALISA OTOMATIS -->
      <div class="mb-4 border border-slate-800 rounded-xl overflow-hidden">
        <div class="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between">
          <span class="text-xs font-black uppercase tracking-wider">BAB I. RINGKASAN KPI EKSEKUTIF &amp; ANALISA OTOMATIS (${data.aiEngineLabel})</span>
          <span class="text-[10px] font-mono text-amber-300 font-bold">SITE ${data.site}</span>
        </div>
        <div class="p-3 bg-slate-50/80 text-xs leading-relaxed">
          ${formatCustomNarrativeHtml(customChapterNarratives.bab1)}
          <div id="execPaperAiContent">${data.aiHtml}</div>
        </div>
      </div>

      <!-- BAB II: SUMMARY STOCK BALANCE TOTAL WH PER 5 KELOMPOK -->
      <div class="mb-4">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB II. SUMMARY STOCK BALANCE TOTAL WH — 5 KELOMPOK BAKU (IDR)
        </h3>
        ${formatCustomNarrativeHtml(customChapterNarratives.bab2)}
        <table class="w-full border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[10px]">
              <th class="py-1.5 px-2 border border-slate-800 w-10 text-center">No</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-left">Kelompok Kategori</th>
              <th class="py-1.5 px-2 border border-slate-800 w-20 text-center">Jumlah SKU</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-right">Beginning Balance</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-right">Total Incoming (+)</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-right">Total Outgoing (-)</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-right bg-amber-100">Ending Stock Balance</th>
              <th class="py-1.5 px-2 border border-slate-800 w-16 text-center">Share</th>
            </tr>
          </thead>
          <tbody>
            ${summaryRowsHtml}
          </tbody>
          <tfoot>
            <tr class="bg-slate-900 text-white font-mono font-black text-xs">
              <td colspan="2" class="py-2 px-2.5 border border-slate-800 text-right uppercase">TOTAL INVENTORY VALUATION (${data.site})</td>
              <td class="py-2 px-2 border border-slate-800 text-center">${data.totals.itemCount}</td>
              <td class="py-2 px-2.5 border border-slate-800 text-right">${formatRupiah(data.totals.begValue)}</td>
              <td class="py-2 px-2.5 border border-slate-800 text-right text-emerald-300">${formatRupiah(data.totals.inValue)}</td>
              <td class="py-2 px-2.5 border border-slate-800 text-right text-rose-300">${formatRupiah(data.totals.outValue)}</td>
              <td class="py-2 px-2.5 border border-slate-800 text-right text-amber-300">${formatRupiah(data.totals.endValue)}</td>
              <td class="py-2 px-2 border border-slate-800 text-center">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- BAB III: ANALISA PARETO 80/20 & RINCIAN VALUASI PERSEDIAAN PER ITEM -->
      <div class="mb-4">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB III. ANALISA PARETO 80/20 &amp; RINCIAN VALUASI PERSEDIAAN PER ITEM (QTY &times; UNIT COST)
        </h3>
        ${formatCustomNarrativeHtml(customChapterNarratives.bab3)}

        <!-- Grid 2 Kolom: Top 10 High-Value Inventory & Top 10 Cost Consumption (Pareto 80/20) -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 my-2.5">
          <div>
            <div class="bg-amber-200 text-amber-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
              A. TOP 10 HIGH-VALUE INVENTORY (PARETO ENDING STOCK)
            </div>
            <table class="w-full border-collapse border border-slate-800 text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
                  <th class="py-1 px-1 border border-slate-800 w-7 text-center">#</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-24 text-left">Part Number</th>
                  <th class="py-1 px-1.5 border border-slate-800 text-left">Deskripsi</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-16 text-right">SOH</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-24 text-right">Ending Value</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-20 text-center">Share (Cum)</th>
                </tr>
              </thead>
              <tbody>${top10HighValueHtml}</tbody>
            </table>
          </div>

          <div>
            <div class="bg-rose-200 text-rose-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
              B. TOP 10 COST CONSUMPTION (PARETO OUTGOING COST)
            </div>
            <table class="w-full border-collapse border border-slate-800 text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
                  <th class="py-1 px-1 border border-slate-800 w-7 text-center">#</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-24 text-left">Part Number</th>
                  <th class="py-1 px-1.5 border border-slate-800 text-left">Deskripsi</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-16 text-right">Out Qty</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-24 text-right">Out Cost</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-20 text-center">Share (Cum)</th>
                </tr>
              </thead>
              <tbody>${top10ConsumptionHtml}</tbody>
            </table>
          </div>
        </div>

        <!-- Tabel C: Rincian Lengkap Seluruh Item -->
        <div class="bg-slate-200 text-slate-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800 mt-2">
          C. RINCIAN LENGKAP VALUASI &amp; MUTASI STOK PER ITEM (QTY &times; UNIT COST)
        </div>
        <table class="w-full border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9.5px]">
              <th class="py-1.5 px-1.5 border border-slate-800 w-9 text-center">No</th>
              <th class="py-1.5 px-2 border border-slate-800 w-32 text-left">Part Number</th>
              <th class="py-1.5 px-2 border border-slate-800 text-left">Deskripsi Barang</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-24 text-center">Kategori</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-12 text-center">UOM</th>
              <th class="py-1.5 px-2 border border-slate-800 w-28 text-right">Unit Cost</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-14 text-right">Beg</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-14 text-right">In (+)</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-14 text-right">Out (-)</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-14 text-right">End</th>
              <th class="py-1.5 px-2 border border-slate-800 w-32 text-right bg-amber-100">Ending Value</th>
            </tr>
          </thead>
          <tbody>
            ${detailRowsHtml}
          </tbody>
        </table>
      </div>

      <!-- BAB IV: LAPORAN PENGIRIMAN OLD CORE KE SKHQ (HANYA SENT) & CATATAN LAPANGAN -->
      <div class="mb-3">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB IV. LAPORAN PENGIRIMAN OLD CORE KE SKHQ (STATUS: SENT ONLY) &amp; CATATAN LAPANGAN
        </h3>
        ${formatCustomNarrativeHtml(customChapterNarratives.bab4)}
        <table class="w-full border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[9.5px]">
              <th class="py-1.5 px-1.5 border border-slate-800 w-9 text-center">No</th>
              <th class="py-1.5 px-2 border border-slate-800 w-24 text-left">Tgl Kirim</th>
              <th class="py-1.5 px-2 border border-slate-800 w-36 text-left">No. SPB Site</th>
              <th class="py-1.5 px-2 border border-slate-800 w-32 text-left">Part Number</th>
              <th class="py-1.5 px-2 border border-slate-800 text-left">Deskripsi Komponen</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-20 text-center">Unit ID</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-16 text-center">Qty</th>
              <th class="py-1.5 px-1.5 border border-slate-800 w-24 text-center">Foto Bukti</th>
            </tr>
          </thead>
          <tbody>
            ${oldCoreSentHtml}
          </tbody>
          <tfoot>
            <tr class="bg-slate-100 font-mono font-black text-[10.5px]">
              <td colspan="6" class="py-1.5 px-2 border border-slate-800 text-right uppercase">TOTAL OLD CORE DISPATCHED TO SKHQ (STATUS: SENT ONLY)</td>
              <td class="py-1.5 px-1.5 border border-slate-800 text-center">${totalDispatchedCoreQty} PC</td>
              <td class="py-1.5 px-1.5 border border-slate-800 text-center text-[9px] text-slate-600">VERIFIED</td>
            </tr>
          </tfoot>
        </table>

        ${specialNotes ? `
          <div class="mt-2.5 p-2.5 bg-amber-50 border border-amber-400 rounded-lg text-xs">
            <div class="font-black text-amber-950 uppercase text-[10px]">Special Field / Logistics Notes:</div>
            <div class="text-slate-800 mt-0.5 whitespace-pre-line">${specialNotes}</div>
          </div>
        ` : ''}
      </div>

      ${dailyLedgerSectionHtml}
      ${signatureSectionHtml}

      <div class="mt-3 pt-2 border-t border-slate-300 text-center text-[9.5px] text-slate-600">
        System-generated Executive Report via <strong class="text-slate-950">Digital Stock Card System v3.0</strong> &bull; Designed &amp; Developed by <strong class="text-slate-950">Adi Pranata</strong>
      </div>
    </div>
  `;
}

/**
 * Cetak / Simpan PDF Laporan Eksekutif (A4 Landscape)
 */
function printExecutiveReportA4Landscape() {
  const element = document.getElementById('printableExecutiveReportDocument');
  if (!element) {
    showToast('Please click "Load Report Data" first!', 'warning');
    return;
  }

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    window.print();
    return;
  }

  const siteTag = lastExecutiveComputedData?.site || currentSite;
  const periodTag = `${lastExecutiveComputedData?.fromDate || ''}_${lastExecutiveComputedData?.toDate || ''}`;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Executive_Report_${siteTag}_${periodTag}</title>
      <script src="https://cdn.tailwindcss.com"><\/script>
      <style>
        @page { size: A4 landscape; margin: 7mm 8mm; }
        body {
          background: #ffffff !important;
          color: #0f172a !important;
          margin: 0;
          padding: 0;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        #printableExecutiveReportDocument {
          border: none !important;
          box-shadow: none !important;
          padding: 0 !important;
        }
        .avoid-break { break-inside: avoid; page-break-inside: avoid; }
      </style>
    </head>
    <body>
      ${element.outerHTML}
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.focus();
            window.print();
            window.close();
          }, 550);
        };
      <\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}
