import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/nav";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Menü Yönetimi",
  description: "Catering menü planlama, reçete ve maliyet yönetimi",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr">
      <body className="min-h-screen">
        <div className="flex min-h-screen">
          <aside className="w-56 shrink-0 border-r border-stone-200 bg-stone-100 p-3 print:hidden">
            <div className="mb-4 px-3 pt-1 text-base font-bold text-brand-800">Menü Yönetimi</div>
            <Nav />
          </aside>
          <main className="min-w-0 flex-1 p-6">{children}</main>
        </div>
      </body>
    </html>
  );
}
