[简体中文](checks.zh-CN.md)

# Add a check

Define an object under `src/checks/` and add it to the registry in `src/audit.js` and the allowed IDs in `src/config.js`. Give the module a stable `id` and an async `run(services)` function. Add English and Chinese names, finding titles and hints in `src/messages.js`.

- `inspect(fn, input)` evaluates a function in Chromium's isolated JavaScript world. Its first argument gives you the DOM helpers from `src/dom.js`. Pass only serializable data between the runner and browser. Treat DOM values as untrusted.
- `capture(options)` makes a PNG of the visible viewport. `attach(buffer)` returns a generated filename, then `add({ code, severity, location, rectangle, evidence, screenshot, fix })` records the finding. Code and fix are translation keys. Rectangle values are viewport coordinates at capture time.
- Use `note(status, key, evidence)` to describe what actually ran. Status is `checked`, `partial` or `skipped`. Explain unsupported or untested states. Use `review` when evidence is ambiguous and `confirmed` only with direct evidence and a stable attribution.
- If a safe input probe is required, call `restrictInteraction()` before it. It tightens network policy for the rest of the viewport run. Use `targetChanged()` after input and abort a probe if the document changed.
- Add a minimal good/bad pair and test the finding, its evidence and the healthy control. Report timeouts and skipped states explicitly.
