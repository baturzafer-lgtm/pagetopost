import { MobileNav, Sidebar } from "@/components/app-nav";
import Link from "next/link";
import { getAccess } from "@/server/billing/subscription";
import { requireWorkspace } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { workspace, user } = await requireWorkspace();
  const access = getAccess(workspace.id);
  return (
    <div className="flex min-h-screen overflow-x-clip">
      <Sidebar workspaceName={workspace.name} userName={user.name} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav workspaceName={workspace.name} />
        {(access.level === "readonly" || access.warning) && (
          <div role={access.level === "readonly" ? "alert" : "status"} className={`px-4 py-2.5 text-center text-sm ${access.level === "readonly" ? "bg-rose-600 text-white" : "bg-amber-100 text-amber-900"}`}>
            {access.level === "readonly" ? `${access.message} ` : `${access.warning} `}
            <Link href="/billing" className="font-semibold underline">Abo &amp; Billing</Link>
          </div>
        )}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">{children}</main>
      </div>
    </div>
  );
}
