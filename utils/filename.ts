// "https://x.com/a/photo.final.webp?w=200" + "png" -> "photo.final.png"
export function buildFilename(srcUrl: string, ext: string): string {
  let base = "image";
  try {
    const url = new URL(srcUrl);
    if (url.protocol === "http:" || url.protocol === "https:") {
      const last = url.pathname.split("/").filter(Boolean).pop() ?? "";
      const decoded = safeDecode(last).replace(/\.[a-z0-9]{1,5}$/i, "");
      if (decoded) base = decoded;
    }
  } catch {
    // keep "image"
  }
  base = base
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 100);
  return `${base || "image"}.${ext}`;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
