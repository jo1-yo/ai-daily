import type { Digest } from './types';
import { t, type Lang } from './i18n';

const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','SF Pro Display','PingFang SC','Helvetica Neue',Helvetica,Arial,sans-serif";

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

// ---------------------------------------------------------------------------
// Email (inline styles, email-client safe)
// ---------------------------------------------------------------------------

/** Issue body for the email. Stored in D1 as issues.html. */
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
  <p style="margin:0 0 6px;font-size:17px;font-weight:600;line-height:1.4;color:#1d1d1f">${esc(it.title)}</p>
  <p style="margin:0 0 10px;font-size:15px;line-height:1.6;color:#1d1d1f">${esc(it.summary)}</p>
  ${it.takeaway ? `<p style="margin:0 0 10px;padding:2px 0 2px 12px;border-left:2px solid #d2d2d7;font-size:14px;line-height:1.6;color:#515154">${esc(it.takeaway)}</p>` : ''}
  <p style="margin:0;font-size:13px;line-height:1.6;color:#86868b">
    ${src ? `<a href="${esc(src)}" style="color:#86868b;text-decoration:none">${esc(host(src, s.sourceFallback))}</a>` : s.sourceFallback} · ${esc(it.source_date)}
    ${tryU ? `&nbsp;&nbsp;<a href="${esc(tryU)}" style="color:#0071e3;text-decoration:none">${s.tryIt}</a>` : ''}
  </p>
</div>`;
        })
        .join('');
      return `
<h2 style="margin:32px 0 2px;font-size:${d.lang === 'zh' ? '13px' : '11.5px'};font-weight:600;letter-spacing:${d.lang === 'zh' ? '.02em' : '.08em'};color:#86868b;${d.lang === 'zh' ? '' : 'text-transform:uppercase'}">${esc(sec.heading)}</h2>${items}`;
    })
    .join('');

  return `
<p style="margin:0 0 6px;font-size:13px;color:#86868b">${s.brand} · ${esc(prettyDate(d.date, d.lang))}</p>
<h1 style="margin:0 0 12px;font-size:26px;font-weight:700;line-height:1.25;letter-spacing:-.015em;color:#1d1d1f">${esc(d.title)}</h1>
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

// ---------------------------------------------------------------------------
// Web pages (/api/latest, unsubscribe) — same visual system as the landing page
// ---------------------------------------------------------------------------

const PAGE_CSS = `
:root{color-scheme:light dark;
  --bg:#f5f5f7;--card:#fff;--fg:#1d1d1f;--secondary:#6e6e73;--tertiary:#86868b;--line:#d2d2d7;--line-soft:#e8e8ed;--accent:#0071e3;--btn:#1d1d1f;--btn-fg:#fff;--focus:rgba(0,113,227,.22);
  --shadow:0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(0,0,0,.07);--inset:inset 0 1px 0 rgba(255,255,255,0);--btn-shadow:0 1px 2px rgba(0,0,0,.14)}
@media (prefers-color-scheme:dark){:root{--bg:#000;--card:#1c1c1e;--fg:#f5f5f7;--secondary:#a1a1a6;--tertiary:#86868b;--line:#3a3a3c;--line-soft:#2c2c2e;--accent:#2997ff;--btn:#f5f5f7;--btn-fg:#000;--focus:rgba(41,151,255,.28);
  --shadow:0 1px 2px rgba(0,0,0,.4),0 8px 24px rgba(0,0,0,.45);--inset:inset 0 1px 0 rgba(255,255,255,.07);--btn-shadow:0 1px 2px rgba(0,0,0,.4)}}
*{box-sizing:border-box}
body{margin:0;padding:16px 16px 48px;background:var(--bg);color:var(--fg);font-family:${FONT};font-size:15px;line-height:1.5;-webkit-font-smoothing:antialiased}
.nav{max-width:680px;margin:0 auto 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px}
.nav a.back{color:var(--secondary);text-decoration:none;font-weight:500}
.seg{display:inline-flex;flex:none;border:1px solid var(--line);border-radius:9px;overflow:hidden;white-space:nowrap}
.seg a{position:relative;display:inline-flex;align-items:center;height:32px;padding:0 12px;font-size:13px;font-weight:500;color:var(--secondary);text-decoration:none}
.seg a::after{content:"";position:absolute;inset:-4px 0}
.seg a.on{background:var(--fg);color:var(--card)}
.card{max-width:680px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:28px 28px 24px;box-shadow:var(--shadow),var(--inset)}
.date{margin:0 0 10px;font-size:13px;color:var(--tertiary)}
.date .note{margin-left:8px;font-size:12px;color:var(--tertiary)}
h1{margin:0 0 12px;font-size:30px;line-height:1.15;font-weight:700;letter-spacing:-.02em}
.intro{margin:0;font-size:16px;line-height:1.55;color:var(--secondary)}
h2{margin:32px 0 0;font-size:11.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--tertiary)}
html[lang="zh-CN"] h2{font-size:13px;letter-spacing:.02em;text-transform:none}
.item{padding:16px 0;border-bottom:1px solid var(--line-soft)}
.item:last-child{border-bottom:0}
.item h3{margin:0 0 6px;font-size:17px;font-weight:600;line-height:1.35;letter-spacing:-.01em}
.item p{margin:0 0 10px;font-size:15px;line-height:1.6}
.item .why{margin:0 0 10px;padding:2px 0 2px 12px;border-left:2px solid var(--line);font-size:14px;line-height:1.6;color:var(--secondary)}
.item .meta{margin:0;font-size:13px;color:var(--tertiary)}
.item .meta a{color:var(--tertiary);text-decoration:none}
.item .meta a.try{color:var(--accent)}
.cta{margin:32px -28px -24px;padding:20px 28px 24px;border-top:1px solid var(--line-soft);border-radius:0 0 14px 14px}
.cta p{margin:0 0 10px;font-size:15px;font-weight:600}
.cta form{display:flex;gap:8px}
.cta input{flex:1;min-width:0;height:42px;padding:0 12px;font:inherit;font-size:15px;color:var(--fg);background:var(--card);border:1px solid var(--line);border-radius:10px;outline:none;appearance:none}
.cta input:focus{border-color:var(--secondary);box-shadow:0 0 0 3px var(--focus)}
.cta button{height:42px;padding:0 16px;font:inherit;font-size:14px;font-weight:600;color:var(--btn-fg);background:var(--btn);border:0;border-radius:10px;cursor:pointer;white-space:nowrap;flex:none;box-shadow:var(--btn-shadow);transition:transform .12s ease-out,box-shadow .12s ease-out}
.cta button:active{transform:scale(.97);box-shadow:none}
.foot{max-width:680px;margin:18px auto 0;text-align:center;font-size:12px;color:var(--tertiary)}
.simple p{margin:0;font-size:15px;line-height:1.6;color:var(--secondary)}
.simple h1{font-size:24px}
@media (max-width:480px){body{padding:12px 16px 40px}.card{padding:22px 20px 20px;border-radius:12px}h1{font-size:26px}.cta{margin:28px -20px -20px;padding:18px 20px 20px;border-radius:0 0 12px 12px}}
@media (prefers-reduced-motion:reduce){.cta button{transition:none}.cta button:active{transform:none}}
`;

/** Page chrome: thin nav (back link + language switch) and the card. */
export function renderPage(lang: Lang, title: string, inner: string, siteUrl: string, switchPath?: string, extraClass = ''): string {
  const s = t(lang);
  const seg = switchPath
    ? `<span class="seg"><a href="${esc(switchPath)}?lang=en"${lang === 'en' ? ' class="on"' : ''}>English</a><a href="${esc(switchPath)}?lang=zh"${lang === 'zh' ? ' class="on"' : ''}>中文</a></span>`
    : '';
  return `<!doctype html><html lang="${htmlLang(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · ${s.brand}</title>
<style>${PAGE_CSS}</style></head><body>
<div class="nav"><a class="back" href="${esc(siteUrl)}/?lang=${lang}">${s.back}</a>${seg}</div>
<div class="card ${extraClass}">${inner}</div>
<p class="foot">${s.compiledBy}</p>
</body></html>`;
}

/** Web version of an issue (rendered from the stored JSON, not the email HTML). */
export function renderWebIssue(d: Digest, siteUrl: string, opts: { note?: string } = {}): string {
  const s = t(d.lang);
  const sections = d.sections
    .filter((sec) => sec.items && sec.items.length)
    .map((sec) => {
      const items = sec.items
        .map((it) => {
          const src = safeUrl(it.source_url);
          const tryU = safeUrl(it.try_url);
          return `<div class="item">
  <h3>${esc(it.title)}</h3>
  <p>${esc(it.summary)}</p>
  ${it.takeaway ? `<p class="why">${esc(it.takeaway)}</p>` : ''}
  <p class="meta">${src ? `<a href="${esc(src)}" rel="noopener">${esc(host(src, s.sourceFallback))}</a>` : s.sourceFallback} · ${esc(it.source_date)}${tryU ? ` · <a class="try" href="${esc(tryU)}" rel="noopener">${s.tryIt}</a>` : ''}</p>
</div>`;
        })
        .join('\n');
      return `<h2>${esc(sec.heading)}</h2>\n${items}`;
    })
    .join('\n');

  return `<p class="date">${esc(prettyDate(d.date, d.lang))}${opts.note ? `<span class="note">${esc(opts.note)}</span>` : ''}</p>
<h1>${esc(d.title)}</h1>
${d.intro ? `<p class="intro">${esc(d.intro)}</p>` : ''}
${sections}
<div class="cta">
  <p>${s.ctaTitle}</p>
  <form method="get" action="${esc(siteUrl)}/">
    <input type="hidden" name="lang" value="${d.lang}">
    <input type="email" name="email" placeholder="${s.emailPlaceholder}" autocomplete="email" inputmode="email" required>
    <button type="submit">${s.ctaButton}</button>
  </form>
</div>`;
}

export function simplePage(lang: Lang, title: string, message: string, siteUrl: string): string {
  return renderPage(lang, title, `<h1>${esc(title)}</h1><p>${esc(message)}</p>`, siteUrl, undefined, 'simple');
}
