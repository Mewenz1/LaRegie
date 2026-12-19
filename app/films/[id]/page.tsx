import type { Metadata } from "next";
import { TitleDetail, titleMetadata } from "@/components/title-detail";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return titleMetadata("film", (await params).id);
}

export default async function FilmPage({ params }: PageProps) {
  return <TitleDetail kind="film" id={(await params).id} />;
}
