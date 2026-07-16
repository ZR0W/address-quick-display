// Injected on demand by the background script when the user picks
// "Preview … on map" from the context menu (never auto-loaded).
// Builds a floating, draggable, resizable panel whose body is an
// extension-page iframe (src/panel/panel.html) so page CSP cannot block the
// embedded map. Expects src/common/maps.js to be injected first (AQD_MAPS).
(() => {
  "use strict";

  if (window.__aqdLoaded) return;
  window.__aqdLoaded = true;

  const ext = globalThis.browser ?? globalThis.chrome;

  const DEBUG = (() => {
    try {
      return sessionStorage.getItem("aqd_debug") === "1";
    } catch {
      return false;
    }
  })();
  const log = (...args) => DEBUG && console.log("[address-quick-display]", ...args);

  const MIN_W = 260;
  const MIN_H = 220;
  const DEFAULT_W = 380;
  const DEFAULT_H = 320;
  const MARGIN = 8; // keep-away distance from viewport edges

  let panel = null;
  let titleEl = null;
  let frameEl = null;
  let currentAddress = "";

  function injectStylesOnce() {
    if (document.getElementById("aqd-style")) return;
    const style = document.createElement("style");
    style.id = "aqd-style";
    style.textContent = `
      .aqd-panel {
        position: fixed !important;
        z-index: 2147483647 !important;
        display: flex !important;
        flex-direction: column !important;
        background: #ffffff !important;
        color: #202124 !important;
        border: 1px solid #dadce0 !important;
        border-radius: 10px !important;
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35) !important;
        overflow: hidden !important;
        font: 13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif !important;
        box-sizing: border-box !important;
      }
      .aqd-titlebar {
        display: flex !important;
        align-items: center !important;
        gap: 4px !important;
        padding: 6px 8px !important;
        background: #f1f3f4 !important;
        border-bottom: 1px solid #dadce0 !important;
        cursor: move !important;
        user-select: none !important;
        touch-action: none !important;
      }
      .aqd-title {
        flex: 1 1 auto !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        white-space: nowrap !important;
        font-weight: 600 !important;
        font-size: 12px !important;
        color: #202124 !important;
      }
      .aqd-btn {
        flex: 0 0 auto !important;
        width: 24px !important;
        height: 24px !important;
        padding: 0 !important;
        margin: 0 !important;
        border: none !important;
        border-radius: 5px !important;
        background: transparent !important;
        color: #444746 !important;
        font: 14px/24px system-ui, sans-serif !important;
        text-align: center !important;
        cursor: pointer !important;
      }
      .aqd-btn:hover { background: #dde1e4 !important; }
      .aqd-frame {
        flex: 1 1 auto !important;
        width: 100% !important;
        border: none !important;
        background: #e8eaed !important;
      }
      .aqd-resize {
        position: absolute !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 18px !important;
        height: 18px !important;
        cursor: nwse-resize !important;
        touch-action: none !important;
        background:
          linear-gradient(135deg, transparent 50%, #9aa0a6 50%, #9aa0a6 60%,
            transparent 60%, transparent 70%, #9aa0a6 70%, #9aa0a6 80%, transparent 80%) !important;
      }
      .aqd-shield {
        position: fixed !important;
        inset: 0 !important;
        z-index: 2147483647 !important;
        background: transparent !important;
      }
    `;
    (document.head ?? document.documentElement).appendChild(style);
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }

  function selectionAnchorRect() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (rect.width || rect.height || rect.top || rect.left) return rect;
    }
    return null;
  }

  function positionNearSelection(width, height) {
    const rect = selectionAnchorRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left, top;
    if (rect) {
      left = rect.left;
      top = rect.bottom + MARGIN;
      if (top + height > vh - MARGIN) top = rect.top - height - MARGIN; // flip above
    } else {
      left = (vw - width) / 2;
      top = (vh - height) / 2;
    }
    panel.style.setProperty("left", clamp(left, MARGIN, vw - width - MARGIN) + "px", "important");
    panel.style.setProperty("top", clamp(top, MARGIN, vh - height - MARGIN) + "px", "important");
  }

  function flashButton(btn, glyph) {
    const original = btn.textContent;
    btn.textContent = glyph;
    setTimeout(() => {
      btn.textContent = original;
    }, 1200);
  }

  async function copyAddress(btn) {
    try {
      await navigator.clipboard.writeText(currentAddress);
      flashButton(btn, "✓");
    } catch (err) {
      log("clipboard write failed", err);
      flashButton(btn, "✗");
    }
  }

  function savePanelSize() {
    try {
      ext.storage.local.set({
        aqdPanelSize: { w: panel.offsetWidth, h: panel.offsetHeight },
      });
    } catch (err) {
      log("could not persist panel size", err);
    }
  }

  // Shared pointer-drag helper. Listeners live on window and a transparent
  // full-viewport shield is raised during the drag so the map iframe cannot
  // swallow pointermove events mid-gesture.
  function trackPointer(handle, cursor, onMove, onEnd) {
    handle.addEventListener("pointerdown", (down) => {
      if (down.button !== 0 || down.target.closest(".aqd-btn")) return;
      down.preventDefault();
      const shield = document.createElement("div");
      shield.className = "aqd-shield";
      shield.style.setProperty("cursor", cursor, "important");
      document.documentElement.appendChild(shield);
      const move = (ev) => onMove(ev, down);
      const end = () => {
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", end, true);
        window.removeEventListener("pointercancel", end, true);
        shield.remove();
        onEnd?.();
      };
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerup", end, true);
      window.addEventListener("pointercancel", end, true);
    });
  }

  function onKeyDown(ev) {
    if (ev.key === "Escape" && panel) closePanel();
  }

  function closePanel() {
    panel?.remove();
    panel = null;
    titleEl = null;
    frameEl = null;
    document.removeEventListener("keydown", onKeyDown, true);
    log("panel closed");
  }

  function buildPanel() {
    injectStylesOnce();

    panel = document.createElement("div");
    panel.className = "aqd-panel";

    const titlebar = document.createElement("div");
    titlebar.className = "aqd-titlebar";

    titleEl = document.createElement("span");
    titleEl.className = "aqd-title";

    const copyBtn = document.createElement("button");
    copyBtn.className = "aqd-btn";
    copyBtn.textContent = "⧉";
    copyBtn.title = "Copy address";
    copyBtn.addEventListener("click", () => copyAddress(copyBtn));

    const openBtn = document.createElement("button");
    openBtn.className = "aqd-btn";
    openBtn.textContent = "↗";
    openBtn.title = "Open in Google Maps";
    openBtn.addEventListener("click", () => {
      window.open(globalThis.AQD_MAPS.buildMapsPageUrl(currentAddress), "_blank", "noopener");
    });

    const closeBtn = document.createElement("button");
    closeBtn.className = "aqd-btn";
    closeBtn.textContent = "✕";
    closeBtn.title = "Close (Esc)";
    closeBtn.addEventListener("click", closePanel);

    titlebar.append(titleEl, copyBtn, openBtn, closeBtn);

    frameEl = document.createElement("iframe");
    frameEl.className = "aqd-frame";

    const resizeHandle = document.createElement("div");
    resizeHandle.className = "aqd-resize";

    panel.append(titlebar, frameEl, resizeHandle);

    trackPointer(titlebar, "move", (ev, down) => {
      const startLeft = down.aqdLeft ?? (down.aqdLeft = panel.offsetLeft);
      const startTop = down.aqdTop ?? (down.aqdTop = panel.offsetTop);
      const left = startLeft + (ev.clientX - down.clientX);
      const top = startTop + (ev.clientY - down.clientY);
      panel.style.setProperty(
        "left",
        clamp(left, MARGIN, window.innerWidth - panel.offsetWidth - MARGIN) + "px",
        "important"
      );
      panel.style.setProperty(
        "top",
        clamp(top, MARGIN, window.innerHeight - panel.offsetHeight - MARGIN) + "px",
        "important"
      );
    });

    trackPointer(
      resizeHandle,
      "nwse-resize",
      (ev, down) => {
        const startW = down.aqdW ?? (down.aqdW = panel.offsetWidth);
        const startH = down.aqdH ?? (down.aqdH = panel.offsetHeight);
        const w = clamp(startW + (ev.clientX - down.clientX), MIN_W, window.innerWidth - 2 * MARGIN);
        const h = clamp(startH + (ev.clientY - down.clientY), MIN_H, window.innerHeight - 2 * MARGIN);
        panel.style.setProperty("width", w + "px", "important");
        panel.style.setProperty("height", h + "px", "important");
      },
      savePanelSize
    );

    document.documentElement.appendChild(panel);
    document.addEventListener("keydown", onKeyDown, true);
  }

  async function savedPanelSize() {
    try {
      const { aqdPanelSize } = await ext.storage.local.get("aqdPanelSize");
      if (aqdPanelSize?.w && aqdPanelSize?.h) return aqdPanelSize;
    } catch (err) {
      log("could not read saved panel size", err);
    }
    return { w: DEFAULT_W, h: DEFAULT_H };
  }

  async function showPanel(address) {
    currentAddress = globalThis.AQD_MAPS.cleanAddress(address);
    if (!currentAddress) return;
    if (!panel) buildPanel();

    const { w, h } = await savedPanelSize();
    const width = clamp(w, MIN_W, window.innerWidth - 2 * MARGIN);
    const height = clamp(h, MIN_H, window.innerHeight - 2 * MARGIN);
    panel.style.setProperty("width", width + "px", "important");
    panel.style.setProperty("height", height + "px", "important");

    titleEl.textContent = currentAddress;
    titleEl.title = currentAddress;
    frameEl.src =
      ext.runtime.getURL("src/panel/panel.html") + "?q=" + encodeURIComponent(currentAddress);
    positionNearSelection(width, height);
    log("panel shown for:", currentAddress);
  }

  ext.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "aqd-show-panel" && msg.address) showPanel(msg.address);
  });
})();
