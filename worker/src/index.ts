import type { Env, Digest, SubscriberRow, IssueRow } from './types';
import { allow, sweep } from './ratelimit';
import { sendOne, sendBatch, verificationEmail, BATCH_SIZE } from './email';
import { renderDigestBody, renderEmail, renderText, renderPage, renderWebIssue, simplePage, esc } from './render';
import { generateDigest, translateDigest, estimateCostUSD, beijingDate } from './digest';

/** Language the daily web-search pass is written in; the other languages are rewritten from it. */
const RESEARCH_LANG: Lang = 'en';
import { sampleDigest } from './sample';
import { LANGS, normalizeLang, t, type Lang } from './i18n';

const CODE_TTL_SEC = 10 * 60;
const MAX_CODE_ATTEMPTS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---------- helpers ----------

function now(): number {
  return Math.floor(Date.now() / 1000);
}

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return n.toString().padStart(6, '0');
}

function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function clientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
}

/** Language for a request: ?lang= / body.lang, else Accept-Language, else en. */
function requestLang(req: Request, explicit?: unknown): Lang {
  if (explicit === 'en' || explicit === 'zh') return explicit;
  const q = new URL(req.url).searchParams.get('lang');
  if (q === 'en' || q === 'zh') return q;
  const al = req.headers.get('Accept-Language') ?? '';
  return /^zh|,\s*zh/i.test(al) ? 'zh' : 'en';
}

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  // localhost always allowed for local development on other ports
  if (allowed.includes(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
  }
  return h;
}

function json(req: Request, env: Env, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(req, env) },
  });
}

function html(body: string, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...extra } });
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const ct = req.headers.get('Content-Type') ?? '';
  try {
    if (ct.includes('application/json')) return (await req.json()) as Record<string, unknown>;
    const fd = await req.formData();
    return Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
  } catch {
    return {};
  }
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  if (e.length > 254 || !EMAIL_RE.test(e)) return null;
  return e;
}

// ---------- subscribe / verify / unsubscribe ----------

async function handleSubscribe(req: Request, env: Env): Promise<Response> {
  const body = await readBody(req);
  const lang = requestLang(req, body.lang);
  const s = t(lang);
  const ip = clientIp(req);
  if (!(await allow(env, `ip:${ip}:subscribe`, 10, 3600))) return json(req, env, { ok: false, error: s.tooManyHour }, 429);

  const email = normalizeEmail(body.email);
  if (!email) return json(req, env, { ok: false, error: s.badEmail }, 400);
  if (!(await allow(env, `email:${email}:subscribe`, 3, 3600))) return json(req, env, { ok: false, error: s.codeJustSent }, 429);

  const existing = await env.DB.prepare('SELECT * FROM subscribers WHERE email = ?').bind(email).first<SubscriberRow>();
  if (existing?.status === 'verified') {
    // Already subscribed: update language preference, send no code, don't reveal more.
    if (existing.lang !== lang) await env.DB.prepare('UPDATE subscribers SET lang = ? WHERE id = ?').bind(lang, existing.id).run();
    return json(req, env, { ok: true, already: true, message: s.alreadySubscribed });
  }

  const code = randomCode();
  const hash = await sha256(`${email}:${code}`);
  const ts = now();
  await env.DB.prepare(
    `INSERT INTO subscribers (email, status, lang, code_hash, code_expires_at, code_attempts, created_at)
     VALUES (?, 'pending', ?, ?, ?, 0, ?)
     ON CONFLICT(email) DO UPDATE SET status = 'pending', lang = excluded.lang, code_hash = excluded.code_hash,
       code_expires_at = excluded.code_expires_at, code_attempts = 0`,
  )
    .bind(email, lang, hash, ts + CODE_TTL_SEC, ts)
    .run();

  const mail = verificationEmail(lang, code, env.SITE_URL);
  const sent = await sendOne(env, { to: [email], ...mail });
  if (!sent.ok) return json(req, env, { ok: false, error: s.sendFailed }, 502);

  const resp: Record<string, unknown> = { ok: true, lang, message: s.codeSent };
  if (env.DEV_ECHO_CODE === '1') {
    console.log(`[dev] verification code for ${email} (${lang}): ${code}`);
    resp.dev_code = code;
  }
  return json(req, env, resp);
}

async function handleVerify(req: Request, env: Env): Promise<Response> {
  const body = await readBody(req);
  const email = normalizeEmail(body.email);
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
  const row = email ? await env.DB.prepare('SELECT * FROM subscribers WHERE email = ?').bind(email).first<SubscriberRow>() : null;
  const lang = requestLang(req, body.lang ?? row?.lang);
  const s = t(lang);

  const ip = clientIp(req);
  if (!(await allow(env, `ip:${ip}:verify`, 30, 3600))) return json(req, env, { ok: false, error: s.tooMany }, 429);
  if (!email || code.length !== 6) return json(req, env, { ok: false, error: s.enterCode }, 400);
  if (!(await allow(env, `email:${email}:verify`, 10, 600))) return json(req, env, { ok: false, error: s.tooManyAttempts }, 429);

  if (!row || row.status !== 'pending' || !row.code_hash || !row.code_expires_at) return json(req, env, { ok: false, error: s.requestFirst }, 400);
  if (row.code_expires_at < now()) return json(req, env, { ok: false, error: s.codeExpired }, 400);
  if (row.code_attempts >= MAX_CODE_ATTEMPTS) return json(req, env, { ok: false, error: s.tooManyAttempts }, 429);

  const hash = await sha256(`${email}:${code}`);
  if (hash !== row.code_hash) {
    await env.DB.prepare('UPDATE subscribers SET code_attempts = code_attempts + 1 WHERE id = ?').bind(row.id).run();
    return json(req, env, { ok: false, error: s.wrongCode }, 400);
  }

  const token = row.unsubscribe_token ?? randomToken();
  await env.DB.prepare(
    `UPDATE subscribers SET status = 'verified', verified_at = ?, code_hash = NULL, code_expires_at = NULL,
       code_attempts = 0, unsubscribe_token = ?, unsubscribed_at = NULL WHERE id = ?`,
  )
    .bind(now(), token, row.id)
    .run();

  return json(req, env, { ok: true, lang: row.lang, message: s.verified, unsubscribe_url: `${env.SITE_URL}/unsubscribe?token=${token}` });
}

async function handleUnsubscribe(req: Request, env: Env): Promise<Response> {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[0-9a-f]{48}$/.test(token)) {
    const s = t(requestLang(req));
    return html(simplePage(requestLang(req), s.invalidLinkTitle, s.invalidLinkBody, env.SITE_URL), 400);
  }
  const row = await env.DB.prepare('SELECT * FROM subscribers WHERE unsubscribe_token = ?').bind(token).first<SubscriberRow>();
  const lang = row ? normalizeLang(row.lang) : requestLang(req);
  const s = t(lang);
  if (!row) return html(simplePage(lang, s.invalidLinkTitle, s.invalidLinkBody, env.SITE_URL), 400);
  const r = await env.DB.prepare(`UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ? WHERE id = ? AND status = 'verified'`)
    .bind(now(), row.id)
    .run();
  const changed = (r.meta.changes ?? 0) > 0;
  return html(simplePage(lang, changed ? s.unsubTitle : s.unsubAlreadyTitle, changed ? s.unsubBody : s.unsubAlreadyBody, env.SITE_URL));
}

// ---------- latest issue ----------

async function latestIssue(env: Env, lang: Lang): Promise<IssueRow | null> {
  return env.DB.prepare('SELECT * FROM issues WHERE lang = ? ORDER BY issue_date DESC LIMIT 1').bind(lang).first<IssueRow>();
}

async function handleLatest(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const lang = requestLang(req);
  const s = t(lang);
  const issue = await latestIssue(env, lang);
  if (url.searchParams.get('format') === 'json') {
    if (!issue) return json(req, env, { ok: false, error: 'no issues yet' }, 404);
    return json(req, env, { ok: true, lang, issue_date: issue.issue_date, title: issue.title, digest: JSON.parse(issue.content_json) as Digest });
  }
  if (!issue) return html(renderPage(lang, s.noIssuesTitle, `<h1>${esc(s.noIssuesTitle)}</h1><p>${esc(s.noIssuesBody)}</p>`, env.SITE_URL, '/api/latest', 'simple'), 404);
  const digest = JSON.parse(issue.content_json) as Digest;
  const inner = renderWebIssue(digest, env.SITE_URL, { note: issue.model === 'sample' ? s.sampleNote : undefined });
  return html(renderPage(lang, issue.title, inner, env.SITE_URL, '/api/latest'), 200, { 'Cache-Control': 'public, max-age=300', Vary: 'Accept-Language' });
}

// ---------- generate + send ----------

async function upsertIssue(env: Env, digest: Digest, meta: { model: string; input_tokens?: number; output_tokens?: number; search_count?: number }): Promise<IssueRow> {
  await env.DB.prepare(
    `INSERT INTO issues (issue_date, lang, title, content_json, html, model, input_tokens, output_tokens, search_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(issue_date, lang) DO UPDATE SET title = excluded.title, content_json = excluded.content_json, html = excluded.html,
       model = excluded.model, input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens,
       search_count = excluded.search_count, created_at = excluded.created_at, sent_at = NULL, sent_count = 0`,
  )
    .bind(digest.date, digest.lang, digest.title, JSON.stringify(digest), renderDigestBody(digest), meta.model, meta.input_tokens ?? null, meta.output_tokens ?? null, meta.search_count ?? null, now())
    .run();
  return (await env.DB.prepare('SELECT * FROM issues WHERE issue_date = ? AND lang = ?').bind(digest.date, digest.lang).first<IssueRow>())!;
}

async function generateAndSend(env: Env, opts: { force?: boolean; send?: boolean; langs?: Lang[] } = {}): Promise<Record<string, unknown>> {
  const { ymd } = beijingDate();
  const langs = opts.langs ?? LANGS;
  const result: Record<string, unknown> = { issue_date: ymd };

  const getIssue = (lang: Lang) => env.DB.prepare('SELECT * FROM issues WHERE issue_date = ? AND lang = ?').bind(ymd, lang).first<IssueRow>();
  const errMsg = (e: unknown) => String(e instanceof Error ? e.message : e);

  // Generation: one web-search pass in RESEARCH_LANG, then a cheap no-search rewrite for every other language.
  // The research issue is reused when it already exists today, unless it was requested with force.
  const toGenerate: Lang[] = [];
  for (const lang of langs) if (opts.force || !(await getIssue(lang))) toGenerate.push(lang);
  if (toGenerate.length) {
    let base: Digest | null = null;
    const existing = await getIssue(RESEARCH_LANG);
    if (existing && !(opts.force && langs.includes(RESEARCH_LANG))) {
      base = JSON.parse(existing.content_json) as Digest;
    } else {
      const t0 = Date.now();
      try {
        const { digest, usage } = await generateDigest(env, RESEARCH_LANG);
        await upsertIssue(env, digest, {
          model: env.MODEL,
          input_tokens: usage.input_tokens + usage.cache_read_tokens + usage.cache_write_tokens,
          output_tokens: usage.output_tokens,
          search_count: usage.search_count,
        });
        console.log(`researched ${ymd}/${RESEARCH_LANG} in ${Math.round((Date.now() - t0) / 1000)}s, ~$${estimateCostUSD(usage)}`, usage);
        base = digest;
      } catch (e) {
        console.error(`research ${ymd}/${RESEARCH_LANG} failed`, e);
        for (const lang of toGenerate) result[lang] = { error: errMsg(e) };
      }
    }
    if (base) {
      for (const lang of toGenerate) {
        if (lang === RESEARCH_LANG) continue;
        const t0 = Date.now();
        try {
          const { digest, usage } = await translateDigest(env, base, lang);
          await upsertIssue(env, digest, { model: env.MODEL, input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, search_count: 0 });
          console.log(`rewrote ${ymd}/${lang} in ${Math.round((Date.now() - t0) / 1000)}s, ~$${estimateCostUSD(usage)}`, usage);
        } catch (e) {
          console.error(`rewrite ${ymd}/${lang} failed`, e);
          result[lang] = { error: errMsg(e) };
        }
      }
    }
  }

  for (const lang of langs) {
    if (result[lang]) continue; // generation failed for this language
    const issue = await getIssue(lang);
    if (!issue) {
      result[lang] = { error: 'no issue for today' };
      continue;
    }

    if (opts.send === false) {
      result[lang] = { title: issue.title, sent: 0, skipped: 'send disabled' };
      continue;
    }
    if (issue.sent_at && !opts.force) {
      result[lang] = { title: issue.title, sent: issue.sent_count, skipped: 'already sent' };
      continue;
    }

    const digest = JSON.parse(issue.content_json) as Digest;
    // Only subscribers who haven't had this issue yet: a run after failed batches retries just the missed ones.
    // Regenerating an issue (force) gives it a new created_at, so everyone gets the new version.
    const subs = await env.DB.prepare(
      `SELECT email, unsubscribe_token FROM subscribers WHERE status = 'verified' AND lang = ? AND (last_sent_at IS NULL OR last_sent_at < ?) ORDER BY id`,
    )
      .bind(lang, issue.created_at)
      .all<{ email: string; unsubscribe_token: string }>();
    const rows = subs.results ?? [];
    const subject = t(lang).issueSubject(issue.title);

    let sent = 0;
    const failures: string[] = [];
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const chunk = rows.slice(i, i + BATCH_SIZE);
      const mails = chunk.map((sub) => {
        const unsub = `${env.SITE_URL}/unsubscribe?token=${sub.unsubscribe_token}`;
        return {
          to: [sub.email],
          subject,
          html: renderEmail(digest, issue!.html, unsub, env.SITE_URL),
          text: renderText(digest, unsub),
          headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        };
      });
      const r = await sendBatch(env, mails);
      await env.DB.prepare('INSERT INTO send_log (issue_id, batch_index, recipients, ok, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(issue.id, i / BATCH_SIZE, chunk.length, r.ok ? 1 : 0, r.detail.slice(0, 1000), now())
        .run();
      if (r.ok) {
        sent += chunk.length;
        const at = now();
        await env.DB.batch(chunk.map((sub) => env.DB.prepare('UPDATE subscribers SET last_sent_at = ? WHERE email = ?').bind(at, sub.email)));
      } else {
        failures.push(`batch ${i / BATCH_SIZE} (${chunk.length} recipients): ${r.detail.slice(0, 300)}`);
      }
    }
    const failed = rows.length - sent;
    // sent_at only once everyone has it; otherwise the issue stays unsent and the next run retries the rest
    await env.DB.prepare('UPDATE issues SET sent_at = ?, sent_count = sent_count + ? WHERE id = ?')
      .bind(failed ? null : now(), sent, issue.id)
      .run();
    result[lang] = { title: issue.title, sent, total: rows.length, ...(failed ? { failed } : {}) };
    if (failed) {
      await sendAlert(
        env,
        `send failed: ${ymd}/${lang}, ${failed} of ${rows.length} not sent`,
        `${failures.join('\n')}\n\nThe issue is left unsent. Run POST /api/admin/generate?lang=${lang} (without force) to retry only the missed recipients.`,
      );
    }
  }
  return result;
}

// ---------- admin (Bearer ADMIN_TOKEN) ----------

function isAdmin(req: Request, env: Env): boolean {
  const auth = req.headers.get('Authorization') ?? '';
  return !!env.ADMIN_TOKEN && auth === `Bearer ${env.ADMIN_TOKEN}`;
}

async function handleAdminStats(req: Request, env: Env): Promise<Response> {
  const counts = await env.DB.prepare('SELECT status, lang, COUNT(*) AS n FROM subscribers GROUP BY status, lang').all<{ status: string; lang: string; n: number }>();
  const issues = await env.DB.prepare('SELECT issue_date, lang, title, sent_count, input_tokens, output_tokens, search_count FROM issues ORDER BY issue_date DESC, lang LIMIT 28').all();
  return json(req, env, { ok: true, subscribers: counts.results, issues: issues.results });
}

/** Ops alert to ALERT_EMAIL (wrangler.toml). Failures are logged, never thrown. */
async function sendAlert(env: Env, subject: string, detail: string): Promise<void> {
  if (!env.ALERT_EMAIL) return;
  try {
    await sendOne(env, {
      to: [env.ALERT_EMAIL],
      subject: `[AI Daily] ${subject}`,
      text: `${new Date().toISOString()}\n\n${detail}\n\nLogs: npx wrangler tail`,
      html: `<pre style="font:13px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap">${esc(detail)}</pre><p>Logs: <code>npx wrangler tail</code></p>`,
    });
  } catch (err) {
    console.error('alert send failed', err);
  }
}

// ---------- entry ----------

export default {
  async fetch(req: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req, env) });

    try {
      if (path === '/api/subscribe' && req.method === 'POST') return await handleSubscribe(req, env);
      if (path === '/api/verify' && req.method === 'POST') return await handleVerify(req, env);
      if (path === '/unsubscribe' && req.method === 'GET') return await handleUnsubscribe(req, env);
      if (path === '/api/latest' && req.method === 'GET') return await handleLatest(req, env);
      if (path === '/api/health') return json(req, env, { ok: true, time: new Date().toISOString() });

      if (path.startsWith('/api/admin/')) {
        if (!isAdmin(req, env)) return json(req, env, { ok: false, error: 'unauthorized' }, 401);
        if (path === '/api/admin/stats') return await handleAdminStats(req, env);
        if (path === '/api/admin/generate' && req.method === 'POST') {
          // ?send=0 generate only; ?force=1 regenerate and resend; ?lang=en|zh one language only
          const send = url.searchParams.get('send') !== '0';
          const force = url.searchParams.get('force') === '1';
          const l = url.searchParams.get('lang');
          const langs: Lang[] | undefined = l === 'en' || l === 'zh' ? [l] : undefined;
          return json(req, env, { ok: true, ...(await generateAndSend(env, { send, force, langs })) });
        }
        if (path === '/api/admin/seed-sample' && req.method === 'POST' && env.DEV_ECHO_CODE === '1') {
          // local only: store sample issues (both languages) to preview templates
          const { ymd } = beijingDate();
          const out: Record<string, string> = {};
          for (const lang of LANGS) out[lang] = (await upsertIssue(env, sampleDigest(lang, ymd), { model: 'sample' })).title;
          return json(req, env, { ok: true, issue_date: ymd, titles: out });
        }
        return json(req, env, { ok: false, error: 'not found' }, 404);
      }

      if (path.startsWith('/api/')) return json(req, env, { ok: false, error: 'not found' }, 404);
      if (env.ASSETS) return env.ASSETS.fetch(req);
      const lang = requestLang(req);
      return html(simplePage(lang, t(lang).brand, t(lang).tagline, env.SITE_URL), 200);
    } catch (e) {
      console.error('unhandled', e);
      return json(req, env, { ok: false, error: 'internal error' }, 500);
    }
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        try {
          await sweep(env);
          const r = await generateAndSend(env);
          console.log('cron done', r);
          const failed = LANGS.filter((l) => (r[l] as { error?: string } | undefined)?.error);
          if (failed.length) await sendAlert(env, `generation failed: ${failed.join(', ')}`, JSON.stringify(r, null, 2));
        } catch (e) {
          console.error('cron failed', e);
          await sendAlert(env, 'cron failed', String(e instanceof Error ? e.stack ?? e.message : e));
        }
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
