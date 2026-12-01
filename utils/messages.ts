// Message shapes passed between background, offscreen and grant pages.

export interface ConvertRequest {
  target: "offscreen";
  type: "convert";
  srcUrl: string;
  mime: string;
  quality: number; // 0–1
  background: string;
}

export type ConvertErrorCode =
  | "FETCH_FAILED"
  | "HTTP_ERROR"
  | "DECODE_FAILED"
  | "TOO_LARGE"
  | "ENCODE_FAILED"
  | "UNSUPPORTED_OUTPUT"
  | "CONVERT_FAILED";

export type ConvertResponse =
  | { ok: true; dataUrl: string; width: number; height: number; sourceType: string }
  | { ok: false; code: ConvertErrorCode; message: string };

export interface RetryRequest {
  target: "background";
  type: "retry";
  srcUrl: string;
  formatKey: string;
}

export type RetryResponse = { ok: true } | { ok: false; message: string };
