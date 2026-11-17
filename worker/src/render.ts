import type { Digest } from './types';
import { t, type Lang } from './i18n';

const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','PingFang SC','Helvetica Neue',Helvetica,Arial,sans-serif";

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

function host(u: string, fallback: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return fallback;
  }
}

export function prettyDate(ymd: string, lang: Lang): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

const htmlLang = (lang: Lang) => (lang === 'zh' ? 'zh-CN' : 'en');

/** Issue body, shared by the email and the web page. Inline styles for email clients. */
export function renderDigestBody(d: Digest): string {
  const s = t(d.lang);
  const sections = d.sections
    .filter((sec) => sec.items && sec.items.length)
    .map((sec) => {
      const items = sec.items
        .map((it) => {
          const src = safeUrl(it.source_url);
          const tryU = safeUrl(it.try_url);
          return `
<div style="padding:16px 0;border-bottom:1px solid #e5e5ea">
  <p style="margin:0 0 6px;font-size:16px;font-weight:600;line-height:1.4;color:#1d1d1f">${esc(it.title)}</p>
  <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#1d1d1f">${esc(it.summary)}</p>
  ${it.takeaway ? `<p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#515154"><span style="font-weight:600;color:#1d1d1f">${s.whyItMatters}</span>&nbsp; ${esc(it.takeaway)}</p>` : ''}
  <p style="margin:0;font-size:13px;line-height:1.6;color:#86868b">
    ${src ? `<a href="${esc(src)}" style="color:#86868b;text-decoration:none">${esc(host(src, s.sourceFallback))}</a>` : s.sourceFallback} · ${esc(it.source_date)}
    ${tryU ? `&nbsp;&nbsp;<a href="${esc(tryU)}" style="color:#0071e3;text-decoration:none">${s.tryIt}</a>` : ''}
  </p>
</div>`;
        })
        .join('');
      return `
<h2 style="margin:32px 0 2px;font-size:12px;font-weight:600;letter-spacing:.06em;color:#86868b;text-transform:uppercase">${esc(sec.heading)}</h2>${items}`;
    })
    .join('');

  return `
<p style="margin:0 0 6px;font-size:13px;color:#86868b">${s.brand} · ${esc(prettyDate(d.date, d.lang))}</p>
<h1 style="margin:0 0 12px;font-size:24px;font-weight:700;line-height:1.3;letter-spacing:-.01em;color:#1d1d1f">${esc(d.title)}</h1>
${d.intro ? `<p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#515154">${esc(d.intro)}</p>` : ''}
${sections}`;
}

/** Full issue email. */
export function renderEmail(d: Digest, body: string, unsubscribeUrl: string, siteUrl: string): string {
  const s = t(d.lang);
  return `<!doctype html><html lang="${htmlLang(d.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f5f5f7;font-family:${FONT};-webkit-font-smoothing:antialiased">
<div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e5e5ea;border-radius:14px;padding:28px 24px">
${body}
<p style="margin:32px 0 0;font-size:12px;line-height:1.8;color:#86868b;text-align:center">
  ${s.compiledBy}<br>
  <a href="${esc(siteUrl)}/api/latest?lang=${d.lang}" style="color:#86868b">${s.readOnWeb}</a> · <a href="${esc(unsubscribeUrl)}" style="color:#86868b">${s.unsubscribe}</a>
</p>
</div>
</body></html>`;
}

/** Plain-text version (helps deliverability). */
export function renderText(d: Digest, unsubscribeUrl: string): string {
  const s = t(d.lang);
  const lines: string[] = [`${s.brand} · ${prettyDate(d.date, d.lang)}`, d.title, ''];
  if (d.intro) lines.push(d.intro, '');
  for (const sec of d.sections) {
    if (!sec.items?.length) continue;
    lines.push(`## ${sec.heading}`, '');
    for (const it of sec.items) {
      lines.push(`- ${it.title}`, `  ${it.summary}`);
      if (it.takeaway) lines.push(`  ${s.whyItMatters}: ${it.takeaway}`);
      lines.push(`  ${s.sourceFallback}: ${it.source_url} (${it.source_date})`);
      if (it.try_url) lines.push(`  ${s.tryIt.replace(' →', '')}: ${it.try_url}`);
      lines.push('');
    }
  }
  lines.push(`${s.unsubscribe}: ${unsubscribeUrl}`);
  return lines.join('\n');
}

/** Web page chrome (/api/latest, unsubscribe). `switchPath` renders the EN / 中文 toggle when given. */
export function renderPage(lang: Lang, title: string, inner: string, siteUrl: string, switchPath?: string): string {
  const s = t(lang);
  const toggle = switchPath
    ? `<span class="seg"><a href="${esc(switchPath)}?lang=en"${lang === 'en' ? ' class="on"' : ''}>English</a><a href="${esc(switchPath)}?lang=zh"${lang === 'zh' ? ' class="on"' : ''}>中文</a></span>`
    : '';
  return `<!doctype html><html lang="${htmlLang(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · ${s.brand}</title>
<style>
:root{color-scheme:light dark}
body{margin:0;padding:24px 16px 64px;background:#f5f5f7;font-family:${FONT};-webkit-font-smoothing:antialiased}
.card{max-width:640px;margin:0 auto;background:#fff;border:1px solid #e5e5ea;border-radius:14px;padding:28px 24px}
.nav{max-width:640px;margin:0 auto 14px;display:flex;justify-content:space-between;align-items:center;font-size:13px}
.nav a{color:#86868b;text-decoration:none}
.seg{display:inline-flex;border:1px solid #d2d2d7;border-radius:8px;overflow:hidden}
.seg a{padding:4px 10px;color:#86868b}
.seg a.on{background:#1d1d1f;color:#fff}
@media (prefers-color-scheme:dark){body{background:#000}.card{background:#1c1c1e;border-color:#2c2c2e}.card *{color:#f5f5f7!important}.card a[href]{color:#8ab4ff!important}.card div{border-color:#2c2c2e!important}.seg{border-color:#3a3a3c}.seg a.on{background:#f5f5f7;color:#000}}
@media (max-width:480px){body{padding:16px 16px 48px}.card{padding:22px 18px;border-radius:12px}}
</style></head><body>
<div class="nav"><a href="${esc(siteUrl)}/?lang=${lang}">${s.back}</a>${toggle}</div>
<div class="card">${inner}</div>
</body></html>`;
}

export function simplePage(lang: Lang, title: string, message: string, siteUrl: string): string {
  return renderPage(lang, title, `<h1 style="margin:0 0 10px;font-size:22px;font-weight:700;letter-spacing:-.01em;color:#1d1d1f">${esc(title)}</h1><p style="margin:0;font-size:15px;line-height:1.6;color:#515154">${esc(message)}</p>`, siteUrl);
}
