import { CoverPanel, type CoverCopy } from "./cover-panel";
import { FormPanel, type AuthMode } from "./form-panel";

const COVER_COPY: Record<AuthMode, CoverCopy> = {
  signin: {
    coverTag: "STILL LIFE · CERAMICS ON LINEN",
    quote:
      "“A place is best known by sitting on the floor of someone's workshop, and not saying much for an hour.”",
    quoteAttr: "Liv & Tomás, founders",
  },
  create: {
    coverTag: "STUDIO · MARIA AT THE WHEEL",
    quote:
      "“The clay knows what it wants to be. I just keep my hands steady and listen.”",
    quoteAttr: "Maria Ferreira · Loulé, Portugal",
  },
};

export function AuthPage({
  mode,
  redirect,
}: {
  mode: AuthMode;
  redirect?: string;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-cream-page">
      <main className="grid flex-1 grid-cols-[1.05fr_1fr] max-md:grid-cols-1">
        <CoverPanel copy={COVER_COPY[mode]} />
        <FormPanel mode={mode} redirect={redirect} />
      </main>
    </div>
  );
}
