# Firefox Add-ons (AMO) submission checklist

Use this when filling in the listing and questionnaires on
[addons.mozilla.org](https://addons.mozilla.org/developers/). A Chrome Web
Store submission can reuse the same answers.

## Summary for reviewers

- **Single purpose:** Preview a user-selected street address on a small floating map panel, on demand.
- **Nothing runs automatically:** there are **no `host_permissions`** and no always-on content scripts. Code is injected into a tab only when the user clicks the *Preview "…" on map* context-menu item.
- **Remote content, not remote code:** the panel and popup embed the public Google Maps iframe (`https://maps.google.com/maps?q=…&output=embed`) to render the map. This is display-only remote **content** in a sandboxed iframe; no remote scripts are fetched or executed in the extension's context, and there is no code generation (`eval`, `new Function`) anywhere.
- **No build step:** the uploaded zip contains the plain, unminified source files — source-code submission is not required.

## Permission justifications

| Permission | Why |
|------------|-----|
| `contextMenus` | Adds the *Preview "…" on map* item shown when text is selected. |
| `activeTab` | Grants one-off access to the current tab **only** when the user invokes the menu item, instead of blanket host permissions. |
| `scripting` | Injects the panel content script on demand (paired with `activeTab`). |
| `clipboardWrite` | The panel's ⧉ button copies the previewed address. |
| `storage` | Persists the preferred panel size (`storage.local`) and the popup's last search (`storage.sync`). Nothing else is stored. |

## Data collection (Firefox data-consent questionnaire)

- **None.** Declared in the manifest: `browser_specific_settings.gecko.data_collection_permissions.required = ["none"]`.
- The only network traffic is the Google Maps embed itself, i.e. the address the user chose to preview is sent to Google to render the map. This is disclosed in [README.md](../README.md#privacy). No analytics, no telemetry, no accounts.

## Suggested store description (short)

Select an address on any page, right-click, and preview it on a small floating map — drag it, resize it, zoom around, copy the address, or jump to full Google Maps. A toolbar popup handles typed/pasted addresses. Runs only when you ask: no site access is granted until you use the menu.

## Assets to prepare before submission

- **Screenshots:** the floating panel anchored to a selected address on an article page; the toolbar popup with a searched address.
- **Icon:** already supplied via `icons/` (16, 48, 128) in the manifest.

## Testing notes for QA

Load the zip (or repo root) as a temporary add-on, select `1600 Pennsylvania Ave NW, Washington DC` on any page, right-click → *Preview "…" on map*: panel opens with the map; drag/resize/copy/open/close all work; popup search restores its last query after reopening.
