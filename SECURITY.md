[简体中文](SECURITY.zh-CN.md)

# Security

Use [GitHub private vulnerability reporting](https://github.com/winkyme24/page-checkup/security/advisories/new). Include the affected version, prerequisites, impact and a minimal reproduction in the private report. If the form is unavailable, [open an issue requesting private contact](https://github.com/winkyme24/page-checkup/issues/new). Keep that issue free of vulnerability details, reproduction steps and attachments.

The browser runs with a fresh profile and its Chromium sandbox enabled. The reports are local files, and HTML embeds screenshots with a restrictive Content Security Policy. A tested page still runs its own code in Chromium. Use a disposable environment for pages you do not trust, and use a staging URL for pages that can change account or purchase state. Treat reports as potentially sensitive because they contain page text, screenshots and browser errors.
