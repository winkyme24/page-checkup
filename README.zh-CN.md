[English](README.md)

[![测试](https://github.com/winkyme24/page-checkup/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/winkyme24/page-checkup/actions/workflows/ci.yml)

# page-checkup 网页体检

给开发和测试网页的人用。page-checkup 用 Chromium 在手机和电脑宽度下打开网页，帮你找出访客可能看不清、点不到或无法用键盘操作的地方，并在本地报告中附上截图、元素位置和修复建议。

可以配合 Lighthouse 的审计评分和 axe-core 的无障碍规则使用。page-checkup 专注于两种宽度下的实际交互和画面证据，也会在动画的多个时刻取样测文字对比度。[Lighthouse 无障碍评分](https://developer.chrome.com/docs/lighthouse/accessibility/scoring/) · [在 Playwright 中使用 axe-core](https://playwright.dev/docs/accessibility-testing)

按[安装说明](#安装和运行)装好依赖后，在仓库目录复制这条命令，就能检查自带的正常样本。

~~~sh
node bin/page-checkup.js fixtures/good --lang zh
~~~

![用仓库内坏样本生成的 HTML 报告，记录了文字对比度不足的时刻](docs/images/report.png)

## 安装和运行

需要 Node.js 22 或更新版本。

```sh
git clone https://github.com/winkyme24/page-checkup.git
cd page-checkup
npm ci
npx playwright install chromium --no-shell
node bin/page-checkup.js fixtures/good --lang zh
```

把 `fixtures/good` 换成构建后的文件夹或 HTTP(S) 网址。打开 `page-checkup-report/report.html`。同一目录还包含 JSON、Markdown 和证据 PNG。默认视口为手机 390 × 844、电脑 1366 × 768。

2026 年 12 月 29 日（UTC），GitHub Actions 上的 Ubuntu 22.04.5 LTS、macOS 26.7.3（Arm64）和 Windows Server 2025 均使用 Node.js 22.24.0 与 Chromium 跑过全部 11 个测试。[测试记录](https://github.com/winkyme24/page-checkup/actions/runs/52637131140)

## 检查哪五样

| 检查项 | 证据 | 自带坏样本 |
| --- | --- | --- |
| 文字对比度 | 多个时刻的真实字形和背景像素，包含叠在画面上的 DOM 文字。 | ![浅色文字叠在浅色画布帧上](docs/images/example-contrast.png) |
| 手机横向溢出 | 文档宽度，以及可能把页面撑出屏幕的元素。 | ![地图图例超出手机右边缘](docs/images/example-overflow.png) |
| 点击操作 | 可重复的浏览器命中测试，以及少量低风险点击。 | ![上层元素挡住按钮点击](docs/images/example-pointer.png) |
| 键盘操作 | Tab 导航、焦点画面对比，以及用回车和空格探测原生展开控件和获许可的本地自定义控件。 | ![有焦点的按钮缺少可见标记](docs/images/example-keyboard.png) |
| 页面启动 | 浏览器异常、资源 404 和取样时的空白或单色画面。 | ![地图图钉资源缺失并返回 HTTP 404](docs/images/example-startup.png) |

报告区分确定问题和待人工复核的问题，并说明各项检查覆盖了什么范围。

## 让编程助手接着修

把 JSON 和截图交给助手，要求先修确定问题，再人工确认待复核项。[使用指南](docs/usage.zh-CN.md)提供可贴进 AGENTS.md 或 CLAUDE.md 的段落，以及配置、忽略规则和 CI 退出码。

## 实测结果

### 自带样本

执行 `npm test` 可以复算完整分项表，按页面、宽度、位置和适用的按键匹配应报项。加载和连续弹窗另行验证。

2026 年 12 月 30 日，Windows 本机使用 Node.js 26.15.1 跑过全部 11 个测试。两份 README 的快速上手命令均在新克隆的目录里生成了报告。

下表是 8 个自带页面在 Windows 上的结果，托管 Ubuntu 的分项数字一致。macOS 命中的 4 条对比度问题中，有 2 条为待复核。三个系统均命中全部 35 项，确诊误报和额外提醒均为 0。

| 检查 | 应报 | 确诊命中 | 仅待复核命中 | 漏报 | 确诊误报 | 额外提醒 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 对比度 | 4 | 4 | 0 | 0 | 0 | 0 |
| 手机溢出 | 1 | 1 | 0 | 0 | 0 | 0 |
| 指针 | 8 | 4 | 4 | 0 | 0 | 0 |
| 键盘 | 14 | 2 | 12 | 0 | 0 | 0 |
| 启动 | 8 | 4 | 4 | 0 | 0 | 0 |
| 合计 | 35 | 15 | 20 | 0 | 0 | 0 |

### 独立盲测

另一个 AI 模型以两种默认视口，对提交 `3193711` 做了独立盲测。原组包含 32 个计分页和 5 个用于验证中断与安全行为的页面。全新一组有 6 个带已知问题的页面和 6 个对照页。两组样本都小，结果仅反映这些页面上的表现。

| 组别 | 页数 | 应报 | 确诊 | 仅提醒 | 未检出 | 确诊误报 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 原组 | 37 | 28 | 16 | 10 | 2 | 0/16 |
| 全新 | 12 | 8 | 0 | 6 | 2 | 未见误报。确诊为 0，误报率不适用。 |

两组均未出现额外的待核实误报。

### 真站

在 Windows 测试 20 个可交互 3D 页面和 3 个普通页面。要复现检查方法，用默认配置检查已获授权的链接，按报告的具体位置逐条核对截图和证据。真站网址和截图单独保留。结果仅描述所测样本。

1366 × 768 复测中，23 页均在首次运行完成两种宽度，单页最长 31.8 秒，含生成报告。原有 41 条、2 种根因全部复现，并新增 2 条同一对比度根因的待核实项。本轮共报 43 条，其中 32 条确定项、11 条待核实。每条确定项的证据都由 AI 审查员看图核对过，都是共享组件遮挡键盘焦点的重复表现。另一种根因是语言链接叠在不断变化的场景上，局部对比度不足。

## 局限

检查限于主文档中有限的取样范围。直接画进 canvas 或 WebGL 的文字需要人工查看。浏览器使用干净的配置，并拦截常见统计请求、写入请求和向外导航。拦截策略可能影响部分网页行为。报告保留在本地。详见[安全说明](SECURITY.zh-CN.md)。

## 以后打算做

- 增加内嵌框架和 Shadow DOM 的覆盖。
- 增加滚动取样位置，让可信应用可以配置明确的操作流程。
- 改善快速变化画面上的文字对比度取样。

## 参与和许可

查看[参与贡献](CONTRIBUTING.zh-CN.md)、[添加检查](docs/checks.zh-CN.md)、[更新记录](CHANGELOG.zh-CN.md)和[第三方声明](docs/third-party.zh-CN.md)。[标志](docs/images/logo.svg) · [分享图](docs/images/social-preview.png)

可在本地运行 `npm test`，也可查看 [GitHub Actions 测试配置](.github/workflows/ci.yml)。

[![MIT 许可](docs/images/mit-badge.svg)](LICENSE)
