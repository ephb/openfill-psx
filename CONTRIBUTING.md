# Contributing to OpenFill PSX

Target pull requests at **develop**. Keep main as the upstream baseline. Discuss substantial changes in an issue before implementation.

Run `npm test`, `npm run package`, and `npm run verify-package`. Describe the behavior changed and checks performed. For Photoshop integration changes, also report your host version and local Fill/Remove/Expand, alignment, color and undo results; automated mocks do not validate host behavior.

Keep CommonJS, zero runtime dependencies, and all Photoshop API calls in `plugin/src/photoshop.js`. Preserve upstream MIT attribution. New model options need official API identifiers, supported-setting checks, dated pricing and request tests. Never commit keys, private images, authenticated captures or runtime logs.

CI produces installable artifacts. To release, qualify the build locally, update package and manifest versions together, then push a matching `v<version>` tag. The release workflow creates a draft with packages and checksums; inspect it before publishing.
