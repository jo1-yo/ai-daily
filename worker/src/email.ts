import type { Env } from './types';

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

export async function sendOne(env: Env, mail: Omit<ResendEmail, 'from'>): Promise<{ ok: boolean; detail: string }> {
  if (env.DEV_ECHO_CODE === '1' || isPlaceholderKey(env.RESEND_API_KEY)) {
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
  if (env.DEV_ECHO_CODE === '1' || isPlaceholderKey(env.RESEND_API_KEY)) {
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

export function verificationEmail(code: string, siteUrl: string): { subject: string; html: string; text: string } {
  const subject = `${code} 是你的科技日报验证码`;
  const text = `你的验证码是 ${code}，10 分钟内有效。\n\n如果不是你本人操作，忽略这封邮件即可。\n\n科技日报 · ${siteUrl}`;
  const html = `<!doctype html><html lang="zh-CN"><body style="margin:0;padding:32px 16px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Helvetica Neue',Arial,sans-serif;color:#1d1d1f">
<div style="max-width:420px;margin:0 auto;background:#fff;border-radius:16px;padding:32px 28px;text-align:center">
  <p style="margin:0 0 8px;font-size:13px;color:#86868b;letter-spacing:.04em">科技日报</p>
  <p style="margin:0 0 24px;font-size:17px">输入下面的验证码完成订阅</p>
  <p style="margin:0 0 24px;font-size:40px;font-weight:600;letter-spacing:.3em;font-variant-numeric:tabular-nums">${code}</p>
  <p style="margin:0;font-size:13px;color:#86868b;line-height:1.6">10 分钟内有效。<br>如果不是你本人操作，忽略这封邮件即可。</p>
</div>
<p style="text-align:center;margin:20px 0 0;font-size:12px;color:#86868b"><a href="${siteUrl}" style="color:#86868b;text-decoration:none">${siteUrl.replace(/^https?:\/\//, '')}</a></p>
</body></html>`;
  return { subject, html, text };
}
