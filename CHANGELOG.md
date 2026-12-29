[简体中文](CHANGELOG.zh-CN.md)

# Changelog

## 0.1.0

- Added a Chromium audit at phone and desktop widths with five independent checks.
- Added multi-sample pixel contrast evidence, including DOM text over rendered artwork.
- Added English and Chinese CLI and reports, local folder serving, reasoned ignores and CI exit codes.
- Added self-made fixtures and a test workflow for Windows, macOS and Linux.

### Independent blind test

A different AI model independently blind-tested commit `3193711` at 390 × 844 and 1366 × 768. These small samples describe the tested pages only.

| Group | Pages | Expected | Confirmed hits | Review-only hits | Missed | False positives among confirmed findings |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Original | 37 | 28 | 16 | 10 | 2 | 0/16 |
| Fresh | 12 | 8 | 0 | 6 | 2 | 0 observed. No confirmed findings to calculate a rate. |

Neither group produced extra review-only false positives.

### Known limitations and planned follow-ups

- Some visible static text may be detected without a usable contrast measurement. This is shown in coverage. Surface it in the report summary when text candidates are found but no measurements can be taken.
- The unverified-key list can include ordinary elements that are focusable by script. Narrow the list using control semantics.
- The fixture scorer accepts a review-only hit for an expected confirmed finding. Highlight these changes in severity so maintainers can keep the published counts in sync.
