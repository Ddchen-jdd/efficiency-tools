# MVP 架构与授权边界

Next.js App Router + TypeScript + Tailwind CSS。首页注册一个工具，其余九个不实现。
图片在客户端执行，Next.js 仅提供页面及明确拒绝授权的占位 API。现有 Python 环境保留，不接入本次图片流程。

## 图片管线

1. 限制数量与源文件总量，读取前 256 KB 文件头，识别 JPG、PNG、WebP 与尺寸。
2. 校验像素上限后使用 createImageBitmap 解码；不支持时回退到 Image + 本地 Blob URL。
3. 按 contain 比例计算绘制区域，固定画布可居中留白；没有拉伸选项。
4. 输出透明 PNG/WebP 或背景填色 JPG，按设置叠加文字/图片水印。
5. Canvas.toBlob 编码，验证实际 MIME，防止 WebP 不支持时产生伪装的 PNG。
6. 输出和 480 px 缩略图存 IndexedDB；释放 ImageBitmap、画布与预览 Blob URL。
7. 队列串行执行，每张之间让出事件循环，每四张额外休息，逐张报告成功或错误。
8. ZIP 每组最多 20 张/约 20 MB，使用 fflate STORE 模式，不重复压缩已编码图片。

单张解码/编码不能硬中断；停止在单张结束后生效。ZIP 由用户逐包下载，减少并发占用。
单张图片解码仍会占用较多内存，限额不等于所有低端手机上的内存保证。

## 本地数据生命周期

File 对象不转 Base64，不发送图片到服务器。
IndexedDB 名为 `efficiency-tools-images`；每张用 UUID 标记，同名导出用序号避免覆盖。
每次重新处理前删除旧结果，清空删除本批结果。
超过 24 小时的缓存在打开工作台时删除。关闭后残留缓存可能保留至下次清理，不承诺关闭即删除或可恢复。

## 单工具授权契约

工具 ID：`product-image-batch`。

- `POST /api/authorization/activate`：请求 `{ toolId, activationCode }`；校验格式，目前返回 501 与 `authorized: false`。
- `GET /api/authorization/status?toolId=...`：目前返回 501、`mode: open-mvp`、`authorized: false`；未知工具返回 404。
- 不持久化或日志记录激活码，不发放授权 Cookie 或本地“已付费”标志。

真实授权必须加入身份认证、数据库、卡密哈希与兑换事务、按工具 entitlement、限流、CSRF/来源校验、到期/撤销和审计。
占位接口不具备这些能力，禁止直接用于收费生产环境。

本地算法无法靠前端授权可靠防复制。未来可售卖服务端处理额度、云端任务、存储等可在服务端强制校验的能力，需先确定商业边界。

## 验证边界

Playwright 用 Android Chrome 与 iPhone Safari 的设备参数运行 Chromium / WebKit。
这属于桌面内核和移动视口模拟，不等同真实手机。上线前需真机检查相册选择、方向、退后台、内存压力和下载保存位置。
没有实现支付或部署网站。
