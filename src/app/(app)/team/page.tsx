import type { Metadata } from "next";
import { headers } from "next/headers";
import { changeRoleAction, removeMemberAction, revokeInviteAction } from "@/app/actions/team";
import { InviteForm } from "@/components/invite-form";
import { Badge, Card, PageHeader, inputCls } from "@/components/ui";
import { formatDate, roleLabel } from "@/lib/format";
import { assignableRoles, canManageMember, canManageTeam } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";
import { listMembers, listPendingInvites } from "@/server/workspaces";

export const metadata: Metadata = { title: "Team & Admins" };

const smallBtn = "inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const { user, workspace, role } = await requireWorkspace();
  const { fehler } = await searchParams;
  const members = listMembers(workspace.id);
  const manage = canManageTeam(role);
  const invites = manage ? listPendingInvites(workspace.id) : [];
  const roles = assignableRoles(role).map((r) => ({ value: r, label: roleLabel[r] }));
  const h = await headers();
  const origin = process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  return (
    <>
      <PageHeader title="Team & Admins" description="Inhaber:in, Admins und Redaktion verwalten. Einladungen laufen über einen persönlichen Link (7 Tage gültig)." />
      {fehler && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{fehler}</p>}
      {manage ? (
        <Card title="Person einladen" className="mb-4"><InviteForm roles={roles} /></Card>
      ) : (
        <p className="mb-4 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600">Nur Inhaber:in und Admins können das Team verwalten.</p>
      )}
      <Card title={`Mitglieder (${members.length})`}>
        <ul className="divide-y divide-slate-100">
          {members.map((m) => {
            const editable = canManageMember(role, m.role, m.userId === user.id);
            return (
              <li key={m.id} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-medium">{m.name}{m.userId === user.id && <span className="text-slate-500"> (du)</span>}</p>
                  <p className="truncate text-slate-500">{m.email}</p>
                </div>
                {editable ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <form key={m.role} action={changeRoleAction.bind(null, m.id)} className="flex items-center gap-2">
                      <select name="role" aria-label={`Rolle von ${m.name}`} defaultValue={m.role} className={`${inputCls} min-h-9 w-36`}>
                        {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                      </select>
                      <button type="submit" className={smallBtn}>Speichern</button>
                    </form>
                    <form action={removeMemberAction.bind(null, m.id)}>
                      <button type="submit" className={`${smallBtn} text-rose-700`}>Entfernen</button>
                    </form>
                  </div>
                ) : (
                  <Badge tone="brand">{roleLabel[m.role]}</Badge>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      {manage && (
        <Card title={`Offene Einladungen (${invites.length})`} className="mt-4">
          {invites.length === 0 ? (
            <p className="text-sm text-slate-500">Keine offenen Einladungen.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {invites.map((i) => (
                <li key={i.id} className="space-y-2 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{i.email}</span>
                    <span className="flex items-center gap-2"><Badge tone="amber">{roleLabel[i.role]}</Badge><span className="text-xs text-slate-500">gültig bis {formatDate(i.expiresAt)}</span></span>
                  </div>
                  <div className="flex gap-2">
                    <input readOnly aria-label={`Einladungslink für ${i.email}`} value={`${origin}/einladung/${i.token}`} className={`${inputCls} min-h-9 font-mono text-xs`} />
                    <form action={revokeInviteAction.bind(null, i.id)}><button type="submit" className={smallBtn}>Widerrufen</button></form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
