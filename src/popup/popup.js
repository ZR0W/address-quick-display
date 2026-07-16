// Toolbar popup: manual address search with the same keyless Google embed.
// Remembers the last searched address in storage.sync (key: aqdLastQuery).
"use strict";

(() => {
  const ext = globalThis.browser ?? globalThis.chrome;

  const form = document.getElementById("search");
  const input = document.getElementById("address");
  const status = document.getElementById("status");
  const map = document.getElementById("map");
  const copyBtn = document.getElementById("copy");
  const openBtn = document.getElementById("open");

  let currentAddress = "";

  function showAddress(address) {
    currentAddress = globalThis.AQD_MAPS.cleanAddress(address);
    if (!currentAddress) return;
    input.value = currentAddress;
    status.hidden = false;
    status.textContent = "Loading map…";
    map.hidden = false;
    map.src = globalThis.AQD_MAPS.buildEmbedUrl(currentAddress);
    copyBtn.disabled = false;
    openBtn.disabled = false;
  }

  map.addEventListener("load", () => {
    if (currentAddress) status.hidden = true;
  });

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const address = globalThis.AQD_MAPS.cleanAddress(input.value);
    if (!address) return;
    showAddress(address);
    ext.storage.sync.set({ aqdLastQuery: address }).catch?.(() => {});
  });

  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(currentAddress);
      copyBtn.textContent = "✓ Copied";
    } catch {
      copyBtn.textContent = "✗ Copy failed";
    }
    setTimeout(() => {
      copyBtn.textContent = "⧉ Copy";
    }, 1200);
  });

  openBtn.addEventListener("click", () => {
    ext.tabs.create({ url: globalThis.AQD_MAPS.buildMapsPageUrl(currentAddress) });
  });

  // Restore the last search so reopening the popup brings the map right back.
  Promise.resolve(ext.storage.sync.get("aqdLastQuery"))
    .then(({ aqdLastQuery }) => {
      if (aqdLastQuery) showAddress(aqdLastQuery);
    })
    .catch(() => {});
})();
