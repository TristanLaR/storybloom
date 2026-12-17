import { LoginForm } from "@/components/auth/login-form";
import { Account } from "@/components/auth/account";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in | StoryBloom" };

export default function LoginPage() {
  return (
    <Account>
      <LoginForm />
    </Account>
  );
}
