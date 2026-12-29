[简体中文](usage.zh-CN.md)

# Use page-checkup

Install [Node.js](https://nodejs.org/) 22 or later and run these commands in the repository directory.

```sh
npm ci
npx playwright install chromium --no-shell
node bin/page-checkup.js fixtures/good
```

On Linux, install Chromium system dependencies with `npx playwright install --with-deps chromium --no-shell`. If sandboxing is restricted, use an environment that permits Chromium sandboxing. Run `npm test` to check your installation.

## Targets and output

```sh
node bin/page-checkup.js fixtures/good --out checkup-local
node bin/page-checkup.js fixtures/good --lang zh --out checkup-zh
```

Replace `fixtures/good` with a built folder containing `index.html` and its local assets. For a dev server or a site with server routes, pass its running HTTP URL in the same position. The loopback folder server reads files from the supplied folder, including same-folder assets. Use a new output directory for each run. Existing report files will cause an error.

Default viewports are 390 × 844 for phone and 1366 × 768 for desktop.

| File | Use |
| --- | --- |
| `report.html` | Open locally. Screenshots are embedded and it needs no server. |
| `report.md` | Share a readable document with its PNGs. |
| `report.json` | Feed to an assistant or a CI job. Field names, finding codes and severity values are stable within schema version 1. |
| `evidence-*.png` | Viewport screenshots. Rectangles in evidence use CSS pixels relative to the screenshot viewport. |

A confirmed finding has direct evidence, such as a same-origin resource returning 404 or repeatable pointer hit tests. A finding that needs review describes weaker or ambiguous evidence. Each check describes its sampled and untested scope. A clean run is a statement about the sample.

## Configuration and ignores

Place `page-checkup.config.json` in the working directory or select it with `--config path/to/file.json`. The CLI language takes precedence over the file. The four default contrast sample offsets are relative to the start of sampling. Evidence records the actual offset of each reported frame.

The strongest contrast evidence comes from paired screenshots that isolate glyph and background pixels. When a pair has too much movement, the detector can estimate the background from nearby pixels in the original frame. Estimates only produce review items.

Screenshots sample the current Chromium frame. Font loads may still be in progress, so the rendering in one frame can differ from later frames.

The detector uses the 4.5:1 normal-text and 3:1 large-text thresholds as reference points. Review the intended text and background colors directly when making a formal conformance assessment. [WCAG 2.2 contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

```json
{
  "lang": "en",
  "sampleTimesMs": [0, 400, 1200, 2400],
  "allowSoftwareWebGL": false,
  "trustedKeyboardControls": [],
  "ignore": [
    {
      "check": "overflow",
      "code": "overflowHit",
      "viewport": "mobile",
      "location": "#demo-stage",
      "reason": "The demo intentionally illustrates a broken phone layout."
    }
  ]
}
```

- `sampleTimesMs` accepts two to eight strictly increasing integers, from 0 through 12000. Capture and rendering can delay a requested sample.
- Enable `allowSoftwareWebGL` only for trusted targets that need Chromium's lower-security SwiftShader fallback. Keep it off for arbitrary URLs.
- For a trusted local folder, use `trustedKeyboardControls` to list up to 12 exact ID selectors such as `#preview-options`. Approve only controls you know change local display state, using `aria-pressed` or `aria-expanded` as an observable state. Tab must reach the control, and it must pass the tool's safety checks. Reports list each detected custom control and any activation keys still unverified.
- Each ignore needs a `check` and a reason. Optional `code`, `viewport`, `location` and `severity` narrow the match using exact report values. The first matching rule wins. Ignored findings stay visible with their reason and are excluded from CI failures.

## CI

| Exit | Meaning |
| --- | --- |
| `0` | Run finished without any unignored confirmed findings. Review findings and coverage can still be present. |
| `1` | Run finished with at least one unignored confirmed finding. |
| `2` | Invalid input, a failed browser/report operation, or an incomplete check. Read coverage and the CLI error output. |

The CLI and report summary name checks affected by loading or repeated browser dialogs. A page that is still loading when sampling finishes, or a critical interruption, exits with code 2. A page that finishes loading during sampling is reported with the affected checks. The interruption itself is a coverage warning.

In CI, run the CLI after the site build and upload the report directory with an artifact step that runs even if the CLI fails. Keep artifacts private when pages have sensitive content. The project’s [test workflow](../.github/workflows/ci.yml) shows Chromium setup.

## Paste into AGENTS.md or CLAUDE.md

> Before handing off a frontend change, run page-checkup against the built site folder or the running local dev URL. Use a fresh `--out` directory and read `report.json`, then open `report.html` or the linked PNGs. Fix confirmed findings in code using the viewport, selector, screenshot and evidence. Verify review items yourself and report checks left untested. Re-run after fixes. Add an exact ignore rule with a reason only for an intentional and verified case. Use local fixtures or a test URL you are authorized to inspect.
