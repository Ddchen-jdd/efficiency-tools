import Link from "next/link";
import { Boxes, ChevronRight, KeyRound } from "lucide-react";

export function SiteHeader() {
  return <header className="site-header"><div className="header-inner"><Link href="/" className="brand"><span className="brand-icon"><Boxes size={23}/></span><span>效率工具箱<small>EFFICIENCY TOOLS</small></span></Link><nav aria-label="主导航"><Link className="nav-active" href="/">工具中心</Link><Link href="/activate" className="activation-link"><KeyRound size={15}/><span>卡密激活</span><ChevronRight size={14}/></Link></nav></div></header>;
}
