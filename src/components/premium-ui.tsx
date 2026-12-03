import { formatEuro } from "@/lib/format";
import type { Notice, NoticeLevel, PremiumServiceInfo } from "@/server/premium/logic";

const tone: Record<NoticeLevel, string> = {
  info: "border-sky-200 bg-sky-50 text-sky-900",
  warning: "border-amber-300 bg-amber-50 text-amber-900",
  danger: "border-rose-300 bg-rose-50 text-rose-900",
};

export function NoticeBox({ notice }: { notice: Notice }) {
  return (
    <div role={notice.level === "info" ? "status" : "alert"} data-notice={notice.id} className={`rounded-xl border px-3 py-2 text-sm ${tone[notice.level]}`}>
      <p className="font-semibold">{notice.title}</p>
      <p className="mt-0.5">{notice.text}</p>
    </div>
  );
}

export function NoticeList({ notices }: { notices: Notice[] }) {
  if (notices.length === 0) return null;
  return <div className="space-y-2">{notices.map((n) => <NoticeBox key={n.id} notice={n} />)}</div>;
}

/** „Leistungen und Preise“: Leistung, Umfang, Preis. Wird in Billing und im Generierungs-Dialog gezeigt. */
export function PriceTable({ services }: { services: PremiumServiceInfo[] }) {
  return (
    <div className="overflow-x-auto" data-testid="price-table">
      <table className="w-full min-w-[30rem] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2 pr-3 font-medium">Leistung</th>
            <th className="py-2 pr-3 font-medium">Umfang</th>
            <th className="py-2 pr-3 font-medium">Qualität / Modell</th>
            <th className="py-2 text-right font-medium">Preis</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {services.map((s) => (
            <tr key={s.id}>
              <td className="py-2 pr-3 font-medium">{s.label}</td>
              <td className="py-2 pr-3">{s.scope}</td>
              <td className="py-2 pr-3 text-slate-600">{s.quality} · {s.model}</td>
              <td className="py-2 text-right font-semibold whitespace-nowrap">{formatEuro(s.unitCents)}{s.kind === "image" ? " / Bild" : " / Video"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
