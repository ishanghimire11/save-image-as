import "@/assets/tailwind.css";
import { DEFAULT_SETTINGS, FORMATS, getSettings, isFormatKey, saveSetting, type Settings } from "@/utils/settings";

type Key = keyof Settings;
const keys = Object.keys(DEFAULT_SETTINGS) as Key[];

const toast = document.getElementById("toast")!;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

// Every control uses name="<setting key>". Radios share the name; the rest are single inputs.
function controls(id: Key): HTMLInputElement[] {
  return [...document.querySelectorAll<HTMLInputElement>(`input[name="${id}"]`)];
}

function readField(id: Key): Settings[Key] {
  const els = controls(id);
  const first = els[0]!;
  if (first.type === "radio") return (els.find((el) => el.checked)?.value ?? DEFAULT_SETTINGS[id]) as Settings[Key];
  if (first.type === "checkbox") return first.checked;
  if (first.type === "range") return Number(first.value);
  return first.value as Settings[Key];
}

function writeField(id: Key, value: Settings[Key]): void {
  for (const el of controls(id)) {
    if (el.type === "radio") el.checked = el.value === value;
    else if (el.type === "checkbox") el.checked = Boolean(value);
    else el.value = String(value);
  }
  const out = document.querySelector(`[data-out="${id}"]`);
  if (out) out.textContent = String(value);
  syncUi();
}

// Bits of UI that depend on more than one setting.
function syncUi(): void {
  const single = readField("menuMode") === "single";
  document.getElementById("defaultFormatRow")!.hidden = !single;

  const fmt = readField("defaultFormat");
  document.getElementById("singlePreviewFormat")!.textContent = isFormatKey(fmt) ? FORMATS[fmt].label : "PNG";

  const bg = String(readField("jpgBackground")).toLowerCase();
  const custom = document.querySelector<HTMLElement>(".swatch-custom")!;
  let preset = false;
  for (const sw of document.querySelectorAll<HTMLElement>(".swatch[data-color]")) {
    const on = sw.dataset.color === bg;
    sw.setAttribute("aria-pressed", String(on));
    preset ||= on;
  }
  custom.setAttribute("aria-pressed", String(!preset));
  custom.style.backgroundColor = preset ? "" : bg;
}

function showSaved(): void {
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 1400);
}

async function save(id: Key): Promise<void> {
  const value = readField(id);
  writeField(id, value);
  await saveSetting(id, value);
  showSaved();
}

for (const id of keys) {
  for (const el of controls(id)) {
    // Save on "change" only: storage.sync limits writes per minute, and sliders fire "input" constantly.
    el.addEventListener("change", () => void save(id));
    if (el.type === "range") el.addEventListener("input", () => writeField(id, Number(el.value)));
  }
}

for (const sw of document.querySelectorAll<HTMLButtonElement>(".swatch[data-color]")) {
  sw.addEventListener("click", () => {
    writeField("jpgBackground", sw.dataset.color!);
    void save("jpgBackground");
  });
}

document.getElementById("reset")!.addEventListener("click", async () => {
  await browser.storage.sync.set(DEFAULT_SETTINGS as unknown as Record<string, unknown>);
  keys.forEach((id) => writeField(id, DEFAULT_SETTINGS[id]));
  showSaved();
});

async function renderSites(): Promise<void> {
  const list = document.getElementById("sites")!;
  // Only list sites the user granted, not ones built into the manifest (e.g. WXT's dev-server access).
  const builtIn = new Set(browser.runtime.getManifest().host_permissions ?? []);
  const { origins: all = [] } = await browser.permissions.getAll();
  const origins = all.filter((o) => !builtIn.has(o));
  list.replaceChildren();

  if (origins.length === 0) {
    const li = document.createElement("li");
    li.className = "muted px-4 py-6 text-center text-sm";
    li.textContent = "No sites yet. You'll be asked the first time a site needs it.";
    list.append(li);
    return;
  }

  for (const origin of origins) {
    const label = origin === "<all_urls>" ? "All sites" : origin.replace(/^\*?:?\/\//, "").replace(/^https?:\/\//, "").replace(/\/\*$/, "");
    const li = document.createElement("li");
    li.className = "flex items-center justify-between gap-3 px-4 py-2.5";

    const left = document.createElement("span");
    left.className = "flex min-w-0 items-center gap-3";
    const avatar = document.createElement("span");
    avatar.className = "site-avatar";
    avatar.textContent = origin === "<all_urls>" ? "★" : (label.replace(/^www\./, "")[0] ?? "?").toUpperCase();
    const name = document.createElement("span");
    name.className = "truncate text-sm";
    name.textContent = label;
    left.append(avatar, name);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-sm";
    btn.textContent = "Remove";
    btn.addEventListener("click", async () => {
      await browser.permissions.remove({ origins: [origin] });
      void renderSites();
    });

    li.append(left, btn);
    list.append(li);
  }
}

browser.permissions.onAdded.addListener(() => void renderSites());
browser.permissions.onRemoved.addListener(() => void renderSites());

document.getElementById("version")!.textContent = `Version ${browser.runtime.getManifest().version}`;

void (async () => {
  const settings = await getSettings();
  keys.forEach((id) => writeField(id, settings[id]));
  await renderSites();
})();