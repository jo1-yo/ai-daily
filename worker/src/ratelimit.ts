import type { Env } from './types';

/**
 * 固定窗口限流，存 D1。返回 true 表示放行。
 * key 示例：ip:1.2.3.4:subscribe、email:a@b.com:verify
 */
export async function allow(env: Env, key: string, limit: number, windowSec: number): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare('SELECT window_start, count FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ window_start: number; count: number }>();

  if (!row || now - row.window_start >= windowSec) {
    await env.DB.prepare(
      'INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1) ' +
        'ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1',
    )
      .bind(key, now)
      .run();
    return true;
  }
  if (row.count >= limit) return false;
  await env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}

/** 顺手清理过期的限流行（每次 cron 跑一遍即可）。 */
export async function sweep(env: Env): Promise<void> {
  const cutoff = Math.floor(Date.now() / 1000) - 24 * 3600;
  await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(cutoff).run();
}
