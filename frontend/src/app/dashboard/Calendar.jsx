import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../lib/api.js";
import { toast } from "../../lib/toast.js";
import { Link } from "../router.jsx";
import {
  IconCalendar,
  IconClose,
  IconClock,
  IconSparkle,
  IconTaskAlt,
  IconWarning,
} from "./ui/DashIcons.jsx";
import {
  DashConfirm,
  DashNote,
  DashPanel,
  DashSpinner,
  DashStatusBadge,
  dashBtnDark,
  dashBtnGhost,
  dashBtnPrimary,
  dashInput,
} from "./ui/DashPrimitives.jsx";

const FILTERS = [
  { value: "all", label: "Semua" },
  { value: "draft", label: "Draf" },
  { value: "approved", label: "Disetujui" },
  { value: "scheduled", label: "Terjadwal" },
  { value: "posted", label: "Tayang" },
  { value: "failed", label: "Gagal" },
  { value: "archived", label: "Diarsipkan" },
];
const PAGE_SIZE = 7;

const NEXT_STEP = {
  draft: "Periksa isi konten, lalu setujui untuk melanjutkan.",
  approved: "Konten sudah disetujui dan siap dijadwalkan.",
  scheduled: "Konten menunggu waktu publikasi.",
  posted: "Konten sudah tayang.",
  failed: "Publikasi gagal. Periksa pesan error sebelum mencoba lagi.",
  archived: "Konten sudah diarsipkan.",
};

const HISTORY_STATUS = {
  draft: {
    label: "Draf",
    tone: "bg-sl-neutral text-sl-muted border-sl-border",
  },
  approved: {
    label: "Disetujui",
    tone: "bg-sl-success/10 text-sl-success border-sl-success/20",
  },
  scheduled: {
    label: "Terjadwal",
    tone: "bg-sl-agent/10 text-sl-agent border-sl-agent/20",
  },
  posted: {
    label: "Tayang",
    tone: "bg-sl-success text-sl-surface border-sl-success",
  },
  failed: {
    label: "Gagal",
    tone: "bg-sl-error/10 text-sl-error border-sl-error/20",
  },
  archived: {
    label: "Diarsipkan",
    tone: "bg-sl-neutral text-sl-muted border-sl-border",
  },
};

function statusInfo(status) {
  return (
    HISTORY_STATUS[status] ?? {
      label: status || "Belum ada status",
      tone: "bg-sl-neutral text-sl-muted border-sl-border",
    }
  );
}

function formatHistoryDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "Waktu tidak tersedia";
  return `${new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date)} WIB`;
}

function jakartaDateKey(date) {
  const dateKey = (date) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const values = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );
    return `${values.year}-${values.month}-${values.day}`;
  };
  return dateKey(date);
}

function formatCalendarMoment(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const today = jakartaDateKey(new Date());
  const tomorrowDate = new Date(`${today}T00:00:00Z`);
  tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
  const tomorrow = jakartaDateKey(tomorrowDate);
  const scheduled = jakartaDateKey(date);
  const calendarDate = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
  let day;
  if (scheduled === today) day = "Hari ini";
  else if (scheduled === tomorrow) day = "Besok";
  else day = calendarDate;
  const time = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Jakarta",
  })
    .format(date)
    .replace(":", ".");
  return { day, calendarDate, time, timestamp: date.getTime() };
}

function jakartaInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function calendarSchedule(post) {
  const scheduled = formatCalendarMoment(post.scheduled_at);
  const posted = formatCalendarMoment(post.posted_at);
  if (post.status === "draft" || post.status === "approved") {
    return { label: "Belum dijadwalkan", overdue: false };
  }
  if (post.status === "scheduled") {
    if (!scheduled) return { label: "Jadwal tidak tersedia", overdue: false };
    return {
      label: `${scheduled.day === "Hari ini" || scheduled.day === "Besok" ? `${scheduled.day} · ${scheduled.calendarDate}` : scheduled.day} · ${scheduled.time} WIB`,
      overdue: scheduled.timestamp < Date.now(),
    };
  }
  if (post.status === "posted") {
    return posted
      ? { label: `Tayang: ${posted.day} · ${posted.time} WIB`, overdue: false }
      : { label: "Sudah dipublikasikan", overdue: false };
  }
  if (post.status === "failed") {
    return scheduled
      ? {
          label: `Jadwal sebelumnya: ${scheduled.day} · ${scheduled.time} WIB`,
          overdue: false,
        }
      : { label: "Jadwal publikasi gagal", overdue: false };
  }
  if (post.status === "archived") {
    return scheduled
      ? {
          label: `Jadwal terakhir: ${scheduled.day} · ${scheduled.time} WIB`,
          overdue: false,
        }
      : { label: "Belum dijadwalkan", overdue: false };
  }
  return { label: "Belum dijadwalkan", overdue: false };
}

function IconArchive({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 4h16l1 4H3l1-4Z" />
      <path d="M5 8v11h14V8M9 12h6" />
    </svg>
  );
}

function IconEdit({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m14.5 6.5 3 3M4 20l4.5-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.5 16 4 20Z" />
    </svg>
  );
}

function IconMore({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  );
}

function IconChevronDown({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

const currentTimestamp = () => Date.now();

function Calendar({ business, onChanged }) {
  const [promotionId, setPromotionId] = useState(
    () =>
      Number(new URLSearchParams(window.location.search).get("product")) || 0,
  );
  const [promotionName, setPromotionName] = useState("");
  const promotionGuard = useRef(false);
  const [posts, setPosts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [quota, setQuota] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("instagram");
  const [templateCode, setTemplateCode] = useState("");
  const [editing, setEditing] = useState(null);
  const [editOriginal, setEditOriginal] = useState(null);
  const [pendingDiscardEdit, setPendingDiscardEdit] = useState(false);
  const [publishTarget, setPublishTarget] = useState(null);
  const [preview, setPreview] = useState(null);
  const [logsTarget, setLogsTarget] = useState(null);
  const [logs, setLogs] = useState([]);
  const [publishLogs, setPublishLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingArchive, setPendingArchive] = useState(null);
  const [scheduling, setScheduling] = useState(null);
  const [openActionsId, setOpenActionsId] = useState(null);
  const [page, setPage] = useState(1);

  const editIsDirty = Boolean(
    editing &&
    editOriginal &&
    ((editing.hook ?? "") !== (editOriginal.hook ?? "") ||
      (editing.caption ?? "") !== (editOriginal.caption ?? "") ||
      (editing.hashtags ?? "") !== (editOriginal.hashtags ?? "") ||
      (editing.post_time ?? "") !== (editOriginal.post_time ?? "") ||
      (editing.visual_text ?? "") !== (editOriginal.visual_text ?? "") ||
      Boolean(editing.show_on_directory) !==
        Boolean(editOriginal.show_on_directory)),
  );
  const posterEditDirty = Boolean(
    editing &&
    editOriginal &&
    ((editing.hook ?? "") !== (editOriginal.hook ?? "") ||
      (editing.hashtags ?? "") !== (editOriginal.hashtags ?? "") ||
      (editing.visual_text ?? "") !== (editOriginal.visual_text ?? "")),
  );

  const beginEdit = (post) => {
    const snapshot = { ...post };
    setEditing(snapshot);
    setEditOriginal(snapshot);
  };

  const closeEdit = () => {
    setEditing(null);
    setEditOriginal(null);
    setPendingDiscardEdit(false);
  };

  const requestCloseEdit = () => {
    if (busy) return;
    if (editIsDirty) setPendingDiscardEdit(true);
    else closeEdit();
  };

  const verified = (business?.verification_status ?? "verified") === "verified";
  const load = useCallback(() => api("/api/v1/admin/posts"), []);

  useEffect(() => {
    if (!promotionId) return undefined;
    let alive = true;
    api("/api/v1/admin/products")
      .then((items) => {
        if (alive)
          setPromotionName(
            (items ?? []).find((p) => p.id === promotionId)?.name ?? "",
          );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [promotionId]);

  const createPromotion = async () => {
    if (!promotionId || promotionGuard.current) return;
    promotionGuard.current = true;
    try {
      const result = await run("Buat draf promosi", () =>
        api(`/api/v1/admin/bookkeeping/agent/promotions/${promotionId}/draft`, {
          method: "POST",
          body: "{}",
        }),
      );
      if (result) {
        setFilter("all");
        setSearch(String(result.response.post_id));
        setPage(1);
        setPromotionId(0);
        window.history.replaceState({}, "", "/dashboard/calendar");
      }
    } finally {
      promotionGuard.current = false;
    }
  };

  useEffect(() => {
    if (openActionsId === null) return undefined;
    const onPointerDown = (event) => {
      if (!event.target.closest?.("[data-action-menu]")) setOpenActionsId(null);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpenActionsId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openActionsId]);

  useEffect(() => {
    let alive = true;
    Promise.all([
      load(),
      api("/api/v1/admin/overview"),
      api("/api/v1/templates"),
    ])
      .then(([items, overview, tpls]) => {
        if (!alive) return;
        setPosts(items);
        setQuota(overview);
        setTemplates(tpls ?? []);
      })
      .catch((err) => alive && setNote(err.message));
    return () => {
      alive = false;
    };
  }, [load]);

  async function run(label, task, options = {}) {
    setBusy(true);
    setNote("");
    try {
      const response = await task();
      const refreshedPosts = await load();
      setPosts(refreshedPosts);
      api("/api/v1/admin/overview")
        .then(setQuota)
        .catch(() => {});
      onChanged?.();
      if (options.publishResult && response?.status === "failed") {
        toast(
          `Publikasi gagal: ${response.error_message || "Periksa koneksi akun lalu coba lagi."}`,
          "error",
        );
      } else if (options.publishResult && response?.status !== "posted") {
        toast(
          `Publikasi belum terkonfirmasi (status: ${response?.status || "tidak diketahui"}).`,
          "error",
        );
      } else {
        toast(`${label} berhasil`, "success");
      }
      return { posts: refreshedPosts, response };
    } catch (err) {
      toast(`${label} gagal: ${err.message}`, "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const action = (post, verb, label, body) =>
    run(`${label} post #${post.id}`, () =>
      api(`/api/v1/admin/posts/${post.id}/${verb}`, {
        method: "POST",
        body: JSON.stringify(body ?? {}),
      }),
    );

  const saveEdit = async (event) => {
    event.preventDefault();
    if (!editing.hook?.trim() || !editing.caption?.trim()) {
      toast("Judul dan deskripsi konten wajib diisi.", "error");
      return;
    }
    if (!editIsDirty) return;
    const ok = await run(`Simpan post #${editing.id}`, () =>
      api(`/api/v1/admin/posts/${editing.id}`, {
        method: "PUT",
        body: JSON.stringify({
          hook: editing.hook,
          caption: editing.caption,
          hashtags: editing.hashtags,
          post_time: editing.post_time,
          visual_text: editing.visual_text,
          show_on_directory: editing.show_on_directory,
        }),
      }),
    );
    if (ok) closeEdit();
  };

  const publishNow = async (post) => {
    await run(
      post.status === "failed"
        ? `Coba publikasi ulang post #${post.id}`
        : `Publikasikan post #${post.id}`,
      () =>
        api(`/api/v1/admin/posts/${post.id}/publish`, {
          method: "POST",
          body: "{}",
        }),
      { publishResult: true },
    );
  };

  const openSchedule = (post, mode = "schedule") => {
    setScheduling({
      post,
      mode,
      value: jakartaInputValue(post.scheduled_at),
      min: jakartaInputValue(new Date(Date.now() + 60_000).toISOString()),
    });
  };

  const requestPublish = (post) => {
    const scheduled =
      post.status === "scheduled"
        ? formatCalendarMoment(post.scheduled_at)
        : null;
    if (scheduled && scheduled.timestamp > currentTimestamp())
      setPublishTarget(post);
    else publishNow(post);
  };

  const submitSchedule = async (event) => {
    event.preventDefault();
    if (!scheduling?.value) return;
    // datetime-local is interpreted explicitly as WIB, independent of the browser's local timezone.
    const scheduledAt = new Date(`${scheduling.value}:00+07:00`);
    if (
      Number.isNaN(scheduledAt.getTime()) ||
      scheduledAt.getTime() <= currentTimestamp()
    ) {
      toast("Pilih jadwal tayang yang masih akan datang (WIB).", "error");
      return;
    }
    const result = await action(
      scheduling.post,
      "schedule",
      "Jadwalkan konten",
      {
        scheduled_at: scheduledAt.toISOString(),
      },
    );
    if (result) setScheduling(null);
  };

  const generate = async () => {
    if (!verified) {
      toast(
        "Generate jadwal terkunci sampai usaha diverifikasi admin",
        "error",
      );
      return;
    }
    const result = await run("Buat jadwal 7 hari", () =>
      api("/api/v1/admin/schedule", {
        method: "POST",
        body: JSON.stringify({
          days: 7,
          platform,
          template_code: templateCode,
        }),
      }),
    );
    if (result) {
      setFilter("all");
      setPage(Math.max(1, Math.ceil(result.posts.length / PAGE_SIZE)));
    }
  };

  const rejectPost = async (post) => {
    await action(post, "reject", "Reject", { note: "ditolak dari dashboard" });
    setPendingArchive(null);
  };

  const openLogs = async (post) => {
    setLogsTarget(post);
    setLogs([]);
    setPublishLogs([]);
    setLogsLoading(true);
    try {
      const [items, pubItems] = await Promise.all([
        api(`/api/v1/admin/posts/${post.id}/logs`),
        api(`/api/v1/admin/posts/${post.id}/publish-logs`),
      ]);
      setLogs(items ?? []);
      setPublishLogs(pubItems ?? []);
    } catch (err) {
      toast(`Gagal memuat riwayat: ${err.message}`, "error");
    } finally {
      setLogsLoading(false);
    }
  };

  const query = search.trim().toLocaleLowerCase("id-ID");
  const visible = posts.filter((post) => {
    const matchesStatus = filter === "all" || post.status === filter;
    const matchesSearch =
      !query ||
      String(post.id).includes(query) ||
      (post.hook ?? "").toLocaleLowerCase("id-ID").includes(query);
    return matchesStatus && matchesSearch;
  });
  const ordered = [...visible].sort((a, b) => a.id - b.id);
  const pageCount = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pagePosts = ordered
    .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
    .sort((a, b) => (a.day_index || 99) - (b.day_index || 99) || a.id - b.id);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <Link
          href="/dashboard/calendar"
          className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40"
        >
          Kalender Konten
        </Link>
        <Link
          href="/dashboard/posters"
          className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface"
        >
          Studio Poster
        </Link>
        <Link
          href="/dashboard/menus"
          className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface"
        >
          Daftar Menu
        </Link>
      </div>

      <DashNote text={note} tone={note ? "error" : "info"} />
      {quota && !quota.media_https_ok && (
        <div
          role="alert"
          className={`rounded-sl-md border px-4 py-3 font-sl-body text-sl-label ${quota.publish_mode === "live" ? "border-sl-error/40 bg-sl-error/10 text-sl-error" : "border-sl-warning/40 bg-sl-warning/15 text-sl-on-surface"}`}
        >
          <strong>URL Media Belum HTTPS:</strong>{" "}
          <code>{quota.public_media_base_url || "-"}</code>. Mode aktif:{" "}
          <strong>{(quota.publish_mode || "mock").toUpperCase()}</strong>.
        </div>
      )}
      {busy && <DashSpinner label="Menghubungi AI / menyimpan…" />}
      {promotionId > 0 && (
        <DashPanel
          title="Rekomendasi promosi"
          subtitle="Buat satu draf dari menu yang direkomendasikan. Periksa sebelum menyetujui atau menjadwalkan."
        >
          <p className="font-semibold">
            {promotionName || "Menu #" + promotionId}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy || !verified}
              className={dashBtnPrimary}
              onClick={createPromotion}
            >
              Buat draf promosi
            </button>
            <button
              disabled={busy}
              className={dashBtnGhost}
              onClick={() => {
                setPromotionId(0);
                window.history.replaceState({}, "", "/dashboard/calendar");
              }}
            >
              Tutup rekomendasi
            </button>
          </div>
        </DashPanel>
      )}

      <DashPanel
        title="Kelola Kalender Konten"
        subtitle="Tinjau draf, perbarui isi, lalu setujui dan jadwalkan publikasi."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              aria-label="Platform jadwal"
              className="min-h-[44px] rounded-full border border-sl-border bg-sl-neutral px-3.5 font-sl-body text-sl-label text-sl-on-surface"
            >
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
            </select>
            <select
              value={templateCode}
              onChange={(e) => setTemplateCode(e.target.value)}
              aria-label="Template poster jadwal"
              className="min-h-[44px] rounded-full border border-sl-border bg-sl-neutral px-3.5 font-sl-body text-sl-label text-sl-on-surface"
            >
              <option value="">Template bawaan</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.code}>
                  {tpl.name}
                </option>
              ))}
            </select>
            <button disabled={busy} onClick={generate} className={dashBtnDark}>
              Buat 7 draf konten
            </button>
          </div>
        }
      >
        <div className="grid gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/30 p-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:p-4">
          <div>
            <label
              htmlFor="calendar-content-search"
              className="block font-sl-body text-[12px] font-semibold text-sl-muted"
            >
              Cari judul atau ID konten
            </label>
            <div className="relative mt-1.5">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sl-muted"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <circle cx="10.8" cy="10.8" r="6.8" />
                <path d="m16 16 4.5 4.5" />
              </svg>
              <input
                id="calendar-content-search"
                type="text"
                inputMode="search"
                autoComplete="off"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Contoh: nasi jamblang atau 18"
                aria-label="Cari berdasarkan judul atau ID konten"
                className={`${dashInput} pl-10 ${search ? "pr-12" : ""}`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  aria-label="Hapus pencarian"
                  title="Hapus pencarian"
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-sl-muted transition-colors hover:bg-sl-neutral hover:text-sl-on-surface focus-visible:outline-2 focus-visible:outline-sl-primary"
                >
                  <IconClose className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <label
            htmlFor="calendar-status-filter"
            className="block font-sl-body text-[12px] font-semibold text-sl-muted"
          >
            Filter status
            <select
              id="calendar-status-filter"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setPage(1);
              }}
              className={`mt-1.5 ${dashInput}`}
            >
              {FILTERS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sl-label">
          <p className="font-sl-body text-sl-muted">
            {ordered.length} konten cocok
            {query
              ? ` untuk “${search.trim()}”`
              : filter === "all"
                ? " dalam kalender"
                : ` berstatus ${FILTERS.find((item) => item.value === filter)?.label.toLowerCase() ?? filter}`}{" "}
            · Maksimal {PAGE_SIZE} kartu per halaman.
          </p>
          {quota && (
            <p className="font-sl-body font-semibold text-sl-agent">
              Sisa kuota AI: {quota.ai_left} dari {quota.ai_quota} generate
              bulan ini (mode {quota.ai_mode}) · Publish:{" "}
              {(quota.publish_mode || "mock").toUpperCase()}
            </p>
          )}
        </div>

        {ordered.length === 0 ? (
          posts.length === 0 ? (
            <p className="rounded-sl-md border border-dashed border-sl-border p-6 text-center font-sl-body text-sl-body text-sl-muted">
              Kalender belum memiliki konten.
            </p>
          ) : (
            <div className="rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/20 p-6 text-center">
              <p className="font-sl-body text-sl-body font-semibold text-sl-on-surface">
                Pencarian atau filter tidak menemukan konten
              </p>
              <p className="mt-1 font-sl-body text-sl-label text-sl-muted">
                Hapus kata pencarian atau pilih status lain untuk melihat konten
                yang cocok.
              </p>
              {(search || filter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFilter("all");
                    setPage(1);
                  }}
                  className={`${dashBtnGhost} mt-3`}
                >
                  Hapus pencarian & reset filter
                </button>
              )}
            </div>
          )
        ) : (
          <ul className="grid gap-4 xl:grid-cols-2">
            {pagePosts.map((post) => {
              const schedule = calendarSchedule(post);
              return (
                <li
                  key={post.id}
                  className={`relative flex min-w-0 flex-col rounded-sl-lg border border-sl-border bg-sl-surface shadow-[0_10px_32px_rgba(11,16,32,0.055)] transition-shadow hover:shadow-[0_16px_40px_rgba(11,16,32,0.09)] ${openActionsId === post.id ? "z-30" : ""}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sl-border bg-sl-neutral/45 px-4 py-3 sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-sl-md bg-sl-surface text-sl-primary">
                        <IconCalendar className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-sl-body text-sl-label font-bold text-sl-on-surface">
                          {schedule.label}
                        </p>
                        <p className="mt-0.5 font-sl-body text-[12px] text-sl-muted">
                          <span className="capitalize">{post.platform}</span> ·
                          Konten #{post.id}
                        </p>
                      </div>
                    </div>
                    {schedule.overdue ? (
                      <span className="inline-flex items-center rounded-full bg-sl-warning px-3 py-1.5 font-sl-body text-[12px] font-bold text-sl-on-warning">
                        Jadwal terlewat
                      </span>
                    ) : (
                      <DashStatusBadge status={post.status} />
                    )}
                  </div>

                  <div className="space-y-4 p-4 sm:p-5">
                    {post.poster_url && (
                      <button
                        type="button"
                        onClick={() => setPreview(post)}
                        aria-label={`Lihat poster ${post.hook}`}
                        className="group relative block w-full overflow-hidden rounded-sl-md border border-sl-border bg-sl-neutral/70 cursor-zoom-in"
                      >
                        <img
                          src={post.poster_url}
                          alt={`Poster ${post.hook}`}
                          className="aspect-[16/10] w-full object-contain"
                          loading="lazy"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-full bg-sl-night/85 px-3 py-1.5 font-sl-body text-[12px] font-semibold text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
                          Perbesar poster <span aria-hidden="true">↗</span>
                        </span>
                      </button>
                    )}

                    <div>
                      <p className="font-sl-display text-sl-title font-bold leading-snug text-sl-on-surface">
                        {post.hook || "Konten tanpa judul"}
                      </p>
                      <p className="mt-1.5 line-clamp-3 font-sl-body text-sl-body leading-relaxed text-sl-muted">
                        {post.caption || "Caption belum ditambahkan."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {post.content_type && (
                        <span className="rounded-full border border-sl-primary/20 bg-sl-dawn/35 px-2.5 py-1 font-sl-body text-[12px] font-semibold text-sl-on-surface">
                          {post.content_type}
                        </span>
                      )}
                      {post.show_on_directory && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sl-success/10 px-2.5 py-1 font-sl-body text-[12px] font-semibold text-sl-success">
                          <IconTaskAlt className="h-3.5 w-3.5" /> Tampil di
                          direktori
                        </span>
                      )}
                      {!post.show_on_directory && (
                        <span className="rounded-full border border-sl-border bg-sl-neutral/65 px-2.5 py-1 font-sl-body text-[12px] font-medium text-sl-muted">
                          Tidak tampil di direktori
                        </span>
                      )}
                      {post.hashtags && (
                        <span className="max-w-full truncate font-sl-body text-[12px] text-sl-agent">
                          {post.hashtags}
                        </span>
                      )}
                    </div>
                    {post.remote_post_id && (
                      <p className="font-sl-body text-[12px] text-sl-muted break-all">
                        external_post_id:{" "}
                        <span className="font-mono font-semibold text-sl-on-surface">
                          {post.remote_post_id}
                        </span>
                      </p>
                    )}
                    {post.error_message && (
                      <p
                        role="alert"
                        className="rounded-sl-md border border-sl-error/25 bg-sl-error/10 px-3 py-2 font-sl-body text-sl-label text-sl-error"
                      >
                        {post.error_message}
                      </p>
                    )}
                    <div className="flex items-start gap-2.5 rounded-sl-md border border-sl-primary/15 bg-sl-dawn/25 px-3.5 py-3">
                      <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-sl-primary" />
                      <p className="font-sl-body text-[13px] leading-relaxed text-sl-muted">
                        <span className="font-bold text-sl-on-surface">
                          Langkah berikutnya
                        </span>
                        <span className="px-1">·</span>
                        {schedule.overdue
                          ? "Waktu jadwal telah lewat; publikasi belum terkonfirmasi atau masih menunggu pemrosesan. Periksa status, ubah jadwal, atau publikasikan sekarang."
                          : post.status === "failed"
                            ? `Publikasi gagal. Periksa penyebabnya lalu coba publikasikan ulang.${post.error_message ? ` Pesan terakhir: ${post.error_message}` : ""}`
                            : (NEXT_STEP[post.status] ??
                              "Periksa konten dan pilih tindakan yang sesuai.")}
                      </p>
                    </div>
                  </div>

                  {editing?.id === post.id ? (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby={`edit-title-${post.id}`}
                      onClick={requestCloseEdit}
                      className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/65 p-4 backdrop-blur-xs"
                    >
                      <form
                        onSubmit={saveEdit}
                        onClick={(event) => event.stopPropagation()}
                        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface shadow-2xl"
                      >
                        <header className="flex items-center justify-between gap-4 border-b border-sl-border bg-gradient-to-r from-sl-dawn/55 via-sl-surface to-sl-neutral/60 px-5 py-5 sm:px-6">
                          <div className="flex min-w-0 items-center gap-3.5">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-sl-md bg-sl-primary text-sl-on-primary shadow-sm">
                              <IconEdit className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-sl-body text-[10px] font-bold uppercase tracking-[0.16em] text-sl-primary">
                                Edit konten · #{post.id}
                              </p>
                              <h2
                                id={`edit-title-${post.id}`}
                                className="mt-0.5 font-sl-display text-sl-title font-bold text-sl-on-surface"
                              >
                                Perbarui konten
                              </h2>
                              <p className="mt-1 line-clamp-1 font-sl-body text-sl-label text-sl-muted">
                                {editing.hook || "Konten tanpa judul"}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={requestCloseEdit}
                            aria-label="Tutup form edit"
                            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-sl-border bg-sl-surface text-sl-muted transition-colors hover:bg-sl-neutral hover:text-sl-on-surface disabled:opacity-50"
                          >
                            <IconClose className="h-4 w-4" />
                          </button>
                        </header>

                        <div className="space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
                          <section className="space-y-4 rounded-sl-md border border-sl-border bg-sl-surface p-4">
                            <div className="flex items-center gap-3">
                              <span className="grid h-9 w-9 place-items-center rounded-sl-sm bg-sl-dawn/55 text-sl-primary">
                                <IconSparkle className="h-4 w-4" />
                              </span>
                              <div>
                                <h3 className="font-sl-body text-sl-label font-bold text-sl-on-surface">
                                  Copywriting
                                </h3>
                                <p className="font-sl-body text-[12px] text-sl-muted">
                                  Judul, deskripsi, dan hashtag untuk postingan.
                                </p>
                              </div>
                            </div>
                            <label className="block">
                              <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-on-surface">
                                Judul konten
                              </span>
                              <input
                                required
                                value={editing.hook ?? ""}
                                onChange={(e) =>
                                  setEditing({
                                    ...editing,
                                    hook: e.target.value,
                                  })
                                }
                                placeholder="Tulis judul yang menarik"
                                className={dashInput}
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1.5 flex items-center justify-between gap-2 font-sl-body text-sl-label font-semibold text-sl-on-surface">
                                <span>Deskripsi / caption</span>
                                <span className="font-normal text-sl-muted">
                                  {(editing.caption ?? "").length} karakter
                                </span>
                              </span>
                              <textarea
                                required
                                value={editing.caption ?? ""}
                                onChange={(e) =>
                                  setEditing({
                                    ...editing,
                                    caption: e.target.value,
                                  })
                                }
                                rows={5}
                                placeholder="Jelaskan promo atau informasi yang ingin disampaikan"
                                className={`${dashInput} resize-y`}
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-on-surface">
                                Hashtag
                              </span>
                              <input
                                value={editing.hashtags ?? ""}
                                onChange={(e) =>
                                  setEditing({
                                    ...editing,
                                    hashtags: e.target.value,
                                  })
                                }
                                placeholder="#umkm #kulinerlokal"
                                className={dashInput}
                              />
                            </label>
                          </section>

                          <section className="space-y-4 rounded-sl-md border border-sl-border bg-sl-neutral/35 p-4">
                            <div className="flex items-center gap-3">
                              <span className="grid h-9 w-9 place-items-center rounded-sl-sm bg-sl-surface text-sl-agent">
                                <IconCalendar className="h-4 w-4" />
                              </span>
                              <div>
                                <h3 className="font-sl-body text-sl-label font-bold text-sl-on-surface">
                                  Jadwal & poster
                                </h3>
                                <p className="font-sl-body text-[12px] text-sl-muted">
                                  Atur waktu dan kalimat pendukung visual.
                                </p>
                              </div>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                              {post.status !== "scheduled" && (
                                <label className="block">
                                  <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-on-surface">
                                    {post.status === "draft" ||
                                    post.status === "approved"
                                      ? "Usulan waktu (belum pasti)"
                                      : "Waktu tayang"}
                                  </span>
                                  <input
                                    type="time"
                                    value={editing.post_time ?? ""}
                                    onChange={(e) =>
                                      setEditing({
                                        ...editing,
                                        post_time: e.target.value,
                                      })
                                    }
                                    className={dashInput}
                                  />
                                </label>
                              )}
                              <label className="block">
                                <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-on-surface">
                                  Teks pada poster
                                </span>
                                <input
                                  value={editing.visual_text ?? ""}
                                  onChange={(e) =>
                                    setEditing({
                                      ...editing,
                                      visual_text: e.target.value,
                                    })
                                  }
                                  placeholder="Kalimat pendukung poster"
                                  className={dashInput}
                                />
                              </label>
                            </div>
                          </section>

                          <label className="flex cursor-pointer items-start gap-3 rounded-sl-md border border-sl-primary/20 bg-sl-dawn/20 p-4 transition-colors hover:bg-sl-dawn/35">
                            <input
                              type="checkbox"
                              checked={Boolean(editing.show_on_directory)}
                              onChange={(e) =>
                                setEditing({
                                  ...editing,
                                  show_on_directory: e.target.checked,
                                })
                              }
                              className="mt-0.5 h-4 w-4 accent-sl-primary"
                            />
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-sl-sm bg-sl-surface text-sl-primary">
                              <IconTaskAlt className="h-4 w-4" />
                            </span>
                            <span>
                              <span className="block font-sl-body text-sl-label font-semibold text-sl-on-surface">
                                Tampilkan di direktori publik
                              </span>
                              <span className="mt-0.5 block font-sl-body text-[12px] text-sl-muted">
                                Konten ini dapat dilihat pengunjung halaman
                                UMKM.
                              </span>
                            </span>
                          </label>
                        </div>

                        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-sl-border bg-sl-neutral/25 px-5 py-4 sm:px-6">
                          <span
                            className={`font-sl-body text-[12px] ${editIsDirty ? "font-semibold text-sl-primary" : "text-sl-muted"}`}
                          >
                            {busy
                              ? posterEditDirty
                                ? "Menyimpan konten dan memperbarui poster…"
                                : "Menyimpan perubahan…"
                              : editIsDirty
                                ? posterEditDirty
                                  ? "Poster akan diperbarui saat disimpan"
                                  : "Perubahan belum disimpan"
                                : "Tidak ada perubahan"}
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={requestCloseEdit}
                              className={dashBtnGhost}
                            >
                              Batal
                            </button>
                            <button
                              disabled={busy || !editIsDirty}
                              className={dashBtnPrimary}
                            >
                              {busy ? "Menyimpan…" : "Simpan perubahan"}
                            </button>
                          </div>
                        </footer>
                      </form>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 border-t border-sl-border bg-sl-neutral/30 px-4 py-3 sm:px-5">
                      {post.status === "draft" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            action(post, "approve", "Setujui draf")
                          }
                          className={dashBtnPrimary}
                        >
                          <IconTaskAlt className="h-4 w-4" />
                          Setujui draf
                        </button>
                      )}
                      {post.status === "approved" && (
                        <button
                          disabled={busy}
                          onClick={() => openSchedule(post)}
                          className={dashBtnDark}
                        >
                          Jadwalkan konten
                        </button>
                      )}
                      {post.status === "scheduled" && (
                        <button
                          disabled={busy}
                          onClick={() => openSchedule(post, "reschedule")}
                          className={dashBtnGhost}
                        >
                          <IconCalendar className="h-4 w-4" /> Ubah jadwal
                        </button>
                      )}
                      {["scheduled", "failed"].includes(post.status) && (
                        <button
                          disabled={busy}
                          onClick={() => requestPublish(post)}
                          className={dashBtnPrimary}
                        >
                          {post.status === "failed"
                            ? "Coba publikasikan ulang"
                            : "Publikasikan sekarang"}
                        </button>
                      )}
                      {post.status !== "posted" &&
                        post.status !== "archived" && (
                          <button
                            disabled={busy}
                            onClick={() => beginEdit(post)}
                            className={dashBtnGhost}
                          >
                            <IconEdit className="h-4 w-4" />
                            Edit konten
                          </button>
                        )}
                      <div className="relative" data-action-menu>
                        <button
                          type="button"
                          aria-expanded={openActionsId === post.id}
                          aria-controls={`action-menu-${post.id}`}
                          onClick={() =>
                            setOpenActionsId((current) =>
                              current === post.id ? null : post.id,
                            )
                          }
                          className={`${dashBtnGhost} ${openActionsId === post.id ? "border-sl-primary/45 bg-sl-dawn/30" : ""}`}
                        >
                          <span
                            className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sl-neutral text-sl-on-surface"
                            aria-hidden="true"
                          >
                            <IconMore className="h-4 w-4" />
                          </span>
                          <span>Aksi lainnya</span>
                          <IconChevronDown
                            className={`ml-1 h-4 w-4 shrink-0 transition-transform duration-200 ${openActionsId === post.id ? "rotate-180" : ""}`}
                          />
                        </button>
                        {openActionsId === post.id && (
                          <div
                            id={`action-menu-${post.id}`}
                            role="menu"
                            aria-label={`Aksi untuk konten ${post.id}`}
                            className="absolute bottom-[calc(100%+10px)] right-0 z-40 w-64 rounded-sl-md border border-sl-border bg-sl-surface p-2 shadow-[0_16px_48px_rgba(11,16,32,0.2)]"
                          >
                            <p className="px-2 pb-2 pt-1 font-sl-body text-[10px] font-bold uppercase tracking-[0.14em] text-sl-muted">
                              Tindakan konten
                            </p>
                            {post.status !== "posted" &&
                              post.status !== "archived" && (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={busy}
                                    onClick={() => {
                                      setOpenActionsId(null);
                                      action(
                                        post,
                                        "regenerate",
                                        "Buat ulang konten",
                                      );
                                    }}
                                    className="group flex w-full items-start gap-3 rounded-sl-sm px-2.5 py-2.5 text-left hover:bg-sl-neutral disabled:opacity-50"
                                  >
                                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-sl-sm bg-sl-dawn/60 text-sl-primary">
                                      <IconSparkle className="h-4 w-4" />
                                    </span>
                                    <span>
                                      <span className="block font-sl-body text-sl-label font-semibold text-sl-on-surface">
                                        Buat ulang konten
                                      </span>
                                      <span className="mt-0.5 block font-sl-body text-[11px] text-sl-muted">
                                        Hasilkan draf pengganti
                                      </span>
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={busy}
                                    onClick={() => {
                                      setOpenActionsId(null);
                                      setPendingArchive(post);
                                    }}
                                    className="group flex w-full items-start gap-3 rounded-sl-sm px-2.5 py-2.5 text-left hover:bg-sl-error/10 disabled:opacity-50"
                                  >
                                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-sl-sm bg-sl-error/10 text-sl-error">
                                      <IconArchive />
                                    </span>
                                    <span>
                                      <span className="block font-sl-body text-sl-label font-semibold text-sl-error">
                                        Arsipkan konten
                                      </span>
                                      <span className="mt-0.5 block font-sl-body text-[11px] text-sl-muted">
                                        Sembunyikan dari kalender
                                      </span>
                                    </span>
                                  </button>
                                </>
                              )}
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenActionsId(null);
                                openLogs(post);
                              }}
                              className="flex w-full items-start gap-3 rounded-sl-sm px-2.5 py-2.5 text-left hover:bg-sl-neutral"
                            >
                              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-sl-sm bg-sl-agent/10 text-sl-agent">
                                <IconClock className="h-4 w-4" />
                              </span>
                              <span>
                                <span className="block font-sl-body text-sl-label font-semibold text-sl-on-surface">
                                  Lihat riwayat
                                </span>
                                <span className="mt-0.5 block font-sl-body text-[11px] text-sl-muted">
                                  Periksa perubahan status
                                </span>
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                      {post.status === "scheduled" && (
                        <span className="ml-auto self-center font-sl-body text-[12px] text-sl-muted">
                          {schedule.overdue
                            ? "Jadwal lewat · publikasi belum terkonfirmasi"
                            : "Menunggu waktu tayang"}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {pageCount > 1 && (
          <nav
            aria-label="Pagination kalender konten"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-sl-border pt-4"
          >
            <p className="font-sl-body text-sl-label text-sl-muted">
              Halaman{" "}
              <span className="font-semibold text-sl-on-surface">
                {currentPage}
              </span>{" "}
              dari {pageCount}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              Menampilkan {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, ordered.length)} dari{" "}
              {ordered.length} konten
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage(Math.max(1, currentPage - 1))}
                className={`${dashBtnGhost} disabled:cursor-not-allowed`}
              >
                ← Sebelumnya
              </button>
              <button
                type="button"
                disabled={currentPage >= pageCount}
                onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
                className={`${dashBtnPrimary} disabled:cursor-not-allowed`}
              >
                Berikutnya →
              </button>
            </div>
          </nav>
        )}
      </DashPanel>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-sl-lg border border-sl-border bg-sl-surface p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                Detail Poster #{preview.id}
              </h3>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Tutup preview"
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-sl-neutral cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>
            <img
              src={preview.poster_url}
              alt={`Poster detail ${preview.id}`}
              className="mx-auto max-h-[68vh] w-full rounded-sl-md border border-sl-border object-contain"
            />
            <p className="font-sl-body text-sl-label text-sl-muted">
              {preview.day_index
                ? `Hari ${preview.day_index} · ${preview.post_time} · ${preview.content_type}`
                : preview.platform}
            </p>
          </div>
        </div>
      )}

      {scheduling && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`schedule-title-${scheduling.post.id}`}
          onClick={() => !busy && setScheduling(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/70 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={submitSchedule}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface shadow-2xl"
          >
            <header className="flex items-center justify-between gap-4 border-b border-sl-border bg-gradient-to-r from-sl-dawn/55 via-sl-surface to-sl-neutral/60 px-5 py-5 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-sl-md bg-sl-primary text-sl-on-primary">
                  <IconCalendar className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-sl-body text-[10px] font-bold uppercase tracking-[0.16em] text-sl-primary">
                    Atur publikasi · #{scheduling.post.id}
                  </p>
                  <h3
                    id={`schedule-title-${scheduling.post.id}`}
                    className="mt-0.5 font-sl-display text-sl-title font-bold text-sl-on-surface"
                  >
                    {scheduling.mode === "reschedule"
                      ? "Ubah jadwal tayang"
                      : "Jadwalkan konten"}
                  </h3>
                  <p className="mt-1 line-clamp-1 font-sl-body text-sl-label text-sl-muted">
                    {scheduling.post.hook || "Konten tanpa judul"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setScheduling(null)}
                aria-label="Tutup penjadwalan"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-sl-border bg-sl-surface text-sl-muted hover:bg-sl-neutral disabled:opacity-50"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </header>
            <div className="space-y-4 p-5 sm:p-6">
              <div className="rounded-sl-md border border-sl-primary/15 bg-sl-dawn/25 px-4 py-3 font-sl-body text-[13px] leading-relaxed text-sl-muted">
                Pilih tanggal dan jam tayang yang pasti. Jadwal akan disimpan
                dalam zona waktu WIB dan konten baru berstatus Tayang setelah
                publikasi berhasil.
              </div>
              <label
                className="block font-sl-body text-sl-label font-semibold text-sl-on-surface"
                htmlFor={`schedule-at-${scheduling.post.id}`}
              >
                Jadwal tayang <span className="text-sl-error">*</span>
                <input
                  id={`schedule-at-${scheduling.post.id}`}
                  type="datetime-local"
                  required
                  min={scheduling.min}
                  value={scheduling.value}
                  onChange={(event) =>
                    setScheduling((current) => ({
                      ...current,
                      value: event.target.value,
                    }))
                  }
                  className={`${dashInput} mt-1.5`}
                />
              </label>
              <p className="font-sl-body text-[12px] text-sl-muted">
                Waktu mengikuti zona Asia/Jakarta (WIB). Jika tidak ada usulan
                jadwal, pilih tanggal dan jam secara manual.
              </p>
              {scheduling.mode === "schedule" &&
                formatCalendarMoment(scheduling.post.scheduled_at) && (
                  <p className="rounded-sl-sm border border-sl-border bg-sl-neutral/35 px-3 py-2 font-sl-body text-[12px] text-sl-muted">
                    Usulan waktu (belum pasti):{" "}
                    {formatCalendarMoment(scheduling.post.scheduled_at).day} ·{" "}
                    {formatCalendarMoment(scheduling.post.scheduled_at).time}{" "}
                    WIB. Tinjau sebelum menyimpan.
                  </p>
                )}
            </div>
            <footer className="flex flex-wrap justify-end gap-2 border-t border-sl-border bg-sl-neutral/25 px-5 py-4 sm:px-6">
              <button
                type="button"
                disabled={busy}
                onClick={() => setScheduling(null)}
                className={dashBtnGhost}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy || !scheduling.value}
                className={dashBtnDark}
              >
                {busy
                  ? "Menyimpan jadwal…"
                  : scheduling.mode === "reschedule"
                    ? "Simpan jadwal baru"
                    : "Simpan jadwal"}
              </button>
            </footer>
          </form>
        </div>
      )}

      {logsTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`history-title-${logsTarget.id}`}
          onClick={() => setLogsTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface shadow-2xl"
          >
            <div className="relative flex items-center justify-between gap-4 overflow-hidden border-b border-sl-border bg-gradient-to-r from-sl-dawn/55 via-sl-surface to-sl-neutral/60 px-5 py-5 sm:px-6">
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-sl-md bg-sl-primary text-sl-on-primary shadow-sm">
                  <IconClock className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-sl-body text-[10px] font-bold uppercase tracking-[0.16em] text-sl-primary">
                    Riwayat konten · #{logsTarget.id}
                  </p>
                  <h3
                    id={`history-title-${logsTarget.id}`}
                    className="mt-0.5 font-sl-display text-sl-title font-bold text-sl-on-surface"
                  >
                    Perjalanan status
                  </h3>
                  <p className="mt-1 line-clamp-1 font-sl-body text-sl-label text-sl-muted">
                    {logsTarget.hook || "Konten tanpa judul"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLogsTarget(null)}
                aria-label="Tutup riwayat"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-sl-border bg-sl-surface text-sl-muted transition-colors hover:border-sl-primary/40 hover:bg-sl-dawn/40 hover:text-sl-on-surface"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-sl-border bg-sl-neutral/35 px-5 py-3 sm:px-6">
              <span className="font-sl-body text-[12px] font-semibold capitalize text-sl-on-surface">
                {logsTarget.platform}
              </span>
              <span className="font-sl-body text-[12px] text-sl-muted">
                {logsTarget.day_index
                  ? `Hari ${logsTarget.day_index}`
                  : "Ide konten"}{" "}
                · {logsTarget.post_time || "Waktu belum diatur"}
              </span>
              <span
                className={`ml-auto rounded-full border px-2.5 py-1 font-sl-body text-[12px] font-semibold ${statusInfo(logsTarget.status).tone}`}
              >
                {statusInfo(logsTarget.status).label}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-6">
              <div>
                <h4 className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                  Perjalanan status
                </h4>
                <p className="mt-0.5 font-sl-body text-[12px] text-sl-muted">
                  Urutan perubahan terbaru ke terlama.
                </p>
              </div>
              {!logsLoading && logs.length > 0 && (
                <span className="rounded-full bg-sl-dawn/45 px-2.5 py-1 font-sl-body text-[12px] font-semibold text-sl-on-surface">
                  {logs.length} perubahan
                </span>
              )}
            </div>

            <div className="min-h-0 overflow-y-auto px-5 pb-4 pt-2 sm:px-6">
              {logsLoading ? (
                <div className="flex min-h-32 items-center justify-center rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/25">
                  <DashSpinner label="Memuat riwayat…" />
                </div>
              ) : logs.length === 0 ? (
                <div className="flex min-h-36 flex-col items-center justify-center rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/25 px-5 text-center">
                  <span className="mb-2 grid h-10 w-10 place-items-center rounded-full bg-sl-dawn/45 text-sl-primary">
                    <IconClock className="h-5 w-5" />
                  </span>
                  <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">
                    Belum ada perubahan status
                  </p>
                  <p className="mt-1 max-w-sm font-sl-body text-[12px] text-sl-muted">
                    Riwayat akan muncul setelah konten disetujui, dijadwalkan,
                    ditayangkan, atau diarsipkan.
                  </p>
                </div>
              ) : (
                <ol className="relative space-y-0 before:absolute before:bottom-5 before:left-[17px] before:top-5 before:w-px before:bg-sl-border">
                  {[...logs].reverse().map((entry, index) => {
                    const from = statusInfo(entry.from_status);
                    const to = statusInfo(entry.to_status);
                    return (
                      <li
                        key={entry.id}
                        className="relative flex gap-3 pb-4 last:pb-0"
                      >
                        <span
                          className={`z-10 mt-0.5 grid h-[35px] w-[35px] shrink-0 place-items-center rounded-full border ${to.tone} ${index === 0 ? "ring-2 ring-sl-primary/15" : ""}`}
                        >
                          {entry.to_status === "failed" ? (
                            <IconWarning className="h-4 w-4" />
                          ) : entry.to_status === "posted" ||
                            entry.to_status === "approved" ? (
                            <IconTaskAlt className="h-4 w-4" />
                          ) : (
                            <IconClock className="h-4 w-4" />
                          )}
                        </span>
                        <div
                          className={`min-w-0 flex-1 rounded-sl-md border px-3.5 py-3 ${index === 0 ? "border-sl-primary/25 bg-sl-dawn/20" : "border-sl-border bg-sl-surface"}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-sl-body text-sl-label font-semibold text-sl-on-surface">
                              {index === 0
                                ? "Perubahan terbaru"
                                : `Perubahan ${logs.length - index}`}
                            </span>
                            <time className="font-sl-body text-[12px] text-sl-muted">
                              {formatHistoryDate(entry.created_at)}
                            </time>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {entry.from_status ? (
                              <span
                                className={`rounded-full border px-2.5 py-1 font-sl-body text-[12px] font-semibold ${from.tone}`}
                              >
                                {from.label}
                              </span>
                            ) : (
                              <span className="font-sl-body text-[12px] text-sl-muted">
                                Konten dibuat
                              </span>
                            )}
                            <span
                              className="font-sl-body font-bold text-sl-primary"
                              aria-hidden="true"
                            >
                              →
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-1 font-sl-body text-[12px] font-semibold ${to.tone}`}
                            >
                              {to.label}
                            </span>
                          </div>
                          <p className="mt-2 font-sl-body text-[12px] text-sl-muted">
                            Dilakukan oleh{" "}
                            <span className="font-semibold text-sl-on-surface">
                              {entry.actor || "Sistem"}
                            </span>
                          </p>
                          {entry.note && (
                            <p className="mt-2 rounded-sl-sm bg-sl-neutral/60 px-3 py-2 font-sl-body text-[13px] leading-relaxed text-sl-on-surface">
                              {entry.note}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
              {!logsLoading && publishLogs.length > 0 && (
                <div className="mt-5 border-t border-sl-border pt-4">
                  <h4 className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                    Log Publikasi Medsos
                  </h4>
                  <ul className="mt-2 space-y-2">
                    {publishLogs.map((pl) => (
                      <li
                        key={pl.id}
                        className="rounded-sl-sm border border-sl-border bg-sl-neutral/35 px-3 py-2 font-sl-body text-[12px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-sl-on-surface">
                            Percobaan #{pl.attempt_no} ·{" "}
                            <span className="uppercase">
                              {pl.publish_mode || "mock"}
                            </span>
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold ${pl.status === "success" ? "bg-sl-success/15 text-sl-success" : pl.status === "skipped" ? "bg-sl-neutral text-sl-muted" : "bg-sl-error/15 text-sl-error"}`}
                          >
                            {pl.status}
                            {pl.response_code ? ` (${pl.response_code})` : ""}
                          </span>
                        </div>
                        <p className="mt-1 text-sl-muted break-all">
                          external_post_id:{" "}
                          <span className="font-mono text-sl-on-surface">
                            {pl.published_external_id || "-"}
                          </span>
                        </p>
                        {pl.error_message && (
                          <p className="mt-1 text-sl-error break-words">
                            {pl.error_message}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="border-t border-sl-border bg-sl-neutral/25 px-5 py-3 text-right sm:px-6">
              <button
                type="button"
                onClick={() => setLogsTarget(null)}
                className={dashBtnGhost}
              >
                Tutup riwayat
              </button>
            </div>
          </div>
        </div>
      )}

      <DashConfirm
        open={Boolean(pendingArchive)}
        title={`Arsipkan konten #${pendingArchive?.id ?? ""}?`}
        message="Konten akan berstatus archived dan hilang dari direktori publik."
        confirmLabel="Arsipkan"
        danger
        busy={busy}
        onCancel={() => setPendingArchive(null)}
        onConfirm={() => rejectPost(pendingArchive)}
      />
      <DashConfirm
        open={Boolean(pendingDiscardEdit)}
        title="Buang perubahan edit?"
        message="Perubahan yang belum disimpan akan hilang. Pilih kembali mengedit untuk melanjutkan perubahan."
        confirmLabel="Buang perubahan"
        danger
        busy={busy}
        onCancel={() => setPendingDiscardEdit(false)}
        onConfirm={closeEdit}
      />
      <DashConfirm
        open={Boolean(publishTarget)}
        title="Publikasikan sekarang?"
        message={
          publishTarget
            ? `“${publishTarget.hook || "Konten tanpa judul"}” akan dipublikasikan sekarang, tidak menunggu jadwal ${calendarSchedule(publishTarget).label}.`
            : ""
        }
        confirmLabel="Ya, publikasikan sekarang"
        busy={busy}
        onCancel={() => setPublishTarget(null)}
        onConfirm={() => {
          const post = publishTarget;
          setPublishTarget(null);
          if (post) publishNow(post);
        }}
      />
    </div>
  );
}

export default Calendar;
