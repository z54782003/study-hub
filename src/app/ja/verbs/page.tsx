import { BackLink } from "@/components/BackLink";
import { FORMS, type VerbForm } from "@/lib/conjugate";
import { getVerbs, today } from "@/lib/data";
import { EXAMS } from "@/lib/config";
import { formOrder } from "@/lib/formOrder";
import { GROUPS, type Group } from "./groups";
import { VerbTable } from "./VerbTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "動詞變化表・Study Hub" };

export default async function VerbTablePage({ searchParams }: { searchParams: Promise<{ form?: string; g?: string }> }) {
  const q = await searchParams;
  const form: VerbForm = (FORMS as readonly string[]).includes(q.form ?? "") ? (q.form as VerbForm) : "意向";
  const group: Group = GROUPS.find((g) => g === q.g) ?? "G1";
  const verbs = (await getVerbs()).sort((a, b) => a.reading.localeCompare(b.reading, "ja"));
  return (
    <>
      <BackLink href="/ja">日文</BackLink>
      <h1 className="mt-1 mb-2 text-[28px] leading-[34px] font-bold">動詞變化表</h1>
      <VerbTable verbs={verbs} initialForm={form} initialGroup={group} {...formOrder(EXAMS, today())} />
    </>
  );
}
