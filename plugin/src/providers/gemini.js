// Google Gemini adapter: generateContent with the image plus a black/white mask image.
// Gemini has no true mask parameter; the mask is a hint and OpenFill clips the result in Photoshop.

const { toBase64, fromBase64 } = require("../bytes");
const { encodePng } = require("../png");
const { binarize } = require("../image");
const { postJson, ProviderError } = require("./http");

const HOST = "generativelanguage.googleapis.com";
const urlFor = (model) => `https://${HOST}/v1beta/models/${encodeURIComponent(model)}:generateContent`;

// Output pixel sizes at 1K; 2K and 4K are exact 2x / 4x.
const RATIOS_1K = {
  "1:1": [1024, 1024],
  "2:3": [848, 1264], "3:2": [1264, 848],
  "3:4": [896, 1200], "4:3": [1200, 896],
  "4:5": [928, 1152], "5:4": [1152, 928],
  "9:16": [768, 1376], "16:9": [1376, 768],
  "21:9": [1584, 672],
  "1:4": [512, 2048], "4:1": [2048, 512],
  "1:8": [384, 3072], "8:1": [3072, 384],
};
const WIDE = ["1:4", "4:1", "1:8", "8:1"];
const R14 = Object.keys(RATIOS_1K);
const R10 = R14.filter((r) => !WIDE.includes(r));

// Exact per-tier output dimensions from Google's 2026-12-09 documentation.
const NB3_SIZES = {
 "1:1":[[1024,1024],[2048,2048],[4096,4096],[8192,8192]],
 "1:4":[[512,2048],[1024,4096],[2048,8192],[4096,16384]],
 "1:8":[[352,2816],[704,5632],[1408,11264],[2816,22528]],
 "2:3":[[832,1248],[1664,2496],[3328,4992],[6656,9984]],
 "3:2":[[1248,832],[2496,1664],[4992,3328],[9984,6656]],
 "3:4":[[864,1152],[1752,2336],[3504,4672],[7008,9344]],
 "4:1":[[2048,512],[4096,1024],[8192,2048],[16384,4096]],
 "4:3":[[1152,864],[2336,1752],[4672,3504],[9344,7008]],
 "4:5":[[895,1120],[1817,2272],[3634,4544],[7268,9088]],
 "5:4":[[1120,895],[2272,1817],[4544,3634],[9088,7268]],
 "8:1":[[2816,352],[5632,704],[11264,1408],[22528,2816]],
 "9:16":[[756,1344],[1530,2720],[3060,5440],[6120,10880]],
 "16:9":[[1344,756],[2720,1530],[5440,3060],[10880,6120]],
 "21:9":[[1493,640],[3061,1312],[6122,2624],[12244,5248]],
};
const MODELS = [
  { id: "gemini-nano-banana-3", label: "Nano Banana 3", ratios: R14, tiers: ["1K", "2K", "4K", "8K"] },
  { id: "gemini-nano-banana-2.1", label: "Nano Banana 2.1 (best)", ratios: R14, tiers: ["1K", "2K", "4K"] },
  { id: "gemini-3.1-flash-image", label: "Nano Banana 2", ratios: R14, tiers: ["1K", "2K", "4K"] },
  { id: "gemini-3-pro-image", label: "Nano Banana Pro", ratios: R10, tiers: ["1K", "2K", "4K"] },
  { id: "gemini-3.1-flash-lite-image", label: "Nano Banana 2 Lite (fast)", ratios: R14, tiers: ["1K"] },
];
const TIER_MULT = { "1K": 1, "2K": 2, "4K": 4, "8K": 8 };
const TIER_ORDER = ["1K", "2K", "4K", "8K"];

function modelInfo(model) {
  // Unknown (custom) models get the widest common set.
  return MODELS.find((m) => m.id === model) || { id: model, ratios: R10, tiers: ["1K", "2K", "4K"] };
}

/** Closest supported ratio, and the smallest size tier (up to maxTier) that covers the crop. */
function fitSize(model, w, h, maxTier = "2K") {
  const info = modelInfo(model);
  const want = Math.log(w / h);
  let ratio = info.ratios[0];
  let bestErr = Infinity;
  for (const r of info.ratios) {
    const [rw, rh] = RATIOS_1K[r];
    const err = Math.abs(Math.log(rw / rh) - want);
    if (err < bestErr) { bestErr = err; ratio = r; }
  }
  const cap = TIER_ORDER.indexOf(maxTier) >= 0 ? TIER_ORDER.indexOf(maxTier) : 1;
  const allowed = info.tiers.filter((t) => TIER_ORDER.indexOf(t) <= cap);
  const tiers = allowed.length ? allowed : [info.tiers[0]];
  const dimensions = t => model === "gemini-nano-banana-3" ? NB3_SIZES[ratio][TIER_ORDER.indexOf(t)] : RATIOS_1K[ratio].map(v=>v*TIER_MULT[t]);
  const [bw, bh] = RATIOS_1K[ratio];
  const longest = Math.max(w, h);
  let tier = tiers[tiers.length - 1];
  for (const t of tiers) {
    if (Math.max(...dimensions(t)) * 1.25 >= longest) { tier = t; break; }
  }
  const [outputW,outputH]=dimensions(tier);
  return { width: outputW, height: outputH, aspectRatio: ratio, imageSize: tier };
}

function promptFor(task, promptOnly) {
  return (
    "The first two image inputs have the same size. Image 1 is the source picture to edit. Image 2 is a spatial edit guide, not a scene or style reference: white marks the area to change, black marks the area to keep. " +
    task +
    (promptOnly ? " Change only the white area of image 1. Keep the same framing and image dimensions. " : " Change only the white area of image 1. Keep every black area identical, with the same framing, size, perspective and lighting. ") +
    "Return the full edited Image 1 only, at the same framing. Do not render the edit-guide mask or add borders, labels or unrelated text."
  );
}

function classify(status, json, text) {
  const e = (json && json.error) || {};
  const msg = e.message || (text || "").slice(0, 200) || `HTTP ${status}`;
  const reasons = JSON.stringify(e.details || []);
  if (/API_KEY_INVALID/.test(reasons) || /API key not valid/i.test(msg)) {
    return new ProviderError("Google rejected the Gemini API key. Check it in Settings.", { status, code: "bad_key" });
  }
  if (status === 400 && e.status === "FAILED_PRECONDITION") {
    return new ProviderError("Gemini's free tier isn't available for this account or region. Enable billing in Google AI Studio.", { status, code: e.status });
  }
  if (status === 402) return new ProviderError("Your Gemini prepaid credits are used up.", { status, code: "credits" });
  if (status === 403) return new ProviderError(`Gemini refused the request: ${msg}`, { status, code: e.status });
  if (status === 404) return new ProviderError(`Gemini doesn't know that model. ${msg}`, { status, code: e.status });
  if (status === 429) {
    // Google explains quota refusals in the message and in a RetryInfo detail ("10334s").
    const retry = (e.details || []).find((d) => d && /RetryInfo/.test(d["@type"] || ""));
    const delayS = retry ? parseFloat(String(retry.retryDelay || "0")) : 0;
    if (/limit: 0/.test(msg) && /free_tier|FreeTier/i.test(msg + reasons)) {
      return new ProviderError(
        "Your Gemini key is on Google's free tier, which allows 0 image generations. Turn on billing for the key's project in Google AI Studio (aistudio.google.com > Get API key > Set up billing), then try again.",
        { status, code: "free_tier_no_image_quota", detail: msg }
      );
    }
    if (delayS > 30) {
      const h = Math.floor(delayS / 3600);
      const m = Math.ceil((delayS % 3600) / 60);
      return new ProviderError(`Gemini quota used up. Google says try again in ${h ? `${h}h ` : ""}${m}m.`, { status, code: "quota", detail: msg });
    }
    return new ProviderError("Gemini rate limit reached. Retrying shortly...", { status, code: e.status, retryable: true, retryAfterMs: delayS * 1000, detail: msg });
  }
  if (status >= 500) return new ProviderError("Gemini is having trouble right now. Try again shortly.", { status, code: e.status, retryable: true });
  return new ProviderError(`Gemini: ${msg}`, { status, code: e.status || "" });
}

const BLOCKED = /SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII/;

function extractImage(json) {
  const cand = (json.candidates || [])[0];
  if (!cand) {
    const reason = json.promptFeedback && json.promptFeedback.blockReason;
    throw new ProviderError(
      reason ? `Gemini's safety filter blocked this prompt (${reason}). Try different wording or selection.` : "Gemini returned nothing. Try again.",
      { code: reason || "empty" }
    );
  }
  const parts = (cand.content && cand.content.parts) || [];
  let found = null;
  for (const p of parts) {
    const d = p.inlineData || p.inline_data;
    if (d && d.data && !p.thought) found = d;
  }
  if (found) return { bytes: fromBase64(found.data), mime: found.mimeType || found.mime_type || "image/png" };
  const fr = cand.finishReason || "";
  if (BLOCKED.test(fr)) {
    throw new ProviderError(`Gemini's safety filter blocked the result (${fr}). Try different wording or selection.`, { code: fr });
  }
  throw new ProviderError("Gemini didn't return an image. Try rephrasing the prompt.", { code: fr || "no_image" });
}

// Which config field the API accepted last time, per model ("responseFormat" or "imageConfig").
const configStyle = {};

function buildBody(text, imgB64, maskB64, size, style, req = {}) {
  const image = { aspectRatio: size.aspectRatio, imageSize: size.imageSize };
  const generationConfig = { responseModalities: ["IMAGE"] };
  if (style === "imageConfig") generationConfig.imageConfig = image;
  else generationConfig.responseFormat = { image };
  const body = {
    contents: [
      {
        role: "user",
        parts: [
          { text },
          { inline_data: { mime_type: "image/png", data: imgB64 } },
          { inline_data: { mime_type: "image/png", data: maskB64 } },
          ...(req.references || []).reduce((parts, r, i) => parts.concat([
            {text: `Reference ${i+1}: ${r.role || "Use only for the requested edit; preserve the source scene."}`},
            {inline_data: {mime_type: r.mime || "image/png", data: r.data}}
          ]), []),
        ],
      },
    ],
    generationConfig,
  };
  // Explicit per-model allowlist: unsupported settings must not be sent silently.
  if (req.systemInstruction && /^(gemini-3-pro-image(?:-preview)?|gemini-3\.1-flash(?:-lite)?-image(?:-preview)?|gemini-nano-banana-(?:2\.1|3))$/.test(req.model)) {
    body.systemInstruction = {parts: [{text: req.systemInstruction}]};
  }
  if (["gemini-3.1-flash-image", "gemini-3.1-flash-image-preview", "gemini-3.1-flash-lite-image"].includes(req.model) && ["minimal", "high"].includes(req.thinking)) {
    generationConfig.thinkingConfig = {thinkingLevel: req.thinking.toUpperCase()};
  }
  if (["gemini-nano-banana-3", "gemini-nano-banana-2.1"].includes(req.model) && ["minimal", "medium", "high"].includes(req.thinking)) {
    generationConfig.thinkingConfig = {thinkingLevel:req.thinking.toUpperCase()};
  }
  if(req.model === "gemini-nano-banana-3" && req.hardMask && !req.continuation) {
    body.contents[0].parts[1].imageMetadata={referenceType:"BASE_IMAGE"};
    body.contents[0].parts[2].imageMetadata={referenceType:"MASK"};
  }
  if(req.continuation) {
    if(req.continuation.model !== req.model) throw new ProviderError("Refinement must use the same Gemini model.");
    if(req.continuation.contents.length >= 12) throw new ProviderError("Refinement limit reached (six turns). Start a fresh generation from the visible result.");
    body.contents = req.continuation.contents.concat([{role:"user",parts:[{text:req.task}]}]);
    // The original system instructions belong to the retained conversation.
    if(req.continuation.systemInstruction) body.systemInstruction=req.continuation.systemInstruction;
    else delete body.systemInstruction;
  }
  return body;
}

async function generateOne(req, text, imgB64, maskB64, size) {
  // imageConfig {aspectRatio: "16:9", imageSize: "2K"} is what the API accepts (verified 2026-10-12);
  // responseFormat.image wants enum values instead, so it is only a fallback.
  const style = configStyle[req.model] || "imageConfig";
  const call = (s) =>
    postJson({
      fetch: req.fetch,
      url: urlFor(req.model),
      headers: { "x-goog-api-key": req.apiKey },
      body: buildBody(text, imgB64, maskB64, size, s, req),
      classify,
      host: HOST,
    });
  let json;
  try {
    json = await call(style);
    configStyle[req.model] = style;
  } catch (e) {
    // Two documented spellings for size config; fall back to the other on a schema error.
    const schemaError = e instanceof ProviderError && e.status === 400 && /responseFormat|response_format|imageConfig|image_config|Unknown name|Invalid JSON payload/i.test(e.message);
    if (!schemaError) throw e;
    const other = style === "imageConfig" ? "responseFormat" : "imageConfig";
    json = await call(other);
    configStyle[req.model] = other;
  }
  const result = extractImage(json);
  const sent = buildBody(text, imgB64, maskB64, size, configStyle[req.model], req);
  result.continuation = {model:req.model, contents:sent.contents.concat([json.candidates[0].content]),systemInstruction:sent.systemInstruction};
  result.usage = json.usageMetadata || null;
  return result;
}

/** Same request shape as openai.generate. Variations run as parallel requests. */
async function generate(req) {
  if (!req.apiKey) throw new ProviderError("Add your Gemini API key in Settings first.", { code: "no_key" });
  const { width, height } = req.image;
  const imgB64 = toBase64(encodePng(req.image.rgb, width, height, 3));
  const maskB64 = toBase64(encodePng(req.model === "gemini-nano-banana-3" && req.hardMask ? Uint8Array.from(req.mask,v=>v>127?255:0) : binarize(req.mask), width, height, 1));
  if(req.model === "gemini-nano-banana-3" && req.hardMask && !req.continuation) {
    if(Math.min(width,height)<512 || Math.ceil(width/32)*Math.ceil(height/32)>4096 || Math.max(width/height,height/width)>8) throw new ProviderError("Native mask input must have sides at least 512 px, aspect at most 8:1, and fit the 2K patch budget.");
    if(!req.mask.some(v=>v>127))throw new ProviderError("Native mask has no editable pixels. Enlarge the selection.");
  }
  const size = req.target.aspectRatio ? req.target : fitSize(req.model, req.target.width, req.target.height, "2K");
  const text = promptFor(req.task, req.promptOnly);
  if(req.onRequest) {
    const body=buildBody(text,imgB64,maskB64,size,configStyle[req.model]||"imageConfig",req);
    const summary=JSON.stringify(body,(key,value)=>key==="data"?"[image bytes omitted]":key==="thoughtSignature"||key==="thought_signature"?"[signature retained, omitted from preview]":value,2);
    req.onRequest({image:imgB64,mask:maskB64,summary});
  }
  const n = Math.max(1, Math.min(4, req.n || 1));
  const settled = await Promise.allSettled(Array.from({ length: n }, () => generateOne(req, text, imgB64, maskB64, size)));
  const ok = settled.filter((s) => s.status === "fulfilled").map((s) => s.value);
  if (!ok.length) throw settled[0].reason;
  return ok;
}

module.exports = {
  id: "gemini",
  name: "Google Gemini",
  host: HOST,
  keyHelp: "aistudio.google.com/apikey",
  models: MODELS.map(({ id, label }) => ({ id, label })),
  defaultModel: MODELS[0].id,
  qualities: null,
  fitSize,
  generate,
  _buildBody: buildBody,
  _classify: classify,
  _extractImage: extractImage,
  _configStyle: configStyle,
};
