import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminLogin, deleteSignVideo, saveSignVideo } from "@/lib/admin.functions";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { supabase } from "@/integrations/supabase/client";
import { college, departments, years } from "@/lib/site-data";
import type { Tables } from "@/integrations/supabase/types";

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
type AdminScheduleFile = {
  id: string;
  dept_slug: string;
  year_index: number;
  kind: "lectures" | "exams";
  file_path: string;
  file_name: string;
  notes: string;
  updated_at: string;
};
type AdminLecture = Tables<"schedule_lectures">;
type AdminNewsItem = Tables<"news_items">;
type ContactInfoForm = {
  address: string;
  phone: string;
  fax: string;
  email: string;
  heading: string;
};

async function createVideoThumbnail(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    let finished = false;
    const finish = (blob: Blob | null) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(blob);
    };
    const timeout = window.setTimeout(() => finish(null), 8000);
    video.onerror = () => finish(null);
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const seekTo = duration > 0.4 ? Math.min(1, duration / 4) : 0;
      video.onseeked = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 360;
          const context = canvas.getContext("2d");
          if (!context || !video.videoWidth || !video.videoHeight) {
            finish(null);
            return;
          }
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => finish(blob), "image/jpeg", 0.86);
        } catch {
          finish(null);
        }
      };
      if (seekTo === 0) video.onseeked?.(new Event("seeked"));
      else video.currentTime = seekTo;
    };
    video.src = objectUrl;
  });
}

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
  const [scheduleRows, setScheduleRows] = useState<AdminScheduleFile[]>([]);
  const [scheduleFile, setScheduleFile] = useState<File | null>(null);
  const [scheduleDept, setScheduleDept] = useState("educational-technology");
  const [scheduleYear, setScheduleYear] = useState("0");
  const [scheduleKind, setScheduleKind] = useState<"lectures" | "exams">("lectures");
  const [scheduleNotes, setScheduleNotes] = useState("");
  const [libraryItems, setLibraryItems] = useState<AdminLibraryItem[]>([]);
  const [selectedLibraryId, setSelectedLibraryId] = useState("");
  const [libraryFile, setLibraryFile] = useState<File | null>(null);

  const [scheduleLectures, setScheduleLectures] = useState<AdminLecture[]>([]);
  const [lectureEditId, setLectureEditId] = useState<string | null>(null);
  const [lectureForm, setLectureForm] = useState({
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

  const [newsItems, setNewsItems] = useState<AdminNewsItem[]>([]);
  const [newsEditId, setNewsEditId] = useState<string | null>(null);
  const [newsImageFile, setNewsImageFile] = useState<File | null>(null);
  const [newsForm, setNewsForm] = useState({
    title: "",
    body: "",
    tag: "عام",
    published_on: new Date().toISOString().slice(0, 10),
    urgent: false,
    published: true,
    image_path: "",
  });

  const [contactForm, setContactForm] = useState<ContactInfoForm>({
    address: college.address,
    phone: college.phone,
    fax: college.fax,
    email: college.email,
    heading: "تواصل معنا",
  });

  async function refreshVideos() {
    const data = await getPublicSiteData();
    setVideos(data.videos);
  }

  const refreshComplaints = useCallback(async () => {
    const { data, error } = await supabase.from("complaints").select("id,user_id,kind,subject,details,attachments,status,admin_reply,created_at").order("created_at", { ascending: false });
    if (error) throw error;
    setComplaints((data ?? []) as AdminComplaint[]);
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

  async function refreshSchedules() {
    const { data, error } = await supabase.from("schedule_files")
      .select("id,dept_slug,year_index,kind,file_path,file_name,notes,updated_at")
      .order("updated_at", { ascending: false });
    if (error) throw error;
    setScheduleRows((data ?? []) as AdminScheduleFile[]);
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

  async function refreshScheduleLectures() {
    const { data, error } = await supabase.from("schedule_lectures").select("*")
      .order("day_of_week", { ascending: true }).order("start_time", { ascending: true });
    if (error) throw error;
    setScheduleLectures((data ?? []) as AdminLecture[]);
  }

  async function refreshNews() {
    const { data, error } = await supabase.from("news_items").select("*")
      .order("published_on", { ascending: false }).order("created_at", { ascending: false });
    if (error) throw error;
    setNewsItems((data ?? []) as AdminNewsItem[]);
  }

  async function refreshContactInfo() {
    const keys = ["contact.address", "contact.phone", "contact.fax", "contact.email", "contact.heading"];
    const { data, error } = await supabase.from("site_content").select("key,value").in("key", keys);
    if (error) throw error;
    const values = Object.fromEntries((data ?? []).map((item) => [item.key, item.value]));
    setContactForm({
      address: values["contact.address"] || college.address,
      phone: values["contact.phone"] || college.phone,
      fax: values["contact.fax"] || college.fax,
      email: values["contact.email"] || college.email,
      heading: values["contact.heading"] || "تواصل معنا",
    });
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
        await Promise.all([refreshVideos(), refreshComplaints(), refreshGallery(), refreshContent(), refreshSchedules(), refreshLibrary(), refreshScheduleLectures(), refreshNews(), refreshContactInfo()]);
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
          void refreshComplaints()
            .then(() => {
              if (payload.eventType === "INSERT") {
                setMessage("وصلت رسالة جديدة من أحد الطلاب إلى صندوق الوارد.");
              }
            })
            .catch((error) => console.error("Complaint inbox refresh failed", error));
        },
      )
      .subscribe();

    const pollId = window.setInterval(() => {
      void refreshComplaints().catch((error) => console.error("Complaint inbox poll failed", error));
    }, 30_000);

    return () => {
      window.clearInterval(pollId);
      void supabase.removeChannel(channel);
    };
  }, [authenticated, refreshComplaints]);

  useEffect(() => {
    if (!authenticated) return;
    const channel = supabase
      .channel("admin-news-management")
      .on("postgres_changes", { event: "*", schema: "public", table: "news_items" }, () => {
        void refreshNews().catch((error) => console.error("Admin news refresh failed", error));
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [authenticated]);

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
      await Promise.all([refreshVideos(), refreshComplaints(), refreshGallery(), refreshContent(), refreshSchedules(), refreshLibrary(), refreshScheduleLectures(), refreshNews(), refreshContactInfo()]);
    } catch {
      setMessage("تعذر تسجيل الدخول حاليًا. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !label.trim() || !page.trim()) { setMessage("أدخل اسم الكلمة أو الجملة والصفحة واختر ملف MP4."); return; }
    if (!file.name.toLowerCase().endsWith(".mp4") || file.type !== "video/mp4") { setMessage("يسمح برفع فيديو MP4 فقط."); return; }
    if (file.size > 50 * 1024 * 1024) { setMessage("الحد الأقصى لحجم الفيديو 50 ميجابايت."); return; }
    setBusy(true);
    setMessage("");
    const videoPath = `admin/${crypto.randomUUID()}.mp4`;
    const pageKey = page.trim().split("/").filter(Boolean).join("-") || "site";
    const videoKey = key.trim() || `${pageKey}:term:${crypto.randomUUID()}`;
    let thumbnailPath: string | null = null;
    let uploadedVideo = false;
    let uploadedThumbnail = false;
    try {
      const { data: previous } = await supabase.from("sign_videos").select("thumbnail_path").eq("key", videoKey).maybeSingle();
      const { error: uploadError } = await supabase.storage.from("sign-videos").upload(videoPath, file, { contentType: "video/mp4", upsert: false });
      if (uploadError) throw uploadError;
      uploadedVideo = true;

      const thumbnailBlob = await createVideoThumbnail(file);
      if (thumbnailBlob) {
        const proposedThumbnail = `sign-thumbnails/${crypto.randomUUID()}.jpg`;
        const { error: thumbnailError } = await supabase.storage.from("site-media").upload(proposedThumbnail, thumbnailBlob, { contentType: "image/jpeg", upsert: false });
        if (!thumbnailError) {
          thumbnailPath = proposedThumbnail;
          uploadedThumbnail = true;
        } else {
          console.warn("Video thumbnail upload failed", thumbnailError);
          thumbnailPath = previous?.thumbnail_path ?? null;
        }
      } else {
        thumbnailPath = previous?.thumbnail_path ?? null;
      }

      try {
        await saveSignVideo({ data: {
          key: videoKey, label: label.trim(), page: page.trim(),
          video_path: videoPath, file_name: file.name, thumbnail_path: thumbnailPath,
        } });
      } catch (error) {
        await supabase.storage.from("sign-videos").remove([videoPath]);
        if (uploadedThumbnail && thumbnailPath) await supabase.storage.from("site-media").remove([thumbnailPath]);
        throw error;
      }

      setMessage("تم حفظ الفيديو وربطه بالكلمة أو الجملة مع الصورة المصغرة.");
      setKey("");
      setLabel("");
      setFile(null);
      await refreshVideos();
    } catch (error) {
      console.error("Sign video upload failed", error);
      setMessage("فشل رفع الفيديو أو حفظ بياناته. لم يتم حذف الفيديو السابق.");
    } finally { setBusy(false); }
  }


  function resetLectureForm() {
    setLectureEditId(null);
    setLectureForm({
      dept_slug: "educational-technology", year_index: "0", day_of_week: "0",
      start_time: "09:00", end_time: "10:00", subject_name: "",
      lecture_type: "theoretical", instructor_name: "", room: "", location: "",
    });
  }

  function editLecture(item: AdminLecture) {
    setLectureEditId(item.id);
    setLectureForm({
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveLecture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lectureForm.subject_name.trim()) { setMessage("أدخل اسم المادة أولًا."); return; }
    if (lectureForm.end_time <= lectureForm.start_time) { setMessage("يجب أن يكون وقت نهاية المحاضرة بعد وقت بدايتها."); return; }
    setBusy(true);
    setMessage("");
    const payload = {
      dept_slug: lectureForm.dept_slug,
      year_index: Number(lectureForm.year_index),
      day_of_week: Number(lectureForm.day_of_week),
      start_time: lectureForm.start_time,
      end_time: lectureForm.end_time,
      subject_name: lectureForm.subject_name.trim(),
      lecture_type: lectureForm.lecture_type,
      instructor_name: lectureForm.instructor_name.trim(),
      room: lectureForm.room.trim(),
      location: lectureForm.location.trim(),
    };
    try {
      const result = lectureEditId
        ? await supabase.from("schedule_lectures").update(payload).eq("id", lectureEditId)
        : await supabase.from("schedule_lectures").insert(payload);
      if (result.error) throw result.error;
      resetLectureForm();
      await refreshScheduleLectures();
      setMessage(lectureEditId ? "تم تحديث المحاضرة." : "تمت إضافة المحاضرة وحفظها.");
    } catch (error) {
      console.error("Save lecture failed", error);
      setMessage("تعذر حفظ المحاضرة. تأكد من صحة الأوقات وصلاحيات الإدارة.");
    } finally { setBusy(false); }
  }

  async function deleteLecture(id: string) {
    if (!window.confirm("هل تريد حذف هذه المحاضرة من الجدول؟")) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("schedule_lectures").delete().eq("id", id);
      if (error) throw error;
      if (lectureEditId === id) resetLectureForm();
      await refreshScheduleLectures();
      setMessage("تم حذف المحاضرة المحددة.");
    } catch (error) {
      console.error("Delete lecture failed", error);
      setMessage("تعذر حذف المحاضرة.");
    } finally { setBusy(false); }
  }

  function resetNewsForm() {
    setNewsEditId(null);
    setNewsImageFile(null);
    setNewsForm({
      title: "", body: "", tag: "عام",
      published_on: new Date().toISOString().slice(0, 10),
      urgent: false, published: true, image_path: "",
    });
  }

  function editNews(item: AdminNewsItem) {
    setNewsEditId(item.id);
    setNewsImageFile(null);
    setNewsForm({
      title: item.title, body: item.body, tag: item.tag,
      published_on: item.published_on, urgent: item.urgent,
      published: item.published, image_path: item.image_path ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveNews(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newsForm.title.trim() || !newsForm.body.trim()) { setMessage("اكتب عنوان الخبر وتفاصيله أولًا."); return; }
    if (newsImageFile && (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(newsImageFile.type) || newsImageFile.size > 20 * 1024 * 1024)) {
      setMessage("صورة الخبر يجب أن تكون JPG أو PNG أو WEBP أو AVIF وبحجم أقل من 20 ميجابايت.");
      return;
    }
    setBusy(true);
    setMessage("");
    let newImagePath: string | null = null;
    try {
      if (newsImageFile) {
        const extension = newsImageFile.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
        newImagePath = `news/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("site-media").upload(newImagePath, newsImageFile, { contentType: newsImageFile.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const payload = {
        title: newsForm.title.trim(),
        body: newsForm.body.trim(),
        tag: newsForm.tag.trim() || "عام",
        published_on: newsForm.published_on,
        urgent: newsForm.urgent,
        published: newsForm.published,
        image_path: newImagePath ?? (newsForm.image_path || null),
      };
      const result = newsEditId
        ? await supabase.from("news_items").update(payload).eq("id", newsEditId)
        : await supabase.from("news_items").insert(payload);
      if (result.error) throw result.error;
      resetNewsForm();
      await refreshNews();
      setMessage(payload.published ? "تم حفظ الخبر ونشره." : "تم حفظ الخبر كمسودة مخفية.");
    } catch (error) {
      if (newImagePath) await supabase.storage.from("site-media").remove([newImagePath]);
      console.error("Save news failed", error);
      setMessage("تعذر حفظ الخبر. تحقق من البيانات وصلاحيات الإدارة.");
    } finally { setBusy(false); }
  }

  async function toggleNewsPublished(item: AdminNewsItem) {
    setBusy(true);
    try {
      const { error } = await supabase.from("news_items").update({ published: !item.published }).eq("id", item.id);
      if (error) throw error;
      await refreshNews();
      setMessage(item.published ? "تم إخفاء الخبر عن الزوار." : "تم نشر الخبر.");
    } catch (error) {
      console.error("Toggle news visibility failed", error);
      setMessage("تعذر تغيير حالة نشر الخبر.");
    } finally { setBusy(false); }
  }

  async function deleteNewsItem(id: string) {
    if (!window.confirm("هل تريد حذف هذا الخبر؟ لن تُحذف صورة الخبر المخزنة.")) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("news_items").delete().eq("id", id);
      if (error) throw error;
      await refreshNews();
      if (newsEditId === id) resetNewsForm();
      setMessage("تم حذف سجل الخبر فقط؛ لم يتم حذف أي صورة مخزنة.");
    } catch (error) {
      console.error("Delete news failed", error);
      setMessage("تعذر حذف الخبر.");
    } finally { setBusy(false); }
  }

  async function saveContactInfo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contactForm.address.trim() || !contactForm.phone.trim() || !contactForm.email.trim() || !contactForm.heading.trim()) {
      setMessage("أكمل العنوان والهاتف والبريد الإلكتروني وعنوان قسم التواصل.");
      return;
    }
    setBusy(true);
    setMessage("");
    const entries = [
      { key: "contact.address", kind: "text", value: contactForm.address.trim() },
      { key: "contact.phone", kind: "text", value: contactForm.phone.trim() },
      { key: "contact.fax", kind: "text", value: contactForm.fax.trim() },
      { key: "contact.email", kind: "text", value: contactForm.email.trim() },
      { key: "contact.heading", kind: "text", value: contactForm.heading.trim() },
    ];
    try {
      const { error } = await supabase.from("site_content").upsert(entries, { onConflict: "key" });
      if (error) throw error;
      await refreshContactInfo();
      setMessage("تم حفظ بيانات التواصل، وستظهر تلقائيًا في أسفل الموقع.");
    } catch (error) {
      console.error("Save contact information failed", error);
      setMessage("تعذر حفظ بيانات التواصل. تحقق من صلاحية الإدارة.");
    } finally { setBusy(false); }
  }

  async function uploadScheduleFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scheduleFile) { setMessage("اختر ملف PDF للجدول."); return; }
    if (scheduleFile.type !== "application/pdf" || scheduleFile.size > 50 * 1024 * 1024) {
      setMessage("يسمح بملف PDF فقط، بحد أقصى 50 ميجابايت.");
      return;
    }
    setBusy(true);
    setMessage("");
    const extension = scheduleFile.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "pdf";
    const path = `schedules/${crypto.randomUUID()}.${extension}`;
    try {
      const existing = await supabase.from("schedule_files").select("file_path")
        .eq("dept_slug", scheduleDept).eq("year_index", Number(scheduleYear)).eq("kind", scheduleKind).maybeSingle();
      if (existing.error) throw existing.error;
      const { error: uploadError } = await supabase.storage.from("documents").upload(path, scheduleFile, {
        contentType: "application/pdf",
        upsert: false,
      });
      if (uploadError) throw uploadError;
      const { error } = await supabase.from("schedule_files").upsert({
        dept_slug: scheduleDept,
        year_index: Number(scheduleYear),
        kind: scheduleKind,
        file_path: path,
        file_name: scheduleFile.name,
        notes: scheduleNotes.trim(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "dept_slug,year_index,kind" });
      if (error) {
        await supabase.storage.from("documents").remove([path]);
        throw error;
      }
      if (existing.data?.file_path && existing.data.file_path !== path) {
        await supabase.storage.from("documents").remove([existing.data.file_path]);
      }
      setScheduleFile(null);
      setScheduleNotes("");
      await refreshSchedules();
      setMessage("تم رفع الجدول وربطه بالقسم والفرقة.");
    } catch (error) {
      console.error("Schedule upload failed", error);
      setMessage("تعذر رفع الجدول. تحقق من صلاحية التخزين والاتصال.");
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

  async function saveVideoDetails(videoKey: string, video: SignVideoRow) {
    const draft = videoDrafts[videoKey] ?? { label: video.label, page: video.page };
    const nextLabel = draft.label.trim();
    const nextPage = draft.page.trim();
    if (!nextLabel || !nextPage || !video.video_path) {
      setMessage("أدخل اسم الكلمة أو الجملة وصفحة العرض وتأكد من وجود ملف الفيديو.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await saveSignVideo({
        data: {
          key: videoKey,
          label: nextLabel,
          page: nextPage,
          video_path: video.video_path,
          file_name: video.file_name || "sign-language.mp4",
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
    setScheduleRows([]);
    setLibraryItems([]);
    setSelectedLibraryId("");
    setReplyDrafts({});
    setCaptionDrafts({});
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
              <h2 className="text-xl font-bold text-foreground">إدارة جدول المحاضرات التفاعلي</h2>
              <p className="mt-1 text-sm text-muted-foreground">أضف محاضرات النظري والعملي أو عدّلها واحذفها. تظهر التغييرات مباشرة في جدول الطلاب.</p>
            </div>
            <form onSubmit={saveLecture} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">القسم
                <select value={lectureForm.dept_slug} onChange={(event) => setLectureForm((current) => ({ ...current, dept_slug: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">الفرقة
                <select value={lectureForm.year_index} onChange={(event) => setLectureForm((current) => ({ ...current, year_index: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">اليوم
                <select value={lectureForm.day_of_week} onChange={(event) => setLectureForm((current) => ({ ...current, day_of_week: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  {["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"].map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">من الساعة
                <input type="time" value={lectureForm.start_time} onChange={(event) => setLectureForm((current) => ({ ...current, start_time: event.target.value }))} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">إلى الساعة
                <input type="time" value={lectureForm.end_time} onChange={(event) => setLectureForm((current) => ({ ...current, end_time: event.target.value }))} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">اسم المادة
                <input value={lectureForm.subject_name} onChange={(event) => setLectureForm((current) => ({ ...current, subject_name: event.target.value }))} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">نوع المحاضرة
                <select value={lectureForm.lecture_type} onChange={(event) => setLectureForm((current) => ({ ...current, lecture_type: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  <option value="theoretical">نظري</option><option value="practical">عملي</option>
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">اسم الدكتور
                <input value={lectureForm.instructor_name} onChange={(event) => setLectureForm((current) => ({ ...current, instructor_name: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">القاعة
                <input value={lectureForm.room} onChange={(event) => setLectureForm((current) => ({ ...current, room: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">المكان
                <input value={lectureForm.location} onChange={(event) => setLectureForm((current) => ({ ...current, location: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الحفظ..." : lectureEditId ? "حفظ التعديل" : "إضافة المحاضرة"}</button>
                {lectureEditId && <button type="button" onClick={resetLectureForm} className="rounded-xl border border-border px-5 py-3 text-sm font-semibold text-foreground hover:bg-muted">إلغاء التعديل</button>}
              </div>
            </form>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2"><h3 className="font-bold text-foreground">المحاضرات المحفوظة</h3><span className="text-xs text-muted-foreground">{scheduleLectures.length} محاضرة</span></div>
              {scheduleLectures.length === 0 ? <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">لا توجد محاضرات محفوظة بعد.</p> : scheduleLectures.map((item) => (
                <article key={item.id} className={`grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-[minmax(0,1fr)_auto] ${item.lecture_type === "practical" ? "bg-rose-50" : "bg-emerald-50"}`}>
                  <div>
                    <p className="font-bold text-foreground">{item.subject_name} · {item.lecture_type === "practical" ? "عملي" : "نظري"}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{departments.find((dept) => dept.slug === item.dept_slug)?.name ?? item.dept_slug} · {years[item.year_index] ?? item.year_index} · {["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"][item.day_of_week]}</p>
                    <p className="text-xs text-muted-foreground" dir="ltr">{item.start_time.slice(0,5)} – {item.end_time.slice(0,5)}</p>
                    <p className="text-xs text-muted-foreground">{item.instructor_name || "بدون اسم دكتور"} · {item.room || "بدون قاعة"} · {item.location || "بدون مكان"}</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <button type="button" disabled={busy} onClick={() => editLecture(item)} className="rounded-lg border border-border bg-white px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50">تعديل</button>
                    <button type="button" disabled={busy} onClick={() => void deleteLecture(item.id)} className="rounded-lg border border-destructive/40 bg-white px-3 py-2 text-xs font-semibold text-destructive disabled:opacity-50">حذف</button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
            <h2 className="text-xl font-bold text-foreground">إدارة الجداول الدراسية والامتحانات</h2>
            <form onSubmit={uploadScheduleFile} className="grid gap-3 md:grid-cols-2">
              <label className="space-y-2 text-sm text-foreground">القسم
                <select value={scheduleDept} onChange={(event) => setScheduleDept(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  {departments.filter((dept) => dept.slug !== "educational-psychological-sciences").map((dept) => <option key={dept.slug} value={dept.slug}>{dept.name}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">الفرقة
                <select value={scheduleYear} onChange={(event) => setScheduleYear(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  {years.map((value, index) => <option key={value} value={index}>{value}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">نوع الجدول
                <select value={scheduleKind} onChange={(event) => setScheduleKind(event.target.value as "lectures" | "exams")} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  <option value="lectures">محاضرات</option><option value="exams">امتحانات</option>
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">ملف الجدول (PDF حتى 50MB)
                <input type="file" accept="application/pdf,.pdf" onChange={(event) => setScheduleFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" required />
              </label>
              <label className="space-y-2 text-sm text-foreground md:col-span-2">ملاحظات
                <input value={scheduleNotes} onChange={(event) => setScheduleNotes(event.target.value)} maxLength={300} className="h-10 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50 md:col-span-2">{busy ? "جارٍ الرفع..." : "رفع أو استبدال الجدول"}</button>
            </form>
            <div className="space-y-2">
              {scheduleRows.length === 0 ? <p className="text-sm text-muted-foreground">لم تُرفع ملفات جداول بعد.</p> : scheduleRows.map((item) => (
                <article key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                  <div><p className="text-sm font-semibold text-foreground">{departments.find((dept) => dept.slug === item.dept_slug)?.name ?? item.dept_slug} · {years[item.year_index] ?? item.year_index}</p><p className="text-xs text-muted-foreground">{item.kind === "lectures" ? "محاضرات" : "امتحانات"} · {item.file_name}</p></div>
                  <span className="text-xs text-muted-foreground">{new Date(item.updated_at).toLocaleDateString("ar-EG")}</span>
                </article>
              ))}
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
            <div><h2 className="text-xl font-bold text-foreground">إدارة بيانات التواصل</h2><p className="mt-1 text-sm text-muted-foreground">تعديل بيانات قسم «تواصل معنا» أسفل الموقع وحفظها في قاعدة البيانات.</p></div>
            <form onSubmit={saveContactInfo} className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">عنوان الكلية
                <input value={contactForm.address} onChange={(event) => setContactForm((current) => ({ ...current, address: event.target.value }))} required maxLength={300} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">رقم الهاتف
                <input value={contactForm.phone} onChange={(event) => setContactForm((current) => ({ ...current, phone: event.target.value }))} required maxLength={80} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">رقم الفاكس
                <input value={contactForm.fax} onChange={(event) => setContactForm((current) => ({ ...current, fax: event.target.value }))} maxLength={80} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">البريد الإلكتروني
                <input type="email" value={contactForm.email} onChange={(event) => setContactForm((current) => ({ ...current, email: event.target.value }))} required maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">عنوان قسم التواصل
                <input value={contactForm.heading} onChange={(event) => setContactForm((current) => ({ ...current, heading: event.target.value }))} required maxLength={100} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground sm:col-span-2 disabled:opacity-50">{busy ? "جارٍ الحفظ..." : "حفظ بيانات التواصل"}</button>
            </form>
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
          <section className="space-y-5 rounded-2xl border border-border bg-card p-6">
            <div><h2 className="text-xl font-bold text-foreground">إدارة الأخبار والإعلانات</h2><p className="mt-1 text-sm text-muted-foreground">إضافة وتعديل ونشر أو إخفاء الأخبار والإعلانات. تبقى الأخبار الموجودة محفوظة.</p></div>
            <form onSubmit={saveNews} className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">عنوان الخبر أو الإعلان
                <input value={newsForm.title} onChange={(event) => setNewsForm((current) => ({ ...current, title: event.target.value }))} required maxLength={300} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">التصنيف
                <input value={newsForm.tag} onChange={(event) => setNewsForm((current) => ({ ...current, tag: event.target.value }))} maxLength={100} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground">تاريخ النشر
                <input type="date" value={newsForm.published_on} onChange={(event) => setNewsForm((current) => ({ ...current, published_on: event.target.value }))} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">نص الخبر أو الإعلان
                <textarea value={newsForm.body} onChange={(event) => setNewsForm((current) => ({ ...current, body: event.target.value }))} rows={5} maxLength={20000} required className="w-full rounded-lg border border-input bg-background p-3" />
              </label>
              <label className="space-y-2 text-sm text-foreground sm:col-span-2">صورة الخبر (اختياري)
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setNewsImageFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" />
                {newsForm.image_path && !newsImageFile && <span className="block text-xs text-muted-foreground">ستظل الصورة الحالية كما هي إن لم تختر صورة جديدة.</span>}
              </label>
              <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={newsForm.urgent} onChange={(event) => setNewsForm((current) => ({ ...current, urgent: event.target.checked }))} /> إعلان عاجل</label>
              <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={newsForm.published} onChange={(event) => setNewsForm((current) => ({ ...current, published: event.target.checked }))} /> نشر الخبر فور الحفظ</label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الحفظ..." : newsEditId ? "حفظ تعديلات الخبر" : "إضافة الخبر أو الإعلان"}</button>
                {newsEditId && <button type="button" onClick={resetNewsForm} className="rounded-xl border border-border px-5 py-3 text-sm font-semibold text-foreground hover:bg-muted">إلغاء التعديل</button>}
              </div>
            </form>
            <div className="space-y-3">
              <h3 className="font-bold text-foreground">الأخبار المسجلة ({newsItems.length})</h3>
              {newsItems.map((item) => (
                <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
                  <div className="min-w-0">
                    <p className="font-bold text-foreground">{item.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{item.tag} · {new Date(item.published_on).toLocaleDateString("ar-EG")}</p>
                    <span className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${item.published ? "bg-emerald-100 text-emerald-900" : "bg-muted text-muted-foreground"}`}>{item.published ? "منشور" : "مخفي"}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => editNews(item)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50">تعديل</button>
                    <button type="button" disabled={busy} onClick={() => void toggleNewsPublished(item)} className="rounded-lg bg-secondary px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50">{item.published ? "إخفاء" : "نشر"}</button>
                    <button type="button" disabled={busy} onClick={() => void deleteNewsItem(item.id)} className="rounded-lg border border-destructive/40 px-3 py-2 text-xs font-semibold text-destructive disabled:opacity-50">حذف</button>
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
                <p className="text-xs text-muted-foreground">معرّف الطالب: {item.user_id}</p>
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
              <h2 className="text-xl font-bold text-foreground">إدارة فيديوهات لغة الإشارة المحفوظة</h2>
              <p className="mt-1 text-sm text-muted-foreground">يمكنك تعديل اسم الكلمة أو الجملة وصفحة العرض، أو حذف الفيديو عند الضرورة. لا تظهر هذه الأدوات للزوار أو الطلاب.</p>
            </div>
            {Object.keys(videos).length === 0 ? (
              <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا توجد فيديوهات محفوظة حتى الآن.</p>
            ) : Object.entries(videos).map(([videoKey, video]) => {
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
                    <div className="flex gap-2">
                      <button type="button" disabled={busy || !video.video_path} onClick={() => saveVideoDetails(videoKey, video)} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">حفظ البيانات</button>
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
