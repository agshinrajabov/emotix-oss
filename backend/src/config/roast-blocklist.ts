/**
 * Blocked domains for Roast My Startup tool
 * These mega-sites waste compute and aren't real startup landing pages
 */
export const BLOCKED_DOMAINS: string[] = [
  'google.com',
  'facebook.com',
  'meta.com',
  'twitter.com',
  'x.com',
  'instagram.com',
  'youtube.com',
  'amazon.com',
  'apple.com',
  'microsoft.com',
  'github.com',
  'linkedin.com',
  'wikipedia.org',
  'reddit.com',
  'tiktok.com',
  'netflix.com',
  'spotify.com',
  'twitch.tv',
  'discord.com',
  'whatsapp.com',
  'telegram.org',
  'yahoo.com',
  'bing.com',
  'baidu.com',
];

/**
 * Check if a hostname matches any blocked domain (exact or subdomain)
 */
export function isBlockedDomain(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^www\./, '');
  return BLOCKED_DOMAINS.some(
    blocked => normalized === blocked || normalized.endsWith(`.${blocked}`)
  );
}

/**
 * Get a fun rejection message for blocked domains
 */
export function getBlockedMessage(hostname: string): string {
  const normalized = hostname.toLowerCase().replace(/^www\./, '');

  const megaTech = ['google.com', 'apple.com', 'microsoft.com', 'amazon.com', 'meta.com', 'facebook.com'];
  const social = ['twitter.com', 'x.com', 'instagram.com', 'tiktok.com', 'linkedin.com', 'reddit.com', 'youtube.com'];

  if (megaTech.some(d => normalized === d || normalized.endsWith(`.${d}`))) {
    return `Nice try! Roast your own startup, not ${normalized}.`;
  }
  if (social.some(d => normalized === d || normalized.endsWith(`.${d}`))) {
    return `We roast startups, not social media giants. Try your own site!`;
  }
  return `This domain is blocked. We only roast startup landing pages!`;
}
