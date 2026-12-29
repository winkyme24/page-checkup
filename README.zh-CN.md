[English](README.md)

# page-checkup 网页体检

用 390 × 844（手机）和 1366 × 768（电脑）两种视口打开真实网页，在本地生成附截图、问题位置和修复建议的报告。

![用仓库内坏样本生成的 HTML 报告，记录了文字对比度不足的时刻](docs/images/report.png)

## 安装和运行

需要 Node.js 22 或更新版本。克隆仓库后，在仓库目录执行下面三条命令。

```sh
npm ci
npx playwright install chromium --no-shell
node bin/page-checkup.js fixtures/good --lang zh
```

把 `fixtures/good` 换成构建后的文件夹或 HTTP(S) 网址。打开 `page-checkup-report/report.html`。同一目录还包含 JSON、Markdown 和证据 PNG。

macOS 和 Linux 尚未验证。

## 检查哪五样

| 检查项 | 证据 | 自带坏样本 |
| --- | --- | --- |
| 文字对比度 | 多个时刻的真实字形和背景像素，包含叠在画面上的 DOM 文字。 | ![浅色文字叠在浅色画布帧上](docs/images/example-contrast.png) |
| 手机横向溢出 | 文档宽度，以及可能把文档撑到溢出边缘的元素。 | ![地图图例超出手机右边缘](docs/images/example-overflow.png) |
| 点击操作 | 可重复的浏览器命中测试，以及少量低风险点击。 | ![上层元素挡住按钮点击](docs/images/example-pointer.png) |
| 键盘操作 | Tab 导航、焦点画面对比，以及用回车和空格探测原生展开控件和获许可的本地自定义控件。 | ![有焦点的按钮缺少可见标记](docs/images/example-keyboard.png) |
| 页面启动 | 浏览器异常、资源 404 和取样时的空白或单色画面。 | ![地图图钉资源缺失并返回 HTTP 404](docs/images/example-startup.png) |

报告区分确定问题和待人工复核的问题，并说明各项检查覆盖了什么范围。

## 让编程助手接着修

把 JSON 和截图交给助手，要求先修确定问题，再人工确认待复核项。[使用指南](docs/usage.zh-CN.md)提供可贴进 AGENTS.md 或 CLAUDE.md 的段落，以及配置、忽略规则和 CI 退出码。

## 实测结果

### 自带样本

执行 `npm test` 可以复算完整分项表，按页面、宽度、位置和适用的按键匹配应报项。加载和连续弹窗另行验证。

2026 年 12 月 30 日，在 Windows 和 Node.js 26.15.1 下，11 个测试全部通过。下表统计 8 个自带页面。
两份 README 的快速上手命令也分别在新克隆的目录里跑通并生成报告。

| 检查 | 应报 | 确诊命中 | 仅待复核命中 | 漏报 | 确诊误报 | 额外提醒 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 对比度 | 4 | 2 | 2 | 0 | 0 | 0 |
| 手机溢出 | 1 | 1 | 0 | 0 | 0 | 0 |
| 指针 | 8 | 4 | 4 | 0 | 0 | 0 |
| 键盘 | 14 | 2 | 12 | 0 | 0 | 0 |
| 启动 | 8 | 4 | 4 | 0 | 0 | 0 |
| 合计 | 35 | 13 | 22 | 0 | 0 | 0 |

### 独立盲测

Astra 用旧版 1280 × 800 电脑视口对提交 `461ffd1` 做了 32 页盲测。确诊 15/28，加提醒 25/28，确诊误报 0/15。当前修订版待独立复审。

### 真站

在 Windows 测试 20 个可交互 3D 页面和 3 个普通页面。要复现检查方法，用默认配置检查已获授权的链接，按报告的具体位置逐条核对截图和证据。真站网址和截图单独保留。结果仅描述所测样本。

1366 × 768 复测中，23 页均在首次运行完成两种宽度，单页最长 31.8 秒，含生成报告。原有 41 条、2 种根因全部复现，并新增 2 条同一对比度根因的待核实项。本轮共报 43 条，其中 32 条确定项、11 条待核实。32 条确定项均经人工核实，都是共享组件遮挡键盘焦点的重复表现。另一种根因是语言链接叠在不断变化的场景上，局部对比度不足。

## 局限

检查限于主文档中有限的取样范围。直接画进 canvas 或 WebGL 的文字需要人工查看。浏览器使用干净的配置，并拦截常见统计请求、写入请求和向外导航。拦截策略可能影响部分网页行为。报告保留在本地。详见[安全说明](SECURITY.zh-CN.md)。

## 同类工具

[axe-core 与 Playwright](https://playwright.dev/docs/accessibility-testing)可以组合使用，覆盖标签、ARIA 等更广的无障碍规则。[Lighthouse](https://developer.chrome.com/docs/lighthouse/accessibility/scoring/)将自动无障碍审计纳入页面评分。网页体检用 Playwright 做两种宽度的有限实测，再把取样画面和证据写入中英文报告。这些工具都有需要人工确认的情况。

## 以后打算做

- 增加内嵌框架和 Shadow DOM 的覆盖。
- 增加滚动取样位置，让可信应用可以配置明确的操作流程。
- 改善快速变化画面上的文字对比度取样。

## 参与和许可

查看[参与贡献](CONTRIBUTING.zh-CN.md)、[添加检查](docs/checks.zh-CN.md)、[更新记录](CHANGELOG.zh-CN.md)和[第三方声明](docs/third-party.zh-CN.md)。[标志](docs/images/logo.svg) · [分享图](docs/images/social-preview.png)

[![MIT 许可](docs/images/mit-badge.svg)](LICENSE)
