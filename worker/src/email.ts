import type { Env } from './types';
import { t, type Lang } from './i18n';

const RESEND_API = 'https://api.resend.com';
export const BATCH_SIZE = 100; // Resend batch 上限

interface ResendEmail {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
}

function isPlaceholderKey(key: string | undefined): boolean {
  return !key || key.includes('placeholder');
}

/**
 * Local dev without a real key: log instead of sending. A real key always sends, even in dev.
 * Outside dev a missing key is an error, never a silent skip (prod once "sent" nothing for days this way).
 */
function sendMode(env: Env): 'send' | 'dev-skip' | 'no-key' {
  if (!isPlaceholderKey(env.RESEND_API_KEY)) return 'send';
  return env.DEV_ECHO_CODE === '1' ? 'dev-skip' : 'no-key';
}
const NO_KEY = { ok: false, detail: 'RESEND_API_KEY is not set' };

export async function sendOne(env: Env, mail: Omit<ResendEmail, 'from'>): Promise<{ ok: boolean; detail: string }> {
  const mode = sendMode(env);
  if (mode === 'no-key') {
    console.error('send failed: RESEND_API_KEY is not set');
    return NO_KEY;
  }
  if (mode === 'dev-skip') {
    console.log(`[dev] skip send → ${mail.to.join(',')} | ${mail.subject}`);
    return { ok: true, detail: 'dev-skip' };
  }
  const res = await fetch(`${RESEND_API}/emails`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.FROM_EMAIL, ...mail }),
  });
  const detail = await res.text();
  if (!res.ok) console.error('resend error', res.status, detail);
  return { ok: res.ok, detail };
}

/** 批量发送（每批最多 100 封，每封独立收件人与退订链接）。 */
export async function sendBatch(env: Env, mails: Omit<ResendEmail, 'from'>[]): Promise<{ ok: boolean; detail: string }> {
  if (mails.length === 0) return { ok: true, detail: 'empty' };
  const mode = sendMode(env);
  if (mode === 'no-key') {
    console.error('batch send failed: RESEND_API_KEY is not set');
    return NO_KEY;
  }
  if (mode === 'dev-skip') {
    console.log(`[dev] skip batch send → ${mails.length} recipients`);
    return { ok: true, detail: 'dev-skip' };
  }
  const res = await fetch(`${RESEND_API}/emails/batch`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(mails.map((m) => ({ from: env.FROM_EMAIL, ...m }))),
  });
  const detail = await res.text();
  if (!res.ok) console.error('resend batch error', res.status, detail);
  return { ok: res.ok, detail: detail.slice(0, 2000) };
}

export function verificationEmail(lang: Lang, code: string, siteUrl: string): { subject: string; html: string; text: string } {
  const s = t(lang);
  const subject = s.vSubject(code);
  const text = `${s.vLead}: ${code}\n${s.vExpires}\n\n${s.vIgnore}\n\n${s.brand} · ${siteUrl}`;
  const html = `<!doctype html><html lang="${lang === 'zh' ? 'zh-CN' : 'en'}"><body style="margin:0;padding:32px 16px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','PingFang SC','Helvetica Neue',Helvetica,Arial,sans-serif;color:#1d1d1f">
<div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #e5e5ea;border-radius:14px;padding:28px 24px;text-align:center">
  <p style="margin:0 0 8px;font-size:13px;color:#86868b">${s.brand}</p>
  <p style="margin:0 0 20px;font-size:16px">${s.vLead}</p>
  <p style="margin:0 0 20px;font-size:36px;font-weight:600;letter-spacing:.25em;font-variant-numeric:tabular-nums">${code}</p>
  <p style="margin:0;font-size:13px;color:#86868b;line-height:1.6">${s.vExpires}<br>${s.vIgnore}</p>
</div>
<p style="text-align:center;margin:20px 0 0;font-size:12px;color:#86868b"><a href="${siteUrl}" style="color:#86868b;text-decoration:none">${siteUrl.replace(/^https?:\/\//, '')}</a></p>
</body></html>`;
  return { subject, html, text };
}
