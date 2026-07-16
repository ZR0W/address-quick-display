# Address Quick Display

A [Manifest V3](https://developer.chrome.com/docs/extensions/mv3/) browser extension for **desktop Firefox and Chromium** (Chrome, Edge, …). Select a street address on any webpage, right-click, choose **Preview "…" on map**, and a small floating Google-Maps panel appears next to the text — pan, zoom, drag it around, resize it, and close it without ever leaving the page.

**Maintainers & AI assistants:** see [AGENTS.md](AGENTS.md) for architecture, storage schema, debugging, constraints, and the phased roadmap.

## Features

- **Right-click preview** — select an address, right-click → *Preview "…" on map*. A floating panel opens near your selection with an interactive map (pan, zoom, satellite via the embed's own controls).
- **Movable panel** — drag it by the title bar, resize it from the bottom-right corner, close with ✕ or **Esc**. Your panel size is remembered.
- **⧉ Copy** the address, **↗ open** the full Google Maps page (your escape hatch to Street View and directions) in a new tab.
- **Toolbar popup** — click the extension icon to type or paste an address manually; your last search is restored next time.
- **Nothing runs until you ask** — no always-on content scripts, no host permissions; code is injected into a tab only when you use the context menu.

## Install (development — Firefox)

1. Open **about:debugging#/runtime/this-firefox**.
2. Click **Load Temporary Add-on…** and select **`manifest.json`** in this repo.
3. Select an address on any page, right-click, and choose **Preview "…" on map**.

Firefox loads this as a **temporary** add-on (it disappears when Firefox closes unless you sign/publish it via [addons.mozilla.org](https://addons.mozilla.org/)).

## Install (development — Chromium)

1. Open `chrome://extensions`, turn on **Developer mode**.
2. Click **Load unpacked** and select this repository folder (the directory containing `manifest.json`).
3. After code changes, click **Reload** on the extensions page.

## Privacy

- The map is the keyless Google Maps embed, so **addresses you preview or search are sent to Google** (that's what renders and geocodes the map). Nothing else leaves your browser.
- No analytics, no remote code, no host permissions. `storage` only holds your last popup search and preferred panel size.
- If injection is impossible (privileged pages like `about:` or extension stores), the extension falls back to opening the address on the full Google Maps page in a new tab.

## Testing (manual)

After loading/reloading the extension, spot-check:

- Select `1600 Pennsylvania Ave NW, Washington DC` on any page → right-click → preview: the panel opens near the selection with a marker on the White House.
- Drag, resize, ✕ and Esc close; ⧉ copies; ↗ opens Google Maps in a new tab.
- Preview a second, different selection: the same panel is reused and repositioned.
- Toolbar popup: search an address, close and reopen the popup — the map is restored.
- A strict-CSP site (e.g. github.com) still shows the map (the panel body is an extension page, exempt from page CSP).

Debug logging: in the page tab's console run `sessionStorage.setItem("aqd_debug","1")`, then trigger a preview and look for `[address-quick-display]` messages.

## Icons

PNG icons live under `icons/`. Regenerate with:

```bash
python3 scripts/generate-icons.py
```

## License

Add a `LICENSE` file when you decide how you want to distribute the project.
