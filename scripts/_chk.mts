import { Client } from "@notionhq/client";
import { readFileSync, writeFileSync } from "node:fs";
for (const l of readFileSync(".env.local","utf8").split("\n")) { const m=l.match(/^([A-Z0-9_]+)=(.*)$/); if(m) process.env[m[1]]=m[2].replace(/^["']|["']$/g,""); }
const n = new Client({ auth: process.env.NOTION_TOKEN });
const ids = ["398097c5-7668-81e1-bf9f-e19ce42ada36","398097c5-7668-815e-a0aa-d761e3ec1818","39c097c5-7668-81c3-b523-d4521ac74e64","3a1097c5-7668-818d-9614-c2c106744d1b","3a1097c5-7668-815a-8c73-ebfe8a7eaf0e","3a1097c5-7668-816f-8421-c06849faa3ef","3b4097c5-7668-8158-9618-ff6eb777a5ce","3b9097c5-7668-8119-af31-fbeb63bbab91","3b9097c5-7668-81d2-ab3b-c5778e432a8e","3b9097c5-7668-8144-8f58-dbcc2d68902d","3b9097c5-7668-8113-9489-de050e1dba7f","3b9097c5-7668-819a-bfa7-f1b533efc99c","3b9097c5-7668-81a5-9ee8-f12e47bca3b4","3b9097c5-7668-81c8-909b-f377bc3e414b","3b9097c5-7668-8107-b76c-f1eb0afe2c76"];
const strip=(s:string)=>s.replace(/([一-龯々〆ヶ0-9０-９]+)（[ぁ-ゖ]+）/g,"$1");
const out:any = {};
for (const [i,id] of ids.entries()) {
  let all:any[]=[]; let c; do { const r:any = await n.blocks.children.list({ block_id:id, start_cursor:c, page_size:100 }); all=all.concat(r.results); c=r.has_more?r.next_cursor:undefined; } while(c);
  const k = all.findIndex((b:any)=>b.type==="heading_2" && b.heading_2.rich_text.map((t:any)=>t.plain_text).join("").includes("音檔スクリプト"));
  const lines = all.slice(k+1).filter((b:any)=>b.type==="paragraph"||b.type==="heading_3").map((b:any)=>(b.type==="heading_3"?"### ":"")+b[b.type].rich_text.map((t:any)=>t.plain_text).join(""));
  const md = readFileSync(`/private/tmp/claude-501/s/575423955271/scratchpad/shokyu/L${i+1}.md`,"utf8").split("\n").map(s=>s.trim()).filter(s=>s&&!s.startsWith("## "));
  out[i+1] = lines;
  const issues:string[] = []; let zh=0, ruby=0;
  if (lines.length !== md.length) issues.push(`行數 ${lines.length}≠${md.length}`);
  md.forEach((m,j)=>{ const l = lines[j] ?? ""; const [ja, tr] = l.split("｜");
    if (m.startsWith("###")) { if (l!==m) issues.push(`標題 ${m}→${l}`); return; }
    if (m==="⋮") return;
    if (tr?.trim()) zh++; else issues.push(`無翻譯 ${j}: ${l.slice(0,30)}`);
    if (/（[ぁ-ゖ]+）/.test(ja)) ruby++;
    if (strip(ja).trim() !== m) issues.push(`日文改了 ${j}: ${m.slice(0,40)} → ${strip(ja).slice(0,40)}`);
  });
  console.log(`L${i+1} 句 ${md.filter(m=>!m.startsWith("#")&&m!=="⋮").length} 翻譯 ${zh} 有振假名 ${ruby} 問題 ${issues.length}`); issues.slice(0,6).forEach(x=>console.log("  ",x));
}
writeFileSync("/private/tmp/claude-501/s/575423955271/scratchpad/shokyu-notion.json", JSON.stringify(out));
