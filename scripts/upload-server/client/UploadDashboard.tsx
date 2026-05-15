import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// Types (mirror the API)
// ---------------------------------------------------------------------------

type Product = { id: string; name: string; slug: string };

type AttrValue =
  | { kind: "text"; value: string }
  | { kind: "numeric"; value: string }
  | { kind: "boolean"; value: boolean };

type ProductFilter = { attributeName: string; values: AttrValue[] };

type ImageRole = "hero" | "gallery" | "lifestyle" | "detail" | "scale" | "swatch";

const ROLES: ImageRole[] = ["hero", "gallery", "lifestyle", "detail", "scale", "swatch"];

type FilterRow = {
  attributeName: string;
  // index into the values array for the picked attribute
  valueIndex: number;
};

type QueueItem = {
  id: string;
  file: File;
  thumb: string;
  status: "staged" | "uploading" | "error";
  msg?: string;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function displayValue(v: AttrValue): string {
  if (v.kind === "boolean") return v.value ? "yes" : "no";
  return v.value;
}

function buildAltText(productName: string, filters: { name: string; value: string }[]): string {
  if (filters.length === 0) return productName;
  return `${productName} — ${filters.map((f) => `${f.name}: ${f.value}`).join(", ")}`;
}

function attrValueToFormPayload(v: AttrValue): {
  valueText?: string;
  valueNumeric?: string;
  valueBoolean?: boolean;
} {
  if (v.kind === "text") return { valueText: v.value };
  if (v.kind === "numeric") return { valueNumeric: v.value };
  return { valueBoolean: v.value };
}

async function readThumb(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function UploadDashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState<string>("");
  const [filters, setFilters] = useState<ProductFilter[]>([]);
  const [filterRows, setFilterRows] = useState<FilterRow[]>([]);

  const [role, setRole] = useState<ImageRole>("gallery");
  const [position, setPosition] = useState<number>(0);
  const [altText, setAltText] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiModel, setAiModel] = useState("");
  const [aiSeed, setAiSeed] = useState("");

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);

  // Load products on mount.
  useEffect(() => {
    fetch("/api/products")
      .then((r) => r.json())
      .then((rows: Product[]) => {
        setProducts(rows);
        if (rows[0]) setProductId(rows[0].id);
      })
      .catch((e) => console.error("failed to load products", e));
  }, []);

  // Load filter axes when product changes.
  useEffect(() => {
    if (!productId) return;
    setFilterRows([]);
    fetch(`/api/products/${productId}/filters`)
      .then((r) => r.json())
      .then(setFilters)
      .catch((e) => console.error("failed to load filters", e));
  }, [productId]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId],
  );

  const usedAttributes = useMemo(
    () => new Set(filterRows.map((r) => r.attributeName)),
    [filterRows],
  );

  const availableAttributes = useMemo(
    () => filters.filter((f) => !usedAttributes.has(f.attributeName)),
    [filters, usedAttributes],
  );

  // ---- Filter row handlers ----

  const addFilterRow = useCallback(() => {
    const next = availableAttributes[0];
    if (!next) return;
    setFilterRows((rows) => [...rows, { attributeName: next.attributeName, valueIndex: 0 }]);
  }, [availableAttributes]);

  const updateFilterAttribute = useCallback(
    (i: number, attributeName: string) => {
      setFilterRows((rows) => {
        const copy = [...rows];
        copy[i] = { attributeName, valueIndex: 0 };
        return copy;
      });
    },
    [],
  );

  const updateFilterValue = useCallback((i: number, valueIndex: number) => {
    setFilterRows((rows) => {
      const copy = [...rows];
      copy[i] = { ...copy[i], valueIndex };
      return copy;
    });
  }, []);

  const removeFilterRow = useCallback((i: number) => {
    setFilterRows((rows) => rows.filter((_, idx) => idx !== i));
  }, []);

  // ---- Upload pipeline ----

  const saveItem = useCallback(
    async (itemId: string) => {
      if (!selectedProduct) {
        setQueue((q) =>
          q.map((it) =>
            it.id === itemId ? { ...it, status: "error", msg: "no product selected" } : it,
          ),
        );
        return;
      }

      // Snapshot the current form state — even if the user starts editing for
      // the next image while this one is uploading, the in-flight save uses
      // the values that were on screen when they clicked Save.
      const item = queue.find((q) => q.id === itemId);
      if (!item) return;
      if (item.status === "uploading") return;

      let filtersPayload: Array<{ attributeName: string } & ReturnType<typeof attrValueToFormPayload>>;
      try {
        filtersPayload = filterRows.map((row) => {
          const def = filters.find((f) => f.attributeName === row.attributeName);
          const val = def?.values[row.valueIndex];
          if (!val) throw new Error(`filter ${row.attributeName} has no value`);
          return { attributeName: row.attributeName, ...attrValueToFormPayload(val) };
        });
      } catch (e) {
        setQueue((q) =>
          q.map((it) =>
            it.id === itemId ? { ...it, status: "error", msg: (e as Error).message } : it,
          ),
        );
        return;
      }

      const altSummary = filterRows.map((row) => {
        const def = filters.find((f) => f.attributeName === row.attributeName);
        const val = def?.values[row.valueIndex];
        return { name: row.attributeName, value: val ? displayValue(val) : "" };
      });
      const finalAlt = altText.trim() || buildAltText(selectedProduct.name, altSummary);

      const fd = new FormData();
      fd.append("productId", selectedProduct.id);
      fd.append("productSlug", selectedProduct.slug);
      fd.append("role", role);
      fd.append("position", String(position));
      fd.append("altText", finalAlt);
      if (aiPrompt) fd.append("aiPrompt", aiPrompt);
      if (aiModel) fd.append("aiModel", aiModel);
      if (aiSeed) fd.append("aiSeed", aiSeed);
      fd.append("filters", JSON.stringify(filtersPayload));
      fd.append("file", item.file, item.file.name);

      setQueue((q) =>
        q.map((it) => (it.id === itemId ? { ...it, status: "uploading", msg: undefined } : it)),
      );

      try {
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body?.error ?? `HTTP ${res.status}`);
        }
        // Success — drop this card from the staging area; keep the form.
        setQueue((q) => q.filter((it) => it.id !== itemId));
      } catch (e) {
        setQueue((q) =>
          q.map((it) =>
            it.id === itemId ? { ...it, status: "error", msg: (e as Error).message } : it,
          ),
        );
      }
    },
    [
      selectedProduct,
      queue,
      filterRows,
      filters,
      role,
      position,
      altText,
      aiPrompt,
      aiModel,
      aiSeed,
    ],
  );

  const removeItem = useCallback((itemId: string) => {
    setQueue((q) => q.filter((it) => it.id !== itemId));
  }, []);

  // ---- Drag & drop ----

  const onFiles = useCallback(async (files: FileList | File[]) => {
    const items: QueueItem[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;
      items.push({
        id: crypto.randomUUID(),
        file,
        thumb: await readThumb(file),
        status: "staged",
      });
    }
    if (items.length === 0) return;
    setQueue((q) => [...q, ...items]);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ---- Render ----

  return (
    <main>
      <h1>Upload product images</h1>
      <p className="lede">
        Pick a product, optionally narrow which variants the image applies to, then drop one or
        more image files.
      </p>

      <section className="card">
        <label className="field" htmlFor="product">Product</label>
        <select
          id="product"
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
        >
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </section>

      <section className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <strong>Variant filters</strong>
          <button
            type="button"
            className="btn ghost"
            onClick={addFilterRow}
            disabled={availableAttributes.length === 0}
          >
            + Add filter
          </button>
        </div>

        {filterRows.length === 0 ? (
          <p style={{ color: "var(--muted)", margin: 0 }}>
            No filters → image will apply to <strong>all variants</strong> of this product.
          </p>
        ) : (
          filterRows.map((row, i) => {
            const def = filters.find((f) => f.attributeName === row.attributeName);
            const attrOptions = filters.filter(
              (f) =>
                f.attributeName === row.attributeName || !usedAttributes.has(f.attributeName),
            );
            return (
              <div className="filter-row" key={i}>
                <div>
                  <label className="field">Attribute</label>
                  <select
                    value={row.attributeName}
                    onChange={(e) => updateFilterAttribute(i, e.target.value)}
                  >
                    {attrOptions.map((a) => (
                      <option key={a.attributeName} value={a.attributeName}>
                        {a.attributeName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field">Value</label>
                  <select
                    value={row.valueIndex}
                    onChange={(e) => updateFilterValue(i, Number(e.target.value))}
                  >
                    {def?.values.map((v, idx) => (
                      <option key={idx} value={idx}>
                        {displayValue(v)}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="btn icon"
                  onClick={() => removeFilterRow(i)}
                  aria-label="Remove filter"
                  title="Remove"
                >
                  ✕
                </button>
              </div>
            );
          })
        )}
      </section>

      <section className="card">
        <div className="row cols-2">
          <div>
            <label className="field" htmlFor="role">Role</label>
            <select id="role" value={role} onChange={(e) => setRole(e.target.value as ImageRole)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field" htmlFor="position">Position</label>
            <input
              id="position"
              type="number"
              value={position}
              onChange={(e) => setPosition(Number(e.target.value))}
            />
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <label className="field" htmlFor="alt">Alt text (optional — auto-filled if blank)</label>
          <input
            id="alt"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder={
              selectedProduct
                ? buildAltText(
                    selectedProduct.name,
                    filterRows.map((row) => {
                      const def = filters.find((f) => f.attributeName === row.attributeName);
                      const val = def?.values[row.valueIndex];
                      return { name: row.attributeName, value: val ? displayValue(val) : "" };
                    }),
                  )
                : ""
            }
          />
        </div>
      </section>

      <section className="card">
        <strong style={{ display: "block", marginBottom: 12 }}>AI provenance (optional)</strong>
        <div className="row cols-2">
          <div>
            <label className="field" htmlFor="ai-model">Model</label>
            <input
              id="ai-model"
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="imagen-4, dall-e-3, …"
            />
          </div>
          <div>
            <label className="field" htmlFor="ai-seed">Seed</label>
            <input id="ai-seed" value={aiSeed} onChange={(e) => setAiSeed(e.target.value)} />
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <label className="field" htmlFor="ai-prompt">Prompt</label>
          <textarea
            id="ai-prompt"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="Studio shot, soft north light, …"
          />
        </div>
      </section>

      <section className="card">
        <strong style={{ display: "block", marginBottom: 12 }}>Files</strong>
        <div
          className={`dropzone${dragging ? " dragging" : ""}`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            onFiles(e.dataTransfer.files);
          }}
        >
          {dragging ? "Drop to upload" : "Drag image files here, or click to pick"}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files) onFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {queue.length > 0 && (
          <div className="queue">
            <p className="hint">
              Set the form above, then <strong>Save</strong> each image with the
              current settings. Saving doesn&apos;t reset the form — the next image
              keeps the same configuration unless you change it.
            </p>
            {queue.map((it) => {
              const uploading = it.status === "uploading";
              return (
                <div className={`queue-item${it.status === "error" ? " errored" : ""}`} key={it.id}>
                  <div className="thumb" style={{ backgroundImage: `url(${it.thumb})` }} />
                  <div className="queue-meta">
                    <div className="name">{it.file.name}</div>
                    <div className="sub">
                      {(it.file.size / 1024).toFixed(1)} KB
                      {it.msg ? ` — ${it.msg}` : ""}
                    </div>
                  </div>
                  <div className="queue-actions">
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => saveItem(it.id)}
                      disabled={uploading || !selectedProduct}
                    >
                      {uploading ? "Saving…" : it.status === "error" ? "Retry" : "Save"}
                    </button>
                    <button
                      type="button"
                      className="btn icon"
                      onClick={() => removeItem(it.id)}
                      disabled={uploading}
                      aria-label="Remove from queue"
                      title="Remove from queue"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
