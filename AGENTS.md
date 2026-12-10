# AGENTS.md — paper-cane

把一篇论文做成约 3 分钟的动效解读页（单文件 HTML）。

## 目录

| 路径 | 内容 |
| --- | --- |
| `engine/` | Flash 版：`pm.js`、`player.html`。标准版：`engine/standard/`（播放器、字幕层、kit、片头/回顾/一幕模板）。`engine/package.json` 锁定 hyperframes 0.9.19、GSAP、Noto Sans SC |
| `scripts/` | 拉论文、裁图、打包、自查、配音。`standard.py` 和 `standard_node.mjs` 只给标准版用 |
| `skill/` | `SKILL.md` 和 `references/`（`api.md`、`craft.md`、`standard.md`、`example-attention.js`）。不要把 `skill/` 单独拷走 |
| `examples/<短名>/` | 回归成片：`film.js`、`figures/`、`story.md`、`<短名>.html`、`<短名>_sheet.png`，配了音的还有 `voice/`。`source/` 只提交 `meta.json` |
| `tests/standard-attention/` | 标准版最小回归样例，不上首页 |
| `papers/` | 本地试稿。不提交 |
| `index.html`、`docs/media/` | 本地示例首页和动图片段 |

`examples/attention/film.js` 指向 `skill/references/example-attention.js`。范例只改后者。

## 规则

1. **片尾的 paper-cane 署名留着。** 两个引擎都在片尾画「本视频由开源工具 paper-cane 生成」和徽章「★ Star | zzephyrxx/paper-cane」，播放器页脚链到 https://github.com/zzephyrxx/paper-cane ，页面标题和 `<meta name="generator">` 写 paper-cane。不加开关去掉它们。VividPaper 的版权只写在 LICENSE 和 NOTICE，不要写回画面。右上角默认品牌是 `paper-cane`；某一部片子要署别的名字，写那部的 `brand`。
2. 改了 `engine/` 或 `scripts/` 后，按引擎重新 build + check，全部零问题再提交。改了两边共用的脚本，两边都跑：
   - Flash：
     ```bash
     for d in examples/*/; do n=$(basename $d); python3 scripts/build.py $d -o $d$n.html && python3 scripts/check.py $d$n.html; done
     ```
   - 标准版（`standard.py doctor` 全是 ✓ 之后）：
     ```bash
     python3 scripts/build.py tests/standard-attention && python3 scripts/check.py tests/standard-attention
     ```
3. 画面必须是时间的纯函数（不读真实时间、不用无种子随机），否则拖进度、倍速、自查和 mp4 都会错。标准版每一幕的 GSAP 时间线必须建成 paused 并登记到 `window.__timelines`，不用 `Date.now()` / `performance.now()`、无种子的 `Math.random()`、计时器或 `repeat: -1`。
4. demo 里的事实和数字只从论文原文取，示意数字在画面上标「示意」；论文原图必须在画面上写出处。
5. Flash 版只依赖 Python 标准库、PyMuPDF 和本机 Chrome，不引入 npm、Playwright 或其他运行时。`voice.py` 的 `edge-tts` 只在配音时装，其余脚本不能依赖它。标准版是可选项，依赖锁在 `engine/package.json`，只在用标准版时安装。Flash 版脚本不得 import 或调用 node。
6. `papers/` 不进 Git。不要改 git 身份，也不要把提交作者改回上游仓库。
