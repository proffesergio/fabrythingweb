// Runs in the head, before the catalog body can paint or external assets wait.
// Every visitor receives the same document; no-JS browsers use the catalog.
function startStoreDocument(timeoutMs) {
  var element = document.documentElement;
  var boot = window.__fabStoreBoot = {phase: 'loading'};
  element.setAttribute('data-store-boot', 'loading');
  try {
    if (window.localStorage.getItem('sf_dark') === 'true') element.setAttribute('data-store-boot-theme', 'dark');
  } catch (_) { /* The default theme works without browser storage. */ }
  function clean() {
    window.clearTimeout(timer);
    window.removeEventListener('error', onError, true);
  }
  boot.fail = function () {
    if (boot.phase !== 'loading') return;
    boot.phase = 'fallback';
    element.setAttribute('data-store-boot', 'fallback');
    clean();
  };
  boot.finish = function () {
    // Once visitors are using the fallback, do not replace it unexpectedly
    // when a slow script finally arrives. The reload link starts a new attempt.
    if (boot.phase === 'fallback') return false;
    boot.phase = 'ready';
    element.removeAttribute('data-store-boot');
    element.removeAttribute('data-store-boot-theme');
    clean();
    return true;
  };
  function onError(event) {
    var url = event.target && (event.target.src || event.target.href) || event.filename;
    if (!url) return;
    try {
      var asset = new URL(url, window.location.href);
      if (asset.origin === window.location.origin && /^\/static\/(js|css)\//.test(asset.pathname)) boot.fail();
    } catch (_) { /* An unrelated provider/image failure cannot hold the shop. */ }
  }
  window.addEventListener('error', onError, true);
  var timer = window.setTimeout(boot.fail, Number(timeoutMs) || 15000);
}

const startupStyle = '<style id="store-document-startup-style">' +
  '#store-document-loader,#store-document-fallback-note{display:none}' +
  'html[data-store-boot=loading]{background:#f8fafc}' +
  'html[data-store-boot=loading] .store-document{display:none}' +
  'html[data-store-boot=loading] #store-document-loader{display:flex;min-height:100vh;min-height:100svh;align-items:center;justify-content:center;flex-direction:column;gap:24px;background:#f8fafc;color:#4f46e5;font:14px/1.5 system-ui,sans-serif}' +
  'html[data-store-boot-theme=dark][data-store-boot=loading],html[data-store-boot-theme=dark] #store-document-loader{background:#0f172a;color:#818cf8}' +
  '#store-document-loader .brand{width:170px;height:34px;object-fit:contain}' +
  '#store-document-loader .dark-brand{display:none}' +
  'html[data-store-boot-theme=dark] #store-document-loader .light-brand{display:none}' +
  'html[data-store-boot-theme=dark] #store-document-loader .dark-brand{display:block}' +
  '#store-document-loader svg{animation:store-document-spin 1s linear infinite}' +
  '@keyframes store-document-spin{to{transform:rotate(360deg)}}' +
  '@media(prefers-reduced-motion:reduce){#store-document-loader svg{animation:none}}' +
  'html[data-store-boot=fallback] #store-document-fallback-note{display:block;margin:0;padding:12px 24px;background:#eef2ff;color:#17182f;font:14px/1.5 system-ui,sans-serif}' +
  'html[data-store-boot=fallback] #store-app-status{display:none}' +
  '</style>';
const startupBody = '<div id="store-document-loader" role="status" aria-label="Loading Fabrything">' +
  '<img class="brand light-brand" src="/fabrything-horizontal-light.png" alt="Fabrything" width="170" height="34">' +
  '<img class="brand dark-brand" src="/fabrything-horizontal-dark.png" alt="" width="170" height="34">' +
  '<svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="65 30"/></svg></div>' +
  '<p id="store-document-fallback-note" role="status">The interactive shop is taking longer to open. You can browse the catalog below or <a href="">reload the full shop</a>.</p>';

const newsStartupStyle = `<style id="store-document-startup-style">
#store-document-loader,#store-document-fallback-note{display:none}
html[data-store-boot=loading]{background:#F4EFE5}
html[data-store-boot=loading] body{background:#F4EFE5}
html[data-store-boot=loading] .store-document{display:none}
html[data-store-boot=loading] #store-document-loader{display:flex;min-height:100vh;min-height:100svh;align-items:center;justify-content:center;padding:clamp(18px,4vw,48px);background:radial-gradient(circle at 50% 0,#FFFDF8 0,#F4EFE5 55%);color:#141414}
#store-document-loader .ns-load-sheet{width:min(100%,1100px);animation:ns-load-enter .45s ease-out both}
#store-document-loader .ns-load-topline{display:flex;justify-content:space-between;gap:16px;padding:0 0 12px;border-bottom:1px solid #CFC5B6;color:#72685B;font:600 11px/1.4 system-ui,sans-serif;letter-spacing:.13em;text-transform:uppercase}
#store-document-loader .ns-load-masthead{display:flex;align-items:center;gap:14px;padding:24px 0 18px;border-bottom:3px solid #141414}
#store-document-loader .ns-load-masthead img{width:48px;height:48px;flex:none;object-fit:contain}
#store-document-loader .ns-load-wordmark{white-space:nowrap;font:900 clamp(32px,6vw,58px)/.9 Georgia,"Times New Roman",serif;letter-spacing:-.06em}
#store-document-loader .ns-load-wordmark span{color:#F2631F}
#store-document-loader .ns-load-status{display:flex;align-items:center;gap:8px;margin-left:auto;color:#72685B;font:700 11px/1.4 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap}
#store-document-loader .ns-load-dot{width:8px;height:8px;border-radius:50%;background:#F2631F;box-shadow:0 0 0 4px rgba(242,99,31,.14);animation:ns-load-pulse 1.4s ease-in-out infinite}
#store-document-loader .ns-load-rule{position:relative;height:3px;margin-top:10px;overflow:hidden;background:#141414}
#store-document-loader .ns-load-rule:after{content:"";position:absolute;top:0;bottom:0;left:0;width:35%;background:linear-gradient(90deg,transparent,#F2631F,transparent);transform:translateX(-110%);animation:ns-load-sweep 1.6s ease-in-out infinite}
#store-document-loader .ns-load-caption{margin:18px 0 0;color:#72685B;font:700 12px/1.5 system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase}
#store-document-loader .ns-load-grid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(240px,.75fr);gap:clamp(24px,4vw,48px);align-items:start;margin-top:32px}
#store-document-loader .ns-load-photo{width:100%;aspect-ratio:16/9;margin-bottom:20px}
#store-document-loader .ns-load-line{width:100%;height:12px;margin-top:12px;border-radius:2px}
#store-document-loader .ns-load-title{width:96%;height:24px;margin-top:16px}
#store-document-loader .ns-load-title.short{width:70%}
#store-document-loader .ns-load-line.short{width:68%}
#store-document-loader .ns-load-rail{padding-left:clamp(20px,3vw,32px);border-left:1px solid #CFC5B6}
#store-document-loader .ns-load-mini{display:grid;grid-template-columns:76px minmax(0,1fr);gap:14px;align-items:start;margin-bottom:22px}
#store-document-loader .ns-load-thumb{width:100%;aspect-ratio:1;border-radius:2px}
#store-document-loader .ns-load-cards{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin-top:8px;padding-top:24px;border-top:1px solid #CFC5B6}
#store-document-loader .ns-load-card-photo{width:100%;aspect-ratio:4/3;margin-bottom:14px}
#store-document-loader .ns-load-block{background:linear-gradient(90deg,#E6DED0 25%,#F6F1E7 50%,#E6DED0 75%);background-size:200% 100%;border-radius:2px;animation:ns-load-shimmer 1.5s linear infinite}
html[data-store-boot=fallback] #store-document-loader{display:none}
html[data-store-boot=fallback] .store-document{display:block}
html[data-store-boot=fallback] #store-document-fallback-note{display:block;margin:0;padding:12px 24px;border-bottom:1px solid #F0D5C4;background:#FFF3E8;color:#141414;font:14px/1.6 system-ui,sans-serif}
@keyframes ns-load-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
@keyframes ns-load-sweep{0%{transform:translateX(-110%)}60%,100%{transform:translateX(330%)}}
@keyframes ns-load-pulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.72);opacity:.55}}
@keyframes ns-load-enter{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media(max-width:760px){
#store-document-loader .ns-load-topline{gap:8px;font-size:10px;letter-spacing:.05em}
#store-document-loader .ns-load-topline span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#store-document-loader .ns-load-masthead{gap:10px;padding:18px 0 14px}
#store-document-loader .ns-load-masthead img{width:40px;height:40px}
#store-document-loader .ns-load-status{display:none}
#store-document-loader .ns-load-grid{grid-template-columns:1fr;margin-top:24px}
#store-document-loader .ns-load-rail{padding:20px 0 0;border-top:1px solid #CFC5B6;border-left:0}
#store-document-loader .ns-load-cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
}
@media(max-width:480px){
#store-document-loader .ns-load-topline span:last-child{display:none}
}
@media(prefers-reduced-motion:reduce){
#store-document-loader .ns-load-sheet,#store-document-loader .ns-load-dot,#store-document-loader .ns-load-rule:after,#store-document-loader .ns-load-block{animation:none}
#store-document-loader .ns-load-block{background:#E6DED0}
}
</style>`;
const newsStartupBody = '<div id="store-document-loader" role="status" aria-live="polite">' +
  '<div class="ns-load-sheet">' +
  '<div class="ns-load-topline" aria-hidden="true"><span>NobleSeek Newsroom</span><span>ঢাকা • আজকের সংস্করণ</span></div>' +
  '<div class="ns-load-masthead" aria-hidden="true"><img src="/nobleseek-mark.png" alt="" width="48" height="48"><div class="ns-load-wordmark">NOBLE<span>SEEK</span></div><div class="ns-load-status"><span class="ns-load-dot"></span>আজকের সংবাদ</div></div>' +
  '<div class="ns-load-rule" aria-hidden="true"></div>' +
  '<p class="ns-load-caption">আজকের সংবাদ প্রস্তুত হচ্ছে…</p>' +
  '<div class="ns-load-grid" aria-hidden="true">' +
  '<div class="ns-load-main"><div class="ns-load-photo ns-load-block"></div><div class="ns-load-line ns-load-block ns-load-title"></div><div class="ns-load-line ns-load-block ns-load-title short"></div><div class="ns-load-line ns-load-block"></div><div class="ns-load-line ns-load-block short"></div></div>' +
  '<div class="ns-load-rail"><div class="ns-load-mini"><div class="ns-load-thumb ns-load-block"></div><div><div class="ns-load-line ns-load-block"></div><div class="ns-load-line ns-load-block short"></div></div></div><div class="ns-load-mini"><div class="ns-load-thumb ns-load-block"></div><div><div class="ns-load-line ns-load-block"></div><div class="ns-load-line ns-load-block short"></div></div></div><div class="ns-load-mini"><div class="ns-load-thumb ns-load-block"></div><div><div class="ns-load-line ns-load-block"></div><div class="ns-load-line ns-load-block short"></div></div></div></div>' +
  '<div class="ns-load-cards"><div><div class="ns-load-card-photo ns-load-block"></div><div class="ns-load-line ns-load-block"></div><div class="ns-load-line ns-load-block short"></div></div><div><div class="ns-load-card-photo ns-load-block"></div><div class="ns-load-line ns-load-block"></div><div class="ns-load-line ns-load-block short"></div></div><div><div class="ns-load-card-photo ns-load-block"></div><div class="ns-load-line ns-load-block"></div><div class="ns-load-line ns-load-block short"></div></div></div>' +
  '</div></div></div>' +
  '<p id="store-document-fallback-note" role="status">সংবাদটি এখনই ইন্টারঅ্যাকটিভ করতে পারেনি। নিচে পড়া চালিয়ে যান অথবা <a href="">আবার চেষ্টা করুন</a>।</p>';

function composeDocument(shell, document) {
  const shellHead = shell.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  const head = document.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  const body = document.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1];
  if (!shellHead || !head || !body || !shell.includes('/static/js/')) throw new Error('Document shell unavailable');
  // Preserve this deployment's analytics, verification, fonts and hashed assets.
  // The public document owns title/description/canonical and initial schema.
  const extras = shellHead.replace(/<title[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']+)["']|property=["']og:[^"']+["'])[^>]*>/gi, '')
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, '')
    .replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');
  // News stays readable while its data-dependent React route loads. Both
  // readers and crawlers receive the article, never a bot-specific document.
  if (document.includes('data-news-document')) {
    return '<!DOCTYPE HTML><html lang="bn"><head>' + head + newsStartupStyle +
      '<script id="store-document-startup">(' + startStoreDocument.toString() + ')(12000);</script>' +
      extras.replace(/<meta\b[^>]*name=["']google-adsense-account["'][^>]*>/gi, '') +
      '</head><body style="margin:0">' + newsStartupBody + body + '</body></html>';
  }
  return '<!DOCTYPE HTML><html lang="en"><head>' + head + startupStyle +
    '<script id="store-document-startup">(' + startStoreDocument.toString() + ')();</script>' +
    extras + '</head><body style="margin:0">' + startupBody + body + '</body></html>';
}

function createHandler({loadShell, fetchDocument}) {
  return async function handler(req, res) {
    if (!['GET', 'HEAD'].includes(req.method)) { res.statusCode = 405; res.end(); return; }
    const kind = String(req.query?.kind || 'home');
    const slug = String(req.query?.slug || '');
    const safeSlug = /^[\p{L}\p{M}\p{N}_-]{1,255}$/u.test(slug);
    if (!['home', 'shop', 'deals', 'product', 'news'].includes(kind) ||
        (kind === 'product' && !safeSlug) || (kind === 'news' && slug && !safeSlug)) {
      res.statusCode = 404; res.setHeader('X-Robots-Tag', 'noindex'); res.end('Not found'); return;
    }
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query || {})) {
      if (!['kind', 'slug'].includes(key) && typeof value === 'string') params.set(key, value);
    }
    const target = (kind === 'news' ? '/api/store/nobleseek/document/' : '/api/store/documents/' + kind + '/') +
      ((kind === 'product' || kind === 'news') && slug ? encodeURIComponent(slug) + '/' : '') + (params.size ? '?' + params : '');
    try {
      const upstream = await fetchDocument(target);
      if (upstream.status === 404) { res.statusCode = 404; res.setHeader('X-Robots-Tag', 'noindex'); res.end('Product or page not found'); return; }
      if (!upstream.ok) throw new Error('Upstream unavailable');
      const html = composeDocument(loadShell(), await upstream.text());
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', kind === 'news'
        ? 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600'
        : 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(req.method === 'HEAD' ? undefined : html);
    } catch (_) {
      // A temporary API outage must not become an indexable empty soft-404.
      res.statusCode = 503; res.setHeader('Retry-After', '60'); res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      let fallback = 'Store temporarily unavailable. Please retry shortly.';
      try { fallback = loadShell(); } catch (_) { /* Keep a usable error if the build is absent. */ }
      res.end(req.method === 'HEAD' ? undefined : fallback);
    }
  };
}

const handler = createHandler({
  loadShell: () => require('./build-shell.cjs'),
  fetchDocument: (target) => fetch((process.env.FABRYTHING_API_ORIGIN || 'https://fabrythingapi-three.vercel.app') + target, {signal: AbortSignal.timeout(15000), redirect: 'error'}),
});
module.exports = {composeDocument, createHandler, handler, startStoreDocument};
