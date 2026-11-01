import { test, expect, type Page, type Download } from "@playwright/test";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { fitRect, outputName } from "../src/lib/image/options";

const tool = "/tools/product-image-batch";
const input = (page: Page) => page.getByLabel("选择商品图片", { exact: true });
async function picture(format: "jpeg" | "png" | "webp" = "png", width = 400, height = 200, background = { r: 220, g: 40, b: 40, alpha: 1 }) {
  return sharp({ create: { width, height, channels: 4, background } }).toFormat(format).toBuffer();
}
async function upload(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  await expect(input(page)).toBeEnabled();
  await input(page).setInputFiles(files);
  await expect(page.getByRole("button", { name: "开始批量处理", exact: true })).toBeEnabled();
}
async function run(page: Page) {
  await page.getByRole("button", { name: /开始批量处理|重新处理全部/ }).click();
  await expect(page.getByRole("button", { name: "重新处理全部" })).toBeEnabled({ timeout: 90_000 });
}
async function downloaded(download: Download) { const path = await download.path(); expect(path).toBeTruthy(); return readFile(path!); }
async function single(page: Page, name: string) {
  const event = page.waitForEvent("download"); await page.getByRole("button", { name: `下载 ${name}`, exact: true }).click(); return downloaded(await event);
}
async function setControl(page: Page, name: string, value: string) {
  await page.getByLabel(name, { exact: true }).evaluate((element, next) => {
    const input = element as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, next);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

test("布局、工具目录和纯尺寸算法", async ({ page }) => {
  expect(fitRect(400, 200, 1000, 1000, "pad")).toEqual({ width: 1000, height: 1000, dw: 1000, dh: 500, dx: 0, dy: 250 });
  expect(fitRect(200, 400, 800, 600, "contain")).toEqual({ width: 300, height: 600, dw: 300, dh: 600, dx: 0, dy: 0 });
  expect(outputName("a/../b.jpg", 2, "image/webp")).toBe("003-a_.._b.webp");
  await page.goto("/");
  await page.getByRole("link", { name: /商品图片批量处理.*尺寸统一/ }).click();
  await expect(page.getByRole("heading", { name: /商品图片批量处理/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `test-results/${test.info().project.name}-workbench.png`, fullPage: true });
});

test("JPG/PNG/WebP 解码、异常文件、原图不上传、等比居中与单图下载", async ({ page }) => {
  const posts: string[] = []; page.on("request", req => { if (req.method() === "POST") posts.push(req.url()); });
  await page.goto(tool);
  const fixtures = await Promise.all((["jpeg", "png", "webp"] as const).map(async format => ({ name: `red.${format}`, mimeType: `image/${format}`, buffer: await picture(format) })));
  const corrupt = (await picture("png")).subarray(0, 24);
  await upload(page, [...fixtures, { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not-an-image") }, { name: "empty.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(0) }, { name: "truncated.png", mimeType: "image/png", buffer: corrupt }]);
  await expect(page.getByText(/仅支持真实的/)).toBeVisible();
  await expect(page.getByText(/文件为空/)).toBeVisible();
  await run(page);
  await expect(page.locator(".status.done")).toHaveCount(3);
  await expect(page.locator(".status.error")).toHaveCount(3);
  await expect(page.getByAltText("处理前预览")).toBeVisible();
  await expect(page.getByAltText("处理后预览")).toBeVisible();
  const file = await single(page, "red.jpeg"); const meta = await sharp(file).metadata();
  expect(meta.width).toBe(1000); expect(meta.height).toBe(1000); expect(meta.format).toBe("jpeg");
  const { data } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(data[0]).toBeGreaterThan(245); // white padding
  const center = (500 * 1000 + 500) * 3; expect(data[center]).toBeGreaterThan(190); expect(data[center + 1]).toBeLessThan(65);
  expect(posts).toEqual([]);
});

test("透明 PNG 保留背景，清空时删除本地结果", async ({ page }) => {
  await page.goto(tool);
  await page.getByLabel("输出格式", { exact: true }).selectOption("image/png");
  await page.getByLabel("透明背景", { exact: true }).check();
  await page.getByLabel("宽度", { exact: true }).fill("256"); await page.getByLabel("高度", { exact: true }).fill("256");
  await upload(page, [{ name: "alpha.png", mimeType: "image/png", buffer: await picture("png", 400, 200, { r: 220, g: 40, b: 40, alpha: 0.5 }) }]);
  await run(page); const file = await single(page, "alpha.png");
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(info.width).toBe(256); expect(info.height).toBe(256); expect(data[3]).toBe(0);
  expect(data[(128 * 256 + 128) * 4 + 3]).toBeGreaterThan(110);
  expect(data[(128 * 256 + 128) * 4 + 3]).toBeLessThan(145);
  expect(await page.evaluate(() => new Promise<number>((resolve, reject) => { const req = indexedDB.open("efficiency-tools-images"); req.onsuccess = () => { const c = req.result.transaction("results").objectStore("results").count(); c.onsuccess = () => resolve(c.result); }; req.onerror = reject; }))).toBe(1);
  await page.getByRole("button", { name: "清空", exact: true }).click();
  await expect(page.getByText("已清空图片和本批本地处理结果。")).toBeVisible();
  expect(await page.evaluate(() => new Promise<number>(resolve => { const req = indexedDB.open("efficiency-tools-images"); req.onsuccess = () => { const c = req.result.transaction("results").objectStore("results").count(); c.onsuccess = () => resolve(c.result); }; }))).toBe(0);
});

test("文字水印与图片水印、WebP 输出", async ({ page }) => {
  await page.goto(tool);
  await page.getByLabel("输出格式", { exact: true }).selectOption("image/png");
  await page.getByLabel("宽度", { exact: true }).fill("256"); await page.getByLabel("高度", { exact: true }).fill("256");
  await upload(page, [{ name: "white.png", mimeType: "image/png", buffer: await picture("png", 256, 256, { r: 255, g: 255, b: 255, alpha: 1 }) }]);
  await page.getByRole("button", { name: "文字", exact: true }).click();
  await page.getByLabel("水印文字", { exact: true }).fill("SHOP");
  await setControl(page, "水印颜色", "#000000");
  await page.getByLabel("水印位置", { exact: true }).selectOption("center");
  await setControl(page, "水印不透明度", "100");
  await run(page);
  const textResult = await single(page, "white.png"); const stats = await sharp(textResult).stats(); expect(stats.channels[0].min).toBeLessThan(50);
  await page.getByRole("button", { name: "图片", exact: true }).click();
  await page.getByLabel("水印图片", { exact: true }).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await picture("png", 50, 50, { r: 0, g: 0, b: 255, alpha: 1 }) });
  await run(page); const logo = await single(page, "white.png");
  const pixel = await sharp(logo).extract({ left: 128, top: 128, width: 1, height: 1 }).removeAlpha().raw().toBuffer(); expect([...pixel]).toEqual([0, 0, 255]);
  await page.getByLabel("输出格式", { exact: true }).selectOption("image/webp");
  await run(page); const webp = await single(page, "white.png"); expect((await sharp(webp).metadata()).format).toBe("webp");
});

test("等比不留白、质量调整与 EXIF 旋转", async ({ page }) => {
  await page.goto(tool);
  const noise = Buffer.alloc(320 * 200 * 3); let seed = 3;
  for (let i = 0; i < noise.length; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; noise[i] = seed >>> 24; }
  const buffer = await sharp(noise, { raw: { width: 320, height: 200, channels: 3 } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  await page.getByRole("radio", { name: /等比缩放，不加留白/ }).check();
  await page.getByLabel("宽度", { exact: true }).fill("256"); await page.getByLabel("高度", { exact: true }).fill("256");
  await upload(page, [{ name: "orientation.jpg", mimeType: "image/jpeg", buffer }]);
  await setControl(page, "图片质量", "95"); await run(page); const high = await single(page, "orientation.jpg");
  const meta = await sharp(high).metadata(); expect(meta.width).toBe(160); expect(meta.height).toBe(256);
  await setControl(page, "图片质量", "20"); await run(page); const low = await single(page, "orientation.jpg"); expect(low.length).toBeLessThan(high.length * 0.8);
});

test("45 张分批、ZIP 内容与同名安全", async ({ page }) => {
  await page.goto(tool);
  await page.getByLabel("宽度", { exact: true }).fill("64"); await page.getByLabel("高度", { exact: true }).fill("64");
  const buffer = await picture("png", 64, 64);
  await upload(page, Array.from({ length: 45 }, () => ({ name: "same.png", mimeType: "image/png", buffer })));
  await run(page); await expect(page.getByText("45 张成功", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /下载 ZIP/ })).toHaveCount(3);
  const event = page.waitForEvent("download"); await page.getByRole("button", { name: "下载 ZIP 1 (20 张)" }).click();
  const zip = unzipSync(new Uint8Array(await downloaded(await event))); expect(Object.keys(zip)).toHaveLength(20);
  expect(Object.keys(zip)).toContain("001-same.jpg"); expect(Object.keys(zip)).toContain("020-same.jpg");
  await expect(page.locator(".file-row")).toHaveCount(10);
  await page.getByRole("button", { name: "下一页", exact: true }).click(); await expect(page.getByText("第 2 / 5 页")).toBeVisible();
});

test("超大图片、选择数量上限与停止任务", async ({ page }) => {
  await page.goto(tool);
  const hugeHeader = await picture("png", 16, 16); hugeHeader.writeUInt32BE(6000, 16); hugeHeader.writeUInt32BE(6000, 20);
  await upload(page, [{ name: "huge.png", mimeType: "image/png", buffer: hugeHeader }]);
  await expect(page.getByText(/原图超过 2400 万像素/)).toBeVisible();
  await page.getByRole("button", { name: "清空", exact: true }).click();
  const buffer = await picture("png", 64, 64);
  await upload(page, Array.from({ length: 201 }, (_, i) => ({ name: `${i}.png`, mimeType: "image/png", buffer })));
  await expect(page.getByText(/有 1 张未加入/)).toBeVisible(); await expect(page.locator(".count-tag")).toHaveText("200");
  await page.getByRole("button", { name: "开始批量处理", exact: true }).click();
  await page.getByRole("button", { name: "停止", exact: true }).click();
  await expect(page.getByText(/已停止。完成的结果可下载/)).toBeVisible();
});

test("授权占位接口不会接受激活或伪造授权", async ({ request, page }) => {
  const status = await request.get("/api/authorization/status?toolId=product-image-batch"); expect(status.status()).toBe(501); expect((await status.json()).authorized).toBe(false);
  expect((await request.get("/api/authorization/status?toolId=unknown")).status()).toBe(404);
  const activation = await request.post("/api/authorization/activate", { data: { toolId: "product-image-batch", activationCode: "demo" } }); expect(activation.status()).toBe(501); expect((await activation.json()).authorized).toBe(false);
  expect((await request.post("/api/authorization/activate", { data: { toolId: "wrong", activationCode: "demo" } })).status()).toBe(400);
  expect((await request.post("/api/authorization/activate", { data: "{broken", headers: { "Content-Type": "application/json" } })).status()).toBe(400);
  await page.goto("/activate"); await page.getByLabel("激活码", { exact: true }).fill("demo"); await page.getByRole("button", { name: "检查激活码" }).click(); await expect(page.getByRole("status")).toContainText("授权服务尚未接入");
});
