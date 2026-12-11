/* ===== BOOT ===== */
(function () {
  'use strict';
  function start() {
    UI.init();
    if (STORE.firstRun) {
      UI.toast('Welcome! Sample recipes are loaded. Your data stays in this browser only \u2014 use Settings \u2192 Export to back it up.', { duration: 9000 });
    }
    if (window.console) console.log('[mealplanner] ready; storageOk=' + STORE.storageOk + ' corrupt=' + STORE.corrupt);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
