import Anthropic from '@anthropic-ai/sdk';
import type { Env, Digest, DigestSection } from './types';
import { SYSTEM_PROMPT, SECTIONS, buildUserPrompt, buildTranslatePrompt } from './prompt';
import { t, type Lang } from './i18n';

const MAX_SEARCHES = 60; // ~$0.60 of search fees; cached results keep token cost low
const MAX_CONTINUATIONS = 6; // 服务端工具循环每 10 轮会 pause_turn 一次

/** Issue date (Beijing calendar day, which matches the US date at the 12:30 UTC send time) as YYYY-MM-DD plus an English label. */
export function beijingDate(now = new Date()): { ymd: string; label: Record<Lang, string> } {
  const bj = new Date(now.getTime() + 8 * 3600 * 1000);
  const ymd = bj.toISOString().slice(0, 10);
  const opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' };
  return { ymd, label: { en: bj.toLocaleDateString('en-US', opts), zh: bj.toLocaleDateString('zh-CN', opts) } };
}

export interface Usage {
  input_tokens: number; // uncached input
  cache_read_tokens: number;
  cache_write_tokens: number;
  output_tokens: number;
  search_count: number;
}

export interface GenerateResult {
  digest: Digest;
  usage: Usage;
  raw: string;
}

/** Rough list-price cost in USD at Claude Sonnet 5.5 rates ($2 in, $2.50 cache write, $0.10 cache read, $10 out per 1M; $10 per 1,000 searches). For logs only. */
export function estimateCostUSD(u: Usage): number {
  const usd = (u.input_tokens * 2 + u.cache_write_tokens * 2.5 + u.cache_read_tokens * 0.1 + u.output_tokens * 10) / 1e6 + u.search_count * 0.01;
  return Math.round(usd * 100) / 100;
}

function addUsage(u: Usage, m: Anthropic.Beta.Messages.BetaUsage): void {
  u.input_tokens += m.input_tokens;
  u.cache_read_tokens += m.cache_read_input_tokens ?? 0;
  u.cache_write_tokens += m.cache_creation_input_tokens ?? 0;
  u.output_tokens += m.output_tokens;
  u.search_count += m.server_tool_use?.web_search_requests ?? 0;
}

function textOf(msg: Anthropic.Beta.Messages.BetaMessage): string {
  return msg.content
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
}

/**
 * 调 Claude Messages API（服务端 web_search 工具）生成当天日报。
 * 用 stream + finalMessage 避免长响应超时；pause_turn 时按原样回传继续。
 */
export async function generateDigest(env: Env, lang: Lang): Promise<GenerateResult> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 10 * 60 * 1000 });
  const { ymd, label } = beijingDate();

  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: 'user', content: buildUserPrompt(lang, label[lang]) }];
  const tools: Anthropic.Beta.Messages.BetaToolUnion[] = [{ type: 'web_search_20260209', name: 'web_search', max_uses: MAX_SEARCHES }];

  const usage: Usage = { input_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, output_tokens: 0, search_count: 0 };
  let final: Anthropic.Beta.Messages.BetaMessage | null = null;

  for (let i = 0; i <= MAX_CONTINUATIONS; i++) {
    const stream = client.beta.messages.stream({
      model: env.MODEL || 'claude-sonnet-5-5',
      max_tokens: 32000,
      system: SYSTEM_PROMPT[lang],
      messages,
      tools,
      // Top-level caching: the server also writes a cache point after each batch of search results,
      // so later turns of the search loop (and pause_turn continuations) read earlier results at 5% of the input price.
      cache_control: { type: 'ephemeral' },
      // 安全分类器误拒时自动换模型重跑（参见 Anthropic 文档 refusals-and-fallback）
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    const msg = await stream.finalMessage();
    addUsage(usage, msg.usage);

    if (msg.stop_reason === 'pause_turn') {
      // 服务端搜索循环暂停：把 assistant 内容原样追加，再次请求即自动续跑
      messages.push({ role: 'assistant', content: msg.content });
      continue;
    }
    if (msg.stop_reason === 'refusal') {
      throw new Error(`model refused: ${msg.stop_details?.category ?? 'unknown'}`);
    }
    final = msg;
    break;
  }
  if (!final) throw new Error('digest generation did not finish (too many pause_turn continuations)');

  const text = textOf(final);
  const digest = parseDigest(text, ymd, lang);
  return { digest, usage, raw: text };
}

/**
 * Rewrite an already-researched digest in another language with one call and no tools.
 * Costs a few cents instead of a second full search pass. Section headings are mapped in code by position.
 */
export async function translateDigest(env: Env, src: Digest, to: Lang): Promise<GenerateResult> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 10 * 60 * 1000 });
  const headingMap = new Map(SECTIONS[src.lang].map((h, i) => [h, SECTIONS[to][i]]));
  const input = { ...src, lang: to, sections: src.sections.map((s) => ({ ...s, heading: headingMap.get(s.heading) ?? s.heading })) };

  const msg = await client.beta.messages
    .stream({
      model: env.MODEL || 'claude-sonnet-5-5',
      max_tokens: 32000,
      system: SYSTEM_PROMPT[to],
      messages: [{ role: 'user', content: buildTranslatePrompt(to, JSON.stringify(input)) }],
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    })
    .finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error(`model refused: ${msg.stop_details?.category ?? 'unknown'}`);

  const usage: Usage = { input_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, output_tokens: 0, search_count: 0 };
  addUsage(usage, msg.usage);
  const text = textOf(msg);
  return { digest: parseDigest(text, src.date, to), usage, raw: text };
}

/** 宽松解析模型输出的 JSON；解析失败时把原文作为单条目保存，不丢当天内容。 */
export function parseDigest(text: string, ymd: string, lang: Lang): Digest {
  const str = t(lang);
  let json = text;
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) json = fence[1];
  const start = json.indexOf('{');
  const end = json.lastIndexOf('}');
  if (start >= 0 && end > start) json = json.slice(start, end + 1);

  try {
    const obj = JSON.parse(json) as Partial<Digest>;
    const order = new Map<string, number>(SECTIONS[lang].map((name, i) => [name, i]));
    const sections: DigestSection[] = (obj.sections ?? [])
      .filter((s) => s && Array.isArray(s.items))
      .map((s) => ({
        heading: String(s.heading ?? str.other),
        items: s.items
          .filter((it) => it && it.title && it.summary)
          .map((it) => ({
            title: String(it.title),
            summary: String(it.summary),
            takeaway: String(it.takeaway ?? ''),
            source_url: String(it.source_url ?? ''),
            source_date: String(it.source_date ?? ''),
            try_url: it.try_url ? String(it.try_url) : undefined,
          })),
      }))
      .sort((a, b) => (order.get(a.heading) ?? 99) - (order.get(b.heading) ?? 99));
    if (!sections.some((s) => s.items.length)) throw new Error('no items');
    return { lang, date: ymd, title: String(obj.title ?? `${str.brand} ${ymd}`), intro: obj.intro ? String(obj.intro) : undefined, sections };
  } catch (e) {
    console.error('digest JSON parse failed, storing raw text', e);
    return {
      lang,
      date: ymd,
      title: `${str.brand} ${ymd}`,
      sections: [{ heading: str.today, items: [{ title: str.unparsed, summary: text.slice(0, 4000), takeaway: '', source_url: '', source_date: ymd }] }],
    };
  }
}
