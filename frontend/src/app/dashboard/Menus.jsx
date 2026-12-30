import { useCallback, useEffect, useMemo, useState } from "react";
import { API_BASE, api, getToken, rupiah, uploadFile } from "../../lib/api.js";
import { toast } from "../../lib/toast.js";
import { Link } from "../router.jsx";
import { IconClose, IconSparkle, IconUpload } from "./ui/DashIcons.jsx";
import {
  DashConfirm,
  DashNote,
  DashPanel,
  DashSpinner,
  dashBtnDanger,
  dashBtnDark,
  dashBtnGhost,
  dashBtnPrimary,
  dashBtnSecondary,
  dashInput,
} from "./ui/DashPrimitives.jsx";

const emptyForm = { name: "", price: "", description: "", photo_path: "" };
const MENU_PAGE_SIZE = 8;
const SAMPLE_MENU_CSV = `nama,harga,deskripsi
Nasi Uduk Komplit,16000,Nasi uduk gurih dengan ayam goreng dan sambal
Es Jeruk Peras,7000,Jeruk peras segar dingin`;

function parseCsvRows(text) {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter =
    (first.match(/;/g) ?? []).length > (first.match(/,/g) ?? []).length
      ? ";"
      : ",";
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' && text[i + 1] === '"' && quoted) {
      cell += '"';
      i += 1;
    } else if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

function normalizedName(value) {
  return value.trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
}
function parseMenuPrice(value) {
  const clean = value
    .trim()
    .replace(/^rp\s*/i, "")
    .replace(/[.\s]/g, "");
  if (!/^\d+$/.test(clean)) return null;
  const price = Number(clean);
  return Number.isSafeInteger(price) && price >= 0 ? price : null;
}
function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function ImageWithFallback({ src, alt, className, fallback = null }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return fallback;
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}

function ContentSubNav({ current }) {
  const tabs = [
    { key: "calendar", href: "/dashboard/calendar", label: "Kalender Konten" },
    { key: "posters", href: "/dashboard/posters", label: "Studio Poster" },
    { key: "menus", href: "/dashboard/menus", label: "Daftar Menu" },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={`rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold transition-colors ${
            current === tab.key
              ? "bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40"
              : "bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}

function EditMenuDialog({
  product,
  value,
  busy,
  onChange,
  onSave,
  onCancel,
  onPickPhoto,
}) {
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const requestClose = useCallback(() => {
    if (
      ["name", "price", "description", "photo_path", "available"].some(
        (key) => String(value?.[key] ?? "") !== String(product?.[key] ?? ""),
      )
    ) {
      setShowDiscardConfirm(true);
    } else onCancel(product);
  }, [onCancel, product, value]);
  useEffect(() => {
    if (!product) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !busy) {
        if (showDiscardConfirm) setShowDiscardConfirm(false);
        else requestClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [busy, onCancel, product, requestClose, showDiscardConfirm, value]);

  if (!product) return null;
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-sl-night/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) requestClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-menu-title"
        className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[24px] border border-sl-border bg-sl-surface shadow-[0_28px_90px_rgba(11,16,32,0.28)] sm:rounded-[24px]"
      >
        <header className="flex items-center justify-between gap-4 border-b border-sl-border bg-gradient-to-r from-sl-dawn/55 to-sl-surface px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sl-primary text-sl-on-primary shadow-sm">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="font-sl-body text-[10px] font-bold uppercase tracking-[0.16em] text-sl-primary">
                Edit katalog · #{product.id}
              </p>
              <h2
                id="edit-menu-title"
                className="font-sl-display text-sl-title font-bold text-sl-on-surface"
              >
                Perbarui menu
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={requestClose}
            aria-label="Tutup form edit menu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sl-border bg-sl-surface text-sl-muted transition-colors hover:bg-sl-neutral hover:text-sl-on-surface disabled:opacity-50"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <form onSubmit={onSave} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <label
                className="block font-sl-body text-sl-label font-semibold text-sl-on-surface sm:col-span-2"
                htmlFor="edit-menu-name"
              >
                Nama menu <span className="text-sl-primary">*</span>
                <input
                  id="edit-menu-name"
                  autoFocus
                  value={value.name}
                  onChange={(event) =>
                    onChange({ ...value, name: event.target.value })
                  }
                  required
                  maxLength={120}
                  className={`${dashInput} mt-1.5`}
                />
              </label>
              <label
                className="block font-sl-body text-sl-label font-semibold text-sl-on-surface"
                htmlFor="edit-menu-price"
              >
                Harga <span className="text-sl-primary">*</span>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-sl-number text-sl-label font-semibold text-sl-muted">
                    Rp
                  </span>
                  <input
                    id="edit-menu-price"
                    value={value.price}
                    onChange={(event) =>
                      onChange({ ...value, price: event.target.value })
                    }
                    type="number"
                    min="0"
                    step="1"
                    required
                    inputMode="numeric"
                    className={`${dashInput} pl-10`}
                  />
                </div>
              </label>
              <div className="flex min-h-[44px] items-center justify-between gap-3 self-end px-1">
                <div>
                  <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">
                    Ketersediaan
                  </p>
                  <p className="font-sl-body text-[11px] text-sl-muted">
                    {value.available
                      ? "Menu bisa dipesan"
                      : "Menu sedang tidak tersedia"}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(value.available)}
                  aria-label="Menu tersedia"
                  onClick={() =>
                    onChange({ ...value, available: !value.available })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sl-primary ${value.available ? "bg-sl-success" : "bg-sl-border"}`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${value.available ? "translate-x-6" : "translate-x-1"}`}
                  />
                </button>
              </div>
              <label
                className="block font-sl-body text-sl-label font-semibold text-sl-on-surface sm:col-span-2"
                htmlFor="edit-menu-description"
              >
                Deskripsi{" "}
                <span className="font-normal text-sl-muted">(opsional)</span>
                <textarea
                  id="edit-menu-description"
                  value={value.description ?? ""}
                  onChange={(event) =>
                    onChange({ ...value, description: event.target.value })
                  }
                  rows={3}
                  maxLength={500}
                  placeholder="Jelaskan rasa atau keunggulan menu…"
                  className={`${dashInput} mt-1.5 min-h-24 resize-y`}
                />
              </label>
            </div>

            <div className="rounded-2xl border border-sl-border bg-sl-neutral/30 p-3.5 sm:p-4">
              <div className="flex items-start gap-3">
                <ImageWithFallback
                  key={value.photo_path}
                  src={
                    value.photo_path
                      ? `${API_BASE}/media/${value.photo_path}`
                      : ""
                  }
                  alt={`Preview foto ${value.name}`}
                  className="h-16 w-16 shrink-0 rounded-xl border border-sl-border object-cover"
                  fallback={
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-sl-primary/30 bg-sl-dawn/35 text-sl-primary">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-6 w-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                      >
                        <rect x="3" y="4" width="18" height="16" rx="3" />
                        <circle cx="8.5" cy="9" r="1.5" />
                        <path d="m21 15-5-5L5 20" />
                      </svg>
                    </span>
                  }
                />
                <div className="min-w-0 flex-1">
                  <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">
                    Foto menu{" "}
                    <span className="font-normal text-sl-muted">
                      · opsional
                    </span>
                  </p>
                  <p className="mt-0.5 font-sl-body text-[12px] leading-relaxed text-sl-muted">
                    Foto produk dapat dipakai sebagai visual poster. Pilih
                    gambar baru untuk mengganti foto saat ini.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-sl-border bg-sl-surface px-3 font-sl-body text-[12px] font-semibold text-sl-on-surface hover:bg-sl-dawn/35 focus-within:outline-2 focus-within:outline-sl-primary">
                      <IconUpload className="h-4 w-4 text-sl-primary" />
                      {value.photo_path ? "Ganti foto" : "Tambah foto"}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busy}
                        onChange={onPickPhoto}
                        className="sr-only"
                      />
                    </label>
                    {value.photo_path && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onChange({ ...value, photo_path: "" })}
                        className="inline-flex min-h-9 items-center rounded-full border border-sl-error/30 px-3 font-sl-body text-[12px] font-semibold text-sl-error hover:bg-sl-error/5"
                      >
                        Hapus foto
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
          <footer className="flex flex-col-reverse gap-2 border-t border-sl-border bg-sl-neutral/20 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="font-sl-body text-[12px] text-sl-muted">
              <span className="text-sl-primary">*</span> Wajib diisi
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={requestClose}
                className={dashBtnGhost}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy || !value.name?.trim() || value.price === ""}
                className={dashBtnPrimary}
              >
                {busy ? "Menyimpan…" : "Simpan perubahan"}
              </button>
            </div>
          </footer>
        </form>
      </section>
      {showDiscardConfirm && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-sl-night/45 p-4 backdrop-blur-[2px]">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="discard-menu-title"
            aria-describedby="discard-menu-description"
            className="w-full max-w-sm rounded-2xl border border-sl-border bg-sl-surface p-5 shadow-[0_24px_70px_rgba(11,16,32,0.28)]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sl-warning/20 text-sl-primary">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M12 3 2.8 19h18.4L12 3Z" />
                <path d="M12 9v4m0 3h.01" />
              </svg>
            </div>
            <h3
              id="discard-menu-title"
              className="mt-3 font-sl-display text-sl-title font-bold text-sl-on-surface"
            >
              Buang perubahan?
            </h3>
            <p
              id="discard-menu-description"
              className="mt-1 font-sl-body text-sl-label leading-relaxed text-sl-muted"
            >
              Perubahan pada menu ini belum disimpan. Kamu bisa kembali mengedit
              atau membuangnya.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className={dashBtnGhost}
              >
                Kembali mengedit
              </button>
              <button
                type="button"
                onClick={() => onCancel(product)}
                className={dashBtnDanger}
              >
                Buang perubahan
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function Menus({ business }) {
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [csvText, setCsvText] = useState("");
  const [csvPreviewOpen, setCsvPreviewOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [availability, setAvailability] = useState("all");
  const [sortBy, setSortBy] = useState("name");
  const [menuPage, setMenuPage] = useState(1);
  const [ocrItems, setOcrItems] = useState([]);
  const verified = (business?.verification_status ?? "verified") === "verified";

  const load = useCallback(() => api("/api/v1/admin/products"), []);

  useEffect(() => {
    let alive = true;
    load()
      .then((items) => {
        if (alive) {
          setProducts(items);
          setLoadError("");
        }
      })
      .catch((err) => alive && setLoadError(err.message))
      .finally(() => alive && setLoadingProducts(false));
    return () => {
      alive = false;
    };
  }, [load]);

  const csvPreview = useMemo(() => {
    const rows = parseCsvRows(csvText.trim().replace(/^\uFEFF/, ""));
    if (
      rows.length &&
      ["nama", "name", "produk", "product", "menu", "item"].includes(
        rows[0][0]?.trim().toLowerCase(),
      )
    )
      rows.shift();
    const existing = new Set(
      products.map((product) => normalizedName(product.name)),
    );
    const seen = new Set();
    return rows.map((row, index) => {
      const name = (row[0] ?? "").trim();
      const price = parseMenuPrice(row[1] ?? "");
      const description = (row[2] ?? "").trim();
      const errors = [];
      if (!name) errors.push("Nama wajib diisi");
      if (price === null) errors.push("Harga harus berupa angka valid");
      if (row.length > 3)
        errors.push(
          "Terlalu banyak kolom; pastikan deskripsi memakai tanda kutip jika berisi koma",
        );
      const duplicate = Boolean(
        name &&
        !errors.length &&
        (existing.has(normalizedName(name)) || seen.has(normalizedName(name))),
      );
      if (name && !errors.length) seen.add(normalizedName(name));
      return { line: index + 1, name, price, description, duplicate, errors };
    });
  }, [csvText, products]);

  const filteredProducts = useMemo(() => {
    const result = products.filter((product) => {
      const matchesName = product.name
        .toLocaleLowerCase("id-ID")
        .includes(search.trim().toLocaleLowerCase("id-ID"));
      const matchesAvailability =
        availability === "all" ||
        (availability === "available" ? product.available : !product.available);
      return matchesName && matchesAvailability;
    });
    return result.sort((a, b) =>
      sortBy === "price"
        ? a.price - b.price
        : a.name.localeCompare(b.name, "id"),
    );
  }, [products, search, availability, sortBy]);

  const menuPageCount = Math.max(
    1,
    Math.ceil(filteredProducts.length / MENU_PAGE_SIZE),
  );
  const currentMenuPage = Math.min(menuPage, menuPageCount);
  const pageProducts = filteredProducts.slice(
    (currentMenuPage - 1) * MENU_PAGE_SIZE,
    currentMenuPage * MENU_PAGE_SIZE,
  );

  async function run(label, task) {
    setBusy(true);
    setNote("");
    try {
      await task();
      toast(`${label} berhasil`, "success");
      try {
        setProducts(await load());
        setLoadError("");
      } catch (refreshError) {
        setLoadError(
          `Aksi berhasil, tetapi katalog belum bisa diperbarui: ${refreshError.message}`,
        );
      }
      return true;
    } catch (err) {
      toast(`${label} gagal: ${err.message}`, "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto(event, apply) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const res = await uploadFile(file);
      apply(res.path);
      setNote("Foto terunggah");
      toast("Foto terunggah", "success");
    } catch (err) {
      setNote(`Upload gagal: ${err.message}`);
      toast(`Upload gagal: ${err.message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  const submit = async (event) => {
    event.preventDefault();
    const ok = await run("Tambah menu", () =>
      api("/api/v1/admin/products", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          price: Number(form.price || 0),
          description: form.description,
          photo_path: form.photo_path,
        }),
      }),
    );
    if (ok) setForm(emptyForm);
  };

  const toggleAvailable = (product) =>
    run(
      `${product.available ? "Tandai habis" : "Tandai tersedia"} ${product.name}`,
      () =>
        api(`/api/v1/admin/products/${product.id}`, {
          method: "PUT",
          body: JSON.stringify({ ...product, available: !product.available }),
        }),
    );

  const remove = async (product) => {
    await run(`Hapus menu ${product.name}`, () =>
      api(`/api/v1/admin/products/${product.id}`, { method: "DELETE" }),
    );
    setPendingDelete(null);
  };

  const generateIdea = (product) => {
    if (!verified) {
      toast(
        "Generate konten terkunci sampai usaha diverifikasi admin",
        "error",
      );
      return;
    }
    return run(`Generate ide ${product.name}`, () =>
      api(`/api/v1/admin/products/${product.id}/ideas`, { method: "POST" }),
    );
  };

  const importCsv = async (event) => {
    event.preventDefault();
    if (!csvPreviewOpen) {
      if (!csvText.trim()) {
        toast("Isi CSV dulu sebelum meninjau", "error");
        return;
      }
      setCsvPreviewOpen(true);
      return;
    }
    const invalidCount = csvPreview.filter((item) => item.errors.length).length;
    const duplicateCount = csvPreview.filter(
      (item) => item.duplicate && !item.errors.length,
    ).length;
    const validCount = csvPreview.length - invalidCount - duplicateCount;
    if (!validCount) {
      toast(
        "Tidak ada baris valid untuk diimpor. Periksa baris yang ditandai.",
        "error",
      );
      return;
    }
    const rowsToImport = csvPreview.filter(
      (item) => !item.errors.length && !item.duplicate,
    );
    const importText = [
      "nama,harga,deskripsi",
      ...rowsToImport.map((item) =>
        [item.name, item.price, item.description].map(csvCell).join(","),
      ),
    ].join("\n");
    const ok = await run("Import menu CSV", async () => {
      const result = await api("/api/v1/admin/products/import", {
        method: "POST",
        body: JSON.stringify({ csv: importText, skip_duplicates: true }),
      });
      const importedCount = result?.products?.length ?? 0;
      const skippedCount = result?.skipped_duplicates ?? 0;
      setNote(
        `${importedCount} menu masuk${skippedCount ? `; ${skippedCount} duplikat dilewati` : ""}.`,
      );
    });
    if (ok) {
      setCsvText("");
      setCsvPreviewOpen(false);
    }
  };

  const scanOcr = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setNote("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_BASE}/api/v1/admin/ocr/menu`, {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
      setOcrItems(body.data?.items ?? []);
      toast("Hasil scan menu (Mode simulasi) siap ditinjau", "success");
    } catch (err) {
      toast(`Scan OCR gagal: ${err.message}`, "error");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  };

  const addOcrItem = (item, idx) =>
    run(`Tambah ${item.name}`, async () => {
      await api("/api/v1/admin/products", {
        method: "POST",
        body: JSON.stringify({
          name: item.name,
          price: Number(item.price || 0),
          description: item.description,
          photo_path: "",
        }),
      });
      setOcrItems((curr) => curr.filter((_, i) => i !== idx));
    });

  const saveEditedProduct = async (event) => {
    event.preventDefault();
    const ok = await run(`Ubah menu #${editing.id}`, () =>
      api(`/api/v1/admin/products/${editing.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...editing,
          price: Number(editing.price),
          clear_photo: editing.photo_path === "",
        }),
      }),
    );
    if (ok) setEditing(null);
  };

  const cancelEdit = () => setEditing(null);

  return (
    <div className="flex flex-col gap-5 min-w-0">
      <ContentSubNav current="menus" />
      <DashNote text={note} tone={note.includes("gagal") ? "error" : "info"} />
      {busy && <DashSpinner label="Menyimpan perubahan…" />}

      <DashPanel
        title="Tambah Menu"
        subtitle="Isi informasi yang akan tampil di katalog toko. Foto bisa ditambahkan sekarang atau nanti."
      >
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 rounded-sl-lg border border-sl-border bg-sl-neutral/35 p-4 sm:grid-cols-2 sm:p-5">
            <div className="flex items-center gap-3 sm:col-span-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sl-primary/12 font-sl-number text-sl-label font-bold text-sl-primary">
                1
              </span>
              <div>
                <h3 className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                  Informasi menu
                </h3>
                <p className="font-sl-body text-[12px] text-sl-muted">
                  Nama dan harga membantu pelanggan mengenali menu dengan cepat.
                </p>
              </div>
            </div>
            <label
              className="block font-sl-body text-sl-label font-semibold text-sl-on-surface"
              htmlFor="new-menu-name"
            >
              Nama menu{" "}
              <span className="text-sl-primary" aria-hidden="true">
                *
              </span>
              <input
                id="new-menu-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                maxLength={120}
                placeholder="Contoh: Nasi Uduk Komplit"
                className={`${dashInput} mt-1.5`}
              />
            </label>
            <label
              className="block font-sl-body text-sl-label font-semibold text-sl-on-surface"
              htmlFor="new-menu-price"
            >
              Harga{" "}
              <span className="text-sl-primary" aria-hidden="true">
                *
              </span>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-sl-number text-sl-label font-semibold text-sl-muted">
                  Rp
                </span>
                <input
                  id="new-menu-price"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  type="number"
                  min="0"
                  step="1"
                  required
                  inputMode="numeric"
                  placeholder="0"
                  className={`${dashInput} pl-10`}
                />
              </div>
              <span className="mt-1 block font-sl-body text-[12px] font-normal text-sl-muted">
                Masukkan angka tanpa pemisah ribuan.
              </span>
            </label>
            <label
              className="block font-sl-body text-sl-label font-semibold text-sl-on-surface sm:col-span-2"
              htmlFor="new-menu-description"
            >
              Deskripsi{" "}
              <span className="font-normal text-sl-muted">(opsional)</span>
              <textarea
                id="new-menu-description"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                rows={3}
                maxLength={500}
                placeholder="Ceritakan rasa, bahan, atau keunggulan menu ini…"
                className={`${dashInput} mt-1.5 min-h-24 resize-y`}
              />
            </label>
          </div>

          <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sl-dawn font-sl-number text-sl-label font-bold text-sl-primary">
                2
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                  Foto produk{" "}
                  <span className="font-sl-body text-sl-label font-normal text-sl-muted">
                    (opsional)
                  </span>
                </h3>
                <p className="mt-0.5 font-sl-body text-[12px] leading-relaxed text-sl-muted">
                  Foto asli bisa dipakai sebagai visual poster. Menu tetap dapat
                  disimpan tanpa foto.
                </p>
                <label
                  htmlFor="new-menu-photo"
                  className="mt-3 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-sl-md border border-dashed border-sl-primary/40 bg-sl-dawn/25 px-4 py-4 text-center transition-colors hover:bg-sl-dawn/45 focus-within:outline-2 focus-within:outline-sl-primary"
                >
                  <IconUpload className="h-5 w-5 text-sl-primary" />
                  <span className="mt-1 font-sl-body text-sl-label font-semibold text-sl-on-surface">
                    Pilih foto menu
                  </span>
                  <span className="mt-0.5 font-sl-body text-[12px] text-sl-muted">
                    Format gambar · klik untuk memilih file
                  </span>
                  <input
                    id="new-menu-photo"
                    type="file"
                    accept="image/*"
                    disabled={busy}
                    onChange={(e) =>
                      pickPhoto(e, (path) =>
                        setForm((c) => ({ ...c, photo_path: path })),
                      )
                    }
                    className="sr-only"
                  />
                </label>
                {form.photo_path && (
                  <div className="mt-3 flex items-center gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/35 p-2.5">
                    <img
                      src={`${API_BASE}/media/${form.photo_path}`}
                      alt="Preview foto menu yang dipilih"
                      className="h-16 w-16 rounded-sl-md object-cover"
                    />
                    <div className="min-w-0">
                      <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">
                        Foto siap digunakan
                      </p>
                      <p className="font-sl-body text-[12px] text-sl-muted">
                        Foto ini akan disimpan bersama menu.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setForm((current) => ({ ...current, photo_path: "" }))
                      }
                      className={`${dashBtnGhost} ml-auto !min-h-9 !px-3 !py-1 text-[12px]`}
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-sl-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-sl-body text-[12px] text-sl-muted">
              <span className="text-sl-primary">*</span> Wajib diisi
            </p>
            <button
              type="submit"
              disabled={busy || !form.name.trim() || form.price === ""}
              className={dashBtnPrimary}
            >
              {busy ? "Menyimpan menu…" : "Simpan ke katalog"}
            </button>
          </div>
        </form>
      </DashPanel>

      {/* Import CSV & Scan Foto Menu (Mock OCR) */}
      <div className="grid gap-5 lg:grid-cols-2 min-w-0">
        <DashPanel
          title="Import Menu dari CSV"
          subtitle="Format kolom: nama,harga,deskripsi (dipisah koma atau titik koma)"
          action={
            <button
              type="button"
              onClick={() => setCsvText(SAMPLE_MENU_CSV)}
              className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline cursor-pointer"
            >
              Isi contoh CSV
            </button>
          }
        >
          <form onSubmit={importCsv} className="flex flex-col gap-3">
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={4}
              placeholder="nama,harga,deskripsi&#10;Kopi Susu 1L,85000,Kopi susu gula aren"
              className={dashInput}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy || !csvText.trim()}
                className={dashBtnDark}
              >
                <IconUpload className="w-4 h-4" />
                {csvPreviewOpen ? "Impor baris valid" : "Tinjau CSV"}
              </button>
              {csvPreviewOpen && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCsvPreviewOpen(false)}
                  className={dashBtnGhost}
                >
                  Kembali mengedit
                </button>
              )}
            </div>
            {csvPreviewOpen && (
              <div
                className="space-y-3 rounded-sl-md border border-sl-border bg-sl-neutral/40 p-3"
                aria-live="polite"
              >
                <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">
                  Preview impor:{" "}
                  {
                    csvPreview.filter(
                      (item) => !item.errors.length && !item.duplicate,
                    ).length
                  }{" "}
                  valid ·{" "}
                  {csvPreview.filter((item) => item.errors.length).length} tidak
                  valid ·{" "}
                  {
                    csvPreview.filter(
                      (item) => item.duplicate && !item.errors.length,
                    ).length
                  }{" "}
                  kemungkinan duplikat
                </p>
                <p className="font-sl-body text-[12px] text-sl-muted">
                  Baris duplikat akan dilewati; data katalog yang sudah ada
                  tidak diubah. Baris tidak valid juga tidak akan diimpor.
                </p>
                <div className="max-h-64 overflow-auto space-y-2">
                  {csvPreview.map((item) => (
                    <div
                      key={item.line}
                      className={`rounded-sl-md border p-3 text-sl-label ${item.errors.length ? "border-sl-error/40 bg-sl-error/5" : item.duplicate ? "border-sl-warning/50 bg-sl-warning/10" : "border-sl-border bg-sl-surface"}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="font-semibold text-sl-on-surface">
                          Baris {item.line}: {item.name || "Nama kosong"}
                        </p>
                        <span>
                          {item.errors.length
                            ? "Tidak valid"
                            : item.duplicate
                              ? "Duplikat · dilewati"
                              : "Siap diimpor"}
                        </span>
                      </div>
                      <p className="mt-1 text-sl-muted">
                        Harga:{" "}
                        {item.price === null
                          ? "Tidak valid"
                          : rupiah(item.price)}{" "}
                        · Deskripsi: {item.description || "—"}
                      </p>
                      {item.errors.length > 0 && (
                        <p className="mt-1 text-sl-error">
                          {item.errors.join(" · ")}
                        </p>
                      )}
                    </div>
                  ))}
                  {csvPreview.length === 0 && (
                    <p className="text-sl-muted">
                      Belum ada baris yang bisa ditinjau.
                    </p>
                  )}
                </div>
              </div>
            )}
          </form>
        </DashPanel>

        <DashPanel
          title="Scan Selebaran Menu (OCR)"
          subtitle="Mode simulasi (mock): menghasilkan contoh item untuk ditinjau sebelum masuk katalog"
        >
          <label className="flex w-full min-w-0 flex-col items-start gap-2 rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/60 p-4 cursor-pointer">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sl-warning px-2.5 py-0.5 font-sl-body text-[12px] font-semibold text-sl-on-warning">
              Mode simulasi (Mock OCR)
            </span>
            <span className="font-sl-body text-sl-body text-sl-on-surface font-semibold">
              Pilih foto daftar menu
            </span>
            <input
              type="file"
              accept="image/*"
              disabled={busy}
              onChange={scanOcr}
              className="block w-full max-w-full text-sl-label text-sl-muted"
            />
          </label>

          {ocrItems.length > 0 && (
            <ul className="space-y-2">
              {ocrItems.map((item, idx) => (
                <li
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/50 p-3"
                >
                  <div className="min-w-0">
                    <p className="font-sl-display text-sl-body font-bold text-sl-on-surface truncate">
                      {item.name}
                    </p>
                    <p className="font-sl-number text-sl-label text-sl-primary">
                      {rupiah(item.price)}
                    </p>
                    <p className="font-sl-body text-[12px] text-sl-muted truncate">
                      {item.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => addOcrItem(item, idx)}
                    className={dashBtnSecondary}
                  >
                    Tambahkan
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DashPanel>
      </div>

      <DashPanel title={`Daftar Menu (${products.length})`}>
        <div className="grid gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/30 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-[minmax(0,1fr)_200px_200px]">
          <div>
            <label
              htmlFor="menu-catalog-search"
              className="block font-sl-body text-[12px] font-semibold text-sl-muted"
            >
              Cari nama menu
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
                id="menu-catalog-search"
                type="text"
                inputMode="search"
                autoComplete="off"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setMenuPage(1);
                }}
                placeholder="Ketik nama menu…"
                aria-label="Cari berdasarkan nama menu"
                className={`${dashInput} pl-10 ${search ? "pr-12" : ""}`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setMenuPage(1);
                  }}
                  aria-label="Hapus pencarian menu"
                  title="Hapus pencarian"
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-sl-muted transition-colors hover:bg-sl-neutral hover:text-sl-on-surface focus-visible:outline-2 focus-visible:outline-sl-primary"
                >
                  <IconClose className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <label
            htmlFor="menu-availability-filter"
            className="block font-sl-body text-[12px] font-semibold text-sl-muted"
          >
            Ketersediaan
            <select
              id="menu-availability-filter"
              value={availability}
              onChange={(event) => {
                setAvailability(event.target.value);
                setMenuPage(1);
              }}
              aria-label="Filter ketersediaan menu"
              className={`mt-1.5 ${dashInput}`}
            >
              <option value="all">Semua ketersediaan</option>
              <option value="available">Tersedia</option>
              <option value="unavailable">Habis</option>
            </select>
          </label>
          <label
            htmlFor="menu-sort-order"
            className="block font-sl-body text-[12px] font-semibold text-sl-muted"
          >
            Urutkan
            <select
              id="menu-sort-order"
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value);
                setMenuPage(1);
              }}
              aria-label="Urutkan menu"
              className={`mt-1.5 ${dashInput}`}
            >
              <option value="name">Nama A–Z</option>
              <option value="price">Harga termurah</option>
            </select>
          </label>
        </div>
        <p role="status" className="font-sl-body text-sl-label text-sl-muted">
          Menampilkan{" "}
          {filteredProducts.length
            ? (currentMenuPage - 1) * MENU_PAGE_SIZE + 1
            : 0}
          –{Math.min(currentMenuPage * MENU_PAGE_SIZE, filteredProducts.length)}{" "}
          dari {filteredProducts.length} hasil · {products.length} menu di
          katalog
        </p>
        {loadingProducts ? (
          <div className="rounded-sl-md border border-sl-border bg-sl-neutral/40 p-5">
            <DashSpinner label="Memuat daftar menu…" />
          </div>
        ) : loadError ? (
          <div
            className="rounded-sl-md border border-sl-error/30 bg-sl-error/5 p-4"
            role="alert"
          >
            <p className="font-semibold text-sl-error">
              Daftar menu gagal dimuat.
            </p>
            <p className="mt-1 text-sl-label text-sl-muted">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoadingProducts(true);
                setLoadError("");
                load()
                  .then(setProducts)
                  .catch((error) => setLoadError(error.message))
                  .finally(() => setLoadingProducts(false));
              }}
              className={`${dashBtnSecondary} mt-3`}
            >
              Coba lagi
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-sl-md border border-sl-border bg-sl-neutral/35 p-5">
            <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
              Katalog masih kosong
            </p>
            <p className="mt-1 text-sl-label text-sl-muted">
              Tambahkan menu lewat formulir di atas atau gunakan preview CSV
              untuk memasukkan beberapa menu sekaligus.
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-sl-md border border-sl-border bg-sl-neutral/35 p-5">
            <p className="font-semibold text-sl-on-surface">
              Tidak ada menu yang cocok.
            </p>
            <p className="mt-1 text-sl-label text-sl-muted">
              Coba ubah kata pencarian atau filter ketersediaan.
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 min-w-0">
            {pageProducts.map((product) => (
              <li
                key={product.id}
                className="group min-w-0 overflow-hidden rounded-[24px] border border-sl-border bg-sl-surface shadow-[0_12px_36px_rgba(11,16,32,0.055)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_42px_rgba(11,16,32,0.1)]"
              >
                <>
                  <div className="relative h-32 overflow-hidden bg-gradient-to-br from-sl-dawn via-sl-neutral to-sl-primary/20">
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-sl-primary">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-sl-primary/20 bg-sl-surface/80 shadow-sm">
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                        >
                          <rect x="3" y="4" width="18" height="16" rx="3" />
                          <circle cx="8.5" cy="9" r="1.5" />
                          <path d="m21 15-5-5L5 20" />
                        </svg>
                      </span>
                      <span className="rounded-full border border-sl-primary/15 bg-sl-surface/80 px-3 py-0.5 font-sl-body text-[11px] font-semibold text-sl-on-surface">
                        Foto belum tersedia
                      </span>
                    </div>
                    {product.photo_url && (
                      <ImageWithFallback
                        key={product.photo_url}
                        src={product.photo_url}
                        alt={`Foto ${product.name}`}
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
                      />
                    )}
                    <div className="absolute inset-x-0 top-0 z-10 flex items-start justify-between p-2.5">
                      <span className="rounded-full border border-white/60 bg-sl-night/70 px-2.5 py-1 font-sl-number text-[11px] font-semibold text-white backdrop-blur-sm">
                        MENU #{product.id}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border border-white/60 px-2.5 py-1 font-sl-body text-[12px] font-bold shadow-sm backdrop-blur-sm ${product.available ? "bg-emerald-50/95 text-emerald-800" : "bg-rose-50/95 text-rose-800"}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${product.available ? "bg-emerald-600" : "bg-rose-600"}`}
                        />
                        {product.available ? "Tersedia" : "Habis"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.13em] text-sl-muted">
                          Menu katalog
                        </p>
                        <h3 className="mt-1 break-words font-sl-display text-[18px] font-bold leading-snug text-sl-on-surface">
                          {product.name}
                        </h3>
                      </div>
                      <div className="shrink-0 rounded-xl border border-sl-primary/15 bg-sl-dawn/35 px-3 py-2 text-right">
                        <span className="block font-sl-body text-[10px] font-semibold uppercase tracking-wider text-sl-muted">
                          Harga
                        </span>
                        <span className="font-sl-number text-sl-label font-bold tabular-nums text-sl-primary">
                          {rupiah(product.price)}
                        </span>
                      </div>
                    </div>
                    <p className="min-h-[2.25rem] line-clamp-2 font-sl-body text-sl-label leading-relaxed text-sl-muted">
                      {product.description ||
                        "Belum ada deskripsi. Tambahkan detail agar pelanggan lebih mengenal menu ini."}
                    </p>
                    {!product.photo_path && (
                      <div className="flex items-center gap-2 rounded-lg border border-dashed border-sl-primary/25 bg-sl-dawn/20 px-2.5 py-2">
                        <span className="text-sl-primary">✦</span>
                        <p className="font-sl-body text-[11px] leading-snug text-sl-muted">
                          Tambahkan foto untuk visual poster.
                        </p>
                      </div>
                    )}
                    <div className="mt-auto space-y-2 border-t border-sl-border/70 pt-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => generateIdea(product)}
                        className={`${dashBtnPrimary} w-full !justify-between rounded-xl !px-4`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <IconSparkle className="h-4 w-4" />
                          Buat ide konten
                        </span>
                        <span aria-hidden="true">→</span>
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setEditing({ ...product })}
                          className={`${dashBtnGhost} !min-h-9 !px-3 text-[12px]`}
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                          >
                            <path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z" />
                          </svg>
                          Edit menu
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => toggleAvailable(product)}
                          className={`${dashBtnSecondary} !min-h-9 !px-3 text-[12px]`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${product.available ? "bg-emerald-600" : "bg-rose-600"}`}
                          />
                          {product.available
                            ? "Tandai habis"
                            : "Tandai tersedia"}
                        </button>
                      </div>
                      <div className="flex items-center justify-end gap-2 px-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingDelete(product)}
                          className="min-h-9 rounded-lg px-2 font-sl-body text-[12px] font-semibold text-sl-error hover:bg-sl-error/5"
                        >
                          Hapus menu
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              </li>
            ))}
          </ul>
        )}
        {!loadingProducts && !loadError && filteredProducts.length > 0 && (
          <nav
            aria-label="Pagination daftar menu"
            className="flex flex-col gap-3 border-t border-sl-border pt-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <p
              aria-live="polite"
              className="font-sl-body text-[13px] text-sl-muted"
            >
              Halaman{" "}
              <span className="font-semibold text-sl-on-surface">
                {currentMenuPage}
              </span>{" "}
              dari {menuPageCount}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={currentMenuPage <= 1}
                onClick={() => setMenuPage((page) => Math.max(1, page - 1))}
                className={`${dashBtnGhost} flex-1 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none`}
              >
                ← Sebelumnya
              </button>
              <button
                type="button"
                disabled={currentMenuPage >= menuPageCount}
                onClick={() =>
                  setMenuPage((page) => Math.min(menuPageCount, page + 1))
                }
                className={`${dashBtnPrimary} flex-1 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none`}
              >
                Berikutnya →
              </button>
            </div>
          </nav>
        )}
      </DashPanel>

      <DashConfirm
        open={Boolean(pendingDelete)}
        title={`Hapus menu ${pendingDelete?.name ?? ""}?`}
        message="Menu yang dihapus tidak bisa dikembalikan. Konten lama yang memakainya tetap tersimpan."
        confirmLabel="Hapus"
        danger
        busy={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => remove(pendingDelete)}
      />

      {editing && (
        <EditMenuDialog
          product={products.find((item) => item.id === editing.id)}
          value={editing}
          busy={busy}
          onChange={setEditing}
          onSave={saveEditedProduct}
          onCancel={cancelEdit}
          onPickPhoto={(event) =>
            pickPhoto(event, (path) =>
              setEditing((current) => ({ ...current, photo_path: path })),
            )
          }
        />
      )}
    </div>
  );
}

export default Menus;
