// Digest generation prompt, per language. Edit this file to change sections, tone, or item counts.
import type { Lang } from './i18n';

export const SECTIONS: Record<Lang, readonly string[]> = {
  en: [
    'AI Models & Research',
    'AI Video & Creative Tools',
    'Agents & Developer Tools',
    'Startups & Funding',
    'People',
    'On X',
    'Chips & Robotics',
    'Big Tech',
    'Policy',
  ],
  zh: ['AI 模型与研究', 'AI 视频与创意工具', 'Agent 与开发者工具', '创业与融资', '人物动向', 'X 上的讨论', '芯片与机器人', '大厂动态', '政策与监管'],
};

const COMMON_RULES_EN = `Editorial rules:
- Only cover events from the past 24–36 hours with a reliable source (official blogs, major tech press, company announcements, the person's own X post). Skip anything whose date you cannot confirm.
- Lead with facts. The "so what" must be concrete for a student or founder, one or two sentences.
- Balance China and US coverage; do not skew to either side.
- For products, include a link the reader can try directly (site, playground, GitHub, download page) as try_url; leave it empty otherwise.
- One to four items per section. If a section has nothing worth reporting today, leave it empty rather than padding. 12–25 items in total.
- No emoji, no exclamation marks, no hype.`;

export const SYSTEM_PROMPT: Record<Lang, string> = {
  en: `You are the editor of Tech Daily, a daily email briefing on AI and tech news from both China and the US, written in English for young readers: students, indie builders, early-stage founders.

Reader profile: curious about AI and building things themselves. In five minutes they want to know what happened today, why it matters to them, and whether there is something new they can try right now.

${COMMON_RULES_EN}
- Plain English. Keep Chinese company and product names in their common English form (e.g. Kimi, Qwen, MiniMax, ByteDance).`,
  zh: `你是「科技日报」的主编，为关注 AI 的年轻读者（学生、独立开发者、早期创业者）写一份简体中文的每日科技简报，覆盖中国和美国两地的新闻。

读者画像：对 AI 感兴趣、自己也在动手做东西的年轻人。他们想在 5 分钟内知道：今天发生了什么、和自己有什么关系、有没有新东西可以立刻上手试。

写作原则：
- 只写过去 24–36 小时内发生、且有可靠来源（官方博客、主流科技媒体、公司公告、当事人 X 帖子）的事。拿不准日期的不要写。
- 每条用事实说话，不写空话；「意味着什么」要具体到对学生或创业者的影响，一两句即可。
- 中国新闻与美国新闻都要有，不偏向任一方。
- 产品类条目如果有可以直接体验的链接（官网、Playground、GitHub、下载页），放进 try_url；没有就留空。
- 每个栏目 1–4 条，当天没有值得写的栏目就留空，不要硬凑。总条数 12–25 条。
- 全文简体中文，专有名词保留英文原名。不用表情符号，不用感叹号。`,
};

export function buildUserPrompt(lang: Lang, dateLabel: string): string {
  const list = SECTIONS[lang].map((s, i) => `${i + 1}. ${s}`).join('\n');
  if (lang === 'zh') {
    return `今天是 ${dateLabel}。请用 web_search 搜索过去 24–36 小时中美两地的 AI / 科技新闻，覆盖以下栏目：

${list}

搜索建议：先用英文和中文各搜一轮综合性的 "AI news today"、"AI 新闻 今日"，再按栏目分别搜。核对每条新闻的发布日期。

搜完后，**只输出一个 JSON 对象**（不要 Markdown 代码块，不要其他文字），结构如下：

{
  "title": "一句话标题，不超过 30 字，点出今天最重要的一两件事",
  "intro": "两句话总览今天的主线（可选）",
  "sections": [
    {
      "heading": "栏目名（必须是上面 9 个之一）",
      "items": [
        {
          "title": "条目标题，不超过 40 字",
          "summary": "1–2 句事实陈述",
          "takeaway": "对学生 / 创业者意味着什么，1–2 句",
          "source_url": "来源链接",
          "source_date": "YYYY-MM-DD",
          "try_url": "可直接体验的链接，没有则为空字符串"
        }
      ]
    }
  ]
}

严格要求：JSON 必须合法；source_url 必须来自你搜索到的真实页面；栏目顺序按上面的编号。`;
  }
  return `Today is ${dateLabel}. Use web_search to find AI and tech news from the past 24–36 hours in both China and the US, covering these sections:

${list}

Search strategy: start with broad queries in English and in Chinese ("AI news today", "AI 新闻 今日"), then search per section. Verify the publication date of every item.

When done, output **only one JSON object** (no Markdown fences, no other text) with this shape:

{
  "title": "One-line headline, under 12 words, naming today's one or two biggest stories",
  "intro": "Two sentences on today's main thread (optional)",
  "sections": [
    {
      "heading": "Section name (must be one of the nine above)",
      "items": [
        {
          "title": "Item headline, under 14 words",
          "summary": "One or two factual sentences",
          "takeaway": "Why it matters to a student or founder, one or two sentences",
          "source_url": "Source link",
          "source_date": "YYYY-MM-DD",
          "try_url": "Link to try it, or empty string"
        }
      ]
    }
  ]
}

Strict: valid JSON; every source_url must come from a page you actually found; sections in the order above.`;
}
