import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Hand, Plus, Pencil, Trash2, ArrowUp, ArrowDown, FileText, BookOpen, Play, Search, Settings, Video, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { ICON_TUTORIAL_PAGE, ICON_TUTORIAL_TARGETS, ICON_TUTORIAL_KEY_PREFIX } from "@/lib/icon-tutorials";
import { mediaUrl } from "@/lib/media";
import { navItems } from "@/components/site/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Item = { id:string; title:string; description:string; category:string; lesson:string; media_type:string; media_path:string|null; media_name:string|null; sort_order:number; published:boolean };
const empty = { title:"", description:"", category:"عام", lesson:"", media_type:"image", published:true };
export const Route = createFileRoute("/sign-language")({ staticData: { sitemap: true }, component: SignLanguagePage, head:()=>({meta:[{title:"لغة الإشارة | كلية التربية النوعية"}]}) });

type SavedVideo = {
  key: string;
  title: string;
  description: string;
  tags: string[];
  videoPath: string;
  thumbnailPath: string | null;
};

type Filter = "all" | "videos" | "icons" | "content";

const iconOrder = new Map(ICON_TUTORIAL_TARGETS.map((target, index) => [target.id, index]));

function pageName(page: string) {
  const path = page.startsWith("/") ? page : `/${page}`;
  return navItems.find((item) => item.to === path)?.label ?? "";
}

/** Splits the saved sign videos into site videos and icon explanations, newest data from the admin panel. */
function organizeVideos(rows: Record<string, SignVideoRow>) {
  const pageVideos: SavedVideo[] = [];
  const iconGroups = new Map<string, SavedVideo[]>();
  const iconVideos: Array<SavedVideo & { order: number; group: string }> = [];

  for (const [key, row] of Object.entries(rows)) {
    if (!row.video_path) continue; // only finished uploads
    if (row.page === ICON_TUTORIAL_PAGE && key.startsWith(ICON_TUTORIAL_KEY_PREFIX)) {
      const target = ICON_TUTORIAL_TARGETS.find((item) => key === `${ICON_TUTORIAL_KEY_PREFIX}${item.id}`);
      if (!target) continue;
      iconVideos.push({
        key,
        title: target.label,
        description: row.description || (row.label && row.label !== target.label ? row.label : ""),
        tags: [target.area],
        videoPath: row.video_path,
        thumbnailPath: row.thumbnail_path,
        order: iconOrder.get(target.id) ?? 999,
        group: target.group,
      });
      continue;
    }
    const tags = [pageName(row.page), row.lesson && row.lesson !== "عام" ? row.lesson : ""].filter(Boolean);
    pageVideos.push({
      key,
      title: row.label || "شرح بلغة الإشارة",
      description: row.description,
      tags,
      videoPath: row.video_path,
      thumbnailPath: row.thumbnail_path,
    });
  }

  pageVideos.sort((a, b) => a.title.localeCompare(b.title, "ar"));
  iconVideos.sort((a, b) => a.order - b.order);
  for (const video of iconVideos) {
    const list = iconGroups.get(video.group) ?? [];
    list.push(video);
    iconGroups.set(video.group, list);
  }
  return { pageVideos, iconGroups: [...iconGroups.entries()] };
}

function matches(query: string, ...values: Array<string | null | undefined>) {
  if (!query) return true;
  return values.join(" ").toLocaleLowerCase("ar-EG").includes(query);
}

function SignVideoCard({ video, playing, onToggle }: { video: SavedVideo; playing: boolean; onToggle: () => void }) {
  const thumbnail = video.thumbnailPath ? mediaUrl("site-media", video.thumbnailPath) : null;
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="relative aspect-video overflow-hidden bg-muted">
        {playing ? (
          <video
            key={video.videoPath}
            src={mediaUrl("sign-videos", video.videoPath)}
            poster={thumbnail ?? undefined}
            controls
            autoPlay
            playsInline
            preload="metadata"
            className="absolute inset-0 h-full w-full bg-black object-contain"
          >
            عذرًا، متصفحك لا يدعم تشغيل الفيديو.
          </video>
        ) : (
          <button type="button" onClick={onToggle} className="group absolute inset-0 grid place-items-center" aria-label={`مشاهدة: ${video.title}`}>
            {thumbnail ? (
              <img src={thumbnail} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <span className="absolute inset-0 grid place-items-center bg-gradient-to-l from-primary to-primary/80">
                <Hand className="size-14 text-primary-foreground/30" aria-hidden="true" />
              </span>
            )}
            <span className="relative grid size-14 place-items-center rounded-full border border-white/80 bg-gold text-gold-foreground shadow-xl transition group-hover:scale-110">
              <Play className="size-6 fill-current" aria-hidden="true" />
            </span>
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        {video.tags.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {video.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">{tag}</span>
            ))}
          </div>
        )}
        <h3 className="text-lg font-bold text-foreground">{video.title}</h3>
        {video.description && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{video.description}</p>}
        <div className="mt-auto pt-4">
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={playing}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-gold px-5 py-2.5 font-bold text-gold-foreground transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            {playing ? <X className="size-4" aria-hidden="true" /> : <Play className="size-4 fill-current" aria-hidden="true" />}
            {playing ? "إخفاء الفيديو" : "مشاهدة الفيديو"}
          </button>
        </div>
      </div>
    </article>
  );
}

function SignLanguagePage() {
  const [items,setItems]=useState<Item[]>([]);
  const [contentAvailable,setContentAvailable]=useState(true);
  const [videos,setVideos]=useState<Record<string, SignVideoRow>>({});
  const [videosLoaded,setVideosLoaded]=useState(false);
  const [videosError,setVideosError]=useState(false);
  const [playingKey,setPlayingKey]=useState<string|null>(null);
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState<Filter>("all");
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
  async function load(){
    const {data,error}=await db.from("sign_language_content").select("*").order("sort_order").order("created_at");
    if(error){
      // The optional content table is missing in this database: show the saved videos only.
      if(error.code==="PGRST205"||error.code==="42P01"){setContentAvailable(false);return;}
      console.error("Sign-language content load failed",error);
      setContentAvailable(false);
      return;
    }
    setContentAvailable(true);
    setItems((data??[]) as Item[]);
  }
  useEffect(()=>{ let live=true; (async()=>{const {data}=await supabase.auth.getSession(); const user=data.session?.user; if(user?.email?.toLowerCase()==="admin@edusp-portal.app"){const {data:role}=await db.from("user_roles").select("role").eq("user_id",user.id).eq("role","admin").maybeSingle(); if(live)setAdmin(Boolean(role));} if(live)await load();})(); return()=>{live=false;}; },[]);
  useEffect(()=>{
    let live=true;
    getPublicSiteData()
      .then((data)=>{ if(live){ setVideos(data.videos); setVideosLoaded(true); } })
      .catch((error)=>{ console.error("Sign-language videos load failed",error); if(live){ setVideosError(true); setVideosLoaded(true); } });
    return ()=>{ live=false; };
  },[]);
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

  const q=query.trim().toLocaleLowerCase("ar-EG");
  const {pageVideos,iconGroups}=organizeVideos(videos);
  const shownPageVideos=pageVideos.filter((video)=>matches(q,video.title,video.description,...video.tags));
  const shownIconGroups=iconGroups
    .map(([group,list])=>[group,list.filter((video)=>matches(q,group,video.title,video.description,...video.tags))] as const)
    .filter(([,list])=>list.length>0);
  const visibleItems=items.filter(x=>admin||x.published);
  const shownItems=visibleItems.filter((item)=>matches(q,item.title,item.description,item.category,item.lesson));
  const iconCount=iconGroups.reduce((sum,[,list])=>sum+list.length,0);
  const showVideos=(filter==="all"||filter==="videos")&&shownPageVideos.length>0;
  const showIcons=(filter==="all"||filter==="icons")&&shownIconGroups.length>0;
  const showContent=contentAvailable&&(filter==="all"||filter==="content")&&shownItems.length>0;
  const nothingSaved=videosLoaded&&!videosError&&pageVideos.length===0&&iconCount===0&&visibleItems.length===0;
  const nothingShown=videosLoaded&&!nothingSaved&&!showVideos&&!showIcons&&!showContent;
  const filters:Array<{id:Filter;label:string;count:number}>=[
    {id:"all",label:"الكل",count:pageVideos.length+iconCount+(contentAvailable?visibleItems.length:0)},
    {id:"videos",label:"فيديوهات لغة الإشارة",count:pageVideos.length},
    {id:"icons",label:"شرح أيقونات الموقع",count:iconCount},
    ...(contentAvailable&&visibleItems.length>0?[{id:"content" as const,label:"المحتوى التعليمي",count:visibleItems.length}]:[]),
  ];
  const toggle=(key:string)=>setPlayingKey((current)=>current===key?null:key);

  return <main dir="rtl" className="min-h-screen bg-background py-12"><div className="mx-auto max-w-6xl px-4">
    <header className="mb-8 rounded-3xl bg-gradient-to-l from-primary to-primary/80 p-8 text-primary-foreground"><div className="flex items-center gap-4"><span className="grid size-16 place-items-center rounded-2xl bg-white/15"><Hand className="size-9"/></span><div><p className="text-sm opacity-80">التعلم المرئي والتواصل</p><h1 className="text-3xl font-bold">لغة الإشارة</h1><p className="mt-2 opacity-80">كل فيديوهات الشرح بلغة الإشارة المصرية والمواد التعليمية في مكان واحد</p></div></div></header>

    {admin&&!contentAvailable&&<section className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-5 shadow-sm">
      <div className="min-w-0"><h2 className="flex items-center gap-2 text-lg font-bold"><Settings className="size-5 text-primary"/> إدارة فيديوهات لغة الإشارة</h2><p className="mt-1 text-sm text-muted-foreground">ترفع الفيديوهات وتُربط بالصفحات والأيقونات من لوحة الإدارة، وتظهر هنا تلقائيًا.</p></div>
      <Button asChild><Link to="/admin">فتح لوحة الإدارة</Link></Button>
    </section>}
    {admin&&contentAvailable&&<section className="mb-8 rounded-2xl border bg-card p-5 shadow-sm"><h2 className="mb-4 flex items-center gap-2 text-xl font-bold"><Plus/> {editing?"تعديل المحتوى":"إضافة محتوى جديد"}</h2><form onSubmit={save} className="grid gap-4 md:grid-cols-2">
      <label className="grid gap-1">عنوان المحتوى<Input value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} required/></label>
      <label className="grid gap-1">القسم / التصنيف<Input value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}/></label>
      <label className="grid gap-1">الدرس أو المجموعة<Input value={draft.lesson} onChange={e=>setDraft({...draft,lesson:e.target.value})} placeholder="مثال: التحيات والتعارف"/></label>
      <label className="grid gap-1">نوع الملف<select className="h-10 rounded-md border bg-background px-3" value={draft.media_type} onChange={e=>setDraft({...draft,media_type:e.target.value})}><option value="image">صورة / لافتة</option><option value="video">فيديو</option><option value="file">ملف تعليمي</option></select></label>
      <label className="grid gap-1 md:col-span-2">شرح الإشارة أو وصف المحتوى<Textarea value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} rows={3}/></label>
      <label className="grid gap-1 md:col-span-2">إرفاق صورة أو فيديو أو ملف<input type="file" className="block w-full rounded-lg border p-3" accept={draft.media_type==="video"?"video/*":draft.media_type==="image"?"image/*":".pdf,.doc,.docx,.ppt,.pptx"} onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={draft.published} onChange={e=>setDraft({...draft,published:e.target.checked})}/> إتاحته للطلاب</label>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy?"جارٍ الحفظ...":editing?"حفظ التعديل":"إضافة المحتوى"}</Button>{editing&&<Button type="button" variant="outline" onClick={reset}>إلغاء</Button>}</div></form></section>}
    {message&&<p role="status" className="mb-4 rounded-lg bg-muted p-3">{message}</p>}

    <div className="mb-8 space-y-4">
      <label className="relative block">
        <span className="sr-only">ابحث في فيديوهات لغة الإشارة</span>
        <Search className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true"/>
        <Input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="ابحث عن فيديو أو إشارة أو أداة في الموقع..." className="h-12 rounded-full pr-12"/>
      </label>
      <div className="flex flex-wrap gap-2" role="group" aria-label="تصفية المحتوى">
        {filters.map((option)=><button key={option.id} type="button" aria-pressed={filter===option.id} onClick={()=>setFilter(option.id)} className={cn("rounded-full border px-4 py-2 text-sm font-semibold transition", filter===option.id?"border-primary bg-primary text-primary-foreground":"border-border bg-card text-foreground hover:bg-muted")}>{option.label} <span className={cn("ms-1 text-xs", filter===option.id?"text-primary-foreground/80":"text-muted-foreground")}>({option.count})</span></button>)}
      </div>
    </div>

    {!videosLoaded&&<p className="mb-8 flex items-center gap-2 text-muted-foreground"><Video className="size-5 animate-pulse" aria-hidden="true"/> جارٍ تحميل الفيديوهات...</p>}
    {videosError&&<p role="status" className="mb-8 rounded-lg bg-muted p-3 text-sm">تعذر تحميل الفيديوهات حاليًا. حدّث الصفحة بعد قليل.</p>}

    {showVideos&&<section className="mb-12" aria-labelledby="sign-videos-title">
      <div className="mb-5 flex items-center justify-between gap-3"><h2 id="sign-videos-title" className="text-2xl font-bold">فيديوهات لغة الإشارة</h2><span className="text-sm text-muted-foreground">{shownPageVideos.length} فيديو</span></div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{shownPageVideos.map((video)=><SignVideoCard key={video.key} video={video} playing={playingKey===video.key} onToggle={()=>toggle(video.key)}/>)}</div>
    </section>}

    {showIcons&&<section className="mb-12" aria-labelledby="icon-videos-title">
      <div className="mb-2 flex items-center justify-between gap-3"><h2 id="icon-videos-title" className="text-2xl font-bold">شرح أيقونات الموقع بلغة الإشارة</h2><span className="text-sm text-muted-foreground">{shownIconGroups.reduce((sum,[,list])=>sum+list.length,0)} فيديو</span></div>
      <p className="mb-5 text-sm text-muted-foreground">فيديوهات توضّح طريقة استخدام أدوات الموقع، مثل تكبير الخط والبحث والجداول.</p>
      {shownIconGroups.map(([group,list])=><div key={group} className="mb-8"><h3 className="mb-3 text-lg font-bold text-primary">{group}</h3><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((video)=><SignVideoCard key={video.key} video={video} playing={playingKey===video.key} onToggle={()=>toggle(video.key)}/>)}</div></div>)}
    </section>}

    {showContent&&<section className="mb-12" aria-labelledby="sign-content-title">
    <div className="mb-5 flex items-center justify-between"><h2 id="sign-content-title" className="text-2xl font-bold">المحتوى التعليمي</h2><span className="text-sm text-muted-foreground">{shownItems.length} عنصر</span></div>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{shownItems.map(item=><article key={item.id} className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      {item.media_path&&<div className="bg-muted">{item.media_type==="image"?<img src={mediaUrl("site-media",item.media_path)} alt={item.title} className="h-52 w-full object-cover"/>:item.media_type==="video"?<video src={mediaUrl("sign-videos",item.media_path)} controls playsInline className="max-h-64 w-full"/>:<a className="flex items-center gap-2 p-5 text-primary underline" href={mediaUrl("documents", item.media_path, item.media_name ? { download: item.media_name } : undefined)}><FileText/> تنزيل {item.media_name??"الملف"}</a>}</div>}
      <div className="p-5"><div className="mb-2 flex flex-wrap gap-2"><span className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">{item.category}</span>{item.lesson&&<span className="rounded-full bg-muted px-3 py-1 text-xs">{item.lesson}</span>}</div><h3 className="text-lg font-bold">{item.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.description}</p>
      {admin&&<div className="mt-4 flex flex-wrap gap-2 border-t pt-3"><Button size="sm" variant="outline" onClick={()=>edit(item)}><Pencil className="ml-1 size-4"/> تعديل</Button><Button size="sm" variant="outline" onClick={()=>remove(item)}><Trash2 className="ml-1 size-4"/> حذف</Button><Button size="sm" variant="ghost" aria-label="تحريك لأعلى" onClick={()=>move(item,-1)}><ArrowUp/></Button><Button size="icon" variant="ghost" aria-label="تحريك لأسفل" onClick={()=>move(item,1)}><ArrowDown/></Button></div>}
      </div></article>)}</div>
    </section>}

    {nothingSaved&&<div className="rounded-2xl border border-dashed p-12 text-center text-muted-foreground"><BookOpen className="mx-auto mb-3 size-10"/>سيتم نشر فيديوهات لغة الإشارة والمواد التعليمية هنا قريبًا.</div>}
    {nothingShown&&<div className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">لا توجد نتائج مطابقة لبحثك.</div>}
    {!admin&&<p className="mt-8 text-center text-sm text-muted-foreground">وضع الطالب: عرض المحتوى والتعلم فقط.</p>}
  </div></main>;
}
