# PPOEESQUE: Find the look

Shoppers upload a photo of an outfit. The app picks out each piece, shows matching pieces from the PPOEESQUE shop first, then pre-loved and discounted lookalikes from eBay.

- **Free account:** 3 photo searches a month, top 6 lookalikes per piece.
- **Member:** up to 300 searches a month (a fair-use cap), every lookalike, saved deals.

It has two parts:

1. **A small server** (this folder). It reads the photo with Claude, searches eBay, reads your shop's products and remembers each shopper's searches and saved deals.
2. **A theme section** (`theme/` folder). This is what appears on your website. It shows the finder and tells the server who is signed in and whether they are a member. No Shopify app or admin key is needed.

```
Shopper's browser ──photo──▶ your server ──▶ Claude (what's in the photo)
      ▲                          │──────▶ eBay (lookalikes)
      └──── results ◀────────────┘──────▶ ppoeesque.com/products.json (your pieces)
```

## What you need

| What | Where | Cost |
| --- | --- | --- |
| Anthropic API key | console.anthropic.com → API keys (add billing first) | about $0.02–0.05 per photo |
| eBay developer keys (production) | developer.ebay.com → Application keys | free, 5,000 calls a day by default |
| eBay Partner Network campaign id (optional) | partnernetwork.ebay.com | free; earns commission on clicks |
| A host for the server | Render (Starter plan with a 1 GB disk) | about $7–8 a month |
| A GitHub account | github.com | free |
| A membership app that tags members | Shopify App Store | depends on the app |

eBay's image search (`search_by_image`) is labelled "experimental" by eBay, so they may change it. The app keeps working with shop matches if eBay fails, and says so on the page.

## Set it up

### 1. Put the code on GitHub
Create a new private repository and upload this folder (without `node_modules` and `data`).

### 2. Start the server on Render
1. On render.com: **New → Blueprint**, then pick the repository. Render reads `render.yaml`.
2. When it asks, paste `ANTHROPIC_API_KEY`, `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` and, if you have one, `EBAY_CAMPAIGN_ID`.
3. Wait for the deploy, then open `https://<your-service>.onrender.com/health`. You should see `"ok":true` and `"missingSettings":[]`.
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
- Photos are sent to Anthropic and eBay for the search and are not stored by this server.
- The server stores only: the Shopify customer id, how many searches they used this month, and the deals they saved.
- Add a line about photo search to your privacy policy.

## For a developer

```bash
npm install
npm run dev     # mock mode: no keys needed, fake Claude and eBay
npm test
```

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
| `POST /api/search` | `{item, image, maxPrice}` (image = crop of the piece) → `{own, deals, more}` for one piece |
| `POST /api/saved` | `{action: add\|remove, deal\|id}` |

All settings are listed in `.env.example`.

### Files
- `src/server.js`: routes, plan limits, caching
- `src/vision.js`: Claude photo reading (structured output, refusal fallback)
- `src/ebay.js`: eBay token and image search
- `src/catalog.js`: reads and tags shop products
- `src/match.js`: scores shop pieces against a detected piece
- `src/token.js`, `src/db.js`, `src/config.js`, `src/mock.js`
- `public/widget.js`, `public/widget.css`: the finder shown on the page
- `theme/`: the Shopify section and page template
