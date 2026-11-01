import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = { title: "商品图片批量处理 · 效率工具箱", description: "为中小电商卖家打造的图片批量处理工具。尺寸、压缩、水印一站完成，图片仅在浏览器本地处理。" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body><SiteHeader/>{children}<footer className="site-footer"><span>效率工具箱 <span className="footer-dot">·</span> 给生意多一点效率</span><span>为中小电商卖家而造</span></footer></body></html>;
}
