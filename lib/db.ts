// 서버 전용 Supabase 클라이언트. 서버 라우트에서만 부른다. 브라우저 코드에서 이 파일을 가져오지 않는다.
// 키는 환경변수에서만 읽고, NEXT_PUBLIC_을 붙이지 않는다.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function isDbConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function db(): SupabaseClient {
  if (typeof window !== "undefined") throw new Error("lib/db.ts는 서버에서만 쓴다");
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("DB is not configured");
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}
