# Tech Daily（科技日报）

每天早上一封英文邮件：中美 AI / 科技要闻 + "Why it matters" + "Try it"。任何人输入邮箱、收验证码即可订阅。

**双语**：订阅者在落地页选 English / 中文（默认按浏览器语言），选择存进 `subscribers.lang`。验证码邮件、每期邮件、网页版、退订页都按该语言。日报每天生成两版（`issues` 表按 `issue_date + lang` 各一条），群发时按订阅者语言分组。所有 Worker 侧文案在 `worker/src/i18n.ts`，提示词和栏目名在 `worker/src/prompt.ts`。README 保持中文，仅供维护用。

```
tech-daily/
├── worker/        Cloudflare Worker（API + 定时生成 + 群发），D1 存订阅者与每期内容
│   ├── src/
│   │   ├── index.ts     路由、订阅/验证/退订、cron 入口、管理接口
│   │   ├── prompt.ts    ← 日报栏目与提示词，改口味改这里
│   │   ├── digest.ts    调 Claude（web_search 服务端工具）生成日报并解析
│   │   ├── email.ts     Resend 发信（单发 + batch）
│   │   ├── render.ts    邮件 / 网页 HTML 模板
│   │   ├── ratelimit.ts 按 IP / 邮箱限流
│   │   └── sample.ts    本地预览用的示例日报
│   ├── schema.sql       D1 表结构
│   ├── wrangler.toml    绑定、cron、公开变量
│   └── .dev.vars.example
└── site/index.html  落地页（Worker 直接托管；也可单独发到 GitHub Pages / Cloudflare Pages）
```

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/subscribe` | `{email, lang}`（lang 为 `en`/`zh`，默认 en）→ 创建待验证订阅，发 6 位验证码（10 分钟有效） |
| POST | `/api/verify` | `{email, code}` → 标记已验证，返回退订链接 |
| GET | `/unsubscribe?token=` | 一键退订（邮件里每封都带，含 `List-Unsubscribe` 头） |
| GET | `/api/latest` | 最新一期网页版，`?lang=en|zh`（默认按 Accept-Language）；`?format=json` 返回结构化 JSON |
| GET | `/api/health` | 健康检查 |
| POST | `/api/admin/generate` | 手动生成并群发（`Authorization: Bearer $ADMIN_TOKEN`）。`?send=0` 只生成不发；`?force=1` 重新生成并重发；`?lang=zh` 只处理一种语言（默认两种） |
| GET | `/api/admin/stats` | 订阅数 / 最近 14 期统计 |
| cron | 每天 12:30 UTC | = 北京 20:30 / 美西 04:30（冬令）。改 `wrangler.toml` 的 `crons` |

运营通知：cron 生成或群发失败时，会发一封告警到 `wrangler.toml` 的 `ALERT_EMAIL`（默认 `yz5464@barnard.edu`）。

限流：每 IP 每小时 10 次 subscribe、30 次 verify；每邮箱每小时 3 次 subscribe、10 分钟 10 次 verify；验证码错 5 次作废。

## 本地跑

```bash
cd worker
npm install
cp .dev.vars.example .dev.vars        # 占位 key；DEV_ECHO_CODE=1 时验证码打到控制台并随响应返回
npm run db:init:local                 # 建本地 D1 表
npm run dev                           # http://localhost:8787
```

- 打开 http://localhost:8787，用 `yz5464@barnard.edu` 走一遍订阅（验证码看终端或浏览器 console）。或用 curl：

  ```bash
  curl -X POST localhost:8787/api/subscribe -H 'Content-Type: application/json' -d '{"email":"yz5464@barnard.edu"}'
  # 响应里的 dev_code 填到下一步
  curl -X POST localhost:8787/api/verify -H 'Content-Type: application/json' -d '{"email":"yz5464@barnard.edu","code":"123456"}'
  ```
- 预览模板：`curl -X POST localhost:8787/api/admin/seed-sample -H 'Authorization: Bearer dev-admin-token'`，然后打开 `/api/latest`。
- 真跑一次生成（会花钱，约几美金/期）：把 `.dev.vars` 里 `ANTHROPIC_API_KEY` 换成真 key，`curl -X POST 'localhost:8787/api/admin/generate?send=0' -H 'Authorization: Bearer dev-admin-token'`。
- 触发 cron：`curl 'localhost:8787/__scheduled?cron=30+12+*+*+*'`。

## 部署（约 30 分钟）

### 1. D1

```bash
cd worker
npx wrangler login
npx wrangler d1 create tech-daily
```

把输出的 `database_id` 填进 `wrangler.toml`，然后建表：

```bash
npm run db:init:remote
```

如果之前用 2026-11-16 的旧 schema 建过库（没有 `lang` 列），改跑迁移：`npx wrangler d1 execute tech-daily --remote --file=./migrations/0001_lang.sql`。

### 2. Resend 域名验证（关键，决定送达率）

用子域发信，主域的邮箱信誉不受影响：建议 `daily.imjane.top`。

1. https://resend.com → Domains → Add Domain → 填 `daily.imjane.top`，区域选离读者近的。
2. Resend 会给 3 条 DNS 记录，到 Cloudflare DNS（imjane.top 所在账号）里添加：
   - **DKIM**：`TXT  resend._domainkey.daily  →  p=MIGf...`
   - **SPF**：`TXT  send.daily  →  v=spf1 include:amazonses.com ~all` 和 `MX  send.daily  →  feedback-smtp.<region>.amazonses.com`（按 Resend 页面给的值）
   - 建议再加 **DMARC**：`TXT  _dmarc.daily  →  v=DMARC1; p=none; rua=mailto:yz5464@barnard.edu`
   - Cloudflare 里这些记录的代理（橙云）要关掉（DNS only）。
3. 回 Resend 点 Verify，通常几分钟内通过。
4. API Keys → Create → 权限 Sending access，记下 key。

`wrangler.toml` 里 `FROM_EMAIL` 默认是 `Tech Daily <daily@daily.imjane.top>`，和验证的域名一致即可。

### 3. 机密

```bash
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put ADMIN_TOKEN        # openssl rand -hex 24
```

### 4. 部署

```bash
npm run deploy
```

Worker 会同时托管 `site/` 的落地页和 API，默认地址 `https://tech-daily.<账号>.workers.dev`。

绑定自定义域（可选但推荐，和邮件链接一致）：Cloudflare Dashboard → Workers & Pages → tech-daily → Settings → Domains & Routes → Add custom domain → `daily.imjane.top`。然后把 `wrangler.toml` 的 `SITE_URL` / `ALLOWED_ORIGINS` 改成这个域名再 deploy 一次。

如果落地页想单独放 GitHub Pages：把 `site/index.html` 复制过去，并把文件里 `API_BASE` 填成 Worker 地址；`ALLOWED_ORIGINS` 要包含 Pages 的域名。

### 5. 验证

```bash
curl https://daily.imjane.top/api/health
# 用 yz5464@barnard.edu 订阅一次（第一个真实订阅者），收验证码、验证
# 手动跑第一期（先只生成不发，看 /api/latest）
curl -X POST 'https://daily.imjane.top/api/admin/generate?send=0' -H "Authorization: Bearer $ADMIN_TOKEN"
# 满意后发给已验证订阅者
curl -X POST 'https://daily.imjane.top/api/admin/generate' -H "Authorization: Bearer $ADMIN_TOKEN"
npx wrangler tail          # 看 cron 与发送日志
```

cron 已在 `wrangler.toml` 里，deploy 后自动生效；Dashboard → Workers → tech-daily → Settings → Triggers 可以看。

## 成本（估）

- Claude Sonnet 5.5，每种语言各生成一期，每期约 40 次搜索 + 几万 token：**约 $2–6 / 天（两版）**，一个月 $60–180。只想要一种语言，可在 `worker/src/i18n.ts` 的 `LANGS` 里去掉另一种。想省：`prompt.ts` 里把栏目减少、`digest.ts` 里 `MAX_SEARCHES` 调低，或在 `digest.ts` 的请求里加 `output_config: { effort: 'medium' }`。
- Resend 免费档每月 3,000 封（每天 100 封以内够用），之后 $20/月 5 万封。
- Workers + D1 免费档足够。

## 上线前先验证什么（花钱之前）

1. **先自己收 7 天**：只订阅自己和两三个朋友，连续跑一周，看内容是否值得每天打开、链接是否真实、日期是否准。这一步决定产品有没有价值，比任何增长动作都重要。
2. **送达率预热**：新域名别第一天就群发。前两周每天几十封以内，看 Resend 后台 bounce / complaint 率（complaint > 0.1% 就要停下来查）。Gmail 用 Postmaster Tools 看域名信誉。
3. **打开率**：Resend 开启 open tracking（Domains 设置里），健康的 newsletter 打开率 40%+；低于 25% 说明标题或时间不对。
4. **前 100 个读者**：在 X / 小红书发「我用 Claude 每天自动写一份中美 AI 日报，订阅免费」+ 一期截图；小红书用「大学生 / 创业者每天 5 分钟看懂 AI」切入。目标是看有没有人主动转发，而不是数量。
5. **退订率**：前两周退订 > 5% 就是内容问题，回到第 1 步。

## 账号归属

这是个人项目。Cloudflare / Resend / Anthropic 三个账号都用个人邮箱注册（学校邮箱 `yz5464@barnard.edu` 或个人 Gmail），不要绑公司账号或公司邮箱；代码和配置里不出现公司域名。

## 已知限制 / 未做

- `fallbacks: 'default'` 与 `web_search_20260209` 的请求形状只在本地用占位 key 验证到了 401（请求能发出），尚未用真 key 跑完一期；第一次 `generate?send=0` 请盯 `wrangler tail`。
- 没有 SMS、没有历史期列表页（D1 里都存着，加个 `/api/issues` 即可）、没有双语。
- 验证码邮件和日报都是 Resend 单域名发，没有做分域（营销 / 事务分开）；读者过万再拆。
