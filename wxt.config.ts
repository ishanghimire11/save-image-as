import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";

// See https://wxt.dev/api/config.html
// Version comes from package.json ("version").
export default defineConfig({
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: "Save Image As PNG, JPG & WebP",
    short_name: "Save Image As",
    description: "Right-click any image to save it as PNG, JPG or WebP. Works on AI-generated images too. Converted on your device, nothing uploaded.",
    minimum_chrome_version: "116",
    permissions: ["contextMenus", "downloads", "offscreen", "storage", "activeTab", "scripting"],    
    optional_host_permissions: ["<all_urls>"],
    action: { default_title: "Save Image As – settings" },
    icons: {
      16: "icon/16.png",
      32: "icon/32.png",
      48: "icon/48.png",
      128: "icon/128.png",
    },
  },
});
