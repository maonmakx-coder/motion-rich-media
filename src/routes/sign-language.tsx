import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Hand, Plus, Pencil, Trash2, ArrowUp, ArrowDown, FileText, BookOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Item = { id:string; title:string; description:string; category:string; lesson:string; media_type:string; media_path:string|null; media_name:string|null; sort_order:number; published:boolean };
const empty = { title:"", description:"", category:"عام", lesson:"", media_type:"image", published:true };
export const Route = createFileRoute("/sign-language")({ staticData: { sitemap: true }, component: SignLanguagePage, head:()=>({meta:[{title:"لغة الإشارة | كلية التربية النوعية"}]}) });

function SignLanguagePage() {
  const [items,setItems]=useState<Item[]>([]);
  const [admin,setAdmin]=useState(false);
  const [draft,setDraft]=useState(empty);
  const [file,setFile]=useState<File|null>(null);
  const [editing,setEditing]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  // The sign_language_content table is not yet included in the generated Supabase Database type.
  // Keep this narrow escape hatch until Lovable refreshes the generated schema types.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db=supabase as any;
  async function load(){ const {data,error}=await db.from("sign_language_content").select("*").order("sort_order").order("created_at"); if(error){setMessage("تعذر تحميل المحتوى.");return;} setItems((data??[]) as Item[]); }
  useEffect(()=>{ let live=true; (async()=>{const {data}=await supabase.auth.getSession(); const user=data.session?.user; if(user?.email?.toLowerCase()==="admin@edusp-portal.app"){const {data:role}=await db.from("user_roles").select("role").eq("user_id",user.id).eq("role","admin").maybeSingle(); if(live)setAdmin(Boolean(role));} if(live)await load();})(); return()=>{live=false;}; },[]);
  function reset(){setDraft(empty);setFile(null);setEditing(null);}
  async function save(e:FormEvent){e.preventDefault(); if(!draft.title.trim())return; setBusy(true);setMessage("");try{
    let media_path:string|null=editing?items.find(x=>x.id===editing)?.media_path??null:null; let media_name:string|null=editing?items.find(x=>x.id===editing)?.media_name??null:null;
    if(file){const bucket=draft.media_type==="video"?"sign-videos":draft.media_type==="file"?"documents":"site-media";const path="sign-language/"+crypto.randomUUID()+"-"+file.name.replace(/[^\w.-]/g,"_");const {error}=await supabase.storage.from(bucket).upload(path,file,{upsert:false});if(error)throw error;media_path=path;media_name=file.name;}
    const payload={...draft,title:draft.title.trim(),description:draft.description.trim(),category:draft.category.trim()||"عام",lesson:draft.lesson.trim(),media_path,media_name,sort_order:editing?(items.find(x=>x.id===editing)?.sort_order??items.length):items.length,updated_at:new Date().toISOString()};
    const result=editing?await db.from("sign_language_content").update(payload).eq("id",editing):await db.from("sign_language_content").insert(payload);
    if(result.error)throw result.error; await load();reset();setMessage("تم حفظ المحتوى بنجاح.");}catch(err){console.error(err);setMessage("تعذر الحفظ. تحقق من صلاحيات المسؤول والتخزين.");}finally{setBusy(false);}}
  async function remove(item:Item){if(!confirm("هل تريد حذف هذا المحتوى؟"))return;const {error}=await db.from("sign_language_content").delete().eq("id",item.id);if(error){setMessage("تعذر الحذف.");return;}await load();}
  async function move(item:Item,delta:number){const index=items.findIndex(x=>x.id===item.id),other=items[index+delta];if(!other)return;await Promise.all([db.from("sign_language_content").update({sort_order:other.sort_order}).eq("id",item.id),db.from("sign_language_content").update({sort_order:item.sort_order}).eq("id",other.id)]);await load();}
  function edit(item:Item){setEditing(item.id);setDraft({title:item.title,description:item.description,category:item.category,lesson:item.lesson,media_type:item.media_type,published:item.published});setFile(null);window.scrollTo({top:0,behavior:"smooth"});}
  return <main dir="rtl" className="min-h-screen bg-background py-12"><div className="mx-auto max-w-6xl px-4">
    <header className="mb-8 rounded-3xl bg-gradient-to-l from-primary to-primary/80 p-8 text-primary-foreground"><div className="flex items-center gap-4"><span className="grid size-16 place-items-center rounded-2xl bg-white/15"><Hand className="size-9"/></span><div><p className="text-sm opacity-80">التعلم المرئي والتواصل</p><h1 className="text-3xl font-bold">لغة الإشارة</h1><p className="mt-2 opacity-80">دروس وإشارات وصور ومواد تعليمية منظمة</p></div></div></header>
    {admin&&<section className="mb-8 rounded-2xl border bg-card p-5 shadow-sm"><h2 className="mb-4 flex items-center gap-2 text-xl font-bold"><Plus/> {editing?"تعديل المحتوى":"إضافة محتوى جديد"}</h2><form onSubmit={save} className="grid gap-4 md:grid-cols-2">
      <label className="grid gap-1">عنوان المحتوى<Input value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} required/></label>
      <label className="grid gap-1">القسم / التصنيف<Input value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}/></label>
      <label className="grid gap-1">الدرس أو المجموعة<Input value={draft.lesson} onChange={e=>setDraft({...draft,lesson:e.target.value})} placeholder="مثال: التحيات والتعارف"/></label>
      <label className="grid gap-1">نوع الملف<select className="h-10 rounded-md border bg-background px-3" value={draft.media_type} onChange={e=>setDraft({...draft,media_type:e.target.value})}><option value="image">صورة / لافتة</option><option value="video">فيديو</option><option value="file">ملف تعليمي</option></select></label>
      <label className="grid gap-1 md:col-span-2">شرح الإشارة أو وصف المحتوى<Textarea value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} rows={3}/></label>
      <label className="grid gap-1 md:col-span-2">إرفاق صورة أو فيديو أو ملف<input type="file" className="block w-full rounded-lg border p-3" accept={draft.media_type==="video"?"video/*":draft.media_type==="image"?"image/*":".pdf,.doc,.docx,.ppt,.pptx"} onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={draft.published} onChange={e=>setDraft({...draft,published:e.target.checked})}/> إتاحته للطلاب</label>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy?"جارٍ الحفظ...":editing?"حفظ التعديل":"إضافة المحتوى"}</Button>{editing&&<Button type="button" variant="outline" onClick={reset}>إلغاء</Button>}</div></form></section>}
    {message&&<p role="status" className="mb-4 rounded-lg bg-muted p-3">{message}</p>}
    <div className="mb-5 flex items-center justify-between"><h2 className="text-2xl font-bold">المحتوى التعليمي</h2><span className="text-sm text-muted-foreground">{items.filter(x=>admin||x.published).length} عنصر</span></div>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.filter(x=>admin||x.published).map(item=><article key={item.id} className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      {item.media_path&&<div className="bg-muted">{item.media_type==="image"?<img src={mediaUrl("site-media",item.media_path)} alt={item.title} className="h-52 w-full object-cover"/>:item.media_type==="video"?<video src={mediaUrl("sign-videos",item.media_path)} controls playsInline className="max-h-64 w-full"/>:<a className="flex items-center gap-2 p-5 text-primary underline" href={mediaUrl("documents", item.media_path, item.media_name ? { download: item.media_name } : undefined)}><FileText/> تنزيل {item.media_name??"الملف"}</a>}</div>}
      <div className="p-5"><div className="mb-2 flex flex-wrap gap-2"><span className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">{item.category}</span>{item.lesson&&<span className="rounded-full bg-muted px-3 py-1 text-xs">{item.lesson}</span>}</div><h3 className="text-lg font-bold">{item.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.description}</p>
      {admin&&<div className="mt-4 flex flex-wrap gap-2 border-t pt-3"><Button size="sm" variant="outline" onClick={()=>edit(item)}><Pencil className="ml-1 size-4"/> تعديل</Button><Button size="sm" variant="outline" onClick={()=>remove(item)}><Trash2 className="ml-1 size-4"/> حذف</Button><Button size="sm" variant="ghost" aria-label="تحريك لأعلى" onClick={()=>move(item,-1)}><ArrowUp/></Button><Button size="icon" variant="ghost" aria-label="تحريك لأسفل" onClick={()=>move(item,1)}><ArrowDown/></Button></div>}
      </div></article>)}</div>
    {!items.some(x=>admin||x.published)&&<div className="rounded-2xl border border-dashed p-12 text-center text-muted-foreground"><BookOpen className="mx-auto mb-3 size-10"/>سيتم نشر الدروس والمواد التعليمية هنا قريبًا.</div>}
    {!admin&&<p className="mt-8 text-center text-sm text-muted-foreground">وضع الطالب: عرض المحتوى والتعلم فقط.</p>}
  </div></main>;
}
