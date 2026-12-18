import { StatusMessage } from "@/components/StatusMessage";
import { getMockPaper } from "@/lib/mockExamData";
import { MockExam } from "./MockExam";

export const dynamic = "force-dynamic";
export const metadata = { title: "N3 模擬試験・Study Hub" };

export default async function MockPaperPage({ params }: { params: Promise<{ paper: string }> }) {
  const paper = decodeURIComponent((await params).paper);
  const questions = await getMockPaper(paper).catch(() => null);
  if (!questions) return <StatusMessage title="讀不到題目" body="請確認 Notion「N3 模擬試験」資料庫有連線。" />;
  if (!questions.length) return <StatusMessage title={`沒有「${paper}」的題目`} body="" />;
  return <MockExam paper={paper} questions={questions} />;
}
