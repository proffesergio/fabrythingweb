# Backup deployment on new Vercel team — 2026-12-27

- Original team `fabrything` **paused Dec 27 for Edge Requests/CPU** (Fluid Active CPU 4h/4h, CDN Requests 1M/1M; unpauses **2027-01-26**). Both projects (`fabrythingweb`, `fabrythingapi`) are frozen at the Dec 24 deployment there.
- Backup deployment created in the owner’s new team `fabrything-s-projects` (CLI authorized as `amarkothinfo-1268`): projects `fabrythingapi` (rootDirectory `backend`, production alias `fabrythingapi-three.vercel.app`) and `fabrythingweb` (rootDirectory `frontend`, production alias `fabrythingweb-livid.vercel.app`), deployed via CLI from committed tree `fbefe81` (frontend rewrites + store-document fetch now target the backup API; `FABRYTHING_API_ORIGIN` env overrides the fetch base). Not git-connected (new account has no GitHub login connection yet) — redeploy manually with `vercel --prod` from `backend/` resp. `frontend/` after linking.
- Same production Neon DB (`fabrything-prod`) via discrete `DATABASE_*` env copied programmatically from EchoLink’s rotated connector secret; journal bridge secret/workspace/page ids copied from EchoLink’s `fabrything_blog` connector (signed probe verified OK against the backup API). `SECRET_KEY` was regenerated for the backup (sessions on backup reset; owner may paste the old value in the new team’s API env to preserve them). Optional vars not yet copied: `AWS_*` (R2), `WHATSAPP_*`, `EMAIL_*` — uploads fall back to DB blobs meanwhile.
- DB backup dump taken before deployment: private `fabrything-backup-2026-12-27.json` (60MB) in the operator’s temp dir, outside the repo; `fab-secrets.json` alongside holds the blog secret + generated key for redeploys.
- **Cutover done (owner, Dec 27–28):** domains moved to the backup frontend project, CF DNS/CNAMEs pointed at it, git repos connected on the new team, Vercel Analytics enabled. Live verification Dec 28: `www` and `/api/store/homepage/` return `cf-cache-status: HIT` (CF cache rule, 4h TTL) in front of `x-vercel-cache: HIT`, scanner probes 404/403 at the edge, hero absent from the new bundle. `@vercel/speed-insights` component added alongside the existing `@vercel/analytics` (both render in `App.js`) so the new dashboard shows real-user performance; usage numbers themselves are dashboard-only (CLI token lacks usage-API scope). Rollback after 2027-01-26: reverse the domain/DNS move (old deployment remains frozen at Dec 24 code).
- **Git auto-deploy caveat (Dec 28):** both new projects fail git-triggered deployments in ~5s because their Root Directory is unset (CLI-created from subdirs); production aliases are unaffected (last Ready CLI deployments keep serving). Speed Insights bundle was shipped by manual CLI deploy (`main.1fab935c.js`, verified on the alias; old hashed JS still serves 200 during the CF HTML window). Fix: set Root Directory = `frontend` / `backend` in each new project’s Settings before relying on git deploys (REST API with CLI token is 403 for project PATCH). **Owner set both root directories Dec 28; verified same day:** push `3fa2a11` produced Ready production deployments for both projects (the two 5s Errors in the failure email were the pre-fix `999fc97` attempts). Live headers after cutover: `cf-cache-status: HIT` + `x-vercel-cache: HIT` on www and API (CF 4h rule in front), scanner probes 404/403, new bundle `main.1fab935c.js` (Speed Insights) serving on the alias with the previous hashed JS still returning 200 during the CF HTML window.
- Usage discipline on the backup team: keep the Dec 24 cache/TTL/middleware/robots settings, add CF cache + bot rules in front of www, and rotate Neon before ~2027-01-17 per the runbook below.

# CDN quota + PageSpeed fixes, hero removed — 2026-12-24

- Vercel warned the free team hit 100% of CDN Requests (1M) with pause risk; mobile PageSpeed 42 (LCP 16.7s, TBT 820ms, FCP 3.0s, CLS 0). Live probes Dec 24: homepage + API returned `Cache-Control: public, max-age=0` with `x-vercel-cache: MISS` on every hit — the Dec 20 edge-cache commit (`7aa40ee`) was among **6 unpushed local commits**, so the live API was running pre-cache code (local Django emits the correct `s-maxage=300` header). Pushing main deploys them.
- Fixes: public catalog TTLs raised (`PublicCacheMixin` s-maxage 300→3600 + SWR 86400; store documents + journal docs 60→600/SWR 3600; frontend store-document handler 60→600; sitemaps 300→3600). Scanner paths (`/.env`, `/.git/`, `/wp-*`, `*.php`, `*.sql`, phpMyAdmin, actuator/telescope...) now 404 at the Vercel edge via `frontend/middleware.js` before any function/origin hit. Robots expanded (scanner paths + faceted search/sort/filter params).
- **Hero banner removed from the homepage** (owner decision): the FULL_BLEED banner was a 1.45MB desktop JPG discovered only after JS boot + banners API — the dominant mobile LCP cost. `HomePage.js` no longer renders `HeroCarousel` (component kept for restore once a mobile-sized variant exists; trust signals now start the page). CLS was already 0 and stays protected by fixed section spacing.
- Known pre-existing local failure (also fails on clean HEAD): `nobleseek.test_release_commands.PublishingCapacityTests.test_read_only_counts_storage_flags_and_no_secrets` expects 1 seeded ImageBlob, fresh test DB seeds 11. Unrelated to this change; targeted storefront suites (seo/discovery/banners, 30 tests) pass.
- Still owner-side for quota: Cloudflare cache/bot rules in front of www (CF currently DYNAMIC pass-through, so every bot hit still reaches Vercel) and Vercel Usage-by-path review. Code-side caching + edge 404s reduce origin/function load; they do not stop counted CDN requests from arbitrary unique URLs.
- Deploy verified Dec 24: push `7cef39f` (incl. the 6 previously unpushed commits) deployed both projects — `GET /api/store/homepage/` and `GET /` now return `x-vercel-cache: HIT` on repeat (Vercel rewrites the client-visible header to `max-age=0`; HEAD probes misleadingly showed MISS), `/.env` returns edge 404, `/robots.txt` serves the new disallows, and the hero code is absent from the new main bundle. PageSpeed API quota was exhausted for re-measurement, so the score itself needs a fresh web.dev run after caches warm.

# Production DB rotation, caching, description cleanup — 2026-12-20

- AliExpress-style layout (same day, follow-up commit): pure-white light canvas (theme default `#FFFFFF`, decorative blobs dark-mode-only), fluid containers up to 1680px, denser CSS grids (homepage 2/3/4/5/6 cols, catalog 2/3/4/5). ProductCard is now square edge-to-edge photo, circular cart button on photo bottom-right (full-width Add-to-Cart bar removed), compact meta line `sold | ★rating (reviews)` fed by real `sold_count` annotation (confirmed+ orders via variants; hidden when 0 — no fabricated view counts, per-product views are not tracked). ProductDetail: description + highlights moved to a full-width container below the photo/buy row; FAQ pairs in copy render as Q&A accordions (`descriptionBlocks`).

- Site was down (API 500 everywhere): Neon `fabrything-backupdb` exhausted its free CU-hour quota. This account **cannot set suspend timeout (HTTP 412)**, so compute never sleeps and each free project dies in ~17 days. Full state, dates and procedure: [DB rotation runbook](../DB_ROTATION_RUNBOOK.md). Tool: `backend/scripts/db_switch.py` (health/dump/load/verify/print-env-commands).
- Live DB is now `fabrything-prod` (`long-art-69533785`, ap-southeast-1) serving the 2026-11-29 crimson dataset + interim writes. December data is preserved in snapshot `snap-lucky-rain-bi69fcx5` of `backupdb`; **merge it on 2027-01-01** after quota reset (checklist in runbook). Rotate again before ~2027-01-15. Django reads only discrete `DATABASE_HOST/USER/PASSWORD/NAME` (marketplace `DATABASE_URL` is stale/unused); Preview env still points at the locked DB.
- Edge caching deployed: public catalog GETs send `s-maxage=300, stale-while-revalidate=600` (`PublicCacheMixin`, `core/helpers.py`) and must keep `authentication_classes = []` (else `Vary: Cookie` blocks shared caching). Verified homepage 55s→0.53s on HIT. Cold origin hits still ~50s — profiling is the next task. **These cache changes were deployed from a clean worktree and are NOT yet committed on mainline — commit `core/helpers.py`, `storefront/views*.py`, `backend/.gitattributes` before the next git deploy or caching regresses.**
- Never deploy the dirty working tree: production build runs `migrate`, and uncommitted migrations (catalog 0021, core 0014, nobleseek 0007) would silently apply. Deploy committed code only.
- Product descriptions: `catalog/description_cleaning.py` strips PotakaIT/CanvasIT/Arogga promo, rewrites mentions to Fabrything, reflows into paragraphs. Enforced in `Products.save()`, `services_import`, migration `0022_clean_source_descriptions`, command `clean_product_descriptions`. Live DB cleaned 2026-12-20 (1,010 products, idempotent). Detail page renders justified paragraphs (`descriptionParagraphs`).
- Product cards: brand/category line removed, 2-line title reserve, fixed rating slot, 4/5 image tile with tighter padding (`ProductCard.js`).
- Traffic: GA ~115 views/day vs 750k CDN requests/month at 75% of hobby quota → mostly bots. Check Vercel Usage by path; consider Cloudflare bot rules.

# AdSense, indexing and news previews — 2026-11-16

- Owner's latest Search Console report is 17 exclusions: one redirect and16 discovered; older453-page report is superseded. Do not report391 current5xx failures without new evidence.
- Exact publisher ads.txt and supplied AdSense head script are deployed. NobleSeek now serves sanitized article/archive/trust HTML, canonical/OG/Twitter/NewsArticle metadata, real missing-article404s, crawlable pagination and recent-news sitemap tags. Blog server documents include publisher verification and the supplied script.
- Backend `dpl_8J8vLzSqhWmZuJkMFfx1sL6Zm9oX` and frontend `dpl_8dGa6drxBWZ8VPdbXraQBmoJeoP3` (both Git main `57827ef`) are Ready on existing domains; the frontend deployment adds the approved desktop newspaper UI over the prior SEO release (`dpl_7wimyCLNz6ipE5e94VCsFDfcj6zX`). Direct CLI deploys (`dpl_DgbvyQeK5ARK8W2vhftXWBmYYbxK`, `dpl_51GK9W8La7mVBJt2wgx9SNfV94PD`) verified the same build before the Git push. Direct CLI release needed LF normalization of backend/scripts/vercel_release.sh. No new schema migration or worker restart was introduced.
- 36 backend,14 Node,34 React checks and isolated production build pass. Public HTTP checks verify publisher file/code, canonical/full news HTML and404. Two news pages and their JPEG/WebP images return200 with Facebook's documented user-agent. Browser desktop1440/mobile390/320 and no-JS article checks pass without overflow/page exceptions.
- Account-side work remains: AdSense Check for updates/setup/review/CMP, actual editorial/rights checks, Search Console sitemap/live-URL inspection, and Facebook Sharing Debugger recrawl. No claim of guaranteed approval, indexing or comment-preview display. See [operator guide](../ADSENSE_SEO_2026-11-16.md).
- Owner additionally requested a denser desktop newspaper UI; 12ui repeatedly returns403 missing_scope, so Superdesign authenticated and refined existing NobleSeek draft `361ec0de-05f0-4501-8301-aaa76fcc02da` (`https://p.superdesign.dev/draft/361ec0de-05f0-4501-8301-aaa76fcc02da`). The approved dense lead/rail/latest/topic layout is implemented; 29 focused React tests, targeted lint, isolated production build and local1440/390/320 browser checks pass (51 headlines, no overflow/page exceptions). Live checks pass at1440/390/320, no-JS articles remain readable, and ads.txt/sitemaps/canonical/404/API health are unchanged. No backend or schema change.

# Catalog first-paint correction — 2026-11-15

- Owner screenshot exposed the styled server catalog flashing before React. Earlier4825347 corrected a bare-text frame but did not prevent this alternate layout painting. The new head gate shows a theme-matched brand/progress state until the real route commits, without a minimum delay.
- Actual product HTML/canonicals/schema and no-JS access remain. Critical asset failure or15s timeout exposes a usable catalog/reload notice; late scripts cannot replace that fallback. Existing live services and analytics configuration are unchanged.
-12 Node/three React checks, targeted lint, isolated build and six browser scenarios pass, including delayed main scripts, desktop refresh, mobile light/dark, no-JS, failed chunks and timeout recovery. Normal loads record zero alternate-catalog or blank frames. Sourcef79c4ac is live: frontend EzbtHPbSymuXP2bPwUcbQHYbyDyB/API8UoWRa5KbsEcWQc2UgNiEMjt94qV succeeded. Public desktop refresh/mobile light/dark checks pass with zero alternate/blank frames; separate unthrottled probe ready at1.83s. Initial forced-delay run reached the bounded fallback; three repeated cases pass. Exact files and limits: [first-paint report](../STOREFRONT_FIRST_PAINT_2026-11-15.md).

# Storefront startup and tracking — 2026-11-15

- Fixes the measured bare-text frame by preserving the styled crawlable document until the interactive route commits. Failed scripts and JavaScript-disabled browsers retain usable product links. Approved styling and canonical SEO remain.
- Uses the owner's Google-only tag G-T4T8KFW86C and confirmed Analytics destination G-S32TZJZCLV; separates direct tracking from legacy GTM/alternate Pixel initialization. Saved opt-out is honored before provider loads. Google's own tag still requests an obsolete alias with404/ORB; account-side destination repair remains pending, despite working event request generation.
- Nine Node checks, two React checks, targeted lint, isolated build and1440/390/320 browser/failure/no-JS checks pass. Existing build warnings remain. Source4825347 is live; native Vercel frontend HYZCjQaqGg9YBD2i25DE8daon9Ah and API G6vPduJY8kswwyk3ZMysTJHqaqsw succeeded. Live desktop refresh/mobile checks confirm zero bare/blank frames, no overflow or JS exceptions. Exact files and limits: [startup/tracking report](../STOREFRONT_STARTUP_TRACKING_2026-11-15.md). Existing workers remain untouched.

# Live activation follow-up — 2026-11-14

- Latest storefront/API source16360a5 is deployed; homepage, sitemap and protected export endpoint were rechecked.
- Owner authorized applying all changes live. EchoLink sibling now has SQL017–021 and the gracefully updated worker/bridge; public capability health is verified. Its Fabrything catalog refresh succeeded and a three-product preparation batch queued; the first completed real caption/design passed editorial checks and automatically scheduled for06:36Z (12:36 Dhaka). Other preparations remain subject to RAM admission.
- Dedicated store image/WhatsApp worker is still pending usable original settings. Owner will place these in repository-root `.env.local`; do not confuse backend/.env.local (CLI token only) or the protected-placeholder export with a usable worker environment. Never print or commit credentials.

# Homepage and customer export extension — 2026-11-14

- Owner approved the hosted product spotlight; implemented catalog-driven responsive banner, pause/reduced motion and real-photo fallbacks without replacing managed banners. CSV/JSON exports include all search matches and use staff-only authorization, safe fields and CSV formula protection.
- Extension sourcebf06014 is live: frontend6fo6qmtDysmsK7DFCyNuCTq1sFFS and backendHZKFvwu6Q5iVuFeQ2RqUX4ZSKn41 succeeded. Live1440/390 banner/photo QA passes with zero JS errors and no viewport overflow; anonymous export401. Full frontend lint163 existing errors/234 warnings, zero new errors. Task-owned preview processes were closed; existing services were untouched.
- Core media/indexing source90370b6 and routing correction2fcf19d both deployed through Git integration. Live home/shop/deals/product and pagination return200 with canonical/full HTML/React scripts; sitemap899 URLs, operations401 anonymous, apex308 intentional. Storeops migrations0001–0004 applied. New worker still pending original private credentials/Meta setup; existing workers untouched.
- Current extension checks:1,224 backend, five React and five Node tests, isolated build, four-width browser QA. Scope/design/file details: [homepage and export handoff](../HOMEPAGE_CUSTOMER_EXPORT_2026-11-14.md).
- Final customer download encoding restores one UTF-8 BOM even if the browser consumed it; both customer UI tests pass with a raw-byte download assertion. No production customer data was exported during QA.

# Media, capacity, alerts and crawlable commerce — 2026-11-13

- Owner approved the hosted Media & capacity design and Git/CI release. New Shop tab, catalog selection action, transactional CPU image queue with originals/CAS restore, measured storage and durable signed-callback order alerts are implemented.
- Home/shop/deals/product documents now contain crawlable HTML and preserve the existing deployed React shell/analytics/verification. Apex-to-www redirect remains intentional; main/news sitemaps use their own canonical hosts.
- No existing live service or EchoLink worker was restarted. Background processing/sending remains pending a dedicated worker and usable private settings.
- Authorized Vercel export succeeded outside the repositories, but22 protected values are placeholders, not usable worker credentials. WhatsApp API/callback settings are absent. Never treat placeholder probe failures as production outages.
- Scope, original design/conversion alignment, checks, migration0001–0004, activation limits and file map: [media and indexing handoff](../MEDIA_CAPACITY_INDEXING_2026-11-13.md). CI deployment evidence will be recorded there after verification.

---

# Journal and EchoLink release — 2026-11-13

- Approved journal buyer-guide/topic interfaces and signed EchoLink bridge are implemented and pushed in31a5af9. Frontend67jVYtawZKyBywAAuKagePx9718a and backendAVjh6xyjiz6pAfspjSFBpYvCnaxi deployed successfully through the existing Vercel Git integration.
- Full canonical articles/archives render server-side with real Fabrything branding, typed blocks, disclosures, sources and metadata. Live /blog, /journal.css and topic API return200. Empty/review/future topics stay out of navigation and sitemap.
- 1,187 backend tests;18 journal/legal React tests; migration/system checks and isolated build pass. Full frontend lint retains166 baseline errors/234 warnings, zero new errors. Responsive browser QA320/390/768/1440 passes without real website writes or model calls.
- Signing secret/tenant allowlist, topic plan, real evidence/licensed images, affiliate/account verification and AdSense/consent configuration remain owner work. External EchoLink worker SQL017–020 and graceful activation are separate; no existing live process was interrupted.
- Complete scope, migration/delivery contract and exact manifests: [journal handoff](../JOURNAL_ECHOLINK_HANDOFF.md). Historical checkpoints below remain history.

---

# Newspaper UI completion — 2026-11-07

- Approved NobleSeek newspaper design is implemented; recovered alignment kits
  and design direction were preserved. See [completion report](../NEWSPAPER_UI_2026-11-07.md).
- Closed homepage failure/retry, search focus/query, accessible ticker and
  shopping install prompt leakage on news routes. Focused tests pass.
- Local browser with real API responses confirms desktop/mobile layout,
  search, no horizontal overflow and no interaction page exceptions.
- Final optimized production build passed. No deployment or push in this completion
  session; previous production release below is unchanged.

# Publishing/domain release checkpoint — 2026-11-07

- User approved Superdesign draft and completed Cloudflare DNS. Vercel verified `nobleseek.fabrything.com`; HTTPS renews automatically.
- API production `dpl_HsTAX1r3TLMBdq3zLXfuE63yVbN3` ready; migration 0004 and news canonical update succeeded.
- Blog/editor, NEWS/BLOG split, publishing policies, SEO audit and measured operations panel implemented. Blog has no articles yet.
- Decimal attractive BDT prices apply after markup on import/sync. Existing prices not bulk repriced; never stack markup onto selling prices.
- Production snapshot: PostgreSQL 53,207,040 bytes; news28, live26; database image payload29,874,490 bytes. Correct Vercel team fabrything/Hobby. R2/Neon quotas and reader limits remain unverified.
- Backend1,148 tests passed; focused frontend tests passed. Final frontend deployment/route evidence: see [publishing checkpoint](../PUBLISHING_CAPACITY_2026-11-07.md).
- Manual: AdSense account setup/manual slots with Auto ads OFF; Search Console verification/sitemap submission; n8n link updates and optional automation:true review gate; editorial blog content.
- Client-rendered HTML remains a crawler limitation. Admin reports usage/estimates; it does not provision paid scaling or expose provider credentials.
- Source remains uncommitted in the shared workspace; production was deployed directly through the authorized Vercel CLI. Historical release notes follow.

---

# Fabrything release checkpoint — 2026-11-03

## Local admin/performance/SEO work — pending release

- User chose one Control Center per module and preservation of every current
  feature. Operations, granted management tools, Shop automation and legacy
  business reports are consolidated in the existing dark/cyan style.
- Frontend route shells are lazy-loaded; first build main gzip is 37% smaller.
  Route metadata, crawlable product links and image priority are improved.
- Permission middleware now checks before executing views; Food platform scope
  excludes tenant admins. User-scoped caches and stale-report response handling
  prevent cross-session and date-range confusion.
- Backend 1,112 tests pass; frontend 530 tests covered by passing runs; production
  build passes. See ../ADMIN_PERFORMANCE_SEO_2026-11-03.md for scope and limitations.
- Supplied PageSpeed PDF is malformed and contains no usable audit metrics.
  This work has not changed the production deployments listed below.

The storefront discovery release is deployed and verified. Source and recovery
memory are versioned together on `main`, targeting
`https://github.com/proffesergio/fabrythingweb`.

## Production

- Frontend: https://www.fabrything.com, Vercel `fabrythingweb`, deployment
  `dpl_7xcuNBtuWZVGwyH7L2x4xsAGg5kB` (Ready).
- API: https://fabrythingapi.vercel.app, Vercel `fabrythingapi`, deployment
  `dpl_5Y716VeysyDzkqLLmsXWmYfA33X5` (Ready).
- Apex redirects to www over HTTPS. Cloudflare DNS/proxy configuration was retained.
- Direct and frontend-proxied health report reachable database and no pending
  migrations. Sitemap has 521 canonical www URLs; sampled media GET succeeds.
- Neon PostgreSQL and Cloudflare R2 remain the data/media services. Preserve the
  frontend API trailing-slash rewrites; obsolete Render deployment files are removed.

## Delivered and verified

- Homepage: up to 12 popular products plus 16 distinct discovery products, category
  variety, scroll entrance animation, labeled carousel controls, reduced motion.
- Details: up to eight suggestions prioritized by category, brand and recency;
  excludes current/inactive products and respects prescription-sales configuration.
- Product navigation resets selection/quantity and ignores stale fetch responses.
- Frontend: 68 suites / 509 tests covered by passing runs (new discovery suite
  rerun 2/2 after an asynchronous test assertion fix), optimized build passed.
- Backend: 48 discovery/sync/pricing/import tests passed; final discovery 5/5;
  migration drift check clean.
- Built-frontend fixture Chrome checks passed desktop/mobile/reduced motion.
  Real production browser checks passed with no page exceptions or mobile overflow.
- Full evidence: ../STOREFRONT_DISCOVERY_RELEASE.md and
  ../PRODUCTION_CHECK_2026-11-03.md. Screenshot names beginning `storefront-` use
  fixtures; names beginning `production-` show real catalog products.

## Recovery and operating notes

- Recovered Nov 2 Control Center and supplier/Google sync source are preserved.
  Google providers need credentials/access grants and a separate persistent worker;
  deployment alone does not activate jobs. See ../CONTROL_CENTER_SETUP.md.
- Machine has about 4 GB RAM. Run heavy checks sequentially. Tests work with
  NODE_OPTIONS=--max-old-space-size=1024; local build passed with 1536 MB and
  GENERATE_SOURCEMAP=false. Existing lint/dependency warnings remain.
- Code-review-graph MCP was unavailable; app/service/release relationships are in
  graph.json and mirrored in MCP memory under Fabrything.
- Never commit credentials, environment exports, customer data, or access tokens.

## Active structure cleanup — 2026-11-03

- User requested flattening both applications and removing unused files before
  the next push. Application roots are now backend/ and frontend/; their redundant
  wrappers are gone, including for ignored local configuration and dependencies.
- Both Vercel project rootDirectory settings are updated to backend and frontend.
  Existing production deployments are unchanged until a release completes.
- Removed legacy Render bootstrap/config/export, duplicate OpenCode config,
  unused WSGI/Gunicorn shims, non-idempotent module bootstrap, unused source SVGs,
  retired agent guides/configs/backups and completed implementation checklists.
  User-deleted files stay deleted. Useful future specs are now in docs/design/.
- Setup guides are consolidated under docs/; root and frontend READMEs describe
  the actual stack, migration workflow and current structure.
- Full backend run: 1105/1105 tests pass after fixing a currency-default regression.
  Dynamic-form validation respects model defaults; focused checks also pass.
- Frontend: 68/68 suites and 509/509 tests pass; production build passes with
  existing warnings. Migration drift check is clean. Staged review confirms no
  secrets or generated artifacts are included. Vercel upload previews exclude
  private state. Cleanup is verified and ready for its GitHub push.
