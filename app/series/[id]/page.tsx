import type { Metadata } from "next";
import { TitleDetail, titleMetadata } from "@/components/title-detail";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return titleMetadata("tv", (await params).id);
}

export default async function SeriePage({ params }: PageProps) {
  return <TitleDetail kind="tv" id={(await params).id} />;
}
