# 效率工具箱（Efficiency Tools）

手机优先的在线工具网站项目。计划支持购买激活码后使用对应工具。

当前实现第一个 MVP：商品图片批量处理器。面向中小电商卖家，使用 Next.js、TypeScript、Tailwind CSS。

## 启动图片 MVP

```powershell
cd C:\Users\34310\Documents\EfficiencyTools\frontend
npm ci
npm run dev
```

在本机浏览器访问 http://127.0.0.1:3000 ，从工具中心进入图片处理器。之后再次启动只需 `npm run dev`。
默认仅绑定本机，不是外网部署。Node.js 最低 20.9，本机使用 Node.js 24。

```powershell
# 在 frontend 目录中
npm run typecheck
npm run build
npx playwright install chromium webkit
npm test
# 启动生产构建（不代表部署）
npm run start
```

### 功能与边界

- JPG、PNG、WebP 多选，等比缩放或固定画布居中留白，无拉伸。
- JPG/WebP 压缩质量，PNG 无损；透明背景或填色；文字与图片水印。
- 前后预览、单图下载、ZIP 分包、进度与失败原因、停止与重新处理。
- 每批最多 200 张 / 150 MB；单文件最多 20 MB、2400 万像素；输出边长 64–2560 px。
- 每包最多 20 张或约 20 MB，用户逐包下载。单张超过目标大小时单独成包，ZIP 本身还有少量目录开销。
- 结果存在本浏览器 IndexedDB；清空删除本批结果。超过 24 小时的缓存在下次打开时清理。
- 刷新/关闭页面不会恢复列表，请及时下载；浏览器也可能自行清理结果。
- 不支持 HEIC、GIF、SVG。动画 WebP 输出静态帧；不支持 WebP 编码的浏览器会明确报错，可改选 JPG/PNG。
- JPG 不支持透明，会填充背景色；预览为缩略图，下载为设定输出尺寸。
- 水印图片最多 400 万像素。串行处理在每张结束时响应停止，不能中断正在进行的浏览器解码。
- 限额降低内存风险，不保证所有低内存手机均能处理最大尺寸。真实手机需额外验收。

### 授权与安全

工具 ID 为 `product-image-batch`。当前开放体验，无可靠付费访问控制。
`/activate` 与 `/api/authorization/{activate,status}` 为占位入口，未接入时返回 501、`authorized: false`。
不存储或日志记录激活码。售卖前必须实现真正的服务端授权与受保护能力。
浏览器本地处理代码可被查看与复制，前端锁定不构成可靠防破解。未实现支付，未部署生产环境。
详见 `docs/architecture.md` 和 `docs/testing.md`。

## 目录说明

- `frontend/src/app/`：页面、样式及 Next.js 服务端占位接口
- `frontend/src/components/`：图片工作台、导航、激活表单
- `frontend/src/lib/image/`：解码、处理、本地存储与 ZIP 下载
- `frontend/src/lib/tools.ts`：工具注册表，预留总容量 10，目前只注册一个
- `frontend/tests/`：Chromium / WebKit 移动视口浏览器测试
- `backend/`：独立 Python 服务预留，本 MVP 暂不启动
- `docs/`：项目文档
- `scripts/`：开发辅助脚本
- `.venv/`：本机 Python 虚拟环境，已被 Git 忽略
- `requirements.txt`：当前使用的 Python 直接依赖及版本

## Python 开发环境

本项目使用 Python 3.13.17。打开 PowerShell，依次运行：

```powershell
cd C:\Users\34310\Documents\EfficiencyTools
.\.venv\Scripts\Activate.ps1
python --version
python -m pip --version
```

激活只影响当前终端会话。每次打开新终端，需要重新激活。

也可以直接指定项目解释器，不依赖全局 PATH：

```powershell
.\.venv\Scripts\python.exe --version
.\.venv\Scripts\python.exe -m pip check
```

VS Code 中应选择 `.venv\Scripts\python.exe` 作为 Python 解释器。

## 在新目录重建 Python 环境

已有官方 Python 3.13 的电脑可以运行：

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

## 版本管理

`.gitignore` 已忽略虚拟环境、Node.js 依赖目录、本地环境变量和常见私钥文件。
提交前使用 `git status` 与 `git diff --cached` 核对内容，避免提交密码、API Key 或访问令牌。

四个基础目录中的 `.gitkeep` 用于让 Git 保存暂时为空的目录。
