[English](CONTRIBUTING.md)

# 参与贡献

1. 使用 Node.js 22 或更新版本，运行 `npm ci` 和 `npx playwright install chromium --only-shell`。
2. 运行 `npm test`，并在 PR 写明操作系统、版本和测试结果。
3. 修改检查逻辑时，附上可以单独复现的好、坏样本。网页和截图不要包含私人信息。同步更新中、英文说明。
4. 查看[如何添加检查](docs/checks.zh-CN.md)了解接口，查看[安全说明](SECURITY.zh-CN.md)了解私密报告渠道。

反馈误报时，请附上脱敏截图，并说明出现误判时的页面状态。比起真实网址，更欢迎附带对照样本的最小本地复现。
