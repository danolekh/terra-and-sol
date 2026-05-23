// Static markdown pages bundled at build time. The glob runs once during
// Vite's build (or dev server boot), inlining every file under
// /content/pages/*.md as a string into the SSR bundle. Cloudflare Workers
// see the parsed result as in-memory data — no fs reads at request time.

const RAW = import.meta.glob("/content/pages/*.md", {
  query: "?raw",
  eager: true,
  import: "default",
}) as Record<string, string>;

export type StaticPage = {
  slug: string;
  title: string;
  eyebrow?: string;
  description?: string;
  updatedAt?: string;
  body: string;
};

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const match = raw.match(FRONTMATTER_RE);
  if (!match) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    if (key) meta[key] = value;
  }
  return { meta, body: match[2] };
}

function slugFromPath(path: string): string {
  const name = path.split("/").pop() ?? "";
  return name.replace(/\.md$/i, "");
}

const PAGES: Record<string, StaticPage> = Object.fromEntries(
  Object.entries(RAW).map(([path, raw]) => {
    const slug = slugFromPath(path);
    const { meta, body } = parseFrontmatter(raw);
    return [
      slug,
      {
        slug,
        title: meta.title ?? slug,
        eyebrow: meta.eyebrow || undefined,
        description: meta.description || undefined,
        updatedAt: meta.updatedAt || undefined,
        body,
      },
    ];
  }),
);

export function getStaticPage(slug: string): StaticPage | null {
  return PAGES[slug] ?? null;
}

export function listStaticPageSlugs(): string[] {
  return Object.keys(PAGES);
}
