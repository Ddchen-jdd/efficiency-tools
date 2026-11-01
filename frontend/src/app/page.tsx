import Link from "next/link";
import { ArrowUpRight, ImageIcon, ShieldCheck } from "lucide-react";
import { TOOL_CAPACITY, tools } from "@/lib/tools";

export default function Home() {
  return <main className="page-container home"><div className="eyebrow"><span/>电商日常，轻松一点</div><h1>把重复的工作，<br/><em>交给工具。</em></h1><p className="home-intro">为中小电商卖家打造的效率工具箱。少一点繁琐，多一点时间经营生意。</p><div className="home-stats"><span><strong>01</strong> 个工具已上线</span><span><strong>{TOOL_CAPACITY}</strong> 个工具位预留</span><span><ShieldCheck size={16}/>图片在本机处理</span></div><div className="tool-section-heading"><h2>你的工具箱</h2><span>从商品图片开始</span></div><div className="tool-grid">{tools.map(tool => <Link href={tool.href} key={tool.id} className="tool-card"><span className="tool-card-icon"><ImageIcon size={27}/></span><span className="tool-card-badge">可使用 · MVP</span><h2>{tool.name}</h2><p>{tool.description}</p><div className="tool-card-bottom"><span>尺寸统一 / 压缩 / 水印 / ZIP</span><ArrowUpRight size={23}/></div></Link>)}<div className="coming-card"><span className="coming-plus">+</span><h2>更多工具，逐步加入</h2><p>其余 9 个工具尚未开发。<br/>先把一件事做好。</p></div></div><p className="home-disclaimer">当前 MVP 开放体验。单工具卡密授权服务尚未接入，暂不售卖激活码。</p></main>;
}
