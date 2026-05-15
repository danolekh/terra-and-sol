interface LoadingMoreIndicatorProps {
  label?: string;
}

export function LoadingMoreIndicator({
  label = "Loading more handcrafted pieces...",
}: LoadingMoreIndicatorProps) {
  return (
    <div className="flex items-center justify-center gap-3 py-16">
      <div className="size-3.5 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground" />
      <span className="text-sm text-foreground/40">{label}</span>
    </div>
  );
}
