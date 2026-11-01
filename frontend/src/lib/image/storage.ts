import type { ProcessedImage } from "./processor";

export type StoredResult = ProcessedImage & { id: string; createdAt: number };
type StorageRecord = { id: string; createdAt: number; width: number; height: number;
  mime: string; data: ArrayBuffer; beforeData: ArrayBuffer; afterData: ArrayBuffer };
let dbPromise: Promise<IDBDatabase> | undefined;
function database() {
  if (!dbPromise) dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("efficiency-tools-images", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("results", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { dbPromise = undefined; reject(new Error("浏览器本地存储不可用，请使用普通浏览模式并允许网站存储。")); };
    request.onblocked = () => reject(new Error("本地存储被其他标签占用，请关闭重复页面后重试。"));
  });
  return dbPromise;
}
async function operation<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("results", mode); const req = run(tx.objectStore("results"));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = tx.onerror = () => reject(new Error(`本地存储失败（${tx.error?.name ?? req.error?.name ?? "未知原因"}），请下载已有结果、清空后分批处理。`));
  });
}
export async function saveResult(id: string, result: ProcessedImage) {
  // ArrayBuffers avoid Blob persistence failures in some Safari/WebKit contexts.
  const data = await result.blob.arrayBuffer();
  const beforeData = await result.before.arrayBuffer();
  const afterData = await result.after.arrayBuffer();
  const record: StorageRecord = { id, createdAt: Date.now(), width: result.width, height: result.height,
    mime: result.blob.type, data, beforeData, afterData };
  await operation("readwrite", store => store.put(record));
}
export async function loadResult(id: string): Promise<StoredResult> {
  const result = await operation<StorageRecord | StoredResult | undefined>("readonly", store => store.get(id));
  if (!result) throw new Error("本地结果已被浏览器清理，请重新处理。");
  if ("blob" in result) return result; // Records from an earlier development session.
  return { id, createdAt: result.createdAt, width: result.width, height: result.height,
    blob: new Blob([result.data], { type: result.mime }), before: new Blob([result.beforeData], { type: "image/png" }), after: new Blob([result.afterData], { type: "image/png" }) };
}
export async function removeResult(id: string) { await operation("readwrite", store => store.delete(id)); }
export async function pruneOldResults() {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("results", "readwrite");
    const cursor = tx.objectStore("results").openCursor();
    cursor.onsuccess = () => {
      const item = cursor.result;
      if (item) { if (item.value.createdAt < Date.now() - 86400000) item.delete(); item.continue(); }
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(new Error("清理本地缓存失败。"));
  });
}
