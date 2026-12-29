[English](checks.md)

# 添加检查模块

在 `src/checks/` 里新增模块，并在 `src/audit.js` 的注册表和 `src/config.js` 的 ID 列表中登记。模块提供固定的 `id` 和异步函数 `run(services)`。在 `src/messages.js` 补齐中英文检查名称、问题标题和提示。

- `inspect(fn, input)` 在 Chromium 的隔离 JavaScript 环境中执行函数。函数的第一个参数提供 `src/dom.js` 的 DOM 辅助函数。浏览器和运行器之间只传可序列化的数据，网页 DOM 的值一律按不可信数据处理。
- `capture(options)` 获取当前视口的 PNG。用 `attach(buffer)` 得到自动生成的文件名，再用 `add({ code, severity, location, rectangle, evidence, screenshot, fix })` 记录问题。`code` 和 `fix` 是翻译键，矩形使用截图时的视口坐标。
- 调用 `note(status, key, evidence)` 记录实际覆盖范围。状态可选 `checked`、`partial` 或 `skipped`，并说明不支持或未执行的情况。证据不充分用 `review`，只在证据直接且归因稳定时用 `confirmed`。
- 需要执行安全的输入探测时，先调用 `restrictInteraction()`，这会收紧当前视口余下流程的网络策略。操作后用 `targetChanged()` 检查是否导航，若文档已变化就结束当前探测。
- 提交最小好、坏样本，验证发现项、证据和正常对照样本。明确标出超时和未查项。
