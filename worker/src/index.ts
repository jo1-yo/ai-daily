import type { Env, Digest, SubscriberRow, IssueRow } from './types';
import { allow, sweep } from './ratelimit';
import { sendOne, sendBatch, verificationEmail, BATCH_SIZE } from './email';
import { renderDigestBody, renderEmail, renderText, renderPage, simplePage, esc } from './render';
import { generateDigest, beijingDate } from './digest';
import { sampleDigest } from './sample';

const CODE_TTL_SEC = 10 * 60;
const MAX_CODE_ATTEMPTS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---------- 小工具 ----------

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

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  // 本地开发（localhost / 127.0.0.1）始终放行，便于用别的端口起落地页调试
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

// ---------- 订阅 ----------

async function handleSubscribe(req: Request, env: Env): Promise<Response> {
  const ip = clientIp(req);
  if (!(await allow(env, `ip:${ip}:subscribe`, 10, 3600))) return json(req, env, { ok: false, error: 'Too many requests. Try again in an hour.' }, 429);

  const body = await readBody(req);
  const email = normalizeEmail(body.email);
  if (!email) return json(req, env, { ok: false, error: 'That email address doesn\'t look right.' }, 400);
  if (!(await allow(env, `email:${email}:subscribe`, 3, 3600))) return json(req, env, { ok: false, error: 'We just sent a code to this address. Check your inbox or try later.' }, 429);

  const existing = await env.DB.prepare('SELECT * FROM subscribers WHERE email = ?').bind(email).first<SubscriberRow>();
  if (existing?.status === 'verified') {
    // 不暴露是否已订阅：同样返回成功，但不发验证码
    return json(req, env, { ok: true, already: true, message: 'This address is already subscribed.' });
  }

  const code = randomCode();
  const hash = await sha256(`${email}:${code}`);
  const t = now();
  await env.DB.prepare(
    `INSERT INTO subscribers (email, status, code_hash, code_expires_at, code_attempts, created_at)
     VALUES (?, 'pending', ?, ?, 0, ?)
     ON CONFLICT(email) DO UPDATE SET status = 'pending', code_hash = excluded.code_hash,
       code_expires_at = excluded.code_expires_at, code_attempts = 0`,
  )
    .bind(email, hash, t + CODE_TTL_SEC, t)
    .run();

  const mail = verificationEmail(code, env.SITE_URL);
  const sent = await sendOne(env, { to: [email], ...mail });
  if (!sent.ok) return json(req, env, { ok: false, error: 'Couldn\'t send the code. Try again shortly.' }, 502);

  const resp: Record<string, unknown> = { ok: true, message: 'Code sent. It expires in 10 minutes.' };
  if (env.DEV_ECHO_CODE === '1') {
    console.log(`[dev] verification code for ${email}: ${code}`);
    resp.dev_code = code;
  }
  return json(req, env, resp);
}

async function handleVerify(req: Request, env: Env): Promise<Response> {
  const ip = clientIp(req);
  if (!(await allow(env, `ip:${ip}:verify`, 30, 3600))) return json(req, env, { ok: false, error: 'Too many requests. Try again later.' }, 429);

  const body = await readBody(req);
  const email = normalizeEmail(body.email);
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
  if (!email || code.length !== 6) return json(req, env, { ok: false, error: 'Enter the 6-digit code.' }, 400);
  if (!(await allow(env, `email:${email}:verify`, 10, 600))) return json(req, env, { ok: false, error: 'Too many attempts. Request a new code.' }, 429);

  const row = await env.DB.prepare('SELECT * FROM subscribers WHERE email = ?').bind(email).first<SubscriberRow>();
  if (!row || row.status !== 'pending' || !row.code_hash || !row.code_expires_at) {
    return json(req, env, { ok: false, error: 'Request a code first.' }, 400);
  }
  if (row.code_expires_at < now()) return json(req, env, { ok: false, error: 'That code has expired. Request a new one.' }, 400);
  if (row.code_attempts >= MAX_CODE_ATTEMPTS) return json(req, env, { ok: false, error: 'Too many wrong attempts. Request a new code.' }, 429);

  const hash = await sha256(`${email}:${code}`);
  if (hash !== row.code_hash) {
    await env.DB.prepare('UPDATE subscribers SET code_attempts = code_attempts + 1 WHERE id = ?').bind(row.id).run();
    return json(req, env, { ok: false, error: 'Incorrect code.' }, 400);
  }

  const token = row.unsubscribe_token ?? randomToken();
  await env.DB.prepare(
    `UPDATE subscribers SET status = 'verified', verified_at = ?, code_hash = NULL, code_expires_at = NULL,
       code_attempts = 0, unsubscribe_token = ?, unsubscribed_at = NULL WHERE id = ?`,
  )
    .bind(now(), token, row.id)
    .run();

  return json(req, env, { ok: true, message: 'You\'re in. First issue tomorrow morning.', unsubscribe_url: `${env.SITE_URL}/unsubscribe?token=${token}` });
}

async function handleUnsubscribe(req: Request, env: Env): Promise<Response> {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[0-9a-f]{48}$/.test(token)) return html(simplePage('Invalid link', 'This unsubscribe link is incomplete or has expired.', env.SITE_URL), 400);
  const r = await env.DB.prepare(
    `UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ? WHERE unsubscribe_token = ? AND status = 'verified'`,
  )
    .bind(now(), token)
    .run();
  const changed = (r.meta.changes ?? 0) > 0;
  return html(
    simplePage(changed ? 'Unsubscribed' : 'Already unsubscribed', changed ? 'You won\'t receive Tech Daily anymore. You can resubscribe anytime.' : 'This address isn\'t currently subscribed.', env.SITE_URL),
  );
}

// ---------- 最新一期 ----------

async function latestIssue(env: Env): Promise<IssueRow | null> {
  return env.DB.prepare('SELECT * FROM issues ORDER BY issue_date DESC LIMIT 1').first<IssueRow>();
}

async function handleLatest(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const issue = await latestIssue(env);
  if (url.searchParams.get('format') === 'json') {
    if (!issue) return json(req, env, { ok: false, error: 'no issues yet' }, 404);
    return json(req, env, { ok: true, issue_date: issue.issue_date, title: issue.title, digest: JSON.parse(issue.content_json) as Digest });
  }
  if (!issue) return html(simplePage('No issues yet', 'The first issue arrives tomorrow morning.', env.SITE_URL), 404);
  return html(renderPage(issue.title, issue.html, env.SITE_URL), 200, { 'Cache-Control': 'public, max-age=300' });
}

// ---------- 生成 + 群发 ----------

async function generateAndSend(env: Env, opts: { force?: boolean; send?: boolean } = {}): Promise<Record<string, unknown>> {
  const { ymd } = beijingDate();
  const existing = await env.DB.prepare('SELECT * FROM issues WHERE issue_date = ?').bind(ymd).first<IssueRow>();

  let issue: IssueRow;
  if (existing && !opts.force) {
    issue = existing;
  } else {
    const t0 = Date.now();
    const { digest, usage } = await generateDigest(env);
    const body = renderDigestBody(digest);
    await env.DB.prepare(
      `INSERT INTO issues (issue_date, title, content_json, html, model, input_tokens, output_tokens, search_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(issue_date) DO UPDATE SET title = excluded.title, content_json = excluded.content_json, html = excluded.html,
         model = excluded.model, input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens,
         search_count = excluded.search_count, created_at = excluded.created_at, sent_at = NULL, sent_count = 0`,
    )
      .bind(ymd, digest.title, JSON.stringify(digest), body, env.MODEL, usage.input_tokens, usage.output_tokens, usage.search_count, now())
      .run();
    issue = (await env.DB.prepare('SELECT * FROM issues WHERE issue_date = ?').bind(ymd).first<IssueRow>())!;
    console.log(`generated ${ymd} in ${Math.round((Date.now() - t0) / 1000)}s`, usage);
  }

  if (opts.send === false) return { issue_date: issue.issue_date, title: issue.title, sent: 0, skipped: 'send disabled' };
  if (issue.sent_at && !opts.force) return { issue_date: issue.issue_date, title: issue.title, sent: issue.sent_count, skipped: 'already sent' };

  const digest = JSON.parse(issue.content_json) as Digest;
  const subs = await env.DB.prepare(`SELECT email, unsubscribe_token FROM subscribers WHERE status = 'verified' ORDER BY id`)
    .all<{ email: string; unsubscribe_token: string }>();
  const rows = subs.results ?? [];
  const subject = `Tech Daily · ${issue.title}`;

  let sent = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    const mails = chunk.map((s) => {
      const unsub = `${env.SITE_URL}/unsubscribe?token=${s.unsubscribe_token}`;
      return {
        to: [s.email],
        subject,
        html: renderEmail(digest, issue.html, unsub, env.SITE_URL),
        text: renderText(digest, unsub),
        headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      };
    });
    const r = await sendBatch(env, mails);
    await env.DB.prepare('INSERT INTO send_log (issue_id, batch_index, recipients, ok, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(issue.id, i / BATCH_SIZE, chunk.length, r.ok ? 1 : 0, r.detail.slice(0, 1000), now())
      .run();
    if (r.ok) sent += chunk.length;
  }
  await env.DB.prepare('UPDATE issues SET sent_at = ?, sent_count = ? WHERE id = ?').bind(now(), sent, issue.id).run();
  await env.DB.prepare(`UPDATE subscribers SET last_sent_at = ? WHERE status = 'verified'`).bind(now()).run();
  return { issue_date: issue.issue_date, title: issue.title, sent, total: rows.length };
}

// ---------- 管理接口（Bearer ADMIN_TOKEN） ----------

function isAdmin(req: Request, env: Env): boolean {
  const auth = req.headers.get('Authorization') ?? '';
  return !!env.ADMIN_TOKEN && auth === `Bearer ${env.ADMIN_TOKEN}`;
}

async function handleAdminStats(req: Request, env: Env): Promise<Response> {
  const counts = await env.DB.prepare('SELECT status, COUNT(*) AS n FROM subscribers GROUP BY status').all<{ status: string; n: number }>();
  const issues = await env.DB.prepare('SELECT issue_date, title, sent_count, input_tokens, output_tokens, search_count FROM issues ORDER BY issue_date DESC LIMIT 14').all();
  return json(req, env, { ok: true, subscribers: Object.fromEntries((counts.results ?? []).map((r) => [r.status, r.n])), issues: issues.results });
}

/** 运营告警：发到 ALERT_EMAIL（wrangler.toml）。发不出去只记日志，不再抛错。 */
async function sendAlert(env: Env, subject: string, detail: string): Promise<void> {
  if (!env.ALERT_EMAIL) return;
  try {
    await sendOne(env, {
      to: [env.ALERT_EMAIL],
      subject: `[Tech Daily] ${subject}`,
      text: `${new Date().toISOString()}\n\n${detail}\n\nLogs: npx wrangler tail`,
      html: `<pre style="font:13px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap">${esc(detail)}</pre><p>Logs: <code>npx wrangler tail</code></p>`,
    });
  } catch (err) {
    console.error('alert send failed', err);
  }
}

// ---------- 入口 ----------

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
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
          // ?send=0 只生成不发；?force=1 当天已生成也重新生成并重发
          const send = url.searchParams.get('send') !== '0';
          const force = url.searchParams.get('force') === '1';
          return json(req, env, { ok: true, ...(await generateAndSend(env, { send, force })) });
        }
        if (path === '/api/admin/seed-sample' && req.method === 'POST' && env.DEV_ECHO_CODE === '1') {
          // 仅本地：写入一期示例日报，用来预览网页版 / 邮件模板
          const { ymd } = beijingDate();
          const d = sampleDigest(ymd);
          await env.DB.prepare(
            `INSERT INTO issues (issue_date, title, content_json, html, model, created_at) VALUES (?, ?, ?, ?, 'sample', ?)
             ON CONFLICT(issue_date) DO UPDATE SET title = excluded.title, content_json = excluded.content_json, html = excluded.html, model = 'sample'`,
          )
            .bind(ymd, d.title, JSON.stringify(d), renderDigestBody(d), now())
            .run();
          return json(req, env, { ok: true, issue_date: ymd, title: d.title });
        }
        return json(req, env, { ok: false, error: 'not found' }, 404);
      }

      if (path.startsWith('/api/')) return json(req, env, { ok: false, error: 'not found' }, 404);
      if (env.ASSETS) return env.ASSETS.fetch(req);
      return html(simplePage('Tech Daily', 'China and US AI, in five minutes a day.', env.SITE_URL), 200);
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
        } catch (e) {
          console.error('cron failed', e);
          await sendAlert(env, 'cron failed', String(e instanceof Error ? e.stack ?? e.message : e));
        }
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
