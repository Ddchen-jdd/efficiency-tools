import { zipSync } from "fflate";
import { LIMITS } from "./options";
import { loadResult } from "./storage";

export type DownloadEntry = { id: string; name: string; size: number };
let lastDownloadUrl: string | undefined;
let revokeTimer: ReturnType<typeof setTimeout> | undefined;
export function planArchives(entries: DownloadEntry[]) {
  const groups: DownloadEntry[][] = []; let group: DownloadEntry[] = [], total = 0;
  for (const item of entries) {
    if (group.length && (group.length >= LIMITS.zipCount || total + item.size > LIMITS.zipBytes)) {
      groups.push(group); group = []; total = 0;
    }
    group.push(item); total += item.size;
  }
  if (group.length) groups.push(group);
  return groups;
}
export function downloadBlob(blob: Blob, name: string) {
  // Keep at most one application-owned download URL, even when users download many parts.
  if (lastDownloadUrl) URL.revokeObjectURL(lastDownloadUrl);
  if (revokeTimer) clearTimeout(revokeTimer);
  const url = URL.createObjectURL(blob); const link = document.createElement("a");
  lastDownloadUrl = url;
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  // iOS Safari needs the URL to survive navigation into the download manager.
  revokeTimer = setTimeout(() => { URL.revokeObjectURL(url); if (lastDownloadUrl === url) lastDownloadUrl = undefined; }, 60_000);
}
export async function downloadArchive(group: DownloadEntry[], index: number, progress: (n: number) => void) {
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < group.length; i++) {
    const result = await loadResult(group[i].id);
    files[group[i].name] = new Uint8Array(await result.blob.arrayBuffer());
    progress(i + 1); await new Promise(resolve => setTimeout(resolve, 0));
  }
  const archive = zipSync(files, { level: 0 }); // JPEG/PNG/WebP are already compressed.
  downloadBlob(new Blob([new Uint8Array(archive)], { type: "application/zip" }), `商品图片-${String(index + 1).padStart(2, "0")}.zip`);
}
