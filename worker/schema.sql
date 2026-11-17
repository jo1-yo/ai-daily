-- Tech Daily D1 schema。幂等，可重复执行。
-- 已经用旧版 schema 建过库的，改跑 migrations/0001_lang.sql。

CREATE TABLE IF NOT EXISTS subscribers (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  email             TEXT    NOT NULL UNIQUE,            -- 小写
  status            TEXT    NOT NULL DEFAULT 'pending', -- pending | verified | unsubscribed
  lang              TEXT    NOT NULL DEFAULT 'en',      -- en | zh，订阅者选择的日报语言
  code_hash         TEXT,                               -- SHA-256(email:code)
  code_expires_at   INTEGER,                            -- unix 秒
  code_attempts     INTEGER NOT NULL DEFAULT 0,         -- 本轮验证码错误次数
  unsubscribe_token TEXT    UNIQUE,
  created_at        INTEGER NOT NULL,
  verified_at       INTEGER,
  unsubscribed_at   INTEGER,
  last_sent_at      INTEGER
);
CREATE INDEX IF NOT EXISTS idx_subscribers_status ON subscribers(status);

CREATE TABLE IF NOT EXISTS issues (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  issue_date    TEXT    NOT NULL,         -- YYYY-MM-DD
  lang          TEXT    NOT NULL DEFAULT 'en', -- en | zh，每天每种语言各一期
  title         TEXT    NOT NULL,
  content_json  TEXT    NOT NULL,         -- 结构化日报（sections/items）
  html          TEXT    NOT NULL,         -- 渲染好的邮件/网页正文
  model         TEXT,
  input_tokens  INTEGER,
  output_tokens INTEGER,
  search_count  INTEGER,
  created_at    INTEGER NOT NULL,
  sent_at       INTEGER,
  sent_count    INTEGER NOT NULL DEFAULT 0,
  UNIQUE(issue_date, lang)
);

-- 固定窗口限流：key 形如 ip:1.2.3.4:subscribe 或 email:xx@yy:verify
CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT    PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);

-- 发送日志（排查投递问题）
CREATE TABLE IF NOT EXISTS send_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  issue_id    INTEGER,
  batch_index INTEGER,
  recipients  INTEGER,
  ok          INTEGER NOT NULL,
  detail      TEXT,
  created_at  INTEGER NOT NULL
);
