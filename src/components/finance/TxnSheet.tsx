"use client";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../Icon";
import { CURRENCIES, PAYMENTS, catLabel, money, normDesc, type Category, type Currency, type Txn, type TxnType } from "@/lib/finance";

type Meta = { categories: Category[]; recent: string[]; memory: Record<string, string>; lastPayment: string | null; today: string };

const EVENT = "txn-sheet";
/** 打開記帳表單：不帶參數＝新增；帶一筆交易＝修改 */
export function openTxnSheet(txn?: Txn) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: txn ?? null }));
}

/** 右下角「＋」只出現在底部沒有其他按鈕的頁面 */
const FAB_PATHS = ["/", "/history", "/ja", "/en", "/review", "/mistakes"];

const KIND_ORDER = ["Variable", "Fixed", "Irregular"] as const;
const KIND_LABEL: Record<string, string> = { Variable: "日常", Fixed: "固定", Irregular: "不定期" };

type Form = { type: TxnType; amount: string; currency: Currency; description: string; categoryId: string; payment: string; date: string };

function blank(meta: Meta | null): Form {
  return { type: "Expense", amount: "", currency: "JPY", description: "", categoryId: "", payment: meta?.lastPayment ?? "", date: meta?.today ?? "" };
}

export function TxnSheetHost() {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Txn | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(blank(null));
  /** 類別是使用者自己選的（不要再被項目名稱記憶蓋掉） */
  const [picked, setPicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const loadMeta = useCallback(async () => {
    setMetaError(null);
    try {
      const r = await fetch("/api/finance/meta", { cache: "no-store" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
      setMeta(data);
      return data as Meta;
    } catch (e) {
      setMetaError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }, []);

  useEffect(() => {
    const onOpen = async (e: Event) => {
      const txn = (e as CustomEvent<Txn | null>).detail;
      setEditing(txn);
      setError(null);
      setOpen(true);
      const m = meta ?? (await loadMeta());
      if (txn) {
        setForm({
          type: txn.type === "Income" ? "Income" : "Expense",
          amount: String(txn.amount),
          currency: CURRENCIES.includes(txn.currency as Currency) ? (txn.currency as Currency) : "JPY",
          description: txn.description,
          categoryId: txn.categoryId ?? "",
          payment: txn.payment ?? "",
          date: txn.date,
        });
        setPicked(true);
      } else {
        setForm(blank(m));
        setPicked(false);
        // 等畫面出來再把游標放到金額
        setTimeout(() => amountRef.current?.focus(), 50);
      }
    };
    window.addEventListener(EVENT, onOpen);
    return () => window.removeEventListener(EVENT, onOpen);
  }, [meta, loadMeta]);

  // 打開時鎖住背景捲動；Esc 關閉
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));
  // 項目名稱和以前記過的一樣：自動帶上次的類別
  const onDescription = (description: string) => {
    const remembered = meta?.memory[normDesc(description)];
    set(!picked && remembered ? { description, categoryId: remembered } : { description });
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const body = { ...form, categoryId: form.categoryId || null, payment: form.payment || null, ...(editing ? { id: editing.id } : {}) };
      const r = await fetch("/api/finance/txn", {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
      setOpen(false);
      setToast(`${editing ? "已修改" : "已記一筆"}：${money(Number(form.amount.replace(/[,，]/g, "")), form.currency)}`);
      // 記憶更新：這次的類別、付款方式下次直接帶
      setMeta((m) =>
        m && {
          ...m,
          lastPayment: form.type === "Expense" && form.payment ? form.payment : m.lastPayment,
          recent: form.categoryId ? [form.categoryId, ...m.recent.filter((id) => id !== form.categoryId)].slice(0, 4) : m.recent,
          memory: form.description && form.categoryId ? { ...m.memory, [normDesc(form.description)]: form.categoryId } : m.memory,
        },
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const cats = meta?.categories ?? [];
  const chips = (meta?.recent ?? []).flatMap((id) => cats.filter((c) => c.id === id)).slice(0, 4);
  const amountOk = Number(form.amount.replace(/[,，]/g, "")) > 0;
  const showFab = FAB_PATHS.includes(path);

  return (
    <>
      {showFab && (
        <button
          type="button"
          onClick={() => openTxnSheet()}
          aria-label="記一筆帳"
          className={`fixed right-4 z-30 grid size-14 place-items-center rounded-full bg-accent text-on-accent shadow-cta md:right-[max(1rem,calc(50%-380px+1rem))] ${
            path === "/" ? "bottom-[calc(49px+env(safe-area-inset-bottom)+84px)]" : "bottom-[calc(49px+env(safe-area-inset-bottom)+16px)]"
          }`}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      )}

      {toast && (
        <div role="status" className="fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-50 mx-auto w-fit rounded-full bg-ink px-4 py-2 text-sm font-semibold text-bg shadow-cta">
          {toast}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div
            role="dialog"
            aria-label={editing ? "修改這筆帳" : "記一筆帳"}
            className="mx-auto max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[24px] bg-card px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-sheet"
          >
            <div className="mb-3 flex items-center">
              <h2 className="text-[17px] font-bold">{editing ? "修改這筆帳" : "記一筆"}</h2>
              {editing && (
                <a href={editing.url} target="_blank" rel="noreferrer" className="ml-3 text-sm font-semibold text-accent">
                  在 Notion 開啟 ↗
                </a>
              )}
              <button type="button" onClick={() => setOpen(false)} aria-label="關閉" className="-mr-2 ml-auto grid size-11 place-items-center text-muted">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            {metaError && (
              <p className="mb-3 rounded-xl bg-bad-soft px-3 py-2 text-[13px] text-bad">
                讀不到類別：{metaError}。請確認 Notion 的 Finance databases 頁有加這個 integration 的連線。
                <button type="button" onClick={loadMeta} className="ml-1 font-bold underline">
                  重試
                </button>
              </p>
            )}

            <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-card-2 p-1 text-sm font-semibold">
              {(["Expense", "Income"] as const).map((t) => (
                <button key={t} type="button" onClick={() => set({ type: t })} aria-pressed={form.type === t} className={`h-9 rounded-lg ${form.type === t ? "bg-card text-ink shadow-card" : "text-muted"}`}>
                  {t === "Expense" ? "支出" : "收入"}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex shrink-0 rounded-xl bg-card-2 p-1 text-sm font-bold">
                {CURRENCIES.map((c) => (
                  <button key={c} type="button" onClick={() => set({ currency: c })} aria-pressed={form.currency === c} className={`h-11 w-12 rounded-lg ${form.currency === c ? "bg-card text-ink shadow-card" : "text-muted"}`}>
                    {c === "JPY" ? "¥" : "NT$"}
                  </button>
                ))}
              </div>
              <input
                ref={amountRef}
                inputMode="decimal"
                enterKeyHint="next"
                aria-label="金額"
                placeholder="0"
                value={form.amount}
                onChange={(e) => set({ amount: e.target.value.replace(/[^\d.,，]/g, "") })}
                className="h-[52px] min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-right text-[26px] font-bold tabular-nums outline-none focus:border-accent"
              />
            </div>

            <label className="mt-3 block">
              <span className="label">項目</span>
              <input
                value={form.description}
                onChange={(e) => onDescription(e.target.value)}
                placeholder="例：ラーメン、セブン"
                enterKeyHint="done"
                className="mt-1 h-12 w-full rounded-xl border border-line bg-bg px-3 text-base outline-none focus:border-accent"
              />
            </label>

            <div className="mt-3">
              <span className="label">類別</span>
              {chips.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {chips.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        set({ categoryId: form.categoryId === c.id ? "" : c.id });
                        setPicked(true);
                      }}
                      aria-pressed={form.categoryId === c.id}
                      className={`h-9 rounded-full border px-3 text-sm font-semibold ${form.categoryId === c.id ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink-2"}`}
                    >
                      {catLabel(c.name)}
                    </button>
                  ))}
                </div>
              )}
              <select
                aria-label="類別（全部）"
                value={form.categoryId}
                onChange={(e) => {
                  set({ categoryId: e.target.value });
                  setPicked(true);
                }}
                className="mt-1.5 h-12 w-full rounded-xl border border-line bg-bg px-3 text-base outline-none focus:border-accent"
              >
                <option value="">（不選＝待分類）</option>
                {KIND_ORDER.map((k) => {
                  const list = cats.filter((c) => c.kind === k);
                  return list.length ? (
                    <optgroup key={k} label={KIND_LABEL[k]}>
                      {list.map((c) => (
                        <option key={c.id} value={c.id}>
                          {catLabel(c.name)}（{c.name}）
                        </option>
                      ))}
                    </optgroup>
                  ) : null;
                })}
                {cats
                  .filter((c) => !c.kind)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {catLabel(c.name)}
                    </option>
                  ))}
              </select>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="block">
                <span className="label">付款方式</span>
                <select value={form.payment} onChange={(e) => set({ payment: e.target.value })} className="mt-1 h-12 w-full rounded-xl border border-line bg-bg px-3 text-base outline-none focus:border-accent">
                  <option value="">（不填）</option>
                  {PAYMENTS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">日期</span>
                <input type="date" value={form.date} max={meta?.today} onChange={(e) => set({ date: e.target.value })} className="mt-1 h-12 w-full rounded-xl border border-line bg-bg px-3 text-base outline-none focus:border-accent" />
              </label>
            </div>

            {error && <p className="mt-3 text-sm font-semibold text-bad">沒有存到：{error}</p>}

            <button type="button" onClick={save} disabled={!amountOk || !form.date || saving} className="btn-primary mt-4 w-full disabled:opacity-40">
              <Icon name="check" size={22} stroke={2.6} />
              {saving ? "儲存中…" : editing ? "儲存修改" : "記下來"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** 一般按鈕：打開記帳表單（server component 裡用） */
export function AddTxnButton({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={() => openTxnSheet()} className={className}>
      {children}
    </button>
  );
}

/** 點一筆交易打開修改 */
export function EditTxnButton({ txn, className, children }: { txn: Txn; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={() => openTxnSheet(txn)} className={className}>
      {children}
    </button>
  );
}
