/**
 * ============================================================================
 * KTC STOCK CARD DIGITAL SYSTEM (v3.3 - Modular Architecture)
 * MODULE 4: EXECUTIVE REPORT ENGINE (SUPERADMIN ONLY)
 * 
 * Fitur:
 * 1. 3 Mode Laporan: Weekly Tactical | Monthly Executive Recap | Monthly Audit Appendix
 * 2. Standby Mode & Animasi Loading saat "Load Report Data" diklik
 * 3. Direct Editing Narasi Bab I (Hasil Gemini AI / Smart Rule Engine) & Bab II - IV
 * 4. Summary 5 Kelompok Baku + Indikator Kesehatan Stok (Active vs Non-Moving)
 * 5. Rekap Penerimaan Barang per Sumber (SKHQ Central vs Direct Vendor)
 * 6. Analisa Cost per Unit (Top 10 Unit ID per 5 Kelompok & Rekap per Jenis/Model Unit)
 * 7. Analisa Pareto 80/20 (Top 10 High-Value & Cost Consumption) + Top 10 Fast-Moving
 * 8. Laporan Old Core Dispatched (Status SENT Only - Ringan Tanpa Foto) & Cetak A4 Landscape
 * ============================================================================
 */

// Menyimpan narasi manual per Bab (I - IV) — Bab I otomatis terisi hasil AI/Sistem agar bisa langsung diedit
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
 * Mengembalikan tampilan area kertas laporan ke posisi Standby (sebelum Load Report Data diklik)
 */
function resetExecutiveReportToStandby() {
  const container = document.getElementById('execPaperPreviewContainer');
  const statusEl = document.getElementById('execReportStatusText');
  if (statusEl) {
    statusEl.innerHTML = `Select period and click <strong class="text-amber-300">"Load Report Data"</strong> to preview executive paper.`;
  }
  if (container) {
    container.innerHTML = `
      <div class="bg-slate-800/60 border-2 border-dashed border-slate-700 rounded-3xl p-10 text-center text-slate-400 space-y-2.5">
        <i class="fa-solid fa-file-invoice-dollar text-4xl text-amber-400/80"></i>
        <div class="font-bold text-sm sm:text-base text-slate-200">Executive Valuation Paper Standby (Site ${currentSite})</div>
        <p class="text-xs max-w-lg mx-auto leading-relaxed">
          Pilih mode laporan dan rentang tanggal di atas, lalu klik tombol <strong class="text-amber-300">Load Report Data</strong> untuk menarik harga satuan dari <code>Part_Category</code> dan menghitung seluruh rekapan manajemen.
        </p>
      </div>
    `;
  }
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
  setExecutiveReportMode(executiveReportMode || 'MONTHLY_RECAP', true);
}

/**
 * Mengatur 3 Kartu Mode Laporan:
 * 'WEEKLY' | 'MONTHLY_RECAP' | 'MONTHLY_AUDIT'
 */
function setExecutiveReportMode(mode, silent = false) {
  const validModes = ['WEEKLY', 'MONTHLY_RECAP', 'MONTHLY_AUDIT'];
  executiveReportMode = validModes.includes(mode) ? mode : 'MONTHLY_RECAP';

  const modesConfig = [
    {
      key: 'WEEKLY',
      cardId: 'execModeCardWeekly',
      badgeId: 'execModeBadgeWeekly',
      activeBadgeText: 'Active • Tactical',
      inactiveBadgeText: '7-Day Focus'
    },
    {
      key: 'MONTHLY_RECAP',
      cardId: 'execModeCardMonthlyRecap',
      badgeId: 'execModeBadgeMonthlyRecap',
      activeBadgeText: 'Active • Management',
      inactiveBadgeText: 'Executive Summary'
    },
    {
      key: 'MONTHLY_AUDIT',
      cardId: 'execModeCardMonthlyAudit',
      badgeId: 'execModeBadgeMonthlyAudit',
      activeBadgeText: 'Active • Detail Audit',
      inactiveBadgeText: 'Item & Ledger'
    }
  ];

  modesConfig.forEach(cfg => {
    const card = document.getElementById(cfg.cardId);
    const badge = document.getElementById(cfg.badgeId);
    if (!card) return;

    const isActive = cfg.key === executiveReportMode;
    const titleEl = card.querySelector('.exec-mode-title');
    const descEl = card.querySelector('.exec-mode-desc');

    if (isActive) {
      card.className = "text-left p-4 rounded-2xl border-2 border-amber-400 bg-amber-50/95 shadow-sm transition-all cursor-pointer";
      if (badge) {
        badge.textContent = cfg.activeBadgeText;
        badge.className = "px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase shrink-0";
      }
      if (titleEl) titleEl.className = "exec-mode-title font-black text-xs sm:text-sm text-slate-950";
      if (descEl) descEl.className = "exec-mode-desc text-xs text-slate-700 mt-1.5 leading-relaxed";
    } else {
      card.className = "text-left p-4 rounded-2xl border-2 border-slate-600 bg-slate-800/70 hover:border-slate-500 transition-all cursor-pointer";
      if (badge) {
        badge.textContent = cfg.inactiveBadgeText;
        badge.className = "px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-700 text-slate-300 uppercase shrink-0";
      }
      if (titleEl) titleEl.className = "exec-mode-title font-black text-xs sm:text-sm text-white";
      if (descEl) descEl.className = "exec-mode-desc text-xs text-slate-300 mt-1.5 leading-relaxed";
    }
  });

  // Tampilkan/sembunyikan opsi khusus mode Audit (Include All Static Stock Items)
  const auditOptionWrap = document.getElementById('execAuditStaticOptionWrap');
  if (auditOptionWrap) {
    if (executiveReportMode === 'MONTHLY_AUDIT') {
      auditOptionWrap.classList.remove('hidden');
    } else {
      auditOptionWrap.classList.add('hidden');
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
    if (executiveReportMode === 'WEEKLY') setExecutiveReportMode('MONTHLY_RECAP', true);
  } else if (preset === 'LAST_MONTH') {
    const firstPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastPrev = new Date(now.getFullYear(), now.getMonth(), 0);
    fromInp.value = toLocalYMD(firstPrev);
    toInp.value = toLocalYMD(lastPrev);
    if (monthInp) monthInp.value = `${firstPrev.getFullYear()}-${String(firstPrev.getMonth() + 1).padStart(2, '0')}`;
    if (executiveReportMode === 'WEEKLY') setExecutiveReportMode('MONTHLY_RECAP', true);
  }

  loadExecutiveReportData();
}

/**
 * Konversi HTML ringkasan AI/Rule Engine menjadi teks poin bersih agar mudah diedit manual
 */
function convertHtmlSummaryToEditableText(htmlStr) {
  if (!htmlStr) return '';
  const tmp = document.createElement('div');
  tmp.innerHTML = htmlStr;
  const items = tmp.querySelectorAll('li');
  if (items.length > 0) {
    return Array.from(items)
      .map(li => '• ' + li.textContent.replace(/\s+/g, ' ').trim())
      .join('\n\n');
  }
  return tmp.textContent.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Konversi teks hasil editan user pada Bab I menjadi HTML rapi untuk kertas laporan
 */
function convertEditableTextToHtmlSummary(textStr) {
  if (!textStr || !textStr.trim()) return '';
  const lines = textStr
    .split(/\n+/)
    .map(l => l.trim())
    .filter(Boolean);

  const listItemsHtml = lines.map(line => {
    const cleanLine = line.replace(/^[•\-*]\s*/, '');
    const escaped = cleanLine
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    // Tebalkan judul sebelum titik dua (misal "Posisi Valuasi Persediaan:")
    const formatted = escaped.replace(/^([^:]{3,55}:)/, '<strong>$1</strong>');
    return `<li>${formatted}</li>`;
  }).join('');

  return `<ul class="list-disc pl-5 space-y-1.5 text-slate-800">${listItemsHtml}</ul>`;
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
    if (customChapterNarratives.bab1) {
      lastExecutiveComputedData.aiHtml = convertEditableTextToHtmlSummary(customChapterNarratives.bab1);
    }
    renderExecutiveReportPreview(lastExecutiveComputedData);
  }
}

function resetCustomNarratives() {
  customChapterNarratives = { bab1: '', bab2: '', bab3: '', bab4: '' };
  ['execCustomBab2', 'execCustomBab3', 'execCustomBab4'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  if (lastExecutiveComputedData) {
    const regeneratedHtml = buildSmartRuleExecutiveSummary(lastExecutiveComputedData);
    lastExecutiveComputedData.aiHtml = regeneratedHtml;
    lastExecutiveComputedData.aiEngineLabel = 'Smart Rule Engine';
    const bab1El = document.getElementById('execCustomBab1');
    if (bab1El) {
      bab1El.value = convertHtmlSummaryToEditableText(regeneratedHtml);
      customChapterNarratives.bab1 = bab1El.value.trim();
    }
    const badgeEl = document.getElementById('execAiEngineBadge');
    if (badgeEl) badgeEl.textContent = 'Analysis Engine: Smart Rule Engine';
    renderExecutiveReportPreview(lastExecutiveComputedData);
  } else {
    const bab1El = document.getElementById('execCustomBab1');
    if (bab1El) bab1El.value = '';
  }

  showToast('Narratives reset to system default.', 'info');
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
 * Memuat & menghitung seluruh data laporan eksekutif dengan animasi loading
 */
async function loadExecutiveReportData() {
  const fromDate = document.getElementById('execFromDate')?.value || '';
  const toDate = document.getElementById('execToDate')?.value || '';
  const catFilter = document.getElementById('execCategoryFilter')?.value || 'ALL';
  const statusEl = document.getElementById('execReportStatusText');
  const loadBtn = document.getElementById('btnLoadExecReport');
  const container = document.getElementById('execPaperPreviewContainer');

  if (!fromDate || !toDate) {
    showToast('Please select From Date and To Date!', 'warning');
    return;
  }
  if (fromDate > toDate) {
    showToast('From Date cannot be later than To Date!', 'warning');
    return;
  }

  // Aktifkan animasi loading pada tombol dan area kertas
  if (loadBtn) {
    loadBtn.disabled = true;
    loadBtn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> <span>Loading Data...</span>`;
  }
  if (statusEl) {
    statusEl.innerHTML = `<i class="fa-solid fa-spinner animate-spin text-amber-400 mr-1.5"></i>Synchronizing Part_Category valuation & computing management recaps...`;
  }
  if (container) {
    container.innerHTML = `
      <div class="bg-slate-800/80 border-2 border-amber-400/50 rounded-3xl p-12 text-center text-slate-200 space-y-3 shadow-inner">
        <div class="inline-block animate-spin rounded-full h-11 w-11 border-4 border-amber-400 border-t-transparent"></div>
        <div class="font-black text-base text-amber-300">Menghitung Valuasi &amp; Rekapan Eksekutif (Site ${currentSite})...</div>
        <p class="text-xs text-slate-400 max-w-md mx-auto">
          Sedang mencocokkan harga satuan <code>Part_Category</code>, menghitung <em>Cost per Unit</em>, sumber pasokan SKHQ/Vendor, dan analisa Pareto 80/20...
        </p>
      </div>
    `;
  }

  // Beri jeda 1 frame agar animasi loading langsung ter-render di browser
  await new Promise(resolve => setTimeout(resolve, 40));

  try {
    const metaStatus = await ensurePartValuationMetadataLoaded();

    // Peta Master Equipment (Unit ID -> Model & Jenis)
    const equipMetaMap = new Map();
    (masterEquipmentList || []).forEach(eq => {
      const uid = String(eq.unitId || '').toUpperCase().trim();
      if (uid) {
        equipMetaMap.set(uid, {
          unitId: eq.unitId,
          model: eq.model || '-',
          jenis: eq.jenis || 'OTHER EQUIPMENT'
        });
      }
    });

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

    // Peta Rekap Incoming per Sumber (SKHQ vs Direct Vendor)
    const incomingSourceMap = new Map();
    // Peta Rekap Cost per Unit ID (rincian 5 kelompok)
    const unitCostMap = new Map();
    // Peta Rekap Cost per Jenis / Model Unit
    const modelTypeCostMap = new Map();

    // Indikator Kesehatan Stok (Active Moving vs Non-Moving/Static)
    const stockHealth = {
      activeSkuCount: 0,
      activeEndValue: 0,
      nonMovingSkuCount: 0,
      nonMovingEndValue: 0
    };

    const allStockItemRows = [];
    const activeMovementItemRows = [];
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
      let periodOutTxCount = 0;

      history.forEach(h => {
        const hDate = String(h.date || '').trim();
        const inQ = parseFloat(h.inQty) || 0;
        const outQ = Math.abs(parseFloat(h.outQty) || 0);

        if (hDate && hDate < fromDate) {
          netBeforePeriod += (inQ - outQ);
        } else if (hDate && hDate >= fromDate && hDate <= toDate) {
          periodInQty += inQ;
          periodOutQty += outQ;
          if (outQ > 0) periodOutTxCount++;

          const txQty = inQ > 0 ? inQ : outQ;
          const txVal = Math.round(txQty * meta.unitCost);

          // 1. Akumulasi Rekap Penerimaan Barang per Sumber (IN)
          if (inQ > 0 && (catFilter === 'ALL' || meta.category === catFilter)) {
            const rawVendor = String(h.mechanic || 'UNKNOWN SOURCE').trim();
            const isSkhq = /SKHQ|CENTRAL|HEAD\s*OFFICE/i.test(rawVendor);
            const sourceChannel = isSkhq ? 'SKHQ CENTRAL' : 'DIRECT VENDOR / OTHER';
            const srcKey = `${sourceChannel}__${rawVendor.toUpperCase()}`;

            if (!incomingSourceMap.has(srcKey)) {
              incomingSourceMap.set(srcKey, {
                channel: sourceChannel,
                sourceName: rawVendor,
                docSet: new Set(),
                lineCount: 0,
                totalQty: 0,
                totalValue: 0
              });
            }
            const sObj = incomingSourceMap.get(srcKey);
            if (h.docNo && h.docNo !== '-') sObj.docSet.add(h.docNo);
            sObj.lineCount += 1;
            sObj.totalQty += inQ;
            sObj.totalValue += txVal;
          }

          // 2. Akumulasi Analisa Cost per Unit & Model/Jenis Unit (OUT)
          if (outQ > 0 && (catFilter === 'ALL' || meta.category === catFilter)) {
            const rawUnit = String(h.unit || 'GENERAL / NON-UNIT').trim().toUpperCase();
            const eqInfo = equipMetaMap.get(rawUnit) || {
              unitId: rawUnit,
              model: rawUnit === '-' ? 'GENERAL WORKSHOP' : '-',
              jenis: rawUnit === '-' ? 'WORKSHOP / GENERAL' : 'UNREGISTERED UNIT'
            };

            if (!unitCostMap.has(rawUnit)) {
              unitCostMap.set(rawUnit, {
                unitId: rawUnit,
                model: eqInfo.model,
                jenis: eqInfo.jenis,
                mrSet: new Set(),
                sparePart: 0,
                log: 0,
                tyre: 0,
                hoseFitting: 0,
                others: 0,
                totalCost: 0
              });
            }
            const uObj = unitCostMap.get(rawUnit);
            if (h.docNo && h.docNo !== '-') uObj.mrSet.add(h.docNo);
            if (meta.category === 'SPARE PART') uObj.sparePart += txVal;
            else if (meta.category === 'LOG') uObj.log += txVal;
            else if (meta.category === 'TYRE') uObj.tyre += txVal;
            else if (meta.category === 'HOSE & FITTING') uObj.hoseFitting += txVal;
            else uObj.others += txVal;
            uObj.totalCost += txVal;

            // Akumulasi per Jenis & Model Unit
            const jenisKey = `${eqInfo.jenis}__${eqInfo.model}`;
            if (!modelTypeCostMap.has(jenisKey)) {
              modelTypeCostMap.set(jenisKey, {
                jenis: eqInfo.jenis,
                model: eqInfo.model,
                unitSet: new Set(),
                totalCost: 0
              });
            }
            const mObj = modelTypeCostMap.get(jenisKey);
            mObj.unitSet.add(rawUnit);
            mObj.totalCost += txVal;
          }

          // 3. Catat ke Daily Transaction Ledger
          if (catFilter === 'ALL' || meta.category === catFilter) {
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
              totalValue: txVal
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

      // Hitung Kesehatan Stok (Active Moving vs Non-Moving)
      const hasMovement = periodInQty > 0 || periodOutQty > 0;
      if (catFilter === 'ALL' || meta.category === catFilter) {
        if (hasMovement) {
          stockHealth.activeSkuCount += 1;
          stockHealth.activeEndValue += endVal;
        } else if (endQty > 0) {
          stockHealth.nonMovingSkuCount += 1;
          stockHealth.nonMovingEndValue += endVal;
        }

        const itemObj = {
          cleanPn: cleanPn,
          desc: desc,
          category: meta.category,
          uom: uom,
          binLoc: binLoc,
          unitCost: unitCost,
          begQty: begQty,
          inQty: periodInQty,
          outQty: periodOutQty,
          outTxCount: periodOutTxCount,
          endQty: endQty,
          begValue: begVal,
          inValue: inVal,
          outValue: outVal,
          endValue: endVal,
          hasMovement: hasMovement
        };

        if (begQty > 0 || hasMovement || endQty > 0) {
          allStockItemRows.push(itemObj);
        }
        if (hasMovement) {
          activeMovementItemRows.push(itemObj);
        }
      }
    });

    // Urutkan daftar item
    allStockItemRows.sort((a, b) => b.endValue - a.endValue || b.outValue - a.outValue);
    activeMovementItemRows.sort((a, b) => b.endValue - a.endValue || b.outValue - a.outValue);
    dailyTransactions.sort((a, b) => b.date.localeCompare(a.date) || a.docNo.localeCompare(b.docNo));

    // Rekap Incoming per Sumber
    const incomingSourcesList = Array.from(incomingSourceMap.values())
      .map(s => ({
        channel: s.channel,
        sourceName: s.sourceName,
        docCount: s.docSet.size,
        lineCount: s.lineCount,
        totalQty: Math.round(s.totalQty * 100) / 100,
        totalValue: s.totalValue
      }))
      .sort((a, b) => b.totalValue - a.totalValue || b.totalQty - a.totalQty);

    // Top 10 Unit ID dengan Pemakaian Biaya Tertinggi
    const allUnitsCostList = Array.from(unitCostMap.values())
      .map(u => ({
        ...u,
        mrCount: u.mrSet.size
      }))
      .sort((a, b) => b.totalCost - a.totalCost);
    const totalAllUnitsOutCost = allUnitsCostList.reduce((s, u) => s + u.totalCost, 0);
    const top10UnitsByCost = allUnitsCostList.slice(0, 10).map(u => ({
      ...u,
      sharePct: totalAllUnitsOutCost > 0 ? ((u.totalCost / totalAllUnitsOutCost) * 100).toFixed(1) : '0.0'
    }));

    // Rekap Biaya per Jenis & Model Unit
    const modelTypeCostList = Array.from(modelTypeCostMap.values())
      .map(m => ({
        jenis: m.jenis,
        model: m.model,
        unitCount: m.unitSet.size,
        totalCost: m.totalCost,
        sharePct: totalAllUnitsOutCost > 0 ? ((m.totalCost / totalAllUnitsOutCost) * 100).toFixed(1) : '0.0'
      }))
      .sort((a, b) => b.totalCost - a.totalCost);

    // Pareto 80/20: Top 10 High-Value Inventory
    const totalFilteredEndVal = allStockItemRows.reduce((s, r) => s + r.endValue, 0);
    let cumEndVal = 0;
    const top10HighValue = allStockItemRows
      .filter(r => r.endValue > 0)
      .slice(0, 10)
      .map(r => {
        cumEndVal += r.endValue;
        const sharePct = totalFilteredEndVal > 0 ? ((r.endValue / totalFilteredEndVal) * 100).toFixed(1) : '0.0';
        const cumPct = totalFilteredEndVal > 0 ? ((cumEndVal / totalFilteredEndVal) * 100).toFixed(1) : '0.0';
        return { ...r, sharePct, cumPct };
      });

    // Pareto 80/20: Top 10 Cost Consumption
    const sortedByOutCost = [...activeMovementItemRows]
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

    // Top 10 Fast-Moving Items (berdasarkan Frekuensi Transaksi MR & Kuantitas Keluar)
    const top10FastMoving = [...activeMovementItemRows]
      .filter(r => r.outQty > 0)
      .sort((a, b) => b.outTxCount - a.outTxCount || b.outQty - a.outQty)
      .slice(0, 10);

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

    const defaultAiHtml = buildSmartRuleExecutiveSummary({
      site: currentSite,
      fromDate,
      toDate,
      summaryList,
      totals,
      stockHealth,
      top10UnitsByCost,
      top10HighValue,
      top10Consumption,
      dispatchedOldCores
    });

    // Isi otomatis textarea Bab I agar user bisa langsung mengedit hasil analisa sistem
    const bab1Textarea = document.getElementById('execCustomBab1');
    if (bab1Textarea) {
      bab1Textarea.value = convertHtmlSummaryToEditableText(defaultAiHtml);
      customChapterNarratives.bab1 = bab1Textarea.value.trim();
    }

    lastExecutiveComputedData = {
      site: currentSite,
      fromDate: fromDate,
      toDate: toDate,
      catFilter: catFilter,
      summaryList: summaryList,
      totals: totals,
      stockHealth: stockHealth,
      incomingSourcesList: incomingSourcesList,
      top10UnitsByCost: top10UnitsByCost,
      totalAllUnitsOutCost: totalAllUnitsOutCost,
      modelTypeCostList: modelTypeCostList,
      allStockItemRows: allStockItemRows,
      activeMovementItemRows: activeMovementItemRows,
      top10HighValue: top10HighValue,
      top10Consumption: top10Consumption,
      top10FastMoving: top10FastMoving,
      dailyTransactions: dailyTransactions,
      dispatchedOldCores: dispatchedOldCores,
      unpricedCount: unpricedCount,
      aiHtml: defaultAiHtml,
      aiEngineLabel: 'Smart Rule Engine'
    };

    const badgeEl = document.getElementById('execAiEngineBadge');
    if (badgeEl) badgeEl.textContent = 'Analysis Engine: Smart Rule Engine';

    renderExecutiveReportPreview(lastExecutiveComputedData);

    if (statusEl) {
      const metaNotice = !metaStatus.ok
        ? ` <span class="text-amber-300 font-bold">(Catatan: ${metaStatus.reason})</span>`
        : '';
      statusEl.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400 mr-1.5"></i>Report ready: <strong>${activeMovementItemRows.length} active movement items</strong> (dari ${allStockItemRows.length} total stok) &amp; <strong>${dispatchedOldCores.length} dispatched Old Core</strong>.${metaNotice}`;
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
  } finally {
    if (loadBtn) {
      loadBtn.disabled = false;
      loadBtn.innerHTML = `<i class="fa-solid fa-arrows-rotate"></i> <span>Load Report Data</span>`;
    }
  }
}

/**
 * Mesin Analisa Lokal Berbasis Aturan (Smart Rule Engine)
 */
function buildSmartRuleExecutiveSummary(ctx) {
  const { site, fromDate, toDate, summaryList, totals, stockHealth, top10UnitsByCost, top10HighValue, top10Consumption, dispatchedOldCores } = ctx;
  const netDelta = totals.inValue - totals.outValue;
  const netDirection = netDelta >= 0
    ? `kenaikan bersih nilai persediaan sebesar <strong>+${formatRupiah(netDelta)}</strong>`
    : `penurunan bersih nilai persediaan sebesar <strong>-${formatRupiah(Math.abs(netDelta))}</strong>`;

  const sortedGroups = [...summaryList].sort((a, b) => b.endValue - a.endValue);
  const topGroup = sortedGroups[0] || { group: 'SPARE PART', endValue: 0, outValue: 0 };
  const topGroupShare = totals.endValue > 0 ? ((topGroup.endValue / totals.endValue) * 100).toFixed(1) : '0.0';

  const topUnit = (top10UnitsByCost || [])[0];
  const topUnitText = topUnit
    ? `Unit dengan serapan biaya tertinggi adalah <strong>${topUnit.unitId}</strong> (${topUnit.model}) sebesar <strong>${formatRupiah(topUnit.totalCost)}</strong> (${topUnit.sharePct}%).`
    : '';

  const totalHealthVal = (stockHealth?.activeEndValue || 0) + (stockHealth?.nonMovingEndValue || 0);
  const nonMovingPct = totalHealthVal > 0 ? (((stockHealth?.nonMovingEndValue || 0) / totalHealthVal) * 100).toFixed(1) : '0.0';

  const topCostText = (top10Consumption || []).slice(0, 2).map(it =>
    `<code>${it.cleanPn}</code> (${it.desc}: <strong>${formatRupiah(it.outValue)}</strong>)`
  ).join(' dan ');

  const totalCoreSentQty = (dispatchedOldCores || []).reduce((acc, c) => acc + (parseFloat(c.qty) || 1), 0);

  return `
    <ul class="list-disc pl-5 space-y-1.5 text-slate-800">
      <li>
        <strong>Posisi Valuasi &amp; Kesehatan Stok (Site ${site}):</strong> Periode <strong>${formatDateIndo(fromDate)} s/d ${formatDateIndo(toDate)}</strong> mencatat saldo persediaan akhir sebesar <strong>${formatRupiah(totals.endValue)}</strong> (masuk <strong>+${formatRupiah(totals.inValue)}</strong>, keluar <strong>-${formatRupiah(totals.outValue)}</strong>; ${netDirection}). Proporsi stok pasif (<em>non-moving</em>) tercatat sebesar <strong>${nonMovingPct}%</strong> (<strong>${formatRupiah(stockHealth?.nonMovingEndValue || 0)}</strong>).
      </li>
      <li>
        <strong>Dominasi Kategori &amp; Serapan Biaya Unit:</strong> Kelompok <strong>${topGroup.group}</strong> mendominasi aset gudang sebesar <strong>${topGroupShare}%</strong> (<strong>${formatRupiah(topGroup.endValue)}</strong>). ${topUnitText} ${topCostText ? `Komponen dengan beban biaya tertinggi meliputi ${topCostText}.` : ''}
      </li>
      <li>
        <strong>Realisasi Pengembalian Old Core (SKHQ):</strong> Sebanyak <strong>${dispatchedOldCores.length} baris pengiriman</strong> (total <strong>${totalCoreSentQty} PC</strong>) komponen bekas berstatus <strong>SENT</strong> telah resmi diberangkatkan ke gudang pusat SKHQ.
      </li>
      <li>
        <strong>Rekomendasi Manajerial:</strong> Prioritaskan evaluasi pemeliharaan pada <em>Top 10 Unit ID Biaya Tertinggi</em>, kendalikan stok komponen <em>Fast-Moving</em>, dan tinjau ulang item <em>Non-Moving</em> bernilai tinggi untuk efisiensi modal kerja.
      </li>
    </ul>
  `;
}

/**
 * Menghasilkan Analisa Eksekutif Menggunakan Gemini AI (Server-Side GAS)
 * sekaligus memperbarui textarea Bab I agar dapat diedit langsung
 */
async function generateExecutiveAiWithGemini() {
  if (!lastExecutiveComputedData) {
    await loadExecutiveReportData();
    if (!lastExecutiveComputedData) return;
  }

  const btn = document.getElementById('btnGenerateGeminiAi');
  const badgeEl = document.getElementById('execAiEngineBadge');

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
      stockHealth: d.stockHealth,
      categories: d.summaryList.map(g => ({
        group: g.group,
        skuCount: g.itemCount,
        endingValueIDR: g.endValue,
        outgoingCostIDR: g.outValue
      })),
      top5UnitsByCost: d.top10UnitsByCost.slice(0, 5).map(u => ({
        unitId: u.unitId,
        model: u.model,
        jenis: u.jenis,
        totalCostIDR: u.totalCost,
        sharePct: u.sharePct
      })),
      top5CostConsumption: d.top10Consumption.slice(0, 5).map(it => ({
        pn: it.cleanPn,
        desc: it.desc,
        outQty: it.outQty,
        outValueIDR: it.outValue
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

      const bab1Textarea = document.getElementById('execCustomBab1');
      if (bab1Textarea) {
        bab1Textarea.value = convertHtmlSummaryToEditableText(d.aiHtml);
        customChapterNarratives.bab1 = bab1Textarea.value.trim();
      }

      if (badgeEl) badgeEl.textContent = `Analysis Engine: ${d.aiEngineLabel}`;
      renderExecutiveReportPreview(d);
      showToast('Executive AI Analysis generated by Gemini!', 'success');
    } else {
      throw new Error(json.message || 'Empty Gemini AI response');
    }
  } catch (err) {
    console.warn('Gemini AI fallback:', err);
    if (lastExecutiveComputedData) {
      const fallbackHtml = buildSmartRuleExecutiveSummary(lastExecutiveComputedData);
      lastExecutiveComputedData.aiHtml = fallbackHtml;
      lastExecutiveComputedData.aiEngineLabel = 'Smart Rule Engine';

      const bab1Textarea = document.getElementById('execCustomBab1');
      if (bab1Textarea) {
        bab1Textarea.value = convertHtmlSummaryToEditableText(fallbackHtml);
        customChapterNarratives.bab1 = bab1Textarea.value.trim();
      }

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
 * Helper pemformat narasi tambahan Bab II - IV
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
 * Render pratinjau dokumen laporan eksekutif sesuai Mode yang dipilih:
 * - 'WEEKLY': Weekly Operational Report (Tactical)
 * - 'MONTHLY_RECAP': Monthly Executive Recap (Management Summary ±4-6 Halaman)
 * - 'MONTHLY_AUDIT': Monthly Audit Appendix (Item Valuation & Daily Transaction Ledger)
 */
function renderExecutiveReportPreview(data) {
  const container = document.getElementById('execPaperPreviewContainer');
  if (!container) return;

  const includeDailyLedger = document.getElementById('execIncludeDailyLedger')?.checked ?? false;
  const includeStaticItems = document.getElementById('execIncludeStaticItems')?.checked ?? false;
  const includeManualSign = document.getElementById('execIncludeManualSignature')?.checked ?? false;
  const specialNotes = (document.getElementById('execSpecialNotesInput')?.value || '').trim();

  const isAuditMode = executiveReportMode === 'MONTHLY_AUDIT';
  const modeTitle = executiveReportMode === 'WEEKLY'
    ? 'WEEKLY OPERATIONAL & INVENTORY VALUATION REPORT (TACTICAL)'
    : isAuditMode
      ? 'MONTHLY AUDIT APPENDIX — ITEM VALUATION & DAILY TRANSACTION LEDGER'
      : 'MONTHLY EXECUTIVE RECAP — MANAGEMENT INVENTORY & EQUIPMENT COST REPORT';

  const now = new Date();
  const printTimeStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WIB`;
  const userName = currentUser?.name || 'Adi Pranata';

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

  // ==========================================================================
  // MODE 3: MONTHLY AUDIT APPENDIX (RINCIAN ITEM + DAILY LEDGER)
  // ==========================================================================
  if (isAuditMode) {
    const targetItems = includeStaticItems ? data.allStockItemRows : data.activeMovementItemRows;
    const filterLabel = includeStaticItems
      ? `All Stock Items (${targetItems.length} SKU — termasuk stok pasif)`
      : `Active Movement Items Only (${targetItems.length} SKU — In > 0 atau Out > 0)`;

    const detailRowsHtml = targetItems.length === 0
      ? `<tr><td colspan="11" class="py-4 text-center text-slate-500 italic border border-slate-800">Tidak ada item pada filter & periode yang dipilih.</td></tr>`
      : targetItems.map((item, idx) => `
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

    const auditLedgerHtml = includeDailyLedger ? `
      <div class="mt-4">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          LAMPIRAN B. DAILY TRANSACTION LEDGER (MUTASI HARIAN IN &amp; OUT PERIODE BERJALAN)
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

    container.innerHTML = `
      <div id="printableExecutiveReportDocument" class="bg-white text-slate-900 p-5 sm:p-7 rounded-2xl border-2 border-slate-300 shadow-sm font-sans">
        <div class="border-b-4 border-double border-slate-900 pb-3 mb-4 flex justify-between items-start gap-3">
          <div class="flex items-center gap-3">
            <img src="logo-ktc.png" alt="KTC" class="h-12 w-auto object-contain" onerror="this.style.display='none'">
            <div>
              <h1 class="text-lg sm:text-xl font-black tracking-tight text-slate-950 leading-tight">PT. KTC COAL MINING &amp; ENERGY</h1>
              <p class="text-xs font-extrabold text-amber-800 uppercase tracking-wide mt-0.5">${modeTitle}</p>
              <p class="text-[11px] font-bold text-slate-600">Warehouse Site : ${data.site} &bull; Scope: ${filterLabel}</p>
            </div>
          </div>
          <div class="border-2 border-slate-900 rounded-lg px-3.5 py-2 bg-slate-50 text-right shrink-0">
            <div class="text-[10px] font-black uppercase text-slate-600">AUDIT PERIOD</div>
            <div class="text-xs font-mono font-black text-slate-950 mt-0.5">${formatDateIndo(data.fromDate)} — ${formatDateIndo(data.toDate)}</div>
            <div class="text-[10px] font-bold text-slate-700 mt-0.5">Category: ${data.catFilter}</div>
          </div>
        </div>

        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          LAMPIRAN A. RINCIAN VALUASI &amp; MUTASI STOK PER ITEM (QTY &times; UNIT COST) — ${filterLabel}
        </h3>
        <table class="w-full border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[9.5px]">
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
          <tbody>${detailRowsHtml}</tbody>
        </table>

        ${auditLedgerHtml}
        ${signatureSectionHtml}

        <div class="mt-3 pt-2 border-t border-slate-300 text-center text-[9.5px] text-slate-600">
          System-generated Audit Appendix via <strong class="text-slate-950">Digital Stock Card System v3.0</strong> &bull; Designed &amp; Developed by <strong class="text-slate-950">Adi Pranata</strong>
        </div>
      </div>
    `;
    return;
  }

  // ==========================================================================
  // MODE 1 & 2: WEEKLY TACTICAL & MONTHLY EXECUTIVE RECAP (RINGKAS ±4-6 HAL)
  // ==========================================================================

  // Bab II: Summary 5 Kelompok Utama + Indikator Kesehatan Stok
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

  const totalHealthVal = data.stockHealth.activeEndValue + data.stockHealth.nonMovingEndValue;
  const activeStockPct = totalHealthVal > 0 ? ((data.stockHealth.activeEndValue / totalHealthVal) * 100).toFixed(1) : '0.0';
  const nonMovingStockPct = totalHealthVal > 0 ? ((data.stockHealth.nonMovingEndValue / totalHealthVal) * 100).toFixed(1) : '0.0';

  // Bab III-A: Rekap Penerimaan Barang per Sumber (SKHQ vs Direct Vendor)
  const totalIncomingSourcesVal = data.incomingSourcesList.reduce((s, r) => s + r.totalValue, 0);
  const incomingSourceRowsHtml = data.incomingSourcesList.length === 0
    ? `<tr><td colspan="6" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada penerimaan barang (Incoming) pada periode ini.</td></tr>`
    : data.incomingSourcesList.map((src, idx) => {
      const sharePct = totalIncomingSourcesVal > 0 ? ((src.totalValue / totalIncomingSourcesVal) * 100).toFixed(1) : '0.0';
      return `
        <tr class="border-b border-slate-400 text-[10px]">
          <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${idx + 1}</td>
          <td class="py-1 px-2 border border-slate-800 font-black text-[9.5px] ${src.channel === 'SKHQ CENTRAL' ? 'text-blue-900 bg-blue-50/60' : 'text-amber-900 bg-amber-50/60'}">${src.channel}</td>
          <td class="py-1 px-2 border border-slate-800 font-bold text-slate-900">${src.sourceName}</td>
          <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${src.docCount} Dok (${src.lineCount} item)</td>
          <td class="py-1 px-2 border border-slate-800 text-right font-mono font-black text-emerald-950">${formatRupiah(src.totalValue)}</td>
          <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${sharePct}%</td>
        </tr>
      `;
    }).join('');

  // Bab III-B: Top 10 Unit ID dengan Pemakaian Biaya Tertinggi (Rincian 5 Kelompok)
  const top10UnitsHtml = data.top10UnitsByCost.length === 0
    ? `<tr><td colspan="10" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada pengeluaran ke Unit ID pada periode ini.</td></tr>`
    : data.top10UnitsByCost.map((u, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-black text-slate-950">${u.unitId}</td>
        <td class="py-1 px-2 border border-slate-800 font-semibold text-slate-700">${u.model} <span class="text-[9px] text-slate-500">(${u.jenis})</span></td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(u.sparePart)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(u.log)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(u.tyre)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(u.hoseFitting)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(u.others)}</td>
        <td class="py-1 px-2 border border-slate-800 text-right font-mono font-black bg-rose-50/70 text-rose-950">${formatRupiah(u.totalCost)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${u.sharePct}%</td>
      </tr>
    `).join('');

  // Bab III-C: Rekap Biaya per Jenis / Model Unit
  const modelTypeHtml = data.modelTypeCostList.length === 0
    ? `<tr><td colspan="5" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada data biaya per jenis unit.</td></tr>`
    : data.modelTypeCostList.map((m, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${idx + 1}</td>
        <td class="py-1 px-2 border border-slate-800 font-black text-slate-900">${m.jenis}</td>
        <td class="py-1 px-2 border border-slate-800 font-semibold text-slate-700">${m.model}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${m.unitCount} Unit</td>
        <td class="py-1 px-2 border border-slate-800 text-right font-mono font-black">${formatRupiah(m.totalCost)} <span class="text-slate-500 font-normal">(${m.sharePct}%)</span></td>
      </tr>
    `).join('');

  // Bab IV-A & B: Pareto 80/20 (Top 10 High-Value & Top 10 Cost Consumption)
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

  const top10ConsumptionHtml = data.top10Consumption.length === 0
    ? `<tr><td colspan="6" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada pemakaian keluar bernilai pada periode ini.</td></tr>`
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

  // Bab IV-C: Top 10 Fast-Moving Items (Frekuensi & Kuantitas Keluar Tertinggi)
  const top10FastMovingHtml = data.top10FastMoving.length === 0
    ? `<tr><td colspan="7" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada mutasi keluar pada periode ini.</td></tr>`
    : data.top10FastMoving.map((it, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-bold text-slate-950">${it.cleanPn}</td>
        <td class="py-1 px-2 border border-slate-800 font-semibold text-slate-800">${it.desc}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-bold text-[9px]">${it.category}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-black text-blue-900">${it.outTxCount}x MR</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black">${it.outQty} ${it.uom}</td>
        <td class="py-1 px-2 border border-slate-800 text-right font-mono">${formatRupiah(it.outValue)}</td>
      </tr>
    `).join('');

  // Bab V: Laporan Pengiriman Old Core ke SKHQ (HANYA STATUS SENT — Tanpa Foto Berat)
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

  // Opsional Lampiran Daily Ledger jika dicentang pada mode Recap/Weekly
  const optionalDailyLedgerHtml = includeDailyLedger ? `
    <div class="mt-4">
      <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
        LAMPIRAN TAMBAHAN. DAILY TRANSACTION LEDGER (MUTASI IN &amp; OUT PERIODE BERJALAN)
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

      <!-- BAB I: RINGKASAN KPI EKSEKUTIF & ANALISA OTOMATIS (EDITABLE) -->
      <div class="mb-4 border border-slate-800 rounded-xl overflow-hidden">
        <div class="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between">
          <span class="text-xs font-black uppercase tracking-wider">BAB I. RINGKASAN KPI EKSEKUTIF &amp; ANALISA OTOMATIS (${data.aiEngineLabel})</span>
          <span class="text-[10px] font-mono text-amber-300 font-bold">SITE ${data.site}</span>
        </div>
        <div id="execPaperAiContent" class="p-3 bg-slate-50/80 text-xs leading-relaxed">
          ${data.aiHtml}
        </div>
      </div>

      <!-- BAB II: SUMMARY STOCK BALANCE TOTAL WH & INDIKATOR KESEHATAN STOK -->
      <div class="mb-4">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB II. SUMMARY STOCK BALANCE TOTAL WH (5 KELOMPOK BAKU) &amp; INDIKATOR KESEHATAN STOK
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

        <!-- Indikator Kesehatan Stok (Active Moving vs Non-Moving/Static) -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2.5">
          <div class="p-2.5 bg-emerald-50/80 border border-emerald-700 rounded-lg flex items-center justify-between text-xs">
            <div>
              <div class="font-black text-emerald-950 uppercase text-[10px]">ACTIVE MOVING STOCK (BERGERAK PERIODE INI)</div>
              <div class="text-[10.5px] text-emerald-800 font-semibold">${data.stockHealth.activeSkuCount} SKU memiliki transaksi In / Out</div>
            </div>
            <div class="text-right font-mono">
              <div class="font-black text-emerald-950 text-xs sm:text-sm">${formatRupiah(data.stockHealth.activeEndValue)}</div>
              <div class="text-[10px] font-bold text-emerald-800">${activeStockPct}% dari SOH</div>
            </div>
          </div>

          <div class="p-2.5 bg-amber-50/80 border border-amber-700 rounded-lg flex items-center justify-between text-xs">
            <div>
              <div class="font-black text-amber-950 uppercase text-[10px]">SLOW / NON-MOVING STOCK (MENGENDAP)</div>
              <div class="text-[10.5px] text-amber-800 font-semibold">${data.stockHealth.nonMovingSkuCount} SKU bersaldo tanpa mutasi periode ini</div>
            </div>
            <div class="text-right font-mono">
              <div class="font-black text-amber-950 text-xs sm:text-sm">${formatRupiah(data.stockHealth.nonMovingEndValue)}</div>
              <div class="text-[10px] font-bold text-amber-800">${nonMovingStockPct}% dari SOH</div>
            </div>
          </div>
        </div>
      </div>

      <!-- BAB III: ANALISA COST PER UNIT & REKAP PENERIMAAN SUMBER BARANG -->
      <div class="mb-4">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB III. ANALISA COST PER UNIT (EQUIPMENT BREAKDOWN) &amp; REKAP SUMBER PENERIMAAN BARANG
        </h3>
        ${formatCustomNarrativeHtml(customChapterNarratives.bab3)}

        <!-- Sub-Tabel A: Top 10 Unit ID Biaya Tertinggi per 5 Kelompok -->
        <div class="bg-rose-200 text-rose-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800 mt-2">
          A. TOP 10 UNIT ID DENGAN PEMAKAIAN BIAYA TERTINGGI (RINCIAN 5 KELOMPOK KATEGORI)
        </div>
        <table class="w-full border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
              <th class="py-1 px-1 border border-slate-800 w-7 text-center">#</th>
              <th class="py-1 px-1.5 border border-slate-800 w-20 text-left">Unit ID</th>
              <th class="py-1 px-1.5 border border-slate-800 text-left">Model / Jenis Unit</th>
              <th class="py-1 px-1.5 border border-slate-800 text-right">Spare Part</th>
              <th class="py-1 px-1.5 border border-slate-800 text-right">LOG</th>
              <th class="py-1 px-1.5 border border-slate-800 text-right">Tyre</th>
              <th class="py-1 px-1.5 border border-slate-800 text-right">Hose &amp; Fit</th>
              <th class="py-1 px-1.5 border border-slate-800 text-right">Others</th>
              <th class="py-1 px-2 border border-slate-800 text-right bg-rose-100">Total Cost</th>
              <th class="py-1 px-1 border border-slate-800 w-12 text-center">Share</th>
            </tr>
          </thead>
          <tbody>${top10UnitsHtml}</tbody>
        </table>

        <!-- Grid 2 Kolom: Rekap Biaya per Jenis/Model Unit & Rekap Penerimaan SKHQ vs Vendor -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-2.5">
          <div>
            <div class="bg-slate-200 text-slate-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
              B. REKAP BIAYA PEMAKAIAN PER JENIS &amp; MODEL UNIT
            </div>
            <table class="w-full border-collapse border border-slate-800 text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
                  <th class="py-1 px-1 border border-slate-800 w-7 text-center">#</th>
                  <th class="py-1 px-1.5 border border-slate-800 text-left">Jenis Unit</th>
                  <th class="py-1 px-1.5 border border-slate-800 text-left">Model</th>
                  <th class="py-1 px-1 border border-slate-800 w-16 text-center">Populasi</th>
                  <th class="py-1 px-1.5 border border-slate-800 text-right">Total Cost (Share)</th>
                </tr>
              </thead>
              <tbody>${modelTypeHtml}</tbody>
            </table>
          </div>

          <div>
            <div class="bg-emerald-200 text-emerald-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
              C. REKAP PENERIMAAN BARANG PER SUMBER (SKHQ VS DIRECT VENDOR)
            </div>
            <table class="w-full border-collapse border border-slate-800 text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
                  <th class="py-1 px-1 border border-slate-800 w-7 text-center">#</th>
                  <th class="py-1 px-1.5 border border-slate-800 w-24 text-left">Jalur</th>
                  <th class="py-1 px-1.5 border border-slate-800 text-left">Asal SKHQ / Vendor</th>
                  <th class="py-1 px-1 border border-slate-800 w-24 text-center">Dokumen</th>
                  <th class="py-1 px-1.5 border border-slate-800 text-right">Nilai Masuk</th>
                  <th class="py-1 px-1 border border-slate-800 w-12 text-center">Share</th>
                </tr>
              </thead>
              <tbody>${incomingSourceRowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- BAB IV: ANALISA PARETO 80/20 & TOP 10 FAST-MOVING ITEMS -->
      <div class="mb-4">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB IV. ANALISA PARETO 80/20 (HIGH-VALUE &amp; COST CONSUMPTION) SERTA TOP 10 FAST-MOVING ITEMS
        </h3>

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

        <!-- Sub-Tabel C: Top 10 Fast-Moving Items (Frekuensi & Kuantitas Keluar Tertinggi) -->
        <div class="bg-blue-200 text-blue-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800 mt-2">
          C. TOP 10 FAST-MOVING ITEMS (FREKUENSI PENGAMBILAN MR &amp; KUANTITAS KELUAR TERTINGGI)
        </div>
        <table class="w-full border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
              <th class="py-1 px-1 border border-slate-800 w-7 text-center">#</th>
              <th class="py-1 px-2 border border-slate-800 w-32 text-left">Part Number</th>
              <th class="py-1 px-2 border border-slate-800 text-left">Deskripsi Barang</th>
              <th class="py-1 px-1.5 border border-slate-800 w-24 text-center">Kategori</th>
              <th class="py-1 px-1.5 border border-slate-800 w-20 text-center">Frekuensi</th>
              <th class="py-1 px-1.5 border border-slate-800 w-20 text-right">Total Out</th>
              <th class="py-1 px-2 border border-slate-800 w-28 text-right">Total Nilai Out</th>
            </tr>
          </thead>
          <tbody>${top10FastMovingHtml}</tbody>
        </table>
      </div>

      <!-- BAB V: LAPORAN PENGIRIMAN OLD CORE KE SKHQ (HANYA SENT) & CATATAN LAPANGAN -->
      <div class="mb-3">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB V. LAPORAN PENGIRIMAN OLD CORE KE SKHQ (STATUS: SENT ONLY) &amp; CATATAN LAPANGAN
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

      ${optionalDailyLedgerHtml}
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
