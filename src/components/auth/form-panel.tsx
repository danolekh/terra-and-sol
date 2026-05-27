import * as React from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Field } from "./field";
import { Checkbox } from "./checkbox";
import { SubmitButton } from "./submit-button";
import { signInFn, signUpFn } from "#/lib/auth/server";
import { claimAnonymousFavorites } from "#/lib/favorites/store";

export type AuthMode = "signin" | "create";

export type FormCopy = {
  eyebrow: string;
  title: string;
  titleEm: string;
  dek: string;
  cta: string;
  altText: string;
  altLink: string;
  altMode: AuthMode;
};

export const COPY: Record<AuthMode, FormCopy> = {
  signin: {
    eyebrow: "Members",
    title: "Welcome back",
    titleEm: "back",
    dek: "Sign in to your account to track orders, save pieces to your atelier, and pick up where you left off.",
    cta: "Sign in",
    altText: "New to Azulejo?",
    altLink: "Create an account",
    altMode: "create",
  },
  create: {
    eyebrow: "New here",
    title: "Open an atelier",
    titleEm: "atelier",
    dek: "Your private corner of Azulejo — saved pieces, order history, and an invite to our seasonal workshop tours.",
    cta: "Create account",
    altText: "Already a member?",
    altLink: "Sign in instead",
    altMode: "signin",
  },
};

export function FormPanel({
  mode,
  redirect,
}: {
  mode: AuthMode;
  redirect?: string;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const copy = COPY[mode];

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(e.currentTarget);
    try {
      if (mode === "signin") {
        const result = await signInFn({
          data: {
            email: String(form.get("email") ?? ""),
            password: String(form.get("password") ?? ""),
          },
        });
        if (!result.ok) {
          setError(errorMessage(result.error));
          return;
        }
      } else {
        const result = await signUpFn({
          data: {
            email: String(form.get("email") ?? ""),
            password: String(form.get("password") ?? ""),
            firstName: String(form.get("firstName") ?? ""),
            lastName: String(form.get("lastName") ?? ""),
          },
        });
        if (!result.ok) {
          setError(errorMessage(result.error));
          return;
        }
      }
      // Migrate any anonymous favourites the visitor saved while
      // browsing, then pull fresh root-loader data (which now includes
      // the user + their full favourites set) and bounce to the redirect
      // target.
      await claimAnonymousFavorites();
      await router.invalidate();
      navigate({ to: redirect ?? "/" });
    } catch (err) {
      console.error("[auth] submit failed", err);
      setError(
        "We couldn't finish that just now — check the fields and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="flex items-center justify-center bg-cream-page px-20 py-16 max-md:px-6 max-md:py-10">
      <div className="w-full max-w-[460px]">
        {/* Eyebrow */}
        <div className="mb-6 inline-flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-terra">
          ◆ &nbsp;{copy.eyebrow}
        </div>

        {/* Title with italic emphasis word + terra full-stop */}
        <h1 className="mb-4 font-display text-[72px] leading-[0.95] tracking-[-0.025em] text-navy max-md:text-[56px]">
          {renderTitle(copy.title, copy.titleEm)}
          <span className="text-terra">.</span>
        </h1>

        {/* Dek */}
        <p className="mb-9 max-w-[420px] font-display text-[18px] italic leading-[1.5] text-ink-soft">
          {copy.dek}
        </p>

        <form
          onSubmit={onSubmit}
          className="flex flex-col gap-[22px]"
          noValidate
        >
          <Field
            label="Email"
            name="email"
            type="email"
            placeholder="you@home.example"
            autoComplete={mode === "signin" ? "email" : "email"}
            required
          />

          {mode === "create" && (
            <div className="grid grid-cols-2 gap-4">
              <Field
                label="First name"
                name="firstName"
                placeholder="Liv"
                autoComplete="given-name"
                required
              />
              <Field
                label="Last name"
                name="lastName"
                placeholder="Andersson"
                autoComplete="family-name"
                required
              />
            </div>
          )}

          <Field
            label="Password"
            name="password"
            type="password"
            placeholder={mode === "create" ? "At least 8 characters" : "••••••••"}
            autoComplete={
              mode === "create" ? "new-password" : "current-password"
            }
            required
            minLength={8}
            right={
              mode === "signin" ? (
                <button
                  type="button"
                  className="bg-transparent text-[11px] tracking-[0.04em] text-ink-soft underline underline-offset-[3px]"
                  // Forgot-password flow is deferred — keep the affordance
                  // visible so the layout matches the design.
                  onClick={() => {
                    setError(
                      "Password reset isn't available yet — please reach out to support.",
                    );
                  }}
                >
                  Forgot?
                </button>
              ) : undefined
            }
          />

          {mode === "create" ? (
            <Checkbox
              defaultChecked
              label="Notify me when something rare lands in the studio."
            />
          ) : (
            <Checkbox label="Keep me signed in on this device" />
          )}

          {error && (
            <div
              role="alert"
              className="border border-line border-l-[3px] border-l-terra bg-paper px-4 py-3.5 text-[13px] leading-relaxed text-ink-soft"
            >
              {error}
            </div>
          )}

          <SubmitButton pending={pending}>{copy.cta}</SubmitButton>
        </form>

        {/* Alt link */}
        <div className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-[13px] text-ink-soft">
          <span>{copy.altText}</span>
          <Link
            to="/sign-in"
            search={{ mode: copy.altMode, redirect }}
            className="inline-flex items-center gap-2 border-b border-navy pb-[3px] text-[11px] font-bold uppercase tracking-[0.16em] text-navy"
          >
            {copy.altLink}
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        </div>

        {mode === "create" && (
          <p className="mt-6 text-[11px] leading-relaxed text-ink-soft">
            By creating an account you agree to our{" "}
            <Link
              to="/terms"
              className="text-navy underline underline-offset-[3px]"
            >
              Terms
            </Link>{" "}
            and{" "}
            <Link
              to="/privacy"
              className="text-navy underline underline-offset-[3px]"
            >
              Privacy Policy
            </Link>
            . We will never sell your email, period.
          </p>
        )}
      </div>
    </section>
  );
}

function errorMessage(code: "invalid_credentials" | "email_taken"): string {
  switch (code) {
    case "invalid_credentials":
      return "That email and password don't match anything we have on file.";
    case "email_taken":
      return "An account with that email already exists. Try signing in instead.";
  }
}

// Render the title with the specified word rendered in italic terra. Case-
// insensitive match on the literal substring — works for "back" inside
// "Welcome back" and "atelier" inside "Open an atelier".
function renderTitle(title: string, emWord: string): React.ReactNode {
  if (!emWord) return title;
  const idx = title.toLowerCase().indexOf(emWord.toLowerCase());
  if (idx < 0) return title;
  return (
    <>
      {title.slice(0, idx)}
      <em className="font-normal italic text-terra">
        {title.slice(idx, idx + emWord.length)}
      </em>
      {title.slice(idx + emWord.length)}
    </>
  );
}
