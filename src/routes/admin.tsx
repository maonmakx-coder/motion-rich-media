import { createFileRoute } from "@tanstack/react-router";
import { useSingleAction, withTimeout } from "@/hooks/use-single-action";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Database, Search, Download, RefreshCw } from "lucide-react";
import { adminLogin, deleteSignVideo, saveSignVideo, listAdminAuthUsers } from "@/lib/admin.functions";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { supabase } from "@/integrations/supabase/client";
import { college, departments, years } from "@/lib/site-data";
import { IconTutorialManager } from "@/components/admin/IconTutorialManager";
import { SignPageVideosManager } from "@/components/admin/SignPageVideosManager";
import { SiteVideoLibraryManager } from "@/components/admin/SiteVideoLibraryManager";
import { AdminStudentsPanel } from "@/components/admin/AdminStudentsPanel";
import { CourseRegistrationTrackingPanel } from "@/components/admin/CourseRegistrationTrackingPanel";
import { SignContentManager } from "@/components/admin/SignContentManager";
import { LectureVideoField } from "@/components/admin/LectureVideoField";
import { LibraryManager, type LibraryItem } from "@/components/admin/LibraryManager";
import { AuthAccountsSection } from "@/components/admin/AuthAccountsSection";
import type { AuthAccount } from "@/lib/auth-accounts";
import { LECTURE_VIDEO_PREFIX, LECTURE_VIDEOS_GROUP, LIBRARY_LECTURE_VIDEO_PREFIX, NEWS_VIDEO_PREFIX, NEWS_VIDEOS_GROUP, isContentVideoKey, lectureVideoKey, newsVideoKey, videosById } from "@/lib/content-videos";
import { unlinkVideo, uploadVideoFor, validateNewsVideo, validateSignVideo } from "@/lib/sign-links-client";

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
type AdminLibraryItem = LibraryItem;


export const Route = createFileRoute("/admin")({
  staticData: { sitemap: "exclude-subtree" },
  head: () => ({ meta: [{ title: "المسؤول | كلية التربية النوعية – جامعة الإسكندرية" }] }),
  component: AdminPage,
});

function AdminPage() {
  const [passcode, setPasscode] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  // While the saved session is being checked, the passcode form is not shown (it used to appear for a
  // moment on every visit, looking as if the administrator had to sign in again).
  const [checkingSession, setCheckingSession] = useState(true);
  // One press runs an action once; buttons are ready again after it, or after coming back.
  const { busy, setBusy, begin } = useSingleAction();
  const [message, setMessage] = useState("");
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [videoDrafts, setVideoDrafts] = useState<Record<string, { label: string; page: string }>>({});
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [page, setPage] = useState("/deaf-support");
  const [file, setFile] = useState<File | null>(null);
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
  // The lecture's video (optional), saved with the lecture by the form's «حفظ».
  const [lectureVideoFile, setLectureVideoFile] = useState<File | null>(null);
  const [lectureVideoInput, setLectureVideoInput] = useState(0);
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
  // Optional news video (MP4 or WEBM), saved with the news item and shown on its page.
  const [newsVideoFile, setNewsVideoFile] = useState<File | null>(null);
  const [newsVideoInput, setNewsVideoInput] = useState(0);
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
  const [databaseRecords, setDatabaseRecords] = useState<Array<{ id:string; category:string; title:string; detail:string; email:string; created_at:string; raw:Record<string, unknown> }>>([]);
  const [databaseUsers, setDatabaseUsers] = useState<AuthAccount[]>([]);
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
      for (const x of signVideosResult.data ?? []) rows.push({id:x.key,category:x.key.startsWith("icon-tutorial:") ? "icon-tutorial" : "content",title:x.label,detail:x.page,email:"",created_at:x.created_at||"",raw:x as unknown as Record<string,unknown>});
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

  const lectureVideos = useMemo(() => videosById(videos, LECTURE_VIDEO_PREFIX), [videos]);
  const libraryLectureVideos = useMemo(() => videosById(videos, LIBRARY_LECTURE_VIDEO_PREFIX), [videos]);
  const newsVideos = useMemo(() => videosById(videos, NEWS_VIDEO_PREFIX), [videos]);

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
  }

  // The administrator signs in once: the session is kept by Supabase Auth in this browser (refreshed
  // automatically) until «تسجيل الخروج», so other pages and later visits do not ask for the passcode.
  async function verifySession() {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.email?.toLowerCase() !== "admin@edusp-portal.app") return false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: role, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (!error) return Boolean(role);
      // A brief network problem must not look like a signed-out administrator.
      await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
    }
    return false;
  }

  useEffect(() => {
    let live = true;
    verifySession().then(async (ok) => {
      if (!live) return;
      setCheckingSession(false);
      if (!ok) return;
      setAuthenticated(true);
      try {
        await Promise.all([refreshVideos(), refreshComplaints(), refreshGallery(), refreshContent(), refreshLibrary(), refreshLectures(), refreshNews(), refreshContact(), refreshDatabaseData()]);
      } catch (error) {
        console.error(error);
      }
    }).catch(() => {
      if (live) setCheckingSession(false);
    });
    // Signing out in another tab (or the session ending) shows the passcode form here too.
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && live) setAuthenticated(false);
    });
    return () => {
      live = false;
      listener.subscription.unsubscribe();
    };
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
    if (!begin()) return;
    setMessage("");
    try {
      const result = await withTimeout(adminLogin({ data: { passcode } }), 30000);
      if (!result.ok) {
        setMessage(
          result.error === "locked"
            ? "تم إيقاف المحاولة مؤقتًا بسبب محاولات دخول غير صحيحة. حاول بعد 15 دقيقة."
            : result.error === "invalid"
              ? "رمز دخول الإدارة غير صحيح."
              : "تم قبول الرمز، لكن تعذر فتح جلسة الإدارة على الخادم. حاول مرة أخرى بعد قليل.",
        );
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
    if (!file || !label.trim() || !page.trim()) {
      setMessage("أدخل اسم الكلمة أو الجملة والصفحة واختر ملف MP4.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".mp4") || file.type !== "video/mp4") {
      setMessage("يسمح برفع فيديو MP4 فقط.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setMessage("الحد الأقصى لحجم الفيديو 50 ميجابايت.");
      return;
    }
    if (!begin()) return;
    setMessage("");
    const path = `admin/${crypto.randomUUID()}.mp4`;
    const pageKey = page.trim().split("/").filter(Boolean).join("-") || "site";
    const videoKey = key.trim() || `${pageKey}:term:${crypto.randomUUID()}`;
    try {
      const { error: uploadError } = await supabase.storage.from("sign-videos").upload(path, file, {
        contentType: "video/mp4",
        upsert: false,
      });
      if (uploadError) throw uploadError;
      let thumbnailPath: string | null = null;
      try {
        const thumbnail = await captureVideoThumbnail(file);
        thumbnailPath = `sign-video-thumbnails/${crypto.randomUUID()}.jpg`;
        const { error: thumbnailError } = await supabase.storage.from("site-media").upload(thumbnailPath, thumbnail, {
          contentType: "image/jpeg",
          upsert: false,
        });
        if (thumbnailError) {
          console.error("Sign video thumbnail upload failed", thumbnailError);
          thumbnailPath = null;
        }
      } catch (thumbnailError) {
        console.warn("Could not capture video thumbnail; the card will use its default image.", thumbnailError);
      }

      try {
        await saveSignVideo({
          data: {
            key: videoKey,
            label: label.trim(),
            page: page.trim(),
            video_path: path,
            file_name: file.name,
            thumbnail_path: thumbnailPath,
          },
        });
      } catch (error) {
        await supabase.storage.from("sign-videos").remove([path]);
        if (thumbnailPath) await supabase.storage.from("site-media").remove([thumbnailPath]);
        throw error;
      }
      setMessage("تم حفظ الفيديو وربطه بالكلمة أو الجملة.");
      setKey("");
      setLabel("");
      setFile(null);
      await refreshVideos();
    } catch (error) {
      console.error("Sign video upload failed", error);
      setMessage("فشل رفع الفيديو أو حفظ بياناته. تحقق من صلاحيات التخزين والاتصال.");
    } finally {
      setBusy(false);
    }
  }

  function resetLectureDraft() {
    setEditingLectureId(null);
    setLectureVideoFile(null);
    setLectureVideoInput((value) => value + 1);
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
    setLectureVideoFile(null);
    setLectureVideoInput((value) => value + 1);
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
    const videoProblem = lectureVideoFile ? validateSignVideo(lectureVideoFile) : null;
    if (videoProblem) {
      setMessage(`فيديو المحاضرة: ${videoProblem}`);
      return;
    }
    if (!begin()) return;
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
      let lectureId = editingLectureId;
      if (editingLectureId) {
        const { error } = await supabase.from("schedule_lectures").update(payload).eq("id", editingLectureId);
        if (error) throw error;
      } else {
        const { data: inserted, error } = await supabase.from("schedule_lectures").insert(payload).select("id").single();
        if (error) throw error;
        lectureId = inserted.id;
      }
      let videoNote = "";
      if (lectureVideoFile && lectureId) {
        // The video is linked to exactly this lecture (its id); a video saved before is replaced.
        const department = departments.find((item) => item.slug === payload.dept_slug)?.name ?? payload.dept_slug;
        try {
          await uploadVideoFor(lectureVideoKey(lectureId), {
            label: payload.subject_name,
            lesson: `${department} – ${years[payload.year_index] ?? ""}`,
            description: `${payload.lecture_type === "theoretical" ? "نظري" : "عملي"} · ${payload.start_time}–${payload.end_time}`,
            page: LECTURE_VIDEOS_GROUP,
            folder: "lecture-videos",
          }, lectureVideoFile);
          videoNote = lectureVideos[lectureId] ? " وتم استبدال فيديو المحاضرة." : " وتم حفظ فيديو المحاضرة وربطه بها.";
        } catch (videoError) {
          console.error("Lecture video upload failed", videoError);
          videoNote = " لكن تعذر رفع الفيديو؛ اضغط على المحاضرة في القائمة واختر الفيديو مرة أخرى ثم «حفظ التعديل».";
        }
        await refreshVideos().catch((refreshError) => console.error("Videos refresh failed", refreshError));
      }
      await refreshLectures();
      resetLectureDraft();
      setMessage((editingLectureId ? "تم تعديل المحاضرة" : "تمت إضافة المحاضرة إلى الجدول") + (videoNote || "."));
    } catch (error) {
      console.error("Lecture save failed", error);
      setMessage("تعذر حفظ المحاضرة. تحقق من صلاحية الإدارة والبيانات.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteLecture(id: string) {
    const hasVideo = Boolean(lectureVideos[id]);
    if (!window.confirm(hasVideo ? "هل تريد حذف هذه المحاضرة من الجدول؟ فيديو المحاضرة لن يُحذف، وسيُحفظ في «إدارة فيديوهات لغة الإشارة» (غير منشور)." : "هل تريد حذف هذه المحاضرة من الجدول؟")) return;
    if (!begin()) return;
    setMessage("");
    try {
      const { error } = await supabase.from("schedule_lectures").delete().eq("id", id);
      if (error) throw error;
      if (hasVideo) {
        // Keep the video: it moves to the video library instead of being deleted with the lecture.
        await unlinkVideo(lectureVideoKey(id)).catch((videoError) => console.error("Lecture video could not be moved to the library", videoError));
        await refreshVideos().catch(() => undefined);
      }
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
    setNewsVideoFile(null);
    setNewsVideoInput((value) => value + 1);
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
    setNewsVideoFile(null);
    setNewsVideoInput((value) => value + 1);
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
    const newsVideoProblem = newsVideoFile ? validateNewsVideo(newsVideoFile) : null;
    if (newsVideoProblem) {
      setMessage(`فيديو الخبر: ${newsVideoProblem}`);
      return;
    }
    if (!begin()) return;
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
      let newsId = editingNewsId;
      if (editingNewsId) {
        const { error } = await supabase.from("news_items").update(payload).eq("id", editingNewsId);
        if (error) throw error;
      } else {
        const { data: inserted, error } = await supabase.from("news_items").insert({ ...payload, image_path: uploadedImagePath }).select("id").single();
        if (error) throw error;
        newsId = inserted.id;
      }
      uploadedImagePath = null; // saved with the news item from here on
      let videoNote = "";
      if (newsVideoFile && newsId) {
        try {
          await uploadVideoFor(newsVideoKey(newsId), { label: payload.title, lesson: payload.tag, page: NEWS_VIDEOS_GROUP, folder: "news-videos", validate: validateNewsVideo }, newsVideoFile);
          videoNote = " وتم حفظ فيديو الخبر.";
        } catch (videoError) {
          console.error("News video upload failed", videoError);
          videoNote = newsVideoFile.name.toLowerCase().endsWith(".webm")
            ? " لكن تعذر رفع فيديو WEBM: التخزين لا يقبل هذه الصيغة بعد (يلزم تفعيلها من Lovable). ارفع الفيديو بصيغة MP4 أو فعّل WEBM ثم أعد المحاولة."
            : " لكن تعذر رفع الفيديو؛ اضغط «تعديل» على الخبر واختر الفيديو مرة أخرى.";
        }
        await refreshVideos().catch((refreshError) => console.error("Videos refresh failed", refreshError));
      }
      await refreshNews();
      resetNewsDraft();
      setMessage((editingNewsId ? "تم تعديل الخبر" : "تمت إضافة الخبر") + (videoNote || "."));
    } catch (error) {
      if (uploadedImagePath) await supabase.storage.from("site-media").remove([uploadedImagePath]);
      console.error("News save failed", error);
      setMessage("تعذر حفظ الخبر أو الإعلان.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleNewsPublished(item: AdminNewsItem) {
    if (!begin()) return;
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
    const hasVideo = Boolean(newsVideos[item.id]);
    if (!window.confirm(hasVideo ? "هل تريد حذف هذا الخبر نهائيًا؟ سيُحذف فيديو الخبر معه." : "هل تريد حذف هذا الخبر نهائيًا؟")) return;
    if (!begin()) return;
    setMessage("");
    try {
      const { error } = await supabase.from("news_items").delete().eq("id", item.id);
      if (error) throw error;
      if (hasVideo) {
        await deleteSignVideo({ data: { key: newsVideoKey(item.id) } }).catch((videoError) => console.error("News video delete failed", videoError));
        await refreshVideos().catch(() => undefined);
      }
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
    if (!begin()) return;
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

  async function generateSavedVideoThumbnail(video: SignVideoRow) {
    if (!video.video_path) return;
    if (!begin()) return;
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
    const draft = videoDrafts[videoKey] ?? { label: video.label, page: video.page };
    const nextLabel = draft.label.trim();
    const nextPage = draft.page.trim();
    if (!nextLabel || !nextPage || !video.video_path) {
      setMessage("أدخل اسم الكلمة أو الجملة وصفحة العرض وتأكد من وجود ملف الفيديو.");
      return;
    }
    if (!begin()) return;
    setMessage("");
    try {
      await saveSignVideo({
        data: {
          key: videoKey,
          label: nextLabel,
          page: nextPage,
          video_path: video.video_path,
          file_name: video.file_name || "sign-language.mp4",
          thumbnail_path: video.thumbnail_path,
        },
      });
      setMessage("تم حفظ بيانات الفيديو دون تغيير ملفه.");
      await refreshVideos();
    } catch (error) {
      console.error("Sign video metadata update failed", error);
      setMessage("تعذر حفظ بيانات الفيديو. تأكد من صلاحية المدير.");
    } finally {
      setBusy(false);
    }
  }

  async function removeVideo(videoKey: string) {
    if (!window.confirm("هل تريد حذف فيديو لغة الإشارة هذا؟")) return;
    if (!begin()) return;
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
    if (!begin()) return;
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
    if (!begin()) return;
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
    if (!begin()) return;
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
    if (!begin()) return;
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
    // Download with the admin's own session (storage rules checked on every open) instead of minting a shareable link.
    const viewer = window.open("", "_blank");
    const { data, error } = await supabase.storage.from("complaint-attachments").download(path);
    if (error || !data) {
      viewer?.close();
      setMessage("تعذر فتح الصورة المرفقة.");
      return;
    }
    const objectUrl = URL.createObjectURL(data);
    if (viewer) {
      viewer.opener = null;
      viewer.location.href = objectUrl;
    }
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  }

  async function signOut() {
    await supabase.auth.signOut();
    setAuthenticated(false);
    setVideos({});
    setComplaints([]);
    setGallery([]);
    setContentRows([]);
    setLibraryItems([]);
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
        <p className="text-sm font-semibold text-gold">للمسؤول فقط</p>
        <h1 className="mt-2 text-3xl font-bold text-foreground">المسؤول</h1>
        <p className="mt-2 text-muted-foreground">متابعة الطلاب، وإدارة محتوى لغة الإشارة وفيديوهات الشرح، وبقية محتوى الموقع.</p>
      </div>

      {checkingSession ? (
        <p role="status" className="max-w-md rounded-2xl border border-border bg-card p-6 text-muted-foreground shadow-soft">جارٍ التحقق من جلسة المسؤول...</p>
      ) : !authenticated ? (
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

          <AdminStudentsPanel />

          <CourseRegistrationTrackingPanel />

          <AuthAccountsSection />

          <SiteVideoLibraryManager videos={videos} onRefresh={refreshVideos} />

          <SignContentManager videos={videos} onRefresh={refreshVideos} />

          <IconTutorialManager videos={videos} onRefresh={refreshVideos} />

          <SignPageVideosManager videos={videos} onRefresh={refreshVideos} />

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
              {([{id:"all",label:"جميع البيانات"},{id:"student",label:"بيانات الطلاب"},{id:"user",label:"بيانات المستخدمين"},{id:"complaint",label:"الشكاوى"},{id:"suggestion",label:"المقترحات"},{id:"requests",label:"الطلبات والنماذج"},{id:"icon-tutorial",label:"فيديوهات شرح الأيقونات"},{id:"content",label:"محتوى الموقع"}]).map(tab=><button key={tab.id} type="button" onClick={()=>setDatabaseTab(tab.id)} aria-pressed={databaseTab===tab.id} className={databaseTab===tab.id?"rounded-lg bg-primary px-3 py-2 text-sm font-bold text-primary-foreground":"rounded-lg border border-border px-3 py-2 text-sm text-foreground"}>{tab.label}</button>)}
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
                    <td className="p-3">{record.category === "student" ? "طالب" : record.category === "user" ? "مستخدم" : record.category === "complaint" ? "شكوى" : record.category === "suggestion" ? "مقترح" : record.category === "icon-tutorial" ? "فيديو شرح أيقونة" : "محتوى الموقع"}</td>
                    <td className="max-w-[220px] p-3 font-semibold">{record.title}</td><td className="max-w-[320px] whitespace-pre-wrap p-3">{record.detail}</td><td className="p-3" dir="ltr">{record.email || "—"}</td><td className="whitespace-nowrap p-3">{record.created_at ? new Date(record.created_at).toLocaleString("ar-EG") : "—"}</td>
                    <td className="p-3"><button type="button" onClick={() => setDatabaseSelectedRecord(record)} className="rounded-lg border border-primary/40 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/5">عرض السجل</button></td>
                  </tr>
                ))}</tbody>
              </table>
              {!databaseLoading && filteredDatabaseRecords.length === 0 && <p className="p-6 text-center text-muted-foreground">{databaseTab === "requests" ? "لا توجد جداول أو نماذج طلبات مرتبطة بقاعدة البيانات الحالية. أضف مخططها من Lovable ثم يمكن ربطها هنا." : "لا توجد سجلات تطابق البحث والفلاتر الحالية."}</p>}
              {databaseLoading && <p className="p-6 text-center text-muted-foreground">جارٍ تحميل السجلات الحقيقية...</p>}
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
          <form onSubmit={uploadVideo} className="grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft md:grid-cols-2">
            <h2 className="text-xl font-bold text-foreground md:col-span-2">إضافة فيديو لغة إشارة للكلمة أو الجملة</h2>
            <label className="space-y-2 text-sm text-foreground">اسم الكلمة أو الجملة الظاهر للطلاب
              <input value={label} onChange={(event) => setLabel(event.target.value)} maxLength={200} placeholder="مثال: صباح الخير" className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
            </label>
            <label className="space-y-2 text-sm text-foreground">مفتاح داخلي فريد (اختياري)
              <input value={key} onChange={(event) => setKey(event.target.value)} placeholder="يُنشأ تلقائيًا عند تركه فارغًا" className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <label className="space-y-2 text-sm text-foreground">صفحة العرض
              <input value={page} onChange={(event) => setPage(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
            </label>
            <label className="space-y-2 text-sm text-foreground">ملف الفيديو (MP4 – حتى 50MB)
              <input type="file" accept="video/mp4,.mp4" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" required />
            </label>
            <p className="text-sm text-muted-foreground md:col-span-2">سيظهر اسم الكلمة أو الجملة أسفل بطاقة الفيديو في صفحة «الطلاب الصم وضعاف السمع وطلاب الدمج» عندما تكون صفحة العرض /deaf-support.</p>
            <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50 md:col-span-2">{busy ? "جارٍ الحفظ..." : "رفع وحفظ الفيديو"}</button>
          </form>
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
              <LectureVideoField current={editingLectureId ? lectureVideos[editingLectureId] ?? null : null} file={lectureVideoFile} onFileChange={setLectureVideoFile} inputKey={lectureVideoInput} />
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? (lectureVideoFile ? "جارٍ حفظ المحاضرة ورفع الفيديو..." : "جارٍ الحفظ...") : editingLectureId ? "حفظ التعديل" : "حفظ"}</button>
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
                <div className="w-full min-w-0 overflow-x-auto rounded-xl border border-border">
                  <table dir="rtl" className="w-full min-w-0 table-auto border-collapse text-right text-[clamp(9px,2.35vw,11px)] leading-normal sm:table-fixed">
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
                        <th scope="col" className="px-1 py-2 font-bold break-words">اليوم</th>
                        <th scope="col" className="px-1 py-2 text-center font-bold break-words">الموعد</th>
                        <th scope="col" className="px-1 py-2 font-bold break-words">المادة / القسم / الفرقة</th>
                        <th scope="col" className="px-1 py-2 font-bold break-words">الدكتور</th>
                        <th scope="col" className="px-1 py-2 font-bold break-words">القاعة / المكان</th>
                        <th scope="col" className="px-1 py-2 text-center font-bold break-words">حذف</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lectures.map((item) => (
                        <tr key={item.id} className="border-b border-border last:border-b-0 hover:bg-muted/30">
                          <td className="p-0 align-middle">
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل يوم محاضرة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-center font-semibold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 break-words">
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
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل بيانات مادة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-right font-bold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 break-words">
                              <span className="block">{item.subject_name}</span>
                              <span className="mt-1 inline-block whitespace-nowrap rounded bg-muted px-1 py-0.5 text-[0.78em] font-semibold text-muted-foreground">{item.lecture_type === "theoretical" ? "نظري" : "عملي"}</span>
                              {lectureVideos[item.id] && <span className="mt-1 mr-1 inline-block rounded bg-primary/10 px-1 py-0.5 text-[0.78em] font-semibold text-primary">فيديو ▶</span>}
                              <span className="mt-1 block text-[0.78em] font-normal text-muted-foreground">{departments.find((dept) => dept.slug === item.dept_slug)?.name ?? item.dept_slug}</span>
                              <span className="block text-[0.78em] font-normal text-muted-foreground">{years[item.year_index] ?? item.year_index + 1}</span>
                            </button>
                          </td>
                          <td className="p-0 align-middle">
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل اسم الدكتور لمحاضرة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-right text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 break-words">
                              {item.instructor_name || "—"}
                            </button>
                          </td>
                          <td className="p-0 align-middle">
                            <button type="button" disabled={busy} onClick={() => editLecture(item)} aria-label={`تعديل القاعة والمكان لمحاضرة ${item.subject_name}`} className="min-h-12 w-full px-1 py-2 text-right text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 break-words">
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
          <LibraryManager items={libraryItems} onRefresh={refreshLibrary} videos={libraryLectureVideos} onVideosRefresh={refreshVideos} />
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
              <label className="space-y-2 text-sm text-foreground">صورة الخبر (اختياري)
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setNewsImageFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" />
              </label>
              <label className="space-y-2 text-sm text-foreground">فيديو الخبر (اختياري)
                <input key={newsVideoInput} type="file" accept="video/mp4,video/webm,.mp4,.webm" onChange={(event) => setNewsVideoFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" />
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
                    <p className="mt-1 text-xs text-muted-foreground">{item.tag} · {new Date(item.published_on).toLocaleDateString("ar-EG")} · {item.published ? "منشور" : "مخفي"}{newsVideos[item.id] ? " · فيديو ▶" : ""}</p>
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
              <h2 className="text-xl font-bold text-foreground">إدارة فيديوهات لغة الإشارة الخاصة بالكلمات والجمل</h2>
              <p className="mt-1 text-sm text-muted-foreground">هذه المكتبة مخصصة لفيديوهات شرح الكلمات والجمل في صفحة الصم وضعاف السمع. أما فيديوهات شرح أيقونات الموقع فتدار في لوحة «إدارة المحتوى» أعلاه.</p>
            </div>
            {Object.keys(videos).filter((videoKey) => !videoKey.startsWith("icon-tutorial:") && !videoKey.startsWith("sign:") && !videoKey.startsWith("sign-library:") && !isContentVideoKey(videoKey)).length === 0 ? (
              <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا توجد فيديوهات كلمات أو جمل محفوظة حتى الآن.</p>
            ) : Object.entries(videos).filter(([videoKey]) => !videoKey.startsWith("icon-tutorial:") && !videoKey.startsWith("sign:") && !videoKey.startsWith("sign-library:") && !isContentVideoKey(videoKey)).map(([videoKey, video]) => {
              const draft = videoDrafts[videoKey] ?? { label: video.label, page: video.page };
              return (
                <article key={videoKey} className="grid gap-3 rounded-xl border border-border p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <label className="space-y-2 text-sm font-semibold text-foreground">
                    اسم الكلمة أو الجملة
                    <input
                      value={draft.label}
                      onChange={(event) => setVideoDrafts((current) => ({ ...current, [videoKey]: { ...draft, label: event.target.value } }))}
                      maxLength={200}
                      className="h-11 w-full rounded-lg border border-input bg-background px-3"
                    />
                  </label>
                  <label className="space-y-2 text-sm font-semibold text-foreground">
                    صفحة العرض
                    <input
                      value={draft.page}
                      onChange={(event) => setVideoDrafts((current) => ({ ...current, [videoKey]: { ...draft, page: event.target.value } }))}
                      maxLength={200}
                      className="h-11 w-full rounded-lg border border-input bg-background px-3"
                    />
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{video.file_name || video.video_path || "ملف الفيديو غير محدد"}</p>
                      <code className="break-all text-xs text-muted-foreground">{videoKey}</code>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy || !video.video_path} onClick={() => saveVideoDetails(videoKey, video)} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">حفظ البيانات</button>
                      {!video.thumbnail_path && (
                        <button type="button" disabled={busy || !video.video_path} onClick={() => void generateSavedVideoThumbnail(video)} className="rounded-lg border border-gold/60 bg-gold/10 px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">توليد الصورة المصغرة</button>
                      )}
                      {video.thumbnail_path && <span className="self-center text-xs font-semibold text-success">الصورة المصغرة محفوظة</span>}
                      <button type="button" disabled={busy} onClick={() => removeVideo(videoKey)} className="rounded-lg border border-destructive/50 px-3 py-2 text-sm text-destructive disabled:opacity-50">حذف الفيديو</button>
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
