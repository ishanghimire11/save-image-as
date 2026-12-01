import "@/assets/tailwind.css";
import { DEFAULT_SETTINGS, getSettings, saveSetting, type Settings } from "@/utils/settings";

type Key = keyof Settings;
const keys = Object.keys(DEFAULT_SETTINGS) as Key[];
const statusEl = document.getElementById("status")!;
let statusTimer: ReturnType<typeof setTimeout> | undefined;

function input(id: Key): HTMLInputElement | HTMLSelectElement {
  return document.getElementById(id) as HTMLInputElement | HTMLSelectElement;
}

function readField(id: Key): Settings[Key] {
  const el = input(id);
  if (el instanceof HTMLInputElement && el.type === "checkbox") return el.checked;
  if (el instanceof HTMLInputElement && el.type === "range") return Number(el.value);
  return el.value as Settings[Key];
}

function writeField(id: Key, value: Settings[Key]): void {
  const el = input(id);
  if (el instanceof HTMLInputElement && el.type === "checkbox") el.checked = Boolean(value);
  else el.value = String(value);
  const out = document.getElementById(`${id}Out`);
  if (out) out.textContent = String(value);
}

async function save(id: Key): Promise<void> {
  const value = readField(id);
  writeField(id, value);
  await saveSetting(id, value);
  statusEl.textContent = "Saved";
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (statusEl.textContent = ""), 1200);
}

for (const id of keys) {
  const el = input(id);
  // Save on "change" only: storage.sync limits writes per minute, and sliders fire "input" constantly.
  el.addEventListener("change", () => void save(id));
  if (el instanceof HTMLInputElement && el.type === "range") {
    el.addEventListener("input", () => writeField(id, Number(el.value)));
  }
}

async function renderSites(): Promise<void> {
  const list = document.getElementById("sites")!;
    // Only list sites the user granted, not ones built into the manifest (e.g. WXT's dev-server access).
  const builtIn = new Set(browser.runtime.getManifest().host_permissions ?? []);
  const { origins: all = [] } = await browser.permissions.getAll();
  const origins = all.filter((o) => !builtIn.has(o));
  list.replaceChildren();
  if (origins.length === 0) {
    const li = document.createElement("li");
    li.className = "muted py-3 text-sm";
    li.textContent = "None yet.";
    list.append(li);
    return;
  }
  for (const origin of origins) {
    const li = document.createElement("li");
    li.className = "flex items-center justify-between py-2";
    const code = document.createElement("code");
    code.className = "text-sm";
    code.textContent = origin === "<all_urls>" ? "All sites" : origin.replace(/\/\*$/, "");
    const btn = document.createElement("button");
    btn.className = "btn";
    btn.textContent = "Remove";
    btn.addEventListener("click", async () => {
      await browser.permissions.remove({ origins: [origin] });
      void renderSites();
    });
    li.append(code, btn);
    list.append(li);
  }
}

browser.permissions.onAdded.addListener(() => void renderSites());
browser.permissions.onRemoved.addListener(() => void renderSites());

void (async () => {
  const settings = await getSettings();
  keys.forEach((id) => writeField(id, settings[id]));
  await renderSites();
})();
