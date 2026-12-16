import { describe, expect, it } from 'vitest';
import { aiReferral } from './ai-referrals';

describe('AI landing attribution', () => {
  it.each([
    ['chatgpt.com', 'chatgpt'], ['chat.openai.com', 'chatgpt'], ['claude.ai', 'claude'],
    ['perplexity.ai', 'perplexity'], ['www.perplexity.ai', 'perplexity'],
    ['gemini.google.com', 'gemini'], ['copilot.microsoft.com', 'copilot'], ['grok.com', 'grok'],
  ])('recognizes %s and only returns fixed values', (host, source) => {
    const tagged = { ai_source: source, ai_signal: 'utm', platform: 'web' };
    expect(aiReferral('?utm_source=' + host + '&note=private', 'https://claude.ai/')).toEqual(tagged);
    expect(aiReferral('?utm_source=' + source.toUpperCase(), '')).toEqual(tagged);
    expect(aiReferral('', 'https://' + host + '/chat/private?token=secret')).toEqual({ ...tagged, ai_signal: 'referrer' });
  });

  it('rejects ambiguous sources and reserved campaigns even with a recognized referrer', () => {
    for (const query of [
      'utm_source=', 'utm_source=newsletter', 'utm_source=chatgpt.com.evil.example', 'utm_source=constructor',
      'utm_source=chatgpt&utm_source=chatgpt', 'utm_source=claude&utm_source=other',
      'utm_source=chatgpt&utm_campaign=route-embed', 'utm_campaign=route-embed-preview',
      'utm_source=gemini&utm_medium=user_share',
    ]) expect(aiReferral(query, 'https://chatgpt.com/')).toBeNull();
  });

  it('ignores malformed, unrelated and lookalike referrers', () => {
    for (const referrer of [
      '', 'bad url', 'https://paddletoday.com/?utm_source=chatgpt', 'https://www.google.com/',
      'https://openai.com/', 'https://chatgpt.com.example.org/', 'https://example.org/chatgpt.com',
      'https://chatgpt.com@example.org/', 'https://example.org@chatgpt.com/', 'http://claude.ai/',
      'https://chatgpt.com:8443/', 'https://chatgpt/',
    ]) expect(aiReferral('', referrer)).toBeNull();
  });

  it('does not count a reload or history navigation as an arrival', () => {
    for (const type of ['reload', 'back_forward']) {
      expect(aiReferral('?utm_source=chatgpt.com', 'https://chatgpt.com/', type)).toBeNull();
    }
  });
});
