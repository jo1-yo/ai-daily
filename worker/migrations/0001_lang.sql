-- 迁移：给 subscribers / issues 加 lang 列，issues 唯一键改为 (issue_date, lang)。
-- 用法：npx wrangler d1 execute tech-daily --remote --file=./migrations/0001_lang.sql
-- 仅对用 2026-11-16 旧版 schema.sql 建过库的数据库执行；新库直接跑 schema.sql 即可。

ALTER TABLE subscribers ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';

CREATE TABLE issues_new (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  issue_date    TEXT    NOT NULL,
  lang          TEXT    NOT NULL DEFAULT 'en',
  title         TEXT    NOT NULL,
  content_json  TEXT    NOT NULL,
  html          TEXT    NOT NULL,
  model         TEXT,
  input_tokens  INTEGER,
  output_tokens INTEGER,
  search_count  INTEGER,
  created_at    INTEGER NOT NULL,
  sent_at       INTEGER,
  sent_count    INTEGER NOT NULL DEFAULT 0,
  UNIQUE(issue_date, lang)
);
INSERT INTO issues_new (id, issue_date, lang, title, content_json, html, model, input_tokens, output_tokens, search_count, created_at, sent_at, sent_count)
  SELECT id, issue_date, 'en', title, content_json, html, model, input_tokens, output_tokens, search_count, created_at, sent_at, sent_count FROM issues;
DROP TABLE issues;
ALTER TABLE issues_new RENAME TO issues;
