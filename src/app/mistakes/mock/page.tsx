import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StatusMessage } from "@/components/StatusMessage";
import { getMockMistakes } from "@/lib/mockExamData";
import { MockRetry } from "./MockRetry";

export const dynamic = "force-dynamic";
export const metadata = { title: "模擬試験錯題・Study Hub" };

export default async function MockMistakesPage() {
  let error = "";
  const items = await getMockMistakes().catch((e) => {
    error = e instanceof Error ? e.message : String(e);
    return [];
  });
  return (
    <>
      <Link href="/mistakes" className="mb-1 inline-flex items-center gap-0.5 text-sm font-semibold text-accent">
        <Icon name="back" size={16} stroke={2.2} />
        錯題區
      </Link>
      <h1 className="text-[28px] leading-[34px] font-bold">模擬試験錯題</h1>
      <p className="mt-1 mb-4 text-sm text-muted">模擬卷最後一次答錯的題，不計時。答對一次就移出。</p>
      {error ? (
        <StatusMessage title="讀不到作答紀錄" body={error} />
      ) : items.length === 0 ? (
        <StatusMessage title="沒有模擬卷錯題" body="做完模擬卷交卷後，錯的題會放進來。" />
      ) : (
        <MockRetry items={items} />
      )}
    </>
  );
}
