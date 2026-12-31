# ghawi.app

The personal site of **Ahmed Ghawi** — software engineer and IT systems specialist,
builder of [GH Store](https://gh-store.me).

Next.js 16 (App Router) · React 19 · TypeScript · plain CSS on GH Store's design tokens ·
Cloudflare Workers via OpenNext · D1 for the inbox, the editable content and the stats.

Every word, link, price and CV line is edited in the admin (**Admin → Site**, and the
**CV builder** at `cv.ghawi.app/edit`) and live within 30 seconds, no deploy.

## Synced with GH Store

ghawi.app is built on **GH Store's own design system**, not a lookalike:

- **Tokens.** `src/lib/ghstore-ui.ts` is a verbatim copy of GH Store's
  `packages/ui/src/index.ts` — the four presets (Calm, Energetic, Minimal, Warm),
  each in light and dark, the status colours and the "GH." logo geometry. Refresh it
  with `pnpm sync:design` (from GitHub) or `pnpm sync:design ../GHSTORE-RE/ghstore`
  (from a local checkout), then review the diff. Never edit it here.
- **Components.** `src/styles/base.css` mirrors the store's building blocks — `.btn`,
  `.seg`, `.card`, `.badge`, `.num` and the self-drawing logo — for the admin, boti and
  the CV builder. The public pages keep the store's colours and fonts but have their own
  layout in `src/styles/site.css`: one screen-sized panel per project, and
  icon cards. Colour is 60/30/10 from the store's theme on every public page: the page
  itself, its tint (`--tile`) and the accent for what you press. No product colours,
  glows or gradients.
- **Motion.** `src/components/site/motion.tsx` runs everything that moves on scroll on
  the home page; without scripts, or with reduced motion on, the page shows finished.
- **Replacing a project's screens.** Optimised images are cached for a week, so put new
  pictures in a new folder and point `src/lib/media.ts` at it.
- **The live look.** At build time `next.config.ts` reads
  `https://gh-store.me/api/config` and renders the site in whichever preset and
  default mode the store's owner last picked in GH Store's admin. If the store can't
  be reached the build falls back to Energetic, so it never fails over the look.
- **Staying in sync.** The deploy workflow runs every six hours, compares the store's
  look with the deployed page and redeploys only when they differ. "Run workflow" in
  GitHub Actions syncs immediately.
- **Real screenshots.** `public/media/store/` holds retina captures of gh-store.me —
  desktop and phone, Arabic and English, light and dark. The page shows the store in
  its own language and mode. Retake them when the store changes visibly.
- **Showing it off.** The footer has a preset picker that re-themes the whole
  page for the visit (Admin → Site → Basics can hide it). `?preset=calm|energetic|minimal|warm` and `?mode=light|dark`
  preview a look from any URL. The favicon, home-screen icon and link-preview card are
  generated from the same tokens.

Fonts are self-hosted with `next/font` (Rubik, Readex Pro, Alexandria, Tajawal,
El Messiri, JetBrains Mono — every family carries Arabic). Only the live preset's face
is preloaded; the others cost nothing until a preset uses them.

## Themes, and choosing one from the admin

The page can wear six themes: GH Store's four presets (Calm, Energetic, Minimal,
Warm) and two classic ghawi.app themes rebuilt in the same token format
(`src/lib/classic-themes.ts`):

- **Nocturne** — near-black with a lime accent.
- **Ember** — forge-warm black with a copper accent.

Both classics open dark and have a light half (AA-checked), use Space Grotesk and
Inter with IBM Plex Sans Arabic for Arabic, and respect reduced motion.

**Admin → Theme** picks the live theme: *Follow GH Store* (the default) or any of the
six. The choice is stored in D1 (`site_settings.site_theme`) and applied **at the
edge**: `worker.ts` wraps OpenNext's Worker and, for `/en`, `/ar` and the case
studies, rewrites the `<html>` theme attributes with `HTMLRewriter` as the page
streams through. A change is live within 30 seconds (per-isolate cache), with no
deploy. Visitors still choose light or dark themselves.

`next dev` runs without the wrapper, so locally the page shows GH Store's preset;
use `?preset=nocturne` (or `pnpm run preview`) to see a pinned theme.

## Routes

| Route | Rendering | Purpose |
| --- | --- | --- |
| `/` | Dynamic redirect | → `/ar` or `/en`: the visitor's earlier choice (`lang` cookie), else `Accept-Language`, else English |
| `/en`, `/ar` | Dynamic, edge-cached | The site, from the content in D1. Correct `<html lang dir>` from the `[lang]` root layout; Arabic is fully right-to-left |
| `/en/work/<slug>`, `/ar/work/<slug>` | Dynamic, edge-cached | Case studies: `gh-store`, `store-bot`, `stori`, `storefront`, `gh-cash` |
| `cv.ghawi.app` (`/`, `/ar`) | Dynamic, edge-cached | The CV, black on white (`/resume/[lang]`, own root layout) |
| `cv.ghawi.app/edit` | Dynamic | The CV builder: sign in, edit with a live preview, print to PDF (`/resume/edit`) |
| `cv.ghawi.app/ahmed-ghawi-cv(-ar).pdf` | Dynamic | The CV as PDF: the one uploaded in the builder, else `public/media/cv` (`/cv/[file]`) |
| `/admin` | Dynamic | Inbox, site content, stats and theme (`?tab=site\|stats\|theme` opens one); the top bar links to the GH-Cash admin; `noindex` (own root layout) |
| `/admin/other` | Dynamic | Admin → Other: every invitation and the accounts they belong to, as in the dashboard |
| `invite.ghawi.app/dashboard` (`/admin/dashboard`) | Dynamic | One sign-in: a person gets their own invitation's editor, the admin gets every invitation and account |
| `boti.ghawi.app` (`/boti`) | Dynamic | boti, the Plus Store X client panel: sign in, then clients, ship, new client, API library; `noindex` (own root layout) |
| `/api/boti/*` | Dynamic | boti's API (admin session): clients, ship, runs, wizard, adapters |
| `trade.ghawi.app` (`/trade`) | Dynamic | GH Trader, the owner's trading bot: sign in, then its live state, results and practice. The bot runs on the home server and sends its data to `/api/trade/push`; the app's own files are private, in D1 (`trade:ui`) |
| `/api/contact` | Dynamic | Contact form endpoint |
| `/api/track` | Dynamic | The page's visit and click counter (no cookies) |
| `/api/admin/*` | Dynamic | Sign-in, sign-out, messages, site content, files, stats, theme, invitation |
| `/favicon.svg`, `/apple-touch-icon.png` | Static | Generated at build from the synced tokens |
| `/share/*.jpg` | Static | Link previews, 1200×630: one per language, one for `/social`, one per case study and language. Pictures of the pages, so retake them when the title or look changes, under a new name: chat apps keep an old picture by its address |
| `/sitemap.xml`, `/robots.txt` | Static | |
| `/film/*`, `/atlas/*` | 308 | Old experiments, redirected to `/en` / `/ar` |

## Editing content

**Admin → Site** edits everything on the page, English and Arabic side by side:
the hero, every section, prices, process steps, testimonials, case studies, menus,
search titles, and under **Basics** the contact details, GH Store links, availability
(the badge's colour), where the hero's chat button goes, and the order and visibility
of the sections. **Admin → Stats** shows visits, clicks (Telegram, WhatsApp, the
store bot, the CV…), messages, referrers and countries — counted by the site itself,
no cookies, the admin's own visits left out.

The edits are one JSON document in D1 (`site_settings.site_content`) laid over the
defaults in **`src/lib/content.ts`** — both languages side by side, plus the shape of
everything editable. `sanitizeContent` (`src/lib/site-content.ts`) reshapes every save
to that shape, so a field the code adds later simply appears with its default, and the
page never sees junk. Components hold no copy.

Pages render per request from that document; `worker.ts` keeps the rendered HTML in
the edge cache under the deploy's id (`CF_VERSION_METADATA`) and the content's save
time, so visitors get a cached page and a save or a deploy starts fresh. A signed-in
admin always sees a fresh render.

### The CV

`cv.ghawi.app` is the CV, `cv.ghawi.app/edit` its builder (the admin account; sign in
once per subdomain). Saving there writes the same content document. **Print / PDF**
prints the preview; upload that PDF in the builder and "Download PDF" serves it — the
builder flags a PDF older than the last save. Without an upload, the PDFs in
`public/media/cv/` are served. Under `next dev`, `http://cv.localhost:3000` and `/edit`
work the same, and the site links to `/resume/en` instead.

Arabic strings that contain `C#` carry a `‎` after it so the `#` stays beside its
letter in right-to-left text.

## Commands

```bash
pnpm dev            # next dev; Cloudflare bindings simulated locally
pnpm build          # next build
pnpm lint
pnpm typecheck      # needs worker-configuration.d.ts: run `pnpm cf-typegen` once
pnpm sync:design    # pull GH Store's tokens
pnpm test           # vitest: boti's crypto, JSON paths, spec validator, wrangler.jsonc editor

pnpm run preview    # build the Worker and run it in workerd (closest to production)
pnpm run deploy     # build and deploy to Cloudflare
pnpm cf-typegen     # regenerate binding types after editing wrangler.jsonc
```

Use `pnpm run deploy`, not `pnpm deploy` — the latter is pnpm's own built-in command.

Preview another look locally: `GHSTORE_PRESET=warm GHSTORE_MODE=dark pnpm dev`.

Pushing to `main` deploys through `.github/workflows/deploy.yml` (lint → binding types →
typecheck → build → deploy), using the `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` repository secrets.

## Contact form

`POST /api/contact` → **D1** (source of truth) → **Cloudflare Email** (notification).

- Validation runs in the browser for quick feedback and again on the server, which
  has the final word.
- **Turnstile** in "interaction-only" mode: invisible unless Cloudflare needs the
  visitor to act. Its script loads only when the form comes near the screen; a submit
  waits for the token, and fails fast if the widget errors or is blocked.
- **Honeypot** field: filled means a bot; it gets a success-shaped answer and is dropped.
- **Rate limit**: 5 messages per IP per hour, counted in D1. A limiter error never loses
  a message.
- **D1 first**: if the email fails, the row is still saved with `notified = 0`, and
  the inbox shows it under *Email undelivered*.

Read submissions from the terminal:

```bash
pnpm exec wrangler d1 execute ghawi-app-contacts --remote \
  --command "SELECT id, created_at, name, email, topic, notified FROM contact_messages ORDER BY id DESC LIMIT 20"
```

## Admin inbox

`https://ghawi.app/admin` — every contact message, with filters (Inbox, Archived,
All), search, reply by email, archive and delete.

| Name | Where | Notes |
| --- | --- | --- |
| `ADMIN_USERNAME` | `wrangler.jsonc` → `vars` | not a secret |
| `ADMIN_PASSWORD_HASH` | Workers Secret | PBKDF2-SHA256, 100,000 iterations |
| `ADMIN_SESSION_SECRET` | Workers Secret | HMAC key for the session cookie |

Rotate the password with `node scripts/hash-password.mjs "new-password"` and store the
printed line with `pnpm exec wrangler secret put ADMIN_PASSWORD_HASH`.

- The KDF always runs, so a wrong username and a wrong password take the same time.
- Sessions are stateless signed cookies: 8 hours, `HttpOnly`, `Secure`, `SameSite=Strict`.
- 8 failed attempts per IP lock sign-in for 15 minutes. The window slides: a failure
  after a quiet spell starts counting again. If the throttle can't be read, sign-in
  fails closed.

Workers' Web Crypto rejects PBKDF2 above 100,000 iterations; the stored hash records
its own count, so raising it later won't invalidate existing credentials.

## Invitations · invite.ghawi.app

Arabic, right-to-left invitations (wedding, engagement, any couple's party), served by
the same Worker. Each has its own texts, look, logo, song, guests, replies and photos,
under an id that is also its address:

| Address | Shows |
| --- | --- |
| `invite.ghawi.app` | the general invitation: a neutral sample, and what a new one starts as a copy of |
| `sero.ghawi.app` | an invitation with a subdomain of its own |
| `invite.ghawi.app/p/<id>` | any other invitation; live as soon as it is made, nothing to deploy |
| `<address>/haifa-k7m2qx9wbe` | one guest's own link |
| `invite.ghawi.app/dashboard` | where all of them are edited; `<address>/edit` leads there |

**Give one to somebody.** In the dashboard, as the admin: «الحسابات» → «حساب جديد» with
their name, user name and password, and an invitation (a new one at `/p/<user name>`, or
one nobody has). Then send them what the card shows. They edit that invitation and reach
nothing else; the admin changes the password, pauses or deletes the account there too.

**Give it a subdomain.** Add its id to `src/lib/invite-domains.ts` and the domain to
`routes` in `wrangler.jsonc` (a test checks they match), then deploy; Cloudflare makes
the DNS record. Under `next dev`, `http://sero.localhost:3000` and
`http://invite.localhost:3000/dashboard` behave the same.

**Run your own copy.** Fork, set your domain in `invite-domains.ts` and `wrangler.jsonc`,
and apply the migrations: a new database starts with the neutral sample. No names are in
the code, only in migrations 0004 and 0011, which carry the first wedding's text and
leave a new database alone.

- **Every phrase is data.** `src/lib/invite-texts.ts` is the table of the page's fixed
  phrases (default, label, place); the page reads `config.texts` and the editor draws its
  fields from the table, so a phrase added there is editable at once. A blank one hides
  its line; buttons go back to their default.
- **Tokens.** Any phrase may hold `{المناسبة}`, `{اسم العريس}`, `{اسم العروس}`,
  `{والد العريس}`… (`TOKENS` in `invite.ts`), filled from the invitation's details: change
  the occasion once and every phrase follows. The editor adds them with a tap and reads the
  phrase back with the real names in it. The older English ones (`{groomFather}`) still work.
  Inside the sentences, names wear the names' own font.
- **The page** (`src/components/invite/`): a welcome screen (~3.6 s, a tap skips it), a
  sealed envelope that opens on a tap, swipe, scroll or key, then the couple in a square
  frame, the sentence, the date (with the Hijri date) and a countdown, one or two places,
  photos, notes, the reply card, contacts and a farewell. Each part can be switched off; a
  place that is off or empty leaves the page. Light by default, dark on request. Six
  themes, an ornament colour apart from the theme, six font pairings, and a font for names
  and headings apart from the text's. Once open, a tap that isn't on a control brings the
  next section up.
- **The logo** is a PNG, JPG, WEBP or SVG; the editor's browser removes a flat background
  and trims the margins. By default only its shape is used, in the theme's colour (a CSS
  mask), so it follows light, dark and the wax seal. Without one, two interlocked rings.
- **Backgrounds** (`src/lib/invite-looks.ts`, `backdrop.tsx`, editor → «الخلفيات والفيديو»):
  each section may have a look of its own (theme, light or dark, a background, its words on
  a card), and the whole page one behind everything. A background is the theme's colour, a
  ready-made one (`public/backdrops`: silk, marble, six short silent films) or an uploaded
  picture or video. A section's look sets the theme's colours again on that element
  (`.look` in `invite.css`). The page never waits for a video (`film.ts`): its still
  fades in first and breathes, the video is fetched whole, one at a time and after the page
  itself, and takes over when it has arrived. It stops out of sight, and is left out with
  data saving or reduced motion. Uploads go
  to R2 (`media/<id>/`) and can't be deleted while an invitation shows them.
- **Drawings, own colours, order** (`src/lib/invite-style.ts`, `drawings.tsx`, editor →
  «الأشكال والزخارف»): the drawing over the closing blessing, the frame round the names, the
  verse's frame, the mark between lines and between the names, and the names' size. Two
  colours can replace the theme's; each is made readable on light and on dark, and the link
  picture, the tab icon and the QR cards follow it. The sections between the first card and
  the farewell go in any order. To add a drawing: its key and label in `invite-style.ts`,
  its shape in `DRAWN`.
- **The opening** is the envelope, or a film (`film-opening.tsx`): its first frame behind the
  names until the guest taps, then the film full screen, up to 12 s, then the page. Where the
  film hasn't arrived by the tap, its still comes closer for a moment and the page opens.
- **The link preview** (`/invite/<id>/og.png`) is drawn from the logo on the theme's
  colour, or is a picture the owner uploads. Its `?v=` changes with either. Drawing one costs
  half a second of Worker time, so each is drawn once and kept in R2 (`og/<id>/`).
- **Guests never wait for Next.js.** Cloudflare's free plan allows a request 10 ms of work
  and drawing a page takes about 25, so `worker.ts` answers guests itself
  (`src/lib/invite-edge.ts`). Each page is drawn once, kept in R2 (`pages/<id>/`) and the
  edge cache, and stamped with the deploy, the last save, the photos and whether the day is
  over: change any of them and the next visit draws it again. One copy serves every guest
  invited to the same place; the guest's name, link and reply are put in as it goes out
  (`src/lib/invite-template.ts`). A guest with a note or a theme of their own has their own
  copy. Replies, opens, the logo, song, photos, calendar file and link picture are answered
  there too, by the same functions the routes call under `next dev`
  (`src/lib/invite-public.ts`). If a drawing fails, guests see the page from before the
  edit, or a line that tries again by itself.
- **The song** tries to play at once. Browsers refuse sound before a guest's touch, so it
  starts with the first one: the tap or swipe that opens the envelope at the latest. A
  small button turns it off.
- **Afterwards**: on "auto" the invitation ends by itself once the day is over (midnight,
  venue time) and every link shows a thank-you page in the same theme, with the photos.
  It can also be kept live or ended now.
- **Photos** appear on the invitation, the thank-you page, or both (`placement`). The
  browser resizes each (2000 px and a 640 px thumbnail); files go to R2 (`INVITE_PHOTOS`),
  rows to `invite_photos`, up to 300 per invitation. Each has an audience, everyone or one
  place's guests, checked on every request.
- **The live preview** in the editor is the page itself in a frame
  (`?preview=1&live=1`, `components/invite/live.tsx`), fed the unsaved settings with
  `postMessage`; only whoever may edit the invitation gets it.
- **Accounts** (`src/lib/invite-accounts.ts`, `invite_accounts`): only a password's PBKDF2
  hash is kept, and one without a password can't be used. Sessions last 30 days, are signed
  with a key of their own (never valid for the admin), and end when the password changes or
  the account is paused. The dashboard's form also takes the site's admin user name and
  password, for the same 8-hour session as `/admin`. Eight wrong tries from one IP, or
  thirty at one user name, wait 15 minutes.
- **The credit** under the general invitation («تصميم وبرمجة ghawi.app») is a phrase like
  the others (`credit`), shown there only.
- **Guests' links** are unique across all invitations. One opened at the wrong address
  redirects to its own, so links survive an invitation moving.
- **Reduced motion** keeps the fades and the tap-to-open envelope and drops travel and
  loops.
- Opens are counted by a beacon the page sends (once per browser session), so WhatsApp's
  link-preview fetch and `?preview=1` visits don't count. A general link takes replies with
  a name, capped at 8 per IP per hour.

## Database

D1 database `ghawi-app-contacts`, migrations in `migrations/` (append-only; apply with
`pnpm exec wrangler d1 migrations apply ghawi-app-contacts --remote`; the deploy workflow
does it too, before every deploy, and needs D1 → Edit on its API token).

- `contact_messages` — the inbox (with the visitor's `budget` range since 0007).
- `admin_login_attempts` — the sign-in throttle.
- `site_settings` — `site_theme` (the landing theme) and `site_content` (every word
  on the site and the CV, as JSON), both read by `worker.ts`. Older keys from the
  previous settings page are unused.
- `site_files` — the CV PDFs uploaded in the builder (`cv-en`, `cv-ar`).
- `site_events` — Admin → Stats: per-day counts of views, clicks, messages, referrers
  and countries. Nothing per person.
- `invites` (one row per invitation), `invite_data` (its config, logo, link picture and
  song), `invite_guests`, `invite_rsvps`, `invite_photos` — the invitations (photo and song
  files live in R2). `invite_settings` is what they ran on before 0010, unused.
- `boti_clients`, `boti_adapters`, `boti_events` — boti: what GitHub doesn't know about
  each client (domain, bot, Supabase ref), the API library's
  specs, and the activity log (since 0008).

Timestamps are stored as `strftime('%Y-%m-%dT%H:%M:%fZ')`. Compare them against
`new Date().toISOString()` (see `minutesAgo` in `src/lib/request.ts`), never a
space-separated date, or the string comparison stops being a time comparison.

## Cloudflare

`wrangler.jsonc` is the source of truth for the Worker `ghawi-app`. Its `main` is
`worker.ts`, which wraps the generated `.open-next/worker.js`. Also: `nodejs_compat`,
static assets, the R2 incremental cache, D1 (`CONTACT_DB`), email (`EMAIL`), the image
binding, `CF_VERSION_METADATA` (the deploy's id, for the edge cache), the
`ghawi.app`, `www.ghawi.app`, `invite.ghawi.app`, `sero.ghawi.app`, `cv.ghawi.app` and `boti.ghawi.app` custom domains,
and the non-secret vars.
`public/_headers` sets long-lived caching for hashed assets and a week for `/media`.

`node-linker: hoisted` in `pnpm-workspace.yaml` is required: OpenNext copies
`node_modules` into its output, and pnpm's symlinked layout is unreadable there on
Windows.

If a build ever serves unstyled pages, `rm -rf .next .open-next` and rebuild — a stale
build directory is the usual culprit on Windows.

## boti · boti.ghawi.app

The coder's control panel for the **Plus Store X** client bots. The product repo
(`BOTI_REPO`, `GH-ZX/boti`) has one branch per client, `client/<name>`, listed
in `.github/clients.json`. Its *Sync client repo* Action mirrors a client branch to the
client's own repo on every push, and the client's Cloudflare deploys it. boti drives that
flow from a browser. Sign in with the ghawi.app admin account (each host keeps its own
session cookie, like `cv.ghawi.app/edit`).

| Tab | What it does |
| --- | --- |
| **Clients** | Every client in `clients.json` with the details boti keeps (domain, bot, Supabase ref, notes): site up or down (`https://<domain>/health`), updates behind `main` (compare API), the last sync run, links to the store, panel and bot. **Activity** lists the latest boti actions. |
| **Ship** | Pick clients (or "the ones behind"), then merge `main` into each `client/<name>`. Every merge starts that client's sync; the page follows the runs live. A conflict links to the compare page: resolve it locally. |
| **New client** | Name, client repo, Supabase URL/ref, Worker name, domain, bot. Steps, each retryable: **Deploy key** (Ed25519 pair made in the Worker; the private key goes straight into the repo secret `DEPLOY_KEY_<NAME>`, only the public key comes back), **Register** (adds the entry to `clients.json` on `main`), **Client branch** (`client/<name>` from `main`, with `"name"` and `vars.SUPABASE_URL` set in `wrangler.jsonc`, comments kept), **Keys** (`ENCRYPTION_KEY`, `TELEGRAM_WEBHOOK_SECRET` — shown once, nothing stored). Then a printable checklist for the owner, and **Run first sync** for when they have added the deploy key. |
| **API library** | Provider and payment APIs as JSON specs (format below): edit with live validation, enable/disable; the version goes up on every save. **Copy JSON** copies a spec to paste into a client's panel by hand. **Try it** runs one endpoint from the server with a token typed in the form (never stored) and shows the request, the mapped result and the raw reply. |

Setup, once:

1. `pnpm exec wrangler d1 migrations apply ghawi-app-contacts --remote` (adds 0008).
2. A fine-grained GitHub token for `GH-ZX/boti` only, with **Contents: read and
   write**, **Actions: read and write**, **Secrets: read and write** and **Metadata: read**:
   `pnpm exec wrangler secret put GITHUB_TOKEN`. `BOTI_REPO` is a var in `wrangler.jsonc`.
3. Deploy (push to `main`). The `boti.ghawi.app` custom domain is in `wrangler.jsonc`'s routes.

Locally, `boti.localhost:3000` (or `localhost:3000/boti`) works under `pnpm dev`, with
`GITHUB_TOKEN` and `BOTI_REPO` in `.dev.vars`.

boti is private to the coder: client bots never contact it, and nothing about boti goes
into a client's project. A spec reaches a client only when you copy its JSON and paste it
into that client's panel (Providers → Custom API, or Settings → Payments → Custom
payment methods).

### Adapter spec

One JSON object per API. `src/lib/boti/spec.ts` holds the types and the validator, and
`src/lib/boti/examples.ts` the two examples below. The bot implements the same format.

**Common fields**

- `kind`: `"provider"` or `"payment"`; `id`: a slug; `name`; `version`: a whole number
  (boti bumps it on every save).
- `base_url`: the default `https://` base; a client may override it in their panel.
- `auth`: `{"type":"header","name":"Authorization","format":"Bearer {token}"}`,
  `{"type":"query","name":"api_key"}` or `{"type":"none"}`.
- **Templates:** `"{var}"` in `path`, `query` values, `body` strings and the auth
  `format`. A body value that is exactly `"{var}"` keeps the variable's type (numbers stay numbers).
- **JSON paths** (a subset): `$` is the whole body, then `.field` and `[index]` steps:
  `$.data.items[0].code`. `list` is the path of the array to iterate; `map` values are
  paths relative to each list item, or to the body when there is no `list`.
- **Endpoint:** `{"method","path","query"?,"body"?,"list"?,"map"}`.

**Provider**

- `endpoints.balance` (map `amount`, `currency`?).
- `endpoints.products` (needs `list`; map `id`, `name`, `price`, and optionally `stock`,
  `description`, `image`, `min_qty`, `max_qty`).
- `endpoints.order` (vars `product_id`, `quantity`, `reference`, plus each `requires`
  field the customer typed, like `{email}`; map `order_id`, `status`, `items`? — an
  array of strings or one string).
- `endpoints.status` (var `order_id`; map `status`, `items`?).
- `status_map`: `{"delivered":[…],"pending":[…],"failed":[…]}` — the API's status
  values in each group.
- Optional: `price_currency` (`"USD"`) and `requires`: `[{"key","label_en","label_ar"}]`.

**Payment**

- `create` (vars `amount`, `currency`, `reference`, `webhook_url`, `return_url`; map
  `id`, and optionally `pay_url`, `address`, `pay_amount`, `pay_currency`, `expires_at`).
- `status` (var `id`; map `status`, `paid_amount`?).
- `status_map`: `{"paid","pending","expired","failed"}`.
- `webhook`? — `{"signature":{"type":"hmac-sha256"|"hmac-sha512"|"none","header","encoding":"hex"|"base64"},"map":{"id","status"}}`.

Example provider (a typical "products / order / order status" store API):

```json
{
  "kind": "provider", "id": "example-store", "name": "Example Store API", "version": 1,
  "base_url": "https://api.example-store.com/v1",
  "auth": { "type": "header", "name": "Authorization", "format": "Bearer {token}" },
  "endpoints": {
    "balance":  { "method": "GET", "path": "/me/balance", "map": { "amount": "$.data.balance", "currency": "$.data.currency" } },
    "products": { "method": "GET", "path": "/products", "query": { "page_size": "200" }, "list": "$.data",
                  "map": { "id": "$.id", "name": "$.title", "price": "$.price", "stock": "$.stock",
                           "description": "$.description", "image": "$.image_url", "min_qty": "$.min", "max_qty": "$.max" } },
    "order":    { "method": "POST", "path": "/orders",
                  "body": { "product_id": "{product_id}", "quantity": "{quantity}", "reference": "{reference}", "email": "{email}" },
                  "map": { "order_id": "$.data.id", "status": "$.data.status", "items": "$.data.items" } },
    "status":   { "method": "GET", "path": "/orders/{order_id}", "map": { "status": "$.data.status", "items": "$.data.items" } }
  },
  "status_map": { "delivered": ["completed", "delivered"], "pending": ["pending", "processing"], "failed": ["failed", "cancelled", "refunded"] },
  "price_currency": "USD",
  "requires": [{ "key": "email", "label_en": "Account email", "label_ar": "بريد الحساب" }]
}
```

Example payment (crypto invoices):

```json
{
  "kind": "payment", "id": "example-pay", "name": "Example Crypto Invoices", "version": 1,
  "base_url": "https://api.example-pay.com",
  "auth": { "type": "header", "name": "X-Api-Key", "format": "{token}" },
  "create": { "method": "POST", "path": "/v1/invoices",
              "body": { "amount": "{amount}", "currency": "{currency}", "order_id": "{reference}",
                        "callback_url": "{webhook_url}", "success_url": "{return_url}" },
              "map": { "id": "$.result.uuid", "pay_url": "$.result.url", "address": "$.result.address",
                       "pay_amount": "$.result.payer_amount", "pay_currency": "$.result.payer_currency", "expires_at": "$.result.expired_at" } },
  "status": { "method": "GET", "path": "/v1/invoices/{id}", "map": { "status": "$.result.status", "paid_amount": "$.result.paid_amount" } },
  "status_map": { "paid": ["paid", "paid_over"], "pending": ["check", "process", "confirm_check"],
                  "expired": ["cancel", "expired"], "failed": ["fail", "system_fail", "wrong_amount"] },
  "webhook": { "signature": { "type": "hmac-sha256", "header": "X-Signature", "encoding": "hex" }, "map": { "id": "$.uuid", "status": "$.status" } }
}
```
