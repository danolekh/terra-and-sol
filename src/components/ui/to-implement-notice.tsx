import { cn } from "#/lib/utils";

export function ToImplementNotice({
  title = "To implement",
  children,
  className,
}: {
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[2px] border border-dashed border-line bg-paper px-8 py-10",
        className,
      )}
    >
      <div className="eyebrow mb-3">{title}</div>
      <p className="text-sm leading-relaxed text-ink-soft max-w-prose">
        {children ??
          "This page is a static placeholder. A dynamic loader and schema will be wired in a follow-up pass."}
      </p>
    </div>
  );
}
