import "@/assets/tailwind.css";
import { fitWindowToContent } from "@/utils/fit-window";
import type { RetryRequest, RetryResponse } from "@/utils/messages";

const params = new URLSearchParams(location.search);
const srcUrl = params.get("srcUrl") ?? "";
const formatKey = params.get("formatKey") ?? "";
const origin = params.get("origin") ?? "";

const statusEl = document.getElementById("status")!;
try {
  document.getElementById("site")!.textContent = new URL(srcUrl).hostname;
} catch {
  // keep the generic label
}

async function requestAndRetry(origins: string[]): Promise<void> {
  const granted = await browser.permissions.request({ origins });
  if (!granted) {
    statusEl.textContent = "Access was not granted. The image was not saved.";
    return;
  }
  statusEl.textContent = "Saving…";
  const request: RetryRequest = { target: "background", type: "retry", srcUrl, formatKey };
  const res = (await browser.runtime.sendMessage(request)) as RetryResponse | undefined;
  if (res?.ok) {
    window.close();
  } else {
    statusEl.textContent = (res && !res.ok && res.message) || "Something went wrong. Please try again.";
  }
}

document.getElementById("allow-site")!.addEventListener("click", () => void requestAndRetry([origin]));
document.getElementById("allow-all")!.addEventListener("click", () => void requestAndRetry(["<all_urls>"]));
document.getElementById("cancel")!.addEventListener("click", () => window.close());

void fitWindowToContent();
