// Shared by background, options and offscreen. Single source of truth for defaults.

export type FormatKey = "png" | "jpg" | "webp";

export const FORMATS: Record<FormatKey, { mime: string; ext: string; label: string }> = {
  png: { mime: "image/png", ext: "png", label: "PNG" },
  jpg: { mime: "image/jpeg", ext: "jpg", label: "JPG" },
  webp: { mime: "image/webp", ext: "webp", label: "WebP" },
};

export function isFormatKey(value: unknown): value is FormatKey {
  return value === "png" || value === "jpg" || value === "webp";
}

export interface Settings {
  menuMode: "submenu" | "single"; // submenu = choose each time, single = one item for the default format
  defaultFormat: FormatKey;
  jpgQuality: number; // 50–100
  webpQuality: number; // 50–100
  jpgBackground: string; // JPG has no transparency; transparent pixels get this color
  askWhereToSave: boolean; // on by default, like Chrome's own "Save image as"
}

export const DEFAULT_SETTINGS: Settings = {
  menuMode: "submenu",
  defaultFormat: "png",
  jpgQuality: 92,
  webpQuality: 92,
  jpgBackground: "#ffffff",
  askWhereToSave: true,
};

export async function getSettings(): Promise<Settings> {
  const stored = (await browser.storage.sync.get(DEFAULT_SETTINGS as unknown as Record<string, unknown>)) as Partial<Settings>;
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await browser.storage.sync.set({ [key]: value });
}
