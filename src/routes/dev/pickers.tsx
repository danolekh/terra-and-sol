import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { resolvePicker } from "#/components/pdp/pickers/registry";
import type {
  OptionState,
  Picker,
} from "#/components/pdp/pickers/types";

// Dev-only preview of the picker registry. Lets you eyeball each renderer
// against hand-crafted fixtures without spinning up the seeded DB or
// pretending to ingest images. Hidden in production builds.
export const Route = createFileRoute("/dev/pickers")({
  component: PickersPreview,
});

const SWATCH_WITH_IMAGES: Picker = {
  attributeName: "color",
  displayLabel: "Color",
  rendererKey: "swatch",
  displayOrder: 100,
  options: [
    {
      value: "Indigo Bloom",
      label: "Indigo Bloom",
      swatch: null,
      dominantColorHex: "#2C3E7B",
    },
    {
      value: "Saffron Vine",
      label: "Saffron Vine",
      swatch: null,
      dominantColorHex: "#E2A03B",
    },
    {
      value: "Charcoal Speckle",
      label: "Charcoal Speckle",
      swatch: null,
      dominantColorHex: "#2E2E2E",
    },
    {
      value: "Sea Foam",
      label: "Sea Foam",
      swatch: null,
      dominantColorHex: "#A8D5C8",
    },
  ],
};

const SWATCH_NO_HEX: Picker = {
  attributeName: "color",
  displayLabel: "Color (no swatch image or hex yet)",
  rendererKey: "swatch",
  displayOrder: 100,
  options: [
    { value: "Natural Clay", label: "Natural Clay", swatch: null, dominantColorHex: null },
    { value: "Smoke-Fired", label: "Smoke-Fired", swatch: null, dominantColorHex: null },
  ],
};

const PILL_SIZES: Picker = {
  attributeName: "size",
  displayLabel: "Size",
  rendererKey: "pill",
  displayOrder: 110,
  options: [
    { value: "Small", label: "Small", swatch: null, dominantColorHex: null },
    { value: "Medium", label: "Medium", swatch: null, dominantColorHex: null },
    { value: "Large", label: "Large", swatch: null, dominantColorHex: null },
  ],
};

const UNKNOWN_RENDERER: Picker = {
  ...PILL_SIZES,
  rendererKey: "totally-made-up-key",
  displayLabel: "Unknown renderer (falls back to pill)",
};

function PickerCase({
  title,
  picker,
  initial,
  crossCompatible = [],
}: {
  title: string;
  picker: Picker;
  initial: string;
  crossCompatible?: string[];
}) {
  const [selected, setSelected] = React.useState(initial);
  const states: Record<string, OptionState> = React.useMemo(() => {
    const out: Record<string, OptionState> = {};
    for (const o of picker.options) {
      out[o.value] = crossCompatible.includes(o.value)
        ? "cross-compatible"
        : "available";
    }
    return out;
  }, [picker, crossCompatible]);

  const Component = resolvePicker(picker.rendererKey);

  return (
    <section className="space-y-3 rounded-xl border border-border bg-white p-6">
      <h2 className="font-cormorant text-2xl">{title}</h2>
      <p className="text-xs uppercase tracking-widest text-muted-foreground">
        rendererKey: <code>{picker.rendererKey}</code>
      </p>
      <Component
        picker={picker}
        selected={selected}
        states={states}
        onChange={setSelected}
      />
      <p className="text-xs text-foreground/60">selected: {selected}</p>
    </section>
  );
}

function PickersPreview() {
  if (!import.meta.env.DEV) return null;

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-12">
      <header className="space-y-2">
        <h1 className="font-cormorant text-4xl">Picker registry preview</h1>
        <p className="text-sm text-muted-foreground">
          Dev-only fixtures for each entry in
          <code className="mx-1">src/components/pdp/pickers/registry.ts</code>.
          Add a new case here whenever you add a new renderer.
        </p>
      </header>

      <PickerCase
        title="Swatch — hex fallback (no image bytes)"
        picker={SWATCH_WITH_IMAGES}
        initial="Saffron Vine"
        crossCompatible={["Charcoal Speckle"]}
      />

      <PickerCase
        title="Swatch — missing image AND hex (worst case)"
        picker={SWATCH_NO_HEX}
        initial="Natural Clay"
      />

      <PickerCase
        title="Pill — sizes"
        picker={PILL_SIZES}
        initial="Medium"
        crossCompatible={["Large"]}
      />

      <PickerCase
        title="Unknown rendererKey → falls back to pill"
        picker={UNKNOWN_RENDERER}
        initial="Medium"
      />
    </main>
  );
}
