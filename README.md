[简体中文](README.zh-CN.md)

[![Tests](https://github.com/winkyme24/page-checkup/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/winkyme24/page-checkup/actions/workflows/ci.yml)

# page-checkup

page-checkup helps web developers and QA testers find what visitors struggle to read, click or reach with a keyboard at phone and desktop widths. It opens the page in Chromium and saves screenshots, element locations and suggested fixes in a local report.

Use it alongside Lighthouse’s audit scores and axe-core’s accessibility rules. page-checkup focuses on two-viewport checks with browser interactions and visual evidence, including contrast sampled across animation frames. [Lighthouse accessibility scoring](https://developer.chrome.com/docs/lighthouse/accessibility/scoring/) · [axe-core with Playwright](https://playwright.dev/docs/accessibility-testing)

Try the bundled good page from the repository folder after [installing the dependencies](#install-and-run).

~~~sh
node bin/page-checkup.js fixtures/good
~~~

![Generated HTML report showing a low-contrast moment on the bundled bad page](docs/images/report.png)

## Install and run

Requires Node.js 22 or later.

```sh
git clone https://github.com/winkyme24/page-checkup.git
cd page-checkup
npm ci
npx playwright install chromium --no-shell
node bin/page-checkup.js fixtures/good
```

Pass a built folder or an HTTP(S) URL in place of `fixtures/good`. Open `page-checkup-report/report.html`. The same folder holds JSON, Markdown and any evidence PNGs. The defaults are 390 × 844 for phones and 1366 × 768 for desktops.

On December 29, 2026 (UTC), all 11 bundled tests passed on GitHub Actions with Node.js 22.24.0 and Chromium on Ubuntu 22.04.5 LTS, macOS 26.7.3 (Arm64), and Windows Server 2025. [Test run](https://github.com/winkyme24/page-checkup/actions/runs/52637131140)

## What it checks

| Check | Evidence | Bundled bad example |
| --- | --- | --- |
| Text contrast | Glyph and background pixels from several on-screen samples, including DOM text on a visual background. | ![Pale text over a pale canvas frame](docs/images/example-contrast.png) |
| Phone overflow | Document width and the element that may be pushing it past the screen edge. | ![A map legend clipped at the phone edge](docs/images/example-overflow.png) |
| Pointer interaction | Repeatable browser hit tests and selected low-risk clicks. | ![A button under a layer that intercepts input](docs/images/example-pointer.png) |
| Keyboard interaction | Tab navigation, visual focus comparison, and Enter and Space probes for native disclosures and opted-in local custom controls. | ![A focused button without a visible indicator](docs/images/example-keyboard.png) |
| Startup | Browser exceptions, resource 404s, and sampled blank or flat output. | ![A missing map pin image with HTTP 404 evidence](docs/images/example-startup.png) |

The report distinguishes confirmed findings from findings that need review and shows the scope of each check.

## Use with a coding assistant

Pass the assistant the JSON and screenshots, then ask it to fix confirmed issues and manually verify the review items. The [usage guide](docs/usage.md) includes a block for AGENTS.md or CLAUDE.md, configuration, reasoned ignores and CI exit codes.

## Validation

### Bundled fixtures

Run `npm test` to reproduce the full per-check table. Each expected finding is matched by page, viewport, location and key where applicable. Loading and repeated-dialog tests are checked separately.

On December 30, 2026, all 11 tests also passed locally on Windows with Node.js 26.15.1. Both README quick starts produced reports from newly cloned directories.

The table shows eight bundled pages on Windows. The hosted Ubuntu run returned the same counts. On macOS, two of the four contrast hits needed review. Each system detected all 35 expected findings with zero false confirmed findings and zero extra review items.

| Check | Expected | Confirmed hits | Review-only hits | Misses | False confirmed | Extra review |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Contrast | 4 | 4 | 0 | 0 | 0 | 0 |
| Phone overflow | 1 | 1 | 0 | 0 | 0 | 0 |
| Pointer | 8 | 4 | 4 | 0 | 0 | 0 |
| Keyboard | 14 | 2 | 12 | 0 | 0 | 0 |
| Startup | 8 | 4 | 4 | 0 | 0 | 0 |
| Total | 35 | 15 | 20 | 0 | 0 | 0 |

### Independent blind test

A different AI model independently blind-tested commit `3193711` at both default viewport sizes. The original group included 32 scored pages and five pages for interruption and safety checks. The fresh group included six pages with known issues and six controls. Both samples are small and describe performance on these pages only.

| Group | Pages | Expected | Confirmed hits | Review-only hits | Missed | False positives among confirmed findings |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Original | 37 | 28 | 16 | 10 | 2 | 0/16 |
| Fresh | 12 | 8 | 0 | 6 | 2 | 0 observed. No confirmed findings to calculate a rate. |

Neither group produced extra review-only false positives.

### Live pages

The benchmark uses 20 interactive 3D pages and three conventional pages on Windows. To repeat the method, run the CLI with default configuration on authorized URLs, then review the images and evidence for each flagged location. The exact site sample and evidence are private. This method measures only the inspected sample.

The 1366 × 768 rerun completed both widths on all 23 pages on the first attempt. The longest page took 31.8 seconds including report generation. It reproduced 41 earlier findings from two root causes and surfaced two additional contrast review items from the same contrast root cause. The 43 findings comprise 32 confirmed and 11 review items. An AI reviewer inspected the evidence for every confirmed item. They all concern repeated focus obstruction by a shared component. The other root cause is a language link over variable scenery with locally low contrast.

## Limits

Audits sample a bounded part of the top document. Text drawn directly into canvas or WebGL requires manual inspection. The browser uses a fresh profile and filters common tracking requests, write requests and outbound navigation. Some page behavior may differ under this policy. Reports stay on disk. See the [security policy](SECURITY.md).

## Planned

- Expand coverage into frames and shadow roots.
- Sample more scroll positions and allow explicit walkthroughs for trusted applications.
- Improve contrast coverage for text over rapidly changing frames.

## Contribute

See [contributing](CONTRIBUTING.md), [add a check](docs/checks.md), the [changelog](CHANGELOG.md) and the [third-party notices](docs/third-party.md). [Project mark](docs/images/logo.svg) · [Social preview](docs/images/social-preview.png)

Run `npm test` locally or see the [GitHub Actions test workflow](.github/workflows/ci.yml).

[![MIT license](docs/images/mit-badge.svg)](LICENSE)
