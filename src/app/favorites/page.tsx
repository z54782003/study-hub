import { redirect } from "next/navigation";
import { favTab } from "@/lib/favorites";

/** 收藏搬到紀錄頁的「收藏」分頁（2026-12-17）；舊網址轉過去 */
export default async function FavoritesPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  redirect(`/history?tab=fav&t=${favTab((await searchParams).t)}`);
}
