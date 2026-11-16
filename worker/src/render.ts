import type { Digest } from './types';

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeUrl(u: unknown): string | null {
  if (typeof u !== 'string' || !u) return null;
  try {
    const p = new URL(u);
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.href : null;
  } catch {
    return null;
  }
}

function host(u: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '来源';
  }
}

/** 日报正文（邮件与网页共用；内联样式，兼容邮件客户端）。 */
export function renderDigestBody(d: Digest): string {
  const sections = d.sections
    .filter((s) => s.items && s.items.length)
    .map((s) => {
      const items = s.items
        .map((it) => {
          const src = safeUrl(it.source_url);
          const tryU = safeUrl(it.try_url);
          return `
<div style="padding:18px 0;border-bottom:1px solid #e8e8ed">
  <p style="margin:0 0 6px;font-size:17px;font-weight:600;line-height:1.4;color:#1d1d1f">${esc(it.title)}</p>
  <p style="margin:0 0 8px;font-size:15px;line-height:1.65;color:#1d1d1f">${esc(it.summary)}</p>
  <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#515154"><span style="color:#1d1d1f">💡 意味着什么</span>　${esc(it.takeaway)}</p>
  <p style="margin:0;font-size:13px;line-height:1.6;color:#86868b">
    ${src ? `<a href="${esc(src)}" style="color:#86868b;text-decoration:none">${esc(host(src))}</a>` : '来源'} · ${esc(it.source_date)}
    ${tryU ? `　<a href="${esc(tryU)}" style="color:#0071e3;text-decoration:none">🔗 去试试</a>` : ''}
  </p>
</div>`;
        })
        .join('');
      return `
<h2 style="margin:36px 0 4px;font-size:13px;font-weight:600;letter-spacing:.08em;color:#86868b;text-transform:uppercase">${esc(s.heading)}</h2>${items}`;
    })
    .join('');

  return `
<p style="margin:0 0 6px;font-size:13px;color:#86868b;letter-spacing:.04em">科技日报 · ${esc(d.date)}</p>
<h1 style="margin:0 0 12px;font-size:26px;font-weight:700;line-height:1.3;color:#1d1d1f">${esc(d.title)}</h1>
${d.intro ? `<p style="margin:0 0 8px;font-size:16px;line-height:1.65;color:#515154">${esc(d.intro)}</p>` : ''}
${sections}`;
}

/** 完整邮件 HTML。 */
export function renderEmail(d: Digest, body: string, unsubscribeUrl: string, siteUrl: string): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased">
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:18px;padding:32px 28px">
${body}
<p style="margin:36px 0 0;font-size:12px;line-height:1.8;color:#86868b;text-align:center">
  由 Claude 搜索整理，可能有误，请以来源为准。<br>
  <a href="${esc(siteUrl)}/api/latest" style="color:#86868b">网页版</a> · <a href="${esc(unsubscribeUrl)}" style="color:#86868b">退订</a>
</p>
</div>
</body></html>`;
}

/** 纯文本版（提升送达率）。 */
export function renderText(d: Digest, unsubscribeUrl: string): string {
  const lines: string[] = [`科技日报 · ${d.date}`, d.title, ''];
  if (d.intro) lines.push(d.intro, '');
  for (const s of d.sections) {
    if (!s.items?.length) continue;
    lines.push(`## ${s.heading}`, '');
    for (const it of s.items) {
      lines.push(`- ${it.title}`, `  ${it.summary}`, `  意味着什么：${it.takeaway}`, `  来源：${it.source_url} (${it.source_date})`);
      if (it.try_url) lines.push(`  去试试：${it.try_url}`);
      lines.push('');
    }
  }
  lines.push(`退订：${unsubscribeUrl}`);
  return lines.join('\n');
}

/** 网页版（/api/latest）。 */
export function renderPage(title: string, inner: string, siteUrl: string): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · 科技日报</title>
<style>
:root{color-scheme:light dark}
body{margin:0;padding:24px 16px 64px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased}
.card{max-width:640px;margin:0 auto;background:#fff;border-radius:20px;padding:32px 28px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.nav{max-width:640px;margin:0 auto 16px;display:flex;justify-content:space-between;font-size:13px}
.nav a{color:#86868b;text-decoration:none}
@media (prefers-color-scheme:dark){body{background:#000}.card{background:#1d1d1f}.card *{color:#f5f5f7!important}.card a[href]{color:#8ab4ff!important}.card div{border-color:#333!important}}
@media (max-width:480px){.card{padding:24px 18px;border-radius:16px}}
</style></head><body>
<div class="nav"><a href="${esc(siteUrl)}/">← 订阅科技日报</a><a href="${esc(siteUrl)}/api/latest?format=json">JSON</a></div>
<div class="card">${inner}</div>
</body></html>`;
}

export function simplePage(title: string, message: string, siteUrl: string): string {
  return renderPage(title, `<h1 style="margin:0 0 12px;font-size:24px;font-weight:700;color:#1d1d1f">${esc(title)}</h1><p style="margin:0;font-size:16px;line-height:1.7;color:#515154">${esc(message)}</p>`, siteUrl);
}
