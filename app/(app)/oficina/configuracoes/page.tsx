import { WorkshopForm } from "@/components/workshop/workshop-form";
import { AddMemberForm, LeaveWorkshop, RemoveMemberButton } from "@/components/workshop/team";
import { getDictionary } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/format";
import { createClient, getProfile } from "@/lib/supabase/server";
import { getMyWorkshop } from "@/lib/workshop";

export default async function WorkshopSettings() {
  const [{ t }, mine, profile] = await Promise.all([getDictionary(), getMyWorkshop(), getProfile()]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const isOwner = mine!.role === "owner";
  const supabase = await createClient();
  const [{ data: team }, { data: plan }] = await Promise.all([
    supabase.rpc("workshop_team"),
    isOwner && profile ? supabase.from("plans").select("max_team_members").eq("id", profile.plan_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const members = (team ?? []) as { user_id: string; email: string; full_name: string | null; role: "owner" | "staff" }[];
  const maxTeam = (plan as { max_team_members: number | null } | null)?.max_team_members ?? 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section className="rounded-xl border border-mist-200 bg-white p-5 sm:p-6">
        <h1 className="mb-5 font-semibold">{w.settings.data}</h1>
        <WorkshopForm t={w} workshop={ws} submit={t.app.common.save} disabled={!isOwner} />
      </section>

      <section className="space-y-5 rounded-xl border border-mist-200 bg-white p-5 sm:p-6">
        <div>
          <h2 className="font-semibold">{w.settings.team}</h2>
          {isOwner && <p className="mt-1 text-sm text-graphite-600">{fmt(w.settings.teamLimit, { n: maxTeam })}</p>}
        </div>
        <ul className="divide-y divide-mist-200 rounded-lg border border-mist-200">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{m.full_name || m.email}</span>
                <span className="block truncate text-graphite-500">{m.full_name ? `${m.email} · ` : ""}{m.role === "owner" ? w.settings.owner : w.settings.staff}</span>
              </span>
              {isOwner && m.role === "staff" && <RemoveMemberButton userId={m.user_id} label={w.settings.remove} />}
            </li>
          ))}
        </ul>
        {isOwner && mine!.canWrite && (
          <>
            <p className="text-xs text-graphite-500">{w.settings.teamHint}</p>
            <AddMemberForm t={w} />
          </>
        )}
        {!isOwner && <LeaveWorkshop label={w.settings.leave} confirm={w.settings.leaveConfirm} cancel={t.app.common.cancel} />}
      </section>
    </div>
  );
}
