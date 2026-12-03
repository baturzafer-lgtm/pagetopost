import { MobileNav, Sidebar } from "@/components/app-nav";
import { store } from "@/lib/store";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { name } = store.getWorkspace();
  return (
    <div className="flex min-h-screen overflow-x-clip">
      <Sidebar workspaceName={name} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav workspaceName={name} />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">{children}</main>
      </div>
    </div>
  );
}
