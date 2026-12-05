/* ==========================================================================
 * HarshGuruJi Ecosystem 24-Hour Page Maintenance Guard
 * Checks Admin Panel 24h Shutdown status and displays Maintenance Screen.
 * ========================================================================== */
(function () {
  'use strict';

  var SUPABASE_REST = 'https://wumdbpyhpblvgjttsbpv.supabase.co/rest/v1/user_ai_limits?email=eq.admin_page_maintenance%40webguruji.online&select=plan_name';
  var SUPABASE_KEY = 'sb_publishable_xLqKY9N62MXb6ELG-5trig_RlJs_n-l';
  var STORAGE_KEY = 'hg_page_maintenance';

  function getCachedMap() {
    try {
      var m = document.cookie.match(/(?:^|;\s*)hg_page_maintenance=([^;]+)/);
      if (m) return JSON.parse(decodeURIComponent(m[1])) || {};
    } catch (e) {}
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (e) {}
    return {};
  }

  function matchShutdownEntry(map) {
    if (!map || typeof map !== 'object') return null;
    var host = (window.location.hostname || '').toLowerCase();
    var path = window.location.pathname || '/';
    var candidates = [
      host + '/*',
      host + path,
      host + (path === '/index.html' ? '/' : path)
    ];
    if (path === '/' || path === '/index.html') {
      candidates.push(host + '/');
      candidates.push(host + '/index.html');
    }
    var now = Date.now();
    for (var i = 0; i < candidates.length; i++) {
      var entry = map[candidates[i]];
      if (entry && entry.shutdown_until && Number(entry.shutdown_until) > now) {
        return entry;
      }
    }
    return null;
  }

  function renderMaintenanceOverlay(entry) {
    if (document.getElementById('hg-maintenance-overlay')) return;
    var overlay = document.createElement('div');
    overlay.id = 'hg-maintenance-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0a0e0b;color:#e7eee9;display:flex;align-items:center;justify-content:center;padding:24px;font-family:"Plus Jakarta Sans",Inter,system-ui,sans-serif;text-align:center;';

    overlay.innerHTML =
      '<div style="max-width:520px;width:100%;background:#172019;border:1px solid #243029;border-radius:24px;padding:36px 28px;box-shadow:0 24px 60px rgba(0,0,0,0.75);">' +
        '<div style="width:64px;height:64px;margin:0 auto 18px;border-radius:18px;background:rgba(240,176,16,0.14);border:1px solid rgba(240,176,16,0.35);display:flex;align-items:center;justify-content:center;font-size:2rem;">🚧</div>' +
        '<h1 style="margin:0 0 10px;font-size:1.55rem;font-weight:800;color:#f1f8f3;">Page Under Maintenance</h1>' +
        '<p style="margin:0 0 18px;font-size:0.95rem;color:#f0b45a;font-weight:700;">Page need to Update!</p>' +
        '<p style="margin:0 0 22px;font-size:0.86rem;color:#9ba69f;line-height:1.6;">This page has been temporarily paused by HarshGuruJi Administration for scheduled updates. Please check back shortly.</p>' +
        '<div style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:999px;background:#111712;border:1px solid #243029;font-size:0.84rem;font-weight:700;color:#e7eee9;">' +
          '<span>⏳ Restoring in:</span>' +
          '<span id="hg-maint-countdown" style="font-family:JetBrains Mono,monospace;color:#1F9E8F;">24:00:00</span>' +
        '</div>' +
      '</div>';

    var mount = function () {
      if (!document.body) return;
      document.body.style.overflow = 'hidden';
      document.body.appendChild(overlay);
      var tick = function () {
        var rem = Math.max(0, Number(entry.shutdown_until) - Date.now());
        var hrs = Math.floor(rem / 3600000);
        var mins = Math.floor((rem % 3600000) / 60000);
        var secs = Math.floor((rem % 60000) / 1000);
        var el = document.getElementById('hg-maint-countdown');
        if (el) {
          el.textContent = String(hrs).padStart(2, '0') + ':' + String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
        }
        if (rem <= 0) {
          overlay.remove();
          document.body.style.overflow = '';
          clearInterval(iv);
        }
      };
      tick();
      var iv = setInterval(tick, 1000);
    };

    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount);
  }

  // Never block admin.webguruji.online itself
  var curHost = (window.location.hostname || '').toLowerCase();
  if (curHost === 'admin.webguruji.online') return;

  // 1. Instant local/cookie check
  var localEntry = matchShutdownEntry(getCachedMap());
  if (localEntry) {
    renderMaintenanceOverlay(localEntry);
  }

  // 2. Live Supabase check
  try {
    fetch(SUPABASE_REST, {
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY
      }
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        if (rows && rows[0] && rows[0].plan_name) {
          var map = JSON.parse(rows[0].plan_name) || {};
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(map)); } catch (e) {}
          var hit = matchShutdownEntry(map);
          if (hit) renderMaintenanceOverlay(hit);
        }
      })
      .catch(function () {});
  } catch (e) {}
})();
