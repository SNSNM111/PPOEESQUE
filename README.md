# PPOEESQUE: Find the look

*Find the look. In one search.* Finding a look usually means searching for it one piece at a time, on one website after another. Here, shoppers upload a photo of an outfit and get every piece in one place. The app picks out each piece and, when it recognises it, tells the piece's story: likely designer, collection and era, why it matters, what to check before buying, and a rough pre-loved price next to the price range of the listings found. It shows matching pieces from the PPOEESQUE shop first. Then come independent designers, pre-loved and archive pieces, and new pieces from the designer (on sale first) from other shops, using only free sources. Designers always come first; fast fashion comes last, marked High street (or is left out with `FAST_FASHION=hide`). If nothing fits, the shopper can ask PPOEESQUE to source the piece.

- **Free account:** 3 photo searches a month; per piece, the top 6 pre-owned and top 6 new lookalikes.
- **Member:** up to 100 searches a month (a fair-use cap), up to 36 pre-owned and 36 new lookalikes per piece, Google Shopping results (everyone gets them while `LENS_FOR=all`), saved deals.

It has two parts:

1. **A small server** (this folder). It reads the photo with Claude, searches the outside shops, reads your shop's products and remembers each shopper's searches and saved deals.
2. **A theme section** (`theme/` folder). This is what appears on your website. It shows the finder and tells the server who is signed in and whether they are a member. No Shopify app or admin key is needed.

```
Shopper's browser ──photo──▶ your server ──▶ Claude (what's in the photo)
      ▲                          │──────▶ ppoeesque.com/products.json (your pieces)
      │                          │──────▶ Shopify Catalog (Shopify stores worldwide)
      │                          │──────▶ eBay (if keys are set)
      └──── results ◀────────────┘──────▶ Google Shopping via SerpApi (free plan; Lens optional)
```

## Where the lookalikes come from (all free)

| Source | What it finds | Cost | Needs |
| --- | --- | --- | --- |
| Shopify Catalog | Photo search across products from Shopify stores worldwide, many of them resale and designer shops. Pre-loved first, then new; sale prices shown. | Free | Nothing to start. A free key (recommended for launch) raises the limit to 5 searches a second. |
| eBay | Photo search on eBay | Free, 5,000 calls a day | eBay developer keys |
| Google Shopping (SerpApi) | New pieces with prices from shops that list on Google Shopping, luxury stores included (SSENSE, Farfetch, Mytheresa, Net-a-Porter...), and second-hand ones Google marks as used. Searched by the piece's description and likely designer; luxury shops show up mostly when the designer was recognised, since the designer's name is then in the search. Links open on Google Shopping, which lists the shops selling it. | Free plan: 250 searches a month (one per piece), shared with Google Lens and by all shoppers (`LENS_FOR=all`; `members` keeps it for members). The app stops at the limit, so it never costs anything. | A free SerpApi account |
| Google Lens (SerpApi), off by default | Lookalikes by picture. For outfit photos it mostly finds the same photo on Pinterest, Instagram and magazines rather than shops, so it's off unless `SERPAPI_USE=shopping,lens` (or `lens`). | Same 250 searches a month. | The same key |
| Search links | Under each piece, resale shops for where the shopper is: Vinted and Catawiki in Europe, Marktplaats (Netherlands) or 2dehands (Belgium), The RealReal, Poshmark and Mercari in the US, Poshmark in Canada, Mercari in Japan, and Vestiaire Collective, Depop, Grailed and eBay everywhere, opened with the search filled in (with the likely designer, when there is one) | Free | Nothing |

`/health` lists the sources that are switched on (`sources`), who gets each, and how many SerpApi searches are left this month. `POST /api/search?key=<ratings key>` adds what each source returned, for checking.

Results from the sources take turns in the list and repeats are removed. Then PPOEESQUE's point of view is applied (`src/curate.js`):

1. **Designers first, fast fashion last**: within each section, pieces by the designer recognised in the photo come first, then known designer labels and luxury shops (multi-brand stores such as SSENSE, Net-a-Porter, MR PORTER, Farfetch and Mytheresa, and designers' own boutiques; the list is `LUXURY_SHOPS` in `src/curate.js`), then everything else, and fast-fashion brands last, marked High street, with a Hide high street switch. Fast fashion is found with a built-in list of brands (Shein, Temu, Zara, H&M, Primark, Boohoo and others), matched in the title, the seller's name and the web address; add more with `BLOCKED_BRANDS`. Set `FAST_FASHION=hide` to leave it out completely, as before.
2. **Pre-owned and new are separate sections**, each with its own places (`FREE_DEALS_PER_ITEM` / `MEMBER_DEALS_PER_ITEM` per section), so one never crowds out the other. A switch above the listings shows *All*, *Pre-owned* or *New*, with how many of each.
   - **Pre-owned:** anything a source marks as second-hand, or from a resale shop.
   - **New:** independent designers first (brands or shops listed in `INDEPENDENT_DESIGNERS`, names or web addresses, comma-separated; add each designer you work with), then new pieces on sale, then full price.
   - Listings whose condition is unknown (some Google Lens results) get a third section, *Other shops*, at the end.
 PPOEESQUE works worldwide. The shopper's country comes from your shop when it lets shoppers pick one (Shopify Markets with more than one country); otherwise from Cloudflare's guess from their connection; otherwise `BUYER_COUNTRY`. It decides the shipping filter (only listings that ship to them), the resale links, and their currency. Shops price in their own currency and listings show that real price; next to a price in another currency, the finder shows a rough price in the shopper's currency (`src/fx.js` has rough rates for about 30 currencies). "Lowest price" and the price filter compare listings with the same rates.

Not used, and why: Google Lens has no free official API (SerpApi's free plan is the free route); Bing's image search API closed in August 2025; Google Cloud Vision needs a billing account and returns web pages, not listings with prices; Vinted, Depop, Vestiaire and Zalando offer no public access, and copying their listings automatically breaks their terms.

## What you need

| What | Where | Cost |
| --- | --- | --- |
| Anthropic API key | console.anthropic.com → API keys (add billing first) | about $0.02–0.05 per photo, capped at $100 a month (`CLAUDE_MONTHLY_BUDGET_USD`) |
| Shopify Catalog key (optional, recommended) | dev.shopify.com/dashboard → Catalogs → Get an API key | free |
| eBay developer keys (optional) | developer.ebay.com → Application keys | free, 5,000 calls a day by default |
| eBay Partner Network campaign id (optional) | partnernetwork.ebay.com | free; earns commission on eBay purchases |
| Shopify saved catalog id (optional) | Shopify promoted placements (invite-only, join the waitlist), then dev.shopify.com/dashboard → Catalogs → a saved catalog with Earn commission on | free; earns commission (0.3% and up) on purchases from Shopify stores |
| SerpApi key (optional) | serpapi.com → sign up for the free plan | free, 250 searches a month |
| A host for the server | Cloudflare Workers, free plan | free: 100,000 requests a day |
| A GitHub account | github.com | free |
| A membership app that tags members | Shopify App Store | depends on the app |

eBay's image search (`search_by_image`) is labelled "experimental" by eBay, and Shopify Catalog is new, so either may change. If one source fails the others still show; if all fail, the page says so and keeps your own pieces and the search links.

## Set it up

### 1. Put the code on GitHub
Create a free account on github.com and a new **private** repository, then upload this folder (without `node_modules` and `data`).

### 2. Start the server on Cloudflare (free)
1. Make a free account on cloudflare.com. No card is needed.
2. Go to **Workers & Pages → Create → Import a repository**, connect GitHub and pick the repository. Keep the suggested settings and deploy. The project name must match `"name"` in `wrangler.jsonc` (`ppoeesque`). Cloudflare reads `wrangler.jsonc`, and it deploys again by itself every time the code on GitHub changes.
3. Open the new Worker's **Settings → Variables and Secrets** and add these as **secrets**:
   - `TOKEN_SECRET`: a long random password you make up (32 or more letters and numbers). You'll paste the same one into the theme in step 4.
   - `ANTHROPIC_API_KEY`: your Anthropic key.
   - Optional, leave out any you don't have: `SHOPIFY_CATALOG_CLIENT_ID` and `SHOPIFY_CATALOG_CLIENT_SECRET`, `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET`, `EBAY_CAMPAIGN_ID`, `SHOPIFY_CATALOG_ID`, `SERPAPI_KEY`.
4. Open `https://ppoeesque.<your-subdomain>.workers.dev/health`. You should see `"ok":true` and `"missingSettings":[]`.

The free plan includes 100,000 requests a day and the built-in storage the app uses for search counts and saved deals. Each request may use 10 ms of processor time (waiting for Claude or other shops doesn't count). If the Worker's logs ever show "Exceeded CPU", the Workers Paid plan ($5 a month) lifts that limit.

The server also runs anywhere Node 22 runs (`npm start`), for example on Render with `render.yaml`, which is a paid option.

### 3. Add the section to your theme
In Shopify admin: **Online Store → Themes → … → Edit code**.
1. Under **Sections**, click **Add a new section**, name it `ppq-find-the-look`, and replace everything in it with `theme/sections/ppq-find-the-look.liquid`.
2. Under **Templates**, click **Add a new template**, choose **page**, type **JSON**, name it `find-the-look`, and replace everything with `theme/templates/page.find-the-look.json`.

These are new files. Nothing on your existing pages changes.

### 4. Create the page
1. **Online Store → Pages → Add page.** Title: *Find the look*. Theme template: **find-the-look**. Save.
2. **Online Store → Themes → Customize**, open the *Find the look* page, click the **Find the look** section and fill in:
   - **App address:** your Worker's address, e.g. `https://ppoeesque.<your-subdomain>.workers.dev`
   - **Secret:** the `TOKEN_SECRET` from step 2
   - **Membership page:** the page or product where people join
3. Save. Add the page to your menu under **Online Store → Navigation**.

With the PPOEESQUE header (below), the *Find the look* link goes to this page as soon as it exists, and to the homepage until then. The homepage keeps the finder too, under its own heading (*The finder* settings in the section), with a floating *Upload a photo* button once it's out of sight.

### Optional: make the finder the whole site
The `theme/` folder also holds a minimal, finder-first storefront: the homepage is the finder, the header has only *Find the look* and *About* (plus account and cart), text pages get an editorial layout, and the footer is one line. To use it on a copy of your theme:
1. Add `theme/assets/ppq.css`, and the `ppq-header`, `ppq-footer`, `ppq-page` and `ppq-find-the-look` sections.
2. Replace `templates/index.json`, `templates/page.json`, `sections/header-group.json` and `sections/footer-group.json` with the ones here, then fill in **App address** and **Secret** on the homepage section.
3. In `layout/theme.liquid`, add `{{ 'ppq.css' | asset_url | stylesheet_tag }}` after `{%- render 'fonts' -%}`.
4. Preview the copy, then publish it. Your old theme stays in the theme library.

### The homepage and the About page

**The design is black, white and grey.** The only colour on the site comes from the photos, and error messages are red so they stand out. The colour settings that exist (the closed example block and the For sellers strip) default to black and white.

The homepage headline is white and sits on top of two runway photos, with an **Upload a photo** button that opens the photo picker. Phones show one photo at a time and fade between them; wider screens show them side by side. The photos (`theme/assets/ppq-hero-mcqueen-*.jpg`, `theme/assets/ppq-hero-cavalli-*.jpg`) are Alexander McQueen Fall/Winter 2018 and Roberto Cavalli Fall/Winter 2022 by Christopher Macsurak, free to use under CC BY 2.0 with the credit shown under the photos, and cut at the neck so no face shows. To use your own photo instead, choose one in the theme editor (**Your own photo behind the heading**); only use a photo you took or have written permission for. Untick **Show the large top: heading on top of the photos** for a plain white top. Old shop pages (collections and the blog) show a short “This page has moved” note and no pictures.

Visitors who aren't signed in and try to upload (the button on the photo, the upload box, or dropping a photo) get a popup asking them to create a free account or sign in. A separate **Large photo** section is also available to add further down.

Every sign-in and sign-up link (the popup's two buttons and the header's **Sign in**) uses one address, built in `theme/snippets/ppq-login-url.liquid`: `/customer_authentication/login?return_to=/?ppq=welcome`. With Shopify's customer accounts, signing in and signing up are the same email-code step. Afterwards Shopify returns the shopper to the homepage, where the finder scrolls into view and a popup offers **Upload a photo** (phones only open the photo picker after a tap). To give the header a plain **Sign in** link instead of Shopify's account pop-up, the theme's `snippets/header-actions.liquid` is changed for signed-out visitors; signed-in customers still get Shopify's account menu. A copy is in `theme/snippets/`.

**The homepage says each thing once.** In this order: the headline, the finder, a black block that opens a real example, three rows of trending items (one trend per row, each with its title) with their categories, *How it works* in three steps, a short **Can't find a piece? Ask for it.** box, four questions, a short **For sellers** strip and the newsletter. To let the example sit right under the finder, the homepage uses the **Find the look** section twice: the first one shows only the top (**Which part this block shows → Only the top**: the headline and the finder), the second one, after **Example results**, shows only the rest (trending items, *How it works* and the Ask box). The Ask box sits after *How it works* because **Ask band: where it sits** is set to **After How it works** in both. The texts of the trending items, *How it works*, the Ask box and the four promises are edited in the second one. To keep it short, a few parts are switched off or shortened, not deleted, and each has a switch in the theme editor (**Online Store → Themes → Customize**, on the homepage):

- **The problem, and the fix** (the black band with the Without/With switch) is off: tick **Show the black band under the finder** in the Find the look section to bring it back. The headline at the top already says it.
- *How it works* shows three steps instead of five: **Show three steps instead of five** in the Find the look section. The About page still shows all five.
- The *Ask for a piece* box has no steps: fill in **Ask band: step 1** to **3** again to bring them back.
- **Example results** stays closed behind a black block with white words: a big line (*See a real example before you upload.*), the example's three photos and a round **Open** button. Once opened it becomes a slim row with a **Close** button. Its texts and two colours (block and text) are settings of that section; untick **Keep it closed until a visitor opens it** to show the example outright. Its listings are only searched once a visitor opens it.
- **Reviews** is switched off for now (the eye icon next to **Reviews** in the homepage's section list brings it back). When it is on, it stays short (one line and the button) until the first review is approved; then it shows the heading and the reviews by itself.
- **Questions** shows four; the other four are hidden blocks (the eye icon next to each in the Questions section).
- **For sellers** is a short strip at the end of the page, black with white words (**Panel colour** and **Text colour**, which swap when the pointer is over it): fill in its text and the three ways again for the large panel.

*How it works* is three steps that open one at a time, next to a small animated example: a freely licensed runway photo (the same one as in the customer journey, credited under it) drops in, a line scans it, boxes mark each piece and labels show what each turns out to be. It moves on by itself while on screen (not for visitors who turn off motion), and tapping a step jumps to it. Change the photo, the boxes and the labels under **How it works** in the homepage section.

**The four promises (*Why PPOEESQUE*) are switched off for now.** To show them again, tick **Show under the finder** in the second Find the look section of the homepage (the one that shows the rest); their texts and photos are still saved, and they appear after the Ask box. When they are on: under the finder, the homepage shows four short promises (originals not copies, know what you're buying, sourced for you, wherever you are). Each card shows a photo that matches its title, and the four come from four different photographers and places, none of them a runway: street style in Florence (*Designers first*), an outfit laid out piece by piece (*Know what you're buying*), a shop's clothes rail in Montréal (*Sourced for you*) and a Métro sign in Paris (*Wherever you are*). No face is in view; each has a small black label and the title in white; tap one (or hover with a mouse) to read more. The photos are in the public domain (CC0, from Wikimedia Commons), and a small line under the cards, *Photos via Wikimedia Commons · Credits +*, opens the credits naming each photographer: update it if you change a photo. Change or hide the cards, pick your own photo and label for each card, or turn the colour tint on (it is off) in the homepage section under **What makes PPOEESQUE different**.

Under the finder, a black band shows the problem and the fix as something to tap rather than read: *You see it. You want it. We find every piece.* The same look is found two ways. On phones and tablets a switch shows one way at a time (**Without PPOEESQUE**: one search and one tab after another; **With PPOEESQUE**: one photo with its three pieces found); it plays the first by itself once, then moves to the second. Wide screens show both side by side. The pieces can be tapped to see where each one is in the photo. The block is `theme/snippets/ppq-hunt.liquid`, shared with the About page. Its photo is its own runway look (a striped shirt dress, a bucket bag and cuffed boots; Alexander McQueen, Fall/Winter 2018, by Christopher Macsurak, CC BY 2.0, cut at the neck), credited under the block. If you swap the photo, also change the three dot positions (`spots`) in the snippet and the default searches and pieces in both section settings. Further down are **What your results look like** (real listings for free Unsplash photos), **Questions** and an **Email sign-up** (people who sign up appear under Customers with the tag `newsletter`). All their text can be changed in the theme editor.

The **About** page (`theme/sections/ppq-page.liquid`, blocks in `theme/templates/page.json`) is more than text. Under the title it has a **strip of five looks** (*It starts with a look.*) that scrolls sideways on phones and shows the different places a look is seen: on the street, on a shoot, on the runway, on holiday and in your feed, a **manifesto** whose lines turn from grey to black while scrolling, the **customer journey** (five steps next to a phone that plays each one: a screenshot of a look, the upload, the pieces being marked, pre-owned and new results, and saving it or asking us to source it), a black band of **numbers** that count up, the rest of the text as **tap-to-open** lines under *Good to know.*, and a **closing button** over a runway photo that leads to the finder. The journey moves on by itself while on screen (not for visitors who turn off motion), and tapping a step jumps to it; its script is `theme/assets/ppq-page.js`. The strip's photos (`theme/assets/ppq-look-1` to `-5`, each in a `-sm` and a `-lg` size) are four outdoor photos first shared on Unsplash and released into the public domain (CC0 1.0), three by Pete Bellis and one by freestocks.org, plus one runway photo, Alexander McQueen Fall/Winter 2018 by Christopher Macsurak (CC BY 2.0). All come from Wikimedia Commons and are cropped so no face shows. The page's closing button, the finder's animated example and the customer journey still use the `ppq-runway-*` files, so leave those in place. The small *Credits +* line under the strip opens the full credits naming them: keep it, and update it if you change a photo. Every part's text and photos can be changed in the theme editor on the About page; a text block with **Tap to open** off shows as plain text again. The For designers page keeps its plain text layout.

**Designer of the month** is no longer on the homepage: PPOEESQUE invites shops to join, not designers. The section file (`theme/sections/ppq-designer.liquid`) is still in the theme, so it can be added back in the theme editor (**Add section → Designer of the month**).

### Ratings

After a photo search, shoppers can rate it from 1 (not useful) to 5 (spot on) and add a note. Once 10 searches are rated (change with `RATINGS_SHOW_AFTER`), the average shows above *How it works* in the finder. Every rating and note is on a private page: `https://<your worker address>/ratings?key=<key>`. The key is made from TOKEN_SECRET; get it with:

```bash
node -e "import('./src/token.js').then(m => console.log(m.ratingsKey(process.argv[1])))" "<your TOKEN_SECRET>"
```

### For sellers (pilot)

One page for shops that sell designer pieces: vintage, archive and pre-owned shops, and boutiques that sell new. PPOEESQUE no longer invites designers to join. It lives at `https://<your shop>/?view=shops` (`theme/sections/ppq-shops.liquid`) and is linked in the menu, the footer and the homepage panel (`theme/sections/ppq-partners.liquid`) as **For sellers**. It explains the marketplace from the seller's side ("Shoppers ask. You offer the piece."): answer shoppers' requests, show up in photo searches, and put the photo finder on their own website, where it searches only their own pieces. It's free for them during the pilot; after that the commission is 10% of each sale that comes from PPOEESQUE, with no listing or monthly fee (the page says so under *Good to know*). The old For designers page (`/pages/for-designers`) sends its visitors there.

1. **A shop asks to join** at `https://<your shop>/?view=shops`. They fill in their shop's name, web address and email. You get a copy by email through the shop's contact form.
   The page is made to be tapped before anyone fills in the form: an example request the visitor answers in three taps, the three ways shoppers find a seller shown one at a time (each with a small made-up scene, labelled as an example), two **What do you sell?** cards that also set the form, and facts that open on a tap on phones. When a seller types their shop's address, the form checks it straight away (`POST /api/shops/check`): it says whether a Shopify shop was found there, fills in the shop's name and shows three of the seller's own pieces as a shopper would see them. Nothing is saved by that check. All the texts of the page, including the example, are in the theme editor under **Shops page**.
2. **You approve it** on your private shops page: `https://<your worker address>/shops/admin?key=<key>`, with the same key as the ratings page. Approve, pause or remove a shop there, change how many searches it gets, and press **Email their link** to send the shop its dashboard link.
3. **Their products are read and tagged.** The server reads the shop's public product list (`/products.json`, up to 500 products) and Claude tags each piece, about a third of a cent per product. This runs while your shops page or the shop's dashboard is open, and the list is read again every day.
4. **The shop pastes two lines** from its dashboard into a Custom Liquid section of its theme: `<div data-ppq-shop="shp_..."></div>` and a script tag for `/embed.js`. The finder takes on the shop's own font and colours and only works on that shop's web address.

A shop that leaves the box ticked also has its pieces shown in PPOEESQUE's own results, linked to its shop: shops that sell new pieces at the start of *New*, pre-owned shops under *Pre-owned*.

What it can cost is capped: 100 photo searches a month per shop (`SHOP_SEARCHES_PER_MONTH`, or a number per shop on the shops page), 5 a day per visitor (`SHOP_VISITOR_SEARCHES_PER_DAY`), and all of it counts towards the monthly Claude cap. A photo search in a shop costs about 2 to 4 cents. Set `SHOPS=off` to switch the whole pilot off.

### Trending now (the catalog page)
A page of designer pieces for sale right now, a few per trend, at `yourshop.com/?view=trending` (theme files `sections/ppq-trending.liquid`, `assets/ppq-trending.js`, `templates/index.trending.json`; the menu link is in `sections/ppq-header.liquid`). Each piece links straight to the shop that sells it; nothing is sold or stocked here. It is free to run: it searches Shopify's catalogue by words and never calls Claude.

It looks like the app's Items screen: the season as a small label, one title (*Trending items*), the categories as underlined words that stay under the menu while you scroll, then each trend as a number, a thin line and its name, with a row of pieces to swipe through (almost two across on a phone, four on a laptop; a mouse gets two arrows). Cards show the designer first, then the piece, the price, and *New* or *Pre-owned* with the shop; the only mark on a photo is a reduction. The page ends with a black banner back to the finder and one line of small print.

**One clean style everywhere.** The website and the app follow the same rules: a small grey label and one black title, no paragraphs under titles, numbered parts with only a name, underlined tabs for categories, rows of pieces with the designer first, and a black banner for the one thing to do next (*Sell a piece* on Pre-loved, *Can't find a piece?* on the homepage). Steps in *How it works* show their names only. The texts that were removed are still settings in the theme editor, now empty, so any of them can be filled in again.

The homepage shows a taste of it: trending items in **three rows, one trend each, with the trend's name above it**, under the finder (`theme/snippets/ppq-trending-row.liquid`, filled in by the same `assets/ppq-trending.js`; switched on with **Show a row of trending items under the finder** in the Find the look section). A row shows up to ten of its trend's pieces, new and pre-owned in turn, with the same live prices as the page, each linking to the shop that sells it. The trend's name opens that trend on the page, and the last tile of a row leads to more trends of its category. Three trends are shown, a different set every day: under **All**, one for women, one for men, and one that takes turns between shoes, bags and accessories. Each row swipes sideways on its own; a mouse gets two arrow buttons per row. Pictures are about 2.6 across on a phone, five across on a desktop and six on a wide screen. It loads when the visitor scrolls near it and hides itself if nothing can be loaded.

**Categories.** Above the rows, and at the top of the Trending items page, shoppers pick **All, Women, Men, Shoes, Bags or Accessories**. On the homepage the rows change to three of that category's trends; on the page only that category's trends are shown, and the address keeps the choice, so `/?view=trending&cat=men` opens on Men. The categories are a list in `src/trends.js` (`CATEGORIES`), and each trend says which ones it is in with `cats` (a trend can be in two: men's sandals are in Men and in Shoes). `who: 'men'` makes a trend show only listings that say they are men's, in the title or the listing's address; `who: 'women'` leaves those out. A category with no trend isn't shown. To add a category, add it to `CATEGORIES` and to the `cats` of at least two trends; nothing in the theme needs to change.

- **The trends** are in `src/trends.js`: a title, a few words, the publications that reported it, its categories, and six to ten searches, each for one designer and one kind of piece, new or pre-owned. There are 19: the women's trends come from the reports on the spring/summer 2027 shows, the men's from the reports on the men's shows (June 2026), and shoes, bags and accessories from the season's accessories reports. They are our own reading and should be reviewed each season (September/October and February/March; June and January for men).
- **What may be shown** is strict, so nobody has to check the page by hand (`src/edit.js`): the listing must name the designer that was searched for and the trend's own words; the shop must have its own web address; the price must be above the trend's floor, doubled for new pieces unless the shop is a known luxury shop or the designer's own boutique; perfume, children's wear, copies and jewellery are left out, and so are wholesale sites (`b2b.`). Ten pieces per trend (`TREND_PIECES`), at most two from one shop, new first.
- **Prices** are at most 10 minutes old, as Shopify's catalogue asks: each trend's pieces are searched when a visitor scrolls near it and kept 9 minutes. Without a Shopify Catalog key a search returns 10 listings at most, which is enough; with one (`SHOPIFY_CATALOG_CLIENT_ID` and `_SECRET`) more can be asked.
- **To leave a shop out**, add its web address to `SKIP_SITES` in `src/trends.js`. `TRENDS=off` switches the page's data off.
- The pictures and prices are the shops' own listings. Links from this page earn a commission only with Shopify's promoted placements (`SHOPIFY_CATALOG_ID`, by invitation); say so on the page when that is on.

### Ask our shops (requests)
The first step of a marketplace that starts from the shopper's photo: the shopper says what they want, and shops come to them.

1. Under each piece's results, a signed-in shopper taps **Ask for this piece** ("Can't find it?"). They can add a note, a budget and, only if they tick the box, a small picture of that one piece. The request is kept by the app. A shopper can have 5 requests open, and an open request closes by itself after 45 days.
   They can also ask without searching first: the band under the finder on the homepage (**Can't find a piece? Ask for it.**) and the **Requests** link at the top of the finder open a short form (what the piece is, a note, a budget; no picture). Visitors who aren't signed in get the sign-up popup. Any button on the page with the attribute `data-ppq-ask` opens the same form. The band's texts are under **Ask band** in the homepage section's settings; clear its heading to hide it.
2. Shops in the pilot see open requests on their dashboard, under **Requests from shoppers**, and offer one of their own products by pasting its link (3 per request at most). The name, price and photo come from the shop's own listing. A shop sees the piece and the note, never who asked.
3. You see every request at the top of your private shops page (`/shops/admin?key=...`), and can answer with a link to the piece in any shop, close a request or remove it. The page also links to the shopper in your Shopify admin, if you want to email them.
4. The shopper sees the offers in the finder under **Requests** (with a mark for new ones) and buys from the shop itself, on its own website. No money passes through PPOEESQUE.

A copy of each new request is also sent through your shop's contact form (rendered hidden on the homepage), so it arrives by email like any contact message, with Shopify's spam check; the page reloads once and the shopper's results are kept. If that copy can't leave the page (a blocked spam check, for instance), the shopper still sees the request as sent after a few seconds: the request itself is always kept by the app, and your private shops page is the place to rely on. Nothing emails the shopper or the shops by itself yet: the shopper sees offers on the site, and your shops page has a button that drafts an email to your live shops. Choose who can ask under **Ask for a piece** in the homepage section: everyone signed in, members only, or nobody.

For everything else there's a **Contact form** section (`theme/sections/ppq-contact.liquid`) at the bottom of the About page, at `/pages/about-us#contact`. It also uses the shop's contact form, so messages arrive at the store's contact email. The footer's Contact link, the homepage "Sourced for you" card and the app's Contact us all link there. Add `?topic=source`, `shops` or `press` to a link to choose the topic.

### Drops
A drop is a small set of pieces on sale for a fixed time, at `yourshop.com/?view=drop` (theme files `sections/ppq-drop.liquid`, `assets/ppq-drop.js`, `templates/index.drop.json`; the styles are under "Drop page" in `assets/ppq.css`; the menu link is **Drops link** in the header section and the footer link **Show the Drops link**).

The page works out what to show from the real clock:
- **No opening date yet:** "In the making." and the sign-up for the drop list.
- **An opening date in the future:** the date, a countdown and the sign-up.
- **Open:** a countdown to the closing time, and the pieces. A piece opens in a sheet with its photos, its text, its sizes and a Buy button that goes straight to checkout.
- **Closed:** a closed note and the sign-up for the next drop.

To run a drop:
1. In **Products**, add each piece with the designer as **Vendor**, its photos, its price and its stock (1 for a single piece). Put the pieces in one collection, for example "Drop 01". Use only photos you have the designer's written permission to use.
2. In **Online Store > Themes > Customize**, choose **Home page**, then **drop**, in the page list at the top, and click the **Drop** section. Pick the collection under **The pieces** and fill in **Opens** and **Closes**, written like `2027-03-05 18:00` (the shop's own time). A date written any other way is ignored, and the editor shows a note about it, so a typo can't open a drop.
3. Tick **Buy buttons on** once the store can take card payments. Until then an open drop shows its pieces without a Buy button.

Nothing on the page is made up: the countdown runs on the two dates, and "Sold" comes from Shopify's stock. When the clock reaches zero the page fetches itself again and changes by itself. Products that need a subscription plan (the membership) and gift cards are never shown as pieces.

**The drop list.** The sign-up adds people to **Customers**, subscribed to email, with the tag `drop-list`, through the shop's own customer form and its spam check. Email the people with that tag when a drop opens and again before it closes, as the page promises. After someone joins, the store sends them back to the site; a few lines at the top of `layout/theme.liquid` make sure they land on the drop page, where it says "You're on the list".

### Taste learning ("Your taste" and "For you")
A signed-in shopper can let PPOEESQUE learn what they like and pick pieces for them. It is off until they switch it on.

- **Where:** "Your taste" in the finder's bar (next to Saved), a "For you" row on the homepage above Trending items (signed-in shoppers only; the checkbox "Show For you above the trending items" in the section's settings turns it off), and "Your taste" on the app's Account screen.
- **What it learns from:** each piece they search (1 point), each listing they open at its shop (2) and each one they save (3). From those it keeps words only: the kind of piece, its colour and style, the designer, new or pre-owned, who it is for, and the price. No photo and no link is kept. What was learnt fades by half every 120 days, so the picks follow their taste as it changes.
- **When picks appear:** after 5 points, or at once when the shopper tells us a style, colour, designer, new or pre-owned, who the pieces are for, or the most they would pay ("Tell us yourself" on the card).
- **"For you":** up to 12 pieces, by the designers they like (or designers that suit their styles), new first unless they chose otherwise, each with its reason ("Because you like Jil Sander"). They come from Shopify's catalogue by words, the same free search as Trending items: no Claude and no SerpApi, so it adds nothing to the monthly cost. Prices are kept for 10 minutes at most.
- **Photo search:** inside each group of results, pieces by a designer or in a colour they like move up. Designers first and fast fashion last stay as they are.
- **Switching off:** "Switch off and delete" removes everything learnt about that shopper at once. "Start again" empties it and keeps the switch on.
- It learns fashion taste from what shoppers do. It never guesses anything about the person (age, body, income, background).

### Price alerts and paste a link
**Price alerts.** Every piece a signed-in shopper saves is watched, unless they switch alerts off.

- **When:** a Cloudflare Cron Trigger (`23 * * * *` in `wrangler.jsonc`) checks the 10 pieces that waited longest each hour, so each saved piece is looked at about once a day. On a Node server, `src/server.js` does the same every hour.
- **What it tells:** *Price drop* (the same listing got cheaper), *Cheaper elsewhere* (what looks like the same piece is at least 10% cheaper at another shop in Shopify's catalogue) and *Now pre-loved* (the same piece was just approved on PPOEESQUE Pre-loved, or a member cut its price). It also marks a saved piece *Sold out*. The same price at the same shop is told only once.
- **Where shoppers see it:** the Saved drawer on the website ("Saved · 2 price drops", plus a short message when they come back) and Favourites in the app (with a dot on the Profile screen). The switch is under the alerts: "Turn off" / "Turn on".
- **Cost:** nothing. It uses Shopify's free catalogue only: no Claude and no SerpApi. Pieces found through Google Shopping are re-checked against Shopify's catalogue by their words.
- **Owner check:** `GET /alerts/run?key=<the ratings key>` runs one batch at once and shows how many pieces are watched.
- **Email alerts:** shoppers can also get alerts by email ("Email me" under the alerts in Saved, and in the app's Favourites). Off until they turn it on; at most one email a day, only with alerts they haven't already seen; always to their own shop account's address (the theme signs it, so nobody can sign up someone else); every email has a "Stop these emails" link and the one-click unsubscribe header. Nothing is offered or sent until `RESEND_API_KEY` is set. To set it up:
  1. Make a free account at resend.com. Under Domains, add `ppoeesque.com` (region: Ireland, eu-west-1).
  2. Resend shows a few DNS records (a TXT record for `resend._domainkey`, and an MX and a TXT record for `send`). Add each in Shopify: Settings → Domains → ppoeesque.com → Domain settings → Edit DNS settings → Add custom record. Wait until Resend says Verified (minutes to a few hours).
  3. In Resend, API Keys → Create API key, with Sending access for ppoeesque.com only.
  4. In Cloudflare: Workers & Pages → ppoeesque → Settings → Variables and Secrets → Add → type Secret, name `RESEND_API_KEY`, paste the key → Deploy. `/health` then says `"emailAlerts": "on"`.
  - Optional variables: `EMAIL_FROM` (default `PPOEESQUE <alerts@ppoeesque.com>`), `EMAIL_REPLY_TO`, `EMAIL_DAILY_MAX` (default 90, under Resend's free 100 a day) and `EMAIL_ADDRESS` (a postal address for the bottom of each email, once the business has one).

**Paste a link.** Under the upload button (website) and on the Snapshot screen (app), shoppers can paste a link from TikTok, Pinterest, a shop page or a picture. The server fetches the page's share picture (TikTok's public oEmbed, or the page's `og:image`) and the normal photo search runs on it; it counts as one search. It only reads what a page shares publicly for link previews, as `PPOEESQUE-LinkPreview/1.0`, and never signs in. Instagram usually asks for a sign-in first: shoppers are then asked to use a screenshot instead. 40 links per hour per shopper.

### 5. Turn on memberships
Members are customers with the tag `member` (change **Member customer tag** in the section to use another). Shopify's own free apps can sell the membership and keep the tag up to date:
1. Create a product called **PPOEESQUE Membership** (handle `ppoeesque-membership`), not a physical product and without inventory tracking. Membership isn't advertised around the site: the finder only offers it when a shopper runs out of searches (a **Become a member** button with the price, as soon as it's for sale) and on the *+N more listings* card. A **Membership teaser** section is in the theme but hidden on the homepage; turn it on in the theme editor if you ever want it.
2. In **Shopify Subscriptions**, make a monthly plan for it, subscription only.
3. Give the product the theme template **membership** (`theme/templates/product.membership.json`). Until you do, `theme/layout/theme.liquid` sends visitors of the plain product page to `?view=membership`, so they never see a page with sizes and a cart. That page is about joining, not shopping: the monthly price, one button that goes straight to checkout with the monthly plan (no cart), and what members get. Until the product has a plan **and** the section's **Open to new members** is on, the button reads *Opening soon*. Also turn on **Membership open to new members** in the finder section (homepage), or the finder shows no Become a member button. Turn both on only once the store takes card payments (Shopify Payments): subscriptions can't be paid with PayPal unless PayPal approves reference transactions. Members see *You're a member* and a link to their account. The finder links to `?view=membership`, so it works before the template is assigned too.
4. In **Shopify Flow**, add two workflows: *Subscription contract created* → **Add customer tags** `member`; *Subscription contract updated* → if status is Active, **Add customer tags** `member`, otherwise **Remove customer tags** `member`.

Members get `MEMBER_SEARCHES_PER_MONTH` searches (100 by default). Raise `CLAUDE_MONTHLY_BUDGET_USD` as members join (about $2 a member), and keep enough prepaid Anthropic credit.

Shoppers must have a customer account to search, so make sure customer accounts are turned on (**Settings → Customer accounts**).

**EU VAT:** a membership sold to shoppers in the EU is charged VAT at each shopper's country rate. Set up taxes in Shopify before you launch.

## The phone app

The `app/` folder is the PPOEESQUE app for iPhone and Android, built with Expo. It has the website's look (black on white, Geist), laid out like a phone app.

**Sign in first.** The app opens on a welcome screen (a photo, *Find the look.*, **Sign in or sign up**). Nothing else opens until the shopper is signed in, with the same account as on ppoeesque.com and a code sent to their email; *What is PPOEESQUE?* opens About. Signing out brings the welcome screen back. The guard is in `app/src/app/_layout.tsx`. The welcome photo is by Pete Bellis (Unsplash, via Wikimedia Commons), public domain (CC0 1.0), the same as on the website.

Once signed in, there is a tab bar:

- **Snapshot**: a black camera screen. The big round button takes a photo, *Photos* chooses one from the phone, *How* explains the three steps. Then the same results as the website.
- **Items**: the season's trending items (the same as *Trending items* on the website), with All, Women, Men, Shoes, Bags and Accessories tabs. Each trend is a number, its name and a row of pieces you swipe through, with no explanation text.
- **＋ Sell**: sell a piece from your own wardrobe (see *Pre-loved* below). Shops can still join from the same screen or from Profile.
- **Pre-loved**: the pieces members sell, by category, with a *Sell a piece* banner.
- **Profile**: searches left, then **Favourites** (every piece hearted on the website or in the app, and the pre-loved pieces tapped *I want this*), Your items, **Your taste** (taste learning: off until switched on; it puts pieces the shopper likes first in their searches), Sell a piece, Join as a shop, About, contact, privacy, sign out.

The screens move: pages slide in, big titles shrink into the top bar as you scroll, category tabs have a sliding underline, cards sink a little under the finger, and grey placeholders pulse while pieces load. The motion parts are in `app/src/ui/Motion.tsx`.

It uses the same server, the same account and the same monthly searches as the website.

**Try it now:** open `https://<your-worker>.workers.dev/app` on your phone. On iPhone, tap Share → *Add to Home Screen* to get it as an icon: it then opens full screen, like an app (the build step `app/scripts/web-postbuild.mjs` adds the icon and the home-screen settings to every page).

**Signing in:** the app opens `ppoeesque.com/?view=app-login`. That page (theme section `ppq-app-login`, template `index.app-login`) needs the same secret as the finder section: paste it in **Online Store → Themes → Customize**, template *index.app-login*. After the shop sign-in the page sends the customer back to the app, which swaps the shop's short sign-in for a 60-day app sign-in (`APP_TOKEN_DAYS`).

**Putting it in the App Store and Google Play** needs an Apple Developer account ($99 a year), a Google Play developer account ($25 once) and a free Expo account. Then, in `app/`:

```bash
npm install
npx eas-cli build --platform all
npx eas-cli submit --platform all
```

To update the web preview after changing the app, run `npm run build:app` in the main folder and push.

## Pre-loved: members sell their own pieces

Like a small Vestiaire Collective. Anyone with a free PPOEESQUE account can sell designer and vintage pieces from their own wardrobe, on the website (`ppoeesque.com/?view=preloved`, menu link *Pre-loved*) and in the app (the **＋** button, and *Pre-loved* in Items).

**Selling goes in three steps, on the website and in the app: 01 Account, 02 Profile, 03 Your piece.** A black **＋ Sell** button sits next to the account and cart on every page (header setting *Sell button*; empty hides it) and opens Sell (`?view=preloved#sell`). In the app, every screen already needs an account. What's missing is shown at the field itself. On a computer, photos can be dragged onto the form.

- **Account.** Someone who isn't signed in sees *Create account or sign in* first (email code, no password; the same account works in the app).
- **Seller profile.** Before the first piece: a seller name (`@sofia.archive`: 3 to 24 letters, numbers, dots or underscores; each name only once; names like *admin*, *official* or *ppoeesque* are kept), their country, and optionally a city and a line about them. Shoppers never see the email or full name. The profile can be changed later (*Edit profile* on Sell and Your items; *Seller profile* in the app's Profile).
- **Shoppers buy from PPOEESQUE.** A piece never shows who sells it: no seller name, photo or page, only the piece, its price, its description (*About this piece*) and where it ships from. In photo-search results member pieces show as *PPOEESQUE*. There are no public seller pages and no follows; old `#seller=` and `#following` links open the list (or Your items for the signed-in seller).
- **The seller's own profile.** Only the seller (and you, on the owner page) sees it: at the top of *Your items* (`?view=preloved#mine` on the website, Profile → *Your items* in the app) with their photo, name and `@name`, place, a line about them, *Usually ships in …*, *Selling since …*, and numbers for *For sale*, *Waiting*, *Sold* (in all) and *Want them*. The profile photo's address carries a hard-to-guess key (`GET /api/sellers/<name>/photo?v=&k=`), so nobody else can open it.
- **Profile photo, shown name, shipping time.** All optional, set in the seller profile, and only seen by the seller. The photo is cut to a square on the phone or computer before it's sent (at most about 150 KB). The owner page lists every seller photo with *Remove photo*, for anything that shouldn't be there.

1. **The seller lists a piece:** 1 to 5 photos, designer, what it is, kind, colour, for women or men, size, condition, price (€5 to €100,000), where it ships from (their own country to start with) and a description. They tick that the piece is theirs, authentic, and their own photos. The server refuses a piece from someone without a seller profile.
2. **You check it.** Nothing shows until you approve it. Open your private shops page (the `/shops/admin?key=…` link you use for shops and ratings) and go to **Items from members**: *Waiting* shows each new piece with its photos and the seller's name and place. Tap **Approve**, **Hide** or **Delete**. *Seller in Shopify* opens the seller's customer page.
3. **Shoppers find it** on the Pre-loved page, in the app, and in photo-search results when it matches a piece in their photo.
4. **"I want this".** Buying isn't open yet, because PPOEESQUE needs to be registered and have a payment provider that holds the money until the piece arrives. Until then shoppers tap *I want this*: it goes into their Favourites, and the seller sees how many people want their piece. Only the seller name is shown; nobody's email or full name.
5. **The seller manages their pieces** under *Your items*: change the price, mark as sold, delete. Sold pieces stay on the page as *Sold* for 14 days.

Limits, so one person can't flood the page: 20 pieces for sale or waiting per seller, 10 new pieces a day, and at most 300 waiting for your check at once. Photos are made small on the seller's phone before they are sent and kept by the server.

**The website page** is the theme section `ppq-preloved` (template `index.preloved`). Like the finder, it needs the same secret as the finder section: paste it in **Online Store → Themes → Customize → Pre-loved page → Secret**.

**Before buying opens:** register the business, choose a payment provider that can hold payments for a marketplace (for example Stripe Connect or Mangopay), and add seller terms (what may be sold, fees, returns, fakes) and a privacy note on member listings.

## What Claude costs, and the monthly cap
Only reading the shopper's photo uses Claude, about $0.02–0.05 a photo. Searching other shops is free.
The app adds up the real cost of every answer and pauses photo search just before
`CLAUDE_MONTHLY_BUDGET_USD` (set to 100 in `wrangler.jsonc`) is reached in a calendar month; shoppers
then see "Photo search is taking a break" and everything else keeps working. It starts again on the
1st. Anthropic's prepaid credit is a second cap: keep automatic top-up off and photo search also
pauses when the credit runs out. `/health` shows `"photoSearch": "on"` or `"paused for this month"`.

## Privacy
- The photo is sent to Anthropic to pick out the pieces. A crop of each piece is sent to the outside sources in use (Shopify Catalog, eBay, and SerpApi only if Google Lens is switched on, which keeps it for 10 minutes). Google Shopping gets only the piece's description, no picture. This server doesn't store photos.
- Results are kept for 10 minutes at most, as Shopify Catalog's rules ask. Product links are used exactly as the sources return them.
- The server stores only: the Shopify customer id, how many searches they used this month, the deals they saved, their ratings and review, and the pieces they asked for (Ask our shops). A request keeps a small picture of that one piece only when the shopper ticks the box; it is deleted when the request closes, and until then the shops in the pilot can see it.
- Taste learning, only for shoppers who switch it on: words about the pieces they search, save and open (kind of piece, colour, style, designer, new or pre-owned, who it is for, price) and what they set by hand. Deleted when they switch it off.
- Add a line about photo search and one about taste learning to your privacy policy.

## For a developer

```bash
npm install
npm run dev       # mock mode: no keys needed, fake Claude and sample listings
npm run dev:live  # fake Claude, but real listings and photos from Shopify Catalog (and eBay or Google Lens if their keys are set)
npm run cf:dev    # the Cloudflare version in Cloudflare's local runtime; settings come from .dev.vars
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
| `POST /api/detect` | `{image, width, height}` (JPEG, base64) → pieces with boxes, and a likely `designer` and `era` when recognised. Counts one search. |
| `POST /api/search` | `{item, label, designer, country, image, maxPrice}` (image = crop of the piece) → `{own, deals, more, blocked, links, dealsError}` for one piece. Each deal has a `group`: independent, original, sale or more. |
| `POST /api/saved` | `{action: add\|remove, deal\|id}` |
| `POST /api/app-token` | With a shop sign-in → a longer sign-in for the phone app |
| `POST /api/taste` | Taste learning. `{action: get\|on\|off\|reset}` → `{taste, options}`; `{action: set, mine: {designers, styles, colors, cond, who, budget}}`; `{action: open, deal, item}` (a listing the shopper opened); `{action: foryou, country}` → `{taste, pieces:[{designer, title, price, currency, condition, image, url, source, why}]}`. Nothing is stored while the switch is off. |
| `GET /api/trends` | The catalog page's trends and the categories to pick from: `{season, categories:[{key, title}], trends:[{key, title, text, sources, cats}]}`. No token. |
| `GET /api/trends/<key>?country=` | One trend's pieces, new first: `{key, country, currency, pieces:[{designer, title, price, currency, was, off, condition, preloved, image, url, source, site}]}`; `error: 'busy'` when the catalogue can't be reached. No token. |
| `POST /api/shops/check` | `{url}` → `{found, name, domain, products, currency, pieces}`: is there a Shopify shop at this address, and up to three of its pieces (title, price, photo, link). For the sign-up form; saves nothing. No token, 20 an hour per visitor. |
| `POST /api/shops/apply` | `{name, url, email, kind, listed}` → a shop asks to join the pilot; answers its id and dashboard key. No token. |
| `POST /api/shops/me`, `/api/shops/update` | `{id, key}` → the shop's dashboard; update takes `listed`, `kind` or `refresh`. No token. |
| `POST /api/requests` | `{action: add\|list\|close\|seen, ...}` → the shopper's requests with their offers. `add` takes `{label, details, likely, note, budget, country, image}` (image = an optional small JPEG of the piece). |
| `GET /api/requests/photo/<id>.<key>` | The picture of a requested piece, while the request is open. No token: the address is the key. |
| `POST /api/shops/requests`, `/api/shops/offer`, `/api/shops/withdraw` | `{id, key}` → open requests for a live shop; offer takes `{request, url, note}` (a product link in the shop's own shop), withdraw takes `{offer}`. No token. |
| `GET /api/embed/info?shop=`, `POST /api/embed/find` | For `public/embed.js` on a shop's own website: `{shop, image, width, height}` → pieces with the shop's closest products. Answers only to the shop's own web address. |

All settings are listed in `.env.example`.

### Files
- `src/app.js`: routes, plan limits, caching (one fetch handler for both hosts)
- `src/worker.js`, `wrangler.jsonc`: runs it on Cloudflare Workers, with storage in a Durable Object
- `src/server.js`: runs it on Node, and serves `public/`
- `src/setup.js`: picks photo reading and outside shops from the settings
- `src/store.js`: what's stored (search counts, saved deals, product tags), on either host's SQLite
- `src/vision.js`: Claude photo reading (structured output, refusal fallback)
- `src/shopcat.js`: Shopify Catalog photo search
- `src/ebay.js`: eBay token and image search
- `src/lens.js`: Google Lens through SerpApi, capped at the free plan
- `src/curate.js`: puts outside results in PPOEESQUE's order: designers first, fast fashion last
- `src/example.js` (made by a script from the photos in `public/example/`): the homepage's Example results: three free Unsplash street photos, shown from the shoulders down and read once by the photo reader, with their pieces. `GET /api/looks` lists the photos and pieces; `GET /api/example?look=<key>[&country=NL]` searches one photo's pieces, no sign-in and no Claude: Shopify stores live (kept 10 minutes), and Google Shopping kept `EXAMPLE_KEEP_DAYS` (7) and refreshed with at most `EXAMPLE_MONTHLY_SEARCHES` (30) of the monthly SerpApi searches, then the last kept listings are shown. Shopify results are kept 10 minutes per country
- `src/links.js`: search links to resale shops
- `src/fx.js`: rough exchange rates for sorting
- `src/catalog.js`: reads and tags shop products
- `src/match.js`: scores shop pieces against a detected piece
- `src/taste.js`: taste learning: what is learnt from searches, saves and opens, the "Your taste" card, the "For you" picks and the nudge to the order of search results
- `src/trends.js`, `src/edit.js`: Trending now, the catalog page: the season's trends with their searches, and the rules for which listings may be shown
- `src/shops.js`, `src/shopstore.js`, `public/embed.js`: PPOEESQUE for sellers: sign-up, the owner's shops page, reading and tagging each shop's products, and the finder on a shop's own website
- `src/requests.js`, `src/reqstore.js`: Ask our shops: shoppers' requests for pieces, shops' offers and the owner's answers
- `src/token.js`, `src/db.js` (SQLite file on Node), `src/config.js`, `src/mock.js`
- `public/widget.js`, `public/widget.css`: the finder shown on the page
- `theme/`: the Shopify section and page template
