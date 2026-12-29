/**
 * ============================================================================
 * KTC STOCK CARD DIGITAL SYSTEM (v3.3 - Modular Architecture)
 * MODULE 1: CORE ENGINE, AUTHENTICATION, SITE SWITCHER, & ODOO EXCEL IMPORT
 * 
 * Author: Adi Pranata (Plant & Logistics Supervisor)
 * Copyright (c) 2026 PT. KTC Coal Mining & Energy. All Rights Reserved.
 * ============================================================================
 */

// CENTRAL GOOGLE APPS SCRIPT WEB APP ENDPOINT
// CENTRAL GOOGLE APPS SCRIPT WEB APP ENDPOINT
const API_URL = "https://digital-stock-card.adie-p-bjm.workers.dev/";

// ============================================================================
// SECURITY & UTILITY HELPERS (XSS PREVENTION, SESSION TOKEN, LOCAL DATE)
// ============================================================================
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeImageUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (/^https:\/\//i.test(s) || /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(s)) {
    return s;
  }
  return '';
}

function getLocalYmdDate(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getSessionToken() {
  return localStorage.getItem('ktc_session_token') || '';
}

function handleAuthErrorIfNeeded(msg) {
  const s = String(msg || '').toLowerCase();
  if (s.includes('unauthorized') || s.includes('sesi login')) {
    if (typeof executeLogout === 'function') {
      executeLogout();
    }
    return true;
  }
  return false;
}

// GLOBAL APPLICATION STATE
let currentUser = null;
let currentSite = 'TNPN';
let activeTab = 'new-part';
let currentPartIndex = -1; // Standby / Empty by default upon initial load

// EXECUTIVE REPORT STATE (SUPERADMIN ONLY)
let partValuationMetaMap = {};
let partValuationLoadedSite = null;
let executiveReportMode = 'MONTHLY_RECAP'; // 'WEEKLY' | 'MONTHLY_RECAP' | 'MONTHLY_AUDIT'
let lastExecutiveComputedData = null;
let siteCutoffInfo = null;

// IN-MEMORY MASTER CACHE
let masterStockData = [];
let oldCoreRegisterData = [];
let masterEquipmentList = [];
let skhqPendingList = [];
let criticalPartsList = [];
let backendSupportsCritical = false;
let allHistoriesLoadedSite = null;
let skhqIncomingDocsCache = [];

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

// LIGHT / DARK THEME MANAGER
function applyThemeMode(mode) {
  const isLight = mode === 'light';
  document.documentElement.classList.toggle('theme-light', isLight);
  const icon = document.getElementById('themeToggleIcon');
  const btn = document.getElementById('themeToggleBtn');
  if (icon) {
    icon.className = isLight ? 'fa-solid fa-moon text-sm text-slate-700' : 'fa-solid fa-sun text-sm text-amber-300';
  }
  if (btn) {
    btn.title = isLight ? 'Beralih ke Mode Gelap' : 'Beralih ke Mode Terang';
  }
}

function toggleThemeMode() {
  const current = localStorage.getItem('ktc_theme') === 'light' ? 'light' : 'dark';
  const next = current === 'light' ? 'dark' : 'light';
  localStorage.setItem('ktc_theme', next);
  applyThemeMode(next);
}

// INITIALIZATION ON DOM READY
window.addEventListener('DOMContentLoaded', () => {
  applyThemeMode(localStorage.getItem('ktc_theme') || 'dark');
  checkStoredUserAuth();
  setupKeyboardShortcuts();
  if (typeof setupEnterToNextFieldNavigation === 'function') {
    setupEnterToNextFieldNavigation();
  }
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
  const token = localStorage.getItem('ktc_session_token');
  const exp = Number(localStorage.getItem('ktc_session_exp') || '0');
  if (stored && token && (!exp || Date.now() < exp)) {
    try {
      currentUser = JSON.parse(stored);
      applyUserSession(currentUser);
      return;
    } catch (e) {
      localStorage.removeItem('ktc_authenticated_user');
      localStorage.removeItem('ktc_session_token');
      localStorage.removeItem('ktc_session_exp');
    }
  } else {
    localStorage.removeItem('ktc_authenticated_user');
    localStorage.removeItem('ktc_session_token');
    localStorage.removeItem('ktc_session_exp');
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
    if (resJson.status === 'SUCCESS' && resJson.user && resJson.sessionToken) {
      currentUser = resJson.user;
      localStorage.setItem('ktc_authenticated_user', JSON.stringify(currentUser));
      localStorage.setItem('ktc_session_token', resJson.sessionToken);
      localStorage.setItem('ktc_session_exp', String(Date.now() + 12 * 60 * 60 * 1000));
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

  // Deteksi wewenang role VIEWER, STOREMAN, ADMIN & SUPERUSER
  const isViewer = roleUpper === 'VIEWER' || roleUpper.includes('VIEWER');
  const isStoreman = roleUpper === 'STOREMAN' || roleUpper.includes('STOREMAN');
  const isSuper = roleUpper.includes('SUPERADMIN') || siteUpper === 'ALL';
  const isStrictSuperadmin = roleUpper === 'SUPERADMIN' || roleUpper.includes('SUPERADMIN');
  const canImportOdoo = !isViewer && !isStoreman && (roleUpper === 'ADMIN' || isStrictSuperadmin);

  // Penerapan Isolasi Khusus Role VIEWER, STOREMAN & Eksklusivitas SUPERADMIN
  const importBtn = document.getElementById('headerImportBtn');
  const clearCacheBtn = document.getElementById('headerClearCacheBtn');
  const tabSwitcher = document.getElementById('mainTabSwitcherContainer');
  const execTabBtn = document.getElementById('tabBtnExecutiveReport');
  const fastMovingBtn = document.getElementById('btnFastMovingRestock');
  const canViewFastMoving = !isViewer && (roleUpper === 'ADMIN' || isStrictSuperadmin);

  if (isViewer) {
    // Sembunyikan Tombol Import Odoo, Hapus Cache, Bilah Tab Switcher, dan Tab Executive Report
    if (importBtn) importBtn.classList.add('hidden');
    if (clearCacheBtn) clearCacheBtn.classList.add('hidden');
    if (tabSwitcher) tabSwitcher.classList.add('hidden');
    if (execTabBtn) execTabBtn.classList.add('hidden');
    if (fastMovingBtn) fastMovingBtn.classList.add('hidden');

    // Kunci tampilan ke Active Stock Card murni
    switchAppTab('new-part');
  } else {
    // Tombol Import hanya tampil untuk ADMIN dan SUPERADMIN (STOREMAN & VIEWER disembunyikan)
    if (importBtn) {
      if (canImportOdoo) {
        importBtn.classList.remove('hidden');
      } else {
        importBtn.classList.add('hidden');
      }
    }
    // Tombol Hapus Cache hanya tampil untuk SUPERADMIN
    if (clearCacheBtn) {
      if (isStrictSuperadmin) {
        clearCacheBtn.classList.remove('hidden');
      } else {
        clearCacheBtn.classList.add('hidden');
      }
    }
    if (tabSwitcher) tabSwitcher.classList.remove('hidden');

    // Tombol Fast-Moving & Restock hanya tampil untuk ADMIN dan SUPERADMIN
    if (fastMovingBtn) {
      if (canViewFastMoving) {
        fastMovingBtn.classList.remove('hidden');
      } else {
        fastMovingBtn.classList.add('hidden');
      }
    }

    // Tab Executive Report hanya muncul jika login sebagai SUPERADMIN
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

function handleClearCache() {
  const roleUpper = String(currentUser?.role || '').toUpperCase().trim();
  if (!roleUpper.includes('SUPERADMIN') && !roleUpper.includes('SUPER_ADMIN')) {
    showToast('Akses ditolak: Hanya SUPERADMIN yang dapat menghapus cache.', 'warning');
    return;
  }
  const modal = document.getElementById('clearCacheConfirmModal');
  if (modal) modal.classList.remove('hidden');
}

function closeClearCacheModal() {
  const modal = document.getElementById('clearCacheConfirmModal');
  if (modal) modal.classList.add('hidden');
}

async function executeClearCache() {
  const roleUpper = String(currentUser?.role || '').toUpperCase().trim();
  if (!roleUpper.includes('SUPERADMIN') && !roleUpper.includes('SUPER_ADMIN')) {
    closeClearCacheModal();
    showToast('Akses ditolak: Hanya SUPERADMIN yang dapat menghapus cache.', 'warning');
    return;
  }

  const btn = document.getElementById('btnConfirmClearCache');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner animate-spin mr-1"></i> Membersihkan...';
  }

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'CLEAR_CACHE',
        sessionToken: getSessionToken(),
        site: currentSite
      })
    });
    const json = await res.json();
    if (!res.ok || json.status !== 'SUCCESS') {
      handleAuthErrorIfNeeded(json.message);
      throw new Error(json.message || 'Gagal menghapus cache server.');
    }

    // Bersihkan cache data lokal browser TANPA menyentuh sesi login/token/tema user
    clearSiteSessionCache();
    allHistoriesLoadedSite = null;
    partValuationMetaMap = {};
    partValuationLoadedSite = null;
    lastExecutiveComputedData = null;
    if (Array.isArray(masterStockData)) {
      masterStockData.forEach(p => { p.historyLoaded = false; });
    }

    closeClearCacheModal();
    await fetchSiteData(currentSite, true);
    showToast(`Cache server & browser dibersihkan. Data Site ${currentSite} disinkronkan ulang!`, 'success');
  } catch (err) {
    showToast(`Hapus Cache gagal: ${err.message || err}`, 'warning');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = 'Ya, Hapus Cache';
    }
  }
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
  localStorage.removeItem('ktc_session_token');
  localStorage.removeItem('ktc_session_exp');
  clearSiteSessionCache();
  currentUser = null;
  closeLogoutModal();

  // Reset Elemen Tampilan ke Kondisi Standar
  const importBtn = document.getElementById('headerImportBtn');
  const clearCacheBtn = document.getElementById('headerClearCacheBtn');
  const tabSwitcher = document.getElementById('mainTabSwitcherContainer');
  const execTabBtn = document.getElementById('tabBtnExecutiveReport');
  const fastMovingBtn = document.getElementById('btnFastMovingRestock');
  if (importBtn) importBtn.classList.remove('hidden');
  if (clearCacheBtn) clearCacheBtn.classList.add('hidden');
  if (tabSwitcher) tabSwitcher.classList.remove('hidden');
  if (execTabBtn) execTabBtn.classList.add('hidden');
  if (fastMovingBtn) fastMovingBtn.classList.add('hidden');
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
  const isSuper = roleUpper.includes('SUPERADMIN') || siteUpper === 'ALL';

  if (!isSuper && siteUpper !== siteKey) {
    showToast('Access restricted to your assigned site.', 'warning');
    return;
  }
  currentSite = siteKey;
  currentPartIndex = -1;
  partValuationMetaMap = {};
  partValuationLoadedSite = null;
  lastExecutiveComputedData = null;
  siteCutoffInfo = null;
  updateSiteVisuals();
  fetchSiteData(siteKey);
  if (activeTab === 'executive-report') {
    if (typeof initExecutiveReportDefaults === 'function') initExecutiveReportDefaults();
    if (typeof resetExecutiveReportToStandby === 'function') resetExecutiveReportToStandby();
  }
  showToast(`Switched to Site ${siteKey} Warehouse`, 'info');
}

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

  const inactiveTabClass = "flex-1 min-w-0 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-transparent bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white";

  if (tab === 'new-part') {
    if (vNew) vNew.classList.remove('hidden');
    if (vCore) vCore.classList.add('hidden');
    if (vExec) vExec.classList.add('hidden');
    if (bNew) bNew.className = "flex-1 min-w-0 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-amber-300 bg-[#FFFDF2] text-slate-900 shadow";
    if (bCore) bCore.className = inactiveTabClass;
    if (bExec) bExec.className = inactiveTabClass;
    if (typeof renderStockCard === 'function') renderStockCard();
  } else if (tab === 'old-core') {
    if (vNew) vNew.classList.add('hidden');
    if (vCore) vCore.classList.remove('hidden');
    if (vExec) vExec.classList.add('hidden');
    if (bNew) bNew.className = inactiveTabClass;
    if (bCore) bCore.className = "flex-1 min-w-0 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-orange-400 bg-[#FFF8F0] text-orange-950 shadow";
    if (bExec) bExec.className = inactiveTabClass;
    if (typeof renderOldCoreTable === 'function') renderOldCoreTable();
  } else if (tab === 'executive-report') {
    if (vNew) vNew.classList.add('hidden');
    if (vCore) vCore.classList.add('hidden');
    if (vExec) vExec.classList.remove('hidden');
    if (bNew) bNew.className = inactiveTabClass;
    if (bCore) bCore.className = inactiveTabClass;
    if (bExec) bExec.className = "flex-1 min-w-0 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-amber-400 bg-slate-950 text-amber-300 shadow";
    if (typeof initExecutiveReportDefaults === 'function') initExecutiveReportDefaults();
    if (!lastExecutiveComputedData && typeof resetExecutiveReportToStandby === 'function') {
      resetExecutiveReportToStandby();
    }
  }
}

/**
 * ============================================================================
 * 2. LIVE CENTRAL DATABASE DATA FETCHER
 * ============================================================================
 */
const SITE_SESSION_CACHE_TTL_MS = 2 * 60 * 1000;

function clearSiteSessionCache(site) {
  try {
    if (site) {
      sessionStorage.removeItem(`ktc_site_cache_${String(site).toUpperCase()}`);
    } else {
      sessionStorage.removeItem('ktc_site_cache_TNPN');
      sessionStorage.removeItem('ktc_site_cache_TTLP');
    }
  } catch (_) {}
}

async function fetchSiteData(site, suppressToast = false) {
  // Simpan Part Number yang sedang dipilih saat ini jika mode refresh/update aktif
  const selectedCleanPn = (suppressToast && currentPartIndex >= 0 && masterStockData[currentPartIndex])
    ? (masterStockData[currentPartIndex].cleanPn || masterStockData[currentPartIndex].partNumber)
    : null;

  const cacheKey = `ktc_site_cache_${String(site).toUpperCase()}`;

  // L0 Browser Cache: Jika bukan manual refresh (suppressToast=false), cek sessionStorage (< 2 menit)
  if (!suppressToast) {
    try {
      const rawCache = sessionStorage.getItem(cacheKey);
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        if (parsed && parsed.ts && (Date.now() - parsed.ts < SITE_SESSION_CACHE_TTL_MS) && parsed.data) {
          masterStockData = parsed.data.parts || [];
          oldCoreRegisterData = parsed.data.oldCores || [];
          skhqIncomingDocsCache = parsed.data.skhqIncomingDocs || [];
          allHistoriesLoadedSite = null;
          masterEquipmentList = parsed.data.equipment || [];
          backendSupportsCritical = Array.isArray(parsed.data.criticalParts);
          criticalPartsList = parsed.data.criticalParts || [];
          siteCutoffInfo = parsed.data.cutoffInfo || null;
          if (typeof renderExecutiveCutoffStatus === 'function') renderExecutiveCutoffStatus();
          populateMasterEquipmentDatalist();
          if (typeof calculateSkhqPendingList === 'function') calculateSkhqPendingList();
          const srvLbl = document.getElementById('mainServerStatusLabel');
          if (srvLbl) srvLbl.innerHTML = '<i class="fa-solid fa-circle-check text-emerald-400 mr-1"></i>Main Server Connected';
          setSyncStatus(`Cached Ready (Site ${site})`);
          currentPartIndex = -1;
          if (typeof initPartCombobox === 'function') initPartCombobox();
          if (typeof initSkhqCombobox === 'function') initSkhqCombobox();
          if (typeof renderStockCard === 'function') renderStockCard();
          if (typeof renderOldCoreTable === 'function') renderOldCoreTable();
          if (typeof updateOldCoreCounters === 'function') updateOldCoreCounters();
          return;
        }
      }
    } catch (_) {}
    showToast(`Connecting to Site ${site} Database...`, 'info');
  } else {
    clearSiteSessionCache(site);
  }
  setSyncStatus('Synchronizing with Central Server...');

  try {
    const response = await fetch(`${API_URL}?action=GET_ALL_DATA&site=${encodeURIComponent(site)}&lite=1&token=${encodeURIComponent(getSessionToken())}`);
    const json = await response.json();

    if (json.status === 'SUCCESS' && json.data) {
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: json.data }));
      } catch (_) {}
      masterStockData = json.data.parts || [];
      oldCoreRegisterData = json.data.oldCores || [];
      skhqIncomingDocsCache = json.data.skhqIncomingDocs || [];
      allHistoriesLoadedSite = null;
      masterEquipmentList = json.data.equipment || [];
      backendSupportsCritical = Array.isArray(json.data.criticalParts);
      criticalPartsList = json.data.criticalParts || [];
      siteCutoffInfo = json.data.cutoffInfo || null;
      if (typeof renderExecutiveCutoffStatus === 'function') renderExecutiveCutoffStatus();

      populateMasterEquipmentDatalist();
      if (typeof calculateSkhqPendingList === 'function') calculateSkhqPendingList();

      const now = new Date();
      const timeStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth()+1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WIB`;

      const srvLbl = document.getElementById('mainServerStatusLabel');
      if (srvLbl) srvLbl.innerHTML = '<i class="fa-solid fa-circle-check text-emerald-400 mr-1"></i>Main Server Connected';
      if (masterStockData.length === 0 && oldCoreRegisterData.length === 0) {
        setSyncStatus(`Database Ready • No Transaction Data at Site ${site}`);
      } else {
        setSyncStatus(`Database Connected: ${timeStr}`);
      }
    } else {
      handleAuthErrorIfNeeded(json.message);
      throw new Error(json.message || 'Failed to load database records.');
    }
  } catch (err) {
    console.warn('Backend connection error:', err);
    const errMsg = (err && err.message) ? err.message : 'Connection Lost';
    setSyncStatus(navigator.onLine ? `Sync Error: ${errMsg}` : 'Offline Mode / Connection Lost');
  }

  // Pulihkan posisi part yang dipilih jika sedang me-refresh data, atau kosongkan jika awal masuk
  if (selectedCleanPn) {
    currentPartIndex = masterStockData.findIndex(p => (p.cleanPn || p.partNumber) === selectedCleanPn);
  } else {
    currentPartIndex = -1;
  }

  if (typeof initPartCombobox === 'function') initPartCombobox();

  if (currentPartIndex >= 0 && masterStockData[currentPartIndex]) {
    const cur = masterStockData[currentPartIndex];
    const inp = document.getElementById('partComboboxInput');
    if (inp) {
      inp.value = `${cur.cleanPn || cur.partNumber} - ${cur.partDescription}`;
    }
    if (typeof updateClearButtonVisibility === 'function') updateClearButtonVisibility();
  }

  if (typeof initSkhqCombobox === 'function') initSkhqCombobox();
  if (typeof renderStockCard === 'function') renderStockCard();
  if (typeof renderOldCoreTable === 'function') renderOldCoreTable();
  if (typeof updateOldCoreCounters === 'function') updateOldCoreCounters();
}

async function loadSinglePartHistory(partItem) {
  if (!partItem || partItem.historyLoaded || partItem._historyLoading) return;
  partItem._historyLoading = true;
  const pn = partItem.cleanPn || partItem.partNumber;
  try {
    const res = await fetch(`${API_URL}?action=GET_PART_HISTORY&site=${encodeURIComponent(currentSite)}&pn=${encodeURIComponent(pn)}&token=${encodeURIComponent(getSessionToken())}`);
    const json = await res.json();
    if (json.status === 'SUCCESS' && Array.isArray(json.data)) {
      partItem.history = json.data;
      partItem.historyLoaded = true;
    } else {
      handleAuthErrorIfNeeded(json.message);
    }
  } catch (err) {
    console.warn('Gagal lazy-load history part:', err);
  } finally {
    partItem._historyLoading = false;
  }
}

async function ensureAllPartHistoriesLoaded() {
  if (allHistoriesLoadedSite === currentSite) return true;
  const needsLoad = (masterStockData || []).some(p => !p.historyLoaded);
  if (!needsLoad) {
    allHistoriesLoadedSite = currentSite;
    return true;
  }
  try {
    const res = await fetch(`${API_URL}?action=GET_ALL_HISTORIES&site=${encodeURIComponent(currentSite)}&token=${encodeURIComponent(getSessionToken())}`);
    const json = await res.json();
    if (json.status === 'SUCCESS' && json.data) {
      const mapObj = json.data;
      masterStockData.forEach(p => {
        const key = String(p.cleanPn || p.partNumber).toUpperCase();
        p.history = mapObj[key] || [];
        p.historyLoaded = true;
      });
      allHistoriesLoadedSite = currentSite;
      return true;
    } else {
      handleAuthErrorIfNeeded(json.message);
    }
  } catch (err) {
    console.warn('Gagal memuat seluruh history:', err);
  }
  return false;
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
 * ============================================================================
 * 3. ODOO EXCEL IMPORT ENGINE (LEADING ZERO PRESERVATION & SMART VALIDATOR)
 * ============================================================================
 */
let stagedUploadFile = null;
let stagedRawRows = null;

function openUploadModal() {
  // Pengaman: Hanya ADMIN dan SUPERADMIN yang boleh membuka modal import (STOREMAN & VIEWER dilarang)
  const roleUpper = String(currentUser?.role || '').toUpperCase().trim();
  const isAllowed = roleUpper === 'ADMIN' || roleUpper.includes('SUPERADMIN');
  if (!isAllowed) {
    showToast(`Import action is restricted for ${roleUpper || 'this'} role.`, 'warning');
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
  const warnBox = document.getElementById('stagingCutoffWarningBox');
  if (warnBox) warnBox.remove();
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

/**
 * Analisis otomatis isi file Excel Odoo berdasarkan kolom "From" dan "To"
 * - Data OUT: Kolom "From" berisi "Partners/TNPN Stock" atau "Partners/TTLP Stock"
 * - Data IN : Kolom "To" berisi "Partners/TNPN Stock" atau "Partners/TTLP Stock"
 */
function inspectOdooRowsDirectionAndSite(rawRows, activeSite) {
  const targetSite = String(activeSite || 'TNPN').toUpperCase().trim();
  const otherSite = targetSite === 'TNPN' ? 'TTLP' : 'TNPN';

  let headerRowIdx = 0;
  for (let r = 0; r < Math.min(rawRows.length, 10); r++) {
    const rowStr = (rawRows[r] || []).map(c => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '')).join(' ');
    if (rowStr.includes('from') || rowStr.includes('to') || rowStr.includes('product') || rowStr.includes('reference')) {
      headerRowIdx = r;
      break;
    }
  }

  const headers = (rawRows[headerRowIdx] || []).map(h => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colFrom = headers.findIndex(h => h === 'from' || h.includes('sourcelocation'));
  const colTo = headers.findIndex(h => h === 'to' || h.includes('destinationlocation'));

  let hasTargetFrom = false;
  let hasTargetTo = false;
  let hasOtherFrom = false;
  let hasOtherTo = false;

  const targetSig = `PARTNERS/${targetSite} STOCK`;
  const otherSig = `PARTNERS/${otherSite} STOCK`;

  const maxScan = Math.min(rawRows.length, headerRowIdx + 200);
  for (let r = headerRowIdx + 1; r < maxScan; r++) {
    const row = rawRows[r];
    if (!row) continue;

    if (colFrom !== -1 && row[colFrom]) {
      const fVal = String(row[colFrom]).toUpperCase().replace(/\s+/g, ' ').trim();
      if (fVal.includes(targetSig)) hasTargetFrom = true;
      if (fVal.includes(otherSig)) hasOtherFrom = true;
    }
    if (colTo !== -1 && row[colTo]) {
      const tVal = String(row[colTo]).toUpperCase().replace(/\s+/g, ' ').trim();
      if (tVal.includes(targetSig)) hasTargetTo = true;
      if (tVal.includes(otherSig)) hasOtherTo = true;
    }
  }

  if ((hasOtherFrom || hasOtherTo) && !hasTargetFrom && !hasTargetTo) {
    return {
      valid: false,
      detectedAction: null,
      errorMessage: `File ini milik Site ${otherSite}, sedangkan Anda sedang aktif di Site ${targetSite}.`
    };
  }

  let detectedAction = null;
  if (hasTargetFrom && !hasTargetTo) {
    detectedAction = 'IMPORT_ODOO_OUT';
  } else if (hasTargetTo && !hasTargetFrom) {
    detectedAction = 'IMPORT_ODOO_IN';
  }

  return {
    valid: true,
    detectedAction: detectedAction,
    errorMessage: ''
  };
}

/**
 * Menghitung jumlah baris transaksi di file Excel yang berada pada periode Cut-Off (<= effectiveCutoffDate)
 */
function countCutoffRowsInOdoo(rawRows, cutoffDateStr) {
  if (!cutoffDateStr || !rawRows || rawRows.length < 2) return 0;

  let headerRowIdx = 0;
  for (let r = 0; r < Math.min(rawRows.length, 10); r++) {
    const rowStr = (rawRows[r] || []).map(c => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '')).join(' ');
    if (rowStr.includes('date') || rowStr.includes('tanggal') || rowStr.includes('product') || rowStr.includes('reference')) {
      headerRowIdx = r;
      break;
    }
  }

  const headers = (rawRows[headerRowIdx] || []).map(h => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colDate = headers.findIndex(h => h === 'date' || h === 'tanggal' || h.includes('effectivedate') || h.includes('scheduleddate') || h.includes('date'));
  if (colDate === -1) return 0;

  const parseExcelDateToYmd = (val) => {
    if (!val && val !== 0) return '';
    if (val instanceof Date) {
      return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
    }
    const num = parseFloat(val);
    if (!isNaN(num) && num > 30000 && num < 70000) {
      const utcDays = Math.floor(num - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    }
    const str = String(val).trim().split(' ')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    if (str.includes('/')) {
      const parts = str.split('/');
      if (parts.length === 3) {
        if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      }
    }
    return '';
  };

  let count = 0;
  let lastDate = '';
  for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || row.length === 0) continue;
    const dParsed = parseExcelDateToYmd(row[colDate]);
    if (dParsed) lastDate = dParsed;
    if (lastDate && lastDate <= cutoffDateStr) {
      count++;
    }
  }
  return count;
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

      // Validasi kecocokan Site & Deteksi Otomatis Tipe Transaksi (IN vs OUT)
      const inspection = inspectOdooRowsDirectionAndSite(rawRows, currentSite);
      if (!inspection.valid) {
        showToast(inspection.errorMessage, 'warning');
        resetUploadStaging();
        return;
      }

      stagedRawRows = rawRows;
      const fnUpper = file.name.toUpperCase();
      const fallbackIsIn = fnUpper.includes('IN') || fnUpper.includes('MOVE') || fnUpper.includes('SPB');
      const autoAction = inspection.detectedAction || (fallbackIsIn ? 'IMPORT_ODOO_IN' : 'IMPORT_ODOO_OUT');

      const typeSelect = document.getElementById('stagingTypeSelect');
      if (typeSelect) typeSelect.value = autoAction;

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

      // Tampilkan peringatan jika file mengandung baris pada periode yang sudah Cut-Off
      const cutoffDateStr = siteCutoffInfo?.effectiveCutoffDate || '';
      const skippedEst = countCutoffRowsInOdoo(rawRows, cutoffDateStr);
      const oldWarn = document.getElementById('stagingCutoffWarningBox');
      if (oldWarn) oldWarn.remove();

      if (skippedEst > 0 && stageSec) {
        const warnDiv = document.createElement('div');
        warnDiv.id = 'stagingCutoffWarningBox';
        warnDiv.className = 'p-3 bg-amber-50 border-2 border-amber-400 rounded-2xl text-xs text-amber-950 space-y-1';
        warnDiv.innerHTML = `
          <div class="font-black flex items-center gap-1.5 text-amber-900">
            <i class="fa-solid fa-lock text-amber-600"></i>
            <span>Proteksi Cut-Off Aktif (&le; ${formatDateIndo(cutoffDateStr)})</span>
          </div>
          <p class="leading-relaxed">
            Terdeteksi <strong>${skippedEst} baris</strong> bertanggal periode tutup buku. Baris tersebut akan <strong>otomatis dilewati</strong> saat proses impor agar saldo bulan lalu tetap aman.
          </p>
        `;
        stageSec.insertBefore(warnDiv, stageSec.lastElementChild);
      }

    } catch (err) {
      showToast('Failed to read Excel file: ' + err.message, 'warning');
      resetUploadStaging();
    }
  };
  reader.readAsArrayBuffer(file);
}

/**
 * Mengatur / mereset tanggal Cut-Off manual per Site (Khusus SUPERADMIN)
 */
async function updateSiteCutoffDate(newCutoffDate) {
  const roleUpper = String(currentUser?.role || '').toUpperCase().trim();
  if (!roleUpper.includes('SUPERADMIN')) {
    showToast('Hanya SUPERADMIN yang berwenang mengubah kunci Cut-Off.', 'warning');
    return null;
  }

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'SET_CUTOFF_DATE',
        sessionToken: getSessionToken(),
        site: currentSite,
        cutoffDate: newCutoffDate || '',
        userRole: currentUser?.role || '',
        updatedBy: currentUser?.name || 'SUPERADMIN'
      })
    });
    const json = await res.json();
    if (json.status === 'SUCCESS') {
      siteCutoffInfo = json.data || siteCutoffInfo;
      if (typeof renderExecutiveCutoffStatus === 'function') renderExecutiveCutoffStatus();
      showToast(json.message || 'Status Cut-Off berhasil diperbarui!', 'success');
      return siteCutoffInfo;
    } else {
      throw new Error(json.message || 'Gagal memperbarui Cut-Off.');
    }
  } catch (err) {
    showToast('Cut-Off Error: ' + err.message, 'warning');
    return null;
  }
}

async function executeOdooUpload() {
  if (!stagedRawRows || stagedRawRows.length < 2) return;

  const stageSec = document.getElementById('uploadStagingSection');
  const loadSec = document.getElementById('uploadLoadingSection');
  const typeSelect = document.getElementById('stagingTypeSelect');
  const actionType = typeSelect ? typeSelect.value : 'IMPORT_ODOO_IN';

  // Pengaman Anti-Salah Impor di sisi klien sebelum kirim ke server
  const inspection = inspectOdooRowsDirectionAndSite(stagedRawRows, currentSite);
  if (!inspection.valid) {
    showToast(inspection.errorMessage, 'warning');
    return;
  }
  if (inspection.detectedAction && inspection.detectedAction !== actionType) {
    const detectedLabel = inspection.detectedAction === 'IMPORT_ODOO_OUT'
      ? `DATA OUT (Kolom "From" berisi Partners/${currentSite} Stock)`
      : `DATA IN (Kolom "To" berisi Partners/${currentSite} Stock)`;
    const chosenLabel = actionType === 'IMPORT_ODOO_IN' ? 'Incoming Receipts (IN)' : 'Outgoing Issues (OUT)';
    showToast(`IMPOR DIBLOKIR: File terdeteksi sebagai ${detectedLabel}, tidak dapat diimpor sebagai ${chosenLabel}!`, 'warning');
    return;
  }

  if (stageSec) stageSec.classList.add('hidden');
  if (loadSec) loadSec.classList.remove('hidden');

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: actionType,
        sessionToken: getSessionToken(),
        site: currentSite,
        userRole: currentUser?.role || '',
        data: stagedRawRows
      })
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
 * 4. GLOBAL KEYBOARD SHORTCUTS, CLICK LISTENERS & UI HELPERS
 * ============================================================================
 */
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

function setupOutsideClickListeners() {
  document.addEventListener('click', (e) => {
    const pDrop = document.getElementById('partComboboxDropdown');
    const pInp = document.getElementById('partComboboxInput');
    if (pDrop && !pDrop.contains(e.target) && e.target !== pInp && typeof closePartComboboxDropdown === 'function') {
      closePartComboboxDropdown();
    }

    const sDrop = document.getElementById('skhqComboboxDropdown');
    const sInp = document.getElementById('skhqComboboxInput');
    if (sDrop && !sDrop.contains(e.target) && e.target !== sInp && typeof closeSkhqComboboxDropdown === 'function') {
      closeSkhqComboboxDropdown();
    }

    const uDrop = document.getElementById('unitComboboxDropdown');
    const uInp = document.getElementById('inputCoreUnit');
    if (uDrop && !uDrop.contains(e.target) && e.target !== uInp && typeof closeUnitComboboxDropdown === 'function') {
      closeUnitComboboxDropdown();
    }
  });
}

function initFormDates() {
  const today = getLocalYmdDate();
  const dt = document.getElementById('inputCoreDate');
  if (dt) dt.value = today;
  const sdt = document.getElementById('inputSkhqDate');
  if (sdt) sdt.value = today;
}

function setupKeyboardShortcuts() {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
      e.preventDefault();
      if (typeof toggleQuickSearchModal === 'function') toggleQuickSearchModal();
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
      if (typeof closeLiveCameraModal === 'function') closeLiveCameraModal();
      if (typeof closePartComboboxDropdown === 'function') closePartComboboxDropdown();
      if (typeof closeSkhqComboboxDropdown === 'function') closeSkhqComboboxDropdown();
      closeUploadModal();
      if (typeof closeInputOldCoreModal === 'function') closeInputOldCoreModal();
      if (typeof closeSendToSkhqModal === 'function') closeSendToSkhqModal();
      if (typeof closePrintManifestModal === 'function') closePrintManifestModal();
      if (typeof closeExportOldCoreModal === 'function') closeExportOldCoreModal();
      if (typeof closeDailyCriticalReportModal === 'function') closeDailyCriticalReportModal();
      if (typeof closeFastMovingRestockModal === 'function') closeFastMovingRestockModal();
      const outModal = document.getElementById('skhqOutstandingModal');
      if (outModal) outModal.classList.add('hidden');
      const sModal = document.getElementById('searchModal');
      if (sModal) sModal.classList.add('hidden');
    }
  });
}

function formatDateIndo(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateStr;
}

let toastHideTimer = null;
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

  if (toastHideTimer) clearTimeout(toastHideTimer);
  toastHideTimer = setTimeout(() => {
    toast.classList.remove('translate-y-0', 'opacity-100');
    toast.classList.add('translate-y-24', 'opacity-0');
  }, 3000);
}





