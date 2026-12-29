import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventDetail } from "@/components/EventDetail";
import { loadData } from "@/lib/data.server";

type Props = { params: Promise<{ id: string }> };
const find = async (p: Props["params"]) => { const { id } = await p; return loadData().events.find((e) => e.id === id); };

export const dynamicParams = false;
export const generateStaticParams = () => loadData().events.map((e) => ({ id: e.id }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await find(params);
  return { title: e?.title, description: e?.description };
}

export default async function Page({ params }: Props) {
  const event = await find(params);
  if (!event) notFound();
  return <EventDetail event={event} />;
}
