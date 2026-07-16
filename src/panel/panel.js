// Extension page wrapped by the in-page panel iframe. Being an extension
// page, it is not subject to the host page's CSP, so the Google Maps embed
// always loads. Reads the address from the ?q= query parameter.
"use strict";

(() => {
  const status = document.getElementById("status");
  const map = document.getElementById("map");

  const address = globalThis.AQD_MAPS.cleanAddress(
    new URLSearchParams(location.search).get("q")
  );
  if (!address) {
    status.textContent = "No address provided.";
    return;
  }

  map.addEventListener("load", () => {
    status.hidden = true;
  });
  map.src = globalThis.AQD_MAPS.buildEmbedUrl(address);
})();
