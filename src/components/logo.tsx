import Link from "next/link";

export function Logo({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className}`}>
      <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-accent text-sm font-bold text-white">
        P
      </span>
      <span>
        Page<span className="text-brand-600">To</span>Post
      </span>
    </Link>
  );
}
