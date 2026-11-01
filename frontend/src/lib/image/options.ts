export type OutputFormat = "image/jpeg" | "image/png" | "image/webp";
export type FitMode = "pad" | "contain";
export type Position = "top-left" | "top-right" | "center" | "bottom-left" | "bottom-right";
export type ImageOptions = {
  width: number; height: number; fit: FitMode; format: OutputFormat;
  quality: number; background: string; transparent: boolean;
  watermark: "none" | "text" | "image";
  text: string; color: string; fontSize: number; opacity: number;
  position: Position; watermarkScale: number;
};
export const defaultOptions: ImageOptions = {
  width: 1000, height: 1000, fit: "pad", format: "image/jpeg", quality: 0.82,
  background: "#ffffff", transparent: false, watermark: "none", text: "我的店铺",
  color: "#ffffff", fontSize: 36, opacity: 0.55, position: "bottom-right", watermarkScale: 0.22,
};
export const LIMITS = { count: 200, fileBytes: 20 * 1024 ** 2, selectionBytes: 150 * 1024 ** 2,
  sourcePixels: 24_000_000, dimension: 2560, zipBytes: 20 * 1024 ** 2, zipCount: 20 };

export function validateOptions(o: ImageOptions): void {
  if (![o.width, o.height].every(n => Number.isInteger(n) && n >= 64 && n <= LIMITS.dimension))
    throw new Error(`宽高须为 64–${LIMITS.dimension} 之间的整数。`);
  if (!Number.isFinite(o.quality) || o.quality < 0.1 || o.quality > 1) throw new Error("压缩质量无效。");
  if (o.watermark === "text" && !o.text.trim()) throw new Error("请填写水印文字。");
}

export function fitRect(sw: number, sh: number, width: number, height: number, fit: FitMode) {
  const scale = Math.min(width / sw, height / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  return { width: fit === "pad" ? width : dw, height: fit === "pad" ? height : dh,
    dx: fit === "pad" ? Math.floor((width - dw) / 2) : 0,
    dy: fit === "pad" ? Math.floor((height - dh) / 2) : 0, dw, dh };
}
export function outputName(name: string, index: number, format: OutputFormat) {
  const stem = name.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 80) || "image";
  return `${String(index + 1).padStart(3, "0")}-${stem}.${format === "image/jpeg" ? "jpg" : format.split("/")[1]}`;
}
export function bytes(size: number) {
  return size < 1024 ** 2 ? `${(size / 1024).toFixed(1)} KB` : `${(size / 1024 ** 2).toFixed(1)} MB`;
}
