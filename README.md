[简体中文](README.zh-CN.md)

# page-checkup

Audit a real web page at phone and desktop widths and get a local report with screenshots, locations and suggested fixes.

![Generated HTML report showing a low-contrast moment on the bundled bad page](docs/images/report.png)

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

| Check | Evidence | Bundled bad example |
| --- | --- | --- |
| Text contrast | Glyph and background pixels from several on-screen samples, including DOM text on a visual background. | ![Pale text over a pale canvas frame](docs/images/example-contrast.png) |
| Phone overflow | Document width and a candidate element reaching the overflow edge. | ![A map legend clipped at the phone edge](docs/images/example-overflow.png) |
| Pointer interaction | Repeatable browser hit tests and selected low-risk clicks. | ![A button under a layer that intercepts input](docs/images/example-pointer.png) |
| Keyboard interaction | Actual Tab navigation, visual focus comparison, and native disclosure activation with Enter and Space. | ![A focused button without a visible indicator](docs/images/example-keyboard.png) |
| Startup | Browser exceptions, resource 404s, and sampled blank or flat output. | ![A missing map pin image with HTTP 404 evidence](docs/images/example-startup.png) |

The report distinguishes confirmed findings from findings that need review and shows the scope of each check.

## Use with a coding assistant

Pass the assistant the JSON and screenshots, then ask it to fix confirmed issues and manually verify the review items. The [usage guide](docs/usage.md) includes a block for AGENTS.md or CLAUDE.md, configuration, reasoned ignores and CI exit codes.

## Validation

On December 30, 2026, all five tests passed on Windows with Node.js 26.15.1. Four self-made pages cover a healthy page, the five deliberately broken checks, a modal and blank output. Reproduce the fixture run with `npm test` after installation.

The English and Chinese quick-start commands also ran from separate fresh checkouts and generated reports.

## Limits

Audits sample a bounded part of the top document. Text drawn directly into canvas or WebGL requires manual inspection. The browser uses a fresh profile and filters common tracking requests, write requests and outbound navigation. Some page behavior may differ under this policy. Reports stay on disk. See the [security policy](SECURITY.md).

## Related tools

[axe-core with Playwright](https://playwright.dev/docs/accessibility-testing) has a broader accessibility ruleset, including labels and ARIA. [Lighthouse](https://developer.chrome.com/docs/lighthouse/accessibility/scoring/) includes automated accessibility audits in its page scores. This tool uses Playwright for a narrow two-viewport walkthrough and pairs sampled visual evidence with localized reports. Each tool leaves cases for manual checking.

## Planned

- Expand coverage into frames and shadow roots.
- Sample more scroll positions and allow explicit walkthroughs for trusted applications.
- Improve contrast coverage for text over rapidly changing frames.

## Contribute

See [contributing](CONTRIBUTING.md), [add a check](docs/checks.md) and the [changelog](CHANGELOG.md). Playwright is Apache-2.0 licensed and pngjs is MIT licensed. [Project mark](docs/images/logo.svg) · [Social preview](docs/images/social-preview.png)

[![MIT license](docs/images/mit-badge.svg)](LICENSE)
