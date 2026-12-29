[简体中文](README.zh-CN.md)

# page-checkup

Audit a real web page at 390 × 844 (phone) and 1366 × 768 (desktop) and get a local report with screenshots, locations and suggested fixes.

![Generated HTML report showing a low-contrast moment on the bundled bad page](docs/images/report.png)

## Install and run

Run these three commands from a clone of the repository with Node.js 22 or later.

```sh
npm ci
npx playwright install chromium --no-shell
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
| Keyboard interaction | Tab navigation, visual focus comparison, and Enter and Space probes for native disclosures and opted-in local custom controls. | ![A focused button without a visible indicator](docs/images/example-keyboard.png) |
| Startup | Browser exceptions, resource 404s, and sampled blank or flat output. | ![A missing map pin image with HTTP 404 evidence](docs/images/example-startup.png) |

The report distinguishes confirmed findings from findings that need review and shows the scope of each check.

## Use with a coding assistant

Pass the assistant the JSON and screenshots, then ask it to fix confirmed issues and manually verify the review items. The [usage guide](docs/usage.md) includes a block for AGENTS.md or CLAUDE.md, configuration, reasoned ignores and CI exit codes.

## Validation

### Bundled fixtures

Run `npm test` to reproduce the full per-check table. Each expected finding is matched by page, viewport, location and key where applicable. Loading and repeated-dialog tests are checked separately.

On December 30, 2026, all 11 tests passed on Windows with Node.js 26.15.1. The table scores eight bundled pages.
Both README quick starts also produced reports from newly cloned directories.

| Check | Expected | Confirmed hits | Review-only hits | Misses | False confirmed | Extra review |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Contrast | 4 | 2 | 2 | 0 | 0 | 0 |
| Phone overflow | 1 | 1 | 0 | 0 | 0 | 0 |
| Pointer | 8 | 4 | 4 | 0 | 0 | 0 |
| Keyboard | 14 | 2 | 12 | 0 | 0 | 0 |
| Startup | 8 | 4 | 4 | 0 | 0 | 0 |
| Total | 35 | 13 | 22 | 0 | 0 | 0 |

### Independent blind test

Astra tested commit `461ffd1` at the previous 1280 × 800 desktop size on 32 pages. The tool confirmed 15/28 expected findings and reached 25/28 when review items were included. There were 0 false positives among 15 confirmed findings. Independent retesting of the current revision is pending.

### Live pages

The benchmark uses 20 interactive 3D pages and three conventional pages on Windows. To repeat the method, run the CLI with default configuration on authorized URLs, then review the images and evidence for each flagged location. The exact site sample and evidence are private. This method measures only the inspected sample.

The 1366 × 768 rerun completed both widths on all 23 pages on the first attempt. The longest page took 31.8 seconds including report generation. It reproduced 41 earlier findings from two root causes and surfaced two additional contrast review items from the same contrast root cause. The 43 findings comprise 32 confirmed and 11 review items. All confirmed items were manually corroborated and concern repeated focus obstruction by a shared component. The other root cause is a language link over variable scenery with locally low contrast.

## Limits

Audits sample a bounded part of the top document. Text drawn directly into canvas or WebGL requires manual inspection. The browser uses a fresh profile and filters common tracking requests, write requests and outbound navigation. Some page behavior may differ under this policy. Reports stay on disk. See the [security policy](SECURITY.md).

## Related tools

[axe-core with Playwright](https://playwright.dev/docs/accessibility-testing) has a broader accessibility ruleset, including labels and ARIA. [Lighthouse](https://developer.chrome.com/docs/lighthouse/accessibility/scoring/) includes automated accessibility audits in its page scores. This tool uses Playwright for a narrow two-viewport walkthrough and pairs sampled visual evidence with localized reports. Each tool leaves cases for manual checking.

## Planned

- Expand coverage into frames and shadow roots.
- Sample more scroll positions and allow explicit walkthroughs for trusted applications.
- Improve contrast coverage for text over rapidly changing frames.

## Contribute

See [contributing](CONTRIBUTING.md), [add a check](docs/checks.md), the [changelog](CHANGELOG.md) and the [third-party notices](docs/third-party.md). [Project mark](docs/images/logo.svg) · [Social preview](docs/images/social-preview.png)

[![MIT license](docs/images/mit-badge.svg)](LICENSE)
