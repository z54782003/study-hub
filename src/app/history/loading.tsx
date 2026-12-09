/**
 * 紀錄頁換日期／月份時的載入畫面。故意做得很高：載入畫面比原本的頁面短的話，
 * 瀏覽器會把捲動位置夾回最上面（點月曆的日期就跳到頁首，2026-12-10）。
 */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="載入中" className="min-h-[300vh] animate-pulse space-y-3 pt-12">
      <div className="h-8 w-40 rounded-lg bg-card-2" />
      <div className="h-4 w-56 rounded bg-card-2" />
      <div className="h-28 rounded-2xl bg-card-2" />
      <div className="h-28 rounded-2xl bg-card-2" />
      <div className="h-28 rounded-2xl bg-card-2" />
    </div>
  );
}
