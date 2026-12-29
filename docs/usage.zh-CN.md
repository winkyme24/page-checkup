[English](usage.md)

# 使用网页体检

安装 [Node.js](https://nodejs.org/) 22 或更新版本，然后在仓库目录执行下面三条命令。

```sh
npm ci
npx playwright install chromium --no-shell
node bin/page-checkup.js fixtures/good
```

Linux 可用 `npx playwright install --with-deps chromium --no-shell` 安装 Chromium 和系统依赖。如果环境限制了沙箱，请换到允许 Chromium 沙箱的环境。运行 `npm test` 检查安装。

## 输入和报告

```sh
node bin/page-checkup.js fixtures/good --out checkup-local
node bin/page-checkup.js fixtures/good --lang zh --out checkup-zh
```

把 `fixtures/good` 换成包含 `index.html` 和资源的构建目录。开发服务器或依赖服务端路由的应用可在同一位置传入运行中的 HTTP 地址。本地静态服务器只读取指定目录内的文件及资源。每次运行使用新的输出目录，已有报告文件时会提示错误。

默认视口为手机 390 × 844、电脑 1366 × 768。

| 文件 | 用途 |
| --- | --- |
| `report.html` | 可直接在本地打开，截图已内嵌，无需服务器。 |
| `report.md` | 适合阅读和分享，需与 PNG 一起传递。 |
| `report.json` | 交给 AI 或 CI 使用。字段名、问题代码和严重程度值在第 1 版协议内保持稳定。 |
| `evidence-*.png` | 视口截图。证据中的矩形用截图视口内的 CSS 像素坐标表示。 |

「确定有问题」有直接证据，例如同源资源返回 404，或点击命中测试重复命中其他元素。「拿不准，请人看」表示证据仍不充分。检查覆盖信息会说明取样和未查范围，结果只对实际取样有效。

## 配置和忽略规则

可把 `page-checkup.config.json` 放在当前目录，或用 `--config path/to/file.json` 指定。命令行的语言设置优先于配置文件。默认四个对比度取样时刻从本轮取样开始计算，证据会记录实际截图时间。

确定对比度问题主要靠配对截图，分别取到字形和背景像素。如果两张截图之间的运动过多，检查会尝试用原始画面的邻近像素估算背景。估算结果只会列为待人工复核。

截图取的是 Chromium 当前呈现的画面。字体尚在加载时，这一帧可能和后续画面不同。

检查参考普通文字 4.5:1、大号文字 3:1 的阈值。做正式符合性评估时，还应直接核对设计中指定的前景色和背景色。[WCAG 2.2 最低对比度](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

```json
{
  "lang": "zh",
  "sampleTimesMs": [0, 400, 1200, 2400],
  "allowSoftwareWebGL": false,
  "trustedKeyboardControls": [],
  "ignore": [
    {
      "check": "overflow",
      "code": "overflowHit",
      "viewport": "mobile",
      "location": "#demo-stage",
      "reason": "此演示是特意做坏的手机布局样本。"
    }
  ]
}
```

- `sampleTimesMs` 接受 2 到 8 个严格递增的整数，范围为 0 到 12000。截图和渲染可能使实际时刻比请求值晚。
- 仅对可信站点启用 `allowSoftwareWebGL`。它会开启 Chromium 安全保障较低的 SwiftShader 软件回退。检查任意网址时请关闭此设置。
- 检查可信的本地文件夹时，可在 `trustedKeyboardControls` 中填写最多 12 个精确的 ID 选择器，例如 `#preview-options`。只许可确定仅改变本地显示状态的控件，并用 `aria-pressed` 或 `aria-expanded` 表示可观测状态。控件须可用 Tab 到达，并通过工具的安全检查。报告会列出检测到的自定义控件及其未验证的激活按键。
- 每条忽略都要填写 `check` 和理由。可以用 `code`、`viewport`、`location` 和 `severity` 按报告里的值精确匹配。采用第一条匹配的规则。忽略项及理由仍保留在报告里，但不影响 CI 结果。

## CI

| 退出码 | 含义 |
| --- | --- |
| `0` | 运行完成，没有未忽略的确定问题。仍可能有待人工复核的问题或未采样状态。 |
| `1` | 运行完成，发现至少一条未忽略的确定问题。 |
| `2` | 参数无效、浏览器或报告操作失败，或本轮检查不完整。查看覆盖情况和命令行错误。 |

命令行和报告摘要会标出加载过程或连续浏览器弹窗影响的检查。取样结束时仍在加载，或关键检查中断，退出码为 2。取样期间完成加载时，报告也会标出受影响的检查。中断本身属于覆盖提示。

在 CI 中先构建网站再执行命令。即使命令失败，也可在产物步骤保存报告目录。涉及敏感页面时请保留为私密产物。Chromium 的安装方式可以参考本项目的[测试流程](../.github/workflows/ci.yml)。

## 可贴进 AGENTS.md 或 CLAUDE.md

> 交付前端改动前，用 page-checkup 检查构建后的目录或正在运行的本地开发网址。每次使用新的 `--out` 目录，先读 `report.json`，再打开 `report.html` 或对应 PNG。根据视口、选择器、截图和证据修复确定问题，人工核对待复核项，并交代未查范围。修复后重跑。只有确认表现符合预期时才用精确规则忽略，并写清理由。请使用本地样本或已获授权的测试网址。
