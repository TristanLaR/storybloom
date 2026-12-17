"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthActions } from "@convex-dev/auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/wizard/planner/icons";
import { SocialButtons, Divider } from "./social-buttons";
import { accountError } from "./account-error";
import a from "./account.module.css";

export function SignupForm() {
  const router = useRouter();
  const signIn = useAuthActions()?.signIn;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  if (!signIn)
    return (
      <p className="notice notice-warning">
        Sign-up is unavailable right now. You can still start a book for free.
      </p>
    );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim(),
      email = String(form.get("email")).trim(),
      password = String(form.get("password"));
    const issues: Record<string, string> = {};
    if (!name) issues.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) issues.email = "Enter a valid email address.";
    if (password.length < 8) issues.password = "Use at least 8 characters.";
    if (password !== form.get("confirm")) issues.confirm = "The passwords don’t match.";
    setError("");
    setErrors(issues);
    if (Object.keys(issues).length) {
      const field = event.currentTarget.elements.namedItem(Object.keys(issues)[0]);
      if (field instanceof HTMLInputElement) field.focus();
      return;
    }
    setBusy(true);
    try {
      await signIn("password", { name, email, password, flow: "signUp" });
      router.push("/dashboard");
    } catch (error) {
      setError(
        accountError(error, "We couldn’t create your account. If you already have one, try signing in."),
      );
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
          name="name"
          label="Your name"
          autoComplete="name"
          required
          placeholder="Full name"
          error={errors.name}
        />
        <Input
          name="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          error={errors.email}
        />
        <Input
          name="password"
          label="Password"
          type="password"
          required
          showPasswordToggle
          autoComplete="new-password"
          placeholder="At least 8 characters"
          error={errors.password}
        />
        <Input
          name="confirm"
          label="Confirm password"
          type="password"
          required
          showPasswordToggle
          autoComplete="new-password"
          placeholder="Enter your password again"
          error={errors.confirm}
        />
        {error && <p role="alert">{error}</p>}
        <p className={a.terms}>
          By signing up, you agree to our <Link href="/terms">Terms of Service</Link> and{" "}
          <Link href="/privacy">Privacy Policy</Link>.
        </p>
        <Button type="submit" size="lg" isLoading={busy}>
          Create account <Icon name="next" />
        </Button>
      </form>
    </>
  );
}
