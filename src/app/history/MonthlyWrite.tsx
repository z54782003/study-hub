"use client";
import { useState } from "react";

/** 把這個月的數字寫進 Monthly Review 的頁面（再按一次會更新那一塊） */
export function MonthlyWrite({ month, label }: { month: string; label: string }) {
  const [state, setState] = useState<{ busy: boolean; url?: string; error?: string }>({ busy: false });
  const write = async () => {
    setState({ busy: true });
    try {
      const r = await fetch("/api/monthly", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ month }) });
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      setState(r.ok && j.url ? { busy: false, url: j.url } : { busy: false, error: j.error ?? `回應 ${r.status}` });
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : "網路錯誤" });
    }
  };
  return (
    <div className="mt-3 border-t border-line pt-3">
      <button type="button" onClick={write} disabled={state.busy} className="w-full rounded-xl border border-line py-2.5 text-sm font-semibold disabled:opacity-60">
        {state.busy ? "寫入中…" : state.url ? "再寫一次（更新數字）" : `寫進 Monthly Review（${label}）`}
      </button>
      {state.url && (
        <p className="mt-2 text-center text-xs text-ok">
          已寫進 Notion・
          <a href={state.url} target="_blank" rel="noreferrer" className="underline">
            打開那一頁
          </a>
        </p>
      )}
      {state.error && <p className="mt-2 text-xs text-bad">{state.error}</p>}
    </div>
  );
}
