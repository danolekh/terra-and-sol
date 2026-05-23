import { ArrowRight } from "lucide-react";
import { FormField } from "./form-field";
import { StepCard } from "./step-card";
import {
  detectBrand,
  formatCardNumber,
  formatCvc,
  formatExp,
  isCardNumberValid,
  isExpValid,
  type CardBrand,
} from "./input-formatters";
import { cn } from "#/lib/utils";

export type CardForm = {
  number: string;
  name: string;
  exp: string;
  cvc: string;
};

export const EMPTY_CARD: CardForm = {
  number: "",
  name: "",
  exp: "",
  cvc: "",
};

type Props = {
  active: boolean;
  reachable: boolean;
  showDemoBanner: boolean;
  card: CardForm;
  onCard: (next: CardForm) => void;
  onContinue: () => void;
  onEdit: () => void;
};

export function PaymentStep({
  active,
  reachable,
  showDemoBanner,
  card,
  onCard,
  onContinue,
  onEdit,
}: Props) {
  const digits = card.number.replace(/\D/g, "");
  const brand = detectBrand(digits);
  const last4 = digits.slice(-4);
  const summary = last4
    ? `Card ending ${last4} · expires ${card.exp || "—"}`
    : "";

  const updateField = (k: keyof CardForm) => (v: string) =>
    onCard({ ...card, [k]: v });

  // Errors surface only once the field is "full enough" to judge — we don't
  // want red borders flashing on every keystroke while the user types.
  const cardComplete = digits.length >= 13;
  const cardError =
    cardComplete && !isCardNumberValid(card.number) ? "Invalid card number" : undefined;
  const expDigits = card.exp.replace(/\D/g, "");
  const expError =
    expDigits.length === 4 && !isExpValid(card.exp) ? "Expired or invalid" : undefined;
  const cvcLen = brand === "amex" ? 4 : 3;

  return (
    <StepCard
      num="03"
      title="Payment"
      mode={active ? "active" : reachable ? "complete" : "locked"}
      summary={summary}
      onEdit={onEdit}
    >
      {showDemoBanner && (
        <div className="mb-7 flex items-start gap-3.5 border-l-[3px] border-l-gold bg-cream-warm p-4">
          <span className="text-[18px] text-gold" aria-hidden>◆</span>
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-navy">
              Demo mode
            </span>
            <span className="font-display text-[15px] italic leading-snug text-ink-soft">
              No card will be charged. This is a stand-in for the Polar.sh checkout in production.
              You can type anything in the fields below.
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-5">
        <FormField
          label="Card number"
          value={card.number}
          onChange={updateField("number")}
          autoComplete="cc-number"
          placeholder="4242 4242 4242 4242"
          mono
          big
          right={<CardBrands active={brand} />}
          format={formatCardNumber}
          inputMode="numeric"
          maxLength={brand === "amex" ? 17 : 23}
          error={cardError}
        />
        <FormField
          label="Name on card"
          value={card.name}
          onChange={updateField("name")}
          autoComplete="cc-name"
        />
        <div className="grid grid-cols-2 gap-5">
          <FormField
            label="Expires"
            value={card.exp}
            onChange={updateField("exp")}
            autoComplete="cc-exp"
            placeholder="MM / YY"
            mono
            format={formatExp}
            inputMode="numeric"
            maxLength={7}
            error={expError}
          />
          <FormField
            label="Security code"
            value={card.cvc}
            onChange={updateField("cvc")}
            autoComplete="cc-csc"
            placeholder={brand === "amex" ? "4 digits" : "CVC"}
            mono
            inputMode="numeric"
            format={(v) => formatCvc(v, brand)}
            maxLength={cvcLen}
          />
        </div>
      </div>

      <div className="mt-9 flex items-center justify-between max-md:flex-col-reverse max-md:items-stretch max-md:gap-4">
        <span className="text-[12px] text-ink-soft">
          You won&apos;t be charged until you place the order.
        </span>
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex items-center gap-3 border-0 bg-navy px-8 py-4 font-display text-[13px] font-bold uppercase tracking-[0.16em] text-cream hover:bg-terra transition-colors cursor-pointer"
        >
          Review your order
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </StepCard>
  );
}

const BRAND_LABELS: Record<Exclude<CardBrand, "unknown">, string> = {
  visa: "VISA",
  mastercard: "MC",
  amex: "AMEX",
  discover: "DISC",
};

function CardBrands({ active }: { active: CardBrand }) {
  return (
    <span className="flex gap-1.5">
      {(["visa", "mastercard", "amex"] as const).map((b) => (
        <span
          key={b}
          className={cn(
            "border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.06em] transition-colors",
            active === b
              ? "border-navy bg-navy text-cream"
              : "border-line text-ink-soft",
          )}
        >
          {BRAND_LABELS[b]}
        </span>
      ))}
    </span>
  );
}
