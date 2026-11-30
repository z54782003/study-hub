import { FORM_LABEL, conjugate, groupRule, type VerbForm } from "@/lib/conjugate";
import type { Group } from "./groups";

// 總整理的例字：G1 書く、G2 食べる、G3 する・来る
const EX = {
  G1: [{ dict: "書く", reading: "かく", cls: "五段" as const }],
  G2: [{ dict: "食べる", reading: "たべる", cls: "一段" as const }],
  G3: [
    { dict: "する", reading: "する", cls: "サ変" as const },
    { dict: "来る", reading: "くる", cls: "カ変" as const },
  ],
};
const GROUP_NAME: Record<Group, string> = { G1: "G1 五段", G2: "G2 一段", G3: "G3 不規則" };

/** 規則說明：括號裡只是重複例字的（書ける）拿掉；G3 只有固定的字，看例字就好 */
const ruleText = (g: Group, f: VerbForm, ex: string) =>
  g === "G3"
    ? ""
    : groupRule(f, g)
        .join("／")
        .replace(/（([^（）]+)）/g, (m, inner: string) => (ex.split("・").some((e) => inner === e || inner.endsWith(`→${e}`)) ? "" : m));

const examples = (g: Group, f: VerbForm) =>
  EX[g]
    .map((v) => conjugate(v, f)?.word)
    .filter(Boolean)
    .join("・");

/**
 * 動詞變化表最上面的「全部的形怎麼變」：每個形一列、G1／G2／G3 各一格（例字＋規則），
 * 點一列就切到那個形。規則文字和例字都從 conjugate.ts 來，改規則這裡會跟著變。
 */
export function RuleSummary({ form, order, untaught, onPick }: { form: VerbForm; order: VerbForm[]; untaught: VerbForm[]; onPick: (f: VerbForm) => void }) {
  return (
    <details className="card mb-3 overflow-hidden">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 text-[15px] font-bold">
        總整理
        <span className="ml-auto text-xs font-medium text-muted">照教過的順序・點一列切換</span>
      </summary>
      <div className="border-t border-line">
        <div className="grid grid-cols-[3.6rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 bg-card-2 px-3 py-1.5 text-[11px] font-bold text-muted" lang="ja">
          <span>形</span>
          {(["G1", "G2", "G3"] as const).map((g) => (
            <span key={g}>
              {GROUP_NAME[g]}
              <span className="block font-medium">{EX[g].map((v) => v.dict).join("・")}</span>
            </span>
          ))}
        </div>
        <ul className="divide-y divide-line">
          {order.filter((f) => f !== "尊敬").map((f) => {
            const grouped = groupRule(f, "G1").length && groupRule(f, "G1").join() !== groupRule(f, "G2").join();
            return (
              <li key={f}>
                <button
                  type="button"
                  onClick={() => onPick(f)}
                  aria-current={f === form ? "true" : undefined}
                  className={`grid w-full grid-cols-[3.6rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 px-3 py-2 text-left ${f === form ? "bg-accent-soft" : ""} ${untaught.includes(f) ? "opacity-60" : ""}`}
                >
                  <span className="text-[13px] font-bold">
                    {FORM_LABEL[f].replace(/（.*）/, "")}
                    {untaught.includes(f) && <span className="mt-0.5 block text-[10px] font-semibold text-muted">還沒教</span>}
                  </span>
                  {(["G1", "G2", "G3"] as const).map((g) => (
                    <span key={g} className="min-w-0" lang="ja">
                      <span className="block text-[13px] font-semibold">{examples(g, f)}</span>
                      {grouped && ruleText(g, f, examples(g, f)) ? (
                        <span className="block text-[11px] leading-snug text-muted">{ruleText(g, f, examples(g, f))}</span>
                      ) : null}
                    </span>
                  ))}
                  {!grouped && (
                    <span className="col-span-3 col-start-2 text-[11px] leading-snug text-muted" lang="ja">
                      {groupRule(f, "G1").join("／")}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-line px-3 py-2 text-[11px] text-muted">
          尊敬動詞是特別的字（行く・来る・いる→いらっしゃる、食べる・飲む→召し上がる…），切到「尊敬動詞」看全部。
        </p>
      </div>
    </details>
  );
}
