"use client";
import { FormEvent, useState } from "react";
import { IMAGE_TOOL_ID } from "@/lib/tools";

export function ActivationForm() {
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/authorization/activate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ toolId: IMAGE_TOOL_ID, activationCode: form.get("code") }) });
      const data = await response.json(); setMessage(data.message);
    } catch { setMessage("连接失败，请稍后再试。"); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="activation-form"><label>对应工具<select aria-label="对应工具" defaultValue={IMAGE_TOOL_ID}><option value={IMAGE_TOOL_ID}>商品图片批量处理</option></select></label><label>激活码<input name="code" aria-label="激活码" required maxLength={128} autoComplete="off" placeholder="输入激活码"/></label><button className="primary" disabled={busy}>{busy ? "正在检查…" : "检查激活码"}</button><p role="status" className="notice">{message || "授权服务尚未上线，请勿输入真实密钥、密码或购买激活码。"}</p></form>;
}
