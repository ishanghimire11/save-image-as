# Save Image As PNG, JPG & WebP – Private

Chrome extension (WXT + TypeScript + Tailwind v4). Right-click any image → save as PNG, JPG or WebP, converted on the device.

## First-time setup (Bun)

```sh
cd save-image-as
bun add -d wxt typescript tailwindcss @tailwindcss/vite
```

That installs the latest versions, writes `bun.lock`, and runs `wxt prepare` (creates `.wxt/` with types).
If `bun run compile` later says `browser` or `defineBackground` is unknown, run `bunx wxt prepare` once.

## Daily commands

| Command | What it does |
| --- | --- |
| `bun run dev` | Opens a fresh Chrome window with the extension loaded; reloads on every save |
| `bun run compile` | Type-checks everything |
| `bun run build` | Production build in `.output/chrome-mv3/` (also works for Edge) |
| `bun run zip` | Store-ready zip in `.output/` |

In the dev window, go to any website and right-click an image. The first tab is blank; that's normal.
Clicking the toolbar icon opens the settings tab (there is no popup).

Firefox: not yet. It doesn't support offscreen documents, so it needs a small change first.

## Structure

```
wxt.config.ts               manifest + Tailwind plugin
entrypoints/background.ts   right-click menu, download, error badge
entrypoints/offscreen/      fetch + decode + re-encode (local)
entrypoints/options/        settings page
entrypoints/grant/          "allow this site" prompt
utils/                      shared settings, message types, filename helper
assets/tailwind.css         Tailwind + a few component classes
public/icon/                icons
```
