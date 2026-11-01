import Link from "next/link";
import { ChevronRight, ImageIcon, ShieldCheck } from "lucide-react";
import { ImageWorkbench } from "@/components/image-workbench";

export default function ImagePage() {
  return <main className="page-container"><div className="breadcrumbs"><Link href="/">工具中心</Link><ChevronRight size={12}/><span>商品图片批量处理</span></div><section className="page-heading"><div><div className="eyebrow"><span/>电商卖家的日常好帮手</div><h1><span className="heading-icon"><ImageIcon size={26}/></span>商品图片批量处理<span className="mvp-badge">MVP</span></h1><p>一组图片，一次搞定。统一尺寸、轻量压缩、批量水印，让商品更出彩。</p></div><span className="privacy-pill"><ShieldCheck size={15}/>原图不上传 · 隐私更安心</span></section><ImageWorkbench/></main>;
}
