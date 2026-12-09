import Link from "next/link";
import { Icon } from "@/components/Icon";
import { AddTxnButton, EditTxnButton } from "@/components/finance/TxnSheet";
import { catLabel, groupByDay, money, monthSummary, yen, type Category } from "@/lib/finance";
import { getCategories, getStatements, monthTxns } from "@/lib/financeData";
import { formatJP } from "@/lib/dates";
import { shiftMonth } from "@/lib/history";
import { CategoryPicker, PaidToggle } from "./MoneyClient";

const KIND_LABEL: Record<string, string> = { Variable: "日常", Fixed: "固定", Irregular: "不定期" };

export async function MoneyTab({ month, thisMonth }: { month: string; thisMonth: string }) {
  let data: Awaited<ReturnType<typeof load>>;
  try {
    data = await load(month);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return (
      <p className="card p-4 text-[13px] leading-relaxed text-ink-2">
        讀不到 Life Planner 的記帳資料。請在 Notion 的「Finance databases」頁加上這個 integration 的連線（右上角 ⋯ → Connections）。
        <span className="mt-1 block text-xs text-muted">{msg}</span>
      </p>
    );
  }
  const { cats, txns, statements } = data;
  const sum = monthSummary(txns, cats);
  const catOf = (id: string | null) => cats.find((c) => c.id === id);
  const days = groupByDay(txns);
  const [y, mo] = month.split("-").map(Number);
  const tab = (m: string) => `/history?tab=money&m=${m}`;
  const isThis = month === thisMonth;
  const budgetAll = sum.rows.filter((r) => r.kind === "Variable" && r.budget);
  // 還沒花的日常類別收成一行，不佔版面
  const budgetRows = budgetAll.filter((r) => r.spent > 0);
  const untouched = budgetAll.filter((r) => r.spent === 0);
  const otherRows = sum.rows.filter((r) => !(r.kind === "Variable" && r.budget) && r.spent > 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center">
        <Link href={tab(shiftMonth(month, -1))} scroll={false} data-keep-scroll aria-label="上個月" className="grid size-11 place-items-center text-accent">
          <Icon name="back" stroke={2.2} />
        </Link>
        <h2 className="flex-1 text-center text-[17px] font-bold tabular-nums">
          {y} 年 {mo} 月
        </h2>
        {!isThis ? (
          <Link href={tab(shiftMonth(month, 1))} scroll={false} data-keep-scroll aria-label="下個月" className="grid size-11 place-items-center text-accent">
            <Icon name="chevron" stroke={2.2} />
          </Link>
        ) : (
          <span className="size-11" />
        )}
      </div>

      <section className="grid grid-cols-3 gap-2 text-center">
        {[
          { label: "支出", value: yen(sum.spent) },
          { label: "日常預算剩", value: sum.budgetLeft == null ? "—" : yen(sum.budgetLeft), bad: (sum.budgetLeft ?? 0) < 0 },
          { label: "收入", value: yen(sum.income) },
        ].map((s) => (
          <div key={s.label} className="card px-1 py-3">
            <div className={`text-[17px] font-bold tabular-nums ${s.bad ? "text-bad" : ""}`}>{s.value}</div>
            <div className="text-xs text-muted">{s.label}</div>
          </div>
        ))}
      </section>

      {isThis && statements.length > 0 && (
        <section aria-label="信用卡帳單" className="card p-4">
          <h2 className="text-[15px] font-bold">信用卡帳單</h2>
          <ul className="mt-2 divide-y divide-line">
            {statements.map((s) => (
              <li key={s.id} className="flex items-center gap-2 py-2.5">
                <a href={s.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {s.name || s.card}
                    {s.amount != null && <span className="ml-1.5 tabular-nums">{money(s.amount, "TWD")}</span>}
                  </span>
                  <span className="block text-xs text-muted">
                    {s.due ? `${formatJP(s.due)} 繳款` : "還沒填繳款日"}
                    {s.check && (
                      <span className={`ml-1.5 font-semibold ${/match/i.test(s.check) ? "text-ok" : "text-due"}`}>
                        ・{/match/i.test(s.check) ? "對帳一致" : `對帳差 ${s.difference != null ? money(Math.abs(s.difference), "TWD") : s.check}`}
                      </span>
                    )}
                  </span>
                </a>
                <PaidToggle id={s.id} paid={s.paid} />
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted">對帳：在 Notion 的 Card statements 新增一筆、拖進帳單，用 Finance 頁的 Notion AI 提示詞。</p>
        </section>
      )}

      {sum.unsorted.length > 0 && (
        <section aria-label="待分類" className="card p-4">
          <h2 className="text-[15px] font-bold">
            待分類 <span className="text-sm font-medium text-muted">{sum.unsorted.length} 筆</span>
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {sum.unsorted.map((t) => (
              <li key={t.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{t.description || "（未命名）"}</span>
                  <span className="text-xs text-muted tabular-nums">
                    {formatJP(t.date)}・{money(t.amount, t.currency)}
                  </span>
                </span>
                <CategoryPicker txnId={t.id} categories={cats} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="各類別" className="card p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[15px] font-bold">各類別</h2>
          {sum.budgetTotal > 0 && <span className="text-xs text-muted tabular-nums">日常預算 {yen(sum.budgetTotal)}</span>}
        </div>
        {sum.spent === 0 ? (
          <p className="mt-2 text-sm text-muted">這個月還沒有支出。</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {budgetRows.map((r) => {
              const pct = Math.min((r.spent / (r.budget ?? 1)) * 100, 100);
              const over = (r.left ?? 0) < 0;
              return (
                <li key={r.id}>
                  <span className="flex items-baseline gap-2 text-sm">
                    <span className="min-w-0 flex-1 font-semibold">{catLabel(r.name)}</span>
                    <span className="shrink-0 tabular-nums">
                      {yen(r.spent)}
                      <span className="text-muted"> / {yen(r.budget ?? 0)}</span>
                    </span>
                  </span>
                  <span className="mt-1 block h-2 overflow-hidden rounded-full bg-card-2">
                    <span className={`block h-full rounded-full ${over ? "bg-bad" : pct >= 80 ? "bg-due" : "bg-ok"}`} style={{ width: `${pct}%` }} />
                  </span>
                  <span className={`mt-0.5 block text-right text-xs tabular-nums ${over ? "font-semibold text-bad" : "text-muted"}`}>
                    {over ? `超過 ${yen(-(r.left ?? 0))}` : `剩 ${yen(r.left ?? 0)}`}
                  </span>
                </li>
              );
            })}
            {untouched.length > 0 && (
              <li className="text-xs text-muted">
                還沒花：{untouched.map((r) => catLabel(r.name)).join("、")}（共 {yen(untouched.reduce((n, r) => n + (r.budget ?? 0), 0))}）
              </li>
            )}
            {otherRows.length > 0 && (
              <li className="border-t border-line pt-3">
                <span className="label">不算進日常預算</span>
                <ul className="mt-1.5 space-y-1 text-sm">
                  {otherRows.map((r) => (
                    <li key={r.id} className="flex justify-between gap-2">
                      <span>
                        {catLabel(r.name)}
                        {r.kind && <span className="ml-1 text-xs text-muted">{KIND_LABEL[r.kind]}</span>}
                      </span>
                      <span className="tabular-nums">{yen(r.spent)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            )}
          </ul>
        )}
      </section>

      <section aria-label="交易">
        <div className="mb-2 flex items-center">
          <h2 className="font-semibold">交易</h2>
          <AddTxnButton className="ml-auto flex h-9 items-center rounded-full bg-accent-soft px-3 text-sm font-bold text-accent">＋ 記一筆</AddTxnButton>
        </div>
        {days.length === 0 ? (
          <p className="text-sm text-muted">這個月還沒有記帳。</p>
        ) : (
          <div className="space-y-3">
            {days.map((g) => (
              <div key={g.day}>
                <div className="mb-1 flex justify-between px-1 text-xs font-semibold text-muted">
                  <span>{formatJP(g.day)}</span>
                  {g.spent > 0 && <span className="tabular-nums">{yen(g.spent)}</span>}
                </div>
                <ul className="card divide-y divide-line overflow-hidden">
                  {g.items.map((t) => {
                    const c = catOf(t.categoryId);
                    return (
                      <li key={t.id}>
                        <EditTxnButton txn={t} className="flex w-full items-center gap-2 px-4 py-2.5 text-left">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{t.description || "（未命名）"}</span>
                            <span className="block truncate text-xs text-muted">
                              {c ? catLabel(c.name) : t.type === "Income" ? "收入" : <span className="text-due">待分類</span>}
                              {t.payment && `・${t.payment}`}
                            </span>
                          </span>
                          <span className={`shrink-0 text-right text-sm font-bold tabular-nums ${t.type === "Income" ? "text-ok" : ""}`}>
                            {t.type === "Income" ? "+" : ""}
                            {money(t.amount, t.currency)}
                            {t.currency !== "JPY" && <span className="block text-[11px] font-medium text-muted">≈ {yen(t.jpy)}</span>}
                          </span>
                        </EditTxnButton>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs text-muted">點一筆可以修改；要刪除請在 Notion 刪。</p>
      </section>
    </div>
  );
}

async function load(month: string): Promise<{ cats: Category[]; txns: Awaited<ReturnType<typeof monthTxns>>; statements: Awaited<ReturnType<typeof getStatements>> }> {
  const [cats, txns, statements] = await Promise.all([getCategories(), monthTxns(month), getStatements().catch(() => [])]);
  return { cats, txns, statements };
}
