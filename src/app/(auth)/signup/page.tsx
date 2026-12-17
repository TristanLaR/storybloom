import { SignupForm } from "@/components/auth/signup-form";
import { Account } from "@/components/auth/account";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create an account | StoryBloom" };

export default function SignupPage() {
  return (
    <Account signup>
      <SignupForm />
    </Account>
  );
}
