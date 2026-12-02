import { OwnerAgenda } from "@/components/admin/owner-agenda";

export const metadata = { title: "Minha agenda" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string; d?: string; f?: string }> }) {
  return <OwnerAgenda sp={await searchParams} base="/comercial/minha" />;
}
