// Only exact assistant hosts qualify. General search and company domains are ambiguous.
const providers = new Map([
  ['chatgpt.com', 'chatgpt'],
  ['chat.openai.com', 'chatgpt'],
  ['claude.ai', 'claude'],
  ['perplexity.ai', 'perplexity'],
  ['www.perplexity.ai', 'perplexity'],
  ['gemini.google.com', 'gemini'],
  ['copilot.microsoft.com', 'copilot'],
  ['grok.com', 'grok'],
]);
const sourceTags = new Map(providers);
for (const name of providers.values()) sourceTags.set(name, name);

/** Return fixed reporting labels only. Never forward the input URL or referrer. */
export function aiReferral(search: string, referrer: string, navigationType?: string) {
  if (navigationType === 'reload' || navigationType === 'back_forward') return null;
  const query = new URLSearchParams(search);
  if (query.getAll('utm_campaign').some(value => value === 'route-embed' || value === 'route-embed-preview')
    || query.getAll('utm_medium').includes('user_share')) return null;

  const tags = query.getAll('utm_source');
  if (tags.length) {
    // An explicit source takes precedence, including unknown or ambiguous tags.
    const source = tags.length === 1 && sourceTags.get(tags[0].toLowerCase());
    return source ? { ai_source: source, ai_signal: 'utm', platform: 'web' } : null;
  }
  if (!referrer) return null;
  let url: URL;
  try { url = new URL(referrer); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const source = providers.get(url.hostname);
  return source ? { ai_source: source, ai_signal: 'referrer', platform: 'web' } : null;
}
