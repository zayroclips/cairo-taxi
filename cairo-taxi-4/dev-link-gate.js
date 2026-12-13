// Convenience link check only. GitHub Pages serves this file and the bundles publicly.
// A missing digest disables link checking for local builds (the preview page stays closed).
(function () {
  'use strict';
  const digest = '8871cefd8a7cdb79e9e156e476c5b9102b57c7c33233b92590a2ff76058e4520';
  window.ct4PreviewLinkAllowed = async function () {
    if (!/^[a-f0-9]{64}$/.test(digest)) return false;
    const key = new URLSearchParams(location.search).get('k') || '';
    if (!/^k[0-9a-f]{64}$/.test(key) || !globalThis.crypto?.subtle) return false;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    const received = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
    return received === digest;
  };
})();
