import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AuthPage } from "#/components/auth/auth-page";
import { getCurrentUser } from "#/lib/auth/server";
import { buildTitle } from "#/lib/seo";

const searchSchema = z.object({
  mode: z.enum(["signin", "create"]).default("signin").catch("signin"),
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/sign-in")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: buildTitle("Sign In") },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  // Already-authed users get bounced to the redirect target (or home).
  // Done in beforeLoad so we never render the form to a signed-in user.
  beforeLoad: async ({ search }) => {
    const user = await getCurrentUser();
    if (user) {
      throw redirect({ to: search.redirect ?? "/" });
    }
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { mode, redirect: redirectTo } = Route.useSearch();
  return <AuthPage mode={mode} redirect={redirectTo} />;
}
