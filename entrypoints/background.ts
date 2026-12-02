// Service worker: context menu, download, error badge.
// All image conversion happens locally in the offscreen document. Nothing is sent anywhere.
import { FORMATS, getSettings, isFormatKey, type FormatKey } from "@/utils/settings";
import { buildFilename } from "@/utils/filename";
import type { ConvertRequest, ConvertResponse, RetryRequest, RetryResponse } from "@/utils/messages";

const DEFAULT_TITLE = "Save Image As – settings";

// The tab and frame the user right-clicked in. Lets us read the image from inside the page if needed.
interface PageContext {
  tabId: number;
  frameId: number;
}

export default defineBackground(() => {
  // Listeners must be registered synchronously (this function can't be async).
  browser.runtime.onInstalled.addListener(() => void buildMenus());

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && (changes.menuMode || changes.defaultFormat)) void buildMenus();
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    const match = /^save-(png|jpg|webp)$/.exec(String(info.menuItemId));
    if (!match || !info.srcUrl) return;
    const page = tab?.id !== undefined ? { tabId: tab.id, frameId: info.frameId ?? 0 } : undefined;
    handleSave(info.srcUrl, match[1] as FormatKey, page).catch((err: Error) => showError(err.message, true));
  });

  browser.action.onClicked.addListener(() => void browser.runtime.openOptionsPage());

  // Retry requests from the grant page after the user allows access to a site.
  browser.runtime.onMessage.addListener((msg: RetryRequest, _sender, sendResponse: (r: RetryResponse) => void) => {
    if (msg?.target !== "background" || msg.type !== "retry") return;
    if (!isFormatKey(msg.formatKey)) {
      sendResponse({ ok: false, message: "Unknown format." });
      return;
    }
    handleSave(msg.srcUrl, msg.formatKey)
      .then(() => sendResponse({ ok: true }))
      .catch((err: Error) => {
        showError(err.message);
        sendResponse({ ok: false, message: err.message });
      });
    return true; // async response
  });
});

// ---------- Context menu ----------

async function buildMenus(): Promise<void> {
  const settings = await getSettings();
  await browser.contextMenus.removeAll();
  if (settings.menuMode === "single") {
    const f = FORMATS[settings.defaultFormat];
    browser.contextMenus.create({
      id: `save-${settings.defaultFormat}`,
      title: `Save image as ${f.label}`,
      contexts: ["image"],
    });
    return;
  }
  browser.contextMenus.create({ id: "root", title: "Save image as", contexts: ["image"] });
  for (const [key, f] of Object.entries(FORMATS)) {
    browser.contextMenus.create({ id: `save-${key}`, parentId: "root", title: f.label, contexts: ["image"] });
  }
}

// ---------- Save flow ----------

async function handleSave(srcUrl: string, formatKey: FormatKey, page?: PageContext): Promise<void> {
  const format = FORMATS[formatKey];
  const settings = await getSettings();
  const quality = (formatKey === "jpg" ? settings.jpgQuality : settings.webpQuality) / 100;
  const isBlob = srcUrl.startsWith("blob:");

  // 1. Normal route: the extension fetches the image itself.
  //    Skipped for blob: links (e.g. AI-generated images), which only the page itself can read.
  let result: ConvertResponse | null = isBlob
    ? null
    : await convert(srcUrl, format.mime, quality, settings.jpgBackground);

  // 2. Fallback: read the image from inside the page the user right-clicked.
  //    Works for blob: images and images that need the site's login. Uses the activeTab access from the click.
  const blocked = !result || (!result.ok && (result.code === "FETCH_FAILED" || result.code === "HTTP_ERROR"));
  if (blocked && page) {
    const dataUrl = await readInPage(srcUrl, page);
    if (dataUrl) result = await convert(dataUrl, format.mime, quality, settings.jpgBackground);
  }

  if (!result) {
    throw new Error(
      "This image only exists inside the page (common with AI-generated images), and the page didn't let us read it. Try the site's own download button."
    );
  }

  // 3. Last resort for normal links: ask for access to this one site.
  if (!result.ok && result.code === "FETCH_FAILED" && /^https?:/.test(srcUrl)) {
    const originPattern = `${new URL(srcUrl).origin}/*`;
    const granted = await browser.permissions.contains({ origins: [originPattern] });
    if (!granted) {
      await openGrantPage(srcUrl, formatKey, originPattern);
      return;
    }
  }

  if (!result.ok) {
    if (srcUrl.startsWith("file:")) {
      throw new Error(
        'Chrome blocks extensions from reading files on your computer. To allow it: chrome://extensions → Save Image As → Details → turn on "Allow access to file URLs".'
      );
    }
    throw new Error(result.message || "Could not convert this image.");
  }

  await browser.downloads.download({
    url: result.dataUrl,
    filename: buildFilename(srcUrl, format.ext),
    saveAs: settings.askWhereToSave,
    conflictAction: "uniquify",
  });
  clearError();
}

// Ask the offscreen document to fetch + convert. srcUrl can be a normal link or a data: URL.
async function convert(srcUrl: string, mime: string, quality: number, background: string): Promise<ConvertResponse> {
  await ensureOffscreen();
  const request: ConvertRequest = { target: "offscreen", type: "convert", srcUrl, mime, quality, background };
  const response = (await browser.runtime.sendMessage(request)) as ConvertResponse | undefined;
  if (!response) throw new Error("The converter did not respond. Please try again.");
  return response;
}

// Read the image from inside the page (as a data: URL). Returns null if the page won't allow it.
async function readInPage(srcUrl: string, page: PageContext): Promise<string | null> {
  // ISOLATED = our own sandbox in the page (safe from the page's scripts and rules); MAIN = the page itself.
  for (const world of ["ISOLATED", "MAIN"] as const) {
    try {
      const [injection] = await browser.scripting.executeScript({
        target: { tabId: page.tabId, frameIds: [page.frameId] },
        world,
        args: [srcUrl],
        func: async (url: string) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return null;
            const blob = await res.blob();
            return await new Promise<string | null>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(blob);
            });
          } catch {
            return null;
          }
        },
      });
      if (typeof injection?.result === "string") return injection.result;
    } catch {
      // No access to this tab or frame: try the next way.
    }
  }
  return null;
}

// ---------- Offscreen document (does the conversion) ----------

let creatingOffscreen: Promise<void> | null = null;

async function ensureOffscreen(): Promise<void> {
  const existing = await browser.runtime.getContexts({ contextTypes: [browser.runtime.ContextType.OFFSCREEN_DOCUMENT] });
  if (existing.length > 0) return;
  creatingOffscreen ??= browser.offscreen
    .createDocument({
      url: "offscreen.html",
      reasons: [browser.offscreen.Reason.BLOBS],
      justification: "Decode the image and re-encode it in the chosen format, locally.",
    })
    .finally(() => {
      creatingOffscreen = null;
    });
  await creatingOffscreen;
}

// ---------- Helpers ----------

async function openGrantPage(srcUrl: string, formatKey: FormatKey, originPattern: string): Promise<void> {
  const params = new URLSearchParams({ srcUrl, formatKey, origin: originPattern });
  await openPopup(`${browser.runtime.getURL("/grant.html")}?${params}`, 460, 360);
}

// Opens a small popup window centred over the browser window the user is looking at.
async function openPopup(url: string, width: number, height: number): Promise<void> {
  const win = await browser.windows.getLastFocused().catch(() => undefined);
  const left = win?.left !== undefined && win.width ? Math.round(win.left + (win.width - width) / 2) : undefined;
  const top = win?.top !== undefined && win.height ? Math.round(win.top + (win.height - height) / 3) : undefined;
  await browser.windows.create({ url, type: "popup", width, height, left, top });
}

function showError(message: string, openWindow = false): void {
  void browser.action.setBadgeBackgroundColor({ color: "#c62828" });
  void browser.action.setBadgeText({ text: "!" });
  void browser.action.setTitle({ title: `Last save failed: ${message}` });
  if (openWindow) {
    // Make the error visible even if the toolbar icon isn't pinned.
    const params = new URLSearchParams({ message });
    void openPopup(`${browser.runtime.getURL("/notice.html")}?${params}`, 460, 260);
  }
}

function clearError(): void {
  void browser.action.setBadgeText({ text: "" });
  void browser.action.setTitle({ title: DEFAULT_TITLE });
}