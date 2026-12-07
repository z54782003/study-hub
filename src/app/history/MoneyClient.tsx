"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { catLabel, type Category } from "@/lib/finance";

async function post(url: string, method: string, body: unknown) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
}

/** 待分類：直接選類別 */
export function CategoryPicker({ txnId, categories }: { txnId: string; categories: Category[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end">
      <select
        aria-label="選類別"
        defaultValue=""
        disabled={busy}
        onChange={async (e) => {
          const id = e.target.value;
          if (!id) return;
          setBusy(true);
          setError(null);
          try {
            await post("/api/finance/txn", "PATCH", { id: txnId, categoryId: id });
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
            e.target.value = "";
          } finally {
            setBusy(false);
          }
        }}
        className="h-10 max-w-40 rounded-lg border border-line bg-bg px-2 text-base"
      >
        <option value="">選類別…</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {catLabel(c.name)}
          </option>
        ))}
      </select>
      {error && <span className="mt-1 text-xs text-bad">{error}</span>}
    </span>
  );
}

/** 帳單繳了沒（寫回 Card statements 的 Paid） */
export function PaidToggle({ id, paid }: { id: string; paid: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(paid);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={busy}
      onClick={async () => {
        const next = !on;
        setOn(next);
        setBusy(true);
        try {
          await post("/api/finance/statement", "POST", { id, paid: next });
          router.refresh();
        } catch {
          setOn(!next);
        } finally {
          setBusy(false);
        }
      }}
      className={`h-9 shrink-0 rounded-full border px-3 text-sm font-bold ${on ? "border-ok bg-ok-soft text-ok" : "border-line text-ink-2"}`}
    >
      {on ? "已繳 ✓" : "標成已繳"}
    </button>
  );
}
