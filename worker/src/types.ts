export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  FROM_EMAIL: string;
  SITE_URL: string;
  ALLOWED_ORIGINS: string;
  MODEL: string;
  ALERT_EMAIL?: string;
  RESEND_API_KEY: string;
  ANTHROPIC_API_KEY: string;
  ADMIN_TOKEN?: string;
  DEV_ECHO_CODE?: string;
}

export interface DigestItem {
  title: string;
  summary: string;
  takeaway: string;      // 💡 意味着什么
  source_url: string;
  source_date: string;   // YYYY-MM-DD
  try_url?: string;      // 🔗 去试试（可选）
}

export interface DigestSection {
  heading: string;
  items: DigestItem[];
}

import type { Lang } from './i18n';

export interface Digest {
  lang: Lang;
  date: string;          // YYYY-MM-DD
  title: string;
  intro?: string;        // 一句话总览
  sections: DigestSection[];
}

export interface SubscriberRow {
  id: number;
  email: string;
  status: 'pending' | 'verified' | 'unsubscribed';
  lang: Lang;
  code_hash: string | null;
  code_expires_at: number | null;
  code_attempts: number;
  unsubscribe_token: string | null;
}

export interface IssueRow {
  id: number;
  issue_date: string;
  lang: Lang;
  title: string;
  content_json: string;
  html: string;
  model: string | null;
  created_at: number;
  sent_at: number | null;
  sent_count: number;
}
