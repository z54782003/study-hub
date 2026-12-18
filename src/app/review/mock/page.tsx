import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StatusMessage } from "@/components/StatusMessage";
import { MOCK_SECTIONS, N3_PASS_TOTAL, N3_SECTION_MIN } from "@/lib/mockExam";
import { getMockPapers } from "@/lib/mockExamData";

export const dynamic = "force-dynamic";
export const metadata = { title: "N3 模擬試験・Study Hub" };

export default async function MockListPage() {
  let papers: Awaited<ReturnType<typeof getMockPapers>> = [];
  let error = "";
  try {
    papers = await getMockPapers();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  return (
    <>
      <Link href="/review" className="mb-1 inline-flex items-center gap-0.5 text-sm font-semibold text-accent">
        <Icon name="back" size={16} stroke={2.2} />
        複習
      </Link>
      <h1 className="text-[28px] leading-[34px] font-bold">N3 模擬試験</h1>
      <p className="mt-1 mb-4 text-sm leading-relaxed text-muted">
        照 JLPT 時間：{MOCK_SECTIONS.map((s) => `${s.label} ${s.minutes} 分`).join("・")}。交卷後照答對比例換算成 0〜60 分（估計），每區 ≥{N3_SECTION_MIN} 分、總分 ≥{N3_PASS_TOTAL} 分算合格。
      </p>
      {error ? (
        <StatusMessage title="讀不到模擬試験" body={`請在 Notion 的「N3 模擬試験」資料庫加上這個 integration 的連線。${error}`} />
      ) : papers.length === 0 ? (
        <StatusMessage title="還沒有題目" body="Notion「N3 模擬試験」資料庫建好了，題目打進去（一筆一題）後這裡就會出現。" />
      ) : (
        <ul className="space-y-2.5">
          {papers.map((p) => (
            <li key={p.paper}>
              <Link href={`/review/mock/${encodeURIComponent(p.paper)}`} className="card flex items-center justify-between px-4 py-3.5">
                <span className="font-bold">{p.paper}</span>
                <span className="text-sm text-muted">{p.count} 題 ›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
