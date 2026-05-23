type Props = {
  title: string;
  desc: string;
  checked: boolean;
  pending?: boolean;
  onChange: (next: boolean) => void;
};

// iOS-style switch matching the design (44×24 pill, 18px thumb,
// translates left:3 → 23 on toggle).
export function Toggle({ title, desc, checked, pending, onChange }: Props) {
  return (
    <label className="grid grid-cols-[1fr_auto] items-center gap-5 border-t border-line py-3.5 cursor-pointer first:border-t-0">
      <div>
        <div className="font-display text-[18px] text-navy">{title}</div>
        <div className="mt-0.5 text-[12px] text-ink-soft">{desc}</div>
      </div>
      <div
        role="switch"
        aria-checked={checked}
        onClick={(e) => {
          e.preventDefault();
          if (!pending) onChange(!checked);
        }}
        className="relative h-6 w-11 rounded-full transition-colors"
        style={{
          background: checked ? "var(--color-terra)" : "rgba(20,54,91,0.18)",
          opacity: pending ? 0.6 : 1,
        }}
      >
        <span
          aria-hidden
          className="absolute top-[3px] size-[18px] rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-[left] bg-[#FFF7E8]"
          style={{ left: checked ? "23px" : "3px" }}
        />
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={() => {}}
        className="hidden"
        readOnly
      />
    </label>
  );
}
