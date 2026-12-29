[简体中文](CONTRIBUTING.zh-CN.md)

# Contributing

1. Use Node.js 22 or later. Run `npm ci` and `npx playwright install chromium --only-shell`.
2. Run `npm test`. Report the OS, version and test result in your pull request.
3. Include a self-contained good and bad example when you change a detector. Keep sampled HTML and screenshots free of private material. Change the English and Chinese docs together.
4. Read [adding a check](docs/checks.md) for the detector contract and [security reporting](SECURITY.md) for the private channel.

For false positives, attach a redacted screenshot and explain which state made the finding wrong. A small local reproduction with a control case is preferable to a live URL.
