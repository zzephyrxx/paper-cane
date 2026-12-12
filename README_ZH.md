<div align="center">

# paper-cane

**把计算机学术论文一键做成 3Blue1Brown 级别的可交互动效解读页与 1080p 视频。**

[![在线演示](https://img.shields.io/badge/在线演示-zzephyrxx.github.io%2Fpaper--cane-1F4BF4?style=flat-square)](https://zzephyrxx.github.io/paper-cane/)
[![开发状态](https://img.shields.io/badge/状态-积极开发_(Alpha)-F59E0B?style=flat-square)](#开发路线图)
[![开源协议: MIT](https://img.shields.io/badge/License-MIT-10B981?style=flat-square)](LICENSE)
[![CI](https://github.com/zzephyrxx/paper-cane/actions/workflows/ci.yml/badge.svg)](https://github.com/zzephyrxx/paper-cane/actions/workflows/ci.yml)

[English](README.md) · **简体中文** · [在线交互演示 ↗](https://zzephyrxx.github.io/paper-cane/) · [更新日志](CHANGELOG.md)

</div>

> **开发阶段提示**：`paper-cane` 目前处于积极开发阶段（`v0.2.0-alpha`），动画原语、AI 导演编排与工作台交互正在持续快速迭代，非常欢迎提 Issue 或 PR 一起打磨！

---

## 核心特性

告别干巴巴的文字总结和套模板的 PPT 卡片。**paper-cane** 是一个本地一键启动的现代化论文动画工作台：拖入 PDF 或粘贴 arXiv 链接，即可为这篇计算机论文量身生成带动态科学可视化、同步配音与原图运镜的解读动画：

- **Code-First 定制科学动画引擎（拒绝死板模板）**：内嵌 **GSAP 3**、**D3 v7**、**KaTeX**（真实论文级 LaTeX 数学排版）、**Rough.js** 与高分 **Canvas 2D CS 绘图 SDK**。AI 导演会针对论文独有的算法/数学/信号/张量机制直接编写纯时间函数 `custom-code` 动画（如 2D 向量旋转点积、粒子流、3D 立体张量、声学波束、实验曲线等），工作台右侧支持实时代码热编辑与自然语言单幕重做。
- **全幅无框原图影院 + 可视化聚焦框微调**：PyMuPDF 自动提取高清论文原图，支持在工作台里翻阅 PDF 原页拖框高精度裁图（最高 500 DPI）；内置防越界精准居中 Pan & Zoom 相机运镜 + SVG 抠空聚光遮罩，右侧可直接拖框调整 `CAM 01 / 02 / 03` 运镜落点。
- **双模式 AI 导演 + CLI 真实模型选择与权限开放**：
  - **本机 Coding Agent CLI（免填 API Key）**：原生支持 **Antigravity CLI (`agy`)**（自动执行 `agy models` 实时拉取本机全部可用模型）、**Claude Code (`claude`)** 与 **OpenAI Codex (`codex`)**；支持开放工作区读写权限（`--add-dir`），让模型直接查阅完整 `paper.txt`、图表索引与原图，忠实还原论文数字与公式。
  - **大模型 API 直连**：支持 OpenAI、Anthropic、Google Gemini 及任意 OpenAI 兼容接口（DeepSeek / 中转 / Ollama）。
- **篇幅深度可调 + 多种生动口播人格**：创建时一键选择 **速览精讲（~1.5m）** / **深度拆解（~3.5m）** / **硬核大师课（~6m）**，搭配 **3B1B 启发式** / **硬核科普类比** / **顶会 Oral 精炼** 三种讲解风格。
- **4 套无边框视觉风格实时切换**：**3B1B 暗夜影院**、**Distill 期刊白**、**深空科研蓝图**、**瑞士极简画廊**，出片前后零延迟切换，并支持 `16:9` / `3:4` / `9:16` 三种画幅。
- **中英双语 TTS + 轻柔动作音效 + 双格式导出**：开箱内置免费 **Edge TTS** 多音色与可选 OpenAI TTS（增量缓存、逐幕修改自动重配并校准时长）+ 可选确定性程序化动作音效；支持导出**离线单文件 HTML**（内置 `O` 缩略图总览、`L` 激光笔、`D` 画笔批注）以及 **1080p 高清 MP4**（Chrome CDP 无损提速 + FFmpeg 音画混音）。

---

## 实机画面预览

| 2D 向量空间 Q·K 点积投影 + 实时 KaTeX 与 Softmax | 140 粒子多头子空间演化 + 3D 等轴测张量 |
| :---: | :---: |
| ![几何点积直觉](docs/media/scene-qk-geo.png) | ![多头子空间粒子流](docs/media/scene-particles.png) |
| **开放画布 KaTeX 公式台** | **浅色现代编辑台上传与参数面板** |
| ![KaTeX 公式台](docs/media/scene-katex.png) | ![工作台首页](docs/media/studio-home.png) |

> 无需安装任何环境，立刻在浏览器中试玩离线交互演示：**[https://zzephyrxx.github.io/paper-cane/](https://zzephyrxx.github.io/paper-cane/)**

---

## 一键启动

### 环境要求
- **Python 3.10+**（推荐安装 [`uv`](https://docs.astral.sh/uv/) 实现秒级虚拟环境初始化）
- **Node.js 20+**
- **Chrome / Chromium** 与 **FFmpeg**（用于导出 1080p MP4）
- 本机已登录的 CLI 工具（`agy` / `claude` / `codex`）**或**大模型 API Key

### 启动命令

```bash
git clone https://github.com/zzephyrxx/paper-cane.git
cd paper-cane
./start.sh
```

脚本会自动准备 `backend/.venv`、构建前端与独立播放器并打开 `http://127.0.0.1:18765`（端口占用会自动顺延，也支持 `PAPER_CANE_PORT=9000 ./start.sh` 指定）。
前后端热重载开发模式：

```bash
./start.sh --dev
```

---

## 快捷键一览

| 按键 | 功能 |
| --- | --- |
| `Space` | 播放 / 暂停 |
| `←` / `→` | 后退 / 快进 5 秒 |
| `1` / `2` / `4` | 切换 1× / 2× / 4× 倍速 |
| `M` | 静音开关 |
| `O` | 全片缩略图总览（离线 HTML 播放器） |
| `L` | 激光笔（离线 HTML 播放器） |
| `D` / `C` | 画笔批注 / 清空本页（离线 HTML 播放器） |

---

## 开发路线图

- [x] 本地浅色编辑台：PDF 拖拽上传、arXiv 链接解析、项目管理持久化
- [x] Code-First 定制科学动画沙箱（`GSAP` + `D3` + `KaTeX` + `Rough.js` + `Canvas 2D`）
- [x] 防越界论文原图运镜 + 交互式 PDF 框选裁图 + 聚焦框可视化微调
- [x] 双模式 AI 导演（Antigravity `agy` / Claude / Codex CLI + 直连 API）与实时模型选择
- [x] 3 档篇幅深度调节（1.5m / 3.5m / 6m）与 3 种口播叙事风格
- [x] 离线单文件 HTML（含演讲工具）+ Chrome CDP 极速无损 1080p MP4 导出
- [ ] 自动多轮视觉自查与代码自愈（无头截图检测 `custom-code` 排版并自动微调）
- [ ] `kit` 内置轻量 Three.js / WebGL 3D 科学绘图能力
- [ ] 多论文对比模式与批量队列生成
- [ ] 讲稿 PDF 与可编辑演示稿导出

---

## 参与贡献与许可

欢迎提交 Issue 或 Pull Request，详情请见 [CONTRIBUTING.md](CONTRIBUTING.md)。

- 代码采用 **MIT** 开源协议（见 [LICENSE](LICENSE)）。
- 本项目早期衍生自 [VividPaper](https://github.com/ManagerZhang10/vividpaper)（MIT），上游版权声明完整保留于 [NOTICE](NOTICE)。
- 内置示例中的论文插图版权归原作者所有，仅用于教学演示并在画面中注明出处。
