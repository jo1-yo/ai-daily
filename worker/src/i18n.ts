export type Lang = 'en' | 'zh';
export const LANGS: Lang[] = ['en', 'zh'];

export function normalizeLang(v: unknown): Lang {
  return v === 'zh' ? 'zh' : 'en';
}

/** All user-facing copy on the Worker side, by language. Keep every line under ten words. */
export const T = {
  en: {
    brand: 'Tech Daily',
    tagline: 'China and US AI, in five minutes a day.',
    // API
    tooMany: 'Too many requests. Try again later.',
    tooManyHour: 'Too many requests. Try again in an hour.',
    badEmail: "That email address doesn't look right.",
    codeJustSent: 'We just sent a code. Check your inbox.',
    alreadySubscribed: 'This address is already subscribed.',
    sendFailed: "Couldn't send the code. Try again shortly.",
    codeSent: 'Code sent. It expires in 10 minutes.',
    enterCode: 'Enter the 6-digit code.',
    tooManyAttempts: 'Too many attempts. Request a new code.',
    requestFirst: 'Request a code first.',
    codeExpired: 'That code has expired. Request a new one.',
    wrongCode: 'Incorrect code.',
    verified: "You're in. First issue tomorrow morning.",
    // verification email
    vSubject: (code: string) => `${code} is your Tech Daily code`,
    vLead: 'Enter this code to confirm your subscription',
    vExpires: 'Expires in 10 minutes.',
    vIgnore: "If you didn't request this, ignore this email.",
    // issue
    whyItMatters: 'Why it matters',
    tryIt: 'Try it →',
    sourceFallback: 'Source',
    compiledBy: 'Compiled by Claude from web search. Check the source before relying on it.',
    readOnWeb: 'Read on the web',
    unsubscribe: 'Unsubscribe',
    issueSubject: (title: string) => `Tech Daily · ${title}`,
    // pages
    back: '← Tech Daily',
    noIssuesTitle: 'No issues yet',
    noIssuesBody: 'The first issue arrives tomorrow morning.',
    invalidLinkTitle: 'Invalid link',
    invalidLinkBody: 'This unsubscribe link is incomplete or has expired.',
    unsubTitle: 'Unsubscribed',
    unsubBody: "You won't receive Tech Daily anymore. Resubscribe anytime.",
    unsubAlreadyTitle: 'Already unsubscribed',
    unsubAlreadyBody: "This address isn't currently subscribed.",
    unparsed: 'Unparsed output',
    today: 'Today',
    other: 'Other',
  },
  zh: {
    brand: '科技日报',
    tagline: '每天五分钟，看懂中美 AI。',
    tooMany: '请求太频繁，请稍后再试。',
    tooManyHour: '请求太频繁，请一小时后再试。',
    badEmail: '邮箱格式不对。',
    codeJustSent: '验证码刚发过，请查收。',
    alreadySubscribed: '这个邮箱已经在订阅中。',
    sendFailed: '验证码发送失败，请稍后再试。',
    codeSent: '验证码已发送，10 分钟内有效。',
    enterCode: '请输入 6 位验证码。',
    tooManyAttempts: '尝试次数过多，请重新获取。',
    requestFirst: '请先获取验证码。',
    codeExpired: '验证码已过期，请重新获取。',
    wrongCode: '验证码不正确。',
    verified: '订阅成功，明早见。',
    vSubject: (code: string) => `${code} 是你的科技日报验证码`,
    vLead: '输入验证码完成订阅',
    vExpires: '10 分钟内有效。',
    vIgnore: '如果不是你本人操作，忽略即可。',
    whyItMatters: '意味着什么',
    tryIt: '去试试 →',
    sourceFallback: '来源',
    compiledBy: '由 Claude 搜索整理，可能有误，请以来源为准。',
    readOnWeb: '网页版',
    unsubscribe: '退订',
    issueSubject: (title: string) => `科技日报 · ${title}`,
    back: '← 科技日报',
    noIssuesTitle: '还没有第一期',
    noIssuesBody: '第一期明天早上送达。',
    invalidLinkTitle: '链接无效',
    invalidLinkBody: '这个退订链接不完整或已失效。',
    unsubTitle: '已退订',
    unsubBody: '你不会再收到科技日报。随时可以重新订阅。',
    unsubAlreadyTitle: '已经退订过了',
    unsubAlreadyBody: '这个邮箱当前没有在订阅中。',
    unparsed: '原文',
    today: '今日',
    other: '其他',
  },
} as const;

export type Strings = (typeof T)[Lang];
export const t = (lang: Lang): Strings => T[lang];
