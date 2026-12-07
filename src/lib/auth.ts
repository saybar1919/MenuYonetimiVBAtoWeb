/** Basit tek şifreli giriş. APP_PASSWORD tanımlı değilse giriş istenmez. */
export const SESSION_COOKIE = "menu_oturum";

export async function sessionToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`menu-yonetimi:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function authEnabled(): boolean {
  return !!process.env.APP_PASSWORD;
}
