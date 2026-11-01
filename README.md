# 效率工具箱（Efficiency Tools）

手机优先的在线工具网站项目。计划支持购买激活码后使用对应工具。

当前处于开发环境与项目基础准备阶段，尚未开发网站业务功能。

## 目录说明

- `frontend/`：前端项目（后续初始化）
- `backend/`：后端项目（后续初始化）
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
