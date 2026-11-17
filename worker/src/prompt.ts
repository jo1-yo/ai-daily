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
- Every item about a product, model, tool or open-source release needs a try_url the reader can open right now: the product page, playground, app store page, GitHub repo or model page. Leave it empty only for news with nothing to try (funding, policy, people).
- Prefer primary sources: the company's own blog or announcement, the person's own post, or major press (Bloomberg, Reuters, The Information, TechCrunch, The Verge, 36Kr, 机器之心, 量子位). Do not cite aggregator newsletters, dev.to, Medium or personal blogs when a primary source exists.
- One to four items per section. If a section has nothing worth reporting today, leave it empty rather than padding. 12–25 items in total.
- No emoji, no exclamation marks, no hype.`;

// Watchlists the search plan points at. Edit freely.
const X_ACCOUNTS = [
  '@karpathy', '@sama', '@gdb', '@ylecun', '@DrJimFan', '@emollick', '@swyx', '@simonw', '@_akhaliq',
  '@OfficialLoganK', '@AravSrinivas', '@levelsio', '@rowancheung', '@minchoi', '@demishassabis', '@AnthropicAI',
  '@OpenAI', '@GoogleDeepMind', '@dotey (宝玉)', '@op7418 (歸藏)', '@Gorden_Sun', '@vista8',
].join(', ');
const VIDEO_TOOLS = [
  'Sora', 'Veo', 'Kling 可灵', 'Hailuo 海螺 / MiniMax', 'Seedance / 即梦 Dreamina', 'Vidu', 'Runway', 'Luma',
  'Pika', 'PixVerse', 'Higgsfield', 'Midjourney', 'Flux / Black Forest Labs', 'Ideogram', 'Krea', 'ElevenLabs', 'Suno',
].join(', ');

const SEARCH_PLAN_EN = `Search budget is about 40 searches. Spend it in this order, because sections searched last tend to come up empty:
1. On X (at least 6 searches, do these first): what notable AI people posted in the past 48 hours. Watchlist: ${X_ACCOUNTS}. Query both "site:x.com <name>" and press coverage such as "<name> said" or "<name> posted". Report the post itself or the article quoting it.
2. AI Video & Creative Tools (at least 5 searches): launches and updates in the past 48 hours. Watchlist: ${VIDEO_TOOLS}. Search both English and Chinese names.
3. Agents & Developer Tools (at least 3 searches): new agent products, coding tools, SDKs, open-source repos.
4. Then broad queries ("AI news today", "AI 新闻 今日") and the remaining sections.
For On X and AI Video & Creative Tools only, the window is 48 hours instead of 36. Try hard to put at least one item in each of these two sections.`;

const SEARCH_PLAN_ZH = `搜索预算约 40 次。按下面的顺序分配，因为排在后面的栏目最容易被挤掉：
1. X 上的讨论（至少 6 次，最先搜）：过去 48 小时 AI 圈知名人物在 X 上发了什么。重点名单：${X_ACCOUNTS}。同时用 "site:x.com 人名" 和媒体报道（"<人名> said"、"<人名> 发帖"）两种方式搜。来源可以是帖子本身，也可以是引用帖子的报道。
2. AI 视频与创意工具（至少 5 次）：过去 48 小时的新发布和更新。重点名单：${VIDEO_TOOLS}。中英文名都要搜。
3. Agent 与开发者工具（至少 3 次）：新 Agent 产品、编程工具、SDK、开源项目。
4. 最后再做综合搜索（"AI news today"、"AI 新闻 今日"）和其余栏目。
「X 上的讨论」和「AI 视频与创意工具」两个栏目的时间窗口放宽到 48 小时，尽量各至少写 1 条。`;

export const SYSTEM_PROMPT: Record<Lang, string> = {
  en: `You are the editor of AI Daily, a daily email briefing on AI and tech news from both China and the US, written in English for young readers: students, indie builders, early-stage founders.

Reader profile: curious about AI and building things themselves. In five minutes they want to know what happened today, why it matters to them, and whether there is something new they can try right now.

${COMMON_RULES_EN}
- Plain English. Keep Chinese company and product names in their common English form (e.g. Kimi, Qwen, MiniMax, ByteDance).`,
  zh: `你是「AI 日报」的主编，为关注 AI 的年轻读者（学生、独立开发者、早期创业者）写一份简体中文的每日科技简报，覆盖中国和美国两地的新闻。

读者画像：对 AI 感兴趣、自己也在动手做东西的年轻人。他们想在 5 分钟内知道：今天发生了什么、和自己有什么关系、有没有新东西可以立刻上手试。

写作原则：
- 只写过去 24–36 小时内发生、且有可靠来源（官方博客、主流科技媒体、公司公告、当事人 X 帖子）的事。拿不准日期的不要写。
- 每条用事实说话，不写空话；「意味着什么」要具体到对学生或创业者的影响，一两句即可。
- 中国新闻与美国新闻都要有，不偏向任一方。
- 凡是产品、模型、工具或开源项目的条目，都要给出读者现在就能打开体验的 try_url：产品页、Playground、应用商店页、GitHub 仓库或模型页。只有融资、政策、人事这类没东西可试的新闻才留空。
- 优先引用一手来源：公司官方博客或公告、当事人本人的帖子，或主流媒体（Bloomberg、Reuters、The Information、TechCrunch、The Verge、36氪、机器之心、量子位）。有一手来源时，不要引用聚合类简报、dev.to、Medium 或个人博客。
- 每个栏目 1–4 条，当天没有值得写的栏目就留空，不要硬凑。总条数 12–25 条。
- 全文简体中文，专有名词保留英文原名。不用表情符号，不用感叹号。`,
};

export function buildUserPrompt(lang: Lang, dateLabel: string): string {
  const list = SECTIONS[lang].map((s, i) => `${i + 1}. ${s}`).join('\n');
  if (lang === 'zh') {
    return `今天是 ${dateLabel}。请用 web_search 搜索过去 24–36 小时中美两地的 AI / 科技新闻，覆盖以下栏目：

${list}

${SEARCH_PLAN_ZH}

核对每条新闻的发布日期。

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

${SEARCH_PLAN_EN}

Verify the publication date of every item.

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

/** Prompt for turning an already-researched digest (JSON) into the other language. No searching. */
export function buildTranslatePrompt(to: Lang, digestJson: string): string {
  if (to === 'zh') {
    return `下面是今天已经核实过的 AI 日报 JSON（英文）。请把它改写成简体中文版，给中文读者看。

要求：
- 条目、顺序、栏目一一对应，不增不删。栏目名（heading）已经是中文，原样保留。
- source_url、source_date、try_url 原样保留，一个字符都不要改。
- title、intro、summary、takeaway 用自然的中文重写，不要逐字硬译。标题不超过 30 字，条目标题不超过 40 字。
- 公司、产品、人名保留常用写法（如 OpenAI、Qwen、可灵、DeepSeek）；中国公司用中文名。
- 只输出一个 JSON 对象，结构与输入相同，不要 Markdown 代码块，不要其他文字。

${digestJson}`;
  }
  return `Below is today's verified AI Daily digest as JSON, written in Chinese. Rewrite it in English for English-speaking readers.

Rules:
- Same items, same order, same sections; add or drop nothing. Section headings are already in English; keep them as they are.
- Copy source_url, source_date and try_url exactly.
- Rewrite title, intro, summary and takeaway in natural English, not word for word. Headline under 12 words, item titles under 14 words.
- Use the common English names of Chinese companies and products (Kimi, Qwen, Kling, ByteDance).
- Output only one JSON object with the same shape as the input. No Markdown fences, no other text.

${digestJson}`;
}
