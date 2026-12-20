# Database rotation & resource runbook — 2026-12-20

## Why rotation is routine here

- This Neon account **cannot change the suspend interval** (`HTTP 412:
  modifying the suspend interval is not permitted on this account`).
  Every free project's compute therefore runs 24/7 at 0.25 CU ≈
  **6 CU-hours/day**, exhausting the ~100 CU-hour monthly quota in
  ~17 days. `fabrything-backupdb` died exactly this way (110 CU-hr by
  19 Dec → connections rejected → site-wide API 500s).
- On-demand options if rotation becomes untenable: Neon Launch (~$19/mo)
  or move the backend to a VPS. Both were declined for now ($0 budget).

## Current production state (2026-12-20)

| Piece | Value |
| --- | --- |
| Live DB project | `fabrything-prod` (`long-art-69533785`, ap-southeast-1, PG 18) |
| Live endpoint host | `ep-mute-river-biag48bp-pooler.c-5.ap-southeast-1.aws.neon.tech` |
| Dataset live | Crimson snapshot @ 2026-11-29 + interim writes from 2026-12-20 |
| Preserved Dec data | Snapshot `snap-lucky-rain-bi69fcx5` of `fabrything-backupdb` (manual, no expiry shown) + the locked project itself until quota reset **2027-01-01** |
| Quota cadence | Resets monthly (1st). Current project burns from 20 Dec → reset 1 Jan gives a fresh ~100 CU-hr; expect exhaustion again **~2027-01-17** → rotate before ~15 Jan |
| Django DB vars (source of truth) | Discrete `DATABASE_HOST/USER/PASSWORD/NAME` on Vercel project `fabrythingapi`. Marketplace `DATABASE_URL`/`POSTGRES_*` vars are **not read by Django** (see `config/settings/base.py`) — stale ones point at the dead DB; ignore them |
| Preview env | Still points at the locked `backupdb` (preview API DB calls 500) — switch it the same way when convenient |

## Rotation procedure (also scripted: `backend/scripts/db_switch.py`)

1. **Snapshot first** (Neon console/API `create_snapshot`) on the source
   project — storage-level, works even when compute quota is exhausted.
2. Create a new free Neon project (same region `aws-ap-southeast-1`,
   PG 18, `store_passwords: true` so connection strings are retrievable).
   Do not try to set `suspend_timeout_seconds` — the account rejects it.
3. Write source/target env files (discrete vars only) **outside the repo**.
4. `db_switch.py dump --env-file source.env --out dump.json`
   (excludes contenttypes/permissions — including them breaks loaddata).
5. `db_switch.py load --env-file target.env --dump dump.json --confirm-target-host <exact host>`
   (migrate → flush → loaddata → sequence reset).
   ⚠️ Run this from the **committed tree production runs**: the working
   tree may carry uncommitted migrations (e.g. invoice-font columns)
   that would also be applied to the target.
6. `db_switch.py verify --source-env source.env --target-env target.env`
   — core table counts must match before switching.
7. Switch Vercel production env (`db_switch.py print-env-commands`),
   then **redeploy `fabrythingapi` from a clean tree** — the production
   build runs `scripts/vercel_release.sh` → `migrate --noinput`.
   Deploy from repo root with the project linked to `fabrythingapi`
   (rootDirectory=`backend`); deploying from `backend/` directly
   targets the wrong project. Scripts must be LF (`backend/.gitattributes`).
8. Verify: `/api/store/products/` 200, homepage 200, then check
   `X-Vercel-Cache` on second hits.
9. Delete dump/env files (they contain the full DB incl. password hashes).

Rollback: point the four `DATABASE_*` vars back at the previous project
and redeploy. Keep the old project until the new one is proven (do not
delete `fabrything-backupdb` until the December merge below is done).

## 2027-01-01 December-data merge (one-off)

1. `backupdb` quota resets → it connects again. Snapshot already exists
   (`snap-lucky-rain-bi69fcx5`, 2026-12-20 state).
2. Export from it the rows created 2026-11-30 → 12-19 that live DB lacks:
   products, orders (+items), users, NobleSeek articles, reviews.
3. Export interim rows (2026-12-20 → merge day) from `fabrything-prod`
   the same tables; merge by primary key into a staging copy, resolve
   ID collisions by remapping, then verify counts.
4. Run `manage.py clean_product_descriptions` on the merged DB
   (source-promo cleaner; also migration 0022).
5. Switch production env to the merged DB, redeploy, verify.

## Resource management already in place

- **Edge caching:** public GETs (config, categories, products, product
  detail, homepage, banners, amazon-picks) send
  `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=600`
  via `PublicCacheMixin` (`core/helpers.py`) and must keep
  `authentication_classes = []` (session auth adds `Vary: Cookie`,
  which shared caches refuse to store). Verified: homepage/categories
  ~50s origin → ~0.5s on HIT. Price/stock can be ≤5 min stale.
- **Static assets:** `/static/*` immutable 1y (frontend `vercel.json`);
  product images served from `media.fabrything.com` (R2), not Vercel.
- **Remaining known costs:** cold origin hits for homepage/categories are
  still ~50s in-region (~12s local) — query/connection profiling is the
  next optimization, currently masked by the 300s edge cache. Chat polls
  every 4s while open (45s idle, logged-in only); analytics beacon fires
  per pageview by design. GA shows only ~115 views/day while Vercel
  counted ~750k CDN requests/month → most remaining volume is likely
  bots/crawlers; check Vercel Usage by path and consider Cloudflare
  bot rules on `www`.
- Check Neon console CU usage every ~10 days; calendar the next rotation
  before quota exhaustion, not after (exhausted = site down).

## Description & card rules (2026-12-20)

- `catalog/description_cleaning.py` strips supplier promo (PotakaIT /
  CanvasIT / Arogga), rewrites remaining mentions to Fabrything, and
  reflows scrape-wrapped lines into paragraphs. Enforced in
  `Products.save()`, `services_import` (incl. SEO description), data
  migration `0022`, and `clean_product_descriptions` command.
  Live DB was cleaned 2026-12-20 (1,010 products; second run = 0 changes).
- Product detail renders paragraphs justified (`descriptionParagraphs`
  in `ProductDetail.js`); legacy single-newline copy is normalised there too.
- Product cards no longer show brand/category; title reserves 2 lines,
  rating slot is fixed-height, image tile is 4/5 with tighter padding.
