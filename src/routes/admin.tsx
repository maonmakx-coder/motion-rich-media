import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Database, Search, Download, RefreshCw, Users } from "lucide-react";
import { adminLogin, deleteSignVideo, saveSignVideo, listAdminAuthUsers } from "@/lib/admin.functions";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { supabase } from "@/integrations/supabase/client";
import { college, departments, years } from "@/lib/site-data";

type AdminScheduleLecture = {
  id: string;
  dept_slug: string;
  year_index: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  subject_name: string;
  lecture_type: "theoretical" | "practical";
  instructor_name: string;
  room: string;
  location: string;
};
type AdminNewsItem = {
  id: string;
  title: string;
  body: string;
  tag: string;
  published_on: string;
  urgent: boolean;
  image_path: string | null;
  published: boolean;
};
type NewsDraft = {
  title: string;
  body: string;
  tag: string;
  published_on: string;
  urgent: boolean;
  published: boolean;
};

async function captureVideoThumbnail(source: File | string): Promise<Blob> {
  const isObjectUrl = typeof source !== "string";
  const objectUrl = typeof source === "string" ? source : URL.createObjectURL(source);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error("تعذر قراءة إطار من الفيديو."));
      video.addEventListener("error", fail, { once: true });
      video.addEventListener("loadedmetadata", () => {
        const target = Number.isFinite(video.duration) && video.duration > 0
          ? Math.min(1, video.duration / 2)
          : 0;
        if (target > 0) {
          video.addEventListener("seeked", () => resolve(), { once: true });
          video.currentTime = target;
        } else if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          resolve();
        } else {
          video.addEventListener("loadeddata", () => resolve(), { once: true });
        }
      }, { once: true });
      video.load();
    });

    if (!video.videoWidth || !video.videoHeight) throw new Error("الفيديو لا يحتوي على إطار صالح.");
    const maxWidth = 960;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("تعذر إنشاء صورة مصغرة.");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error("تعذر حفظ الصورة المصغرة.")), "image/jpeg", 0.86);
    });
    return blob;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (isObjectUrl) URL.revokeObjectURL(objectUrl);
  }
}

type AdminComplaint = {
  id: string;
  user_id: string;
  kind: string;
  subject: string;
  details: string;
  attachments: string[];
  status: string;
  admin_reply: string | null;
  created_at: string;
  user_name?: string;
  user_email?: string;
};
type AdminGalleryImage = {
  id: string;
  image_path: string;
  caption: string;
  category: string;
  sort_order: number;
};
type AdminContentRow = { key: string; kind: string; value: string };
type AdminLibraryItem = {
  id: string;
  title: string;
  dept: string;
  study_year: string;
  item_type: string;
  format: string;
  file_path: string | null;
  file_name: string | null;
};


export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "إدارة الموقع | كلية التربية النوعية – جامعة الإسكندرية" }] }),
  component: AdminPage,
});

function AdminPage() {
  const [passcode, setPasscode] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [videoDrafts, setVideoDrafts] = useState<Record<string, { label: string; description: string; lesson: string; page: string }>>({});
  const [videoReplacementFiles, setVideoReplacementFiles] = useState<Record<string, File | null>>({});
  const [videoThumbnailFiles, setVideoThumbnailFiles] = useState<Record<string, File | null>>({});
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [lesson, setLesson] = useState("عام");
  const [page, setPage] = useState("/deaf-support");
  const [file, setFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [complaints, setComplaints] = useState<AdminComplaint[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [gallery, setGallery] = useState<AdminGalleryImage[]>([]);
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [galleryCaption, setGalleryCaption] = useState("");
  const [galleryCategory, setGalleryCategory] = useState("مباني الكلية");
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});
  const [contentRows, setContentRows] = useState<AdminContentRow[]>([]);
  const [contentKey, setContentKey] = useState("");
  const [contentValue, setContentValue] = useState("");
  const [lectures, setLectures] = useState<AdminScheduleLecture[]>([]);
  const [editingLectureId, setEditingLectureId] = useState<string | null>(null);
  const [lectureDraft, setLectureDraft] = useState({
    dept_slug: "educational-technology",
    year_index: "0",
    day_of_week: "0",
    start_time: "09:00",
    end_time: "10:00",
    subject_name: "",
    lecture_type: "theoretical" as "theoretical" | "practical",
    instructor_name: "",
    room: "",
    location: "",
  });
  const [newsItems, setNewsItems] = useState<AdminNewsItem[]>([]);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsImageFile, setNewsImageFile] = useState<File | null>(null);
  const [newsDraft, setNewsDraft] = useState<NewsDraft>({
    title: "",
    body: "",
    tag: "عام",
    published_on: new Date().toISOString().slice(0, 10),
    urgent: false,
    published: false,
  });
  const [contactFields, setContactFields] = useState({
    title: "تواصل هنا",
    address: college.address,
    phone: college.phone,
    fax: college.fax,
    email: college.email,
  });
  const [libraryItems, setLibraryItems] = useState<AdminLibraryItem[]>([]);
  const [selectedLibraryId, setSelectedLibraryId] = useState("");
  const [libraryFile, setLibraryFile] = useState<File | null>(null);
  const [databaseRecords, setDatabaseRecords] = useState<Array<{ id:string; category:string; title:string; detail:string; email:string; created_at:string; raw:Record<string, unknown> }>>([]);
  const [databaseUsers, setDatabaseUsers] = useState<Array<{ id:string; email:string; full_name:string; created_at:string; last_sign_in_at:string|null }>>([]);
  const [databaseSearch, setDatabaseSearch] = useState("");
  const [databaseTab, setDatabaseTab] = useState("all");
  const [databaseLoading, setDatabaseLoading] = useState(false);
  const [databasePanelOpen, setDatabasePanelOpen] = useState(false);
  const [databaseFrom, setDatabaseFrom] = useState("");
  const [databaseTo, setDatabaseTo] = useState("");
  const [databaseSort, setDatabaseSort] = useState<"newest" | "oldest">("newest");
  const [databaseSelectedRecord, setDatabaseSelectedRecord] = useState<{
    id: string; category: string; title: string; detail: string; email: string; created_at: string;
    raw: Record<string, unknown>;
  } | null>(null);



  async function refreshDatabaseData() {
    setDatabaseLoading(true);
    try {
      const [profilesResult, complaintsResult, lecturesResult, libraryResult, newsResult, galleryResult, scheduleFilesResult, signVideosResult, pageViewsResult, authUsers] = await Promise.all([
        supabase.from("profiles").select("id,full_name,email,department,study_year,created_at").order("created_at", { ascending:false }),
        supabase.from("complaints").select("id,user_id,kind,subject,details,status,admin_reply,created_at").order("created_at", { ascending:false }),
        supabase.from("schedule_lectures").select("id,subject_name,instructor_name,dept_slug,created_at").order("created_at", { ascending:false }).limit(500),
        supabase.from("library_items").select("id,title,dept,study_year,item_type,created_at").order("created_at", { ascending:false }).limit(500),
        supabase.from("news_items").select("id,title,body,tag,created_at").order("created_at", { ascending:false }).limit(500),
        supabase.from("gallery_images").select("id,caption,category,created_at").order("created_at", { ascending:false }).limit(500),
        supabase.from("schedule_files").select("id,file_name,dept_slug,kind,updated_at").order("updated_at", { ascending:false }).limit(500),
        supabase.from("sign_videos").select("key,label,page,created_at").order("created_at", { ascending:false }).limit(500),
        supabase.from("page_views").select("id,path,created_at").order("created_at", { ascending:false }).limit(500),
        listAdminAuthUsers(),
      ]);
      const errors = [profilesResult, complaintsResult, lecturesResult, libraryResult, newsResult, galleryResult, scheduleFilesResult, signVideosResult, pageViewsResult].filter(x => x.error);
      const firstError = errors[0]?.error;
      if (firstError) throw firstError;
      const profiles = profilesResult.data ?? [];
      const profileMap = new Map(profiles.map(p => [p.id, p]));
      const rows: Array<{id:string;category:string;title:string;detail:string;email:string;created_at:string;raw:Record<string,unknown>}> = [];
      for (const p of profiles) rows.push({id:p.id,category:"student",title:p.full_name||"طالب بدون اسم",detail:[p.department,p.study_year].filter(Boolean).join(" · "),email:p.email||"",created_at:p.created_at,raw:p as unknown as Record<string,unknown>});
      for (const u of authUsers) rows.push({id:u.id,category:"user",title:u.full_name||"مستخدم",detail:"حساب مصادقة مسجل",email:u.email,created_at:u.created_at,raw:u as unknown as Record<string,unknown>});
      for (const x of complaintsResult.data ?? []) { const p=profileMap.get(x.user_id); rows.push({id:x.id,category:x.kind==="suggestion"?"suggestion":"complaint",title:(p?.full_name ? p?.full_name+" — " : "")+x.subject,detail:x.details,email:p?.email||"",created_at:x.created_at,raw:x as unknown as Record<string,unknown>}); }
      for (const x of lecturesResult.data ?? []) rows.push({id:x.id,category:"content",title:x.subject_name,detail:x.instructor_name||x.dept_slug,email:"",created_at:x.created_at||"",raw:x as unknown as Record<string,unknown>});
      for (const x of libraryResult.data ?? []) rows.push({id:x.id,category:"content",title:x.title,detail:[x.dept,x.study_year,x.item_type].filter(Boolean).join(" · "),email:"",created_at:x.created_at||"",raw:x as unknown as Record<string,unknown>});
      for (const x of newsResult.data ?? []) rows.push({id:x.id,category:"content",title:x.title,detail:x.tag,email:"",created_at:x.created_at||"",raw:x as unknown as Record<string,unknown>});
      for (const x of galleryResult.data ?? []) rows.push({id:x.id,category:"content",title:x.caption||"صورة بالمعرض",detail:x.category,email:"",created_at:x.created_at||"",raw:x as unknown as Record<string,unknown>});
      for (const x of scheduleFilesResult.data ?? []) rows.push({id:x.id,category:"content",title:x.file_name||"ملف جدول",detail:[x.dept_slug,x.kind].join(" · "),email:"",created_at:x.updated_at||"",raw:x as unknown as Record<string,unknown>});
      for (const x of signVideosResult.data ?? []) rows.push({id:x.key,category:"content",title:x.label,detail:x.page,email:"",created_at:x.created_at||"",raw:x as unknown as Record<string,unknown>});
      for (const x of pageViewsResult.data ?? []) rows.push({id:String(x.id),category:"content",title:"زيارة صفحة",detail:x.path,email:"",created_at:x.created_at,raw:x as unknown as Record<string,unknown>});
      setDatabaseRecords(rows);
      setDatabaseUsers(authUsers);
    } catch (error) {
      console.error("Database dashboard refresh failed", error);
      setMessage("تعذر تحميل بعض بيانات قاعدة البيانات. تحقق من صلاحيات الجداول.");
    } finally { setDatabaseLoading(false); }
  }

  async function refreshVideos() {
    const data = await getPublicSiteData();
    setVideos(data.videos);
  }

  const refreshComplaints = useCallback(async () => {
    const [{ data, error }, { data: profiles, error: profilesError }] = await Promise.all([
      supabase.from("complaints").select("id,user_id,kind,subject,details,attachments,status,admin_reply,created_at").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id,full_name,email"),
    ]);
    if (error) throw error;
    if (profilesError) throw profilesError;
    const profileMap = new Map((profiles ?? []).map(profile => [profile.id, profile]));
    setComplaints((data ?? []).map(item => ({ ...item, user_name: profileMap.get(item.user_id)?.full_name ?? "", user_email: profileMap.get(item.user_id)?.email ?? "" })) as AdminComplaint[]);
  }, []);

  async function refreshGallery() {
    const { data, error } = await supabase.from("gallery_images").select("id,image_path,caption,category,sort_order").order("sort_order", { ascending: true });
    if (error) throw error;
    setGallery((data ?? []) as AdminGalleryImage[]);
  }

  async function refreshContent() {
    const { data, error } = await supabase.from("site_content").select("key,kind,value").order("key", { ascending: true });
    if (error) throw error;
    setContentRows((data ?? []) as AdminContentRow[]);
  }

  async function refreshLectures() {
    const { data, error } = await supabase.from("schedule_lectures")
      .select("id,dept_slug,year_index,day_of_week,start_time,end_time,subject_name,lecture_type,instructor_name,room,location")
      .order("day_of_week", { ascending: true })
      .order("start_time", { ascending: true });
    if (error) throw error;
    setLectures((data ?? []) as AdminScheduleLecture[]);
  }

  async function refreshNews() {
    const { data, error } = await supabase.from("news_items")
      .select("id,title,body,tag,published_on,urgent,image_path,published")
      .order("published_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    setNewsItems((data ?? []) as AdminNewsItem[]);
  }

  async function refreshContact() {
    const keys = ["contact.title", "contact.address", "contact.phone", "contact.fax", "contact.email"];
    const { data, error } = await supabase.from("site_content").select("key,value").in("key", keys);
    if (error) throw error;
    const values = Object.fromEntries((data ?? []).map((row) => [row.key, row.value])) as Record<string, string>;
    setContactFields({
      title: values["contact.title"] || "تواصل هنا",
      address: values["contact.address"] || college.address,
      phone: values["contact.phone"] || college.phone,
      fax: values["contact.fax"] || college.fax,
      email: values["contact.email"] || college.email,
    });
  }

  async function refreshLibrary() {
    const { data, error } = await supabase.from("library_items")
      .select("id,title,dept,study_year,item_type,format,file_path,file_name")
      .order("created_at", { ascending: false });
    if (error) throw error;
    const rows = (data ?? []) as AdminLibraryItem[];
    setLibraryItems(rows);
    setSelectedLibraryId((current) => current || rows[0]?.id || "");
  }

  async function verifySession() {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.email?.toLowerCase() !== "admin@edusp-portal.app") return false;
    const { data: role, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();
    return !error && Boolean(role);
  }

  useEffect(() => {
    let live = true;
    verifySession().then(async (ok) => {
      if (!live || !ok) return;
      setAuthenticated(true);
      try {
        await Promise.all([refreshVideos(), refreshComplaints(), refreshGallery(), refreshContent(), refreshLibrary(), refreshLectures(), refreshNews(), refreshContact(), refreshDatabaseData()]);
      } catch (error) {
        console.error(error);
      }
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  // The inbox updates immediately when Realtime is enabled, with a short polling
  // fallback so new student messages are still visible if Realtime is unavailable.
  useEffect(() => {
    if (!authenticated) return;
    const channel = supabase
      .channel("admin-complaints-inbox")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "complaints" },
        (payload) => {
          void Promise.all([refreshComplaints(), refreshDatabaseData()])
            .then(() => {
              if (payload.eventType === "INSERT") setMessage("وصلت شكوى أو مقترح جديد إلى قاعدة بيانات الموقع.");
            })
            .catch((error) => console.error("Complaint inbox refresh failed", error));
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "profiles" },
        () => {
          void refreshDatabaseData().then(() => setMessage("تم تسجيل حساب طالب جديد في قاعدة بيانات الموقع."));
        },
      )
      .subscribe();

    const pollId = window.setInterval(() => {
      void Promise.all([refreshComplaints(), refreshDatabaseData()]).catch((error) => console.error("Admin database polling failed", error));
    }, 30_000);

    return () => {
      window.clearInterval(pollId);
      void supabase.removeChannel(channel);
    };
  }, [authenticated, refreshComplaints]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await adminLogin({ data: { passcode } });
      if (!result.ok) {
        setMessage(result.error === "locked" ? "تم إيقاف المحاولة مؤقتًا بسبب محاولات دخول غير صحيحة." : "بيانات الدخول غير صحيحة أو إعدادات الخادم غير مكتملة.");
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      });
      if (error || !(await verifySession())) {
        await supabase.auth.signOut();
        setMessage("تعذر التحقق من صلاحية الأدمن.");
        return;
      }
      setAuthenticated(true);
      setPasscode("");
      await Promise.all([refreshVideos(), refreshComplaints(), refreshGallery(), refreshContent(), refreshLibrary(), refreshLectures(), refreshNews(), refreshContact(), refreshDatabaseData()]);
    } catch {
      setMessage("تعذر تسجيل الدخول حاليًا. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !label.trim() || !lesson.trim()) {
      setMessage("أدخل عنوان الفيديو والدرس واختر ملف MP4.");
      return;
    }
    if (file.type !== "video/mp4" || !file.name.toLowerCase().endsWith(".mp4") || file.size > 50 * 1024 * 1024) {
      setMessage("يسمح بفيديو MP4 فقط، وبحجم لا يتجاوز 50 ميجابايت.");
      return;
    }
    if (thumbnailFile && (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(thumbnailFile.type) || thumbnailFile.size > 20 * 1024 * 1024)) {
      setMessage("صورة الغلاف يجب أن تكون JPG أو PNG أو WEBP أو AVIF وبحجم لا يتجاوز 20 ميجابايت.");
      return;
    }

    setBusy(true);
    setMessage("");
    const videoPath = `admin/${crypto.randomUUID()}.mp4`;
    const videoKey = key.trim() || `deaf-support:lesson:${crypto.randomUUID()}`;
    let uploadedVideoPath: string | null = null;
    let uploadedThumbnailPath: string | null = null;
    try {
      const { error: uploadError } = await supabase.storage.from("sign-videos").upload(videoPath, file, { contentType: "video/mp4", upsert: false });
      if (uploadError) throw uploadError;
      uploadedVideoPath = videoPath;

      let thumbnailPath: string | null = null;
      if (thumbnailFile) {
        const extension = thumbnailFile.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const coverPath = `sign-video-thumbnails/${crypto.randomUUID()}.${extension}`;
        const { error: coverError } = await supabase.storage.from("site-media").upload(coverPath, thumbnailFile, { contentType: thumbnailFile.type, upsert: false });
        if (coverError) throw coverError;
        thumbnailPath = coverPath;
        uploadedThumbnailPath = coverPath;
      } else {
        try {
          const thumbnail = await captureVideoThumbnail(file);
          const coverPath = `sign-video-thumbnails/${crypto.randomUUID()}.jpg`;
          const { error: coverError } = await supabase.storage.from("site-media").upload(coverPath, thumbnail, { contentType: "image/jpeg", upsert: false });
          if (coverError) throw coverError;
          thumbnailPath = coverPath;
          uploadedThumbnailPath = coverPath;
        } catch (thumbnailError) {
          console.warn("تعذر إنشاء غلاف تلقائي للفيديو؛ سيظهر الغلاف الافتراضي.", thumbnailError);
        }
      }

      await saveSignVideo({
        data: {
          key: videoKey,
          label: label.trim(),
          description: description.trim(),
          lesson: lesson.trim(),
          page: page.trim() || "/deaf-support",
          video_path: videoPath,
          file_name: file.name,
          thumbnail_path: thumbnailPath,
        },
      });

      uploadedVideoPath = null;
      uploadedThumbnailPath = null;
      setMessage("تم رفع الفيديو وحفظه في التخزين الدائم ونشره في مكتبة لغة الإشارة.");
      setKey("");
      setLabel("");
      setDescription("");
      setLesson("عام");
      setFile(null);
      setThumbnailFile(null);
      await refreshVideos();
    } catch (error) {
      if (uploadedVideoPath) await supabase.storage.from("sign-videos").remove([uploadedVideoPath]);
      if (uploadedThumbnailPath) await supabase.storage.from("site-media").remove([uploadedThumbnailPath]);
      console.error("Sign video upload failed", error);
      setMessage("فشل رفع الفيديو أو حفظ بياناته. تحقق من صيغة الملفات وصلاحية الإدارة والاتصال.");
    } finally {
      setBusy(false);
    }
  }

  function resetLectureDraft() {
    setEditingLectureId(null);
    setLectureDraft({
      dept_slug: "educational-technology",
      year_index: "0",
      day_of_week: "0",
      start_time: "09:00",
      end_time: "10:00",
      subject_name: "",
      lecture_type: "theoretical",
      instructor_name: "",
      room: "",
      location: "",
    });
  }

  function editLecture(item: AdminScheduleLecture) {
    setEditingLectureId(item.id);
    setLectureDraft({
      dept_slug: item.dept_slug,
      year_index: String(item.year_index),
      day_of_week: String(item.day_of_week),
      start_time: item.start_time.slice(0, 5),
      end_time: item.end_time.slice(0, 5),
      subject_name: item.subject_name,
      lecture_type: item.lecture_type,
      instructor_name: item.instructor_name,
      room: item.room,
      location: item.location,
    });
    document.getElementById("admin-lecture-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function saveLecture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lectureDraft.subject_name.trim()) {
      setMessage("أدخل اسم المادة أولًا.");
      return;
    }
    if (lectureDraft.end_time <= lectureDraft.start_time) {
      setMessage("وقت نهاية المحاضرة يجب أن يكون بعد وقت البداية.");
      return;
    }
    setBusy(true);
    setMessage("");
    const payload = {
      dept_slug: lectureDraft.dept_slug,
      year_index: Number(lectureDraft.year_index),
      day_of_week: Number(lectureDraft.day_of_week),
      start_time: lectureDraft.start_time,
      end_time: lectureDraft.end_time,
      subject_name: lectureDraft.subject_name.trim(),
      lecture_type: lectureDraft.lecture_type,
      instructor_name: lectureDraft.instructor_name.trim(),
      room: lectureDraft.room.trim(),
      location: lectureDraft.location.trim(),
      updated_at: new Date().toISOString(),
    };
    try {
      const query = editingLectureId
        ? supabase.from("schedule_lectures").update(payload).eq("id", editingLectureId)
        : supabase.from("schedule_lectures").insert(payload);
      const { error } = await query;
      if (error) throw error;
      await refreshLectures();
      resetLectureDraft();
      setMessage(editingLectureId ? "تم تعديل المحاضرة." : "تمت إضافة المحاضرة إلى الجدول.");
    } catch (error) {
      console.error("Lecture save failed", error);
      setMessage("تعذر حفظ المحاضرة. تحقق من صلاحية الإدارة والبيانات.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteLecture(id: string) {
    if (!window.confirm("هل تريد حذف هذه المحاضرة من الجدول؟")) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("schedule_lectures").delete().eq("id", id);
      if (error) throw error;
      await refreshLectures();
      if (editingLectureId === id) resetLectureDraft();
      setMessage("تم حذف المحاضرة من الجدول.");
    } catch (error) {
      console.error("Lecture delete failed", error);
      setMessage("تعذر حذف المحاضرة.");
    } finally {
      setBusy(false);
    }
  }

  function resetNewsDraft() {
    setEditingNewsId(null);
    setNewsDraft({
      title: "",
      body: "",
      tag: "عام",
      published_on: new Date().toISOString().slice(0, 10),
      urgent: false,
      published: false,
    });
    setNewsImageFile(null);
  }

  function editNews(item: AdminNewsItem) {
    setEditingNewsId(item.id);
    setNewsDraft({
      title: item.title,
      body: item.body,
      tag: item.tag,
      published_on: item.published_on,
      urgent: item.urgent,
      published: item.published,
    });
    setNewsImageFile(null);
    document.getElementById("admin-news-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function saveNews(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newsDraft.title.trim() || !newsDraft.body.trim()) {
      setMessage("أدخل عنوان الخبر ومحتواه.");
      return;
    }
    if (newsImageFile && (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(newsImageFile.type) || newsImageFile.size > 20 * 1024 * 1024)) {
      setMessage("صورة الخبر يجب أن تكون JPG أو PNG أو WEBP أو AVIF وبحجم لا يتجاوز 20 ميجابايت.");
      return;
    }
    setBusy(true);
    setMessage("");
    let uploadedImagePath: string | null = null;
    try {
      if (newsImageFile) {
        const extension = newsImageFile.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
        uploadedImagePath = `news/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("site-media").upload(uploadedImagePath, newsImageFile, {
          contentType: newsImageFile.type,
          upsert: false,
        });
        if (uploadError) throw uploadError;
      }

      const payload = {
        title: newsDraft.title.trim(),
        body: newsDraft.body.trim(),
        tag: newsDraft.tag.trim() || "عام",
        published_on: newsDraft.published_on,
        urgent: newsDraft.urgent,
        published: newsDraft.published,
        ...(uploadedImagePath ? { image_path: uploadedImagePath } : {}),
      };
      const query = editingNewsId
        ? supabase.from("news_items").update(payload).eq("id", editingNewsId)
        : supabase.from("news_items").insert({ ...payload, image_path: uploadedImagePath });
      const { error } = await query;
      if (error) throw error;
      await refreshNews();
      resetNewsDraft();
      setMessage(editingNewsId ? "تم تعديل الخبر." : "تمت إضافة الخبر.");
    } catch (error) {
      if (uploadedImagePath) await supabase.storage.from("site-media").remove([uploadedImagePath]);
      console.error("News save failed", error);
      setMessage("تعذر حفظ الخبر أو الإعلان.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleNewsPublished(item: AdminNewsItem) {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("news_items")
        .update({ published: !item.published })
        .eq("id", item.id);
      if (error) throw error;
      await refreshNews();
      setMessage(item.published ? "تم إخفاء الخبر عن الزوار." : "تم نشر الخبر للزوار.");
    } catch (error) {
      console.error("News publication update failed", error);
      setMessage("تعذر تغيير حالة نشر الخبر.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteNews(item: AdminNewsItem) {
    if (!window.confirm("هل تريد حذف هذا الخبر نهائيًا؟")) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("news_items").delete().eq("id", item.id);
      if (error) throw error;
      await refreshNews();
      if (editingNewsId === item.id) resetNewsDraft();
      setMessage("تم حذف الخبر.");
    } catch (error) {
      console.error("News delete failed", error);
      setMessage("تعذر حذف الخبر.");
    } finally {
      setBusy(false);
    }
  }

  async function saveContactInformation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contactFields.address.trim() || !contactFields.phone.trim() || !contactFields.email.trim()) {
      setMessage("أدخل العنوان والهاتف والبريد الإلكتروني على الأقل.");
      return;
    }
    setBusy(true);
    setMessage("");
    const rows = [
      { key: "contact.title", kind: "text", value: contactFields.title.trim() || "تواصل هنا" },
      { key: "contact.address", kind: "text", value: contactFields.address.trim() },
      { key: "contact.phone", kind: "text", value: contactFields.phone.trim() },
      { key: "contact.fax", kind: "text", value: contactFields.fax.trim() },
      { key: "contact.email", kind: "text", value: contactFields.email.trim() },
    ];
    try {
      const { error } = await supabase.from("site_content").upsert(rows, { onConflict: "key" });
      if (error) throw error;
      await Promise.all([refreshContact(), refreshContent()]);
      setMessage("تم حفظ بيانات التواصل. ستظهر البيانات الجديدة في تذييل الموقع بعد تحديث الصفحة.");
    } catch (error) {
      console.error("Contact information save failed", error);
      setMessage("تعذر حفظ بيانات التواصل.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadLibraryFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedLibraryId || !libraryFile) { setMessage("اختر مادة وملفًا أولًا."); return; }
    const formats: Record<string, string> = {
      "application/pdf": "PDF",
      "application/msword": "Word",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
    };
    const format = formats[libraryFile.type];
    if (!format || libraryFile.size > 50 * 1024 * 1024) {
      setMessage("يسمح بملفات PDF أو Word فقط، بحد أقصى 50 ميجابايت.");
      return;
    }
    setBusy(true);
    setMessage("");
    const path = `library/${crypto.randomUUID()}.${libraryFile.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "bin"}`;
    try {
      const current = libraryItems.find((item) => item.id === selectedLibraryId);
      const { error: uploadError } = await supabase.storage.from("documents").upload(path, libraryFile, {
        contentType: libraryFile.type,
        upsert: false,
      });
      if (uploadError) throw uploadError;
      const { error } = await supabase.from("library_items")
        .update({ file_path: path, file_name: libraryFile.name, format })
        .eq("id", selectedLibraryId);
      if (error) {
        await supabase.storage.from("documents").remove([path]);
        throw error;
      }
      if (current?.file_path && current.file_path !== path) {
        await supabase.storage.from("documents").remove([current.file_path]);
      }
      setLibraryFile(null);
      await refreshLibrary();
      setMessage("تم ربط الملف بالمادة الدراسية.");
    } catch (error) {
      console.error("Library file upload failed", error);
      setMessage("تعذر رفع ملف المكتبة. تحقق من صلاحية التخزين والاتصال.");
    } finally {
      setBusy(false);
    }
  }

  async function generateSavedVideoThumbnail(video: SignVideoRow) {
    if (!video.video_path) return;
    setBusy(true);
    setMessage("");
    let newThumbnailPath: string | null = null;
    try {
      const { data: signed, error: signedError } = await supabase.storage
        .from("sign-videos")
        .createSignedUrl(video.video_path, 300);
      if (signedError || !signed.signedUrl) throw signedError ?? new Error("تعذر فتح الفيديو.");
      const thumbnail = await captureVideoThumbnail(signed.signedUrl);
      newThumbnailPath = `sign-video-thumbnails/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage.from("site-media").upload(newThumbnailPath, thumbnail, {
        contentType: "image/jpeg",
        upsert: false,
      });
      if (uploadError) throw uploadError;
      await saveSignVideo({
        data: {
          key: video.key,
          label: video.label,
          page: video.page,
          video_path: video.video_path,
          file_name: video.file_name || "sign-language.mp4",
          thumbnail_path: newThumbnailPath,
        },
      });
      await refreshVideos();
      setMessage("تم إنشاء الصورة المصغرة من الفيديو المحفوظ دون تغيير ملف MP4.");
    } catch (error) {
      if (newThumbnailPath) await supabase.storage.from("site-media").remove([newThumbnailPath]);
      console.error("Saved sign video thumbnail generation failed", error);
      setMessage("تعذر إنشاء الصورة المصغرة. تأكد من أن ملف الفيديو يعمل ثم أعد المحاولة.");
    } finally {
      setBusy(false);
    }
  }

  async function saveVideoDetails(videoKey: string, video: SignVideoRow) {
    const draft = videoDrafts[videoKey] ?? { label: video.label, description: video.description, lesson: video.lesson, page: video.page };
    const nextLabel = draft.label.trim();
    const nextPage = draft.page.trim();
    const replacementVideo = videoReplacementFiles[videoKey] ?? null;
    const replacementCover = videoThumbnailFiles[videoKey] ?? null;
    if (!nextLabel || !nextPage || (!video.video_path && !replacementVideo)) {
      setMessage("أدخل عنوان الفيديو ومسار الصفحة، وتأكد من اختيار ملف فيديو.");
      return;
    }
    if (replacementVideo && (replacementVideo.type !== "video/mp4" || !replacementVideo.name.toLowerCase().endsWith(".mp4") || replacementVideo.size > 50 * 1024 * 1024)) {
      setMessage("الفيديو البديل يجب أن يكون MP4 وبحجم لا يتجاوز 50 ميجابايت.");
      return;
    }
    if (replacementCover && (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(replacementCover.type) || replacementCover.size > 20 * 1024 * 1024)) {
      setMessage("صورة الغلاف يجب أن تكون JPG أو PNG أو WEBP أو AVIF وبحجم لا يتجاوز 20 ميجابايت.");
      return;
    }

    setBusy(true);
    setMessage("");
    let uploadedVideoPath: string | null = null;
    let uploadedThumbnailPath: string | null = null;
    try {
      let nextVideoPath = video.video_path;
      let nextFileName = video.file_name || "sign-language.mp4";
      if (replacementVideo) {
        nextVideoPath = `admin/${crypto.randomUUID()}.mp4`;
        const { error } = await supabase.storage.from("sign-videos").upload(nextVideoPath, replacementVideo, { contentType: "video/mp4", upsert: false });
        if (error) throw error;
        uploadedVideoPath = nextVideoPath;
        nextFileName = replacementVideo.name;
      }

      let nextThumbnailPath = video.thumbnail_path;
      if (replacementCover) {
        const extension = replacementCover.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const coverPath = `sign-video-thumbnails/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage.from("site-media").upload(coverPath, replacementCover, { contentType: replacementCover.type, upsert: false });
        if (error) throw error;
        nextThumbnailPath = coverPath;
        uploadedThumbnailPath = coverPath;
      } else if (replacementVideo && !video.thumbnail_path) {
        try {
          const thumbnail = await captureVideoThumbnail(replacementVideo);
          const coverPath = `sign-video-thumbnails/${crypto.randomUUID()}.jpg`;
          const { error } = await supabase.storage.from("site-media").upload(coverPath, thumbnail, { contentType: "image/jpeg", upsert: false });
          if (error) throw error;
          nextThumbnailPath = coverPath;
          uploadedThumbnailPath = coverPath;
        } catch (thumbnailError) {
          console.warn("تعذر إنشاء غلاف تلقائي للفيديو البديل.", thumbnailError);
        }
      }

      await saveSignVideo({
        data: {
          key: videoKey,
          label: nextLabel,
          description: draft.description.trim(),
          lesson: draft.lesson.trim() || "عام",
          page: nextPage,
          video_path: nextVideoPath || "",
          file_name: nextFileName,
          thumbnail_path: nextThumbnailPath,
        },
      });
      uploadedVideoPath = null;
      uploadedThumbnailPath = null;
      setVideoReplacementFiles((current) => ({ ...current, [videoKey]: null }));
      setVideoThumbnailFiles((current) => ({ ...current, [videoKey]: null }));
      setMessage("تم حفظ تعديلات الفيديو والصورة والوصف.");
      await refreshVideos();
    } catch (error) {
      if (uploadedVideoPath) await supabase.storage.from("sign-videos").remove([uploadedVideoPath]);
      if (uploadedThumbnailPath) await supabase.storage.from("site-media").remove([uploadedThumbnailPath]);
      console.error("Sign video update failed", error);
      setMessage("تعذر حفظ التعديلات. تأكد من صلاحية الإدارة وصحة الملفات.");
    } finally {
      setBusy(false);
    }
  }

  async function removeVideo(videoKey: string) {
    if (!window.confirm("هل تريد حذف فيديو لغة الإشارة هذا؟")) return;
    setBusy(true);
    setMessage("");
    try {
      await deleteSignVideo({ data: { key: videoKey } });
      await refreshVideos();
      setMessage("تم حذف الفيديو.");
    } catch (error) {
      console.error(error);
      setMessage("تعذر حذف الفيديو.");
    } finally {
      setBusy(false);
    }
  }

  async function saveTextOverride(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contentKey.trim() || !contentValue.trim()) { setMessage("أدخل مفتاح النص والنص الجديد."); return; }
    setBusy(true);
    try {
      const { error } = await supabase.from("site_content").upsert({ key: contentKey.trim(), kind: "text", value: contentValue.trim() }, { onConflict: "key" });
      if (error) throw error;
      await refreshContent();
      setMessage("تم حفظ النص. افتح الصفحة المعنية أو حدّثها لرؤية التعديل.");
    } catch (error) {
      console.error(error);
      setMessage("تعذر حفظ النص.");
    } finally { setBusy(false); }
  }

  async function deleteTextOverride(key: string) {
    if (!window.confirm("إزالة التعديل وإرجاع النص الأصلي؟")) return;
    const { error } = await supabase.from("site_content").delete().eq("key", key);
    if (error) { setMessage("تعذر إزالة تعديل النص."); return; }
    await refreshContent();
    setMessage("تمت إزالة التعديل.");
  }

  async function uploadGalleryImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!galleryFile) { setMessage("اختر صورة أولًا."); return; }
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(galleryFile.type) || galleryFile.size > 20 * 1024 * 1024) {
      setMessage("الصيغ المسموحة JPG وPNG وWEBP وAVIF، بحد أقصى 20 ميجابايت.");
      return;
    }
    setBusy(true);
    setMessage("");
    const ext = galleryFile.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
    const path = `gallery/${crypto.randomUUID()}.${ext}`;
    try {
      const { error: uploadError } = await supabase.storage.from("site-media").upload(path, galleryFile, { contentType: galleryFile.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error } = await supabase.from("gallery_images").insert({ image_path: path, caption: galleryCaption.trim(), category: galleryCategory, sort_order: gallery.length });
      if (error) {
        await supabase.storage.from("site-media").remove([path]);
        throw error;
      }
      setGalleryFile(null);
      setGalleryCaption("");
      await refreshGallery();
      setMessage("تمت إضافة الصورة إلى المعرض.");
    } catch (error) {
      console.error(error);
      setMessage("تعذر رفع الصورة أو حفظها.");
    } finally { setBusy(false); }
  }

  async function saveGalleryCaption(item: AdminGalleryImage) {
    const caption = captionDrafts[item.id] ?? item.caption;
    const { error } = await supabase.from("gallery_images").update({ caption }).eq("id", item.id);
    if (error) { setMessage("تعذر تحديث وصف الصورة."); return; }
    await refreshGallery();
    setMessage("تم تحديث وصف الصورة.");
  }

  async function deleteGalleryImage(item: AdminGalleryImage) {
    if (!window.confirm("هل تريد حذف هذه الصورة من المعرض؟")) return;
    setBusy(true);
    try {
      const { error: storageError } = await supabase.storage.from("site-media").remove([item.image_path]);
      if (storageError) throw storageError;
      const { error } = await supabase.from("gallery_images").delete().eq("id", item.id);
      if (error) throw error;
      await refreshGallery();
      setMessage("تم حذف الصورة.");
    } catch (error) {
      console.error(error);
      setMessage("تعذر حذف الصورة.");
    } finally { setBusy(false); }
  }

  async function saveComplaintReply(item: AdminComplaint) {
    setBusy(true);
    setMessage("");
    try {
      const reply = (replyDrafts[item.id] ?? item.admin_reply ?? "").trim();
      const { error } = await supabase.from("complaints").update({
        status: item.status,
        admin_reply: reply || null,
        replied_at: reply ? new Date().toISOString() : null,
      }).eq("id", item.id);
      if (error) throw error;
      await refreshComplaints();
      setMessage("تم حفظ حالة الرسالة والرد.");
    } catch (error) {
      console.error(error);
      setMessage("تعذر حفظ الرد. تحقق من صلاحية الأدمن.");
    } finally {
      setBusy(false);
    }
  }

  async function openAttachment(path: string) {
    const { data, error } = await supabase.storage.from("complaint-attachments").createSignedUrl(path, 300);
    if (error || !data.signedUrl) {
      setMessage("تعذر فتح الصورة المرفقة.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function signOut() {
    await supabase.auth.signOut();
    setAuthenticated(false);
    setVideos({});
    setComplaints([]);
    setGallery([]);
    setContentRows([]);
    setLibraryItems([]);
    setSelectedLibraryId("");
    setReplyDrafts({});
    setCaptionDrafts({});
    setDatabaseRecords([]);
    setDatabaseUsers([]);
    setDatabaseSelectedRecord(null);
    setDatabasePanelOpen(false);
  }

  const filteredDatabaseRecords = databaseRecords
    .filter((record) => {
      const query = [record.id, record.category, record.title, record.detail, record.email, record.created_at].join(" ").toLocaleLowerCase("ar-EG");
      const recordDate = record.created_at?.slice(0, 10) ?? "";
      return (databaseTab === "all" || record.category === databaseTab) && (!databaseFrom || recordDate >= databaseFrom) && (!databaseTo || recordDate <= databaseTo) && (!databaseSearch.trim() || query.includes(databaseSearch.trim().toLocaleLowerCase("ar-EG")));
    })
    .sort((a, b) => {
      const aTime = Date.parse(a.created_at) || 0;
      const bTime = Date.parse(b.created_at) || 0;
      return databaseSort === "newest" ? bTime - aTime : aTime - bTime;
    });

  const recentDatabaseRecords = databaseRecords.filter((record) => {
    const timestamp = Date.parse(record.created_at);
    return Number.isFinite(timestamp) && timestamp >= Date.now() - 7 * 24 * 60 * 60 * 1000;
  }).length;

  function exportDatabaseRecords() {
    const csvCell = (value: unknown) => {
      let cell = String(value ?? "").replace(/\r?\n/g, " ");
      if (/^[\s]*[=+\-@]/.test(cell)) cell = "'" + cell;
      return '"' + cell.replace(/"/g, '""') + '"';
    };
    const rows = [["التصنيف", "المعرّف", "العنوان", "التفاصيل", "البريد الإلكتروني", "التاريخ", "البيانات الكاملة"], ...filteredDatabaseRecords.map((record) => [record.category, record.id, record.title, record.detail, record.email, record.created_at, JSON.stringify(record.raw)])];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "site-database-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mx-auto min-h-[70vh] max-w-5xl px-4 py-12" dir="rtl">
      <div className="mb-8">
        <p className="text-sm font-semibold text-gold">بوابة الإدارة</p>
        <h1 className="mt-2 text-3xl font-bold text-foreground">إدارة محتوى الموقع</h1>
        <p className="mt-2 text-muted-foreground">إدارة فيديوهات لغة الإشارة المخزنة في مساحة التخزين الدائمة.</p>
      </div>

      {!authenticated ? (
        <form onSubmit={signIn} className="max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <label className="block text-sm font-semibold text-foreground" htmlFor="admin-passcode">رمز دخول الأدمن</label>
          <input id="admin-passcode" type="password" autoComplete="current-password" value={passcode} onChange={(event) => setPasscode(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-4 text-foreground" required />
          <button disabled={busy} className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ التحقق..." : "دخول الإدارة"}</button>
        </form>
      ) : (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold text-success">تم التحقق من صلاحية الأدمن</p>
            <button type="button" onClick={signOut} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-muted">تسجيل الخروج</button>
          </div>

          <button type="button" aria-expanded={databasePanelOpen} aria-controls="admin-database-panel" onClick={() => setDatabasePanelOpen((open) => !open)} className="flex w-full items-center gap-4 rounded-2xl border-2 border-primary/40 bg-card p-5 text-right shadow-soft transition hover:border-primary hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Database className="size-8" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><span className="block text-lg font-bold text-foreground">قاعدة بيانات الموقع – Database</span><span className="mt-1 block text-sm text-muted-foreground">افتح السجلات الحقيقية للمستخدمين والطلاب والشكاوى ومحتوى الموقع</span></span>
            <span className="shrink-0 rounded-lg bg-primary px-3 py-2 text-sm font-bold text-primary-foreground">{databasePanelOpen ? "إخفاء اللوحة" : "فتح قاعدة البيانات"}</span>
          </button>
          {databasePanelOpen && <section id="admin-database-panel" className="rounded-2xl border-2 border-primary/30 bg-card p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3"><span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Database className="size-8"/></span><div><h2 className="text-xl font-bold text-foreground">قاعدة بيانات الموقع – Database</h2><p className="text-sm text-muted-foreground">عرض مركزي للسجلات المحفوظة فعليًا في قاعدة بيانات الموقع</p></div></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void refreshDatabaseData()} disabled={databaseLoading} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground disabled:opacity-50"><RefreshCw className={databaseLoading ? "size-4 animate-spin" : "size-4"} /> تحديث البيانات</button>
                <button type="button" onClick={() => setDatabasePanelOpen(false)} className="rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted">إغلاق اللوحة</button>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">إجمالي السجلات المجمعة</p><p className="mt-1 text-2xl font-bold text-foreground">{databaseRecords.length}</p></div>
              <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">حسابات المستخدمين</p><p className="mt-1 text-2xl font-bold text-foreground">{databaseUsers.length}</p></div>
              <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">الشكاوى والمقترحات</p><p className="mt-1 text-2xl font-bold text-foreground">{databaseRecords.filter(x => x.category === "complaint" || x.category === "suggestion").length}</p></div>
              <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">سجلات آخر 7 أيام</p><p className="mt-1 text-2xl font-bold text-foreground">{recentDatabaseRecords}</p></div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {([{id:"all",label:"جميع البيانات"},{id:"student",label:"بيانات الطلاب"},{id:"user",label:"بيانات المستخدمين"},{id:"complaint",label:"الشكاوى"},{id:"suggestion",label:"المقترحات"},{id:"requests",label:"الطلبات والنماذج"},{id:"content",label:"محتوى الموقع"}]).map(tab=><button key={tab.id} type="button" onClick={()=>setDatabaseTab(tab.id)} aria-pressed={databaseTab===tab.id} className={databaseTab===tab.id?"rounded-lg bg-primary px-3 py-2 text-sm font-bold text-primary-foreground":"rounded-lg border border-border px-3 py-2 text-sm text-foreground"}>{tab.label}</button>)}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_170px_170px_170px_auto]">
              <label className="relative"><span className="sr-only">البحث في السجلات</span><Search className="absolute right-3 top-3 size-4 text-muted-foreground" /><input value={databaseSearch} onChange={(event) => setDatabaseSearch(event.target.value)} placeholder="ابحث بالاسم أو البريد أو المعرّف أو المحتوى..." className="h-10 w-full rounded-lg border border-input bg-background pr-9 pl-3 text-sm text-foreground" /></label>
              <label className="space-y-1 text-xs text-muted-foreground">من تاريخ<input type="date" value={databaseFrom} onChange={(event) => setDatabaseFrom(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground" /></label>
              <label className="space-y-1 text-xs text-muted-foreground">إلى تاريخ<input type="date" value={databaseTo} min={databaseFrom || undefined} onChange={(event) => setDatabaseTo(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground" /></label>
              <label className="space-y-1 text-xs text-muted-foreground">ترتيب التاريخ<select value={databaseSort} onChange={(event) => setDatabaseSort(event.target.value as "newest" | "oldest")} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground"><option value="newest">الأحدث أولًا</option><option value="oldest">الأقدم أولًا</option></select></label>
              <button type="button" onClick={exportDatabaseRecords} disabled={filteredDatabaseRecords.length === 0} className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"><Download className="size-4" /> تصدير Excel / CSV</button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">عدد النتائج المطابقة للفلاتر: {filteredDatabaseRecords.length}</p>
            <div className="mt-4 overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[850px] text-right text-sm">
                <thead className="bg-muted text-foreground"><tr><th className="p-3">النوع</th><th className="p-3">الاسم / العنوان</th><th className="p-3">التفاصيل</th><th className="p-3">البريد الإلكتروني</th><th className="p-3">تاريخ التسجيل / الإرسال</th><th className="p-3">تفاصيل</th></tr></thead>
                <tbody>{filteredDatabaseRecords.map((record) => (
                  <tr key={record.category + ":" + record.id} className="border-t border-border text-foreground">
                    <td className="p-3">{record.category === "student" ? "طالب" : record.category === "user" ? "مستخدم" : record.category === "complaint" ? "شكوى" : record.category === "suggestion" ? "مقترح" : "محتوى الموقع"}</td>
                    <td className="max-w-[220px] p-3 font-semibold">{record.title}</td><td className="max-w-[320px] whitespace-pre-wrap p-3">{record.detail}</td><td className="p-3" dir="ltr">{record.email || "—"}</td><td className="whitespace-nowrap p-3">{record.created_at ? new Date(record.created_at).toLocaleString("ar-EG") : "—"}</td>
                    <td className="p-3"><button type="button" onClick={() => setDatabaseSelectedRecord(record)} className="rounded-lg border border-primary/40 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/5">عرض السجل</button></td>
                  </tr>
                ))}</tbody>
              </table>
              {!databaseLoading && filteredDatabaseRecords.length === 0 && <p className="p-6 text-center text-muted-foreground">{databaseTab === "requests" ? "لا توجد جداول أو نماذج طلبات مرتبطة بقاعدة البيانات الحالية. أضف مخططها من Lovable ثم يمكن ربطها هنا." : "لا توجد سجلات تطابق البحث والفلاتر الحالية."}</p>}
              {databaseLoading && <p className="p-6 text-center text-muted-foreground">جارٍ تحميل السجلات الحقيقية...</p>}
            </div>
            <div className="mt-5 border-t border-border pt-5">
              <h3 className="flex items-center gap-2 font-bold text-foreground"><Users className="size-5"/> حسابات المستخدمين المسجلة في Auth</h3>
              <p className="mt-1 text-xs text-muted-foreground">تُجلب الحسابات من واجهة الإدارة الآمنة على الخادم، ولا يتم عرض كلمات المرور أو تجزئاتها.</p>
              <div className="mt-3 overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[600px] text-right text-sm"><thead className="bg-muted"><tr><th className="p-3">الاسم</th><th className="p-3">البريد الإلكتروني</th><th className="p-3">تاريخ التسجيل</th><th className="p-3">آخر تسجيل دخول</th></tr></thead><tbody>{databaseUsers.map(u=><tr key={u.id} className="border-t border-border text-foreground"><td className="p-3">{u.full_name||"—"}</td><td className="p-3" dir="ltr">{u.email}</td><td className="p-3">{new Date(u.created_at).toLocaleString("ar-EG")}</td><td className="p-3">{u.last_sign_in_at?new Date(u.last_sign_in_at).toLocaleString("ar-EG"):"لم يسجل الدخول بعد"}</td></tr>)}</tbody></table></div>
            </div>
            <p className="mt-4 text-xs leading-6 text-muted-foreground">تعرض هذه اللوحة بيانات الجداول الموجودة فعلًا، ولا تنشئ سجلات وهمية. قسم الطلبات والنماذج غير متصل بعد لعدم وجود جدول مخصص له في قاعدة البيانات الحالية؛ يلزم إعداد مخططه عبر Lovable قبل تفعيل الحفظ والعرض.</p>
            {databaseSelectedRecord && (
              <div role="dialog" aria-modal="true" aria-labelledby="database-record-title" className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
                <section className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl">
                  <div className="flex items-center justify-between gap-3"><h3 id="database-record-title" className="text-lg font-bold text-foreground">تفاصيل السجل</h3><button type="button" onClick={() => setDatabaseSelectedRecord(null)} className="rounded-lg border border-border px-3 py-2 text-sm text-foreground">إغلاق</button></div>
                  <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div><dt className="text-xs text-muted-foreground">التصنيف</dt><dd className="mt-1 font-semibold text-foreground">{databaseSelectedRecord.category}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">المعرّف</dt><dd className="mt-1 break-all font-mono text-xs text-foreground">{databaseSelectedRecord.id}</dd></div>
                    <div className="sm:col-span-2"><dt className="text-xs text-muted-foreground">العنوان</dt><dd className="mt-1 font-semibold text-foreground">{databaseSelectedRecord.title}</dd></div>
                    <div className="sm:col-span-2"><dt className="text-xs text-muted-foreground">التفاصيل</dt><dd className="mt-1 whitespace-pre-wrap text-foreground">{databaseSelectedRecord.detail}</dd></div>
                    {databaseSelectedRecord.email && <div><dt className="text-xs text-muted-foreground">البريد الإلكتروني</dt><dd dir="ltr" className="mt-1 break-all text-foreground">{databaseSelectedRecord.email}</dd></div>}
                    <div><dt className="text-xs text-muted-foreground">التاريخ</dt><dd className="mt-1 text-foreground">{databaseSelectedRecord.created_at ? new Date(databaseSelectedRecord.created_at).toLocaleString("ar-EG") : "—"}</dd></div>
                  </dl>
                  <h4 className="mt-5 text-sm font-bold text-foreground">حقول السجل المحفوظة</h4><pre dir="ltr" className="mt-2 max-h-64 overflow-auto rounded-xl bg-muted p-3 text-left text-xs text-foreground">{JSON.stringify(databaseSelectedRecord.raw, null, 2)}</pre>
                </section>
              </div>
            )}
          </section>}
          <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <div>
              <p className="text-sm font-semibold text-gold">مكتبة لغة الإشارة المصرية</p>
              <h2 className="mt-1 text-xl font-bold text-foreground">إدارة شروحات لغة الإشارة</h2>
              <p className="mt-1 text-sm text-muted-foreground">أضيفي الفيديو والغلاف والوصف والدرس من جهازك مباشرة. تُحفظ الملفات في مساحة التخزين الدائمة للموقع.</p>
            </div>
            <form onSubmit={uploadVideo} className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm font-semibold text-foreground">عنوان الفيديو
                <input value={label} onChange={(event) => setLabel(event.target.value)} maxLength={200} placeholder="مثال: التحية والتعارف" className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
              </label>
              <label className="space-y-2 text-sm font-semibold text-foreground">القسم أو الدرس
                <input value={lesson} onChange={(event) => setLesson(event.target.value)} maxLength={200} placeholder="مثال: أساسيات لغة الإشارة" className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
              </label>
              <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">وصف مختصر للفيديو
                <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} placeholder="اكتبي ما سيتعلمه الطالب من هذا الفيديو..." className="w-full rounded-lg border border-input bg-background p-3" />
              </label>
              <label className="space-y-2 text-sm font-semibold text-foreground">ملف الفيديو (MP4 – حتى 50MB)
                <input type="file" accept="video/mp4,.mp4" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" required />
              </label>
              <label className="space-y-2 text-sm font-semibold text-foreground">صورة غلاف الفيديو (اختياري – حتى 20MB)
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setThumbnailFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" />
                <span className="block text-xs font-normal text-muted-foreground">إذا لم تختاري صورة، سيحاول الموقع إنشاء غلاف تلقائي من الفيديو.</span>
              </label>
              <p className="text-xs text-muted-foreground md:col-span-2">بعد الحفظ يظهر الفيديو في صفحة «الصم وضعاف السمع» ويمكن للطلاب تشغيله مباشرة داخل الموقع.</p>
              <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50 md:col-span-2">{busy ? "جارٍ الرفع والحفظ..." : "رفع الفيديو ونشره"}</button>
            </form>
          </section>
          <section className="space-y-5 rounded-2xl border border-border bg-card p-6">
            <div>
              <p className="text-sm font-semibold text-gold">إدارة الجداول التفاعلية</p>
              <h2 className="mt-1 text-xl font-bold text-foreground">{editingLectureId ? "تعديل محاضرة" : "إضافة محاضرة جديدة"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">كل حفظ أو تعديل أو حذف يظهر مباشرة في جدول الطلاب.</p>
            </div>
            <form id="admin-lecture-form" onSubmit={saveLecture} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-2 text-sm text-foreground">القسم
                <select value={lectureDraft.dept_slug} onChange={(event) => setLectureDraft((current) => ({ ...current, dept_slug: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">الفرقة
                <select value={lectureDraft.year_index} onChange={(event) => setLectureDraft((current) => ({ ...current, year_index: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">اليوم
                <select value={lectureDraft.day_of_week} onChange={(event) => setLectureDraft((current) => ({ ...current, day_of_week: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  {["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"].map((item,index) => <option key={item} value={String(index)}>{item}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">نوع المحاضرة
                <select value={lectureDraft.lecture_type} onChange={(event) => setLectureDraft((current) => ({ ...current, lecture_type: event.target.value as "theoretical" | "practical" }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  <option value="theoretical">نظري</option><option value="practical">عملي</option>
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">من الساعة
                <input type="time" value={lectureDraft.start_time} onChange={(event) => setLectureDraft((current) => ({ ...current, start_time: event.target.value }))} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">إلى الساعة
                <input type="time" value={lectureDraft.end_time} onChange={(event) => setLectureDraft((current) => ({ ...current, end_time: event.target.value }))} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">اسم المادة
                <input value={lectureDraft.subject_name} onChange={(event) => setLectureDraft((current) => ({ ...current, subject_name: event.target.value }))} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">اسم الدكتور
                <input value={lectureDraft.instructor_name} onChange={(event) => setLectureDraft((current) => ({ ...current, instructor_name: event.target.value }))} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">القاعة
                <input value={lectureDraft.room} onChange={(event) => setLectureDraft((current) => ({ ...current, room: event.target.value }))} maxLength={120} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">المكان
                <input value={lectureDraft.location} onChange={(event) => setLectureDraft((current) => ({ ...current, location: event.target.value }))} maxLength={160} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الحفظ..." : editingLectureId ? "حفظ التعديل" : "إضافة المحاضرة"}</button>
                {editingLectureId && <button type="button" onClick={resetLectureDraft} className="rounded-xl border border-border px-5 py-3 font-semibold text-foreground">إلغاء التعديل</button>}
              </div>
            </form>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-foreground">المحاضرات المسجلة ({lectures.length})</h3>
                  <p className="mt-1 text-xs text-muted-foreground">اضغط على أي خلية لفتح بيانات المحاضرة وتعديلها.</p>
                </div>
                <button type="button" onClick={() => void refreshLectures()} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground">تحديث القائمة</button>
              </div>
              {lectures.length === 0 ? (
                <p className="rounded-xl bg-muted p-5 text-sm text-muted-foreground">لم تتم إضافة محاضرات بعد.</p>
              ) : (
                <div className="w-full min-w-0 overflow-hidden rounded-xl border border-border">
                  <table className="w-full min-w-0 table-fixed border-collapse text-right text-[clamp(9px,2.35vw,11px)] leading-snug">
                    <colgroup>
                      <col className="w-[12%]" />
                      <col className="w-[18%]" />
                      <col className="w-[26%]" />
                      <col className="w-[18%]" />
                      <col className="w-[14%]" />
                      <col className="w-[12%]" />
                    </colgroup>
                    <thead>
                      <tr className="bg-ink text-ink-foreground">
                        <th scope="col" className="px-1 py-2 font-bold [overflow-wrap:anywhere]">اليوم</th>
                        <th scope="col" className="px-1 py-2 text-center font-bold [overflow-wrap:anywhere]">الموعد</th>
                        <th scope="col" className="px-1 py-2 font-bold [overflow-wrap:anywhere]">المادة / القسم / الفرقة</th>
                        <th scope="col" className="px-1 py-2 font-bold [overflow-wrap:anywhere]">الدكتور</th>
                        <th scope="col" className="px-1 py-2 font-bold [overflow-wrap:anywhere]">القاعة / المكان</th>
                        <th scope="col" className="px-1 py-2 text-center font-bold [overflow-wrap:anywhere]">حذف</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lectures.map((item) => (
                        <tr key={item.id} className="border-b border-border last:border-b-0 hover:bg-muted/30">
                          <td className="p-0 align-middle">
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل يوم محاضرة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-center font-semibold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 [overflow-wrap:anywhere]">
                              {["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"][item.day_of_week] ?? "—"}
                            </button>
                          </td>
                          <td className="p-0 align-middle">
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل موعد محاضرة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-center tabular-nums text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
                              <span className="block whitespace-nowrap">{item.start_time.slice(0,5)}</span>
                              <span className="block text-[0.78em] text-muted-foreground">إلى</span>
                              <span className="block whitespace-nowrap">{item.end_time.slice(0,5)}</span>
                            </button>
                          </td>
                          <td className="p-0 align-middle">
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل بيانات مادة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-right font-bold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 [overflow-wrap:anywhere]">
                              <span className="block">{item.subject_name}</span>
                              <span className="mt-1 inline-block rounded bg-muted px-1 py-0.5 text-[0.78em] font-semibold text-muted-foreground">{item.lecture_type === "theoretical" ? "نظري" : "عملي"}</span>
                              <span className="mt-1 block text-[0.78em] font-normal text-muted-foreground">{departments.find((dept) => dept.slug === item.dept_slug)?.name ?? item.dept_slug}</span>
                              <span className="block text-[0.78em] font-normal text-muted-foreground">{years[item.year_index] ?? item.year_index + 1}</span>
                            </button>
                          </td>
                          <td className="p-0 align-middle">
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل اسم الدكتور لمحاضرة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-right text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 [overflow-wrap:anywhere]">
                              {item.instructor_name || "—"}
                            </button>
                          </td>
                          <td className="p-0 align-middle">
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل القاعة والمكان لمحاضرة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-right text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 [overflow-wrap:anywhere]">
                              <span className="block">{item.room || "—"}</span>
                              <span className="mt-1 block text-[0.78em] text-muted-foreground">{item.location || "—"}</span>
                            </button>
                          </td>
                          <td className="p-0 align-middle">
                            <div className="flex min-h-12 items-center justify-center px-0.5 py-1">
                              <button type="button" disabled={busy} onClick={() => void deleteLecture(item.id)} aria-label={`حذف محاضرة ${item.subject_name}`} title="حذف المحاضرة" className="w-full rounded border border-destructive/50 px-1 py-2 text-[0.9em] font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50">حذف</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
          <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
            <h2 className="text-xl font-bold text-foreground">ملفات المكتبة التعليمية</h2>
            <p className="text-sm text-muted-foreground">اختر مادة موجودة ثم ارفع ملف PDF أو Word لربطه بها أو استبدال ملفها الحالي.</p>
            <form onSubmit={uploadLibraryFile} className="grid gap-3 md:grid-cols-2">
              <label className="space-y-2 text-sm text-foreground md:col-span-2">المادة
                <select value={selectedLibraryId} onChange={(event) => setSelectedLibraryId(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3" required>
                  <option value="">اختر مادة</option>
                  {libraryItems.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.dept} · {item.study_year}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">ملف PDF أو Word (حتى 50MB)
                <input type="file" accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.doc,.docx" onChange={(event) => setLibraryFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" required />
              </label>
              <button disabled={busy || !selectedLibraryId} className="self-end rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الرفع..." : "رفع أو استبدال ملف المادة"}</button>
            </form>
            <div className="space-y-2">
              {libraryItems.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"><div><p className="text-sm font-semibold text-foreground">{item.title}</p><p className="text-xs text-muted-foreground">{item.dept} · {item.study_year} · {item.file_name || "لم يرفع ملف بعد"}</p></div><span className="text-xs text-muted-foreground">{item.format}</span></article>)}
            </div>
          </section>
          <section className="space-y-5 rounded-2xl border border-border bg-card p-6">
            <div>
              <p className="text-sm font-semibold text-gold">مركز الأخبار والإعلانات</p>
              <h2 className="mt-1 text-xl font-bold text-foreground">{editingNewsId ? "تعديل خبر أو إعلان" : "إضافة خبر أو إعلان جديد"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">إضافة وتعديل وحذف الخبر، مع إمكانية نشره أو إخفائه عن الزوار.</p>
            </div>
            <form id="admin-news-form" onSubmit={saveNews} className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">عنوان الخبر
                <input value={newsDraft.title} onChange={(event) => setNewsDraft((current) => ({ ...current, title: event.target.value }))} maxLength={220} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">التفاصيل الكاملة
                <textarea rows={5} value={newsDraft.body} onChange={(event) => setNewsDraft((current) => ({ ...current, body: event.target.value }))} required className="w-full rounded-lg border border-input bg-background p-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">التصنيف
                <input value={newsDraft.tag} onChange={(event) => setNewsDraft((current) => ({ ...current, tag: event.target.value }))} maxLength={80} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">تاريخ النشر
                <input type="date" value={newsDraft.published_on} onChange={(event) => setNewsDraft((current) => ({ ...current, published_on: event.target.value }))} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">صورة الخبر (اختياري)
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setNewsImageFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" />
              </label>
              <label className="flex items-center gap-3 text-sm text-foreground"><input type="checkbox" checked={newsDraft.urgent} onChange={(event) => setNewsDraft((current) => ({ ...current, urgent: event.target.checked }))} /> إعلان عاجل</label>
              <label className="flex items-center gap-3 text-sm text-foreground"><input type="checkbox" checked={newsDraft.published} onChange={(event) => setNewsDraft((current) => ({ ...current, published: event.target.checked }))} /> نشر الخبر فور الحفظ</label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الحفظ..." : editingNewsId ? "حفظ تعديلات الخبر" : "إضافة الخبر"}</button>
                {editingNewsId && <button type="button" onClick={resetNewsDraft} className="rounded-xl border border-border px-5 py-3 font-semibold text-foreground">إلغاء التعديل</button>}
              </div>
            </form>
            <div className="space-y-2">
              <h3 className="font-bold text-foreground">الأخبار والإعلانات الحالية ({newsItems.length})</h3>
              {newsItems.map((item) => (
                <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
                  <div className="min-w-0">
                    <p className="font-bold text-foreground">{item.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{item.tag} · {new Date(item.published_on).toLocaleDateString("ar-EG")} · {item.published ? "منشور" : "مخفي"}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => editNews(item)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground">تعديل</button>
                    <button type="button" disabled={busy} onClick={() => void toggleNewsPublished(item)} className="rounded-lg bg-gold px-3 py-2 text-xs font-semibold text-gold-foreground">{item.published ? "إخفاء" : "نشر"}</button>
                    <button type="button" disabled={busy} onClick={() => void deleteNews(item)} className="rounded-lg border border-destructive/50 px-3 py-2 text-xs font-semibold text-destructive">حذف</button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="space-y-5 rounded-2xl border border-border bg-card p-6">
            <div>
              <p className="text-sm font-semibold text-gold">Contact Information</p>
              <h2 className="mt-1 text-xl font-bold text-foreground">إدارة بيانات التواصل</h2>
              <p className="mt-1 text-sm text-muted-foreground">غيّر العنوان أو الهاتف أو الفاكس أو البريد، وستظهر البيانات في تذييل صفحات الموقع.</p>
            </div>
            <form onSubmit={saveContactInformation} className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">عنوان القسم في التذييل
                <input value={contactFields.title} onChange={(event) => setContactFields((current) => ({ ...current, title: event.target.value }))} maxLength={100} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">عنوان الكلية
                <input value={contactFields.address} onChange={(event) => setContactFields((current) => ({ ...current, address: event.target.value }))} maxLength={300} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">رقم الهاتف
                <input value={contactFields.phone} onChange={(event) => setContactFields((current) => ({ ...current, phone: event.target.value }))} maxLength={80} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">رقم الفاكس
                <input value={contactFields.fax} onChange={(event) => setContactFields((current) => ({ ...current, fax: event.target.value }))} maxLength={80} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">البريد الإلكتروني
                <input type="email" value={contactFields.email} onChange={(event) => setContactFields((current) => ({ ...current, email: event.target.value }))} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50 sm:col-span-2">حفظ بيانات التواصل</button>
            </form>
          </section>

          <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
            <h2 className="text-xl font-bold text-foreground">تعديل نصوص الصفحات</h2>
            <p className="text-sm text-muted-foreground">استخدم مفتاح الربط الظاهر عند تمرير المؤشر فوق أيقونة لغة الإشارة بجانب النص. التعديل يُطبّق على النص المطابق لهذا المفتاح فقط.</p>
            <form onSubmit={saveTextOverride} className="grid gap-3">
              <label className="space-y-2 text-sm text-foreground">مفتاح النص<input value={contentKey} onChange={(event) => setContentKey(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3" required /></label>
              <label className="space-y-2 text-sm text-foreground">النص الجديد<textarea rows={3} value={contentValue} onChange={(event) => setContentValue(event.target.value)} className="w-full rounded-lg border border-input bg-background p-3" required /></label>
              <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">حفظ النص</button>
            </form>
            <div className="space-y-2">
              {contentRows.map((row) => <article key={row.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"><div className="min-w-0"><code className="block break-all text-xs text-muted-foreground">{row.key}</code><p className="mt-1 truncate text-sm text-foreground">{row.value}</p></div><button type="button" onClick={() => deleteTextOverride(row.key)} className="rounded-lg border border-destructive/50 px-3 py-2 text-xs text-destructive">إرجاع الأصلي</button></article>)}
            </div>
          </section>
          <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
            <h2 className="text-xl font-bold text-foreground">معرض صور الكلية</h2>
            <form onSubmit={uploadGalleryImage} className="grid gap-3 md:grid-cols-2">
              <label className="space-y-2 text-sm text-foreground">الصورة الأصلية<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setGalleryFile(event.target.files?.[0] ?? null)} required className="block w-full text-sm" /></label>
              <label className="space-y-2 text-sm text-foreground">وصف الصورة<input value={galleryCaption} onChange={(event) => setGalleryCaption(event.target.value)} maxLength={200} className="h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
              <label className="space-y-2 text-sm text-foreground">تصنيف الصورة<select value={galleryCategory} onChange={(event) => setGalleryCategory(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3"><option>مباني الكلية</option><option>الأقسام</option><option>القاعات والمعامل</option><option>الطلاب والأنشطة</option><option>المكتبة والمدرجات</option></select></label>
              <button disabled={busy} className="self-end rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">رفع الصورة للمعرض</button>
            </form>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gallery.map((item) => (
                <article key={item.id} className="overflow-hidden rounded-xl border border-border">
                  <img src={`/api/public/media/site-media/${item.image_path.split("/").map(encodeURIComponent).join("/")}`} alt={item.caption || "صورة من الكلية"} className="aspect-[4/3] w-full object-cover" />
                  <div className="space-y-2 p-3">
                    <p className="text-xs text-muted-foreground">{item.category}</p>
                    <input value={captionDrafts[item.id] ?? item.caption} onChange={(event) => setCaptionDrafts((current) => ({ ...current, [item.id]: event.target.value }))} className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm" aria-label="وصف الصورة" />
                    <div className="flex gap-2"><button type="button" onClick={() => saveGalleryCaption(item)} className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground">حفظ الوصف</button><button type="button" disabled={busy} onClick={() => deleteGalleryImage(item)} className="rounded-lg border border-destructive/50 px-3 py-2 text-xs text-destructive">حذف</button></div>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-foreground">الشكاوى والاقتراحات</h2>
            {complaints.length === 0 ? <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا توجد رسائل واردة.</p> : complaints.map((item) => (
              <article key={item.id} className="space-y-3 rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-foreground">{item.subject}</h3>
                  <span className="rounded-full bg-muted px-3 py-1 text-xs text-foreground">{item.kind === "complaint" ? "شكوى" : "اقتراح"} · {new Date(item.created_at).toLocaleString("ar-EG")}</span>
                </div>
                <p className="text-xs text-muted-foreground">صاحب الرسالة: {item.user_name || "اسم غير متاح"} · {item.user_email || "البريد غير متاح"} · معرّف الحساب: {item.user_id}</p>
                <p className="whitespace-pre-wrap text-foreground">{item.details}</p>
                {item.attachments.length > 0 && <div className="flex flex-wrap gap-2">{item.attachments.map((path) => <button key={path} type="button" onClick={() => openAttachment(path)} className="rounded-lg border border-border px-3 py-2 text-xs text-foreground hover:bg-muted">فتح صورة مرفقة</button>)}</div>}
                <label className="block space-y-2 text-sm text-foreground">حالة الرسالة
                  <select value={item.status} onChange={(event) => setComplaints((current) => current.map((row) => row.id === item.id ? { ...row, status: event.target.value } : row))} className="h-10 w-full rounded-lg border border-input bg-background px-3">
                    <option value="new">جديدة</option><option value="in_review">قيد المراجعة</option><option value="resolved">تم الحل</option>
                  </select>
                </label>
                <label className="block space-y-2 text-sm text-foreground">رد الإدارة
                  <textarea rows={3} value={replyDrafts[item.id] ?? item.admin_reply ?? ""} onChange={(event) => setReplyDrafts((current) => ({ ...current, [item.id]: event.target.value }))} className="w-full rounded-lg border border-input bg-background p-3" />
                </label>
                <button type="button" disabled={busy} onClick={() => saveComplaintReply(item)} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">حفظ الحالة والرد</button>
              </article>
            ))}
          </section>
          <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
            <div>
              <h2 className="text-xl font-bold text-foreground">الفيديوهات المحفوظة</h2>
              <p className="mt-1 text-sm text-muted-foreground">يمكنك تعديل العنوان والوصف والدرس، أو استبدال الفيديو والغلاف، أو حذف المحتوى. هذه الأدوات خاصة بالإدارة.</p>
            </div>
            {Object.keys(videos).length === 0 ? (
              <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا توجد فيديوهات محفوظة حتى الآن.</p>
            ) : Object.entries(videos).map(([videoKey, video]) => {
              const draft = videoDrafts[videoKey] ?? { label: video.label, description: video.description, lesson: video.lesson, page: video.page };
              const replacement = videoReplacementFiles[videoKey] ?? null;
              const cover = videoThumbnailFiles[videoKey] ?? null;
              return (
                <article key={videoKey} className="grid gap-3 rounded-xl border border-border p-4 md:grid-cols-2">
                  <label className="space-y-2 text-sm font-semibold text-foreground">عنوان الفيديو
                    <input value={draft.label} onChange={(event) => setVideoDrafts((current) => ({ ...current, [videoKey]: { ...draft, label: event.target.value } }))} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
                  </label>
                  <label className="space-y-2 text-sm font-semibold text-foreground">القسم أو الدرس
                    <input value={draft.lesson} onChange={(event) => setVideoDrafts((current) => ({ ...current, [videoKey]: { ...draft, lesson: event.target.value } }))} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
                  </label>
                  <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">الوصف
                    <textarea rows={2} value={draft.description} onChange={(event) => setVideoDrafts((current) => ({ ...current, [videoKey]: { ...draft, description: event.target.value } }))} maxLength={500} className="w-full rounded-lg border border-input bg-background p-3" />
                  </label>
                  <label className="space-y-2 text-sm font-semibold text-foreground">استبدال ملف الفيديو (اختياري)
                    <input type="file" accept="video/mp4,.mp4" onChange={(event) => setVideoReplacementFiles((current) => ({ ...current, [videoKey]: event.target.files?.[0] ?? null }))} className="block w-full text-sm" />
                    <span className="block text-xs font-normal text-muted-foreground">{replacement?.name || video.file_name || "لم يتم اختيار ملف بديل"}</span>
                  </label>
                  <label className="space-y-2 text-sm font-semibold text-foreground">تغيير صورة الغلاف (اختياري)
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setVideoThumbnailFiles((current) => ({ ...current, [videoKey]: event.target.files?.[0] ?? null }))} className="block w-full text-sm" />
                    <span className="block text-xs font-normal text-muted-foreground">{cover?.name || (video.thumbnail_path ? "توجد صورة غلاف محفوظة" : "سيتم استخدام صورة افتراضية")}</span>
                  </label>
                  <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">صفحة العرض
                    <input value={draft.page} onChange={(event) => setVideoDrafts((current) => ({ ...current, [videoKey]: { ...draft, page: event.target.value } }))} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
                    <div className="min-w-0"><p className="text-xs text-muted-foreground">{video.file_name || video.video_path || "ملف الفيديو غير محدد"}</p><code className="break-all text-xs text-muted-foreground">{videoKey}</code></div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy || (!video.video_path && !replacement)} onClick={() => void saveVideoDetails(videoKey, video)} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">حفظ التعديلات</button>
                      {!video.thumbnail_path && <button type="button" disabled={busy || !video.video_path} onClick={() => void generateSavedVideoThumbnail(video)} className="rounded-lg border border-gold/60 bg-gold/10 px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">توليد غلاف تلقائي</button>}
                      {video.thumbnail_path && <span className="self-center text-xs font-semibold text-success">صورة الغلاف محفوظة</span>}
                      <button type="button" disabled={busy} onClick={() => void removeVideo(videoKey)} className="rounded-lg border border-destructive/50 px-3 py-2 text-sm text-destructive disabled:opacity-50">حذف الفيديو</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      )}
      {message && <p role="status" className="mt-5 rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
    </section>
  );
}
