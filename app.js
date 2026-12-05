/**
 * ============================================================================
 * KTC STOCK CARD DIGITAL SYSTEM (v3.0.0 - Enterprise Web Edition)
 * Client-Side Application Engine & Central Sync API
 * 
 * Author: Adi Pranata (Plant & Logistics Supervisor)
 * Copyright (c) 2026 PT. KTC Coal Mining & Energy. All Rights Reserved.
 * ============================================================================
 */

// CENTRAL GOOGLE APPS SCRIPT WEB APP ENDPOINT
const API_URL = "https://script.google.com/macros/s/AKfycbw2IlAM35SQctF8XU9NDbokz5W3Eac-XDrG6y1dPikD8291LEKiqWQJgZEmKT5ddYz9/exec";

// GLOBAL APPLICATION STATE
let currentUser = null;
let currentSite = 'TNPN';
let activeTab = 'new-part';
let currentPartIndex = -1; // Standby / Empty by default upon initial load

// IN-MEMORY MASTER CACHE
let masterStockData = [];
let oldCoreRegisterData = [];
let masterEquipmentList = [];
let skhqPendingList = [];
let criticalPartsList = [];
let backendSupportsCritical = false;

// EXECUTIVE REPORT STATE (SUPERADMIN ONLY)
let partValuationMetaMap = {};
let partValuationLoadedSite = null;
let executiveReportMode = 'MONTHLY'; // 'WEEKLY' | 'MONTHLY'
let lastExecutiveComputedData = null;

// COMBOBOX NAVIGATION STATE
let partComboboxIndex = -1;
let filteredPartList = [];
let skhqComboboxIndex = -1;
let filteredSkhqList = [];
let selectedSkhqValue = '';
let currentMaxCoreQuota = null; // Quota tracker batas maksimum supply SKHQ

// COMBOBOX UNIT ID (MASTEREQUIPMENT) STATE
let unitComboboxIndex = -1;
let filteredUnitList = [];

// DISPATCH & MANIFEST STATE
let selectedDispatchCoreIds = new Set();
let currentViewingManifestSj = null;
let currentPhotoBase64 = null;
let cameraMediaStream = null;
let currentCameraFacingMode = 'environment';

// INITIALIZATION ON DOM READY
window.addEventListener('DOMContentLoaded', () => {
  checkStoredUserAuth();
  setupKeyboardShortcuts();
  setupEnterToNextFieldNavigation();
  initFormDates();
  setupOutsideClickListeners();
});

/**
 * ============================================================================
 * 1. USER AUTHENTICATION & DEVICE SESSION (AUTO-REMEMBER & ROLE PERMISSIONS)
 * ============================================================================
 */
function checkStoredUserAuth() {
  const stored = localStorage.getItem('ktc_authenticated_user');
  if (stored) {
    try {
      currentUser = JSON.parse(stored);
      applyUserSession(currentUser);
      return;
    } catch (e) {
      localStorage.removeItem('ktc_authenticated_user');
    }
  }
  const loginModal = document.getElementById('loginModal');
  if (loginModal) loginModal.classList.remove('hidden');
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const uInp = document.getElementById('loginUsername');
  const pInp = document.getElementById('loginPassword');
  const btn = document.getElementById('btnLoginSubmit');
  const errBox = document.getElementById('loginErrorMsg');

  const username = uInp.value.trim();
  const password = pInp.value.trim();

  if (!username || !password) return;

  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> <span>CHECKING DATABASE...</span>`;
  if (errBox) errBox.classList.add('hidden');

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'LOGIN',
        username: username,
        password: password
      })
    });

    const resJson = await res.json();
    if (resJson.status === 'SUCCESS' && resJson.user) {
      currentUser = resJson.user;
      localStorage.setItem('ktc_authenticated_user', JSON.stringify(currentUser));
      applyUserSession(currentUser);
      showToast(`Welcome back, ${currentUser.name}!`, 'success');
    } else {
      throw new Error(resJson.message || 'Invalid Username or Password!');
    }
  } catch (err) {
    if (errBox) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-right-to-bracket text-lg"></i> <span>SIGN IN & REMEMBER DEVICE</span>`;
  }
}

function applyUserSession(user) {
  const loginModal = document.getElementById('loginModal');
  if (loginModal) loginModal.classList.add('hidden');

  const uNameElem = document.getElementById('headerUserName');
  if (uNameElem) {
    uNameElem.textContent = user.name || 'Adi Pranata';
  }

  const roleUpper = String(user.role || '').toUpperCase().trim();
  const siteUpper = String(user.site || '').toUpperCase().trim();

  // Deteksi wewenang role VIEWER & SUPERUSER (ADMIN disetarakan dengan STOREMAN: terkunci 1 site)
  const isViewer = roleUpper === 'VIEWER' || roleUpper.includes('VIEWER');
  const isSuper = roleUpper.includes('SUPER') || siteUpper === 'ALL' || roleUpper.includes('PLANNER');

  // Pengaturan Tampilan Role Badge di Header
  const roleBadge = document.getElementById('headerRoleBadge');
  // Penerapan Isolasi Khusus Role VIEWER & Eksklusivitas SUPERADMIN untuk Executive Report
  const importBtn = document.getElementById('headerImportBtn');
  const tabSwitcher = document.getElementById('mainTabSwitcherContainer');
  const execTabBtn = document.getElementById('tabBtnExecutiveReport');
  const isStrictSuperadmin = roleUpper === 'SUPERADMIN' || roleUpper.includes('SUPERADMIN');

  if (isViewer) {
    // Sembunyikan Tombol Import Odoo dan Bilah Tab Switcher
    if (importBtn) importBtn.classList.add('hidden');
    if (tabSwitcher) tabSwitcher.classList.add('hidden');
    if (execTabBtn) execTabBtn.classList.add('hidden');

    // Kunci tampilan ke Active Stock Card murni
    switchAppTab('new-part');
  } else {
    // Tampilkan untuk role operasional (Storeman, Supervisor, Admin)
    if (importBtn) importBtn.classList.remove('hidden');
    if (tabSwitcher) tabSwitcher.classList.remove('hidden');
    if (execTabBtn) {
      if (isStrictSuperadmin) {
        execTabBtn.classList.remove('hidden');
      } else {
        execTabBtn.classList.add('hidden');
      }
    }
  }

  // Pengaturan Akses Switcher Site (TNPN / TTLP)
  const switcher = document.getElementById('supervisorSiteSwitcher');
  if (isSuper) {
    if (switcher) switcher.classList.remove('hidden');
    currentSite = (siteUpper === 'ALL' || !siteUpper) ? 'TNPN' : siteUpper;
  } else {
    if (switcher) switcher.classList.add('hidden');
    currentSite = siteUpper || 'TNPN';
  }

  updateSiteVisuals();
  fetchSiteData(currentSite);
}

function handleLogout() {
  const modal = document.getElementById('logoutConfirmModal');
  if (modal) modal.classList.remove('hidden');
}

function closeLogoutModal() {
  const modal = document.getElementById('logoutConfirmModal');
  if (modal) modal.classList.add('hidden');
}

function executeLogout() {
  localStorage.removeItem('ktc_authenticated_user');
  currentUser = null;
  closeLogoutModal();

  // Reset Elemen Tampilan ke Kondisi Standar
  const importBtn = document.getElementById('headerImportBtn');
  const tabSwitcher = document.getElementById('mainTabSwitcherContainer');
  const execTabBtn = document.getElementById('tabBtnExecutiveReport');
  if (importBtn) importBtn.classList.remove('hidden');
  if (tabSwitcher) tabSwitcher.classList.remove('hidden');
  if (execTabBtn) execTabBtn.classList.add('hidden');
  partValuationMetaMap = {};
  partValuationLoadedSite = null;
  lastExecutiveComputedData = null;

  const uInp = document.getElementById('loginUsername');
  const pInp = document.getElementById('loginPassword');
  if (uInp) uInp.value = '';
  if (pInp) pInp.value = '';

  const loginModal = document.getElementById('loginModal');
  if (loginModal) loginModal.classList.remove('hidden');

  showToast('You have signed out.', 'info');
}

function updateSiteVisuals() {
  const headerIndicator = document.getElementById('headerSiteIndicator');
  const cardBadge = document.getElementById('cardSiteBadge');
  const crossSiteName = document.getElementById('crossSiteName');
  const manifestSub = document.getElementById('manifestSiteSubtitle');

  if (headerIndicator) headerIndicator.textContent = `SITE ${currentSite}`;
  if (cardBadge) cardBadge.textContent = `SITE ${currentSite}`;
  if (crossSiteName) crossSiteName.textContent = currentSite === 'TNPN' ? 'Site TTLP' : 'Site TNPN';
  if (manifestSub) manifestSub.textContent = `Plant & Warehouse Department - Logistics Site ${currentSite}`;

  const btnTNPN = document.getElementById('siteBtnTNPN');
  const btnTTLP = document.getElementById('siteBtnTTLP');
  if (btnTNPN && btnTTLP) {
    if (currentSite === 'TNPN') {
      btnTNPN.className = "px-3 py-1.5 rounded-lg text-xs font-black transition-all bg-amber-400 text-amber-950 shadow-sm flex items-center gap-1";
      btnTTLP.className = "px-3 py-1.5 rounded-lg text-xs font-bold transition-all text-slate-400 hover:text-white flex items-center gap-1";
    } else {
      btnTNPN.className = "px-3 py-1.5 rounded-lg text-xs font-bold transition-all text-slate-400 hover:text-white flex items-center gap-1";
      btnTTLP.className = "px-3 py-1.5 rounded-lg text-xs font-black transition-all bg-amber-400 text-amber-950 shadow-sm flex items-center gap-1";
    }
  }
}

function switchSite(siteKey) {
  const roleUpper = String(currentUser?.role || '').toUpperCase();
  const siteUpper = String(currentUser?.site || '').toUpperCase();
  const isSuper = roleUpper.includes('SUPER') || siteUpper === 'ALL' || roleUpper.includes('PLANNER');

  if (!isSuper && siteUpper !== siteKey) {
    showToast('Access restricted to your assigned site.', 'warning');
    return;
  }
  currentSite = siteKey;
  currentPartIndex = -1;
  partValuationMetaMap = {};
  partValuationLoadedSite = null;
  lastExecutiveComputedData = null;
  updateSiteVisuals();
  fetchSiteData(siteKey);
  if (activeTab === 'executive-report') {
    initExecutiveReportDefaults();
    loadExecutiveReportData();
  }
  showToast(`Switched to Site ${siteKey} Warehouse`, 'info');
}

/**
 * ============================================================================
 * 2. LIVE CENTRAL DATABASE DATA FETCHER & CORE FILTER
 * ============================================================================
 */
async function fetchSiteData(site, suppressToast = false) {
  // Simpan Part Number yang sedang dipilih saat ini jika mode refresh/update aktif
  const selectedCleanPn = (suppressToast && currentPartIndex >= 0 && masterStockData[currentPartIndex])
    ? (masterStockData[currentPartIndex].cleanPn || masterStockData[currentPartIndex].partNumber)
    : null;

  if (!suppressToast) {
    showToast(`Connecting to Site ${site} Database...`, 'info');
  }
  setSyncStatus('Synchronizing with Central Server...');

  try {
    const response = await fetch(`${API_URL}?action=GET_ALL_DATA&site=${site}`);
    const json = await response.json();

    if (json.status === 'SUCCESS' && json.data) {
      masterStockData = json.data.parts || [];
      oldCoreRegisterData = json.data.oldCores || [];
      masterEquipmentList = json.data.equipment || [];
      backendSupportsCritical = Array.isArray(json.data.criticalParts);
      criticalPartsList = json.data.criticalParts || [];

      if (json.data.partValuationMeta && typeof json.data.partValuationMeta === 'object') {
        partValuationMetaMap = json.data.partValuationMeta;
        partValuationLoadedSite = site;
      }

      populateMasterEquipmentDatalist();
      calculateSkhqPendingList();

      const now = new Date();
      const timeStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth()+1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WIB`;

      if (masterStockData.length === 0 && oldCoreRegisterData.length === 0) {
        setSyncStatus(`Database Ready • No Transaction Data at Site ${site}`);
      } else {
        setSyncStatus(`Database Connected: ${timeStr}`);
      }
    } else {
      throw new Error(json.message || 'Failed to load database records.');
    }
  } catch (err) {
    console.warn('Backend connection error:', err);
    setSyncStatus('Offline Mode / Connection Lost');
  }

  // Pulihkan posisi part yang dipilih jika sedang me-refresh data, atau kosongkan jika awal masuk
  if (selectedCleanPn) {
    currentPartIndex = masterStockData.findIndex(p => (p.cleanPn || p.partNumber) === selectedCleanPn);
  } else {
    currentPartIndex = -1;
  }

  initPartCombobox();

  if (currentPartIndex >= 0 && masterStockData[currentPartIndex]) {
    const cur = masterStockData[currentPartIndex];
    const inp = document.getElementById('partComboboxInput');
    if (inp) {
      inp.value = `${cur.cleanPn || cur.partNumber} - ${cur.partDescription}`;
    }
    updateClearButtonVisibility();
  }

  initSkhqCombobox();
  renderStockCard();
  renderOldCoreTable();
  updateOldCoreCounters();
}

async function refreshCurrentSiteData() {
  const icon = document.getElementById('refreshIcon');
  if (icon) icon.classList.add('fa-spin');
  await fetchSiteData(currentSite, true);
  if (icon) icon.classList.remove('fa-spin');
  showToast(`Site ${currentSite} data refreshed!`, 'success');
}

function setSyncStatus(txt) {
  const syncElem = document.getElementById('syncTimestamp');
  if (syncElem) syncElem.textContent = txt;
}

function populateMasterEquipmentDatalist() {
  const datalist = document.getElementById('masterEquipmentDatalist');
  if (!datalist) return;
  datalist.innerHTML = '';

  masterEquipmentList.forEach(eq => {
    const opt = document.createElement('option');
    opt.value = eq.unitId;
    opt.textContent = `${eq.unitId} - ${eq.model} (${eq.jenis})`;
    datalist.appendChild(opt);
  });
}

/**
 * Filter Cerdas Deteksi Barang Habis Pakai (Consumables / Non-Core Exclusion)
 * Mengabaikan baut, cairan, hose, filter, fitting, dan scrap aus dari Outstanding SKHQ Cores
 */
function isConsumableOrNonCore(partNumber, description, uom) {
  const desc = String(description || '').toUpperCase();
  const pn = String(partNumber || '').toUpperCase().trim();
  const uomUp = String(uom || '').toUpperCase().trim();

  // 1. Cek Part Number yang Diawali Kode Pelumas / Kimia / Gas / Cat
  if (/^(OIL-|LUB-|GREASE-|FLUID-|CHEM-|GAS-|PAINT-|BAT-)/.test(pn)) {
    return true;
  }

  // 2. Cek Satuan Curah / Cairan / Panjang / Tabung (Bulk, Fluid, Gas & Roll UOM)
  const fluidBulkUoms = ['LTR', 'LITER', 'MTR', 'METER', 'DRUM', 'PAIL', 'CAN', 'BTL', 'KG', 'ROLL', 'TUBE', 'CYL', 'TBNG', 'BKS', 'SAK'];
  if (fluidBulkUoms.includes(uomUp)) return true;

  // 3. Pengecekan Khusus Pelumas & Minyak (Oil & Lubricants Watertight Check)
  if (/\b(OIL|PELUMAS|LUBRICANT|LUBRICATION|FLUID|GREASE|DIESEL|SOLAR|COOLANT)\b/.test(desc) ||
      /\b(DTE|MOBIL|SHELL|MEDITRAN|TELLUS|ROTELLA|RIMULA|DELVAC|CALTEX|CASTROL|ATF)\b/.test(desc)) {
    
    // Pengecualian Komponen Fisik Mesin yang Mengandung Kata "OIL"
    const isPhysicalOilComponent = /\b(OIL PUMP|PUMP,? OIL|OIL COOLER|COOLER,? OIL|OIL PAN|OIL TANK|OIL LEVEL SENSOR|OIL PRESSURE SENSOR|OIL SWITCH)\b/.test(desc);
    
    if (!isPhysicalOilComponent) {
      return true;
    }
  }

  // 4. Pengecekan Khusus Valve Core (Tanpa Mengabaikan Control/Relief/Solenoid Valve)
  if (/\b(VALVE CORE|CORE VALVE|PENTIL)\b/.test(desc)) {
    return true;
  }

  // 5. Pola Lengkap Barang Habis Pakai, Material Bengkel, Cat, Gas, & Perlengkapan Aus
  const consumablePatterns = [
    // Fastener & Hardware
    /\bBOLT\b/, /\bNUT\b/, /\bWASHER\b/, /\bSCREW\b/, /\bSTUD\b/, /\bCOTTER\b/, /\bPIN LOCK\b/,
    /\bPAKU\b/, /\bNAIL\b/, /\bCABLE TIE(S)?\b/, /\bTIE WRAP\b/,
    
    // Plumbing, Selang, Fitting
    /\bHOSE\b/, /\bFITTING\b/, /\bADAPTOR\b/, /\bADAPTER\b/, /\bNIPPLE\b/, /\bCLAMP\b/, /\bFLANGE\b/, /\bELBOW\b/, /\bCOUPLING\b/,
    
    // GET (Ground Engaging Tools)
    /\bTOOTH\b/, /\bCUTTING EDGE\b/, /\bEND BIT\b/, /\bSIDE CUTTER\b/,
    
    // Filter & Elemen
    /\bFILTER\b/, /\bELEMENT\b/, /\bCARTRIDGE\b/, /\bSTRAINER\b/,
    
    // Elektrikal & Wiring Consumables
    /\bFUSE\b/, /\bRELAY\b/, /\bBULB\b/, /\bBOHLAM\b/, /\bLAMP\b/, /\bWIRING TAPE\b/,
    /\b(TAPE ELECTRIC|ELECTRICAL TAPE|ISOLASI|LAKBAN|DUCT TAPE|MASKING TAPE)\b/,
    /\b(SCUN CABLE|SKUN CABLE|SKUN|SCUN|CABLE LUG|TERMINAL LUG)\b/,
    /\b(TIMAH SOLDER|TIMAH|SOLDER WIRE)\b/,
    /\b(SELONGSONG|HEAT SHRINK|SHRINK TUBE|LOOM|CONDUIT)\b/,
    /\b(BATTERY|BATERAI|ACCU|AKI)\b/,
    
    // Seal, Karet, Belt & Wiper
    /\bO-RING\b/, /\bSEAL\b/, /\bGASKET\b/, /\bPACKING\b/,
    /\b(V-BELT|V BELT|FAN BELT|TIMING BELT|BELT)\b/, /\bWIPER BLADE\b/,
    
    // Ban & Roda
    /\b(TYRE|TIRE|BAN LUAR|BAN DALAM|FLAP TYRE)\b/,
    
    // Cat, Dempul, Thinner & Perlengkapan Pengecatan
    /\b(CAT|PAINT|SPRAY PAINT|PYLOX|DANAGLOSS|TOP COLOR|SUPER BLACK STEEL GLOSS)\b/,
    /\b(THINNER|TINER)\b/,
    /\b(DEMPUL|PUTTY|BODY FILLER)\b/,
    /\b(EPOXY|EPOKSI)\b/,
    /\b(KUAS|PAINT BRUSH|ROLLER CAT)\b/,
    
    // Lem, Perekat & Silicone Sealant
    /\b(ALTECO|LEM|GLUE|THREE BOND|THREEBOND|SILICONE|SILIKON|SEALANT|LOCTITE)\b/,
    
    // Abrasif, Gerinda & Sikat Pembersih
    /\b(AMPLAS|SANDPAPER|ABRASIVE)\b/,
    /\b(GRIND DISC|GRINDING DISC|CUTTING DISC|BATU GERINDA|MATA GERINDA)\b/,
    /\b(CUP BRUSH|WIRE BRUSH|SIKAT MANGKOK|SIKAT KAWAT)\b/,
    
    // Bahan Kimia, Cairan Pembersih & Aki
    /\b(AIR ZUUR|ZUUR|AIR AKI|ELECTROLYTE)\b/,
    /\b(SABUN|SOAP|DETERGENT|DISHWASH|SUNLIGHT|RINSO)\b/,
    /\b(BRAKE FLUID|DEGREASER|CLEANER|MAJUN|RAGS)\b/,
    
    // Pengelasan & Gas Industri
    /\b(WELDING|ELECTRODE|ELEKTRODA|KAWAT LAS)\b/,
    /\b(GAS ACETYLENE|ACETYLENE|ASETILEN|KARBIT|OXYGEN GAS|ARGON)\b/,
    
    // Material Logam Mentah & Pembungkus
    /\b(BESI|STEEL BAR|HOLLOW PIPE|PLAT BESI|BESI SIKU)\b/,
    /\b(PLASTIK|PLASTIC|KANTONG PLASTIK|STRETCH FILM)\b/
  ];

  for (const pattern of consumablePatterns) {
    if (pattern.test(desc)) {
      // Proteksi Komponen Utama / Rakitan Penting
      if (/\b(PUMP|MOTOR|CYLINDER|TURBO|INJECTOR|ALTERNATOR|STARTER|TRANSMISSION|DIFFERENTIAL|TORQUE CONVERTER)\b/.test(desc)) {
        if (/\b(GASKET|SEAL|O-RING|BOLT|WASHER|PACKING|CLAMP|HOSE|FITTING|CAT|PAINT|LEM)\b/.test(desc)) {
          return true;
        }
        return false;
      }
      return true;
    }
  }

  return false;
}

function calculateSkhqPendingList() {
  const receivedQtyMap = new Map();
  oldCoreRegisterData.forEach(c => {
    const k = `${c.sjSkhq}_${c.cleanPn}`.toUpperCase();
    receivedQtyMap.set(k, (receivedQtyMap.get(k) || 0) + (parseFloat(c.qty) || 1));
  });

  skhqPendingList = [];

  masterStockData.forEach(p => {
    (p.history || []).forEach(h => {
      if (h.inQty > 0 && (h.docNo.includes('SPB') || h.docNo.includes('SKHQ') || h.docNo.includes('SJ'))) {
        const key = `${h.docNo}_${p.cleanPn}`.toUpperCase();

        if (isConsumableOrNonCore(p.cleanPn, p.partDescription, p.uom)) {
          return;
        }

        const alreadyReceived = receivedQtyMap.get(key) || 0;
        const remainingQuota = Math.max(0, h.inQty - alreadyReceived);

        if (remainingQuota > 0) {
          skhqPendingList.push({
            sjSkhq: h.docNo,
            date: h.date,
            partNumber: p.cleanPn,
            partDescription: p.partDescription,
            unitAssigned: (h.unit && !h.unit.toUpperCase().startsWith('WAREHOUSE') && h.unit !== '-') ? h.unit : '',
            qtyIncoming: h.inQty,
            remainingQuota: remainingQuota
          });
        }
      }
    });
  });
}

/**
 * ============================================================================
 * 3. RENDER ACTIVE STOCK CARD (WITH DIRECTION BADGES & 15-ROW LIMIT)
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

  if (currentPartIndex === -1 || !masterStockData || masterStockData.length === 0) {
    if (pnElem) pnElem.textContent = '[SELECT PART NUMBER]';
    if (descElem) descElem.textContent = 'Type in search box or click dropdown above to open active stock card.';
    if (binElem) binElem.textContent = '--';
    if (balElem) balElem.textContent = '0';
    if (unitElem) unitElem.textContent = 'PC';
    if (begElem) begElem.textContent = '0';
    if (inElem) inElem.textContent = '0';
    if (outElem) outElem.textContent = '0';
    if (inp) inp.value = '';
    if (noticeElem) noticeElem.textContent = '*Please select an item above to display mutation history.';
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

  const crossNameElem = document.getElementById('crossSiteName');
  const crossQtyElem = document.getElementById('crossSiteQty');
  const crossBinElem = document.getElementById('crossSiteBin');
  if (item.otherSiteStock) {
    if (crossNameElem) crossNameElem.textContent = `Site ${item.otherSiteStock.site}`;
    if (crossQtyElem) crossQtyElem.textContent = item.otherSiteStock.qty;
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
    let history = (item.history || []).slice();

    if (history.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-slate-400 italic">No mutation records found for this part in database.</td></tr>`;
      if (noticeElem) noticeElem.textContent = '*No transaction history recorded yet.';
      return;
    }

    history.sort((a, b) => new Date(b.date) - new Date(a.date));
    const displayHistory = history.slice(0, 15);

    if (noticeElem) {
      if (history.length > 15) {
        noticeElem.textContent = `*Displaying 15 latest mutation transactions (out of ${history.length} total entries in database).`;
      } else {
        noticeElem.textContent = `*Displaying all ${history.length} latest mutation transactions.`;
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
        : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 border border-slate-300 font-mono font-bold text-xs">${row.unit || '-'}</span>`;

      // Mechanic: Asal SKHQ/Vendor untuk IN, Nama Mekanik untuk OUT
      const isIncomingRow = (row.inQty || 0) > 0;
      const mechanicBadgeHtml = isIncomingRow
        ? `<span class="text-xs font-semibold text-slate-700 truncate block max-w-[160px] mx-auto" title="${row.mechanic || '-'}"><i class="fa-solid fa-truck text-[10px] text-amber-600 mr-1"></i>${row.mechanic || '-'}</span>`
        : `<span class="text-xs font-bold text-slate-800">${row.mechanic || '-'}</span>`;

      tr.innerHTML = `
        <td class="py-3 px-3 border-r border-amber-200 text-center font-mono font-bold text-slate-500">${idx + 1}</td>
        <td class="py-3 px-3 border-r border-amber-200 font-mono text-xs sm:text-sm font-semibold whitespace-nowrap">${formatDateIndo(row.date)}</td>
        <td class="py-3 px-3 border-r border-amber-200 font-mono text-xs sm:text-sm font-bold text-slate-900">${row.docNo}</td>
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
 * 4. ACTIVE STOCK CARD COMBOBOX (KEYBOARD & TOUCH)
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
    inp.value = `${cur.cleanPn || cur.partNumber} - ${cur.partDescription}`;
  }
  updateClearButtonVisibility();
  closePartComboboxDropdown();
  renderStockCard();
}

/**
 * ============================================================================
 * 5. REGISTER OLD CORE & OPERASIONAL TAB
 * ============================================================================
 */
function switchAppTab(tab) {
  // Pengaman: Cegah role VIEWER beralih ke Old Core atau Executive Report
  const roleUpper = String(currentUser?.role || '').toUpperCase().trim();
  const isViewer = roleUpper === 'VIEWER' || roleUpper.includes('VIEWER');
  const isStrictSuperadmin = roleUpper === 'SUPERADMIN' || roleUpper.includes('SUPERADMIN');

  if (isViewer && tab !== 'new-part') {
    showToast('Access restricted for Viewer role.', 'warning');
    return;
  }

  if (tab === 'executive-report' && !isStrictSuperadmin) {
    showToast('Executive Report is restricted exclusively to SUPERADMIN.', 'warning');
    return;
  }

  activeTab = tab;
  const vNew = document.getElementById('viewNewPart');
  const vCore = document.getElementById('viewOldCore');
  const vExec = document.getElementById('viewExecutiveReport');
  const bNew = document.getElementById('tabBtnNewPart');
  const bCore = document.getElementById('tabBtnOldCore');
  const bExec = document.getElementById('tabBtnExecutiveReport');

  const inactiveTabClass = "flex-1 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-transparent bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white";

  if (tab === 'new-part') {
    if (vNew) vNew.classList.remove('hidden');
    if (vCore) vCore.classList.add('hidden');
    if (vExec) vExec.classList.add('hidden');
    if (bNew) bNew.className = "flex-1 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-amber-300 bg-[#FFFDF2] text-slate-900 shadow";
    if (bCore) bCore.className = inactiveTabClass;
    if (bExec) bExec.className = inactiveTabClass;
    renderStockCard();
  } else if (tab === 'old-core') {
    if (vNew) vNew.classList.add('hidden');
    if (vCore) vCore.classList.remove('hidden');
    if (vExec) vExec.classList.add('hidden');
    if (bNew) bNew.className = inactiveTabClass;
    if (bCore) bCore.className = "flex-1 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-orange-400 bg-[#FFF8F0] text-orange-950 shadow";
    if (bExec) bExec.className = inactiveTabClass;
    renderOldCoreTable();
  } else if (tab === 'executive-report') {
    if (vNew) vNew.classList.add('hidden');
    if (vCore) vCore.classList.add('hidden');
    if (vExec) vExec.classList.remove('hidden');
    if (bNew) bNew.className = inactiveTabClass;
    if (bCore) bCore.className = inactiveTabClass;
    if (bExec) bExec.className = "flex-1 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-amber-400 bg-slate-950 text-amber-300 shadow";
    initExecutiveReportDefaults();
    loadExecutiveReportData();
  }
}

function renderOldCoreTable() {
  const tbody = document.getElementById('oldCoreTableBody');
  const mobileList = document.getElementById('oldCoreMobileCardList');
  const filterElem = document.getElementById('filterOldCoreStatus');
  const filter = filterElem ? filterElem.value : 'ALL';

  let list = oldCoreRegisterData;
  if (filter === 'PENDING') list = list.filter(x => x.status === 'PENDING');
  else if (filter === 'SENT') list = list.filter(x => x.status === 'SENT');

  // Mobile View
  if (mobileList) {
    mobileList.innerHTML = '';
    if (list.length === 0) {
      mobileList.innerHTML = `<div class="text-center py-8 text-slate-500 italic text-xs">No old core records found</div>`;
    } else {
      list.forEach(row => {
        const isPending = row.status === 'PENDING';
        const card = document.createElement('div');
        card.className = "bg-white p-4 rounded-3xl border-2 border-orange-200 shadow-sm space-y-3 text-slate-900";
        card.innerHTML = `
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-mono text-xs font-black">UNIT ${row.unitId}</span>
                <span class="font-mono text-xs font-bold text-orange-950 bg-amber-100 px-2 py-0.5 rounded-lg border border-amber-300">Ex ${row.sjSkhq}</span>
              </div>
              <div class="font-mono font-black text-base text-slate-950 mt-1">${row.cleanPn || row.partNumber}</div>
              <div class="text-xs sm:text-sm font-bold text-slate-700 leading-snug">${row.partDescription}</div>
              <div class="text-xs text-slate-500 font-medium mt-1"><i class="fa-solid fa-wrench text-orange-500 mr-1"></i>${row.condition}</div>
            </div>
            ${row.photoUrl ? `
              <img src="${row.photoUrl}" onclick="previewItemPhoto('${row.id}')" class="w-16 h-16 object-cover rounded-2xl border-2 border-slate-300 shadow-sm shrink-0 cursor-pointer hover:scale-105 transition-transform" title="Tap to zoom">
            ` : `
              <div class="w-16 h-16 rounded-2xl bg-slate-100 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-[10px] text-slate-400 font-bold shrink-0">
                <i class="fa-solid fa-camera text-base mb-0.5"></i>
                <span>No Photo</span>
              </div>
            `}
          </div>
          <div class="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
            <span class="font-bold ${isPending ? 'text-amber-800' : 'text-blue-800'}">
              ${isPending ? 'On ' + currentSite + ' Pallet (Bin: ' + row.binLoc + ')' : 'Dispatched SKHQ (' + row.sjSiteNumber + ')'}
            </span>
            <div>
              ${isPending ? `
                <button onclick="openSendToSkhqModal('${row.id}')" class="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white font-black rounded-xl text-xs shadow-tactile-blue transition-all flex items-center gap-1.5">
                  <i class="fa-solid fa-truck-ramp-box"></i> Dispatch (SPB)
                </button>
              ` : `
                <button onclick="openPrintManifestModalForSj('${row.sjSiteNumber}')" class="px-3 py-1.5 bg-blue-50 text-blue-900 font-mono font-black rounded-xl border border-blue-300 text-xs">
                  <i class="fa-solid fa-print mr-1"></i> ${row.sjSiteNumber}
                </button>
              `}
            </div>
          </div>
        `;
        mobileList.appendChild(card);
      });
    }
  }

  // Desktop Table View
  if (tbody) {
    tbody.innerHTML = '';
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-slate-400 italic">No old core records found</td></tr>`;
      return;
    }

    list.forEach((row, idx) => {
      const isPending = row.status === 'PENDING';
      const tr = document.createElement('tr');
      tr.className = (idx % 2 === 0 ? 'bg-white' : 'bg-orange-50/40') + ' hover:bg-orange-100/60 transition-colors border-b border-orange-200';
      tr.innerHTML = `
        <td class="py-3 px-3 text-center font-mono font-bold text-slate-500 border-r border-orange-200">${idx + 1}</td>
        <td class="py-3 px-3 font-mono text-xs whitespace-nowrap border-r border-orange-200">${formatDateIndo(row.date)}</td>
        <td class="py-3 px-3 font-mono font-black text-slate-950 border-r border-orange-200">${row.cleanPn || row.partNumber}</td>
        <td class="py-3 px-3 font-semibold text-slate-800 border-r border-orange-200">
          <div>${row.partDescription}</div>
          <div class="text-[11px] text-slate-500 mt-0.5"><i class="fa-solid fa-wrench text-orange-500 mr-1"></i>${row.condition}</div>
        </td>
        <td class="py-3 px-3 text-center font-mono font-black border-r border-orange-200"><span class="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-900">${row.unitId}</span></td>
        <td class="py-3 px-3 font-mono text-xs text-orange-950 border-r border-orange-200">${row.sjSkhq}</td>
        <td class="py-3 px-3 text-xs border-r border-orange-200">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold ${isPending ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-blue-100 text-blue-900 border border-blue-300'}">
            <span class="w-2 h-2 rounded-full ${isPending ? 'bg-amber-500' : 'bg-blue-600'}"></span>
            <span>${isPending ? 'On Pallet ' + currentSite : 'Dispatched SKHQ'}</span>
          </span>
          <div class="text-[11px] font-mono font-bold text-slate-600 mt-1">Bin: ${row.binLoc}</div>
        </td>
        <td class="py-3 px-3 text-center">
          ${isPending ? `
            <button onclick="openSendToSkhqModal('${row.id}')" class="px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded-xl text-xs shadow-tactile-blue flex items-center justify-center gap-1 mx-auto">
              <i class="fa-solid fa-truck-ramp-box"></i> Dispatch (SPB)
            </button>
          ` : `
            <button onclick="openPrintManifestModalForSj('${row.sjSiteNumber}')" class="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 font-mono font-bold rounded-xl text-xs border border-blue-300">
              <i class="fa-solid fa-print mr-1"></i> ${row.sjSiteNumber}
            </button>
          `}
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  updateOldCoreCounters();
}

function updateOldCoreCounters() {
  const pending = oldCoreRegisterData.filter(x => x.status === 'PENDING').length;
  const sent = oldCoreRegisterData.filter(x => x.status === 'SENT').length;
  const due = skhqPendingList.length;

  const b = document.getElementById('oldCoreCountBadge');
  if (b) b.textContent = `${pending}`;

  const pE = document.getElementById('summaryCorePending');
  if (pE) pE.textContent = `${pending} Unit`;

  const sE = document.getElementById('summaryCoreSent');
  if (sE) sE.textContent = `${sent} Unit`;

  const dE = document.getElementById('summaryCoreDue');
  if (dE) dE.textContent = `${due} Item`;
}

/**
 * ============================================================================
 * 5.1 EXPORT OLD CORE TO CSV (PERIODE BULAN & FILTER STATUS)
 * ============================================================================
 */
function openExportOldCoreModal() {
  const modal = document.getElementById('exportOldCoreModal');
  const monthInput = document.getElementById('exportCoreMonthInput');
  const allCheckbox = document.getElementById('exportAllPeriodsCheckbox');
  const statusSelect = document.getElementById('exportCoreStatusSelect');

  if (!modal) return;

  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  
  if (monthInput) {
    monthInput.value = currentMonthStr;
    monthInput.disabled = false;
  }
  if (allCheckbox) allCheckbox.checked = false;
  if (statusSelect) statusSelect.value = 'ALL';

  modal.classList.remove('hidden');
}

function closeExportOldCoreModal() {
  const modal = document.getElementById('exportOldCoreModal');
  if (modal) modal.classList.add('hidden');
}

function toggleExportAllPeriods(isChecked) {
  const monthInput = document.getElementById('exportCoreMonthInput');
  if (monthInput) {
    monthInput.disabled = isChecked;
  }
}

function executeOldCoreCsvExport() {
  const allCheckbox = document.getElementById('exportAllPeriodsCheckbox');
  const monthInput = document.getElementById('exportCoreMonthInput');
  const statusSelect = document.getElementById('exportCoreStatusSelect');

  const isAllPeriod = allCheckbox ? allCheckbox.checked : false;
  const selectedPeriod = monthInput ? monthInput.value.trim() : '';
  const selectedStatus = statusSelect ? statusSelect.value : 'ALL';

  if (!isAllPeriod && !selectedPeriod) {
    showToast('Please select Month and Year period!', 'warning');
    return;
  }

  let filtered = oldCoreRegisterData.filter(item => {
    if (selectedStatus === 'PENDING' && item.status !== 'PENDING') return false;
    if (selectedStatus === 'SENT' && item.status !== 'SENT') return false;

    if (!isAllPeriod) {
      const itemDateStr = String(item.date || '').trim();
      if (!itemDateStr.startsWith(selectedPeriod)) {
        return false;
      }
    }
    return true;
  });

  if (filtered.length === 0) {
    showToast(`No Old Core records found for selected filter!`, 'warning');
    return;
  }

  const headers = [
    'Site',
    'ID Core',
    'Receipt Date',
    'Unit ID',
    'Part Number',
    'Part Description',
    'Origin SKHQ SPB',
    'Quantity',
    'Pallet / Bin Loc',
    'Condition / Remarks',
    'Status',
    'Site SPB Number',
    'Dispatch Date'
  ];

  const delimiter = ';';
  const escapeCsv = (val) => {
    if (val === null || val === undefined) return '""';
    const s = String(val).replace(/"/g, '""').replace(/[\r\n]+/g, ' ');
    return `"${s}"`;
  };

  const csvRows = [];
  csvRows.push('sep=;');
  csvRows.push(headers.map(h => escapeCsv(h)).join(delimiter));

  filtered.forEach(item => {
    const row = [
      currentSite,
      item.id || '',
      item.date || '',
      item.unitId || '',
      item.cleanPn || item.partNumber || '',
      item.partDescription || item.desc || '',
      item.sjSkhq || '',
      item.qty || 1,
      item.binLoc || '',
      item.condition || '',
      item.status || '',
      item.sjSiteNumber || '',
      item.dateSent || ''
    ];
    csvRows.push(row.map(cell => escapeCsv(cell)).join(delimiter));
  });

  const csvContent = '\uFEFF' + csvRows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const periodTag = isAllPeriod ? 'ALL' : selectedPeriod;
  const filename = `OldCore_Report_${currentSite}_${periodTag}_${selectedStatus}.csv`;

  const downloadLink = document.createElement('a');
  downloadLink.href = url;
  downloadLink.setAttribute('download', filename);
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
  URL.revokeObjectURL(url);

  closeExportOldCoreModal();
  showToast(`CSV file "${filename}" (${filtered.length} rows) downloaded successfully!`, 'success');
}

/**
 * ============================================================================
 * 6. ORIGIN SKHQ SPB COMBOBOX & AUTO-NAVIGATION
 * ============================================================================
 */
function initSkhqCombobox() {
  filterSkhqCombobox('');
}

function clearSkhqComboboxInput() {
  const inp = document.getElementById('skhqComboboxInput');
  if (inp) {
    inp.value = '';
    inp.focus();
  }
  const btn = document.getElementById('clearSkhqComboboxBtn');
  if (btn) btn.classList.add('hidden');
  selectedSkhqValue = '';
  currentMaxCoreQuota = null;

  const pInp = document.getElementById('inputCorePart');
  const dInp = document.getElementById('inputCoreDesc');
  const uInp = document.getElementById('inputCoreUnit');
  const qInp = document.getElementById('inputCoreQty');
  const qHint = document.getElementById('coreQtyMaxHint');

  if (pInp) pInp.value = '';
  if (dInp) dInp.value = '';
  if (uInp) {
    uInp.value = '';
    updateClearUnitButtonVisibility();
  }
  if (qInp) {
    qInp.value = 1;
    qInp.removeAttribute('max');
  }
  if (qHint) qHint.textContent = '';

  filterSkhqCombobox('');
  openSkhqComboboxDropdown();
}

function updateClearSkhqButtonVisibility() {
  const inp = document.getElementById('skhqComboboxInput');
  const btn = document.getElementById('clearSkhqComboboxBtn');
  if (!inp || !btn) return;
  if (inp.value && inp.value.trim().length > 0) {
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

function toggleSkhqComboboxDropdown() {
  const drop = document.getElementById('skhqComboboxDropdown');
  if (!drop) return;
  if (drop.classList.contains('hidden')) openSkhqComboboxDropdown();
  else closeSkhqComboboxDropdown();
}

function openSkhqComboboxDropdown() {
  const drop = document.getElementById('skhqComboboxDropdown');
  const arrow = document.getElementById('skhqComboboxArrow');
  if (!drop) return;
  filterSkhqCombobox(document.getElementById('skhqComboboxInput').value);
  drop.classList.remove('hidden');
  if (arrow) arrow.style.transform = 'rotate(180deg)';
}

function closeSkhqComboboxDropdown() {
  const drop = document.getElementById('skhqComboboxDropdown');
  const arrow = document.getElementById('skhqComboboxArrow');
  if (!drop) return;
  drop.classList.add('hidden');
  if (arrow) arrow.style.transform = 'rotate(0deg)';
}

function handleSkhqComboboxInput(val) {
  updateClearSkhqButtonVisibility();
  openSkhqComboboxDropdown();
  filterSkhqCombobox(val);
  selectedSkhqValue = val;
}

function filterSkhqCombobox(query) {
  const q = (query || '').toLowerCase().trim();
  const drop = document.getElementById('skhqComboboxDropdown');
  if (!drop) return;

  filteredSkhqList = skhqPendingList.filter(item => {
    if (!q) return true;
    return item.sjSkhq.toLowerCase().includes(q) ||
           item.partDescription.toLowerCase().includes(q) ||
           item.partNumber.toLowerCase().includes(q);
  });

  drop.innerHTML = '';
  skhqComboboxIndex = -1;

  if (filteredSkhqList.length > 0) {
    filteredSkhqList.forEach((item, idx) => {
      const div = document.createElement('div');
      div.id = `skhq-combo-opt-${idx}`;
      div.className = "px-4 py-3 hover:bg-orange-100 cursor-pointer flex items-center justify-between text-left border-b border-orange-100 last:border-none";
      div.onclick = () => selectSkhqFromCombobox(item);
      div.innerHTML = `
        <div>
          <div class="flex items-center gap-2">
            <span class="font-mono font-black text-xs sm:text-sm text-orange-950 bg-orange-200 px-2 py-0.5 rounded">${item.sjSkhq}</span>
            <span class="text-xs font-bold text-slate-700">Unit: ${item.unitAssigned || '-'}</span>
          </div>
          <div class="text-xs sm:text-sm font-bold text-slate-900 mt-1">${item.partDescription}</div>
          <div class="text-xs font-mono text-slate-600">${item.partNumber}</div>
        </div>
        <span class="text-xs font-bold text-orange-700 bg-orange-50 px-3 py-1.5 rounded-xl border border-orange-200">SELECT</span>
      `;
      drop.appendChild(div);
    });
  }

  const man = document.createElement('div');
  man.className = "px-4 py-2.5 bg-orange-50 hover:bg-orange-100 cursor-pointer text-xs sm:text-sm font-bold text-orange-900 border-t border-orange-200 flex items-center justify-between";
  man.onclick = () => selectManualSkhqEntry(q || 'SPB-MANUAL');
  man.innerHTML = `<span>Use Custom Input: <strong>"${(q || 'SPB-MANUAL').toUpperCase()}"</strong></span>`;
  drop.appendChild(man);
}

function handleSkhqComboboxKeydown(e) {
  const drop = document.getElementById('skhqComboboxDropdown');
  const isVisible = drop && !drop.classList.contains('hidden');

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (!isVisible) {
      openSkhqComboboxDropdown();
      return;
    }
    if (filteredSkhqList.length > 0) {
      skhqComboboxIndex = (skhqComboboxIndex + 1) % filteredSkhqList.length;
      highlightComboboxOption('skhq-combo-opt', skhqComboboxIndex, filteredSkhqList.length, 'combobox-item-active-orange');
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (!isVisible) return;
    if (filteredSkhqList.length > 0) {
      skhqComboboxIndex = (skhqComboboxIndex - 1 + filteredSkhqList.length) % filteredSkhqList.length;
      highlightComboboxOption('skhq-combo-opt', skhqComboboxIndex, filteredSkhqList.length, 'combobox-item-active-orange');
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (isVisible && skhqComboboxIndex >= 0 && skhqComboboxIndex < filteredSkhqList.length) {
      selectSkhqFromCombobox(filteredSkhqList[skhqComboboxIndex]);
    } else if (isVisible && filteredSkhqList.length > 0) {
      selectSkhqFromCombobox(filteredSkhqList[0]);
    } else {
      const val = document.getElementById('skhqComboboxInput').value.trim();
      selectManualSkhqEntry(val || 'SPB-MANUAL');
    }
  } else if (e.key === 'Escape') {
    closeSkhqComboboxDropdown();
  }
}

function highlightComboboxOption(prefix, activeIdx, total, activeClass) {
  for (let i = 0; i < total; i++) {
    const el = document.getElementById(`${prefix}-${i}`);
    if (!el) continue;
    if (i === activeIdx) {
      el.classList.add(activeClass);
      el.scrollIntoView({ block: 'nearest' });
    } else {
      el.classList.remove(activeClass);
    }
  }
}

function selectSkhqFromCombobox(item) {
  selectedSkhqValue = item.sjSkhq;
  const inp = document.getElementById('skhqComboboxInput');
  if (inp) inp.value = `${item.sjSkhq} - ${item.partDescription}`;

  const pInp = document.getElementById('inputCorePart');
  const dInp = document.getElementById('inputCoreDesc');
  const uInp = document.getElementById('inputCoreUnit');
  const dtInp = document.getElementById('inputCoreDate');
  const qInp = document.getElementById('inputCoreQty');
  const qHint = document.getElementById('coreQtyMaxHint');

  if (pInp) pInp.value = item.partNumber;
  if (dInp) dInp.value = item.partDescription;
  if (uInp) {
    if (item.unitAssigned && !item.unitAssigned.toUpperCase().startsWith('WAREHOUSE')) {
      uInp.value = item.unitAssigned;
    } else {
      uInp.value = '';
    }
    updateClearUnitButtonVisibility();
  }

  currentMaxCoreQuota = item.remainingQuota !== undefined ? item.remainingQuota : (item.qtyIncoming || 1);

  if (qInp) {
    qInp.max = currentMaxCoreQuota;
    if (parseInt(qInp.value) > currentMaxCoreQuota || parseInt(qInp.value) < 1) {
      qInp.value = 1;
    }
  }

  if (qHint) {
    qHint.textContent = `(Max Allowed: ${currentMaxCoreQuota} PC from SPB)`;
    qHint.className = "text-[11px] font-bold text-emerald-600";
  }

  updateClearSkhqButtonVisibility();
  closeSkhqComboboxDropdown();

  if (dtInp) setTimeout(() => dtInp.focus(), 60);
}

function selectManualSkhqEntry(val) {
  selectedSkhqValue = (val || 'SPB-MANUAL').toUpperCase();
  currentMaxCoreQuota = null;

  const inp = document.getElementById('skhqComboboxInput');
  if (inp) inp.value = `[MANUAL] ${selectedSkhqValue}`;

  const qInp = document.getElementById('inputCoreQty');
  const qHint = document.getElementById('coreQtyMaxHint');
  if (qInp) qInp.removeAttribute('max');
  if (qHint) {
    qHint.textContent = '(Custom / Manual Mode)';
    qHint.className = "text-[11px] font-bold text-slate-500";
  }

  updateClearSkhqButtonVisibility();
  closeSkhqComboboxDropdown();

  const dtInp = document.getElementById('inputCoreDate');
  if (dtInp) setTimeout(() => dtInp.focus(), 60);
}

function setupEnterToNextFieldNavigation() {
  const dtInp = document.getElementById('inputCoreDate');
  const uInp = document.getElementById('inputCoreUnit');
  const qInp = document.getElementById('inputCoreQty');

  if (dtInp) {
    dtInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (uInp) {
          uInp.focus();
          openUnitComboboxDropdown();
        }
      }
    });
  }

  if (qInp) {
    qInp.addEventListener('input', () => {
      const val = parseInt(qInp.value);
      if (currentMaxCoreQuota !== null && val > currentMaxCoreQuota) {
        qInp.value = currentMaxCoreQuota;
        showToast(`Quantity cannot exceed SKHQ supply limit (Max: ${currentMaxCoreQuota} PC)!`, 'warning');
      }
    });
  }
}

/**
 * ============================================================================
 * 6.1 REMOVED FROM UNIT ID COMBOBOX (MASTER EQUIPMENT & CUSTOM FALLBACK)
 * ============================================================================
 */
function initUnitCombobox() {
  const inp = document.getElementById('inputCoreUnit');
  if (inp) inp.value = '';
  updateClearUnitButtonVisibility();
  filterUnitCombobox('');
}

function clearUnitComboboxInput() {
  const inp = document.getElementById('inputCoreUnit');
  if (inp) {
    inp.value = '';
    inp.focus();
  }
  updateClearUnitButtonVisibility();
  filterUnitCombobox('');
  openUnitComboboxDropdown();
}

function updateClearUnitButtonVisibility() {
  const inp = document.getElementById('inputCoreUnit');
  const btn = document.getElementById('clearUnitComboboxBtn');
  if (!inp || !btn) return;
  if (inp.value && inp.value.trim().length > 0) {
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

function toggleUnitComboboxDropdown() {
  const drop = document.getElementById('unitComboboxDropdown');
  if (!drop) return;
  if (drop.classList.contains('hidden')) openUnitComboboxDropdown();
  else closeUnitComboboxDropdown();
}

function openUnitComboboxDropdown() {
  const drop = document.getElementById('unitComboboxDropdown');
  const arrow = document.getElementById('unitComboboxArrow');
  if (!drop) return;
  filterUnitCombobox(document.getElementById('inputCoreUnit').value);
  drop.classList.remove('hidden');
  if (arrow) arrow.style.transform = 'rotate(180deg)';
}

function closeUnitComboboxDropdown() {
  const drop = document.getElementById('unitComboboxDropdown');
  const arrow = document.getElementById('unitComboboxArrow');
  if (!drop) return;
  drop.classList.add('hidden');
  if (arrow) arrow.style.transform = 'rotate(0deg)';
}

function handleUnitComboboxInput(val) {
  updateClearUnitButtonVisibility();
  openUnitComboboxDropdown();
  filterUnitCombobox(val);
}

function filterUnitCombobox(query) {
  const q = (query || '').toLowerCase().trim();
  const drop = document.getElementById('unitComboboxDropdown');
  if (!drop) return;

  drop.innerHTML = '';
  unitComboboxIndex = -1;

  filteredUnitList = masterEquipmentList.filter(eq => {
    if (!q) return true;
    return eq.unitId.toLowerCase().includes(q) ||
           (eq.model || '').toLowerCase().includes(q) ||
           (eq.jenis || '').toLowerCase().includes(q);
  });

  // JIKA STOREMAN MENGETIK TEKS TERTENTU, TAMPILKAN OPSI CUSTOM DI PALING ATAS
  if (q.length > 0) {
    const customRow = document.createElement('div');
    customRow.id = `unit-combo-opt-custom`;
    customRow.className = "px-3.5 py-2.5 bg-orange-50 hover:bg-orange-100 cursor-pointer flex items-center justify-between border-b-2 border-orange-200 transition-colors";
    customRow.onclick = () => selectUnitFromCombobox(q.toUpperCase());
    customRow.innerHTML = `
      <div class="flex items-center gap-2">
        <span class="w-6 h-6 rounded-lg bg-orange-600 text-white flex items-center justify-center text-xs font-black shadow-sm">+</span>
        <div>
          <span class="text-xs text-orange-950 font-bold block leading-tight">Use Custom / New Unit:</span>
          <span class="font-mono font-black text-sm text-orange-700">"${q.toUpperCase()}"</span>
        </div>
      </div>
      <span class="text-[10px] uppercase font-bold text-orange-800 bg-orange-200/80 px-2 py-0.5 rounded">CUSTOM</span>
    `;
    drop.appendChild(customRow);
  }

  if (filteredUnitList.length === 0 && q.length === 0) {
    drop.innerHTML = `<div class="p-4 text-xs text-slate-500 italic text-center">No units in master database</div>`;
    return;
  }

  filteredUnitList.forEach((eq, idx) => {
    const div = document.createElement('div');
    div.id = `unit-combo-opt-${idx}`;
    div.className = "px-3.5 py-2.5 hover:bg-orange-100 cursor-pointer flex items-center justify-between text-left transition-colors border-b border-orange-100 last:border-none";
    div.onclick = () => selectUnitFromCombobox(eq.unitId);
    div.innerHTML = `
      <div>
        <div class="font-mono font-black text-slate-900 text-sm sm:text-base">${eq.unitId}</div>
        <div class="text-xs text-slate-600 font-semibold leading-snug">${eq.model || '-'}</div>
      </div>
      <div class="text-right pl-2 shrink-0">
        <span class="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 uppercase">${eq.jenis || 'UNIT'}</span>
      </div>
    `;
    drop.appendChild(div);
  });
}

function handleUnitComboboxKeydown(e) {
  const drop = document.getElementById('unitComboboxDropdown');
  const isVisible = drop && !drop.classList.contains('hidden');
  const q = (document.getElementById('inputCoreUnit').value || '').trim();
  const hasCustom = q.length > 0;
  const totalOptions = filteredUnitList.length + (hasCustom ? 1 : 0);

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (!isVisible) {
      openUnitComboboxDropdown();
      return;
    }
    if (totalOptions > 0) {
      unitComboboxIndex = (unitComboboxIndex + 1) % totalOptions;
      highlightUnitComboboxOption(unitComboboxIndex, hasCustom);
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (!isVisible) return;
    if (totalOptions > 0) {
      unitComboboxIndex = (unitComboboxIndex - 1 + totalOptions) % totalOptions;
      highlightUnitComboboxOption(unitComboboxIndex, hasCustom);
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (isVisible && unitComboboxIndex >= 0) {
      if (hasCustom && unitComboboxIndex === 0) {
        selectUnitFromCombobox(q.toUpperCase());
      } else {
        const itemIdx = hasCustom ? unitComboboxIndex - 1 : unitComboboxIndex;
        if (itemIdx >= 0 && itemIdx < filteredUnitList.length) {
          selectUnitFromCombobox(filteredUnitList[itemIdx].unitId);
        }
      }
    } else if (isVisible && totalOptions > 0) {
      if (hasCustom && filteredUnitList.length === 0) {
        selectUnitFromCombobox(q.toUpperCase());
      } else if (filteredUnitList.length > 0) {
        selectUnitFromCombobox(filteredUnitList[0].unitId);
      } else {
        selectUnitFromCombobox(q.toUpperCase());
      }
    } else {
      selectUnitFromCombobox(q.toUpperCase() || '-');
    }
  } else if (e.key === 'Escape') {
    closeUnitComboboxDropdown();
  }
}

function highlightUnitComboboxOption(activeIdx, hasCustom) {
  const customEl = document.getElementById('unit-combo-opt-custom');
  if (customEl) {
    if (activeIdx === 0) {
      customEl.classList.add('combobox-item-active-orange');
      customEl.scrollIntoView({ block: 'nearest' });
    } else {
      customEl.classList.remove('combobox-item-active-orange');
    }
  }

  filteredUnitList.forEach((_, idx) => {
    const el = document.getElementById(`unit-combo-opt-${idx}`);
    if (!el) return;
    const effectiveIdx = hasCustom ? idx + 1 : idx;
    if (effectiveIdx === activeIdx) {
      el.classList.add('combobox-item-active-orange');
      el.scrollIntoView({ block: 'nearest' });
    } else {
      el.classList.remove('combobox-item-active-orange');
    }
  });
}

function selectUnitFromCombobox(unitIdVal) {
  const inp = document.getElementById('inputCoreUnit');
  if (inp) inp.value = unitIdVal;

  updateClearUnitButtonVisibility();
  closeUnitComboboxDropdown();

  // Enter-to-Next: Kursor otomatis melompat ke Qty atau Storage Bin
  const qInp = document.getElementById('inputCoreQty');
  if (qInp) {
    setTimeout(() => {
      qInp.focus();
      qInp.select();
    }, 60);
  }
}

async function saveNewOldCore(e) {
  e.preventDefault();
  const sj = selectedSkhqValue || document.getElementById('skhqComboboxInput').value.trim() || 'SPB-MANUAL';
  const dt = document.getElementById('inputCoreDate').value;
  const unit = document.getElementById('inputCoreUnit').value.trim().toUpperCase();
  const pn = document.getElementById('inputCorePart').value.trim();
  const desc = document.getElementById('inputCoreDesc').value.trim();
  const qty = parseInt(document.getElementById('inputCoreQty').value) || 1;
  const bin = document.getElementById('inputCoreBin').value.trim() || 'PALET-CORE-01';
  const remark = document.getElementById('inputCoreRemark').value.trim() || 'Physical core received from mechanic';

  if (currentMaxCoreQuota !== null && qty > currentMaxCoreQuota) {
    showToast(`Rejected: Quantity (${qty} PC) exceeds SKHQ supply limit (Max: ${currentMaxCoreQuota} PC)!`, 'warning');
    const qInp = document.getElementById('inputCoreQty');
    if (qInp) {
      qInp.value = currentMaxCoreQuota;
      qInp.focus();
    }
    return;
  }

  const coreId = `${currentSite}-CORE-` + Date.now().toString().slice(-4);
  const cleanSj = sj.startsWith('[MANUAL]') ? sj.replace('[MANUAL] ', '') : sj;

  const record = {
    id: coreId,
    date: dt,
    partNumber: pn,
    cleanPn: pn,
    partDescription: desc,
    desc: desc,
    unitId: unit,
    sjSkhq: cleanSj,
    qty: qty,
    binLoc: bin,
    condition: remark,
    hasPhoto: !!currentPhotoBase64,
    photoBase64: currentPhotoBase64,
    status: 'PENDING',
    sjSiteNumber: '',
    dateSent: ''
  };

  showToast('Saving Old Core to Central Database...', 'info');

  let photoUploadWarning = '';
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'SAVE_OLD_CORE',
        site: currentSite,
        record: record
      })
    });
    const resJson = await res.json();
    if (resJson.status === 'SUCCESS' && resJson.data) {
      if (resJson.data.photoUrl) {
        record.photoUrl = resJson.data.photoUrl;
      }
      if (resJson.data.photoError) {
        photoUploadWarning = resJson.data.photoError;
      }
    }
  } catch (err) {
    console.warn('Backend sync warning:', err);
  }

  oldCoreRegisterData.unshift(record);
  calculateSkhqPendingList();
  closeInputOldCoreModal();
  document.getElementById('formOldCore').reset();
  removeCapturedPhoto();
  document.getElementById('inputCoreDate').value = new Date().toISOString().split('T')[0];

  currentMaxCoreQuota = null;
  const qHint = document.getElementById('coreQtyMaxHint');
  if (qHint) qHint.textContent = '';

  renderOldCoreTable();
  if (photoUploadWarning) {
    showToast(`Data saved, but photo failed to upload (${photoUploadWarning}). Please authorize Google Drive in GAS.`, 'warning');
  } else {
    showToast(`Old Core ${pn} successfully registered at Site ${currentSite}!`, 'success');
  }
}

/**
 * ============================================================================
 * 7. DISPATCH OLD CORE TO SKHQ & PRINT SPB (ZERO-LATENCY CORPORATE A4)
 * ============================================================================
 */
function openSendToSkhqModal(targetCoreId = null) {
  const pendingItems = oldCoreRegisterData.filter(x => String(x.status || 'PENDING').trim().toUpperCase() === 'PENDING');
  if (pendingItems.length === 0) {
    showToast('No pending old cores ready for dispatch!', 'warning');
    return;
  }

  selectedDispatchCoreIds.clear();

  if (targetCoreId) {
    const targetItem = oldCoreRegisterData.find(x => x.id === targetCoreId);
    if (targetItem) {
      selectedDispatchCoreIds.add(targetItem.id);
    } else {
      selectedDispatchCoreIds.add(targetCoreId);
    }
  } else {
    pendingItems.forEach(item => selectedDispatchCoreIds.add(item.id));
  }

  renderDispatchItemsList(pendingItems);

  const sjInp = document.getElementById('inputSiteSjNumber');
  if (sjInp) sjInp.value = `SPB-${currentSite}-01`;

  const dtInp = document.getElementById('inputSkhqDate');
  if (dtInp) dtInp.value = new Date().toISOString().split('T')[0];

  const modal = document.getElementById('sendToSkhqModal');
  if (modal) {
    modal.classList.remove('hidden');
    setTimeout(() => {
      if (sjInp) sjInp.focus();
    }, 120);
  }
}

function renderDispatchItemsList(pendingItems) {
  const cont = document.getElementById('dispatchItemsSelectionList');
  const badge = document.getElementById('dispatchSelectedCountBadge');
  const chkAll = document.getElementById('selectAllDispatchCheckbox');

  if (!cont) return;
  cont.innerHTML = '';

  if (chkAll) chkAll.checked = selectedDispatchCoreIds.size === pendingItems.length && pendingItems.length > 0;
  if (badge) badge.textContent = `${selectedDispatchCoreIds.size} of ${pendingItems.length} Selected`;

  pendingItems.forEach(item => {
    const isChecked = selectedDispatchCoreIds.has(item.id);
    const div = document.createElement('label');
    div.className = `p-3 rounded-2xl border-2 flex items-center justify-between gap-3 cursor-pointer transition-all ${
      isChecked ? 'bg-white border-blue-400 shadow-sm' : 'bg-slate-100 border-slate-200 opacity-60'
    }`;
    div.innerHTML = `
      <div class="flex items-center gap-3">
        <input type="checkbox" value="${item.id}" ${isChecked ? 'checked' : ''} onchange="toggleDispatchItem('${item.id}', this.checked)" class="w-5 h-5 text-blue-600 rounded">
        <div>
          <div class="font-bold text-xs sm:text-sm text-slate-900">${item.partDescription} (Unit ${item.unitId})</div>
          <div class="text-[11px] font-mono text-slate-500">${item.cleanPn || item.partNumber} • Ex ${item.sjSkhq}</div>
        </div>
      </div>
      <span class="text-xs sm:text-sm font-mono font-black text-blue-900">${item.qty} PC</span>
    `;
    cont.appendChild(div);
  });
}

function toggleDispatchItem(id, isChecked) {
  if (isChecked) selectedDispatchCoreIds.add(id);
  else selectedDispatchCoreIds.delete(id);
  renderDispatchItemsList(oldCoreRegisterData.filter(x => x.status === 'PENDING'));
}

function toggleSelectAllDispatch(isChecked) {
  const pendingItems = oldCoreRegisterData.filter(x => x.status === 'PENDING');
  if (isChecked) pendingItems.forEach(i => selectedDispatchCoreIds.add(i.id));
  else selectedDispatchCoreIds.clear();
  renderDispatchItemsList(pendingItems);
}

function closeSendToSkhqModal() {
  const modal = document.getElementById('sendToSkhqModal');
  if (modal) modal.classList.add('hidden');
}

async function confirmDispatchToSkhq() {
  const sjNumber = document.getElementById('inputSiteSjNumber').value.trim().toUpperCase();
  const sendDate = document.getElementById('inputSkhqDate').value || new Date().toISOString().split('T')[0];

  if (!sjNumber) {
    showToast('Site SPB Document Number is required!', 'warning');
    return;
  }
  if (selectedDispatchCoreIds.size === 0) {
    showToast('Select at least 1 item to dispatch!', 'warning');
    return;
  }

  const ids = Array.from(selectedDispatchCoreIds);

  try {
    fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'DISPATCH_OLD_CORE',
        site: currentSite,
        coreIds: ids,
        sjSiteNumber: sjNumber,
        dateSent: sendDate
      })
    });
  } catch (e) {}

  oldCoreRegisterData.forEach(item => {
    if (selectedDispatchCoreIds.has(item.id)) {
      item.status = 'SENT';
      item.sjSiteNumber = sjNumber;
      item.dateSent = sendDate;
    }
  });

  selectedDispatchCoreIds.clear();
  closeSendToSkhqModal();
  renderOldCoreTable();
  showToast(`Site SPB ${sjNumber} issued successfully!`, 'success');

  setTimeout(() => {
    openPrintManifestModalForSj(sjNumber);
  }, 300);
}

function openPrintManifestModalForSj(sjNumber) {
  currentViewingManifestSj = sjNumber;
  const items = oldCoreRegisterData.filter(x => x.sjSiteNumber === sjNumber);
  if (items.length === 0) return;

  const docNo = document.getElementById('manifestDocNumber');
  const docDate = document.getElementById('manifestDocDate');
  const totalSummaryElem = document.getElementById('manifestTotalSummary');
  const totalQtyElem = document.getElementById('manifestTotalQty');
  const tbody = document.getElementById('manifestTableBody');

  if (docNo) docNo.textContent = sjNumber;
  if (docDate) docDate.textContent = formatDateIndo(items[0].dateSent || new Date().toISOString().split('T')[0]);

  let totalQty = 0;

  if (tbody) {
    tbody.innerHTML = '';
    items.forEach((item, idx) => {
      const itemQty = parseFloat(item.qty) || 1;
      totalQty += itemQty;

      const tr = document.createElement('tr');
      tr.className = 'border-b border-slate-800 text-slate-900';
      tr.innerHTML = `
        <td class="py-1.5 px-1 border border-slate-800 text-center font-bold">${idx + 1}</td>
        <td class="py-1.5 px-1 border border-slate-800 text-center">
          ${item.photoUrl ? `<img src="${item.photoUrl}" class="w-16 h-12 object-cover rounded mx-auto border border-slate-300 print-core-photo">` : `<span class="text-[9.5px] text-slate-400 font-bold">[No Photo]</span>`}
        </td>
        <td class="py-1.5 px-2 border border-slate-800 break-words">
          <div class="font-mono font-bold text-slate-950 text-[11px] leading-tight">${item.cleanPn || item.partNumber}</div>
          <div class="font-semibold text-slate-700 text-[10px] leading-tight mt-0.5">${item.partDescription}</div>
          <div class="text-[9px] text-slate-500 font-mono mt-0.5">ID Tag: ${item.id}</div>
        </td>
        <td class="py-1.5 px-1 border border-slate-800 text-center font-mono font-black text-[11px]">${item.unitId}</td>
        <td class="py-1.5 px-1.5 border border-slate-800 text-center font-mono font-bold text-[10px] tracking-tight text-orange-950 bg-orange-50/50 break-words">${item.sjSkhq}</td>
        <td class="py-1.5 px-1 border border-slate-800 text-center font-black text-[11px]">${itemQty}</td>
        <td class="py-1.5 px-2 border border-slate-800 text-slate-700 text-[10px] leading-tight break-words">${item.condition}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  if (totalSummaryElem) {
    totalSummaryElem.textContent = `${items.length} Line Item${items.length > 1 ? 's' : ''} (Total: ${totalQty} PC)`;
  }
  if (totalQtyElem) {
    totalQtyElem.textContent = totalQty;
  }

  const modal = document.getElementById('printManifestModal');
  if (modal) modal.classList.remove('hidden');
}

function closePrintManifestModal() {
  const modal = document.getElementById('printManifestModal');
  if (modal) modal.classList.add('hidden');
}

function printManifestDocument() {
  const element = document.getElementById('printableManifestDocument');
  if (!element) return;
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    window.print();
    return;
  }

  // Mesin cetak mandiri 0-detik (Zero-Latency) dengan CSS lengkap tanpa ketergantungan CDN
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>SPB_${currentViewingManifestSj || 'OLDCORE'}</title>
      <style>
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; }
        body {
          margin: 0;
          padding: 9mm 11mm;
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
        .min-w-0 { min-width: 0; }
        .whitespace-nowrap { white-space: nowrap; }
        .gap-2\\.5 { gap: 10px; }
        .gap-3 { gap: 12px; }
        .gap-4 { gap: 16px; }
        .grid { display: grid; }
        .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        
        /* Borders & Spacing */
        .border-b-4 { border-bottom-width: 4px; }
        .border-double { border-bottom-style: double; }
        .border-2 { border: 2px solid #0f172a; }
        .border { border: 1px solid #1e293b; }
        .border-b { border-bottom: 1px solid #1e293b; }
        .border-t { border-top: 1px solid #cbd5e1; }
        .border-t-2 { border-top: 2px solid #1e293b; }
        .border-b-2 { border-bottom: 2px solid #1e293b; }
        .border-slate-900 { border-color: #0f172a; }
        .border-slate-800 { border-color: #1e293b; }
        .border-slate-400 { border-color: #94a3b8; }
        .border-slate-300 { border-color: #cbd5e1; }
        .rounded-lg { border-radius: 8px; }
        .rounded-xl { border-radius: 12px; }
        .rounded { border-radius: 4px; }
        
        .p-2\\.5 { padding: 9px; }
        .p-3 { padding: 11px; }
        .px-2\\.5 { padding-left: 10px; padding-right: 10px; }
        .px-2 { padding-left: 8px; padding-right: 8px; }
        .px-1\\.5 { padding-left: 6px; padding-right: 6px; }
        .px-1 { padding-left: 4px; padding-right: 4px; }
        .py-2 { padding-top: 7px; padding-bottom: 7px; }
        .py-1\\.5 { padding-top: 5px; padding-bottom: 5px; }
        .pb-2\\.5 { padding-bottom: 9px; }
        .pt-0\\.5 { padding-top: 2px; }
        .pt-2 { padding-top: 7px; }
        .pl-1 { padding-left: 4px; }
        .mb-3 { margin-bottom: 10px; }
        .mb-3\\.5 { margin-bottom: 12px; }
        .mt-0\\.5 { margin-top: 2px; }
        .mt-1 { margin-top: 4px; }
        .mt-3 { margin-top: 10px; }
        .mt-9 { margin-top: 34px; }
        .mx-auto { margin-left: auto; margin-right: auto; }
        .w-11\\/12 { width: 91.666667%; }
        .w-full { width: 100%; }
        
        /* Backgrounds */
        .bg-white { background-color: #ffffff; }
        .bg-slate-50 { background-color: #f8fafc; }
        .bg-slate-100 { background-color: #f1f5f9; }
        .bg-slate-200 { background-color: #e2e8f0; }
        .bg-rose-600 { background-color: #e11d48; }
        .bg-orange-50\\/50 { background-color: #fff7ed; }
        
        /* Typography */
        .font-mono { font-family: 'JetBrains Mono', 'Courier New', monospace; }
        .font-black { font-weight: 900; }
        .font-extrabold { font-weight: 800; }
        .font-bold { font-weight: 700; }
        .font-semibold { font-weight: 600; }
        .font-medium { font-weight: 500; }
        .italic { font-style: italic; }
        .uppercase { text-transform: uppercase; }
        .text-left { text-align: left; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .leading-tight { line-height: 1.2; }
        .leading-snug { line-height: 1.35; }
        .tracking-tight { letter-spacing: -0.025em; }
        .tracking-wide { letter-spacing: 0.025em; }
        .tracking-wider { letter-spacing: 0.05em; }
        .break-words { overflow-wrap: break-word; word-wrap: break-word; }
        
        .text-xl { font-size: 19px; }
        .text-base, .sm\\:text-lg { font-size: 17px; }
        .text-sm, .sm\\:text-sm { font-size: 13px; }
        .text-xs { font-size: 11.5px; }
        .text-\\[11px\\] { font-size: 11px; }
        .text-\\[10\\.5px\\] { font-size: 10.5px; }
        .text-\\[10px\\] { font-size: 10px; }
        .text-\\[9\\.5px\\] { font-size: 9.5px; }
        .text-\\[9px\\] { font-size: 9px; }
        .text-\\[8\\.5px\\] { font-size: 8.5px; }
        
        .text-white { color: #ffffff; }
        .text-slate-950 { color: #020617; }
        .text-slate-900 { color: #0f172a; }
        .text-slate-800 { color: #1e293b; }
        .text-slate-700 { color: #334155; }
        .text-slate-600 { color: #475569; }
        .text-slate-500 { color: #64748b; }
        .text-slate-400 { color: #94a3b8; }
        .text-orange-700 { color: #c2410c; }
        .text-orange-950 { color: #431407; }
        
        /* Logo & Photo Evidence */
        .h-11 { height: 42px; }
        .w-auto { width: auto; }
        .w-11 { width: 42px; }
        .object-contain { object-fit: contain; }
        .print-core-photo, .w-16.h-12 { width: 64px; height: 48px; object-fit: cover; border-radius: 5px; border: 1px solid #cbd5e1; display: block; margin: 0 auto; }
        
        /* Table Layout */
        table { width: 100%; table-layout: fixed; border-collapse: collapse; }
        .w-\\[4\\.5\\%\\] { width: 4.5%; }
        .w-\\[12\\%\\] { width: 12%; }
        .w-\\[29\\.5\\%\\] { width: 29.5%; }
        .w-\\[7\\.5\\%\\] { width: 7.5%; }
        .w-\\[21\\.5\\%\\] { width: 21.5%; }
        .w-\\[5\\.5\\%\\] { width: 5.5%; }
        .w-\\[19\\.5\\%\\] { width: 19.5%; }
        .space-y-0\\.5 > * + * { margin-top: 2px; }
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
          }, 250);
        };
      <\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * ============================================================================
 * 8. WEBRTC LIVE CAMERA & TAP-TO-ZOOM PREVIEW
 * ============================================================================
 */
function triggerGalleryPicker() {
  const inp = document.getElementById('inputCorePhotoGallery');
  if (inp) inp.click();
}

function triggerNativeCameraInput() {
  closeLiveCameraModal();
  const inp = document.getElementById('inputCorePhotoNativeCamera');
  if (inp) inp.click();
}

function handleFilePhotoSelected(input) {
  if (input.files && input.files[0]) {
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = function(e) {
      applyCapturedPhoto(e.target.result, file.name);
    };
    reader.readAsDataURL(file);
  }
}

async function openLiveCameraModal() {
  const modal = document.getElementById('liveCameraModal');
  const video = document.getElementById('cameraVideo');
  if (!modal || !video) return;
  modal.classList.remove('hidden');

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('WebRTC not supported');
    }
    stopCameraStream();
    cameraMediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: currentCameraFacingMode }, width: { ideal: 1280 } },
      audio: false
    });
    video.srcObject = cameraMediaStream;
    await video.play();
  } catch (e) {
    closeLiveCameraModal();
    triggerNativeCameraInput();
  }
}

function closeLiveCameraModal() {
  const modal = document.getElementById('liveCameraModal');
  if (modal) modal.classList.add('hidden');
  stopCameraStream();
}

function stopCameraStream() {
  if (cameraMediaStream) {
    cameraMediaStream.getTracks().forEach(t => t.stop());
    cameraMediaStream = null;
  }
  const video = document.getElementById('cameraVideo');
  if (video) video.srcObject = null;
}

function toggleCameraFacing() {
  currentCameraFacingMode = currentCameraFacingMode === 'environment' ? 'user' : 'environment';
  openLiveCameraModal();
}

function captureLiveSnapshot() {
  const video = document.getElementById('cameraVideo');
  const canvas = document.getElementById('cameraCanvas');
  if (!video || !canvas) return;

  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

  applyCapturedPhoto(dataUrl, 'Camera Snapshot');
  closeLiveCameraModal();
  showToast('Photo captured successfully!', 'success');
}

function applyCapturedPhoto(base64, metaText) {
  currentPhotoBase64 = base64;
  const emp = document.getElementById('photoEmptyState');
  const cap = document.getElementById('photoCapturedState');
  const img = document.getElementById('photoThumbImg');
  const meta = document.getElementById('photoMetaText');

  if (emp) emp.classList.add('hidden');
  if (cap) cap.classList.remove('hidden');
  if (img) img.src = base64;
  if (meta) meta.innerHTML = `Ready • <span class="text-emerald-700 font-bold underline">Tap to Zoom</span>`;
}

function removeCapturedPhoto() {
  currentPhotoBase64 = null;
  const emp = document.getElementById('photoEmptyState');
  const cap = document.getElementById('photoCapturedState');
  const img = document.getElementById('photoThumbImg');

  if (emp) emp.classList.remove('hidden');
  if (cap) cap.classList.add('hidden');
  if (img) img.src = '';
}

function previewCurrentCapturedPhoto() {
  if (!currentPhotoBase64) return;
  const unit = document.getElementById('inputCoreUnit').value.trim() || 'NEW';
  const pn = document.getElementById('inputCorePart').value.trim() || 'COMPONENT';
  const desc = document.getElementById('inputCoreDesc').value.trim() || 'Old Core Photo Verification';

  const previewWindow = window.open('', '_blank');
  if (previewWindow) {
    previewWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head><title>Verify Photo - ${pn}</title><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
      <body style="margin:0; background:#020617; display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:100vh; font-family:sans-serif; padding:16px; box-sizing:border-box;">
        <div style="background:#0f172a; padding:20px; border-radius:24px; border:3px solid #10b981; max-width:600px; width:100%; text-align:center; box-shadow:0 20px 40px rgba(0,0,0,0.5);">
          <div style="color:#10b981; font-weight:bold; font-size:13px; text-transform:uppercase; margin-bottom:12px; letter-spacing:1px;">
            ✓ Pre-Upload Quality Check
          </div>
          <img src="${currentPhotoBase64}" alt="${desc}" style="max-height:65vh; max-width:100%; object-fit:contain; border-radius:16px; border:1px solid #334155;">
          <div style="margin-top:16px; text-align:left;">
            <span style="background:#f97316; color:white; font-size:12px; font-weight:bold; padding:4px 10px; border-radius:6px;">UNIT: ${unit}</span>
            <span style="background:#334155; color:#f8fafc; font-size:12px; font-family:monospace; padding:4px 10px; border-radius:6px; margin-left:6px;">${pn}</span>
            <h3 style="color:#ffffff; margin:10px 0 4px 0; font-size:16px;">${desc}</h3>
            <p style="color:#94a3b8; margin:0; font-size:13px;">Pastikan nomor part dan kondisi fisik terlihat tajam sebelum disimpan.</p>
          </div>
        </div>
      </body>
      </html>
    `);
  }
}

function previewItemPhoto(coreId) {
  const item = oldCoreRegisterData.find(x => x.id === coreId);
  if (!item) return;

  const photo = item.photoUrl || item.photoBase64;
  if (photo) {
    const previewWindow = window.open('', '_blank');
    if (previewWindow) {
      previewWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head><title>Component Photo - ${item.cleanPn || item.partNumber}</title><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
        <body style="margin:0; background:#0f172a; display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:100vh; font-family:sans-serif; padding:16px; box-sizing:border-box;">
          <div style="background:#1e293b; padding:20px; border-radius:24px; border:3px solid #f97316; max-width:550px; width:100%; text-align:center;">
            <img src="${photo}" alt="${item.partDescription}" style="max-height:65vh; max-width:100%; object-fit:contain; border-radius:16px;">
            <div style="margin-top:16px; text-align:left;">
              <span style="background:#f97316; color:white; font-size:12px; font-weight:bold; padding:4px 10px; border-radius:6px;">UNIT: ${item.unitId}</span>
              <span style="background:#334155; color:#f8fafc; font-size:12px; font-family:monospace; padding:4px 10px; border-radius:6px; margin-left:6px;">${item.cleanPn || item.partNumber}</span>
              <h3 style="color:#ffffff; margin:10px 0 4px 0; font-size:18px;">${item.partDescription}</h3>
              <p style="color:#94a3b8; margin:0; font-size:14px;">Condition: ${item.condition}</p>
            </div>
          </div>
        </body>
        </html>
      `);
    }
  } else {
    showToast('No physical photo attached to this item.', 'warning');
  }
}

/**
 * ============================================================================
 * 9. ODOO EXCEL IMPORT ENGINE
 * ============================================================================
 */
let stagedUploadFile = null;
let stagedRawRows = null;

function openUploadModal() {
  // Pengaman: Cegah role VIEWER membuka modal import
  const roleUpper = String(currentUser?.role || '').toUpperCase().trim();
  const isViewer = roleUpper === 'VIEWER' || roleUpper.includes('VIEWER');
  if (isViewer) {
    showToast('Import action is restricted for Viewer role.', 'warning');
    return;
  }

  resetUploadStaging();
  const m = document.getElementById('uploadModal');
  if (m) m.classList.remove('hidden');
}

function closeUploadModal() {
  const m = document.getElementById('uploadModal');
  if (m) m.classList.add('hidden');
  resetUploadStaging();
}

function resetUploadStaging() {
  stagedUploadFile = null;
  stagedRawRows = null;
  const dropSec = document.getElementById('uploadDropSection');
  const stageSec = document.getElementById('uploadStagingSection');
  const loadSec = document.getElementById('uploadLoadingSection');
  const fileInp = document.getElementById('odooFileInput');

  if (dropSec) dropSec.classList.remove('hidden');
  if (stageSec) stageSec.classList.add('hidden');
  if (loadSec) loadSec.classList.add('hidden');
  if (fileInp) fileInp.value = '';
}

function handleDragOver(e) { e.preventDefault(); }
function handleDragLeave(e) { e.preventDefault(); }
function handleDrop(e) {
  e.preventDefault();
  if (e.dataTransfer.files && e.dataTransfer.files[0]) stageSelectedFile(e.dataTransfer.files[0]);
}
function handleFileSelect(e) {
  if (e.target.files && e.target.files[0]) stageSelectedFile(e.target.files[0]);
}

/**
 * Membaca seluruh baris & sel Excel/CSV dengan mempertahankan angka "0" di depan
 * (Leading Zero Preservation) pada Part Number, No Dokumen, Unit ID, dan Bin Location.
 */
function extractSheetRowsPreservingLeadingZeros(worksheet) {
  if (!worksheet || !worksheet['!ref']) return [];

  const range = XLSX.utils.decode_range(worksheet['!ref']);
  const rows = [];
  const textIdentifierCols = new Set();

  // Kata kunci header kolom identitas teks yang tidak boleh dipangkas nol depannya
  const textColKeywords = [
    'part', 'manufacturer', 'defaultcode', 'product', 'item',
    'reference', 'shipment', 'dokumen', 'spb', 'mr', 'sj',
    'unit', 'bin', 'location', 'rak'
  ];

  for (let R = range.s.r; R <= range.e.r; R++) {
    const rowArr = [];
    let hasAnyValue = false;

    for (let C = range.s.c; C <= range.e.c; C++) {
      const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = worksheet[cellAddress];

      if (!cell || cell.v === undefined || cell.v === null) {
        rowArr.push('');
        continue;
      }

      hasAnyValue = true;
      const formattedText = cell.w !== undefined ? String(cell.w).trim() : '';

      // Deteksi indeks kolom identitas pada area header (10 baris pertama)
      if (R - range.s.r < 10 && cell.t === 's') {
        const normHeader = String(cell.v).toLowerCase().replace(/[^a-z0-9]/g, '');
        const isNumericOrDateCol = ['qty', 'quantity', 'done', 'demand', 'date', 'tanggal'].some(ex => normHeader.includes(ex));
        if (!isNumericOrDateCol && textColKeywords.some(kw => normHeader.includes(kw))) {
          textIdentifierCols.add(C);
        }
      }

      if (cell.t === 's') {
        // Sel bertipe String: pertahankan teks persis apa adanya
        rowArr.push(String(cell.v));
      } else if (cell.t === 'n') {
        // Sel bertipe Number: pertahankan jika memiliki angka "0" di depan (misal "04214638")
        if (/^0\d+$/.test(formattedText)) {
          rowArr.push(formattedText);
        } else if (textIdentifierCols.has(C) && formattedText && !formattedText.includes('/') && !formattedText.includes(':')) {
          rowArr.push(formattedText);
        } else {
          // Pertahankan nilai numerik murni untuk Qty dan nomor serial tanggal Excel
          rowArr.push(cell.v);
        }
      } else {
        rowArr.push(formattedText || cell.v);
      }
    }

    if (hasAnyValue) {
      rows.push(rowArr);
    }
  }

  return rows;
}

function stageSelectedFile(file) {
  stagedUploadFile = file;
  showToast(`Reading "${file.name}"...`, 'info');

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = extractSheetRowsPreservingLeadingZeros(worksheet);

      if (!rawRows || rawRows.length < 2) {
        showToast('File contains no valid data rows.', 'warning');
        resetUploadStaging();
        return;
      }

      stagedRawRows = rawRows;
      const fnUpper = file.name.toUpperCase();
      const isIncoming = fnUpper.includes('IN') || fnUpper.includes('MOVE') || fnUpper.includes('SPB');
      const typeSelect = document.getElementById('stagingTypeSelect');
      if (typeSelect) typeSelect.value = isIncoming ? 'IMPORT_ODOO_IN' : 'IMPORT_ODOO_OUT';

      const fName = document.getElementById('stagingFileName');
      const fSize = document.getElementById('stagingFileSize');
      const rCount = document.getElementById('stagingRowCount');
      const sBadge = document.getElementById('stagingSiteBadge');

      if (fName) fName.textContent = file.name;
      if (fSize) fSize.textContent = (file.size / 1024).toFixed(1) + ' KB';
      if (rCount) rCount.textContent = `${rawRows.length - 1} Data Rows`;
      if (sBadge) sBadge.textContent = `Site ${currentSite}`;

      const dropSec = document.getElementById('uploadDropSection');
      const stageSec = document.getElementById('uploadStagingSection');
      if (dropSec) dropSec.classList.add('hidden');
      if (stageSec) stageSec.classList.remove('hidden');

    } catch (err) {
      showToast('Failed to read Excel file: ' + err.message, 'warning');
      resetUploadStaging();
    }
  };
  reader.readAsArrayBuffer(file);
}

async function executeOdooUpload() {
  if (!stagedRawRows || stagedRawRows.length < 2) return;

  const stageSec = document.getElementById('uploadStagingSection');
  const loadSec = document.getElementById('uploadLoadingSection');
  const typeSelect = document.getElementById('stagingTypeSelect');
  const actionType = typeSelect ? typeSelect.value : 'IMPORT_ODOO_IN';

  if (stageSec) stageSec.classList.add('hidden');
  if (loadSec) loadSec.classList.remove('hidden');

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: actionType, site: currentSite, data: stagedRawRows })
    });
    const resJson = await response.json();

    if (resJson.status === 'SUCCESS') {
      closeUploadModal();
      showToast(resJson.message || 'Odoo data synchronized successfully!', 'success');
      fetchSiteData(currentSite, true);
    } else {
      throw new Error(resJson.message || 'Failed to process data.');
    }
  } catch (err) {
    if (stageSec) stageSec.classList.remove('hidden');
    if (loadSec) loadSec.classList.add('hidden');
    showToast('Upload error: ' + err.message, 'warning');
  }
}

/**
 * ============================================================================
 * 10. MODALS & GLOBAL KEYBOARD SHORTCUTS
 * ============================================================================
 */
function toggleSkhqOutstandingModal() {
  const m = document.getElementById('skhqOutstandingModal');
  if (!m) return;
  if (m.classList.contains('hidden')) {
    renderSkhqOutstandingList();
    m.classList.remove('hidden');
  } else {
    m.classList.add('hidden');
  }
}

function renderSkhqOutstandingList() {
  const cont = document.getElementById('skhqOutstandingListContainer');
  if (!cont) return;
  cont.innerHTML = '';

  if (skhqPendingList.length === 0) {
    cont.innerHTML = `<div class="p-6 text-center text-slate-500 font-bold text-xs sm:text-sm"><i class="fa-solid fa-circle-check text-emerald-500 text-4xl mb-2"></i><p>All SKHQ SPB receipts have matched physical cores!</p></div>`;
    return;
  }

  skhqPendingList.forEach(item => {
    const div = document.createElement('div');
    div.className = "p-3.5 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-center justify-between gap-3";
    div.innerHTML = `
      <div>
        <div class="flex items-center gap-2">
          <span class="font-mono font-black text-xs sm:text-sm text-rose-950 bg-rose-200 px-2 py-0.5 rounded">${item.sjSkhq}</span>
          <span class="text-xs text-rose-700 font-bold">${formatDateIndo(item.date)}</span>
        </div>
        <div class="font-bold text-slate-900 text-xs sm:text-sm mt-1">${item.partDescription}</div>
        <div class="text-xs text-slate-600 font-semibold mt-0.5">Part: <strong class="font-mono text-slate-900">${item.partNumber}</strong> • Unit: <strong>${item.unitAssigned || '-'}</strong> • Awaiting: <span class="font-bold text-rose-700">${item.qtyIncoming} PC</span></div>
      </div>
      <button onclick="quickReceiveSkhq('${item.sjSkhq}')" class="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white font-black text-xs sm:text-sm rounded-xl shadow shrink-0">
        + Receive Core
      </button>
    `;
    cont.appendChild(div);
  });
}

function quickReceiveSkhq(sjNo) {
  toggleSkhqOutstandingModal();
  openInputOldCoreModal();
  const match = skhqPendingList.find(x => x.sjSkhq === sjNo);
  if (match) selectSkhqFromCombobox(match);
}

function openInputOldCoreModal() {
  const m = document.getElementById('inputOldCoreModal');
  if (m) m.classList.remove('hidden');
  initSkhqCombobox();
  initUnitCombobox();
}

function closeInputOldCoreModal() {
  const m = document.getElementById('inputOldCoreModal');
  if (m) m.classList.add('hidden');
  closeSkhqComboboxDropdown();
  closeUnitComboboxDropdown();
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

function setupOutsideClickListeners() {
  document.addEventListener('click', (e) => {
    const pDrop = document.getElementById('partComboboxDropdown');
    const pInp = document.getElementById('partComboboxInput');
    if (pDrop && !pDrop.contains(e.target) && e.target !== pInp) closePartComboboxDropdown();

    const sDrop = document.getElementById('skhqComboboxDropdown');
    const sInp = document.getElementById('skhqComboboxInput');
    if (sDrop && !sDrop.contains(e.target) && e.target !== sInp) closeSkhqComboboxDropdown();

    const uDrop = document.getElementById('unitComboboxDropdown');
    const uInp = document.getElementById('inputCoreUnit');
    if (uDrop && !uDrop.contains(e.target) && e.target !== uInp) closeUnitComboboxDropdown();
  });
}

function initFormDates() {
  const today = new Date().toISOString().split('T')[0];
  const dt = document.getElementById('inputCoreDate');
  if (dt) dt.value = today;
  const sdt = document.getElementById('inputSkhqDate');
  if (sdt) sdt.value = today;
}

function setupKeyboardShortcuts() {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
      e.preventDefault();
      toggleQuickSearchModal();
    }
    if (e.altKey && (e.key === 'p' || e.key === 'P')) {
      e.preventDefault();
      switchAppTab('new-part');
      const inp = document.getElementById('partComboboxInput');
      if (inp) {
        inp.focus();
        inp.select();
      }
    }
    if (e.key === 'Escape') {
      closeLiveCameraModal();
      closePartComboboxDropdown();
      closeSkhqComboboxDropdown();
      closeUploadModal();
      closeInputOldCoreModal();
      closeSendToSkhqModal();
      closePrintManifestModal();
      closeExportOldCoreModal();
      closeDailyCriticalReportModal();
      const outModal = document.getElementById('skhqOutstandingModal');
      if (outModal) outModal.classList.add('hidden');
      const sModal = document.getElementById('searchModal');
      if (sModal) sModal.classList.add('hidden');
    }
  });
}

/**
 * ============================================================================
 * 11. DAILY CRITICAL STOCK REPORT (7 ACTIVE DAYS & A4 PRINT / SAVE PDF)
 * ============================================================================
 */
async function openDailyCriticalReportModal() {
  // Jika belum termuat di memori, coba tarik langsung dari server saat tombol diklik
  if (!criticalPartsList || criticalPartsList.length === 0) {
    showToast('Memuat master CriticalParts dari server...', 'info');
    try {
      const res = await fetch(`${API_URL}?action=GET_CRITICAL_PARTS&site=${currentSite}`);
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

  // Pengecualian khusus kategori TYRE agar O-Ring / Flap / Repair tidak terhitung sebagai ban utuh
  if (kategori === 'TYRE') {
    if (/\b(O-RING|ORING|FLAP|PENTIL|VALVE CORE|REPAIR|PATCH|INNER TUBE|BAN DALAM)\b/.test(combined)) {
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

  const combinedNoDash = combined.replace(/-/g, '');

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

    // Pola ukuran ban (mendukung 12.00-20, 12.00-R20, 12.00R20, 12.00-20/18PR, TYRE-12.00-20/18PR, 23.1X26, 265/65-R17)
    const isTyreSizePattern = kategori === 'TYRE' || /-?R\d|\/\d|\dX\d|\d{2}\.\d{2}[-\s\/R]?\d{2}/.test(kw);
    if (isTyreSizePattern) {
      // Hilangkan awalan generik "TYRE" atau "BAN" pada keyword agar ukuran inti (misal "12.00-20/18PR") mudah dicocokkan
      const cleanSizeKw = kw.replace(/^(TYRE|TIRE|BAN)[-\s]*/i, '').trim();
      const escapedSizeKw = cleanSizeKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      const flexiblePattern = escapedSizeKw
        .replace(/-?R(\d)/g, '[-\\s\\/]?R?[-\\s]?$1')
        .replace(/(\d)X(\d)/g, '$1[-\\s]?[XR]?[-\\s]?$2')
        .replace(/[\/\-]+/g, '[-\\s\\/]?');
      const flexibleSizeRegex = new RegExp(`(^|[^0-9])${flexiblePattern}([^0-9]|$)`);
      if (flexibleSizeRegex.test(combined)) return true;

      // Normalisasi agresif tanpa pemisah & huruf R (misal "12.00-R20" atau "12.00-20/18PR" -> "12.0020")
      const coreSizeOnly = cleanSizeKw.split('/')[0].replace(/[-\s]/g, '').replace(/R(\d)/g, '$1');
      const combinedNormalized = combinedNoDash.replace(/\//g, '').replace(/R(\d)/g, '$1');
      if (coreSizeOnly.length >= 5 && combinedNormalized.includes(coreSizeOnly)) return true;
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

  if (siteSub) siteSub.textContent = `FORM DAILY STOCK SITE : ${currentSite}`;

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

function formatDateIndo(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateStr;
}

function showToast(msg, type = 'success') {
  const toast = document.getElementById('toastNotification');
  const toastMsg = document.getElementById('toastMessage');
  const toastIcon = document.getElementById('toastIcon');

  if (!toast || !toastMsg || !toastIcon) return;
  toastMsg.textContent = msg;

  if (type === 'success') {
    toastIcon.innerHTML = '<i class="fa-solid fa-circle-check text-emerald-400"></i>';
  } else if (type === 'warning') {
    toastIcon.innerHTML = '<i class="fa-solid fa-triangle-exclamation text-amber-400"></i>';
  } else {
    toastIcon.innerHTML = '<i class="fa-solid fa-circle-info text-blue-400"></i>';
  }

  toast.classList.remove('translate-y-24', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');

  setTimeout(() => {
    toast.classList.remove('translate-y-0', 'opacity-100');
    toast.classList.add('translate-y-24', 'opacity-0');
  }, 3000);
}

/**
 * ============================================================================
 * 12. EXECUTIVE REPORT ENGINE (SUPERADMIN ONLY • 5 GROUPS • GEMINI AI • PDF)
 * ============================================================================
 */
function formatRupiah(amount) {
  const num = Math.round((parseFloat(amount) || 0) * 100) / 100;
  return 'Rp ' + num.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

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

function setExecutiveReportMode(mode, silent = false) {
  executiveReportMode = mode === 'WEEKLY' ? 'WEEKLY' : 'MONTHLY';
  const cardWeekly = document.getElementById('execModeCardWeekly');
  const cardMonthly = document.getElementById('execModeCardMonthly');
  const badgeWeekly = document.getElementById('execModeBadgeWeekly');
  const badgeMonthly = document.getElementById('execModeBadgeMonthly');

  if (cardWeekly && cardMonthly) {
    if (executiveReportMode === 'WEEKLY') {
      cardWeekly.className = "text-left p-4 rounded-2xl border-2 border-amber-400 bg-amber-50/70 shadow-sm transition-all cursor-pointer";
      cardMonthly.className = "text-left p-4 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-300 transition-all cursor-pointer";
      if (badgeWeekly) {
        badgeWeekly.textContent = 'Active • Tactical';
        badgeWeekly.className = "px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase";
      }
      if (badgeMonthly) {
        badgeMonthly.textContent = 'Comprehensive';
        badgeMonthly.className = "px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 uppercase";
      }
    } else {
      cardMonthly.className = "text-left p-4 rounded-2xl border-2 border-amber-400 bg-amber-50/70 shadow-sm transition-all cursor-pointer";
      cardWeekly.className = "text-left p-4 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-300 transition-all cursor-pointer";
      if (badgeMonthly) {
        badgeMonthly.textContent = 'Active • Full Audit';
        badgeMonthly.className = "px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase";
      }
      if (badgeWeekly) {
        badgeWeekly.textContent = 'Tactical Focus';
        badgeWeekly.className = "px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 uppercase";
      }
    }
  }

  if (!silent && lastExecutiveComputedData) {
    renderExecutiveReportPreview(lastExecutiveComputedData);
  }
}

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
      reason: 'Backend GAS belum di-update ke New Version (Manage Deployments -> Edit -> New version).'
    };
  }
}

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

  // Fallback jika PN belum terpetakan di Part_Category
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
    statusEl.innerHTML = `<i class="fa-solid fa-spinner animate-spin text-amber-600 mr-1.5"></i>Synchronizing Part_Category valuation & calculating period balances...`;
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

      // Akumulasikan ke Summary 5 Kelompok Utama (selalu penuh agar Summary Total WH akurat)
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

      // Masukkan ke tabel detail item jika sesuai filter kategori & memiliki aktivitas atau saldo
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

    // Urutkan rincian item berdasarkan Nilai Saldo Akhir terbesar (Pareto)
    itemRows.sort((a, b) => b.endValue - a.endValue || b.outValue - a.outValue);
    dailyTransactions.sort((a, b) => b.date.localeCompare(a.date) || a.docNo.localeCompare(b.docNo));

    // Filter Old Core: HANYA status 'SENT' (Dispatched to SKHQ), item PENDING disembunyikan total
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
      dailyTransactions: dailyTransactions,
      dispatchedOldCores: dispatchedOldCores,
      unpricedCount: unpricedCount,
      aiHtml: buildSmartRuleExecutiveSummary({ site: currentSite, fromDate, toDate, summaryList, totals, itemRows, dispatchedOldCores }),
      aiEngineLabel: 'Smart Rule Engine'
    };

    renderExecutiveReportPreview(lastExecutiveComputedData);

    if (statusEl) {
      const metaNotice = !metaStatus.ok
        ? ` <span class="text-amber-700 font-bold">(Catatan: ${metaStatus.reason} — menggunakan klasifikasi otomatis &amp; harga Rp 0 sementara)</span>`
        : '';
      statusEl.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-600 mr-1.5"></i>Report ready: <strong>${itemRows.length} active valuation items</strong> &amp; <strong>${dispatchedOldCores.length} dispatched Old Core records</strong> (${formatDateIndo(fromDate)} – ${formatDateIndo(toDate)}).${metaNotice}`;
    }
    if (!metaStatus.ok) {
      showToast('Update GAS Deployment ke New Version agar harga Unit Cost dari Part_Category terbaca.', 'warning');
    } else {
      showToast(`Executive Report loaded for Site ${currentSite}!`, 'success');
    }
  } catch (err) {
    console.error('Error loading executive report:', err);
    if (statusEl) {
      statusEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-rose-600 mr-1.5"></i>Failed to compute report: ${err.message}`;
    }
    showToast('Failed to load Executive Report: ' + err.message, 'warning');
  }
}

/**
 * Mesin Analisa Lokal Berbasis Aturan (Smart Rule Engine)
 * Menghasilkan narasi analisa manajerial otomatis dari angka valuasi 5 kelompok & Old Core
 */
function buildSmartRuleExecutiveSummary(ctx) {
  const { site, fromDate, toDate, summaryList, totals, itemRows, dispatchedOldCores } = ctx;
  const netDelta = totals.inValue - totals.outValue;
  const netDirection = netDelta >= 0
    ? `kenaikan bersih nilai persediaan sebesar <strong>+${formatRupiah(netDelta)}</strong>`
    : `penurunan bersih nilai persediaan sebesar <strong>-${formatRupiah(Math.abs(netDelta))}</strong>`;

  // Cari kelompok kategori dengan Ending Stock Value terbesar
  const sortedGroups = [...summaryList].sort((a, b) => b.endValue - a.endValue);
  const topGroup = sortedGroups[0] || { group: 'SPARE PART', endValue: 0, outValue: 0 };
  const topGroupShare = totals.endValue > 0 ? ((topGroup.endValue / totals.endValue) * 100).toFixed(1) : '0.0';

  // Cari kelompok dengan Outgoing Cost tertinggi
  const topOutGroup = [...summaryList].sort((a, b) => b.outValue - a.outValue)[0] || { group: '-', outValue: 0 };

  // Cari 2 item dengan nilai stok akhir tertinggi (Pareto)
  const topItemsText = itemRows.slice(0, 2).map(it =>
    `<code>${it.cleanPn}</code> (${it.desc}: <strong>${formatRupiah(it.endValue)}</strong>)`
  ).join(' dan ');

  const totalCoreSentQty = (dispatchedOldCores || []).reduce((acc, c) => acc + (parseFloat(c.qty) || 1), 0);

  return `
    <ul class="list-disc pl-5 space-y-1.5 text-slate-800">
      <li>
        <strong>Posisi Valuasi Persediaan (Site ${site}):</strong> Selama periode <strong>${formatDateIndo(fromDate)} s/d ${formatDateIndo(toDate)}</strong>, nilai saldo persediaan akhir (<em>Ending Stock Value</em>) tercatat sebesar <strong>${formatRupiah(totals.endValue)}</strong> (dari saldo awal <strong>${formatRupiah(totals.begValue)}</strong>), dengan total penerimaan <strong>+${formatRupiah(totals.inValue)}</strong> dan beban pemakaian <strong>-${formatRupiah(totals.outValue)}</strong> (${netDirection}).
      </li>
      <li>
        <strong>Dominasi Kelompok Kategori:</strong> Kelompok <strong>${topGroup.group}</strong> mendominasi struktur aset gudang sebesar <strong>${topGroupShare}%</strong> (<strong>${formatRupiah(topGroup.endValue)}</strong>), sedangkan serapan biaya pemakaian tertinggi terjadi pada kelompok <strong>${topOutGroup.group}</strong> sebesar <strong>${formatRupiah(topOutGroup.outValue)}</strong>.${topItemsText ? ` Item bernilai tertinggi saat ini meliputi ${topItemsText}.` : ''}
      </li>
      <li>
        <strong>Realisasi Pengembalian Old Core (SKHQ):</strong> Tercatat sebanyak <strong>${dispatchedOldCores.length} dokumen/baris pengiriman</strong> (total <strong>${totalCoreSentQty} PC</strong>) komponen bekas berstatus <strong>SENT</strong> telah diberangkatkan ke gudang pusat SKHQ pada periode laporan ini.
      </li>
      <li>
        <strong>Rekomendasi Pengendalian:</strong> Pertahankan akurasi pemetaan harga satuan pada master <code>Part_Category</code> serta lakukan tinjauan berkala pada kelompok <strong>${topOutGroup.group}</strong> untuk menjaga efisiensi biaya pemeliharaan unit.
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
      top5ItemsByValue: d.itemRows.slice(0, 5).map(it => ({
        pn: it.cleanPn,
        desc: it.desc,
        category: it.category,
        endQty: it.endQty,
        endValueIDR: it.endValue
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

  // Bab II: Tabel Summary 5 Kelompok Utama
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

  // Bab III: Tabel Rincian Valuasi Item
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

  // Bab IV: Tabel Old Core Dispatched (KHUSUS STATUS SENT)
  const totalDispatchedCoreQty = data.dispatchedOldCores.reduce((s, c) => s + (parseFloat(c.qty) || 1), 0);
  const oldCoreSentHtml = data.dispatchedOldCores.length === 0
    ? `<tr><td colspan="7" class="py-3 text-center text-slate-500 italic border border-slate-800">Tidak ada pengiriman Old Core berstatus SENT pada rentang tanggal ini.</td></tr>`
    : data.dispatchedOldCores.map((c, idx) => `
      <tr class="border-b border-slate-400 text-[10px]">
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono">${idx + 1}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono whitespace-nowrap">${formatDateIndo(c.dateSent || c.date)}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-black text-blue-950">${c.sjSiteNumber || '-'}</td>
        <td class="py-1 px-2 border border-slate-800 font-mono font-bold">${c.cleanPn || c.partNumber}</td>
        <td class="py-1 px-2 border border-slate-800 font-semibold">${c.partDescription}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-bold">${c.unitId}</td>
        <td class="py-1 px-1.5 border border-slate-800 text-center font-mono font-black">${c.qty || 1} PC</td>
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
          <div class="text-[10px] font-bold text-slate-700 mt-0.5">Filter: ${data.catFilter}</div>
        </div>
      </div>

      <!-- KARTU KPI EKSEKUTIF (4 PILAR VALUASI RUPIAH) -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
        <div class="border-2 border-slate-800 rounded-xl p-2.5 bg-slate-50">
          <div class="text-[9.5px] font-black uppercase text-slate-600">BEGINNING BALANCE VALUE</div>
          <div class="text-sm sm:text-base font-mono font-black text-slate-950 mt-0.5">${formatRupiah(data.totals.begValue)}</div>
        </div>
        <div class="border-2 border-emerald-800 rounded-xl p-2.5 bg-emerald-50/70">
          <div class="text-[9.5px] font-black uppercase text-emerald-900">TOTAL INCOMING VALUE (+)</div>
          <div class="text-sm sm:text-base font-mono font-black text-emerald-950 mt-0.5">${formatRupiah(data.totals.inValue)}</div>
        </div>
        <div class="border-2 border-rose-800 rounded-xl p-2.5 bg-rose-50/70">
          <div class="text-[9.5px] font-black uppercase text-rose-900">TOTAL OUTGOING COST (-)</div>
          <div class="text-sm sm:text-base font-mono font-black text-rose-950 mt-0.5">${formatRupiah(data.totals.outValue)}</div>
        </div>
        <div class="border-2 border-amber-600 rounded-xl p-2.5 bg-amber-100/80">
          <div class="text-[9.5px] font-black uppercase text-amber-950">ENDING STOCK VALUE (SOH)</div>
          <div class="text-sm sm:text-base font-mono font-black text-slate-950 mt-0.5">${formatRupiah(data.totals.endValue)}</div>
        </div>
      </div>

      <!-- BAB I: EXECUTIVE AI ANALYSIS -->
      <div class="mb-4 border border-slate-800 rounded-xl overflow-hidden">
        <div class="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between">
          <span class="text-xs font-black uppercase tracking-wider">BAB I. RINGKASAN EKSEKUTIF &amp; ANALISA VALUASI (${data.aiEngineLabel})</span>
          <span class="text-[10px] font-mono text-amber-300 font-bold">SITE ${data.site}</span>
        </div>
        <div id="execPaperAiContent" class="p-3 bg-slate-50/80 text-xs leading-relaxed">
          ${data.aiHtml}
        </div>
      </div>

      <!-- BAB II: SUMMARY STOCK BALANCE TOTAL WH (5 KELOMPOK UTAMA) -->
      <div class="mb-4">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB II. SUMMARY STOCK BALANCE TOTAL WH — 5 KELOMPOK KATEGORI (IDR)
        </h3>
        <table class="w-full border-collapse border border-slate-800 text-xs">
          <thead>
            <tr class="bg-slate-200 text-slate-950 font-black uppercase text-[10px]">
              <th class="py-1.5 px-2 border border-slate-800 w-10 text-center">No</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-left">Kelompok Kategori</th>
              <th class="py-1.5 px-2 border border-slate-800 w-20 text-center">Jumlah SKU</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-right">Beginning Value</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-right">Incoming Value (+)</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-right">Outgoing Cost (-)</th>
              <th class="py-1.5 px-2.5 border border-slate-800 text-right bg-amber-100">Ending Stock Value</th>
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

      <!-- BAB III: RINCIAN VALUASI PERSEDIAAN PER ITEM -->
      <div class="mb-4">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB III. RINCIAN VALUASI STOK &amp; MUTASI PER ITEM (QTY &times; PRODUCT COST)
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
          <tbody>
            ${detailRowsHtml}
          </tbody>
        </table>
      </div>

      <!-- BAB IV: REKAP PENGIRIMAN OLD CORE KE SKHQ (SENT ONLY) & CATATAN LAPANGAN -->
      <div class="mb-3">
        <h3 class="text-xs font-black uppercase tracking-wider bg-slate-900 text-white px-3 py-1.5 rounded-t-lg">
          BAB IV. REALISASI PENGIRIMAN OLD CORE KE SKHQ (STATUS: SENT / DISPATCHED ONLY) &amp; CATATAN KHUSUS
        </h3>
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
            </tr>
          </thead>
          <tbody>
            ${oldCoreSentHtml}
          </tbody>
          <tfoot>
            <tr class="bg-slate-100 font-mono font-black text-[10.5px]">
              <td colspan="6" class="py-1.5 px-2 border border-slate-800 text-right uppercase">TOTAL OLD CORE DISPATCHED TO SKHQ (PENDING EXCLUDED)</td>
              <td class="py-1.5 px-1.5 border border-slate-800 text-center">${totalDispatchedCoreQty} PC</td>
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
