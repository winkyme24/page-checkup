[English](README.md)

# page-checkup 网页体检

用手机和电脑宽度打开真实网页，在本地生成附截图、问题位置和修复建议的报告。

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
| 键盘操作 | 实际 Tab 导航、焦点画面对比，以及用 Enter 和空格键操作原生展开控件。 | ![有焦点的按钮缺少可见标记](docs/images/example-keyboard.png) |
| 页面启动 | 浏览器异常、资源 404 和取样时的空白或单色画面。 | ![地图图钉资源缺失并返回 HTTP 404](docs/images/example-startup.png) |

报告区分确定问题和待人工复核的问题，并说明各项检查覆盖了什么范围。

## 让编程助手接着修

把 JSON 和截图交给助手，要求先修确定问题，再人工确认待复核项。[使用指南](docs/usage.zh-CN.md)提供可贴进 AGENTS.md 或 CLAUDE.md 的段落，以及配置、忽略规则和 CI 退出码。

## 实测结果

2026 年 12 月 30 日，在 Windows 和 Node.js 26.15.1 环境下，六个测试全部通过。五个自制页面覆盖正常页面、五类故意做坏的检查项、弹窗、空白画面和被不透明图层挡住的键盘焦点。安装后执行 `npm test` 可复现样本测试。

英文和中文版的快速上手命令也分别在全新检出中跑通，并生成了报告。

同日在 Windows 实测了 20 个可交互 3D 页面和 3 个普通页面。23 页均完成了两种宽度，其中 1 页首次运行的电脑宽度未完成，重跑后通过。首次运行最长 41.7 秒，需重跑的页面两次合计 65.7 秒。耗时均含生成报告。

逐条人工看图后，32 条确定项均属实，误报为 0/32。另外 9 条待复核项也经核实。多数问题来自共享页面组件，因此这里按样本中的发生次数计数。尚未测量漏报率。

要复现方法，对已获授权的网址用默认配置运行 CLI，查看两种宽度，逐条用截图和浏览器证据核对确定项，再用误报数除以确定项总数。仓库自带完整的测试样本。真站网址清单和具体问题证据单独保留。

## 局限

检查限于主文档中有限的取样范围。直接画进 canvas 或 WebGL 的文字需要人工查看。浏览器使用干净的配置，并拦截常见统计请求、写入请求和向外导航。拦截策略可能影响部分网页行为。报告保留在本地。详见[安全说明](SECURITY.zh-CN.md)。

## 同类工具

[axe-core 与 Playwright](https://playwright.dev/docs/accessibility-testing)可以组合使用，覆盖标签、ARIA 等更广的无障碍规则。[Lighthouse](https://developer.chrome.com/docs/lighthouse/accessibility/scoring/)将自动无障碍审计纳入页面评分。网页体检用 Playwright 做两种宽度的有限实测，再把取样画面和证据写入中英文报告。这些工具都有需要人工确认的情况。

## 以后打算做

- 增加内嵌框架和 Shadow DOM 的覆盖。
- 增加滚动取样位置，让可信应用可以配置明确的操作流程。
- 改善快速变化画面上的文字对比度取样。

## 参与和许可

查看[参与贡献](CONTRIBUTING.zh-CN.md)、[添加检查](docs/checks.zh-CN.md)和[更新记录](CHANGELOG.zh-CN.md)。Playwright 使用 Apache-2.0，pngjs 使用 MIT。[标志](docs/images/logo.svg) · [分享图](docs/images/social-preview.png)

[![MIT 许可](docs/images/mit-badge.svg)](LICENSE)
