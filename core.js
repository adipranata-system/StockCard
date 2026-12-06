/**
 * ============================================================================
 * KTC STOCK CARD DIGITAL SYSTEM (v3.2 - Modular Architecture)
 * MODULE 1: CORE ENGINE, AUTHENTICATION, SITE SWITCHER, & ODOO EXCEL IMPORT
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

// EXECUTIVE REPORT STATE (SUPERADMIN ONLY)
let partValuationMetaMap = {};
let partValuationLoadedSite = null;
let executiveReportMode = 'MONTHLY_RECAP'; // 'WEEKLY' | 'MONTHLY_RECAP' | 'MONTHLY_AUDIT'
let lastExecutiveComputedData = null;

// IN-MEMORY MASTER CACHE
let masterStockData = [];
let oldCoreRegisterData = [];
let masterEquipmentList = [];
let skhqPendingList = [];
let criticalPartsList = [];
let backendSupportsCritical = false;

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
  const isStrictSuperadmin = roleUpper === 'SUPERADMIN' || roleUpper.includes('SUPERADMIN');

  // Penerapan Isolasi Khusus Role VIEWER & Eksklusivitas SUPERADMIN untuk Executive Report
  const importBtn = document.getElementById('headerImportBtn');
  const tabSwitcher = document.getElementById('mainTabSwitcherContainer');
  const execTabBtn = document.getElementById('tabBtnExecutiveReport');

  if (isViewer) {
    // Sembunyikan Tombol Import Odoo, Bilah Tab Switcher, dan Tab Executive Report
    if (importBtn) importBtn.classList.add('hidden');
    if (tabSwitcher) tabSwitcher.classList.add('hidden');
    if (execTabBtn) execTabBtn.classList.add('hidden');

    // Kunci tampilan ke Active Stock Card murni
    switchAppTab('new-part');
  } else {
    // Tampilkan untuk role operasional (Storeman, Supervisor, Admin)
    if (importBtn) importBtn.classList.remove('hidden');
    if (tabSwitcher) tabSwitcher.classList.remove('hidden');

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

  const inactiveTabClass = "flex-1 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-transparent bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white";

  if (tab === 'new-part') {
    if (vNew) vNew.classList.remove('hidden');
    if (vCore) vCore.classList.add('hidden');
    if (vExec) vExec.classList.add('hidden');
    if (bNew) bNew.className = "flex-1 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-amber-300 bg-[#FFFDF2] text-slate-900 shadow";
    if (bCore) bCore.className = inactiveTabClass;
    if (bExec) bExec.className = inactiveTabClass;
    if (typeof renderStockCard === 'function') renderStockCard();
  } else if (tab === 'old-core') {
    if (vNew) vNew.classList.add('hidden');
    if (vCore) vCore.classList.remove('hidden');
    if (vExec) vExec.classList.add('hidden');
    if (bNew) bNew.className = inactiveTabClass;
    if (bCore) bCore.className = "flex-1 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-orange-400 bg-[#FFF8F0] text-orange-950 shadow";
    if (bExec) bExec.className = inactiveTabClass;
    if (typeof renderOldCoreTable === 'function') renderOldCoreTable();
  } else if (tab === 'executive-report') {
    if (vNew) vNew.classList.add('hidden');
    if (vCore) vCore.classList.add('hidden');
    if (vExec) vExec.classList.remove('hidden');
    if (bNew) bNew.className = inactiveTabClass;
    if (bCore) bCore.className = inactiveTabClass;
    if (bExec) bExec.className = "flex-1 flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-black text-xs sm:text-sm transition-all border-2 border-amber-400 bg-slate-950 text-amber-300 shadow";
    if (typeof initExecutiveReportDefaults === 'function') initExecutiveReportDefaults();
    if (!lastExecutiveComputedData && typeof resetExecutiveReportToStandby === 'function') {
      resetExecutiveReportToStandby();
    }
  }
}

/**
 * ============================================================================
 * 2. LIVE CENTRAL DATABASE DATA FETCHER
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
