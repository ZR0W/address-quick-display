// Background (Chrome MV3 service worker / Firefox MV3 event page).
// Owns the context menu; on click it injects the content script into the
// active tab (activeTab grants access at that moment) and sends it the
// selected address.
"use strict";

const ext = globalThis.browser ?? globalThis.chrome;

const MENU_ID = "aqd-preview-address";

function createMenus() {
  ext.contextMenus.removeAll(() => {
    ext.contextMenus.create(
      {
        id: MENU_ID,
        title: 'Preview "%s" on map',
        contexts: ["selection"],
      },
      () => void ext.runtime.lastError
    );
  });
}

ext.runtime.onInstalled.addListener(createMenus);
ext.runtime.onStartup.addListener(createMenus);

ext.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;
  const address = (info.selectionText ?? "").replace(/\s+/g, " ").trim();
  if (!address) return;

  try {
    // Always inject into the top frame, even if the selection was inside an
    // iframe — the panel floats over the whole page. content.js is idempotent.
    await ext.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["src/common/maps.js", "src/content/content.js"],
    });
    await ext.tabs.sendMessage(tab.id, { type: "aqd-show-panel", address });
  } catch (err) {
    // Injection is blocked on privileged pages (about:, chrome:, add-on
    // stores, …). Fall back to opening the full Maps page in a new tab.
    // URL building duplicated from src/common/maps.js on purpose: the
    // background cannot load classic-script helpers in both engines.
    console.warn("[address-quick-display] falling back to a Maps tab:", err);
    await ext.tabs.create({
      url: "https://www.google.com/maps?q=" + encodeURIComponent(address),
    });
  }
});
