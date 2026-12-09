# OpenFill PSX

**OpenFill Photoshop eXtended** · Generative image editing with your own Gemini or OpenAI API key.

[![CI](https://github.com/ephb/openfill-psx/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/ephb/openfill-psx/actions/workflows/ci.yml?query=branch%3Adevelop)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Development](https://img.shields.io/badge/channel-develop-orange.svg)](https://github.com/ephb/openfill-psx/tree/develop)

[Builds](https://github.com/ephb/openfill-psx/actions/workflows/ci.yml) · [Releases](https://github.com/ephb/openfill-psx/releases) · [Issues](https://github.com/ephb/openfill-psx/issues) · [Local testing](LOCAL-TEST.md)

An independent fork of [Daman Reddy's OpenFill](https://github.com/damanjz/openfill), focused on image consistency, aspect ratios, color handling and configurable prompts. MIT licensed. No affiliation with Adobe or Google.

> **0.4.0 experimental.** Automated tests cover request construction, image preparation and packaging. This fork still needs Photoshop host and paid generation validation. The CI badge reflects this repository's actual workflow status, rather than a fixed test-count image.

## Features

- Fill, Remove, Expand and up to four variations, placed in Photoshop with a selection mask.
- Nano Banana 3 support (`gemini-nano-banana-3`), including 1K, 2K, 4K and 8K output choices, supported thinking levels and optional native hard-mask editing.
- Preserve source proportions, pad to supported model ratios and place with uniform scaling.
- sRGB upload/output tagging with existing embedded PNG ICC profiles preserved. The AI round trip remains 8-bit; this does not preserve HDR or wide-gamut data.
- Context margin, input detail, forced output tier, mask grow/feather, preservation guidance, additional instructions and optional Gemini system instructions.
- Two reference images with role descriptions, optional original-scene reference, request inspector and session-only Gemini refinement for Fill/Remove.
- Gemini image-output price estimate based on current settings. Input, text/thinking, taxes and retries are additional; bundled rates are dated 2026-12-09.

Existing Gemini and OpenAI providers remain available. Model access depends on your provider account and project. The plugin calls the selected service directly; it has no relay server or plugin subscription. Provider API usage is billed separately.

## Install a test build

1. Open a successful **develop** [CI run](https://github.com/ephb/openfill-psx/actions/workflows/ci.yml) and download its artifact (GitHub sign-in required).
2. Extract the artifact to find `openfill-psx-0.4.0.ccx`, `openfill-psx-0.4.0-windows.zip` and `SHA256SUMS.txt`.
3. Install the CCX using Creative Cloud, or on Windows extract the Windows ZIP, close Photoshop and run **OpenFill/Install OpenFill.bat**.
4. Open **Plugins > OpenFill PSX** and save your API key.

PSX uses its own plugin ID, `io.github.ephb.openfillpsx`, so it can coexist with upstream OpenFill. Re-enter your keys and preferences. Keys require Photoshop secure storage; there is no plaintext fallback. The manifest minimum is Photoshop 24.4; compatibility across host versions needs local verification.

## Start with consistency

Use a copy of your document. Start with a clear, narrow edit instruction, a specific Preserve field, 35% context, 2K output and one variation. Raise input detail or output resolution after checking alignment and boundaries. Use architecture guidance for structural edits and prompt-only for intentional changes to geometry or lighting. Larger output does not guarantee better fidelity.

Nano Banana 3 native hard masking is opt-in. The plugin prepares a binary mask and validates source dimensions before submitting it. Other models use guidance masks plus Photoshop compositing. Refinement retains response parts and thought signatures in memory for up to six turns; it is not saved across restarts. Native mask behavior on later refinement turns requires paid validation.

## Develop and build

Use Node.js 22 or 24; no runtime dependencies or package installation are needed.

```bash
git switch develop
npm test
npm run package
npm run verify-package
```

Load `plugin/manifest.json` in Adobe UXP Developer Tool, or use `installer/install.ps1 -Source plugin` on Windows. Release packages exclude the development self-test.

CI checks Windows and Ubuntu on Node 22/24, exercises the Windows installer in a scratch profile, and uploads installable packages after checks pass. Version tags matching `package.json` create a **draft** release for maintainer review. No public release is published automatically.

Contributions target **develop**. Keep **main** as the upstream baseline. See [CONTRIBUTING.md](CONTRIBUTING.md). Enable Issues in repository settings to use the included bug, quality and feature issue forms.

## Limits and privacy

Selected image data, prompts and references are sent to the chosen API provider. Do not include credentials or client images in public reports. Cancel may still incur charges for a submitted request. There is no deterministic consistency guarantee. Large outputs can be slow and memory intensive; 8K should be qualified locally before production use.

Upstream's historical host test notes are in `docs/spec.md`; they do not establish validation of PSX's new features. Original MIT attribution is retained in [LICENSE](LICENSE).
