# OpenFill PSX 0.4.0 local test guide

Install PSX alongside upstream using its distinct plugin ID. Re-enter your API key. Use copied documents and one variation initially.

1. Fill and Remove: select an area near straight lines, generate, and toggle the result to inspect alignment and boundaries. Test portrait, landscape, very narrow crops and transparent edges.
2. Aspect ratio: compare 1K/2K/4K and forced output resolution. Test 8K only after smaller outputs work. Inspect actual layer dimensions and memory use.
3. Color: repeat on sRGB, Adobe RGB and Display P3 documents, including 16-bit. Inspect embedded profile interpretation, hue shifts and boundary transitions. Uploads are 8-bit sRGB; model color drift remains possible.
4. Prompts: compare standard, architecture and prompt-only guidance. Check Preserve, additional instructions, optional system instructions, reference roles and whole-scene reference in the request inspector. Never post credentials or image payloads.
5. Nano Banana 3: select it explicitly. Compare native hard mask off/on with the same crop and instruction. Check the preserved area, edit quality and thin features. Try supported thinking levels and 8K separately. Native masking is experimental.
6. Refinement: use Fill/Remove, make a follow-up instruction, then reset. Confirm original crop alignment and boundaries remain stable. Expand is excluded from refinement.
7. Masks/undo: compare feather 0/12px and grow values, then undo Fill/Remove/Expand. Test cancellation and an invalid key. Do not resize a document during generation.
8. Pricing: change output tier, forced resolution, crop size and variation count. Estimate is image-output subtotal only. Nano Banana 3 rates per image: 1K $0.0336, 2K $0.0504, 4K $0.1134, 8K $0.3402 (2026-12-09); other charges are additional.
9. Restart Photoshop: confirm preferences and securely stored keys persist. Reinstall/uninstall PSX and confirm upstream OpenFill remains available.

No Photoshop host or paid generation validation was performed in this build environment. File issues with version, host/OS, model ID, settings, expected behavior and redacted results. No code was copied from other plugins.

API references: https://ai.google.dev/gemini-api/docs/generate-content/image-generation and https://aistudio.google.com/docs/pricing . Bundled rates do not update automatically.
