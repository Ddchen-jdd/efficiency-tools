"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, Check, CheckCheck, ChevronLeft, ChevronRight, CircleHelp, FileImage, FolderDown, ImagePlus, LoaderCircle, LockKeyhole, Plus, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, Upload, X } from "lucide-react";
import { bytes, defaultOptions, ImageOptions, LIMITS, outputName, validateOptions } from "@/lib/image/options";
import { inspectImage, processImage } from "@/lib/image/processor";
import { loadResult, pruneOldResults, removeResult, saveResult } from "@/lib/image/storage";
import { downloadArchive, downloadBlob, planArchives } from "@/lib/image/download";

type Row = { id: string; file: File; status: "waiting" | "processing" | "done" | "error"; error?: string; name?: string; size?: number; width?: number; height?: number };
type Preview = { before: string; after?: string };
const positions = [["bottom-right", "右下角"], ["bottom-left", "左下角"], ["top-right", "右上角"], ["top-left", "左上角"], ["center", "居中"]] as const;

export function ImageWorkbench() {
  const [options, setOptions] = useState<ImageOptions>(defaultOptions);
  const [rows, setRows] = useState<Row[]>([]);
  const [mark, setMark] = useState<File>();
  const [running, setRunning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [current, setCurrent] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [page, setPage] = useState(0);
  const [processed, setProcessed] = useState(0);
  const [zipProgress, setZipProgress] = useState("");
  const stop = useRef(false);
  const alive = useRef(true);
  const rowsRef = useRef(rows); rowsRef.current = rows;
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = running || importing || exporting || clearing;
  const done = rows.filter(row => row.status === "done");
  const failed = rows.filter(row => row.status === "error").length;
  const selected = rows.find(row => row.id === current);
  const archives = planArchives(done.map(row => ({ id: row.id, name: row.name!, size: row.size! })));
  const inputSize = rows.reduce((sum, row) => sum + row.file.size, 0);
  const outputSize = done.reduce((sum, row) => sum + row.size!, 0);

  useEffect(() => {
    alive.current = true;
    pruneOldResults().catch(e => setNotice(e.message));
    const warn = (e: BeforeUnloadEvent) => { if (rowsRef.current.length) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => { alive.current = false; stop.current = true; window.removeEventListener("beforeunload", warn); };
  }, []);

  useEffect(() => {
    let disposed = false; const urls: string[] = [];
    setPreview(undefined);
    if (!selected || selected.status === "error" || selected.status === "processing") return;
    (async () => {
      let before: Blob; let after: Blob | undefined;
      if (selected.status === "done") { const result = await loadResult(selected.id); before = result.before; after = result.after; }
      else { await inspectImage(selected.file); before = selected.file; }
      if (disposed) return;
      const beforeUrl = URL.createObjectURL(before); urls.push(beforeUrl);
      const afterUrl = after ? URL.createObjectURL(after) : undefined; if (afterUrl) urls.push(afterUrl);
      setPreview({ before: beforeUrl, after: afterUrl });
    })().catch(() => { /* Invalid files report their reason in the queue. */ });
    return () => { disposed = true; urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [selected]);

  function change<K extends keyof ImageOptions>(key: K, value: ImageOptions[K]) { setOptions(o => ({ ...o, [key]: value })); }
  async function addFiles(files: File[]) {
    if (busy) return;
    setImporting(true); setNotice("");
    const added: Row[] = []; let total = inputSize, skipped = 0;
    try {
      for (const file of files) {
        if (rows.length + added.length >= LIMITS.count || total + file.size > LIMITS.selectionBytes) { skipped++; continue; }
        const id = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
        const row: Row = { id, file, status: "waiting" };
        try { await inspectImage(file); } catch (e) { row.status = "error"; row.error = (e as Error).message; }
        added.push(row); total += file.size;
      }
      setRows(old => [...old, ...added]); if (!current && added.length) setCurrent(added[0].id);
      if (skipped) setNotice(`有 ${skipped} 张未加入：每次最多 200 张、文件总量不超过 150 MB。建议分批选择。`);
    } finally { setImporting(false); }
  }
  async function run() {
    if (!rows.length || busy) return;
    try { validateOptions(options); if (options.watermark === "image" && !mark) throw new Error("请选择图片水印文件。"); }
    catch (e) { setNotice((e as Error).message); return; }
    setRunning(true); setNotice(""); setProcessed(0); stop.current = false;
    setRows(old => old.map(row => ({ ...row, status: "waiting", error: undefined, size: undefined })));
    let count = 0;
    try {
      for (const [index, row] of rows.entries()) {
        if (stop.current) break;
        setRows(old => old.map(r => r.id === row.id ? { ...r, status: "processing" } : r));
        try {
          await removeResult(row.id);
          const result = await processImage(row.file, options, mark);
          if (!alive.current) break;
          await saveResult(row.id, result);
          setRows(old => old.map(r => r.id === row.id ? { ...r, status: "done", size: result.blob.size, width: result.width, height: result.height, name: outputName(row.file.name, index, options.format) } : r));
        } catch (e) {
          setRows(old => old.map(r => r.id === row.id ? { ...r, status: "error", error: (e as Error).message || "处理失败，请换一张图片重试。" } : r));
        }
        count++; setProcessed(count);
        // One image at a time, and an event-loop break between every image.
        await new Promise(resolve => setTimeout(resolve, count % 4 === 0 ? 30 : 0));
      }
      setNotice(stop.current ? "已停止。完成的结果可下载，未处理图片仍在列表中。" : "本批处理完成。可预览结果，或下载下方 ZIP 分包。");
    } finally { setRunning(false); }
  }
  async function clear() {
    if (busy) return;
    setClearing(true);
    let cleanupFailed = false;
    for (const row of rows) { try { await removeResult(row.id); } catch { cleanupFailed = true; } }
    setRows([]); setCurrent(""); setPage(0); setProcessed(0);
    setNotice(cleanupFailed ? "已清空列表；本地存储不可访问，请在浏览器网站设置中清除本站数据。" : "已清空图片和本批本地处理结果。");
    setClearing(false);
  }
  async function single(row: Row) {
    setExporting(true);
    try { const result = await loadResult(row.id); downloadBlob(result.blob, row.name!); }
    catch (e) { setNotice((e as Error).message); } finally { setExporting(false); }
  }
  async function zip(index: number) {
    setExporting(true); setZipProgress("正在读取结果…");
    try { await downloadArchive(archives[index], index, n => setZipProgress(`正在打包 ${n}/${archives[index].length}…`)); setNotice("ZIP 已交给浏览器下载。如未自动保存，请查看浏览器下载列表或分享菜单。"); }
    catch (e) { setNotice((e as Error).message); } finally { setExporting(false); setZipProgress(""); }
  }

  return <div className="workbench">
    <aside className="settings card">
      <div className="panel-title"><SlidersHorizontal size={18}/><h2>处理设置</h2><button type="button" className="icon-button ml-auto" aria-label="重置设置" disabled={busy} onClick={() => setOptions(defaultOptions)}><RotateCcw size={16}/></button></div>
      <fieldset disabled={busy}>
        <legend><span>01</span> 图片尺寸</legend>
        <div className="presets">{[[1000, "主图 1:1"], [800, "详情方图"], [1200, "高清方图"]].map(([value, label]) => <button className={options.width === value && options.height === value ? "preset active" : "preset"} key={label} onClick={() => setOptions(o => ({ ...o, width: Number(value), height: Number(value) }))} type="button">{label}</button>)}</div>
        <div className="two-fields"><label>宽度 <span>px</span><input aria-label="宽度" type="number" min="64" max="2560" value={options.width || ""} onChange={e => change("width", Number(e.target.value))}/></label><span className="multiply">×</span><label>高度 <span>px</span><input aria-label="高度" type="number" min="64" max="2560" value={options.height || ""} onChange={e => change("height", Number(e.target.value))}/></label></div>
        <label className="radio-row"><input type="radio" name="fit" checked={options.fit === "pad"} onChange={() => change("fit", "pad")}/><span>统一画布，居中留白<small>保持比例，适合电商主图</small></span><span className="tiny-tag">推荐</span></label>
        <label className="radio-row"><input type="radio" name="fit" checked={options.fit === "contain"} onChange={() => change("fit", "contain")}/><span>等比缩放，不加留白<small>装入目标框，实际尺寸可能不同</small></span></label>
        <div className="background-row"><label className="color-label">背景色<input aria-label="背景色" type="color" value={options.background} onChange={e => change("background", e.target.value)}/></label><label className="check-label"><input type="checkbox" disabled={options.format === "image/jpeg"} checked={options.transparent && options.format !== "image/jpeg"} onChange={e => change("transparent", e.target.checked)}/>透明背景</label></div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend><span>02</span> 格式与压缩</legend>
        <label>输出格式<select aria-label="输出格式" value={options.format} onChange={e => change("format", e.target.value as ImageOptions["format"])}><option value="image/jpeg">JPG · 电商常用</option><option value="image/png">PNG · 支持透明</option><option value="image/webp">WebP · 更小体积</option></select></label>
        <label className="slider-label">图片质量<strong>{Math.round(options.quality * 100)}%</strong><input aria-label="图片质量" type="range" min="10" max="100" value={options.quality * 100} disabled={options.format === "image/png"} onChange={e => change("quality", Number(e.target.value) / 100)}/></label>
        <p className="hint">{options.format === "image/png" ? "PNG 为无损格式，质量滑块不生效。" : "体积优先与画质优先之间，找到合适的平衡。"}</p>
        {options.format === "image/jpeg" && <p className="hint">JPG 不支持透明区域，将使用所选背景色。</p>}
      </fieldset>
      <fieldset disabled={busy}>
        <legend><span>03</span> 批量水印</legend>
        <div className="segmented">{[["none", "不添加"], ["text", "文字"], ["image", "图片"]].map(([value, label]) => <button type="button" key={value} aria-pressed={options.watermark === value} className={options.watermark === value ? "selected" : ""} onClick={() => change("watermark", value as ImageOptions["watermark"])}>{label}</button>)}</div>
        {options.watermark === "text" && <><label>水印文字<input aria-label="水印文字" maxLength={80} value={options.text} onChange={e => change("text", e.target.value)} placeholder="输入店铺名或品牌"/></label><div className="watermark-style"><label>字号<input aria-label="水印字号" type="number" min="10" max="200" value={options.fontSize} onChange={e => change("fontSize", Math.min(200, Math.max(10, Number(e.target.value))))}/></label><label className="color-label">文字颜色<input aria-label="水印颜色" type="color" value={options.color} onChange={e => change("color", e.target.value)}/></label></div></>}
        {options.watermark === "image" && <><label className="mark-file">水印图片<input aria-label="水印图片" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setMark(e.target.files?.[0])}/></label><p className="hint">建议使用透明 PNG 标识。{mark?.name}</p><label className="slider-label">相对宽度<strong>{Math.round(options.watermarkScale * 100)}%</strong><input aria-label="水印大小" type="range" min="5" max="60" value={options.watermarkScale * 100} onChange={e => change("watermarkScale", Number(e.target.value) / 100)}/></label></>}
        {options.watermark !== "none" && <><label>水印位置<select aria-label="水印位置" value={options.position} onChange={e => change("position", e.target.value as ImageOptions["position"])}>{positions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label className="slider-label">不透明度<strong>{Math.round(options.opacity * 100)}%</strong><input aria-label="水印不透明度" type="range" min="5" max="100" value={options.opacity * 100} onChange={e => change("opacity", Number(e.target.value) / 100)}/></label></>}
      </fieldset>
      <div className="settings-note"><CircleHelp size={15}/><span>设置应用于下一次处理。原始文件不会被覆盖。</span></div>
    </aside>

    <section className="workspace">
      <div className="upload-zone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void addFiles(Array.from(e.dataTransfer.files)); }}>
        <div className="upload-illustration"><div className="mini-photo back"><FileImage size={26}/></div><div className="mini-photo front"><ImagePlus size={33}/><span className="plus-dot"><Plus size={13}/></span></div></div>
        <div><h2>把商品图片放进来</h2><p>拖放图片到这里，或从手机相册批量选择</p><div className="upload-formats"><span>JPG</span><span>PNG</span><span>WebP</span><span className="format-limit">单张 ≤ 20 MB</span></div></div>
        <input ref={inputRef} aria-label="选择商品图片" className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }}/>
        <button type="button" className="primary upload-button" disabled={busy} onClick={() => inputRef.current?.click()}>{importing ? <LoaderCircle size={17} className="spin"/> : <Plus size={17}/>}选择图片</button>
      </div>
      <div className="privacy-strip"><ShieldCheck size={15}/><span>图片仅在本机浏览器处理，无需上传服务器</span><span className="local-dot"/>本地处理</div>

      <div className="card queue-panel">
        <div className="queue-heading"><div><h2>处理工作台 <span className="count-tag">{rows.length}</span></h2><p>{rows.length ? `${rows.length} 张图片 · 原始大小 ${bytes(inputSize)}` : "从一组商品图开始，让上架更轻松"}</p></div><button type="button" className="text-button" disabled={busy || !rows.length} onClick={() => void clear()}><Trash2 size={14}/>清空</button></div>

        <div className="preview-grid">
          <div><div className="preview-label"><span>原始图片</span><span>BEFORE</span></div><div className="preview-frame checker">{preview?.before ? <img src={preview.before} alt="处理前预览"/> : <div className="preview-placeholder"><FileImage size={36}/><span>{selected?.status === "error" ? "图片不可预览" : "选择图片后预览"}</span></div>}</div></div>
          <span className="preview-arrow"><ArrowRight size={18}/></span>
          <div><div className="preview-label"><span>处理结果 <span className="tiny-tag">预览</span></span><span>AFTER</span></div><div className="preview-frame checker">{preview?.after ? <img src={preview.after} alt="处理后预览"/> : <div className="preview-placeholder"><Sparkles size={33}/><span>{running ? "正在处理图片…" : "完成处理后显示"}</span></div>}</div></div>
        </div>
        <div className="preview-caption">{selected ? <><span className="truncate">{selected.file.name}</span>{selected.status === "done" && <span>{selected.width} × {selected.height} px · {bytes(selected.size!)}</span>}</> : <span>保持商品原貌，每一张都清晰合适。</span>}</div>

        {rows.length > 0 ? <div className="file-list" aria-label="图片队列">{rows.slice(page * 10, (page + 1) * 10).map((row, index) => <div className={`file-row ${current === row.id ? "current" : ""}`} key={row.id}>
          <button type="button" aria-label={`预览 ${row.file.name}`} className="file-select" onClick={() => setCurrent(row.id)}><span className="file-index">{String(page * 10 + index + 1).padStart(2, "0")}</span><span className="file-name"><strong>{row.file.name}</strong><small>{row.status === "error" ? <span className="error-text">{row.error}</span> : `${bytes(row.file.size)}${row.size ? ` → ${bytes(row.size)} · ${row.width} × ${row.height}` : ""}`}</small></span></button>
          <span className={`status ${row.status}`}>{row.status === "done" ? <><Check size={13}/>完成</> : row.status === "processing" ? <><LoaderCircle className="spin" size={13}/>处理中</> : row.status === "error" ? "失败" : "待处理"}</span>
          {row.status === "done" && <button type="button" className="icon-button" disabled={busy} aria-label={`下载 ${row.file.name}`} onClick={() => void single(row)}><ArrowDownToLine size={16}/></button>}
        </div>)}</div> : <div className="empty-queue"><span className="empty-line"/><span>支持一次选择多张，逐张有序处理</span><span className="empty-line"/></div>}
        {rows.length > 10 && <div className="pagination"><button aria-label="上一页" disabled={page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft size={16}/></button><span>第 {page + 1} / {Math.ceil(rows.length / 10)} 页</span><button aria-label="下一页" disabled={(page + 1) * 10 >= rows.length} onClick={() => setPage(p => p + 1)}><ChevronRight size={16}/></button></div>}

        <div className="workbench-actions"><div className="process-summary">{running ? <><LoaderCircle size={17} className="spin"/><span>已处理 {processed} / {rows.length} 张</span></> : <><CheckCheck size={17}/><span>{done.length ? `${done.length} 张成功${failed ? `，${failed} 张失败` : ""}` : "所有处理均保持图片比例"}</span></>}</div><div className="action-buttons">{running && <button className="secondary" type="button" onClick={() => { stop.current = true; setNotice("正在停止，将完成当前图片后暂停。"); }}><X size={16}/>停止</button>}<button type="button" className="primary" disabled={!rows.length || busy} onClick={() => void run()}>{running ? <LoaderCircle className="spin" size={16}/> : <Sparkles size={16}/>} {running ? "正在处理" : done.length ? "重新处理全部" : "开始批量处理"}</button></div></div>
        {running && <progress aria-label="处理进度" value={processed} max={rows.length}/>}
      </div>

      {done.length > 0 && <div className="download-panel card"><div className="download-title"><div className="download-icon"><FolderDown size={22}/></div><div><h2>图片已就绪</h2><p>{done.length} 张 · {bytes(outputSize)} · {archives.length} 个 ZIP 分包</p></div></div><p className="hint">每包最多 20 张或约 20 MB，逐包下载以减少手机内存占用。预览为缩略图，下载为完整输出尺寸。</p><div className="zip-buttons">{archives.map((group, index) => <button type="button" className="secondary" disabled={busy} key={index} onClick={() => void zip(index)}><FolderDown size={16}/>{archives.length === 1 ? "下载全部 ZIP" : `下载 ZIP ${index + 1}`}<small>({group.length} 张)</small></button>)}</div></div>}
      <div aria-live="polite" role="status">{zipProgress && <p className="notice">{zipProgress}</p>}{notice && <p className="notice">{notice}</p>}</div>
      <div className="bottom-notes"><div><LockKeyhole size={17}/><h3>你的图片，你做主</h3><p>不上传原图，不改动原文件。</p></div><div><SlidersHorizontal size={17}/><h3>为移动设备减负</h3><p>串行分批处理，结果暂存本地。</p></div><div><Upload size={17}/><h3>准备好，即可上架</h3><p>统一规格，一次下载一整组。</p></div></div>
      <p className="storage-note">每批最多 200 张 / 150 MB，原图最多 2400 万像素，输出边长 64–2560 px。结果暂存在本浏览器，点击“清空”移除；超过 24 小时的缓存会在下次打开时清理。关闭或刷新页面后需要重新选择图片。</p>
    </section>
  </div>;
}
