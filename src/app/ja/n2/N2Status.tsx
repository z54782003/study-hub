"use client";
import { useState } from "react";
import { N2_STATUSES } from "@/lib/n2";

/** 熟悉度按鈕：點了先變、再寫回 Notion，失敗改回並提示 */
export function N2Status({ id, status }: { id: string; status: string | null }) {
  const [cur, setCur] = useState(status ?? "未學");
  const [error, setError] = useState("");
  const pick = async (s: string) => {
    if (s === cur) return;
    const prev = cur;
    setCur(s);
    setError("");
    const r = await fetch("/api/n2", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, status: s }) }).catch(() => null);
    if (!r?.ok) {
      setCur(prev);
      setError("沒存到 Notion，請再按一次");
    }
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="熟悉度">
        {N2_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === cur}
            onClick={() => pick(s)}
            className={`h-9 rounded-full border px-3 text-[13px] font-semibold ${s === cur ? (s === "忘記" ? "border-bad bg-bad-soft text-bad" : "border-accent bg-accent-soft text-accent") : "border-line bg-card text-ink-2"}`}
          >
            {s}
          </button>
        ))}
      </div>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}
