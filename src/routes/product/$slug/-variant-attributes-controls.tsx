import { Button } from "#/components/ui/button";
import type { VariantAttribute } from "#/db/schema"
import { cn } from "#/lib/utils";

export const SELECTABLE_ATTRIBUTES = ['color', 'size'] as const
export type SelectableAttribute = (typeof SELECTABLE_ATTRIBUTES)[number]

type OptionState = 'available' | 'cross-compatible'
type Option = { value: string; state: OptionState }

export function VariantAttributesControls({
    value,
    onChange,
    onHoverValue,
    attributeName,
    options,
}: {
    value: string,
    onChange: (value: string) => void,
    onHoverValue?: (value: string) => void,
    attributeName: VariantAttribute["attributeName"],
    options: Option[]
}) {

    if (attributeName === 'color') {
        return <VariantColorSwatch
            options={options}
            selected={value}
            onSelect={onChange}
            onHover={onHoverValue} />
    }

    if (attributeName === 'size') {
        return <SizePicker
            options={options}
            selected={value}
            onSelect={onChange}
            onHover={onHoverValue} />
    }

    return null
}

const colorMaps = [
    { label: 'Natural Clay', swatchClass: 'bg-amber-200' },
    { label: 'Sun-Baked', swatchClass: 'bg-orange-600' },
    { label: 'Smoke-Fired', swatchClass: 'bg-zinc-600' },
    { label: 'Charcoal Speckle', swatchClass: 'bg-stone-800' },
    { label: 'Olive Branch', swatchClass: 'bg-lime-800' },
    { label: 'Indigo Bloom', swatchClass: 'bg-blue-800' },
    { label: 'Driftwood', swatchClass: 'bg-stone-400' },
    { label: 'Saffron Vine', swatchClass: 'bg-yellow-500' },
    { label: 'Sea Foam', swatchClass: 'bg-teal-200' }
];

function VariantColorSwatch({
    options,
    selected,
    onSelect,
    onHover,
}: {
    options: Option[]
    selected: string,
    onSelect: (id: string) => void
    onHover?: (id: string) => void
}) {
    return <div>
        <div className="flex items-baseline justify-between">
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
                Color
            </span>
            <span className="text-xs text-foreground/70">{selected}</span>
        </div>
        <div className="mt-3 flex items-center gap-3">
            {options.map((option) => {
                const c = colorMaps.find((cm) => cm.label === option.value)!;
                const isCross = option.state === 'cross-compatible';
                const isSelected = selected === c.label;

                return <button
                    key={c.label}
                    type="button"
                    onClick={() => onSelect(c.label)}
                    onPointerEnter={onHover ? () => onHover(c.label) : undefined}
                    onFocus={onHover ? () => onHover(c.label) : undefined}
                    aria-label={c.label}
                    aria-pressed={isSelected}
                    title={isCross ? `${c.label} — switches size to match` : c.label}
                    className={cn(
                        'relative size-7 overflow-hidden rounded-full transition-all',
                        c.swatchClass,
                        isSelected
                            ? 'ring-2 ring-foreground ring-offset-2'
                            : 'hover:scale-105',
                        isCross && 'opacity-40',
                    )}
                >
                    {isCross && (
                        <span
                            aria-hidden
                            className="pointer-events-none absolute inset-x-[-20%] top-1/2 h-px -translate-y-1/2 rotate-45 bg-foreground/70"
                        />
                    )}
                </button>
            }
            )}
        </div>
    </div>
}

function SizePicker({
    selected,
    onSelect,
    onHover,
    options
}: {
    selected: string,
    onSelect: (id: string) => void
    onHover?: (id: string) => void
    options: Option[]
}) {
    return (
        <div>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
                Size
            </span>
            <div className="mt-3 flex items-center gap-2">
                {options.map((option) => {
                    const isSelected = selected === option.value;
                    const isCross = option.state === 'cross-compatible' && !isSelected;

                    return (
                        <Button
                            key={option.value}
                            variant={isSelected ? 'primary' : 'default'}
                            size="lg"
                            className={cn('px-6', isCross && 'text-muted-foreground line-through')}
                            onClick={() => onSelect(option.value)}
                            onPointerEnter={onHover ? () => onHover(option.value) : undefined}
                            onFocus={onHover ? () => onHover(option.value) : undefined}
                            title={isCross ? `${option.value} — switches color to match` : option.value}
                        >
                            {option.value}
                        </Button>
                    )
                })}
            </div>
        </div>
    )
}
