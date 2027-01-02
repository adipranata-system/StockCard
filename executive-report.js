/**
 * ============================================================================
 * KTC STOCK CARD DIGITAL SYSTEM (v3.6 - Modular Architecture)
 * MODULE 4: EXECUTIVE REPORT ENGINE (SUPERADMIN ONLY)
 * 
 * Fitur:
 * 1. 3 Mode Laporan: Weekly Tactical | Monthly Executive Recap | Monthly Audit Appendix
 * 2. Standby Mode & Animasi Loading saat "Load Report Data" diklik
 * 3. Filter Opsional "Exclude Fuel / DIESEL" (Default Unchecked)
 * 4. Direct Editing Narasi Bab I (Hasil Gemini AI / Smart Rule Engine) & Bab II - V
 * 5. Penjelasan Awam (Executive Explanatory Guide) di Setiap Bab
 * 6. Summary 5 Kelompok Baku + Indikator Kesehatan Stok (Active vs Non-Moving)
 * 7. Analisa Cost per Unit (Top 10 Unit ID & Rekap Jenis Unit dengan Model digabung koma)
 * 8. Rekap Penerimaan Barang (Ringkasan 4 Jalur Utama + Top 10 Sumber Terbesar)
 * 9. Analisa Pareto 80/20 + Top 10 Fast-Moving + Top 10 Slow/Non-Moving + Old Core SENT Only
 * 10. Kontrol Status Cut-Off Lock (Grace Period Tgl 1-2 & Manual Override SUPERADMIN)
 * 11. Mesin Cetak Mandiri 0-Detik A4 Landscape
 * ============================================================================
 */

// Menyimpan narasi manual per Bab (I - V) — Bab I otomatis terisi hasil AI/Sistem agar bisa langsung diedit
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
 * Format angka ke satuan Juta Rupiah (in Million IDR) untuk matriks 12 bulan agar rapi di A4 Landscape
 */
function formatMillionIdr(amount, dashIfZero = false) {
  const val = parseFloat(amount) || 0;
  if (dashIfZero && Math.abs(val) < 1) return '-';
  const millions = val / 1000000;
  return millions.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/**
 * Deteksi apakah sebuah part merupakan Bahan Bakar Utama (Solar / Diesel)
 */
function isFuelOrDieselItem(cleanPn, desc) {
  const p = String(cleanPn || '').toUpperCase().trim();
  const d = String(desc || '').toUpperCase().trim();
  if (['DIESEL', 'SOLAR', 'HSD', 'BIOSOLAR', 'DEXLITE', 'FUEL-DIESEL'].includes(p)) return true;
  if (/^(DIESEL|SOLAR|BIO\s*SOLAR|HIGH\s*SPEED\s*DIESEL)\b/.test(d)) return true;
  return false;
}

/**
 * Menampilkan status Cut-Off Lock aktif (Auto Grace Period Tgl 1-2 vs Manual Override)
 */
function renderExecutiveCutoffStatus() {
  const badgeEl = document.getElementById('execCutoffStatusBadge');
  const descEl = document.getElementById('execCutoffStatusDesc');
  const dateInp = document.getElementById('execManualCutoffInput');
  if (!badgeEl && !descEl) return;

  if (!siteCutoffInfo) {
    if (badgeEl) badgeEl.textContent = 'Syncing Cut-Off...';
    if (descEl) descEl.textContent = 'Menunggu sinkronisasi aturan tutup buku dari server...';
    return;
  }

  const effDate = siteCutoffInfo.effectiveCutoffDate || '-';
  const isManual = siteCutoffInfo.mode === 'MANUAL_OVERRIDE';

  if (badgeEl) {
    if (isManual) {
      badgeEl.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase';
      badgeEl.textContent = `MANUAL LOCK <= ${formatDateIndo(effDate)}`;
    } else {
      badgeEl.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 uppercase';
      badgeEl.textContent = `AUTO LOCK <= ${formatDateIndo(effDate)}`;
    }
  }

  if (descEl) {
    const modeNote = isManual
      ? `Kunci manual oleh ${siteCutoffInfo.updatedBy || 'SUPERADMIN'}.`
      : (siteCutoffInfo.isGracePeriod
          ? 'Masa tenggang Tgl 1–2 aktif (bulan lalu masih dapat diunggah).'
          : 'Masa tenggang Tgl 1–2 selesai (bulan lalu otomatis terkunci).');
    descEl.innerHTML = `Transaksi bertanggal <strong class="text-white">&le; ${formatDateIndo(effDate)}</strong> otomatis dilewati saat impor Odoo. <span class="text-slate-400">${modeNote}</span>`;
  }

  if (dateInp) {
    dateInp.value = siteCutoffInfo.manualCutoffDate || effDate;
  }
}

async function handleSaveManualCutoffFromUi(clearToAuto = false) {
  const dateInp = document.getElementById('execManualCutoffInput');
  const chosenDate = clearToAuto ? '' : (dateInp?.value || '').trim();
  if (!clearToAuto && !chosenDate) {
    showToast('Pilih tanggal Cut-Off terlebih dahulu!', 'warning');
    return;
  }
  if (typeof updateSiteCutoffDate === 'function') {
    await updateSiteCutoffDate(chosenDate);
  }
}

/**
 * Mengembalikan tampilan area kertas laporan ke posisi Standby (sebelum Load Report Data diklik)
 */
function resetExecutiveReportToStandby() {
  renderExecutiveCutoffStatus();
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
  renderExecutiveCutoffStatus();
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
function sanitizeAiHtml(htmlStr) {
  let s = String(htmlStr || '');
  s = s.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  s = s.replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '');
  s = s.replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '');
  s = s.replace(/javascript\s*:/gi, '');
  return s;
}

function convertHtmlSummaryToEditableText(htmlStr) {
  if (!htmlStr) return '';
  const tmp = document.createElement('div');
  tmp.innerHTML = sanitizeAiHtml(htmlStr);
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
    const formatted = escaped.replace(/^([^:]{3,55}:)/, '<strong>$1</strong>');
    return `<li>${formatted}</li>`;
  }).join('');

  return `<ul class="list-disc pl-5 space-y-1.5 text-slate-800">${listItemsHtml}</ul>`;
}

/**
 * Toggle panel lipat edit manual narasi Bab I - V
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
    const res = await fetch(`${API_URL}?action=GET_PART_VALUATION_META&site=${encodeURIComponent(currentSite)}&token=${encodeURIComponent(getSessionToken())}`);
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
  const excludeFuel = document.getElementById('execExcludeFuel')?.checked ?? false;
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
          Sedang mencocokkan harga satuan <code>Part_Category</code>, menghitung <em>Cost per Unit</em>, jalur pasokan SKHQ/Vendor, dan analisa Pareto 80/20...
        </p>
      </div>
    `;
  }

  // Beri jeda 1 frame agar animasi loading langsung ter-render di browser
  await new Promise(resolve => setTimeout(resolve, 40));

  try {
    if (typeof ensureAllPartHistoriesLoaded === 'function') await ensureAllPartHistoriesLoaded();
    const metaStatus = await ensurePartValuationMetadataLoaded();

    // Peta Master Equipment (Unit ID -> Model & Jenis)
    const equipMetaMap = new Map();
    const knownUnitIds = new Set();
    (masterEquipmentList || []).forEach(eq => {
      const uid = String(eq.unitId || '').toUpperCase().trim();
      if (uid) {
        knownUnitIds.add(uid);
        equipMetaMap.set(uid, {
          unitId: eq.unitId,
          model: eq.model || '-',
          jenis: eq.jenis || 'OTHER EQUIPMENT',
          siteCode: String(eq.siteCode || currentSite).toUpperCase().trim()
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

    // Inisialisasi Matriks Year-to-Date (Januari s.d. Bulan Laporan pada Tahun toDate)
    const ytdYear = parseInt(toDate.slice(0, 4), 10) || new Date().getFullYear();
    const ytdEndMonth = Math.min(12, Math.max(1, parseInt(toDate.slice(5, 7), 10) || 1));
    let earliestTxYm = '';
    const ytdGroupMap = new Map();
    groupsOrder.forEach(g => {
      ytdGroupMap.set(g, {
        group: g,
        inByMonth: Array(ytdEndMonth).fill(0),
        outByMonth: Array(ytdEndMonth).fill(0),
        endByMonth: Array(ytdEndMonth).fill(0)
      });
    });

    // Peta Ringkasan 4 Jalur Penerimaan Utama & Top 10 Sumber Penerimaan
    const channelOrder = [
      'SKHQ CENTRAL',
      'INTER-SITE TRANSFER',
      'UNIT / WORKSHOP RETURN',
      'DIRECT VENDOR / PRODUCTION'
    ];
    const incomingChannelMap = new Map();
    channelOrder.forEach(ch => {
      incomingChannelMap.set(ch, {
        channel: ch,
        docSet: new Set(),
        lineCount: 0,
        totalQty: 0,
        totalValue: 0
      });
    });
    const incomingSourceMap = new Map();

    // Peta Rekap Cost per Unit ID (rincian 5 kelompok)
    const unitCostMap = new Map();
    // Peta Rekap Cost per Jenis Unit (Model digabung dengan koma)
    const unitTypeGroupMap = new Map();
    // Peta Rekap Pengeluaran (OUTGOING) per Site Unit (misal TTLP vs 12BBML)
    const outgoingBySiteMap = new Map();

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
    let excludedFuelCount = 0;

    masterStockData.forEach(part => {
      const cleanPn = String(part.cleanPn || part.partNumber || '').trim();
      const desc = String(part.partDescription || '').trim();
      const uom = String(part.uom || 'PC').trim();
      const binLoc = String(part.binLoc || '--').trim();

      // Terapkan filter Exclude Fuel / DIESEL jika dicentang
      if (excludeFuel && isFuelOrDieselItem(cleanPn, desc)) {
        excludedFuelCount++;
        return;
      }

      const meta = classifyPartGroupClient(cleanPn, desc);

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

          // 1. Akumulasi Rekap Penerimaan Barang per 4 Jalur & Sumber (IN)
          if (inQ > 0 && (catFilter === 'ALL' || meta.category === catFilter)) {
            const rawVendor = String(h.mechanic || 'UNKNOWN SOURCE').trim();
            const upVendor = rawVendor.toUpperCase();
            const otherSite = currentSite === 'TNPN' ? 'TTLP' : 'TNPN';

            let sourceChannel = 'DIRECT VENDOR / PRODUCTION';
            if (/SKHQ|CENTRAL|HEAD\s*OFFICE/.test(upVendor)) {
              sourceChannel = 'SKHQ CENTRAL';
            } else if (upVendor.includes(otherSite) || /INTER[\s-]*SITE|MUTASI\s*SITE/.test(upVendor)) {
              sourceChannel = 'INTER-SITE TRANSFER';
            } else if (knownUnitIds.has(upVendor) || /WORKSHOP|JETTY|WAREHOUSE|EX[\s-]*UNIT|RETUR/.test(upVendor)) {
              sourceChannel = 'UNIT / WORKSHOP RETURN';
            }

            const chObj = incomingChannelMap.get(sourceChannel);
            if (chObj) {
              if (h.docNo && h.docNo !== '-') chObj.docSet.add(h.docNo);
              chObj.lineCount += 1;
              chObj.totalQty += inQ;
              chObj.totalValue += txVal;
            }

            const srcKey = `${sourceChannel}__${upVendor}`;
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

          // 2. Akumulasi Analisa Cost per Unit & Jenis Unit (OUT)
          // Pengecualian: Pengeluaran kategori LOG ke WORKSHOP tidak dimasukkan ke Bab III
          let txUnitSiteCode = '';
          if (outQ > 0 && (catFilter === 'ALL' || meta.category === catFilter)) {
            const rawUnit = String(h.unit || 'GENERAL / NON-UNIT').trim().toUpperCase();
            const isWorkshopTarget = rawUnit === 'WORKSHOP' || rawUnit.startsWith('WORKSHOP ');
            const matchedEquip = equipMetaMap.get(rawUnit);
            txUnitSiteCode = matchedEquip ? matchedEquip.siteCode : (isWorkshopTarget || rawUnit === '-' || rawUnit === 'GENERAL / NON-UNIT' ? 'WORKSHOP / NON-UNIT' : currentSite);

            // Akumulasi total OUTGOING per Site Unit (mencakup seluruh OUT agar 100% rekonsiliasi dengan Bab II-A)
            if (!outgoingBySiteMap.has(txUnitSiteCode)) {
              outgoingBySiteMap.set(txUnitSiteCode, {
                siteCode: txUnitSiteCode,
                txCount: 0,
                outQty: 0,
                sparePart: 0,
                log: 0,
                tyre: 0,
                hoseFitting: 0,
                others: 0,
                totalValue: 0
              });
            }
            const siteOutObj = outgoingBySiteMap.get(txUnitSiteCode);
            siteOutObj.txCount += 1;
            siteOutObj.outQty += outQ;
            if (meta.category === 'SPARE PART') siteOutObj.sparePart += txVal;
            else if (meta.category === 'LOG') siteOutObj.log += txVal;
            else if (meta.category === 'TYRE') siteOutObj.tyre += txVal;
            else if (meta.category === 'HOSE & FITTING') siteOutObj.hoseFitting += txVal;
            else siteOutObj.others += txVal;
            siteOutObj.totalValue += txVal;

            if (!(meta.category === 'LOG' && isWorkshopTarget)) {
              const eqInfo = matchedEquip || {
                unitId: rawUnit,
                model: rawUnit === '-' ? 'GENERAL WORKSHOP' : '-',
                jenis: rawUnit === '-' ? 'WORKSHOP / GENERAL' : 'INFRASTRUCTURE / NON-UNIT',
                siteCode: txUnitSiteCode
              };

              if (!unitCostMap.has(rawUnit)) {
                unitCostMap.set(rawUnit, {
                  unitId: rawUnit,
                  model: eqInfo.model,
                  jenis: eqInfo.jenis,
                  siteCode: eqInfo.siteCode,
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

              // Kelompokkan berdasarkan Jenis Unit saja; Model digabung dengan koma
              const jenisKey = eqInfo.jenis;
              if (!unitTypeGroupMap.has(jenisKey)) {
                unitTypeGroupMap.set(jenisKey, {
                  jenis: jenisKey,
                  modelSet: new Set(),
                  unitSet: new Set(),
                  totalCost: 0
                });
              }
              const mObj = unitTypeGroupMap.get(jenisKey);
              if (eqInfo.model && eqInfo.model !== '-') {
                mObj.modelSet.add(eqInfo.model);
              }
              mObj.unitSet.add(rawUnit);
              mObj.totalCost += txVal;
            }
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
              unitSiteCode: inQ > 0 ? '' : txUnitSiteCode,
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

      // Akumulasikan Matriks Bulanan Year-to-Date (Januari s.d. ytdEndMonth pada ytdYear)
      const ytdGrp = ytdGroupMap.get(meta.category) || ytdGroupMap.get('OTHERS');
      if (ytdGrp) {
        const monthInQtyArr = Array(ytdEndMonth).fill(0);
        const monthOutQtyArr = Array(ytdEndMonth).fill(0);
        const cumNetByMonthEndArr = Array(ytdEndMonth).fill(0);

        history.forEach(h => {
          const hDate = String(h.date || '').trim();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(hDate)) return;
          const hYm = hDate.slice(0, 7);
          if (!earliestTxYm || hYm < earliestTxYm) earliestTxYm = hYm;

          const inQ = parseFloat(h.inQty) || 0;
          const outQ = Math.abs(parseFloat(h.outQty) || 0);
          const netQ = inQ - outQ;

          const hYear = parseInt(hDate.slice(0, 4), 10);
          const hMonth = parseInt(hDate.slice(5, 7), 10);

          if (hYear === ytdYear && hMonth >= 1 && hMonth <= ytdEndMonth) {
            monthInQtyArr[hMonth - 1] += inQ;
            monthOutQtyArr[hMonth - 1] += outQ;
          }

          for (let mIdx = 0; mIdx < ytdEndMonth; mIdx++) {
            const mEndStr = `${ytdYear}-${String(mIdx + 1).padStart(2, '0')}-31`;
            if (hDate <= mEndStr) {
              cumNetByMonthEndArr[mIdx] += netQ;
            }
          }
        });

        for (let mIdx = 0; mIdx < ytdEndMonth; mIdx++) {
          const mEndQty = Math.max(0, Math.round((initialStockBeforeHistory + cumNetByMonthEndArr[mIdx]) * 1000) / 1000);
          ytdGrp.inByMonth[mIdx] += Math.round(monthInQtyArr[mIdx] * unitCost);
          ytdGrp.outByMonth[mIdx] += Math.round(monthOutQtyArr[mIdx] * unitCost);
          ytdGrp.endByMonth[mIdx] += Math.round(mEndQty * unitCost);
        }
      }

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

    // Ringkasan 4 Jalur Penerimaan Utama
    const incomingChannelSummary = channelOrder.map(ch => {
      const cObj = incomingChannelMap.get(ch);
      return {
        channel: ch,
        docCount: cObj.docSet.size,
        lineCount: cObj.lineCount,
        totalQty: Math.round(cObj.totalQty * 100) / 100,
        totalValue: cObj.totalValue
      };
    });

    // Top 10 Sumber Penerimaan Terbesar
    const top10IncomingSources = Array.from(incomingSourceMap.values())
      .map(s => ({
        channel: s.channel,
        sourceName: s.sourceName,
        docCount: s.docSet.size,
        lineCount: s.lineCount,
        totalQty: Math.round(s.totalQty * 100) / 100,
        totalValue: s.totalValue
      }))
      .sort((a, b) => b.totalValue - a.totalValue || b.totalQty - a.totalQty)
      .slice(0, 10);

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

    // Rekap Biaya per Jenis Unit (Model digabung menjadi satu dipisahkan tanda koma)
    const unitTypeCostList = Array.from(unitTypeGroupMap.values())
      .map(m => {
        const modelsJoined = m.modelSet.size > 0
          ? Array.from(m.modelSet).sort().join(', ')
          : '-';
        return {
          jenis: m.jenis,
          modelsJoined: modelsJoined,
          unitCount: m.unitSet.size,
          totalCost: m.totalCost,
          sharePct: totalAllUnitsOutCost > 0 ? ((m.totalCost / totalAllUnitsOutCost) * 100).toFixed(1) : '0.0'
        };
      })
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

    // Top 10 Slow / Non-Moving Stock (tanpa mutasi In/Out pada periode ini, diurutkan dari Ending Value terbesar)
    const totalNonMovingVal = stockHealth.nonMovingEndValue || 0;
    const top10NonMoving = allStockItemRows
      .filter(r => !r.hasMovement && r.endQty > 0 && r.endValue > 0)
      .sort((a, b) => b.endValue - a.endValue || b.endQty - a.endQty)
      .slice(0, 10)
      .map(r => ({
        ...r,
        nonMovingSharePct: totalNonMovingVal > 0 ? ((r.endValue / totalNonMovingVal) * 100).toFixed(1) : '0.0'
      }));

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

    // Selaraskan persamaan akuntansi agregat (Beg + In - Out = End) agar bebas selisih pembulatan per baris
    totals.begValue = Math.max(0, totals.endValue - totals.inValue + totals.outValue);

    // Rekap Pengeluaran (OUTGOING) per Site Unit (otomatis mendeteksi multi-site seperti TTLP + 12BBML)
    const outgoingBySiteList = Array.from(outgoingBySiteMap.values())
      .map(s => ({
        ...s,
        sharePct: totals.outValue > 0 ? ((s.totalValue / totals.outValue) * 100).toFixed(1) : '0.0'
      }))
      .sort((a, b) => b.totalValue - a.totalValue);

    const activeEquipmentSites = outgoingBySiteList.filter(s => s.siteCode !== 'WORKSHOP / NON-UNIT');
    const hasMultiSiteUnits = activeEquipmentSites.length > 1 || outgoingBySiteList.some(s => s.siteCode === '12BBML');

    // Tentukan indeks bulan pertama yang menampilkan Ending Stock Balance (1 bulan sebelum transaksi pertama)
    let startBalanceMonthIdx = 0;
    if (earliestTxYm) {
      const eYear = parseInt(earliestTxYm.slice(0, 4), 10);
      const eMonth = parseInt(earliestTxYm.slice(5, 7), 10);
      if (eYear === ytdYear) {
        startBalanceMonthIdx = Math.max(0, eMonth - 2);
      } else if (eYear > ytdYear) {
        startBalanceMonthIdx = ytdEndMonth;
      }
    }

    const defaultAiHtml = buildSmartRuleExecutiveSummary({
      site: currentSite,
      fromDate,
      toDate,
      excludeFuel,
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
      excludeFuel: excludeFuel,
      excludedFuelCount: excludedFuelCount,
      summaryList: summaryList,
      ytdData: {
        year: ytdYear,
        endMonth: ytdEndMonth,
        startBalanceMonthIdx: startBalanceMonthIdx,
        rows: groupsOrder.map(g => ytdGroupMap.get(g))
      },
      totals: totals,
      stockHealth: stockHealth,
      outgoingBySiteList: outgoingBySiteList,
      hasMultiSiteUnits: hasMultiSiteUnits,
      incomingChannelSummary: incomingChannelSummary,
      top10IncomingSources: top10IncomingSources,
      top10UnitsByCost: top10UnitsByCost,
      totalAllUnitsOutCost: totalAllUnitsOutCost,
      unitTypeCostList: unitTypeCostList,
      allStockItemRows: allStockItemRows,
      activeMovementItemRows: activeMovementItemRows,
      top10HighValue: top10HighValue,
      top10Consumption: top10Consumption,
      top10FastMoving: top10FastMoving,
      top10NonMoving: top10NonMoving,
      dailyTransactions: dailyTransactions,
      dispatchedOldCores: dispatchedOldCores,
      aiHtml: defaultAiHtml,
      aiEngineLabel: 'Smart Rule Engine'
    };

    const badgeEl = document.getElementById('execAiEngineBadge');
    if (badgeEl) badgeEl.textContent = 'Analysis Engine: Smart Rule Engine';

    renderExecutiveReportPreview(lastExecutiveComputedData);

    if (statusEl) {
      const fuelTag = excludeFuel ? ` <span class="text-cyan-300 font-bold">[Fuel/Diesel Excluded]</span>` : '';
      const metaNotice = !metaStatus.ok
        ? ` <span class="text-amber-300 font-bold">(Catatan: ${metaStatus.reason})</span>`
        : '';
      statusEl.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400 mr-1.5"></i>Report ready: <strong>${activeMovementItemRows.length} active movement items</strong> &amp; <strong>${dispatchedOldCores.length} dispatched Old Core</strong>.${fuelTag}${metaNotice}`;
    }

    if (!metaStatus.ok) {
      showToast('Pastikan Code.gs & ExecutiveReport.gs sudah di-deploy ke New Version.', 'warning');
    } else {
      showToast(`Executive Report loaded for Site ${currentSite}!`, 'success');
    }
  } catch (err) {
    console.error('Error loading executive report:', err);
    if (statusEl) {
      statusEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-rose-400 mr-1.5"></i>Failed to compute report: ${escapeHtml(err.message)}`;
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
  const { site, fromDate, toDate, excludeFuel, summaryList, totals, stockHealth, outgoingBySiteList, hasMultiSiteUnits, top10UnitsByCost, top10Consumption, dispatchedOldCores } = ctx;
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
  const scopeNote = excludeFuel ? ' (<em>Non-Fuel / Tanpa Solar</em>)' : ' (<em>Termasuk Solar/Fuel</em>)';

  const siteBreakdownSentence = (hasMultiSiteUnits && Array.isArray(outgoingBySiteList) && outgoingBySiteList.length > 0)
    ? ` Rincian pengeluaran gudang fisik ${site} terdistribusi ke: ${outgoingBySiteList.map(s => `<strong>${s.siteCode}</strong> ${formatRupiah(s.totalValue)} (${s.sharePct}%)`).join(', ')}.`
    : '';

  return `
    <ul class="list-disc pl-5 space-y-1.5 text-slate-800">
      <li>
        <strong>Posisi Valuasi &amp; Kesehatan Stok (Site ${site}${scopeNote}):</strong> Periode <strong>${formatDateIndo(fromDate)} s/d ${formatDateIndo(toDate)}</strong> mencatat saldo persediaan akhir sebesar <strong>${formatRupiah(totals.endValue)}</strong> (masuk <strong>+${formatRupiah(totals.inValue)}</strong>, keluar <strong>-${formatRupiah(totals.outValue)}</strong>; ${netDirection}).${siteBreakdownSentence} Proporsi stok pasif (<em>non-moving</em>) tercatat sebesar <strong>${nonMovingPct}%</strong> (<strong>${formatRupiah(stockHealth?.nonMovingEndValue || 0)}</strong>).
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
      excludeFuel: d.excludeFuel,
      totalsIDR: {
        beginningValue: d.totals.begValue,
        incomingValue: d.totals.inValue,
        outgoingCost: d.totals.outValue,
        endingValue: d.totals.endValue
      },
      stockHealth: d.stockHealth,
      outgoingBySite: d.hasMultiSiteUnits ? (d.outgoingBySiteList || []).map(s => ({
        siteCode: s.siteCode,
        totalOutIDR: s.totalValue,
        sharePct: s.sharePct
      })) : undefined,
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

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 65000);

    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      signal: controller.signal,
      body: JSON.stringify({
        action: 'GENERATE_EXECUTIVE_AI',
        sessionToken: getSessionToken(),
        site: d.site,
        summaryPayload: compactPayload
      })
    });
    clearTimeout(timeoutId);

    const json = await res.json();
    if (json.status === 'SUCCESS' && json.data && json.data.analysisHtml) {
      d.aiHtml = sanitizeAiHtml(json.data.analysisHtml);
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
      const diagInfo = (json.data && json.data.errorDetail) ? json.data.errorDetail : (json.message || 'Empty Gemini AI response');
      throw new Error(diagInfo);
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
    showToast(`Smart Rule Engine aktif (${err.message || 'fallback'}).`, 'warning');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> <span>Generate AI Analysis (Gemini)</span>`;
    }
  }
}

/**
 * Helper pemformat narasi tambahan Bab II - V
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
 * Helper kotak penjelasan ramah awam di setiap Bab
 */
function renderChapterGuideBox(guideText) {
  return `
    <div class="px-3 py-1.5 bg-slate-100 border-x border-b border-slate-800 text-[10.5px] text-slate-700 leading-snug italic chapter-guide-box">
      <strong class="not-italic text-slate-900">Panduan Membaca:</strong> ${guideText}
    </div>
  `;
}

/**
 * Render pratinjau dokumen laporan eksekutif sesuai Mode yang dipilih
 */
function renderUnitSiteBadge(siteCode, enabled) {
  if (!enabled || !siteCode) return '';
  const sc = String(siteCode).toUpperCase().trim();
  if (sc === '12BBML') {
    return `<span style="display:inline-block;margin-left:4px;padding:1px 4px;border-radius:3px;font-size:8px;font-weight:900;background-color:#f3e8ff;color:#581c87;border:1px solid #d8b4fe;vertical-align:middle;">12BBML</span>`;
  }
  if (sc === 'WORKSHOP / NON-UNIT') {
    return `<span style="display:inline-block;margin-left:4px;padding:1px 4px;border-radius:3px;font-size:8px;font-weight:900;background-color:#f1f5f9;color:#334155;border:1px solid #cbd5e1;vertical-align:middle;">NON-UNIT</span>`;
  }
  return `<span style="display:inline-block;margin-left:4px;padding:1px 4px;border-radius:3px;font-size:8px;font-weight:900;background-color:#dbeafe;color:#1e3a8a;border:1px solid #93c5fd;vertical-align:middle;">${escapeHtml(sc)}</span>`;
}

function formatQtyNumber(val) {
  const num = Math.round((Number(val) || 0) * 100) / 100;
  return num.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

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

  const fuelScopeBadge = data.excludeFuel ? 'NON-FUEL (DIESEL EXCLUDED)' : 'ALL ITEMS (INCLUDING FUEL)';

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
  // MODE 3: MONTHLY AUDIT APPENDIX (RINCIAN ITEM + GRAND TOTAL + DAILY LEDGER)
  // ==========================================================================
  if (isAuditMode) {
    const targetItems = includeStaticItems ? data.allStockItemRows : data.activeMovementItemRows;
    const filterLabel = includeStaticItems
      ? `All Stock Items (${targetItems.length} SKU — termasuk stok pasif)`
      : `Active Movement Items Only (${targetItems.length} SKU — In > 0 atau Out > 0)`;

    const auditTotals = targetItems.reduce((acc, it) => {
      acc.begValue += it.begValue;
      acc.inValue += it.inValue;
      acc.outValue += it.outValue;
      acc.endValue += it.endValue;
      acc.begQty += (Number(it.begQty) || 0);
      acc.inQty += (Number(it.inQty) || 0);
      acc.outQty += (Number(it.outQty) || 0);
      acc.endQty += (Number(it.endQty) || 0);
      return acc;
    }, { begValue: 0, inValue: 0, outValue: 0, endValue: 0, begQty: 0, inQty: 0, outQty: 0, endQty: 0 });

    const detailRowsHtml = targetItems.length === 0
      ? `<tr><td colspan="11" class="py-4 text-center text-slate-500 italic border border-slate-800">Tidak ada item pada filter & periode yang dipilih.</td></tr>`
      : targetItems.map((item, idx) => `
        <tr class="border-b border-slate-400 text-[10px]">
          <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${idx + 1}</td>
          <td class="py-1 px-2 border border-slate-800 font-mono font-bold text-slate-950 break-words">${item.cleanPn}</td>
          <td class="py-1 px-2 border border-slate-800 font-semibold text-slate-800 break-words">${item.desc}</td>
          <td class="py-1 px-1.5 border border-slate-800 text-center font-bold text-[9px]">${item.category}</td>
          <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${item.uom}</td>
          <td class="py-1 px-2 border border-slate-800 text-right font-mono whitespace-nowrap">${formatRupiah(item.unitCost)}</td>
          <td class="py-1 px-1.5 border border-slate-800 text-right font-mono whitespace-nowrap">${item.begQty}</td>
          <td class="py-1 px-1.5 border border-slate-800 text-right font-mono text-emerald-900 font-bold whitespace-nowrap">${item.inQty > 0 ? '+' + item.inQty : '-'}</td>
          <td class="py-1 px-1.5 border border-slate-800 text-right font-mono text-rose-900 font-bold whitespace-nowrap">${item.outQty > 0 ? '-' + item.outQty : '-'}</td>
          <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black bg-slate-50 whitespace-nowrap">${item.endQty}</td>
          <td class="py-1 px-2 border border-slate-800 text-right font-mono font-black bg-amber-50/60 whitespace-nowrap">${formatRupiah(item.endValue)}</td>
        </tr>
      `).join('');

    const totalDailyLedgerVal = data.dailyTransactions.reduce((s, tx) => s + (tx.totalValue || 0), 0);
    const auditLedgerHtml = includeDailyLedger ? `
      <div class="mt-4">
        <div class="avoid-break">
          <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
            LAMPIRAN B. DAILY TRANSACTION LEDGER (MUTASI HARIAN IN &amp; OUT PERIODE BERJALAN)
          </h3>
          ${renderChapterGuideBox('Daftar seluruh transaksi masuk (IN dari supplier/SKHQ) dan keluar (OUT pemakaian unit) secara kronologis untuk keperluan penelusuran dokumen audit.')}
        </div>
        <table class="w-full table-fixed border-collapse border border-slate-800 text-[10px]">
          <thead>
            <tr class="bg-slate-200 text-slate-950 font-black uppercase">
              <th style="width:4%;" class="py-1.5 px-1 border border-slate-800 text-center">No</th>
              <th style="width:9%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Date</th>
              <th style="width:5%;" class="py-1.5 px-1 border border-slate-800 text-center">Type</th>
              <th style="width:14%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Doc No.</th>
              <th style="width:13%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Part Number</th>
              <th style="width:24%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Description</th>
              <th style="width:12%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Allocation / Source</th>
              <th style="width:8%;" class="py-1.5 px-1 border border-slate-800 text-right">Qty</th>
              <th style="width:11%;" class="py-1.5 px-1.5 border border-slate-800 text-right">Value (IDR)</th>
            </tr>
          </thead>
          <tbody>
            ${data.dailyTransactions.length === 0
              ? `<tr><td colspan="9" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada transaksi harian pada periode ini.</td></tr>`
              : data.dailyTransactions.map((tx, idx) => `
                <tr class="border-b border-slate-300">
                  <td class="py-1 px-1 border border-slate-800 text-center font-mono">${idx + 1}</td>
                  <td class="py-1 px-1.5 border border-slate-800 font-mono whitespace-nowrap">${formatDateIndo(tx.date)}</td>
                  <td class="py-1 px-1 border border-slate-800 text-center font-black ${tx.type === 'IN' ? 'text-emerald-800 bg-emerald-50' : 'text-rose-800 bg-rose-50'}">${tx.type}</td>
                  <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold break-words">${tx.docNo}</td>
                  <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold break-words">${tx.cleanPn}</td>
                  <td class="py-1 px-1.5 border border-slate-800 break-words">${tx.desc}</td>
                  <td class="py-1 px-1.5 border border-slate-800 font-semibold break-words">${escapeHtml(tx.unitOrVendor)}${tx.type === 'OUT' ? renderUnitSiteBadge(tx.unitSiteCode, data.hasMultiSiteUnits) : ''}</td>
                  <td class="py-1 px-1 border border-slate-800 text-right font-mono font-bold whitespace-nowrap">${tx.qty} ${tx.uom}</td>
                  <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-bold whitespace-nowrap">${formatRupiah(tx.totalValue)}</td>
                </tr>
              `).join('')
            }
          </tbody>
          <tfoot>
            <tr class="bg-slate-900 text-white font-mono font-black text-[10px]">
              <td colspan="8" class="py-1.5 px-2 border border-slate-800 text-right uppercase">GRAND TOTAL NILAI TRANSAKSI HARIAN (IN + OUT)</td>
              <td class="py-1.5 px-1.5 border border-slate-800 text-right text-amber-300 whitespace-nowrap">${formatRupiah(totalDailyLedgerVal)}</td>
            </tr>
          </tfoot>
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
            <div class="text-[10px] font-bold text-slate-700 mt-0.5">Category: ${data.catFilter} &bull; ${fuelScopeBadge}</div>
          </div>
        </div>

        <div class="avoid-break">
          <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
            LAMPIRAN A. RINCIAN VALUASI &amp; MUTASI STOK PER ITEM (QTY &times; UNIT COST) — ${filterLabel}
          </h3>
          ${renderChapterGuideBox('Tabel ini merinci saldo awal (Beg), barang masuk (In), barang keluar (Out), saldo akhir (End), serta nilai rupiah akhir (End &times; Unit Cost) untuk setiap item barang.')}
        </div>
        <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[9px]">
              <th style="width:3.5%;" class="py-1.5 px-1 border border-slate-800 text-center">No</th>
              <th style="width:12.5%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Part Number</th>
              <th style="width:25%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Description</th>
              <th style="width:9%;" class="py-1.5 px-1 border border-slate-800 text-center">Category</th>
              <th style="width:5%;" class="py-1.5 px-1 border border-slate-800 text-center">UOM</th>
              <th style="width:11%;" class="py-1.5 px-1.5 border border-slate-800 text-right">Unit Cost</th>
              <th style="width:5%;" class="py-1.5 px-1 border border-slate-800 text-right">Beg</th>
              <th style="width:5.5%;" class="py-1.5 px-1 border border-slate-800 text-right">In (+)</th>
              <th style="width:5.5%;" class="py-1.5 px-1 border border-slate-800 text-right">Out (-)</th>
              <th style="width:5.5%;" class="py-1.5 px-1 border border-slate-800 text-right">End</th>
              <th style="width:12.5%;" class="py-1.5 px-1.5 border border-slate-800 text-right bg-amber-100">Ending Value</th>
            </tr>
          </thead>
          <tbody>${detailRowsHtml}</tbody>
          <tfoot>
            <tr class="bg-slate-900 text-white font-mono font-black text-[10px]">
              <td colspan="6" class="py-2 px-2 border border-slate-800 text-right uppercase">GRAND TOTAL LAMPIRAN A (${targetItems.length} SKU &bull; MIXED UOM)</td>
              <td class="py-2 px-1.5 border border-slate-800 text-right whitespace-nowrap">${formatQtyNumber(auditTotals.begQty)}</td>
              <td class="py-2 px-1.5 border border-slate-800 text-right text-emerald-300 whitespace-nowrap">+${formatQtyNumber(auditTotals.inQty)}</td>
              <td class="py-2 px-1.5 border border-slate-800 text-right text-rose-300 whitespace-nowrap">-${formatQtyNumber(auditTotals.outQty)}</td>
              <td class="py-2 px-1.5 border border-slate-800 text-right whitespace-nowrap">${formatQtyNumber(auditTotals.endQty)}</td>
              <td class="py-2 px-1.5 border border-slate-800 text-right text-amber-300 whitespace-nowrap">${formatRupiah(auditTotals.endValue)}</td>
            </tr>
            <tr class="bg-slate-100 text-slate-900 font-mono font-bold text-[9.5px]">
              <td colspan="11" class="py-1.5 px-2 border border-slate-800 text-right">
                RINGKASAN NILAI PERIODE: Beginning <span class="text-slate-950 font-black">${formatRupiah(auditTotals.begValue)}</span> &bull;
                Incoming <span class="text-emerald-800 font-black">+${formatRupiah(auditTotals.inValue)}</span> &bull;
                Outgoing <span class="text-rose-800 font-black">-${formatRupiah(auditTotals.outValue)}</span> &bull;
                Ending <span class="text-amber-900 font-black">${formatRupiah(auditTotals.endValue)}</span>
              </td>
            </tr>
          </tfoot>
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
  // MODE 1 & 2: WEEKLY TACTICAL & MONTHLY EXECUTIVE RECAP (RINGKAS ±3-4 HAL)
  // ==========================================================================

  // Bab II: Summary 5 Kelompok Utama + Indikator Kesehatan Stok
  const summaryRowsHtml = data.summaryList.map((row, idx) => {
    const sharePct = data.totals.endValue > 0 ? ((row.endValue / data.totals.endValue) * 100).toFixed(1) : '0.0';
    return `
      <tr class="border-b border-slate-800">
        <td class="py-1.5 px-1.5 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1.5 px-2 border border-slate-800 font-black text-slate-950">${row.group}</td>
        <td class="py-1.5 px-1.5 border border-slate-800 text-center font-mono">${row.itemCount}</td>
        <td class="py-1.5 px-2 border border-slate-800 text-right font-mono whitespace-nowrap">
          <div>${formatRupiah(row.begValue)}</div>
          <div class="text-[8.5px] text-slate-500 font-normal">Qty: ${formatQtyNumber(row.begQty)}</div>
        </td>
        <td class="py-1.5 px-2 border border-slate-800 text-right font-mono text-emerald-900 font-bold whitespace-nowrap">
          <div>${formatRupiah(row.inValue)}</div>
          <div class="text-[8.5px] text-emerald-700 font-normal">Qty: +${formatQtyNumber(row.inQty)}</div>
        </td>
        <td class="py-1.5 px-2 border border-slate-800 text-right font-mono text-rose-900 font-bold whitespace-nowrap">
          <div>${formatRupiah(row.outValue)}</div>
          <div class="text-[8.5px] text-rose-700 font-normal">Qty: -${formatQtyNumber(row.outQty)}</div>
        </td>
        <td class="py-1.5 px-2 border border-slate-800 text-right font-mono font-black bg-amber-50/70 whitespace-nowrap">
          <div>${formatRupiah(row.endValue)}</div>
          <div class="text-[8.5px] text-slate-600 font-normal">Qty: ${formatQtyNumber(row.endQty)}</div>
        </td>
        <td class="py-1.5 px-1.5 border border-slate-800 text-center font-mono font-bold">${sharePct}%</td>
      </tr>
    `;
  }).join('');

  const totalHealthVal = data.stockHealth.activeEndValue + data.stockHealth.nonMovingEndValue;
  const activeStockPct = totalHealthVal > 0 ? ((data.stockHealth.activeEndValue / totalHealthVal) * 100).toFixed(1) : '0.0';
  const nonMovingStockPct = totalHealthVal > 0 ? ((data.stockHealth.nonMovingEndValue / totalHealthVal) * 100).toFixed(1) : '0.0';

  // Bab II-B (Khusus Mode MONTHLY_RECAP): Matriks Tren Valuasi Tahunan / YTD (Januari s.d. Bulan Laporan)
  let ytdMonthlySectionHtml = '';
  if (executiveReportMode === 'MONTHLY_RECAP' && data.ytdData && Array.isArray(data.ytdData.rows)) {
    const monthShortLabels = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
    const mCount = data.ytdData.endMonth || 1;
    const startBalIdx = Math.min(mCount - 1, Math.max(0, data.ytdData.startBalanceMonthIdx || 0));
    const activeMonthLabels = monthShortLabels.slice(0, mCount);
    const ytdRows = data.ytdData.rows;

    // Alokasi proporsi lebar kolom agar seluruh 12 bulan + ringkasan muat rapi di A4 Landscape
    const noW = 3.0;
    const catW = 14.0;
    const tail1W = 8.5;
    const tail2W = 8.5;
    const monthColW = ((100 - noW - catW - tail1W - tail2W) / Math.max(mCount, 1)).toFixed(2);

    const monthThHtml = activeMonthLabels.map(m =>
      `<th style="width:${monthColW}%;" class="py-1 px-1 border border-slate-800 text-right">${m}</th>`
    ).join('');

    const buildFlowYtdTable = (subTitle, headerBgClass, fieldKey, totalAccentClass) => {
      const colTotals = Array(mCount).fill(0);
      let grandTotalYtd = 0;

      // Hitung jumlah bulan yang sudah aktif bertransaksi agar AVG / BLN akurat
      ytdRows.forEach(r => {
        (r[fieldKey] || []).forEach((v, mIdx) => { colTotals[mIdx] += v; });
      });
      const activeFlowMonths = Math.max(1, colTotals.filter(v => Math.abs(v) > 0).length);

      const bodyHtml = ytdRows.map((r, idx) => {
        const vals = r[fieldKey] || [];
        let rowYtd = 0;
        const cells = vals.map(v => {
          rowYtd += v;
          return `<td class="py-1 px-1 border border-slate-800 text-right font-mono whitespace-nowrap">${formatMillionIdr(v, true)}</td>`;
        }).join('');
        grandTotalYtd += rowYtd;
        const rowAvg = rowYtd / activeFlowMonths;

        return `
          <tr class="border-b border-slate-400 text-[9.5px]">
            <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
            <td class="py-1 px-1.5 border border-slate-800 font-black text-slate-950 whitespace-nowrap">${r.group}</td>
            ${cells}
            <td class="py-1 px-1 border border-slate-800 text-right font-mono font-black bg-slate-50 whitespace-nowrap">${formatMillionIdr(rowYtd, false)}</td>
            <td class="py-1 px-1 border border-slate-800 text-right font-mono font-semibold text-slate-700 whitespace-nowrap">${formatMillionIdr(rowAvg, false)}</td>
          </tr>
        `;
      }).join('');

      const footCells = colTotals.map(v =>
        `<td class="py-1.5 px-1 border border-slate-800 text-right whitespace-nowrap">${formatMillionIdr(v, true)}</td>`
      ).join('');
      const grandAvg = grandTotalYtd / activeFlowMonths;

      return `
        <div class="mt-2 avoid-break">
          <div class="${headerBgClass} font-black text-[10px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
            ${subTitle}
          </div>
          <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
            <thead>
              <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[8.5px]">
                <th style="width:${noW}%;" class="py-1 px-1 border border-slate-800 text-center">No</th>
                <th style="width:${catW}%;" class="py-1 px-1.5 border border-slate-800 text-left">Category Group</th>
                ${monthThHtml}
                <th style="width:${tail1W}%;" class="py-1 px-1 border border-slate-800 text-right bg-slate-200">Total YTD</th>
                <th style="width:${tail2W}%;" class="py-1 px-1 border border-slate-800 text-right">Avg / Bln</th>
              </tr>
            </thead>
            <tbody>${bodyHtml}</tbody>
            <tfoot>
              <tr class="bg-slate-900 text-white font-mono font-black text-[9.5px]">
                <td colspan="2" class="py-1.5 px-1.5 border border-slate-800 text-right uppercase">TOTAL (RP JUTA)</td>
                ${footCells}
                <td class="py-1.5 px-1 border border-slate-800 text-right ${totalAccentClass} whitespace-nowrap">${formatMillionIdr(grandTotalYtd, false)}</td>
                <td class="py-1.5 px-1 border border-slate-800 text-right whitespace-nowrap">${formatMillionIdr(grandAvg, false)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;
    };

    // Sub-Tabel 3: Ending Stock Balance YTD (Kosong sebelum bulan baseline, tampil mulai baseline s.d. bulan laporan)
    const endColTotals = Array(mCount).fill(0);
    const endBodyHtml = ytdRows.map((r, idx) => {
      const vals = r.endByMonth || [];
      const cells = vals.map((v, mIdx) => {
        if (mIdx < startBalIdx) {
          return `<td class="py-1 px-1 border border-slate-800 text-center font-mono text-slate-400">-</td>`;
        }
        endColTotals[mIdx] += v;
        const isLastCol = mIdx === mCount - 1;
        return `<td class="py-1 px-1 border border-slate-800 text-right font-mono ${isLastCol ? 'font-black bg-amber-50/70' : ''} whitespace-nowrap">${formatMillionIdr(v, false)}</td>`;
      }).join('');

      const curMonthVal = vals[mCount - 1] || 0;
      const prevMonthVal = (mCount >= 2 && (mCount - 2) >= startBalIdx) ? (vals[mCount - 2] || 0) : 0;
      let momHtml = '<span class="text-slate-400">-</span>';
      if (prevMonthVal > 0) {
        const diffPct = ((curMonthVal - prevMonthVal) / prevMonthVal) * 100;
        const sign = diffPct > 0 ? '+' : '';
        const colorCls = diffPct > 0 ? 'text-amber-900' : (diffPct < 0 ? 'text-emerald-800' : 'text-slate-700');
        momHtml = `<span class="${colorCls} font-black">${sign}${diffPct.toFixed(1)}%</span>`;
      }

      return `
        <tr class="border-b border-slate-400 text-[9.5px]">
          <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
          <td class="py-1 px-1.5 border border-slate-800 font-black text-slate-950 whitespace-nowrap">${r.group}</td>
          ${cells}
          <td colspan="2" class="py-1 px-1 border border-slate-800 text-center font-mono whitespace-nowrap">${momHtml}</td>
        </tr>
      `;
    }).join('');

    const endFootCells = endColTotals.map((v, mIdx) => {
      if (mIdx < startBalIdx) {
        return `<td class="py-1.5 px-1 border border-slate-800 text-center text-slate-400">-</td>`;
      }
      const isLastCol = mIdx === mCount - 1;
      return `<td class="py-1.5 px-1 border border-slate-800 text-right ${isLastCol ? 'text-amber-300' : ''} whitespace-nowrap">${formatMillionIdr(v, false)}</td>`;
    }).join('');

    const curTotalEnd = endColTotals[mCount - 1] || 0;
    const prevTotalEnd = (mCount >= 2 && (mCount - 2) >= startBalIdx) ? (endColTotals[mCount - 2] || 0) : 0;
    let totalMomStr = '-';
    if (prevTotalEnd > 0) {
      const totDiffPct = ((curTotalEnd - prevTotalEnd) / prevTotalEnd) * 100;
      totalMomStr = `${totDiffPct > 0 ? '+' : ''}${totDiffPct.toFixed(1)}%`;
    }

    const endingYtdTableHtml = `
      <div class="mt-2 avoid-break">
        <div class="bg-amber-200 text-amber-950 font-black text-[10px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
          3. ENDING STOCK BALANCE VALUE — YEAR-TO-DATE ${data.ytdData.year} (DALAM JUTA RUPIAH / IN MILLION IDR)
        </div>
        <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[8.5px]">
              <th style="width:${noW}%;" class="py-1 px-1 border border-slate-800 text-center">No</th>
              <th style="width:${catW}%;" class="py-1 px-1.5 border border-slate-800 text-left">Category Group</th>
              ${monthThHtml}
              <th colspan="2" style="width:${(tail1W + tail2W).toFixed(1)}%;" class="py-1 px-1 border border-slate-800 text-center bg-amber-100">Vs Prev Bln (MoM)</th>
            </tr>
          </thead>
          <tbody>${endBodyHtml}</tbody>
          <tfoot>
            <tr class="bg-slate-900 text-white font-mono font-black text-[9.5px]">
              <td colspan="2" class="py-1.5 px-1.5 border border-slate-800 text-right uppercase">TOTAL SOH (RP JUTA)</td>
              ${endFootCells}
              <td colspan="2" class="py-1.5 px-1 border border-slate-800 text-center text-amber-300 whitespace-nowrap">${totalMomStr}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;

    ytdMonthlySectionHtml = `
      <div class="mb-4">
        <div class="avoid-break">
          <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
            BAB II-B. TREN VALUASI TAHUN BERJALAN (YEAR-TO-DATE ${data.ytdData.year} — JANUARI S.D. ${activeMonthLabels[mCount - 1]})
          </h3>
          ${renderChapterGuideBox('Menampilkan pergerakan bulanan nilai barang masuk (Incoming), biaya pemakaian (Outgoing), dan saldo akhir gudang (Ending Stock Balance) sepanjang tahun berjalan dalam satuan Juta Rupiah (Rp Juta). Saldo akhir mulai ditampilkan sejak bulan posisi awal pencatatan sistem.')}
        </div>
        ${buildFlowYtdTable(`1. INCOMING STOCK VALUE — YEAR-TO-DATE ${data.ytdData.year} (DALAM JUTA RUPIAH / IN MILLION IDR)`, 'bg-emerald-200 text-emerald-950', 'inByMonth', 'text-emerald-300')}
        ${buildFlowYtdTable(`2. OUTGOING COST VALUE — YEAR-TO-DATE ${data.ytdData.year} (DALAM JUTA RUPIAH / IN MILLION IDR)`, 'bg-rose-200 text-rose-950', 'outByMonth', 'text-rose-300')}
        ${endingYtdTableHtml}
      </div>
    `;
  }

  // Bab III-A: Top 10 Unit ID dengan Pemakaian Biaya Tertinggi (Rincian 5 Kelompok)
  const top10UnitsHtml = data.top10UnitsByCost.length === 0
    ? `<tr><td colspan="10" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada pengeluaran ke Unit ID pada periode ini.</td></tr>`
    : data.top10UnitsByCost.map((u, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono font-black text-slate-950 break-words">${escapeHtml(u.unitId)}${renderUnitSiteBadge(u.siteCode, data.hasMultiSiteUnits)}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-semibold text-slate-700 break-words">${u.model} <span class="text-[9px] text-slate-500">(${u.jenis})</span></td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono whitespace-nowrap">${formatRupiah(u.sparePart)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono whitespace-nowrap">${formatRupiah(u.log)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono whitespace-nowrap">${formatRupiah(u.tyre)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono whitespace-nowrap">${formatRupiah(u.hoseFitting)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono whitespace-nowrap">${formatRupiah(u.others)}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black bg-rose-50/70 text-rose-950 whitespace-nowrap">${formatRupiah(u.totalCost)}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${u.sharePct}%</td>
      </tr>
    `).join('');

  // Bab III-B: Rekap Biaya per Jenis Unit (Model Unit digabung menjadi satu dipisahkan koma)
  const unitTypeHtml = data.unitTypeCostList.length === 0
    ? `<tr><td colspan="5" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada data biaya per jenis unit.</td></tr>`
    : data.unitTypeCostList.map((m, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1 border border-slate-800 text-center font-mono">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-black text-slate-900 break-words">${m.jenis}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-semibold text-slate-700 break-words">${m.modelsJoined}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono whitespace-nowrap">${m.unitCount} Unit</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black whitespace-nowrap">${formatRupiah(m.totalCost)} <span class="text-slate-500 font-normal">(${m.sharePct}%)</span></td>
      </tr>
    `).join('');

  // Bab III-C1: Ringkasan 4 Jalur Penerimaan Utama
  const totalChannelsVal = data.incomingChannelSummary.reduce((s, r) => s + r.totalValue, 0);
  const incomingChannelsHtml = data.incomingChannelSummary.map((ch, idx) => {
    const sharePct = totalChannelsVal > 0 ? ((ch.totalValue / totalChannelsVal) * 100).toFixed(1) : '0.0';
    return `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-black text-slate-950">${ch.channel}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono">${ch.docCount} Dok (${ch.lineCount} item)</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black text-emerald-950 whitespace-nowrap">${formatRupiah(ch.totalValue)}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${sharePct}%</td>
      </tr>
    `;
  }).join('');

  // Bab III-C2: Top 10 Sumber Penerimaan Terbesar
  const top10SourcesHtml = data.top10IncomingSources.length === 0
    ? `<tr><td colspan="5" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada penerimaan barang pada periode ini.</td></tr>`
    : data.top10IncomingSources.map((src, idx) => {
      const sharePct = totalChannelsVal > 0 ? ((src.totalValue / totalChannelsVal) * 100).toFixed(1) : '0.0';
      return `
        <tr class="border-b border-slate-400 text-[10px]">
          <td class="py-1 px-1 border border-slate-800 text-center font-mono">${idx + 1}</td>
          <td class="py-1 px-1.5 border border-slate-800 font-bold text-slate-900 break-words">${src.sourceName} <span class="text-[8.5px] text-slate-500 font-normal">[${src.channel}]</span></td>
          <td class="py-1 px-1 border border-slate-800 text-center font-mono">${src.docCount} Dok</td>
          <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-bold whitespace-nowrap">${formatRupiah(src.totalValue)}</td>
          <td class="py-1 px-1 border border-slate-800 text-center font-mono">${sharePct}%</td>
        </tr>
      `;
    }).join('');

  // Bab IV-A & B: Pareto 80/20 (Top 10 High-Value & Top 10 Cost Consumption)
  const top10HighValueHtml = data.top10HighValue.length === 0
    ? `<tr><td colspan="6" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada saldo bernilai pada periode ini.</td></tr>`
    : data.top10HighValue.map((it, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold text-slate-950 break-words">${it.cleanPn}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-semibold text-slate-800 break-words">${it.desc}</td>
        <td class="py-1 px-1 border border-slate-800 text-right font-mono whitespace-nowrap">${it.endQty} ${it.uom}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black bg-amber-50/60 whitespace-nowrap">${formatRupiah(it.endValue)}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold whitespace-nowrap">${it.sharePct}% <span class="text-slate-500 font-normal">(${it.cumPct}%)</span></td>
      </tr>
    `).join('');

  const top10ConsumptionHtml = data.top10Consumption.length === 0
    ? `<tr><td colspan="6" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada pemakaian keluar bernilai pada periode ini.</td></tr>`
    : data.top10Consumption.map((it, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold text-slate-950 break-words">${it.cleanPn}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-semibold text-slate-800 break-words">${it.desc}</td>
        <td class="py-1 px-1 border border-slate-800 text-right font-mono whitespace-nowrap">${it.outQty} ${it.uom}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black text-rose-950 bg-rose-50/60 whitespace-nowrap">${formatRupiah(it.outValue)}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold whitespace-nowrap">${it.sharePct}% <span class="text-slate-500 font-normal">(${it.cumPct}%)</span></td>
      </tr>
    `).join('');

  // Bab IV-C: Top 10 Fast-Moving Items (Frekuensi & Kuantitas Keluar Tertinggi)
  const top10FastMovingHtml = data.top10FastMoving.length === 0
    ? `<tr><td colspan="7" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada mutasi keluar pada periode ini.</td></tr>`
    : data.top10FastMoving.map((it, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold text-slate-950 break-words">${it.cleanPn}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-semibold text-slate-800 break-words">${it.desc}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-bold text-[9px]">${it.category}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-black text-blue-900 whitespace-nowrap">${it.outTxCount}x MR</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black whitespace-nowrap">${it.outQty} ${it.uom}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono whitespace-nowrap">${formatRupiah(it.outValue)}</td>
      </tr>
    `).join('');

  // Bab IV-D: Top 10 Slow / Non-Moving Stock (Stok Mengendap Bernilai Tertinggi)
  const top10NonMovingList = data.top10NonMoving || [];
  const top10NonMovingHtml = top10NonMovingList.length === 0
    ? `<tr><td colspan="8" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada stok pasif (non-moving) bernilai pada periode ini.</td></tr>`
    : top10NonMovingList.map((it, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold text-slate-950 break-words">${it.cleanPn}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-semibold text-slate-800 break-words">${it.desc}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-bold text-[9px]">${it.category}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold text-slate-700 break-words">${it.binLoc || '--'}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono whitespace-nowrap">${it.endQty} ${it.uom}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black bg-amber-50/70 text-amber-950 whitespace-nowrap">${formatRupiah(it.endValue)}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold whitespace-nowrap">${it.nonMovingSharePct}%</td>
      </tr>
    `).join('');

  // Bab V: Laporan Pengiriman Old Core ke SKHQ (HANYA STATUS SENT — Thumbnail Ringan sz=w160)
  const totalDispatchedCoreQty = data.dispatchedOldCores.reduce((s, c) => s + (parseFloat(c.qty) || 1), 0);
  const oldCoreSentHtml = data.dispatchedOldCores.length === 0
    ? `<tr><td colspan="9" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada pengiriman Old Core berstatus SENT pada rentang tanggal ini.</td></tr>`
    : data.dispatchedOldCores.map((c, idx) => {
      const rawSafeUrl = typeof safeImageUrl === 'function' ? safeImageUrl(c.photoUrl) : String(c.photoUrl || '');
      const thumbUrl = rawSafeUrl ? rawSafeUrl.replace(/([?&])sz=w\d+/i, '$1sz=w160') : '';
      return `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1 border border-slate-800 text-center font-mono">${idx + 1}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono whitespace-nowrap">${formatDateIndo(c.dateSent || c.date)}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono font-black text-blue-950 break-words">${escapeHtml(c.sjSiteNumber || '-')}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold text-orange-950 bg-orange-50/40 break-words">${escapeHtml(c.sjSkhq || '-')}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold break-words">${escapeHtml(c.cleanPn || c.partNumber)}</td>
        <td class="py-1 px-1.5 border border-slate-800 font-semibold break-words">${escapeHtml(c.partDescription)}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${escapeHtml(c.unitId)}</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-mono font-black whitespace-nowrap">${c.qty || 1} PC</td>
        <td class="py-1 px-1 border border-slate-800 text-center font-bold text-[9px] ${thumbUrl ? 'bg-emerald-50/40' : 'text-slate-400'}">
          ${thumbUrl
            ? `<img src="${escapeHtml(thumbUrl)}" alt="Old Core" loading="lazy" style="width:36px;height:36px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;display:block;margin:0 auto;" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline';"><span style="display:none;color:#065f46;font-size:8px;">&#10003; Photo</span>`
            : '-'}
        </td>
      </tr>
    `;
    }).join('');

  // Opsional Lampiran Daily Ledger jika dicentang pada mode Recap/Weekly
  const optionalDailyLedgerHtml = includeDailyLedger ? `
    <div class="mt-4">
      <div class="avoid-break">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          LAMPIRAN TAMBAHAN. DAILY TRANSACTION LEDGER (MUTASI IN &amp; OUT PERIODE BERJALAN)
        </h3>
      </div>
      <table class="w-full table-fixed border-collapse border border-slate-800 text-[10px]">
        <thead>
          <tr class="bg-slate-200 text-slate-950 font-black uppercase">
            <th style="width:4%;" class="py-1.5 px-1 border border-slate-800 text-center">No</th>
            <th style="width:9%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Date</th>
            <th style="width:5%;" class="py-1.5 px-1 border border-slate-800 text-center">Type</th>
            <th style="width:14%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Doc No.</th>
            <th style="width:13%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Part Number</th>
            <th style="width:24%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Description</th>
            <th style="width:12%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Allocation / Source</th>
            <th style="width:8%;" class="py-1.5 px-1 border border-slate-800 text-right">Qty</th>
            <th style="width:11%;" class="py-1.5 px-1.5 border border-slate-800 text-right">Value (IDR)</th>
          </tr>
        </thead>
        <tbody>
          ${data.dailyTransactions.length === 0
            ? `<tr><td colspan="9" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada transaksi harian pada periode ini.</td></tr>`
            : data.dailyTransactions.map((tx, idx) => `
              <tr class="border-b border-slate-300">
                <td class="py-1 px-1 border border-slate-800 text-center font-mono">${idx + 1}</td>
                <td class="py-1 px-1.5 border border-slate-800 font-mono whitespace-nowrap">${formatDateIndo(tx.date)}</td>
                <td class="py-1 px-1 border border-slate-800 text-center font-black ${tx.type === 'IN' ? 'text-emerald-800 bg-emerald-50' : 'text-rose-800 bg-rose-50'}">${tx.type}</td>
                <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold break-words">${tx.docNo}</td>
                <td class="py-1 px-1.5 border border-slate-800 font-mono font-bold break-words">${tx.cleanPn}</td>
                <td class="py-1 px-1.5 border border-slate-800 break-words">${tx.desc}</td>
                <td class="py-1 px-1.5 border border-slate-800 font-semibold break-words">${tx.unitOrVendor}</td>
                <td class="py-1 px-1 border border-slate-800 text-right font-mono font-bold whitespace-nowrap">${tx.qty} ${tx.uom}</td>
                <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-bold whitespace-nowrap">${formatRupiah(tx.totalValue)}</td>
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
          <div class="text-[10px] font-bold text-slate-700 mt-0.5">Category: ${data.catFilter} &bull; ${fuelScopeBadge}</div>
        </div>
      </div>

      <!-- KARTU KPI EKSEKUTIF (4 PILAR VALUASI RUPIAH & TOTAL QTY) -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4 avoid-break">
        <div class="border-2 border-slate-800 rounded-xl p-2.5 bg-slate-50">
          <div class="text-[9.5px] font-black uppercase text-slate-600">BEGINNING BALANCE</div>
          <div class="text-sm sm:text-base font-mono font-black text-slate-950 mt-0.5 whitespace-nowrap">${formatRupiah(data.totals.begValue)}</div>
          <div class="text-[9.5px] font-mono font-bold text-slate-600 mt-0.5">Opening Qty: ${formatQtyNumber(data.totals.begQty)} <span class="font-sans font-normal text-[8.5px]">(Mixed UOM)</span></div>
        </div>
        <div class="border-2 border-emerald-800 rounded-xl p-2.5 bg-emerald-50/70">
          <div class="text-[9.5px] font-black uppercase text-emerald-900">TOTAL INCOMING (+)</div>
          <div class="text-sm sm:text-base font-mono font-black text-emerald-950 mt-0.5 whitespace-nowrap">${formatRupiah(data.totals.inValue)}</div>
          <div class="text-[9.5px] font-mono font-bold text-emerald-800 mt-0.5">Qty Masuk: +${formatQtyNumber(data.totals.inQty)} <span class="font-sans font-normal text-[8.5px]">(Mixed UOM)</span></div>
        </div>
        <div class="border-2 border-rose-800 rounded-xl p-2.5 bg-rose-50/70">
          <div class="text-[9.5px] font-black uppercase text-rose-900">TOTAL OUTGOING (-)</div>
          <div class="text-sm sm:text-base font-mono font-black text-rose-950 mt-0.5 whitespace-nowrap">${formatRupiah(data.totals.outValue)}</div>
          <div class="text-[9.5px] font-mono font-bold text-rose-800 mt-0.5">Qty Keluar: -${formatQtyNumber(data.totals.outQty)} <span class="font-sans font-normal text-[8.5px]">(Mixed UOM)</span></div>
        </div>
        <div class="border-2 border-amber-600 rounded-xl p-2.5 bg-amber-100/80">
          <div class="text-[9.5px] font-black uppercase text-amber-950">ENDING STOCK BALANCE</div>
          <div class="text-sm sm:text-base font-mono font-black text-slate-950 mt-0.5 whitespace-nowrap">${formatRupiah(data.totals.endValue)}</div>
          <div class="text-[9.5px] font-mono font-bold text-amber-900 mt-0.5">Balance Qty: ${formatQtyNumber(data.totals.endQty)} <span class="font-sans font-normal text-[8.5px]">(Mixed UOM)</span></div>
        </div>
      </div>

      <!-- BAB I: RINGKASAN KPI EKSEKUTIF & ANALISA OTOMATIS (EDITABLE) -->
      <div class="mb-4 border border-slate-800 rounded-xl overflow-hidden avoid-break">
        <div class="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between">
          <span class="text-xs font-black uppercase tracking-wider">BAB I. RINGKASAN KPI EKSEKUTIF &amp; ANALISA OTOMATIS (${data.aiEngineLabel})</span>
          <span class="text-[10px] font-mono text-amber-300 font-bold">SITE ${data.site}</span>
        </div>
        <div class="px-3 py-1.5 bg-slate-100 border-b border-slate-300 text-[10.5px] text-slate-700 italic">
          <strong class="not-italic text-slate-900">Ringkasan Eksekutif:</strong> Merangkum kondisi kesehatan nilai persediaan gudang, serapan biaya perawatan armada terbesar, serta fokus pengendalian manajerial pada periode berjalan.
        </div>
        <div id="execPaperAiContent" class="p-3 bg-slate-50/80 text-xs leading-relaxed">
          ${data.aiHtml}
        </div>
      </div>

      <!-- BAB II-A: SUMMARY STOCK BALANCE TOTAL WH & KESEHATAN STOK -->
      <div class="mb-4 avoid-break">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB II-A. SUMMARY STOCK BALANCE TOTAL WH &amp; KESEHATAN STOK (5 KELOMPOK BAKU — IDR)
        </h3>
        ${renderChapterGuideBox('Menunjukkan posisi nilai rupiah persediaan berdasarkan 5 kelompok kategori baku serta perbandingan antara stok aktif bergerak dengan stok pasif (tidak ada mutasi pada periode ini).')}
        ${formatCustomNarrativeHtml(customChapterNarratives.bab2)}
        <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[9.5px]">
              <th style="width:4%;" class="py-1.5 px-1.5 border border-slate-800 text-center">No</th>
              <th style="width:19%;" class="py-1.5 px-2 border border-slate-800 text-left">Category Group</th>
              <th style="width:8%;" class="py-1.5 px-1.5 border border-slate-800 text-center">SKU Count</th>
              <th style="width:15.5%;" class="py-1.5 px-2 border border-slate-800 text-right">Beginning Value</th>
              <th style="width:15.5%;" class="py-1.5 px-2 border border-slate-800 text-right">Incoming Value (+)</th>
              <th style="width:15.5%;" class="py-1.5 px-2 border border-slate-800 text-right">Outgoing Cost (-)</th>
              <th style="width:16%;" class="py-1.5 px-2 border border-slate-800 text-right bg-amber-100">Ending Stock Value</th>
              <th style="width:6.5%;" class="py-1.5 px-1.5 border border-slate-800 text-center">Share</th>
            </tr>
          </thead>
          <tbody>
            ${summaryRowsHtml}
          </tbody>
          <tfoot>
            <tr class="bg-slate-900 text-white font-mono font-black text-[10.5px]">
              <td colspan="2" class="py-2 px-2 border border-slate-800 text-right uppercase">TOTAL INVENTORY VALUATION (${data.site})</td>
              <td class="py-2 px-1.5 border border-slate-800 text-center">${data.totals.itemCount}</td>
              <td class="py-2 px-2 border border-slate-800 text-right whitespace-nowrap">
                <div>${formatRupiah(data.totals.begValue)}</div>
                <div class="text-[8.5px] text-slate-300 font-normal">Qty: ${formatQtyNumber(data.totals.begQty)}</div>
              </td>
              <td class="py-2 px-2 border border-slate-800 text-right text-emerald-300 whitespace-nowrap">
                <div>${formatRupiah(data.totals.inValue)}</div>
                <div class="text-[8.5px] text-emerald-200 font-normal">Qty: +${formatQtyNumber(data.totals.inQty)}</div>
              </td>
              <td class="py-2 px-2 border border-slate-800 text-right text-rose-300 whitespace-nowrap">
                <div>${formatRupiah(data.totals.outValue)}</div>
                <div class="text-[8.5px] text-rose-200 font-normal">Qty: -${formatQtyNumber(data.totals.outQty)}</div>
              </td>
              <td class="py-2 px-2 border border-slate-800 text-right text-amber-300 whitespace-nowrap">
                <div>${formatRupiah(data.totals.endValue)}</div>
                <div class="text-[8.5px] text-amber-200 font-normal">Qty: ${formatQtyNumber(data.totals.endQty)}</div>
              </td>
              <td class="py-2 px-1.5 border border-slate-800 text-center">100%</td>
            </tr>
          </tfoot>
        </table>

        <!-- Baris Indikator Kesehatan Stok (Active vs Non-Moving) -->
        <div class="grid grid-cols-2 gap-2.5 mt-2 text-xs">
          <div class="p-2 border border-emerald-700 bg-emerald-50/80 rounded-lg flex items-center justify-between">
            <div>
              <span class="font-black text-emerald-950 uppercase text-[9.5px] block">ACTIVE MOVING STOCK (BERGERAK PERIODE INI)</span>
              <span class="text-[10px] text-slate-700">${data.stockHealth.activeSkuCount} SKU memiliki transaksi In/Out</span>
            </div>
            <div class="text-right font-mono">
              <div class="font-black text-emerald-950">${formatRupiah(data.stockHealth.activeEndValue)}</div>
              <div class="text-[10px] font-bold text-emerald-800">${activeStockPct}% dari Total Aset</div>
            </div>
          </div>
          <div class="p-2 border border-amber-700 bg-amber-50/80 rounded-lg flex items-center justify-between">
            <div>
              <span class="font-black text-amber-950 uppercase text-[9.5px] block">NON-MOVING / PASSIVE STOCK (TANPA MUTASI)</span>
              <span class="text-[10px] text-slate-700">${data.stockHealth.nonMovingSkuCount} SKU bersaldo namun tidak bergerak</span>
            </div>
            <div class="text-right font-mono">
              <div class="font-black text-amber-950">${formatRupiah(data.stockHealth.nonMovingEndValue)}</div>
              <div class="text-[10px] font-bold text-amber-800">${nonMovingStockPct}% dari Total Aset</div>
            </div>
          </div>
        </div>

        ${data.hasMultiSiteUnits ? `
        <!-- Sub-Tabel Rincian Pengeluaran (OUTGOING) Terpisah per Site Unit (TTLP vs 12BBML) -->
        <div class="avoid-break mt-2.5">
          <div style="background-color:#581c87;color:#ffffff;" class="font-black text-[10px] uppercase px-2.5 py-1 border border-b-0 border-slate-800 flex items-center justify-between">
            <span>RINCIAN TOTAL PENGELUARAN (OUTGOING) BERDASARKAN SITE UNIT — GUDANG FISIK ${escapeHtml(data.site)}</span>
            <span style="color:#e9d5ff;" class="font-mono text-[9px]">Multi-Site Breakdown</span>
          </div>
          <table class="w-full table-fixed border-collapse border border-slate-800 text-[10px]">
            <thead>
              <tr style="background-color:#f3e8ff;color:#3b0764;" class="font-black uppercase text-[9px]">
                <th style="width:16%;" class="py-1 px-1.5 border border-slate-800 text-left">Site Unit</th>
                <th style="width:8%;" class="py-1 px-1 border border-slate-800 text-center">Tx Out</th>
                <th style="width:13%;" class="py-1 px-1.5 border border-slate-800 text-right">Spare Part</th>
                <th style="width:11%;" class="py-1 px-1.5 border border-slate-800 text-right">LOG</th>
                <th style="width:12%;" class="py-1 px-1.5 border border-slate-800 text-right">Tyre</th>
                <th style="width:12%;" class="py-1 px-1.5 border border-slate-800 text-right">Hose &amp; Fit</th>
                <th style="width:10%;" class="py-1 px-1.5 border border-slate-800 text-right">Others</th>
                <th style="width:12%;" class="py-1 px-1.5 border border-slate-800 text-right bg-rose-100">Total Outgoing</th>
                <th style="width:6%;" class="py-1 px-1 border border-slate-800 text-center">Share</th>
              </tr>
            </thead>
            <tbody>
              ${(data.outgoingBySiteList || []).map(s => `
                <tr class="border-b border-slate-300">
                  <td class="py-1 px-1.5 border border-slate-800 font-black">${s.siteCode === 'WORKSHOP / NON-UNIT' ? 'Workshop / Non-Unit' : `Site ${escapeHtml(s.siteCode)}`}${renderUnitSiteBadge(s.siteCode, true)}</td>
                  <td class="py-1 px-1 border border-slate-800 text-center font-mono">${s.txCount}</td>
                  <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(s.sparePart)}</td>
                  <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(s.log)}</td>
                  <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(s.tyre)}</td>
                  <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(s.hoseFitting)}</td>
                  <td class="py-1 px-1.5 border border-slate-800 text-right font-mono">${formatRupiah(s.others)}</td>
                  <td class="py-1 px-1.5 border border-slate-800 text-right font-mono font-black text-rose-950 bg-rose-50/70">${formatRupiah(s.totalValue)}</td>
                  <td class="py-1 px-1 border border-slate-800 text-center font-mono font-bold">${s.sharePct}%</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr class="bg-slate-900 text-white font-mono font-black text-[10px]">
                <td colspan="7" class="py-1.5 px-2 border border-slate-800 text-right uppercase">TOTAL OUTGOING GUDANG ${escapeHtml(data.site)} (COCOK DENGAN BAB II-A)</td>
                <td class="py-1.5 px-1.5 border border-slate-800 text-right text-rose-300 whitespace-nowrap">${formatRupiah(data.totals.outValue)}</td>
                <td class="py-1.5 px-1 border border-slate-800 text-center">100%</td>
              </tr>
            </tfoot>
          </table>
        </div>
        ` : ''}
      </div>

      ${ytdMonthlySectionHtml}

      <!-- BAB III: ANALISA COST PER UNIT & REKAP PENERIMAAN SUMBER BARANG -->
      <div class="mb-4">
        <div class="avoid-break">
          <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
            BAB III. ANALISA COST PER UNIT (EQUIPMENT BREAKDOWN) &amp; REKAP SUMBER PENERIMAAN BARANG
          </h3>
          ${renderChapterGuideBox('Memetakan unit alat berat/kendaraan mana yang menyerap biaya pemeliharaan terbesar (Bagian A &amp; B) serta asal pasokan barang masuk gudang dari SKHQ, transfer antar-site, retur unit, maupun vendor (Bagian C). Catatan: Pengeluaran kategori LOG ke WORKSHOP tidak ditampilkan pada pemeringkatan unit di Bab III karena merupakan distribusi internal; rincian pemakaian pelumas detail per unit tercatat pada sistem LOG Dispense System (ekosistem dari AP Systems).')}
          ${formatCustomNarrativeHtml(customChapterNarratives.bab3)}

          <!-- Sub-Tabel A: Top 10 Unit ID Biaya Tertinggi per 5 Kelompok -->
          <div class="mt-2">
            <div class="bg-rose-200 text-rose-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
              A. TOP 10 UNIT ID DENGAN PEMAKAIAN BIAYA TERTINGGI (RINCIAN 5 KELOMPOK KATEGORI)
            </div>
            <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[8.5px]">
                  <th style="width:3%;" class="py-1 px-1 border border-slate-800 text-center">#</th>
                  <th style="width:9%;" class="py-1 px-1.5 border border-slate-800 text-left">Unit ID</th>
                  <th style="width:16.5%;" class="py-1 px-1.5 border border-slate-800 text-left">Model / Equipment Type</th>
                  <th style="width:11.5%;" class="py-1 px-1 border border-slate-800 text-right">Spare Part</th>
                  <th style="width:10.5%;" class="py-1 px-1 border border-slate-800 text-right">LOG</th>
                  <th style="width:10.5%;" class="py-1 px-1 border border-slate-800 text-right">Tyre</th>
                  <th style="width:12%;" class="py-1 px-1 border border-slate-800 text-right">Hose &amp; Fitting</th>
                  <th style="width:10.5%;" class="py-1 px-1 border border-slate-800 text-right">Others</th>
                  <th style="width:11.5%;" class="py-1 px-1.5 border border-slate-800 text-right bg-rose-100">Total Cost</th>
                  <th style="width:4.5%;" class="py-1 px-1 border border-slate-800 text-center">Share</th>
                </tr>
              </thead>
              <tbody>${top10UnitsHtml}</tbody>
            </table>
          </div>
        </div>

        <!-- Sub-Tabel B: Rekap Biaya per Jenis Unit (Model digabung koma) -->
        <div class="mt-2.5">
          <div class="bg-slate-200 text-slate-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800 chapter-title-bar">
            B. REKAP BIAYA PEMAKAIAN PER JENIS UNIT (MODEL DIGABUNG PER KELOMPOK ARMADA)
          </div>
          <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
            <thead>
              <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
                <th style="width:4%;" class="py-1 px-1 border border-slate-800 text-center">#</th>
                <th style="width:24%;" class="py-1 px-1.5 border border-slate-800 text-left">Equipment Type</th>
                <th style="width:44%;" class="py-1 px-1.5 border border-slate-800 text-left">Unit Models</th>
                <th style="width:10%;" class="py-1 px-1 border border-slate-800 text-center">Active Fleet</th>
                <th style="width:18%;" class="py-1 px-1.5 border border-slate-800 text-right">Total Cost (Share)</th>
              </tr>
            </thead>
            <tbody>${unitTypeHtml}</tbody>
            <tfoot>
              <tr class="bg-slate-900 text-white font-mono font-black text-[9.5px]">
                <td colspan="3" class="py-1.5 px-2 border border-slate-800 text-right uppercase">TOTAL BIAYA PEMAKAIAN SELURUH ARMADA</td>
                <td class="py-1.5 px-1 border border-slate-800 text-center">${data.unitTypeCostList.reduce((s, m) => s + m.unitCount, 0)} Unit</td>
                <td class="py-1.5 px-1.5 border border-slate-800 text-right text-amber-300 whitespace-nowrap">${formatRupiah(data.totalAllUnitsOutCost)} (100%)</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- Sub-Tabel C: Grid 2 Kolom (4 Jalur Penerimaan Utama & Top 10 Sumber Terbesar) -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-2.5 avoid-break">
          <div>
            <div class="bg-emerald-200 text-emerald-950 font-black text-[10px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
              C1. RINGKASAN PENERIMAAN PER JALUR PASOKAN (4 JALUR UTAMA)
            </div>
            <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[8.5px]">
                  <th style="width:6%;" class="py-1 px-1 border border-slate-800 text-center">#</th>
                  <th style="width:36%;" class="py-1 px-1.5 border border-slate-800 text-left">Supply Channel</th>
                  <th style="width:24%;" class="py-1 px-1 border border-slate-800 text-center">Doc Volume</th>
                  <th style="width:24%;" class="py-1 px-1.5 border border-slate-800 text-right">Incoming Value</th>
                  <th style="width:10%;" class="py-1 px-1 border border-slate-800 text-center">Share</th>
                </tr>
              </thead>
              <tbody>${incomingChannelsHtml}</tbody>
              <tfoot>
                <tr class="bg-slate-900 text-white font-mono font-black text-[9px]">
                  <td colspan="3" class="py-1.5 px-1.5 border border-slate-800 text-right uppercase">TOTAL PENERIMAAN (ALL CHANNELS)</td>
                  <td class="py-1.5 px-1.5 border border-slate-800 text-right text-emerald-300 whitespace-nowrap">${formatRupiah(totalChannelsVal)}</td>
                  <td class="py-1.5 px-1 border border-slate-800 text-center">100%</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div>
            <div class="bg-teal-200 text-teal-950 font-black text-[10px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
              C2. TOP 10 SUMBER PENERIMAAN BARANG TERBESAR
            </div>
            <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[8.5px]">
                  <th style="width:6%;" class="py-1 px-1 border border-slate-800 text-center">#</th>
                  <th style="width:44%;" class="py-1 px-1.5 border border-slate-800 text-left">Source (SKHQ / Unit / Vendor)</th>
                  <th style="width:16%;" class="py-1 px-1 border border-slate-800 text-center">Docs</th>
                  <th style="width:24%;" class="py-1 px-1.5 border border-slate-800 text-right">Incoming Value</th>
                  <th style="width:10%;" class="py-1 px-1 border border-slate-800 text-center">Share</th>
                </tr>
              </thead>
              <tbody>${top10SourcesHtml}</tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- BAB IV: ANALISA PARETO 80/20, FAST-MOVING & SLOW/NON-MOVING STOCK -->
      <div class="mb-4">
        <div class="avoid-break">
          <div class="chapter-header-group">
            <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
              BAB IV. ANALISA PARETO 80/20, TOP 10 FAST-MOVING &amp; TOP 10 SLOW / NON-MOVING STOCK
            </h3>
            ${renderChapterGuideBox('Prinsip Pareto 80/20 menyoroti 10 item terbesar pada nilai aset tersimpan (A) dan biaya pemakaian (B). Bagian C menampilkan 10 item paling sering diambil (Fast-Moving), sedangkan Bagian D menyoroti 10 item stok mengendap bernilai tertinggi (Slow/Non-Moving) untuk evaluasi efisiensi modal kerja.')}
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 my-2.5">
            <div>
              <div class="bg-amber-200 text-amber-950 font-black text-[10px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
                A. TOP 10 HIGH-VALUE INVENTORY (PARETO ENDING STOCK)
              </div>
              <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
                <thead>
                  <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[8.5px]">
                    <th style="width:5%;" class="py-1 px-1 border border-slate-800 text-center">#</th>
                    <th style="width:18%;" class="py-1 px-1.5 border border-slate-800 text-left">Part Number</th>
                    <th style="width:31%;" class="py-1 px-1.5 border border-slate-800 text-left">Description</th>
                    <th style="width:12%;" class="py-1 px-1 border border-slate-800 text-right">SOH</th>
                    <th style="width:20%;" class="py-1 px-1.5 border border-slate-800 text-right">Ending Value</th>
                    <th style="width:14%;" class="py-1 px-1 border border-slate-800 text-center">Share (Cum)</th>
                  </tr>
                </thead>
                <tbody>${top10HighValueHtml}</tbody>
              </table>
            </div>

            <div>
              <div class="bg-rose-200 text-rose-950 font-black text-[10px] uppercase px-2.5 py-1 border border-b-0 border-slate-800">
                B. TOP 10 COST CONSUMPTION (PARETO OUTGOING COST)
              </div>
              <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
                <thead>
                  <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[8.5px]">
                    <th style="width:5%;" class="py-1 px-1 border border-slate-800 text-center">#</th>
                    <th style="width:18%;" class="py-1 px-1.5 border border-slate-800 text-left">Part Number</th>
                    <th style="width:31%;" class="py-1 px-1.5 border border-slate-800 text-left">Description</th>
                    <th style="width:12%;" class="py-1 px-1 border border-slate-800 text-right">Out Qty</th>
                    <th style="width:20%;" class="py-1 px-1.5 border border-slate-800 text-right">Out Cost</th>
                    <th style="width:14%;" class="py-1 px-1 border border-slate-800 text-center">Share (Cum)</th>
                  </tr>
                </thead>
                <tbody>${top10ConsumptionHtml}</tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Sub-Tabel C: Top 10 Fast-Moving Items (Frekuensi & Kuantitas Keluar Tertinggi) -->
        <div class="avoid-break mt-2">
          <div class="bg-blue-200 text-blue-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800 chapter-title-bar">
            C. TOP 10 FAST-MOVING ITEMS (FREKUENSI PENGAMBILAN MR &amp; KUANTITAS KELUAR TERTINGGI)
          </div>
          <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
            <thead>
              <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
                <th style="width:4%;" class="py-1 px-1 border border-slate-800 text-center">#</th>
                <th style="width:16%;" class="py-1 px-1.5 border border-slate-800 text-left">Part Number</th>
                <th style="width:36%;" class="py-1 px-1.5 border border-slate-800 text-left">Description</th>
                <th style="width:11%;" class="py-1 px-1 border border-slate-800 text-center">Category</th>
                <th style="width:9%;" class="py-1 px-1 border border-slate-800 text-center">Freq</th>
                <th style="width:10%;" class="py-1 px-1.5 border border-slate-800 text-right">Total Out</th>
                <th style="width:14%;" class="py-1 px-1.5 border border-slate-800 text-right">Total Out Value</th>
              </tr>
            </thead>
            <tbody>${top10FastMovingHtml}</tbody>
          </table>
        </div>

        <!-- Sub-Tabel D: Top 10 Slow / Non-Moving Stock (Stok Mengendap Bernilai Tertinggi) -->
        <div class="avoid-break mt-2.5">
          <div class="bg-amber-200 text-amber-950 font-black text-[10.5px] uppercase px-2.5 py-1 border border-b-0 border-slate-800 chapter-title-bar">
            D. TOP 10 SLOW / NON-MOVING STOCK (STOK MENGENDAP TANPA MUTASI PERIODE INI — NILAI TERTINGGI)
          </div>
          <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
            <thead>
              <tr class="bg-slate-100 text-slate-950 font-black uppercase text-[9px]">
                <th style="width:4%;" class="py-1 px-1 border border-slate-800 text-center">#</th>
                <th style="width:15%;" class="py-1 px-1.5 border border-slate-800 text-left">Part Number</th>
                <th style="width:32%;" class="py-1 px-1.5 border border-slate-800 text-left">Description</th>
                <th style="width:10%;" class="py-1 px-1 border border-slate-800 text-center">Category</th>
                <th style="width:10%;" class="py-1 px-1 border border-slate-800 text-center">Bin Loc</th>
                <th style="width:9%;" class="py-1 px-1.5 border border-slate-800 text-right">SOH (Qty)</th>
                <th style="width:12%;" class="py-1 px-1.5 border border-slate-800 text-right bg-amber-100">Ending Value</th>
                <th style="width:8%;" class="py-1 px-1 border border-slate-800 text-center">Share NM</th>
              </tr>
            </thead>
            <tbody>${top10NonMovingHtml}</tbody>
          </table>
        </div>
      </div>

      <!-- BAB V: LAPORAN PENGIRIMAN OLD CORE KE SKHQ (HANYA SENT) & CATATAN LAPANGAN -->
      <div class="mb-3">
        <div class="chapter-header-group avoid-break">
          <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
            BAB V. LAPORAN PENGIRIMAN OLD CORE KE SKHQ (STATUS: SENT ONLY) &amp; CATATAN LAPANGAN
          </h3>
          ${renderChapterGuideBox('Mencatat realisasi pengiriman komponen bekas (Old Core) yang sudah diberangkatkan kembali ke gudang pusat SKHQ dengan Surat Pengantar Barang (SPB) resmi.')}
          ${formatCustomNarrativeHtml(customChapterNarratives.bab4)}
        </div>
        <table class="w-full table-fixed border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[9px]">
              <th style="width:4%;" class="py-1.5 px-1 border border-slate-800 text-center">No</th>
              <th style="width:9%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Date Sent</th>
              <th style="width:13%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Site SPB No.</th>
              <th style="width:14%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Origin SKHQ SPB</th>
              <th style="width:13%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Part Number</th>
              <th style="width:25%;" class="py-1.5 px-1.5 border border-slate-800 text-left">Component Description</th>
              <th style="width:8%;" class="py-1.5 px-1 border border-slate-800 text-center">Unit ID</th>
              <th style="width:6%;" class="py-1.5 px-1 border border-slate-800 text-center">Qty</th>
              <th style="width:8%;" class="py-1.5 px-1 border border-slate-800 text-center">Photo</th>
            </tr>
          </thead>
          <tbody>
            ${oldCoreSentHtml}
          </tbody>
          <tfoot>
            <tr class="bg-slate-100 font-mono font-black text-[10px]">
              <td colspan="7" class="py-1.5 px-2 border border-slate-800 text-right uppercase">TOTAL OLD CORE DISPATCHED TO SKHQ (STATUS: SENT ONLY)</td>
              <td class="py-1.5 px-1 border border-slate-800 text-center whitespace-nowrap">${totalDispatchedCoreQty} PC</td>
              <td class="py-1.5 px-1 border border-slate-800 text-center text-[9px] text-slate-600">VERIFIED</td>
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

      <div class="avoid-break">
        ${optionalDailyLedgerHtml}
        ${signatureSectionHtml}

        <div class="mt-2 pt-1.5 border-t border-slate-300 text-center text-[9.5px] text-slate-600">
          System-generated Executive Report via <strong class="text-slate-950">Digital Stock Card System v3.0</strong> &bull; Designed &amp; Developed by <strong class="text-slate-950">Adi Pranata</strong>
        </div>
      </div>
    </div>
  `;
}

/**
 * Mesin Cetak Mandiri 0-Detik (Self-Contained Print CSS) untuk A4 Landscape
 * Tidak bergantung pada CDN eksternal sehingga kolom & font tidak pernah bergeser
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
      <style>
        @page { size: A4 landscape; margin: 5mm 6mm; }
        * { box-sizing: border-box; }
        body {
          margin: 0;
          padding: 0;
          background: #ffffff;
          color: #0f172a;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          font-size: 9.5px;
          line-height: 1.25;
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
        .gap-2\\.5 { gap: 9px; }
        .gap-3 { gap: 10px; }
        .gap-4 { gap: 14px; }

        .grid { display: grid; }
        .grid-cols-2, .sm\\:grid-cols-2, .lg\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .grid-cols-4, .sm\\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        @media (min-width: 640px) {
          .sm\\:flex-row { flex-direction: row; }
          .sm\\:items-center { align-items: center; }
          .sm\\:text-right { text-align: right; }
        }

        /* Borders & Rounded */
        .border-b-4 { border-bottom-width: 3px; }
        .border-double { border-bottom-style: double; }
        .border-2 { border: 1.5px solid #0f172a; }
        .border { border: 1px solid #1e293b; }
        .border-x { border-left: 1px solid #1e293b; border-right: 1px solid #1e293b; }
        .border-b { border-bottom: 1px solid #1e293b; }
        .border-b-0 { border-bottom: 0 !important; }
        .border-t { border-top: 1px solid #cbd5e1; }
        .border-t-2 { border-top: 1.5px solid #0f172a; }
        .border-l-4 { border-left: 4px solid #f59e0b; }
        .border-slate-900 { border-color: #0f172a; }
        .border-slate-800 { border-color: #1e293b; }
        .border-slate-400 { border-color: #94a3b8; }
        .border-slate-300 { border-color: #cbd5e1; }
        .border-emerald-800, .border-emerald-700 { border-color: #065f46; }
        .border-rose-800 { border-color: #9f1239; }
        .border-amber-600, .border-amber-700, .border-amber-500, .border-amber-400 { border-color: #b45309; }
        .rounded-2xl, .rounded-xl, .rounded-lg { border-radius: 6px; }
        .rounded-t-lg { border-top-left-radius: 6px; border-top-right-radius: 6px; }
        .overflow-hidden { overflow: hidden; }

        /* Spacing (Compact Print Density) */
        .p-5, .sm\\:p-7 { padding: 0; }
        .p-3 { padding: 6px; }
        .p-2\\.5 { padding: 5px; }
        .p-2 { padding: 4px; }
        .px-3\\.5 { padding-left: 8px; padding-right: 8px; }
        .px-3 { padding-left: 7px; padding-right: 7px; }
        .px-2\\.5 { padding-left: 6px; padding-right: 6px; }
        .px-2 { padding-left: 4.5px; padding-right: 4.5px; }
        .px-1\\.5 { padding-left: 3.5px; padding-right: 3.5px; }
        .px-1 { padding-left: 2.5px; padding-right: 2.5px; }
        .py-2 { padding-top: 3.5px; padding-bottom: 3.5px; }
        .py-1\\.5 { padding-top: 2.8px; padding-bottom: 2.8px; }
        .py-1 { padding-top: 2px; padding-bottom: 2px; }
        .pb-3 { padding-bottom: 5px; }
        .pt-2 { padding-top: 4px; }
        .pt-2\\.5 { padding-top: 5px; }
        .pl-5 { padding-left: 15px; }
        .mb-4 { margin-bottom: 14px; }
        .mb-3 { margin-bottom: 8px; }
        .mb-2 { margin-bottom: 5px; }
        .mt-0\\.5 { margin-top: 1.5px; }
        .mt-1 { margin-top: 2px; }
        .mt-2 { margin-top: 5px; }
        .mt-2\\.5 { margin-top: 6px; }
        .mt-3 { margin-top: 8px; }
        .mt-4 { margin-top: 12px; }
        .mt-10 { margin-top: 24px; }
        .my-2\\.5 { margin-top: 4.5px; margin-bottom: 4.5px; }
        .mx-auto { margin-left: auto; margin-right: auto; }
        .w-4\\/5 { width: 80%; }
        .w-full { width: 100%; }

        /* Backgrounds */
        .bg-white { background-color: #ffffff; }
        .bg-slate-50, .bg-slate-50\\/80 { background-color: #f8fafc; }
        .bg-slate-100 { background-color: #f1f5f9; }
        .bg-slate-200 { background-color: #e2e8f0; }
        .bg-slate-900 { background-color: #0f172a !important; color: #ffffff !important; }
        .bg-amber-50, .bg-amber-50\\/90, .bg-amber-50\\/80, .bg-amber-50\\/70, .bg-amber-50\\/60 { background-color: #fffbeb; }
        .bg-amber-100, .bg-amber-100\\/80 { background-color: #fef3c7; }
        .bg-amber-200 { background-color: #fde68a; }
        .bg-emerald-50, .bg-emerald-50\\/80, .bg-emerald-50\\/70, .bg-emerald-50\\/60 { background-color: #ecfdf5; }
        .bg-emerald-200 { background-color: #a7f3d0; }
        .bg-teal-200 { background-color: #99f6e4; }
        .bg-rose-50, .bg-rose-50\\/70, .bg-rose-50\\/60 { background-color: #fff1f2; }
        .bg-rose-100 { background-color: #ffe4e6; }
        .bg-rose-200 { background-color: #fecdd3; }
        .bg-blue-100 { background-color: #dbeafe; }
        .bg-blue-200 { background-color: #bfdbfe; }
        .bg-purple-100 { background-color: #f3e8ff; }
        .bg-purple-900 { background-color: #581c87 !important; color: #ffffff !important; }

        /* Typography */
        .font-sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
        .font-mono { font-family: 'JetBrains Mono', 'Consolas', 'Courier New', monospace; }
        .font-black { font-weight: 900; }
        .font-extrabold { font-weight: 800; }
        .font-bold { font-weight: 700; }
        .font-semibold { font-weight: 600; }
        .font-medium { font-weight: 500; }
        .font-normal { font-weight: 400; }
        .italic { font-style: italic; }
        .not-italic { font-style: normal; }
        .uppercase { text-transform: uppercase; }
        .text-left { text-align: left; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .leading-tight { line-height: 1.18; }
        .leading-snug { line-height: 1.28; }
        .leading-relaxed { line-height: 1.38; }
        .tracking-tight { letter-spacing: -0.02em; }
        .tracking-wide { letter-spacing: 0.02em; }
        .tracking-wider { letter-spacing: 0.04em; }
        .whitespace-nowrap { white-space: nowrap; }
        .whitespace-pre-line { white-space: pre-line; }
        .break-words { overflow-wrap: break-word; word-wrap: break-word; }

        .text-lg, .sm\\:text-xl { font-size: 16px; }
        .text-sm, .sm\\:text-base, .sm\\:text-sm { font-size: 12px; }
        .text-xs { font-size: 10px; }
        .text-\\[11px\\] { font-size: 9.5px; }
        .text-\\[10\\.5px\\] { font-size: 9.2px; }
        .text-\\[10px\\] { font-size: 8.8px; }
        .text-\\[9\\.5px\\] { font-size: 8.4px; }
        .text-\\[9px\\] { font-size: 8px; }
        .text-\\[8\\.5px\\] { font-size: 7.6px; }

        .text-white { color: #ffffff; }
        .text-slate-950 { color: #020617; }
        .text-slate-900 { color: #0f172a; }
        .text-slate-800 { color: #1e293b; }
        .text-slate-700 { color: #334155; }
        .text-slate-600 { color: #475569; }
        .text-slate-500 { color: #64748b; }
        .text-slate-400 { color: #94a3b8; }
        .text-slate-300 { color: #cbd5e1; }
        .text-amber-950 { color: #451a03; }
        .text-amber-800 { color: #92400e; }
        .text-amber-300 { color: #fcd34d; }
        .text-emerald-950 { color: #022c22; }
        .text-emerald-900, .text-emerald-800 { color: #065f46; }
        .text-emerald-300 { color: #6ee7b7; }
        .text-teal-950 { color: #042f2e; }
        .text-rose-950 { color: #4c0519; }
        .text-rose-900, .text-rose-800 { color: #9f1239; }
        .text-rose-300 { color: #fda4af; }
        .text-blue-950, .text-blue-900 { color: #1e3a8a; }

        .h-12 { height: 38px; }
        .w-auto { width: auto; }
        .object-contain { object-fit: contain; }
        h1, h3 { margin: 0; }
        p { margin: 0; }
        ul { margin: 0; }
        .list-disc { list-style-type: disc; }
        .space-y-1\\.5 > * + * { margin-top: 4px; }
        code { font-family: 'JetBrains Mono', monospace; background: #e2e8f0; padding: 0 3px; border-radius: 3px; font-size: 8.5px; }

        /* Table & Pagination Rules */
        table { width: 100%; table-layout: fixed; border-collapse: collapse; }
        thead { display: table-header-group; }
        tfoot { display: table-row-group; }
        tr { break-inside: avoid; page-break-inside: avoid; }
        .avoid-break { break-inside: avoid; page-break-inside: avoid; }
        .chapter-header-group, .chapter-title-bar, .chapter-guide-box { break-after: avoid; page-break-after: avoid; }
      </style>
    </head>
    <body>
      ${element.innerHTML}
      <script>
        window.onload = function() {
          var imgs = Array.prototype.slice.call(document.images || []);
          var triggered = false;
          function triggerPrint() {
            if (triggered) return;
            triggered = true;
            setTimeout(function() {
              window.focus();
              window.print();
              window.close();
            }, 250);
          }
          var pending = imgs.filter(function(img) { return !img.complete; });
          if (pending.length === 0) {
            triggerPrint();
            return;
          }
          var left = pending.length;
          function onDone() {
            left -= 1;
            if (left <= 0) triggerPrint();
          }
          pending.forEach(function(img) {
            img.addEventListener('load', onDone);
            img.addEventListener('error', onDone);
          });
          setTimeout(triggerPrint, 2500);
        };
      <\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}


