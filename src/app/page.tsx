import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

async function RootRedirect() {
  const user = await getSessionUser();
  if (user) {
    return redirect("/dashboard");
  }
  return redirect("/login");
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#090b10] text-slate-400 text-sm">
          Loading DevSync...
        </div>
      }
    >
      <RootRedirect />
    </Suspense>
  );
}
