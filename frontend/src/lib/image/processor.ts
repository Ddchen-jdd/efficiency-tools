import { fitRect, ImageOptions, LIMITS, validateOptions } from "./options";

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };
export type ProcessedImage = { blob: Blob; before: Blob; after: Blob; width: number; height: number };

// Read dimensions before allocating decoded pixels: corrupt/oversized input never reaches a canvas.
export async function inspectImage(file: Blob) {
  if (!file.size) throw new Error("文件为空，请重新选择。");
  if (file.size > LIMITS.fileBytes) throw new Error("单张图片不能超过 20 MB。");
  const b = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const v = new DataView(b.buffer);
  let width = 0, height = 0;
  let format = "";
  if (b.length >= 24 && v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a) {
    format = "PNG"; width = v.getUint32(16); height = v.getUint32(20);
  } else if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") {
    format = "WebP";
    const chunk = String.fromCharCode(...b.slice(12, 16));
    if (chunk === "VP8X" && b.length >= 30) {
      width = 1 + b[24] + (b[25] << 8) + (b[26] << 16);
      height = 1 + b[27] + (b[28] << 8) + (b[29] << 16);
    } else if (chunk === "VP8 " && b.length >= 30 && b[23] === 0x9d && b[24] === 1 && b[25] === 0x2a) {
      width = v.getUint16(26, true) & 0x3fff; height = v.getUint16(28, true) & 0x3fff;
    } else if (chunk === "VP8L" && b.length >= 25 && b[20] === 0x2f) {
      const bits = v.getUint32(21, true); width = (bits & 0x3fff) + 1; height = ((bits >>> 14) & 0x3fff) + 1;
    }
  } else if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    format = "JPG";
    let p = 2;
    while (p + 4 <= b.length) {
      if (b[p] !== 0xff) break;
      while (b[p] === 0xff) p++;
      const marker = b[p++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (p + 2 > b.length) break;
      const length = v.getUint16(p);
      if (length < 2 || p + length > b.length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 7) {
        height = v.getUint16(p + 3); width = v.getUint16(p + 5); break;
      }
      p += length;
    }
  }
  if (!format) throw new Error("仅支持真实的 JPG、PNG、WebP 文件（不支持 HEIC/GIF/SVG）。");
  if (!width || !height) throw new Error("无法读取图片尺寸：文件损坏、格式异常或头部信息过大。");
  if (width * height > LIMITS.sourcePixels || width > 16000 || height > 16000)
    throw new Error("原图超过 2400 万像素或边长过大，请先缩小后再试。");
  return { width, height, format };
}

export async function decodeImage(file: Blob): Promise<Decoded> {
  await inspectImage(file);
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await new Promise<ImageBitmap>((resolve, reject) => {
        let expired = false;
        const timer = setTimeout(() => { expired = true; reject(new Error("图片解码超时，请检查文件或换一张更小的图片。")); }, 12_000);
        createImageBitmap(file, { imageOrientation: "from-image" }).then(value => {
          clearTimeout(timer); if (expired) value.close(); else resolve(value);
        }, error => { clearTimeout(timer); reject(error); });
      });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch (error) {
      if (error instanceof Error && error.message.includes("超时")) throw error;
      /* Safari fallback uses a local object URL, never an upload. */
    }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { image.src = ""; reject(new Error("图片解码超时，请检查文件或换一张更小的图片。")); }, 12_000);
      image.onload = () => { clearTimeout(timer); resolve(); };
      image.onerror = () => { clearTimeout(timer); reject(new Error("浏览器无法解码此图片，请检查文件是否损坏。")); };
      image.src = url;
    });
    return { source: image, width: image.naturalWidth, height: image.naturalHeight,
      close: () => { image.src = ""; URL.revokeObjectURL(url); } };
  } catch (e) { URL.revokeObjectURL(url); throw e; }
}
function canvasBlob(canvas: HTMLCanvasElement, format: string, quality = 0.8): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("图片编码超时，请减小输出尺寸后重试。")), 30_000);
    canvas.toBlob(blob => {
    clearTimeout(timer);
    if (!blob) return reject(new Error("图片编码失败，可能是设备内存不足，请减小尺寸。"));
    if (blob.type !== format) return reject(new Error("当前浏览器不支持此输出格式，请改选 JPG 或 PNG。"));
    resolve(blob);
    }, format, quality);
  });
}
async function thumb(source: CanvasImageSource, width: number, height: number) {
  const c = document.createElement("canvas");
  const scale = Math.min(1, 480 / Math.max(width, height));
  c.width = Math.max(1, Math.round(width * scale)); c.height = Math.max(1, Math.round(height * scale));
  try {
    const ctx = c.getContext("2d"); if (!ctx) throw new Error("无法创建预览画布。");
    ctx.drawImage(source, 0, 0, c.width, c.height);
    return await canvasBlob(c, "image/png");
  } finally { c.width = c.height = 1; }
}
export async function processImage(file: File, options: ImageOptions, watermarkFile?: File): Promise<ProcessedImage> {
  validateOptions(options);
  if (options.watermark === "image") {
    if (!watermarkFile) throw new Error("请选择图片水印文件。");
    const metadata = await inspectImage(watermarkFile);
    if (metadata.width * metadata.height > 4_000_000) throw new Error("水印图片请小于 400 万像素，以节省手机内存。");
  }
  const input = await decodeImage(file);
  let mark: Decoded | undefined;
  const canvas = document.createElement("canvas");
  try {
    const rect = fitRect(input.width, input.height, options.width, options.height, options.fit);
    canvas.width = rect.width; canvas.height = rect.height;
    const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("无法创建画布，请关闭部分浏览器标签后重试。");
    if (!options.transparent || options.format === "image/jpeg") { ctx.fillStyle = options.background; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(input.source, rect.dx, rect.dy, rect.dw, rect.dh);
    const padding = Math.min(Math.min(canvas.width, canvas.height) / 4, Math.max(8, Math.round(Math.min(canvas.width, canvas.height) * 0.03)));
    ctx.save(); ctx.globalAlpha = options.opacity;
    let w = 0, h = 0;
    if (options.watermark === "text") {
      const fontSize = Math.min(options.fontSize, Math.min(canvas.width, canvas.height) / 3);
      ctx.font = `600 ${fontSize}px system-ui, sans-serif`; ctx.textBaseline = "top";
      w = Math.min(ctx.measureText(options.text).width, canvas.width - padding * 2); h = fontSize * 1.2;
    } else if (options.watermark === "image") {
      if (!watermarkFile) throw new Error("请选择图片水印文件。");
      mark = await decodeImage(watermarkFile);
      const scale = Math.min(canvas.width * options.watermarkScale / mark.width, (canvas.height - padding * 2) / mark.height);
      w = mark.width * scale; h = mark.height * scale;
    }
    const x = options.position === "center" ? (canvas.width - w) / 2 : options.position.endsWith("left") ? padding : canvas.width - w - padding;
    const y = options.position === "center" ? (canvas.height - h) / 2 : options.position.startsWith("top") ? padding : canvas.height - h - padding;
    if (options.watermark === "text") {
      ctx.fillStyle = options.color; ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 2;
      ctx.fillText(options.text, x, y, canvas.width - padding * 2);
    } else if (mark) ctx.drawImage(mark.source, x, y, w, h);
    ctx.restore();
    const blob = await canvasBlob(canvas, options.format, options.quality);
    const before = await thumb(input.source, input.width, input.height);
    const after = await thumb(canvas, canvas.width, canvas.height);
    return { blob, before, after, width: canvas.width, height: canvas.height };
  } finally { input.close(); mark?.close(); canvas.width = canvas.height = 1; }
}
