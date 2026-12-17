import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { CATEGORIES, COLOR_NAMES, PATTERNS, STYLES, GENDERS, CATEGORY_LIST, cleanAttrs, guessProduct } from './match.js';

// Claude does two jobs here:
//  1. detect(): looks at a shopper's photo and lists each clothing item, shoe or bag with its box.
//  2. describeProducts(): reads the shop's product titles and descriptions once and tags each one,
//     so a detected item can be matched against the shop's own pieces.

export class VisionError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

const Box = z.object({ x_min: z.number(), y_min: z.number(), x_max: z.number(), y_max: z.number() });
const DetectedItem = z.object({
  label: z.string(),
  category: z.enum(CATEGORIES),
  color: z.enum(COLOR_NAMES),
  hex: z.string(),
  pattern: z.enum(PATTERNS),
  styles: z.array(z.enum(STYLES)),
  gender: z.enum(GENDERS),
  designer: z.string(),
  collection: z.string(),
  era: z.string(),
  about: z.string(),
  checks: z.array(z.string()),
  price_low_eur: z.number(),
  price_high_eur: z.number(),
  box: Box
});
const Detection = z.object({ items: z.array(DetectedItem), note: z.string() });
// For a shop's own finder: only what matching against the shop's pieces needs, so it costs less.
const LeanItem = DetectedItem.pick({ label: true, category: true, color: true, hex: true, pattern: true, styles: true, gender: true, box: true });
const LeanDetection = z.object({ items: z.array(LeanItem), note: z.string() });

const ProductTags = z.object({
  products: z.array(z.object({
    id: z.string(),
    is_fashion: z.boolean(),
    category: z.enum(CATEGORIES),
    color: z.enum(COLOR_NAMES),
    hex: z.string(),
    pattern: z.enum(PATTERNS),
    styles: z.array(z.enum(STYLES)),
    gender: z.enum(GENDERS)
  }))
});

const categoryGuide = CATEGORY_LIST.map(([k, n]) => `${k} (${n.toLowerCase()})`).join(', ');

function detectPrompt(width, height) {
  return `You are the visual search step of a curated fashion shop's "find the look" tool. A shopper uploaded the attached photo, which is ${width} x ${height} pixels.

List the distinct clothing items, shoes, bags and jewellery a shopper might want to buy, most prominent first, at most 4. Describe only the products, never the people wearing them.

For each item:
- label: a short shopper-friendly name, 2 to 5 words, such as "Black feather trim jacket".
- category: one of ${categoryGuide}.
- color: the closest of the listed colours. hex: the item's main colour as #rrggbb.
- pattern, styles (1 to 3), gender (women, men or unisex).
- designer: the designer or fashion house, only when you recognise this specific piece or its signature with good confidence: a visible logo or monogram, a famous runway or archive piece, or an unmistakable signature design. For example "Plein Sud", "Miu Miu" or "Jean Paul Gaultier". Never guess from colour or cut alone. If you are not fairly sure, use an empty string.
- collection: the collection, season or the piece's own known name, only when you recognise this specific piece with good confidence, such as "Spring/Summer 1999" or "Saddle bag". Otherwise an empty string.
- era: roughly when the piece is from, only when the design itself makes it clear, such as "early 2000s", "1990s" or "SS2007". Otherwise an empty string.
- about: only when designer is not empty, one or two short sentences (at most 40 words) a collector would want to know: what this piece or signature is and why it matters. Only facts you are confident about, no sales talk. Otherwise an empty string.
- checks: only when designer is not empty, up to 3 things a buyer can check to tell the genuine piece from a fake, such as the label, logo hardware, stitching or materials, each under 15 words. Otherwise an empty list.
- price_low_eur and price_high_eur: only when designer is not empty and you know what this kind of piece sells for second-hand, a rough pre-loved price range in euros, as whole numbers. Otherwise 0 and 0.
- box: the item's bounding box in pixel coordinates of this ${width} x ${height} image, origin at the top left: x_min, y_min, x_max, y_max.

If the photo shows no clothing, shoes, bags or jewellery, return an empty items list and give the reason in note. Otherwise note is an empty string.`;
}

function leanPrompt(width, height) {
  return `You are the visual search step of a fashion shop's "find the look" tool. A shopper uploaded the attached photo, which is ${width} x ${height} pixels.

List the distinct clothing items, shoes, bags and jewellery a shopper might want to buy, most prominent first, at most 4. Describe only the products, never the people wearing them.

For each item:
- label: a short shopper-friendly name, 2 to 5 words, such as "Black feather trim jacket".
- category: one of ${categoryGuide}.
- color: the closest of the listed colours. hex: the item's main colour as #rrggbb.
- pattern, styles (1 to 3), gender (women, men or unisex).
- box: the item's bounding box in pixel coordinates of this ${width} x ${height} image, origin at the top left: x_min, y_min, x_max, y_max.

If the photo shows no clothing, shoes, bags or jewellery, return an empty items list and give the reason in note. Otherwise note is an empty string.`;
}

const productPrompt = list => `These are products from a curated fashion shop that sells independent and pre-loved designer pieces. For each one, decide whether it is a fashion item someone wears or carries (clothing, shoes, bags, jewellery, accessories). Homeware, art and objects are not fashion: set is_fashion to false and fill the other fields with your best guess.

For fashion items give the category (${categoryGuide}), the closest listed colour, the main colour as #rrggbb, the pattern, 1 to 3 styles, and who it is for. Return one entry per product, using its id.

${JSON.stringify(list)}`;

function toVisionError(err) {
  if (err instanceof VisionError) return err;
  if (err instanceof Anthropic.RateLimitError) return new VisionError('busy', 'Claude rate limit');
  if (err instanceof Anthropic.AuthenticationError) return new VisionError('config', 'Claude API key was rejected');
  // Prepaid credit used up: Anthropic answers 400 "Your credit balance is too low..." (or 402).
  if (err instanceof Anthropic.APIError && (err.status === 402 || /credit balance/i.test(err.message || ''))) return new VisionError('paused', 'Anthropic credit used up');
  if (err instanceof Anthropic.APIError && (err.status === 529 || err.status >= 500)) return new VisionError('busy', `Claude unavailable (${err.status})`);
  if (err instanceof Anthropic.APIError) return new VisionError('failed', `Claude API error ${err.status}: ${err.message}`);
  return new VisionError('failed', err?.message || String(err));
}

// Each built once, on first use: turning a schema into JSON Schema costs CPU time, which Cloudflare's free plan limits.
const SCHEMAS = { detect: Detection, lean: LeanDetection, products: ProductTags };
const formats = {};
const getFormat = name => (formats[name] ??= betaZodOutputFormat(SCHEMAS[name]));

/**
 * onUsage(model, usage): called with the token counts of every answer, to keep track of cost.
 * canSpend(): when it resolves false, Claude isn't asked (the monthly budget is used up).
 */
export function createVision({ model, client, apiKey, onUsage, canSpend }) {
  // Created on first use, so the server can start (and report missing settings) without a key.
  let api = client;
  async function ask(content, format) {
    if (canSpend && !(await canSpend())) throw new VisionError('paused', 'Monthly Claude budget used up');
    api ??= new Anthropic(apiKey ? { apiKey } : {});
    const res = await api.beta.messages.parse({
      model,
      max_tokens: 16000,
      // If a safety check declines the request, the API retries it on a fallback model.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format },
      messages: [{ role: 'user', content }]
    });
    try { await onUsage?.(res.model || model, res.usage); } catch (err) { console.error(`[budget] ${err.message}`); }
    if (res.stop_reason === 'refusal') throw new VisionError('refused', 'Claude declined this photo');
    if (res.stop_reason === 'max_tokens' || !res.parsed_output) throw new VisionError('failed', `No usable answer (stop reason ${res.stop_reason})`);
    return res.parsed_output;
  }

  /** lean: for a shop's own finder; leaves out the designer, the piece's story and the price guide. */
  async function detect(base64Jpeg, width, height, { lean = false } = {}) {
    let out;
    try {
      out = await ask([
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64Jpeg } },
        { type: 'text', text: lean ? leanPrompt(width, height) : detectPrompt(width, height) }
      ], getFormat(lean ? 'lean' : 'detect'));
    } catch (err) { throw toVisionError(err); }
    return { items: normalizeItems(out.items, width, height), note: out.items.length ? '' : String(out.note || '') };
  }

  async function describeProducts(products) {
    const tags = new Map();
    for (let i = 0; i < products.length; i += 20) {
      const chunk = products.slice(i, i + 20).map(p => ({ id: p.id, title: p.title, vendor: p.vendor, type: p.type, options: p.options, description: p.description.slice(0, 700) }));
      try {
        const out = await ask([{ type: 'text', text: productPrompt(chunk) }], getFormat('products'));
        for (const t of out.products) tags.set(String(t.id), { isFashion: t.is_fashion, ...cleanAttrs(t) });
      } catch (err) {
        const e = toVisionError(err);
        console.error(`[catalog] Claude couldn't tag products, using keywords instead: ${e.message}`);
      }
    }
    // Anything Claude skipped gets a keyword guess, so every product has tags.
    for (const p of products) if (!tags.has(p.id)) tags.set(p.id, guessProduct(p));
    return tags;
  }

  return { detect, describeProducts };
}

/** Clamps Claude's pixel boxes and turns them into 0..1 fractions the widget can crop with. */
export function normalizeItems(items, width, height) {
  return (items || []).slice(0, 4).map(it => {
    const a = cleanAttrs(it);
    if (!a.category) return null;
    let box = null;
    const b = it.box || {};
    const x0 = clamp(b.x_min, 0, width), x1 = clamp(b.x_max, 0, width), y0 = clamp(b.y_min, 0, height), y1 = clamp(b.y_max, 0, height);
    if ([x0, x1, y0, y1].every(Number.isFinite) && x1 - x0 >= 8 && y1 - y0 >= 8) {
      box = { x: round(x0 / width), y: round(y0 / height), w: round((x1 - x0) / width), h: round((y1 - y0) / height) };
    }
    const text = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
    const designer = text(it.designer, 40);
    // The piece's story, what to check and the price guide are only kept when the designer is recognised.
    const lo = Math.round(Number(it.price_low_eur)), hi = Math.round(Number(it.price_high_eur));
    const story = designer ? {
      about: text(it.about, 320),
      checks: (Array.isArray(it.checks) ? it.checks : []).map(c => text(c, 140)).filter(Boolean).slice(0, 3),
      price: lo > 0 && hi >= lo && hi <= 500000 ? { low: lo, high: hi } : null
    } : { about: '', checks: [], price: null };
    return { label: text(it.label, 60) || a.category, ...a, designer, collection: designer ? text(it.collection, 60) : '', era: text(it.era, 30), ...story, box };
  }).filter(Boolean);
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v)));
const round = v => Math.round(v * 1000) / 1000;
