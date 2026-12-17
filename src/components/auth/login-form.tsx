"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuthActions } from "@convex-dev/auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/wizard/planner/icons";
import { SocialButtons, Divider } from "./social-buttons";
import { accountError } from "./account-error";

export function LoginForm() {
  const router = useRouter();
  const signIn = useAuthActions()?.signIn;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!signIn)
    return (
      <p className="notice notice-warning">
        Sign-in is unavailable right now. You can still start a book for free.
      </p>
    );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await signIn("password", {
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
        flow: "signIn",
      });
      router.push("/dashboard");
    } catch (error) {
      setError(accountError(error, "Check your email and password and try again."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <SocialButtons />
      <Divider />
      <form method="post" onSubmit={submit}>
        <Input
          label="Email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
        />
        <Input
          label="Password"
          name="password"
          type="password"
          required
          showPasswordToggle
          autoComplete="current-password"
          placeholder="Enter your password"
        />
        <details>
          <summary>Forgot your password?</summary>
          <p>
            For help getting back into your account,{" "}
            <a href="mailto:support@storybloom.com">contact support</a>. Please keep your password
            private.
          </p>
        </details>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" size="lg" isLoading={busy}>
          Sign in <Icon name="next" />
        </Button>
      </form>
    </>
  );
}
