# paper-cane

把一篇论文做成大约 3 分钟的动效解读页：一个双击就能打开的 HTML，用论文原图和动画讲清问题、做法和结果。可以拖进度、按章节跳、切倍速，也可以配中文旁白。

代码衍生自 [VividPaper](https://github.com/ManagerZhang10/vividpaper)（MIT）。画面上的工具名是 paper-cane；上游版权在 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)，不写进每一帧。

本地先看示例：打开 [index.html](index.html)，或直接打开 `examples/<名字>/<名字>.html`。

## 目录

| 路径 | 内容 |
| --- | --- |
| `engine/` | 画面引擎。Flash 版是 `pm.js` + `player.html`。标准版在 `engine/standard/`，依赖锁在 `engine/package.json` |
| `scripts/` | 拉论文、裁图、打包、自查、配音。`standard.py` 只给标准版用 |
| `skill/` | 给编程助手的流程：`SKILL.md` 和 `references/`。必须留在本仓库里用，`$ROOT` 是它的上一级 |
| `examples/` | 7 部成片，当回归样本。`examples/attention/film.js` 软链到 `skill/references/example-attention.js` |
| `tests/standard-attention/` | 标准版的最小样例 |
| `papers/` | 本地试稿，不进 Git |

两套引擎都留着。Flash 版只要 Python、PyMuPDF 和本机 Chrome，现有成片走这条。标准版要 Node ≥ 22，画面用 HyperFrames，能另出 mp4，以后提画面质量走这条。读论文、配音、自查是共用的。

## 用法

依赖：Python 3、`pip install pymupdf`、本机 Chrome（路径不标准时设 `CHROME`）。配音另要 `pip install -U edge-tts`。

对编程助手说：用 paper-cane 把某篇论文做成动效。它按 [skill/SKILL.md](skill/SKILL.md) 走。

```bash
python3 scripts/fetch_paper.py <arXiv id | 链接 | 本地.pdf> -o <短名>
python3 scripts/build.py <短名> -o <短名>/<短名>.html
python3 scripts/check.py <短名>/<短名>.html
python3 scripts/voice.py <短名>          # 可选
```

标准版：

```bash
python3 scripts/standard.py doctor
python3 scripts/standard.py install      # npm ci，约 120 MB，只进 engine/node_modules/
```

Flash 版画法见 [skill/references/craft.md](skill/references/craft.md) 和 [skill/references/api.md](skill/references/api.md)。标准版合同见 [skill/references/standard.md](skill/references/standard.md)。

## 本地试稿

`papers/` 被 gitignore。这台机器上的第一篇是 SPATEX，抽取结果在 `papers/spatex/source/`。

## 接下来

私有仓先收成自己的代码。后面按这个顺序加能力，这一轮还没做：

- 从 PDF 到成片更少手工
- 画面和动效质量
- 配音和中文讲解
- 更贴论文原图和数字，少讲错

## 许可

代码 MIT。`examples/` 里的论文插图版权归原作者，只在这个私有仓库里当回归样本，画面上注明出处。标准版依赖另有许可：HyperFrames Apache-2.0、GSAP Standard "no charge" license、Noto Sans SC OFL-1.1。
