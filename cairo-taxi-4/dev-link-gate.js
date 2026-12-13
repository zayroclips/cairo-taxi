// Convenience link check only. GitHub Pages serves this file and the bundles publicly.
// A missing digest disables link checking for local builds (the preview page stays closed).
(function () {
  'use strict';
  const digests = new Set(['8871cefd8a7cdb79e9e156e476c5b9102b57c7c33233b92590a2ff76058e4520', '317fb6190aab4d0e57ba5dd8cc9f4a0610fe7627f0e96538001f3e1d8e1f2611']);
  window.ct4PreviewLinkAllowed = async function () {
    const key = new URLSearchParams(location.search).get('k') || '';
    if (!/^k[0-9a-f]{64}$/.test(key) || !globalThis.crypto?.subtle) return false;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    const received = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
    return digests.has(received);
  };
})();
