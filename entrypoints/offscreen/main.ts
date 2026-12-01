// Offscreen document: fetch the image, decode it, re-encode it in the chosen format.
// Everything happens in this browser. The only network call is fetching the image itself.
import type { ConvertErrorCode, ConvertRequest, ConvertResponse } from "@/utils/messages";

const SVG_MIN_WIDTH = 512; // SVGs are vectors: render them at a useful size
const MAX_PIXELS = 268_000_000; // guard against absurd canvases (~16k x 16k)

class ConvertError extends Error {
  constructor(public code: ConvertErrorCode, message: string) {
    super(message);
  }
}

browser.runtime.onMessage.addListener((msg: ConvertRequest, _sender, sendResponse: (r: ConvertResponse) => void) => {
  if (msg?.target !== "offscreen" || msg.type !== "convert") return;
  convert(msg).then(sendResponse, (err: unknown) => {
    const code = err instanceof ConvertError ? err.code : "CONVERT_FAILED";
    sendResponse({ ok: false, code, message: err instanceof Error ? err.message : String(err) });
  });
  return true; // async response
});

async function fetchImage(srcUrl: string): Promise<Blob> {
  // Without cookies first: works for public images, CDNs that allow any origin,
  // and any site the user has granted access to.
  let res: Response;
  try {
    res = await fetch(srcUrl, { credentials: "omit", cache: "force-cache" });
  } catch {
    // Network error, or the site's rules block other origins from reading the image.
    throw new ConvertError("FETCH_FAILED", "This site doesn't let other pages read its images.");
  }
  if (res.ok) return res.blob();

  if (res.status === 401 || res.status === 403) {
    // The image may need the user's login on that site: retry with cookies.
    try {
      const withCookies = await fetch(srcUrl, { credentials: "include", cache: "force-cache" });
      if (withCookies.ok) return withCookies.blob();
    } catch {
      throw new ConvertError("FETCH_FAILED", "This image needs your login on that site.");
    }
  }
  throw new ConvertError("HTTP_ERROR", `The site refused to send this image (HTTP ${res.status}).`);
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ConvertError("DECODE_FAILED", "This file isn't an image Chrome can open."));
    };
    img.src = url;
  });
}

async function svgSize(blob: Blob, img: HTMLImageElement): Promise<{ w: number; h: number }> {
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  if (!w || !h) {
    // No width/height attributes: fall back to the viewBox ratio.
    const text = await blob.text();
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
    const [, vw, vh] = vb ?? [];
    if (vw && vh) {
      w = parseFloat(vw);
      h = parseFloat(vh);
    } else {
      w = h = SVG_MIN_WIDTH;
    }
  }
  const scale = Math.max(2, SVG_MIN_WIDTH / w);
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new ConvertError("ENCODE_FAILED", "Could not prepare the file for download."));
    reader.readAsDataURL(blob);
  });
}

async function convert({ srcUrl, mime, quality, background }: ConvertRequest): Promise<ConvertResponse> {
  const blob = await fetchImage(srcUrl);
  const img = await loadImage(blob);

  const isSvg = blob.type.includes("svg");
  const { w, h } = isSvg ? await svgSize(blob, img) : { w: img.naturalWidth, h: img.naturalHeight };
  if (!w || !h) throw new ConvertError("DECODE_FAILED", "This image has no size and can't be converted.");
  if (w * h > MAX_PIXELS) throw new ConvertError("TOO_LARGE", "This image is too large to convert in the browser.");

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ConvertError("ENCODE_FAILED", "Could not create a drawing surface.");
  if (mime === "image/jpeg") {
    ctx.fillStyle = background || "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);

  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
  if (!out) throw new ConvertError("ENCODE_FAILED", "Could not encode the image.");
  if (out.type !== mime) throw new ConvertError("UNSUPPORTED_OUTPUT", `This browser can't save ${mime} files.`);

  return { ok: true, dataUrl: await blobToDataUrl(out), width: w, height: h, sourceType: blob.type };
}
