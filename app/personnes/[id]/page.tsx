import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/back-button";
import { PersonFilmography } from "@/components/person-filmography";
import { SpaceNav } from "@/components/space-nav";
import { loadProfile } from "@/lib/results";
import { getPerson, hasTmdbKey, personFilmography } from "@/lib/tmdb";
import type { MediaKind } from "@/lib/types";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const DEPARTMENT_LABELS: Record<string, string> = {
  Acting: "Acteur / Actrice",
  Directing: "Réalisation",
  Writing: "Scénario",
  Production: "Production",
  Creator: "Création",
  Sound: "Son",
  Camera: "Image",
  Editing: "Montage",
  Art: "Décors",
  Costume: "Costumes",
  "Visual Effects": "Effets visuels",
  Crew: "Équipe",
};

function parsePersonId(value: string): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

function parseKind(value: string | string[] | undefined): MediaKind {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "tv" || v === "series" ? "tv" : "film";
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const id = parsePersonId((await params).id);
  if (!id || !hasTmdbKey()) return { title: "Fiche personne" };
  const person = await getPerson(id).catch(() => null);
  return { title: person?.name ?? "Fiche personne" };
}

/** Fiche d'une personne : photo, nom, métier, filmographie dans l'espace en cours (films ou séries). Données TMDB. */
export default async function PersonPage({ params, searchParams }: PageProps) {
  const id = parsePersonId((await params).id);
  if (!id) notFound();
  const sp = await searchParams;
  const kind = parseKind(sp.type);
  const isFilm = kind === "film";
  const rawVus = Array.isArray(sp.vus) ? sp.vus[0] : sp.vus;
  const onlySeen = rawVus === "1";

  if (!hasTmdbKey()) {
    return (
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
        <div className="mb-6">
          <SpaceNav kind={kind} />
        </div>
        <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
          <BackButton fallbackHref={isFilm ? "/films" : "/series"} />
        </nav>
        <p className="mt-8 max-w-xl text-sm text-muted">
          Les fiches personnes ont besoin de la clé TMDB. Information indisponible pour le moment.
        </p>
      </main>
    );
  }

  const [person, credits, profile] = await Promise.all([
    getPerson(id).catch(() => null),
    personFilmography(id).catch(() => null),
    loadProfile(kind).catch(() => null),
  ]);
  if (!person) notFound();

  const department = person.department ? DEPARTMENT_LABELS[person.department] ?? person.department : null;
  const items = credits ? (isFilm ? credits.films : credits.series) : [];
  const seenIds = (profile?.entries ?? []).map((e) => e.tmdbId);
  const countLabel = credits
    ? isFilm
      ? `${items.length} film${items.length > 1 ? "s" : ""}`
      : `${items.length} série${items.length > 1 ? "s" : ""}`
    : "";

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="mb-6">
        <SpaceNav kind={kind} />
      </div>
      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <BackButton fallbackHref={isFilm ? "/films" : "/series"} />
      </nav>

      <header className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-end">
        <div className="aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-card border border-line bg-raised sm:w-40">
          {person.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={person.photo} alt={`Photo de ${person.name}`} className="h-full w-full object-cover" />
          ) : (
            <span
              aria-hidden="true"
              className="grid h-full w-full place-items-center font-display text-4xl uppercase text-faint"
            >
              {person.name.slice(0, 1).toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0">
          {department && <p className="label text-accent">{department}</p>}
          <h1 className="mt-2 font-display text-[clamp(2.25rem,6vw,3.75rem)] uppercase leading-[0.9] tracking-[-0.01em]">
            {person.name}
          </h1>
          {countLabel && <p className="mt-3 text-sm text-muted">{countLabel}</p>}
        </div>
      </header>

      <div className="mt-10">
        {!credits ? (
          <p className="max-w-xl text-sm text-muted">
            La filmographie ne répond pas pour le moment. Réessaie plus tard.
          </p>
        ) : (
          <PersonFilmography items={items} kind={kind} seenIds={seenIds} initialOnlySeen={onlySeen} />
        )}
      </div>
    </main>
  );
}
