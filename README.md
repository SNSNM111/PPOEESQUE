# PPOEESQUE: Find the look

Shoppers upload a photo of an outfit. The app picks out each piece, shows matching pieces from the PPOEESQUE shop first, then pre-loved and discounted lookalikes from other shops, using only free sources.

- **Free account:** 3 photo searches a month, top 6 lookalikes per piece.
- **Member:** up to 300 searches a month (a fair-use cap), up to 36 lookalikes per piece, Google Lens results, saved deals.

It has two parts:

1. **A small server** (this folder). It reads the photo with Claude, searches the outside shops, reads your shop's products and remembers each shopper's searches and saved deals.
2. **A theme section** (`theme/` folder). This is what appears on your website. It shows the finder and tells the server who is signed in and whether they are a member. No Shopify app or admin key is needed.

```
Shopper's browser ──photo──▶ your server ──▶ Claude (what's in the photo)
      ▲                          │──────▶ ppoeesque.com/products.json (your pieces)
      │                          │──────▶ Shopify Catalog (Shopify stores worldwide)
      │                          │──────▶ eBay (if keys are set)
      └──── results ◀────────────┘──────▶ Google Lens via SerpApi (members, free plan)
```

## Where the lookalikes come from (all free)

| Source | What it finds | Cost | Needs |
| --- | --- | --- | --- |
| Shopify Catalog | Photo search across products from Shopify stores worldwide, many of them resale and designer shops. Pre-loved first, then new; sale prices shown. | Free | Nothing to start. A free key (recommended for launch) raises the limit to 5 searches a second. |
| eBay | Photo search on eBay | Free, 5,000 calls a day | eBay developer keys |
| Google Lens (SerpApi) | Lookalikes from shops across the web | Free plan: 250 searches a month. The app stops at the limit, so it never costs anything. | A free SerpApi account |
| Search links | Under each piece: Vinted, Vestiaire Collective, Depop, eBay and Google Shopping, opened with the search filled in | Free | Nothing |

Results from the sources take turns in the list and repeats are removed. Shops price in their own currency; "Lowest price" and the price filter compare them with rough exchange rates. Vinted and eBay links, and the shipping filter, follow the shopper's country from your shop (Netherlands if unknown).

Not used, and why: Google Lens has no free official API (SerpApi's free plan is the free route); Bing's image search API closed in August 2025; Google Cloud Vision needs a billing account and returns web pages, not listings with prices; Vinted, Depop, Vestiaire and Zalando offer no public access, and copying their listings automatically breaks their terms.

## What you need

| What | Where | Cost |
| --- | --- | --- |
| Anthropic API key | console.anthropic.com → API keys (add billing first) | about $0.02–0.05 per photo |
| Shopify Catalog key (optional, recommended) | dev.shopify.com/dashboard → Catalogs → Get an API key | free |
| eBay developer keys (optional) | developer.ebay.com → Application keys | free, 5,000 calls a day by default |
| eBay Partner Network campaign id (optional) | partnernetwork.ebay.com | free; earns commission on clicks |
| SerpApi key (optional) | serpapi.com → sign up for the free plan | free, 250 searches a month |
| A host for the server | Render (Starter plan with a 1 GB disk) | about $7–8 a month |
| A GitHub account | github.com | free |
| A membership app that tags members | Shopify App Store | depends on the app |

eBay's image search (`search_by_image`) is labelled "experimental" by eBay, and Shopify Catalog is new, so either may change. If one source fails the others still show; if all fail, the page says so and keeps your own pieces and the search links.

## Set it up

### 1. Put the code on GitHub
Create a new private repository and upload this folder (without `node_modules` and `data`).

### 2. Start the server on Render
1. On render.com: **New → Blueprint**, then pick the repository. Render reads `render.yaml`.
2. When it asks, paste `ANTHROPIC_API_KEY`. The others are optional, so leave any you don't have empty: `SHOPIFY_CATALOG_CLIENT_ID` and `SHOPIFY_CATALOG_CLIENT_SECRET`, `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET`, `EBAY_CAMPAIGN_ID`, `SERPAPI_KEY`.
3. Wait for the deploy, then open `https://<your-service>.onrender.com/health`. You should see `"ok":true` and `"missingSettings":[]`. The deploy log lists the outside shops in use, for example `Outside shops: Shopify stores, eBay, Google Lens`.
4. In the service's **Environment** tab, copy the value of `TOKEN_SECRET` (Render made it for you). You need it in step 4.

### 3. Add the section to your theme
In Shopify admin: **Online Store → Themes → … → Edit code**.
1. Under **Sections**, click **Add a new section**, name it `ppq-find-the-look`, and replace everything in it with `theme/sections/ppq-find-the-look.liquid`.
2. Under **Templates**, click **Add a new template**, choose **page**, type **JSON**, name it `find-the-look`, and replace everything with `theme/templates/page.find-the-look.json`.

These are new files. Nothing on your existing pages changes.

### 4. Create the page
1. **Online Store → Pages → Add page.** Title: *Find the look*. Theme template: **find-the-look**. Save.
2. **Online Store → Themes → Customize**, open the *Find the look* page, click the **Find the look** section and fill in:
   - **App address:** your Render address, e.g. `https://ppoeesque-look-finder.onrender.com`
   - **Secret:** the `TOKEN_SECRET` from step 2
   - **Membership page:** the page or product where people join
3. Save. Add the page to your menu under **Online Store → Navigation**.

### 5. Turn on memberships
Install a membership or subscription app that **adds a customer tag** when someone joins and removes it when they cancel (Conjured Memberships, BOLD Memberships and others can do this; check before you choose). Set the tag to `member`, or change **Member customer tag** in the section to match.

Shoppers must have a customer account to search, so make sure customer accounts are turned on (**Settings → Customer accounts**).

**EU VAT:** a membership sold to shoppers in the EU is charged VAT at each shopper's country rate. Set up taxes in Shopify before you launch.

## Privacy
- The photo is sent to Anthropic to pick out the pieces. A crop of each piece is sent to the outside sources in use (Shopify Catalog, eBay, and for members SerpApi, which keeps it for 10 minutes). This server doesn't store photos.
- Results are kept for 10 minutes at most, as Shopify Catalog's rules ask. Product links are used exactly as the sources return them.
- The server stores only: the Shopify customer id, how many searches they used this month, and the deals they saved.
- Add a line about photo search to your privacy policy.

## For a developer

```bash
npm install
npm run dev       # mock mode: no keys needed, fake Claude and sample listings
npm run dev:live  # fake Claude, but real listings and photos from Shopify Catalog (and eBay or Google Lens if their keys are set)
npm test
```

On a network that needs a proxy, run with `NODE_USE_ENV_PROXY=1` so Node's `fetch` uses it.

Open `http://localhost:3000/dev` (free plan), `/dev?member=1` (member) or `/dev?anon=1` (signed out).

### How sign-in works
The theme section signs `customerId.member.timestamp` with Liquid's `hmac_sha256` filter and the shared secret. The server checks the signature and refuses tokens older than `TOKEN_TTL_HOURS`. Shopify doesn't cache pages for signed-in customers, so each visit gets a fresh token. The secret is stored in the theme's settings, which only your staff can see.

### API
Every `/api` call sends the page's token as `Authorization: Bearer <token>`.

| Route | What it does |
| --- | --- |
| `GET /health` | Status and any missing settings |
| `POST /api/session` | → plan, searches left, saved deals |
| `POST /api/detect` | `{image, width, height}` (JPEG, base64) → pieces with boxes. Counts one search. |
| `POST /api/search` | `{item, label, country, image, maxPrice}` (image = crop of the piece) → `{own, deals, more, links, dealsError}` for one piece |
| `POST /api/saved` | `{action: add\|remove, deal\|id}` |

All settings are listed in `.env.example`.

### Files
- `src/server.js`: routes, plan limits, caching
- `src/vision.js`: Claude photo reading (structured output, refusal fallback)
- `src/shopcat.js`: Shopify Catalog photo search
- `src/ebay.js`: eBay token and image search
- `src/lens.js`: Google Lens through SerpApi, capped at the free plan
- `src/links.js`: search links to other shops
- `src/fx.js`: rough exchange rates for sorting
- `src/catalog.js`: reads and tags shop products
- `src/match.js`: scores shop pieces against a detected piece
- `src/token.js`, `src/db.js`, `src/config.js`, `src/mock.js`
- `public/widget.js`, `public/widget.css`: the finder shown on the page
- `theme/`: the Shopify section and page template
