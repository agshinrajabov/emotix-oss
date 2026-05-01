/**
 * Emotix Wildcard Subdomain Proxy Worker
 * 
 * Routes *.emotix.app requests to corresponding Cloudflare Pages projects.
 * Example: brew-bean.emotix.app → emotix-brew-bean.pages.dev
 * 
 * DEPLOYMENT:
 * 1. Create worker: npx wrangler deploy --name emotix-subdomain-proxy
 * 2. Add DNS record: CNAME * → emotix-subdomain-proxy.YOUR_ACCOUNT.workers.dev (Proxied)
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const hostname = url.hostname;
    
    // Extract subdomain: brew-bean.emotix.app → brew-bean
    const parts = hostname.split('.');
    const subdomain = parts[0];
    
    // Skip if accessing root domain or known subdomains
    if (subdomain === 'www' || subdomain === 'emotix' || subdomain === 'api') {
      return new Response('Not found', { status: 404 });
    }
    
    // Map to Cloudflare Pages project: brew-bean → emotix-brew-bean.pages.dev
    const targetHost = `emotix-${subdomain}.pages.dev`;
    
    // Build target URL
    const targetUrl = new URL(request.url);
    targetUrl.hostname = targetHost;
    
    console.log(`Proxying ${hostname} → ${targetHost}`);
    
    try {
      // Fetch from Pages project
      const response = await fetch(targetUrl.toString(), {
        method: request.method,
        headers: request.headers,
        body: request.body,
        redirect: 'manual',
      });
      
      // Clone response and add CORS headers if needed
      const newHeaders = new Headers(response.headers);
      newHeaders.set('X-Proxied-From', hostname);
      
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    } catch (error) {
      console.error(`Proxy error for ${subdomain}: ${error.message}`);
      return new Response(`Site not found: ${subdomain}.emotix.app`, { 
        status: 404,
        headers: { 'Content-Type': 'text/plain' }
      });
    }
  }
}
