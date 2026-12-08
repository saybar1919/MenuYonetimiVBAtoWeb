import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionToken } from "@/lib/auth";

export const metadata = { title: "Giriş – Menü Yönetimi" };

async function login(formData: FormData) {
  "use server";
  const password = process.env.APP_PASSWORD ?? "";
  const given = String(formData.get("sifre") ?? "");
  const back = String(formData.get("donus") ?? "/");
  if (!password || given !== password) redirect(`/giris?hata=1&donus=${encodeURIComponent(back)}`);
  (await cookies()).set(SESSION_COOKIE, await sessionToken(password), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
  redirect(back.startsWith("/") && !back.startsWith("//") ? back : "/");
}

export default async function GirisPage({ searchParams }: PageProps<"/giris">) {
  const sp = await searchParams;
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <form action={login} className="card w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold">Menü Yönetimi</h1>
        <input type="hidden" name="donus" value={String(sp.donus ?? "/")} />
        <label className="block">
          <span className="label">Şifre</span>
          <input name="sifre" type="password" className="input" autoFocus required />
        </label>
        {sp.hata && <p className="text-sm text-red-600">Şifre hatalı.</p>}
        <button className="btn btn-primary w-full">Giriş yap</button>
      </form>
    </div>
  );
}
