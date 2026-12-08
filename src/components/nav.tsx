"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Ana sayfa" },
  { href: "/menuler", label: "Menüler ve planlama" },
  { href: "/uretim", label: "Üretim emirleri" },
  { href: "/urunler", label: "Ürünler (yemekler)" },
  { href: "/kutuphaneler", label: "Reçete kitapları" },
  { href: "/tanimlar", label: "Kategori ve türler" },
  { href: "/malzemeler", label: "Malzemeler" },
  { href: "/fiyatlar", label: "Fiyat aktarımı" },
  { href: "/stok/durum", label: "Depo: stok durumu" },
  { href: "/girisler", label: "Depo: malzeme girişi" },
  { href: "/stok/fark", label: "Depo: sayım farkı" },
  { href: "/stok/ekstre", label: "Depo: stok ekstresi" },
  { href: "/stok", label: "Depo: ilk mevcut" },
  { href: "/ayarlar/excel", label: "Excel'den aktar" },
];

export function Nav() {
  const path = usePathname();
  // En uzun eşleşen bağlantı etkin sayılır (/stok ve /stok/durum ayrışsın)
  const activeHref = items
    .filter((i) => (i.href === "/" ? path === "/" : path === i.href || path.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="flex flex-col gap-0.5">
      {items.map((i) => {
        const active = i.href === activeHref;
        return (
          <Link
            key={i.href}
            href={i.href}
            className={`rounded-md px-3 py-2 text-sm ${active ? "bg-brand-600 font-medium text-white" : "text-stone-700 hover:bg-stone-200"}`}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
