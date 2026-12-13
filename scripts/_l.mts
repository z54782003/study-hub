import { Client } from "@notionhq/client";
import { readFileSync } from "node:fs";
for (const l of readFileSync(".env.local","utf8").split("\n")) { const m=l.match(/^([A-Z0-9_]+)=(.*)$/); if(m) process.env[m[1]]=m[2].replace(/^["']|["']$/g,""); }
const { parseIndexPage } = await import("../src/lib/lessonAudio.ts");
const n = new Client({ auth: process.env.NOTION_TOKEN });
const id = process.argv[2];
let all:any[]=[]; let c; do { const r:any = await n.blocks.children.list({ block_id:id, start_cursor:c, page_size:100 }); all=all.concat(r.results); c=r.has_more?r.next_cursor:undefined; } while(c);
const bold=(b:any)=>{const o:string[]=[]; for (const r of b[b.type]?.rich_text??[]) { if(!r.annotations.bold) break; o.push(r.plain_text);} return o.join("");};
const parts = parseIndexPage(all.map((b:any)=>({type:b.type,text:(b[b.type]?.rich_text??[]).map((t:any)=>t.plain_text).join(""),bold:bold(b)})));
const L = parts.find(p=>p.heading.includes("聞いて"));
console.log(L?.scenes.map(s=>`[${s.title}] `+s.lines.map(l=>(l.speaker??"")+"："+l.text).join(" ／ ")).join("\n").slice(0,1500));
