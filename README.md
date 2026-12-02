# Save Image As PNG, JPG & WebP

A Chrome extension that adds **Save image as → PNG / JPG / WebP** to the right-click menu on any image.
Images are converted on your device. Nothing is uploaded, tracked or collected.

Built to work where similar extensions fail without telling you:

- **AI-generated images** (ChatGPT and similar) that only exist inside the page (`blob:` URLs)
- **Sites that block extensions from reading images** (Pinterest, Etsy, Reddit, …). You're asked once per site instead of nothing happening.
- **Images behind a login**
- **SVGs**, saved at a sharp size (at least 2× and at least 512 px wide)
- **Clear errors**: if an image can't be saved, a small window explains why

<!-- Chrome Web Store link goes here once published -->

## Features

| Setting | Default | Notes |
| --- | --- | --- |
| Menu style | Submenu (PNG / JPG / WebP) | Or a single "Save image as PNG" item for your default format |
| Ask where to save | On | Off saves straight to Downloads |
| JPG quality | 92 | 50–100 |
| WebP quality | 92 | 50–100 |
| JPG background | White | JPG has no transparency, so transparent areas get this color |

Other behaviour:

- File names come from the original URL (`photo.final.webp?w=200` → `photo.final.png`); duplicates get a number added
- PNG and WebP keep transparency
- Animated GIFs save as their first frame
- Light and dark mode follow your system

## How a save works

```
right-click → background.ts
  1. Offscreen document fetches the image and converts it on a canvas
  2. Blocked? Read the image from inside the page instead (blob: and login-only images)
  3. Still blocked? Open the "Allow this site" prompt, then retry
  4. Download the converted file, or show an error window explaining why it failed
```

## Permissions

| Permission | Why |
| --- | --- |
| `contextMenus` | The right-click menu |
| `downloads` | Saving the converted file |
| `offscreen` | Converting images with a canvas (service workers can't) |
| `storage` | Your settings, synced across your Chrome profile |
| `activeTab` + `scripting` | Reading an image from the page you right-clicked, only after you click |
| `<all_urls>` (optional) | Never granted at install. Requested **one site at a time**, only when that site blocks image access and you click "Allow". You can remove sites in settings. |

No analytics, no remote code, no servers. See [PRIVACY.md](PRIVACY.md).

## Development

Stack: [WXT](https://wxt.dev) · TypeScript · Tailwind CSS v4 · Bun. Manifest V3, Chrome 116+.


## License

All rights reserved.