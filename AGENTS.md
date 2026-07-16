# Agent guide (maintainers & AI assistants)

This document orients anyone (including automated coding agents) who opens this repository so work can continue without rediscovering context.

## Purpose

**Address Quick Display** is a Manifest V3 Web Extension for **Firefox and Chromium** (desktop). The user selects an address on any webpage, right-clicks, and picks **Preview "…" on map** — a small floating map panel appears near the selection, powered by the keyless Google Maps embed. The panel can be dragged, resized, and closed; buttons copy the address or open the full Google Maps page. A toolbar popup offers the same preview for a manually typed/pasted address.

Nothing runs automatically on pages: the content script is injected **only** when the user picks the context-menu item (via `activeTab` + `scripting`). There are **no host permissions**.

Human-facing overview: [README.md](README.md).

## Repository map

| Path | Role |
|------|------|
| [manifest.json](manifest.json) | MV3 manifest: permissions, background (both `service_worker` for Chromium and `scripts` for Firefox), action popup, `web_accessible_resources` for the panel page, Firefox `browser_specific_settings`. |
| [src/background/background.js](src/background/background.js) | Creates the selection context menu; on click injects `maps.js` + `content.js` into the top frame and messages it the selected address. Falls back to opening a Maps tab on privileged pages where injection is blocked. |
| [src/content/content.js](src/content/content.js) | Idempotent (guarded by `window.__aqdLoaded`). Builds the floating panel: title bar (drag handle, copy, open-in-Maps, close), extension-page iframe body, corner resize handle. Esc closes. Panel size persisted in `storage.local`. |
| [src/panel/panel.html](src/panel/panel.html) / [panel.js](src/panel/panel.js) / [panel.css](src/panel/panel.css) | Extension page shown inside the panel iframe; reads `?q=` and embeds the Google map. Exists so the map loads even on host pages with strict CSP (extension frames bypass page CSP). |
| [src/popup/popup.html](src/popup/popup.html) / [popup.js](src/popup/popup.js) / [popup.css](src/popup/popup.css) | Toolbar popup: address input, inline map, copy / open-in-Maps buttons. Last query persisted in `storage.sync`. |
| [src/common/maps.js](src/common/maps.js) | `AQD_MAPS.cleanAddress / buildEmbedUrl / buildMapsPageUrl`. The single seam for the map provider. |
| [icons/](icons/) | Toolbar/store icons. Regenerate with `python3 scripts/generate-icons.py` (stdlib-only PNG writer). |
| [scripts/package-for-store.py](scripts/package-for-store.py) | Builds the AMO/Chrome store zip under `dist/` (stdlib-only; forward-slash entries, manifest at zip root). |
| [docs/store-listing.md](docs/store-listing.md) | AMO submission checklist: permission justifications, data-collection answers, reviewer notes. |

## Architecture (runtime)

```mermaid
flowchart LR
  subgraph ext [Extension]
    bg[background.js\ncontext menu]
    cs[content.js\nfloating panel]
    panel[panel.html\nextension iframe]
    popup[popup.js]
  end
  page[any web page]
  gmaps[maps.google.com embed]
  bg -- scripting.executeScript + sendMessage --> cs
  cs -- injects panel into --> page
  cs -- iframe --> panel
  panel -- iframe --> gmaps
  popup -- iframe --> gmaps
```

1. `background.js` registers the menu (`contexts: ["selection"]`, id `aqd-preview-address`) on install/startup via `contextMenus.removeAll` + `create` (idempotent).
2. On click it injects `src/common/maps.js` then `src/content/content.js` into the **top frame** (`activeTab` grants access; no host permissions), then sends `{ type: "aqd-show-panel", address }`. The address comes from `info.selectionText`, which the browser captured at click time — no DOM reading needed.
3. `content.js` positions the panel near the selection rect (flips above if it would overflow, clamps to the viewport), or centers it if no rect is available.
4. The panel body is an iframe to `panel.html?q=<address>` — an extension page, so the host page's CSP cannot block it — which itself embeds `https://maps.google.com/maps?q=…&output=embed`. Google geocodes the query; pan/zoom/satellite come free with the embed.
5. Drag/resize listeners live on `window`, and a transparent full-viewport shield (`.aqd-shield`) is raised for the duration of the gesture so the map iframe cannot swallow `pointermove` events mid-drag.

## Settings / storage schema

| Area | Key | Meaning |
|------|-----|---------|
| `storage.local` | `aqdPanelSize` | `{ w, h }` — last panel size, restored on next preview |
| `storage.sync` | `aqdLastQuery` | last popup search, restored when the popup reopens |

## Cross-browser API usage

Scripts use **`const ext = globalThis.browser ?? globalThis.chrome`**. The manifest declares **both** `background.service_worker` (Chromium) and `background.scripts` (Firefox event page). Keep `strict_min_version` at Firefox 121 (MV3 event pages + `contextMenus`).

URL building lives in [src/common/maps.js](src/common/maps.js); the **one** deliberate duplication is the fallback Maps-tab URL in `background.js`, because the background context cannot load classic-script helpers the same way in both engines. If you change URL formats, change both.

Namespace everything page-visible with the **`aqd-`** prefix (classes, style tag id, message types) to avoid collisions with host pages.

## How to run & test

### Firefox (primary target)

1. `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `manifest.json`.
2. Open any article/business page, select an address (e.g. `1600 Pennsylvania Ave NW, Washington DC`), right-click → **Preview "…" on map**.
3. Exercise: drag by title bar, resize from bottom-right corner, ⧉ copy, ↗ open in Maps, ✕ / Esc close. Reopen with a different selection — the panel is reused and repositioned.
4. Toolbar popup: type an address, **Go**; close and reopen the popup — the last search should restore.
5. Temporary add-ons disappear when Firefox closes; reload after code changes.

### Chromium (Chrome / Edge)

1. `chrome://extensions` → Developer mode → **Load unpacked** → repo root.
2. Same smoke test. **Reload** the extension after code changes.

### Debugging

- In the page tab console: `sessionStorage.setItem("aqd_debug", "1")`, reopen the panel, look for `[address-quick-display]` logs. Clear with `removeItem`.
- If the menu item is missing: check the background console (Firefox: about:debugging → Inspect; Chromium: service worker link on the extensions page) for `contextMenus` errors.
- If the panel appears but the map area stays gray: open the panel iframe URL (`…/src/panel/panel.html?q=test`) directly in a tab; if the embed fails there, Google's `output=embed` endpoint is the suspect (see Constraints).
- On privileged pages (about:, chrome:, addons store, PDF viewer) injection is expected to fail — the fallback opens a Google Maps tab instead.

## Constraints (do not regress without intent)

- **Permissions:** stay at `contextMenus, activeTab, scripting, clipboardWrite, storage` and **no `host_permissions`**. Any always-on content script (e.g. future auto-detect) must be an explicit opt-in and a conscious permissions change documented in README.
- **Privacy:** the only network traffic is the Google Maps embed itself — i.e. previewed/searched addresses go to Google. No other telemetry, no remote code. If you add a provider or analytics, update [README.md](README.md).
- **Map provider risk:** `output=embed` is an unofficial (but ancient and widely used) keyless endpoint. If it breaks, swap the provider inside [src/common/maps.js](src/common/maps.js) — options: Google Maps Embed API with a user-supplied key, or bundled Leaflet + OSM tiles + Nominatim geocoding.
- **Payload:** no frameworks, no build step; the repo root loads directly as an unpacked extension.

## Roadmap (agreed with the owner, in order)

1. **Phase 2 — selection button:** selecting text shows a small 📍 button near the selection (opt-in; requires an always-on content script and broader permissions).
2. **Phase 3 — auto-detect + hover:** regex-based address detection with underlines and hover preview (opt-in; expect false positives, US/CA-centric).
3. **Provider toggle:** Leaflet + OpenStreetMap backend behind a settings switch for a Google-free mode.

## Shipping

- Bump `version` in [manifest.json](manifest.json).
- `python3 scripts/package-for-store.py` → zip under `dist/` (git-ignored) with the manifest at the zip root and forward-slash entry names (AMO rejects backslash zips). `--firefox` strips the Chrome-only `background.service_worker` key if a store scan ever demands it.
- Pre-validate with `npx addons-linter dist/<zip>` (0 errors; `service_worker` warnings are expected).
- AMO submission answers (permissions, data collection = none, Google-embed reviewer note): [docs/store-listing.md](docs/store-listing.md). Keep `data_collection_permissions` in the manifest in sync with reality if telemetry/analytics are ever added.
