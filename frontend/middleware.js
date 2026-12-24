// Edge middleware: cheap early 404 for known scanner/vulnerability-probe
// paths so they never reach the store-document function or the API origin.
// This is a CRA+Vercel deployment (not Next.js); Vercel Edge Middleware runs
// this default export for every matched request. It returns undefined for
// all legitimate traffic so routing is untouched.
const BLOCKED_PREFIXES = [
  '/.env', '/.git/', '/wp-admin', '/wp-login', '/phpmyadmin', '/.aws',
  '/backup', '/dump', '/db.sql', '/server-status', '/config.php',
  '/xmlrpc.php', '/actuator', '/telescope',
  '/__debug__', '/wp-includes', '/wp-content/plugins',
];
const BLOCKED_SUFFIXES = ['.php', '.env', '.sql', '.bak', '.zip', '.tar.gz'];

export default function middleware(request) {
  const { pathname } = new URL(request.url);
  const path = pathname.toLowerCase();
  if (
    BLOCKED_PREFIXES.some((prefix) => path.startsWith(prefix)) ||
    BLOCKED_SUFFIXES.some((suffix) => path.endsWith(suffix))
  ) {
    return new Response('Not found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex' },
    });
  }
  return undefined;
}

export const config = {
  matcher: '/((?!static/|assets/|favicon.ico|manifest.json|sw.js|robots.txt|sitemap.xml|ads.txt|journal.css).*)',
};
