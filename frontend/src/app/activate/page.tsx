import Link from "next/link";
import { KeyRound } from "lucide-react";
import { ActivationForm } from "@/components/activation-form";

export default function ActivatePage() {
  return <main className="page-container activation-page"><div className="card activation-card"><span className="tool-card-icon"><KeyRound size={28}/></span><h1>单工具卡密激活</h1><p>此处预留按工具独立授权的入口。当前 MVP 开放体验，尚未接入授权校验或支付。</p><ActivationForm/><Link href="/tools/product-image-batch" className="text-button">返回图片处理器 →</Link></div></main>;
}
