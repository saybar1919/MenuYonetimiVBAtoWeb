import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { librariesTree } from "@/lib/catalog";
import { EditMenuForm, SlotsForm } from "../forms";
import { addSlot, deleteSlot } from "@/app/actions/menus";

export default async function MenuPage({ params }: PageProps<"/menuler/[id]">) {
  const id = Number((await params).id);
  const menu = await db.menu.findUnique({
    where: { id },
    include: { slots: { orderBy: { sort: "asc" }, include: { _count: { select: { items: true } } } } },
  });
  if (!menu) notFound();
  const [libraries, categories] = await Promise.all([librariesTree(), db.category.findMany({ orderBy: { sort: "asc" } })]);
  return (
    <div className="max-w-5xl">
      <PageHeader
        title={menu.name}
        back={{ href: "/menuler", label: "Menüler" }}
        actions={
          <Link href={`/menuler/${menu.id}/plan`} className="btn btn-primary">
            Planlamaya git
          </Link>
        }
      />
      <div className="card mb-6">
        <EditMenuForm
          libraries={libraries}
          menu={{
            id: menu.id,
            name: menu.name,
            institution: menu.institution,
            meal: menu.meal,
            listName: menu.listName,
            libraryId: menu.libraryId,
            active: menu.active,
          }}
        />
      </div>
      <h2 className="mb-1 font-semibold">Çeşitler (planlama tablosunun sütunları)</h2>
      <p className="mb-2 text-sm text-stone-600">Her çeşitte yalnız seçilen kategorideki ürünler listelenir.</p>
      <div className="card mb-3">
        <SlotsForm
          menuId={menu.id}
          categories={categories}
          slots={menu.slots.map((s) => ({ id: s.id, label: s.label, categoryId: s.categoryId }))}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <form action={addSlot}>
          <input type="hidden" name="menuId" value={menu.id} />
          <button className="btn btn-sm">+ Çeşit ekle</button>
        </form>
        {menu.slots
          .filter((s) => s._count.items === 0)
          .map((s) => (
            <form key={s.id} action={deleteSlot}>
              <input type="hidden" name="id" value={s.id} />
              <button className="btn btn-sm btn-danger">&quot;{s.label}&quot; sütununu sil</button>
            </form>
          ))}
        <span className="text-xs text-stone-500">Yalnız hiç kullanılmamış çeşitler silinebilir.</span>
      </div>
    </div>
  );
}
