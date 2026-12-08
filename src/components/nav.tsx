"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = { href: string; label: string };
type Group = { title: string; items: Item[] };

const entries: (Item | Group)[] = [
  { href: "/", label: "Ana sayfa" },
  { href: "/menuler", label: "Menüler ve planlama" },
  { href: "/uretim", label: "Üretim emirleri" },
  {
    title: "Yemek ve reçeteler",
    items: [
      { href: "/urunler", label: "Ürünler (yemekler)" },
      { href: "/kutuphaneler", label: "Reçete kitapları" },
      { href: "/tanimlar", label: "Kategori ve türler" },
    ],
  },
  {
    title: "Malzeme Yönetimi",
    items: [
      { href: "/malzemeler", label: "Malzeme kartları" },
      { href: "/fiyatlar", label: "Fiyat aktarımı" },
      { href: "/stok/durum", label: "Stok durumu" },
      { href: "/stok/ekstre", label: "Stok ekstresi" },
      { href: "/girisler", label: "Malzeme girişi" },
      { href: "/stok/fark", label: "Sayım farkı" },
      { href: "/stok", label: "İlk mevcut" },
    ],
  },
  { href: "/ayarlar/excel", label: "Excel'den aktar" },
];

const allItems = entries.flatMap((e) => ("items" in e ? e.items : [e]));

export function Nav() {
  const path = usePathname();
  // En uzun eşleşen bağlantı etkin sayılır (/stok ve /stok/durum ayrışsın)
  const activeHref = allItems
    .filter((i) => (i.href === "/" ? path === "/" : path === i.href || path.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="flex flex-col gap-0.5">
      {entries.map((e) =>
        "items" in e ? (
          <NavGroup key={e.title} group={e} activeHref={activeHref} />
        ) : (
          <NavLink key={e.href} item={e} active={e.href === activeHref} />
        ),
      )}
    </nav>
  );
}

function NavLink({ item, active, indent }: { item: Item; active: boolean; indent?: boolean }) {
  return (
    <Link
      href={item.href}
      className={`rounded-md py-2 text-sm ${indent ? "pl-6 pr-3" : "px-3"} ${active ? "bg-brand-600 font-medium text-white" : "text-stone-700 hover:bg-stone-200"}`}
    >
      {item.label}
    </Link>
  );
}

function NavGroup({ group, activeHref }: { group: Group; activeHref?: string }) {
  const containsActive = group.items.some((i) => i.href === activeHref);
  // Kullanıcı açıp kapatmadıysa: içinde bulunulan sayfa varsa açık
  const [toggled, setToggled] = useState<boolean | null>(null);
  const isOpen = toggled ?? containsActive;
  return (
    <div>
      <button
        type="button"
        onClick={() => setToggled(!isOpen)}
        className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-stone-700 hover:bg-stone-200"
        aria-expanded={isOpen}
      >
        <span className={containsActive ? "font-semibold text-brand-700" : ""}>{group.title}</span>
        <span className="text-xs text-stone-400">{isOpen ? "▾" : "▸"}</span>
      </button>
      {isOpen && (
        <div className="flex flex-col gap-0.5">
          {group.items.map((i) => (
            <NavLink key={i.href} item={i} active={i.href === activeHref} indent />
          ))}
        </div>
      )}
    </div>
  );
}
