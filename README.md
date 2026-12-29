[简体中文](README.zh-CN.md)

# page-checkup

Audit a real web page at phone and desktop widths and get a local report with screenshots, locations and suggested fixes.

## Install and run

Use Node.js 22 or later. Clone this repository, open its folder and run:

```sh
npm ci
npx playwright install chromium --only-shell
node bin/page-checkup.js fixtures/good
```

Pass a built folder or an HTTP(S) URL in place of `fixtures/good`. Open `page-checkup-report/report.html`. The same folder holds JSON, Markdown and any evidence PNGs.

macOS and Linux have not been verified yet.

## What it checks

| Check | Evidence |
| --- | --- |
| Text contrast | Glyph and background pixels from several on-screen samples, including DOM text on a visual background. |
| Phone overflow | Document width and a candidate element reaching the overflow edge. |
| Pointer interaction | Repeatable browser hit tests and selected low-risk clicks. |
| Keyboard interaction | Actual Tab navigation, visual focus comparison, and native disclosure activation with Enter and Space. |
| Startup | Browser exceptions, resource 404s, and sampled blank or flat output. |

The report distinguishes confirmed findings from findings that need review and shows the scope of each check.

## Use with a coding assistant

Pass the assistant the JSON and screenshots, then ask it to fix confirmed issues and manually verify the review items. The [usage guide](docs/usage.md) includes a block for AGENTS.md or CLAUDE.md, configuration, reasoned ignores and CI exit codes.

## Limits

Audits sample a bounded part of the top document. Text drawn directly into canvas or WebGL requires manual inspection. The browser uses a fresh profile and filters common tracking requests, write requests and outbound navigation. Some page behavior may differ under this policy. Reports stay on disk. See the [security policy](SECURITY.md).

## Contribute

See [contributing](CONTRIBUTING.md), [add a check](docs/checks.md) and the [changelog](CHANGELOG.md). Distributed under the [MIT license](LICENSE). Playwright is Apache-2.0 licensed and pngjs is MIT licensed.
