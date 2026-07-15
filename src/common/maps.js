// Shared helpers for turning a selected address string into map URLs.
// Loaded as a classic script (no modules): exposes globalThis.AQD_MAPS.
// Used by the panel page, the popup, and the injected content script
// (the background script inlines its one fallback URL instead — see AGENTS.md).
(() => {
  "use strict";

  function cleanAddress(text) {
    return String(text ?? "").replace(/\s+/g, " ").trim();
  }

  // Keyless Google Maps embed endpoint. Google geocodes the query itself,
  // so no geocoding step is needed on our side.
  function buildEmbedUrl(address) {
    return (
      "https://maps.google.com/maps?q=" +
      encodeURIComponent(cleanAddress(address)) +
      "&output=embed"
    );
  }

  // Full Google Maps page (escape hatch to Street View, directions, etc.).
  function buildMapsPageUrl(address) {
    return "https://www.google.com/maps?q=" + encodeURIComponent(cleanAddress(address));
  }

  globalThis.AQD_MAPS = { cleanAddress, buildEmbedUrl, buildMapsPageUrl };
})();
