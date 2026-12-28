import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AccountSettingsForm } from "@/components/account-settings";
import { BadgeSettings } from "@/components/badge-settings";
import { PlatformSettings } from "@/components/platform-settings";
import { BackdropPicker, FavouritesEditor } from "@/components/profile-controls";
import { getAccountRewards } from "@/lib/account-badges";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/owner";
import { getPrefs, platformOptionsAll } from "@/lib/prefs";
import { parseFavourites, parseList } from "@/lib/profile";
import { loadProfile } from "@/lib/results";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Modifier mon profil" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

const SECTIONS = [
  { id: "compte", label: "Compte" },
  { id: "recompenses", label: "Récompenses" },
  { id: "profil-public", label: "Profil public" },
  { id: "plateformes", label: "Plateformes" },
] as const;

/** Carte de section commune : numéro, libellé, titre et description. */
function SettingsSection({
  id,
  index,
  label,
  title,
  description,
  accent,
  children,
}: {
  id: string;
  index: number;
  label: string;
  title: string;
  description?: string;
  accent: "film" | "tv";
  children: ReactNode;
}) {
  const titleId = `${id}-titre`;
  return (
    <section
      id={id}
      className="card-surface relative scroll-mt-6 overflow-hidden p-5 sm:p-6"
      aria-labelledby={titleId}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[2px] ${
          accent === "tv"
            ? "bg-gradient-to-r from-accent-2 via-accent to-transparent"
            : "bg-gradient-to-r from-accent via-accent-2 to-transparent"
        }`}
      />
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-inset font-display text-sm text-muted"
        >
          {index}
        </span>
        <div className="min-w-0">
          <p className={`label ${accent === "tv" ? "text-accent-2" : "text-accent"}`}>{label}</p>
          <h2 id={titleId} className="mt-1 font-display text-2xl uppercase leading-none sm:text-[1.75rem]">
            {title}
          </h2>
          {description && (
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">{description}</p>
          )}
        </div>
      </div>
      <div className="mt-4 sm:pl-10">{children}</div>
    </section>
  );
}

/** Sous-partie dans une carte (ex. image de fond, favoris, liste). */
function SubBlock({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-line-soft pt-5 first:border-t-0 first:pt-0 [&+&]:mt-5">
      <h3 className="font-display text-lg uppercase leading-none text-fg">{title}</h3>
      <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted">{description}</p>
      <div className="mt-3">{children}</div>
    </div>
  );
}

export default async function ModifierProfilPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" || rawType === "series" ? "tv" : "film";

  const viewer = await getViewer();
  if (!viewer || viewer.kind !== "account" || !viewer.accountId) redirect("/compte");
  const accountId = viewer.accountId;

  const [account, prefs, platformList, rewards] = await Promise.all([
    db.account.findUnique({
      where: { id: accountId },
      select: {
        displayName: true,
        email: true,
        filmFavourites: true,
        tvFavourites: true,
        filmBackdrop: true,
        tvBackdrop: true,
        filmList: true,
        tvList: true,
      },
    }),
    getPrefs(viewer.ownerId),
    platformOptionsAll(),
    getAccountRewards(accountId, viewer.ownerId),
  ]);
  const profile = await loadProfile(kind, prefs);
  const isFilm = kind === "film";
  const accent = isFilm ? "film" : "tv";
  const favourites = parseFavourites(isFilm ? account?.filmFavourites : account?.tvFavourites);
  const recoList = parseList(isFilm ? account?.filmList : account?.tvList);
  const backdrop = (isFilm ? account?.filmBackdrop : account?.tvBackdrop) ?? null;
  const pseudo = account?.displayName?.trim() ?? "";
  const email = account?.email ?? viewer.email ?? "";
  const spaceRewards = rewards[kind];
  const backHref = isFilm ? "/profil" : "/profil?type=tv";
  const noun = isFilm ? "films" : "séries";
  const suggestions = (profile?.entries ?? [])
    .filter((e) => e.rating != null)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title, "fr"))
    .slice(0, 12)
    .map((e) => ({
      tmdbId: e.tmdbId,
      title: e.title,
      year: e.year,
      poster: e.poster,
      rating: e.rating,
    }));

  return (
    <main className="mx-auto max-w-5xl px-5 pb-24 pt-10">
      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href={backHref} className="transition-colors duration-200 hover:text-accent">
          ← Mon profil
        </Link>
      </nav>

      <header className="mt-6">
        <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
          {isFilm ? "Espace films" : "Espace séries"}
        </p>
        <h1 className="mt-2 break-words font-display text-[clamp(2.25rem,9vw,4.5rem)] uppercase leading-[0.9] tracking-[-0.015em]">
          Modifier mon profil
        </h1>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/profil/modifier" className={`chip px-3 py-1.5 text-xs ${isFilm ? "chip-active" : ""}`}>
            Espace films
          </Link>
          <Link
            href="/profil/modifier?type=tv"
            className={`chip px-3 py-1.5 text-xs ${!isFilm ? "chip-active" : ""}`}
          >
            Espace séries
          </Link>
        </div>
        <nav aria-label="Sections du profil" className="mt-4 flex flex-wrap gap-2">
          {SECTIONS.map((s, i) => (
            <a key={s.id} href={`#${s.id}`} className="chip px-3 py-1.5 text-xs">
              <span className="mr-1 tabular-nums text-faint">{i + 1}.</span>
              {s.label}
            </a>
          ))}
        </nav>
      </header>

      <div className="mt-8 space-y-6">
        <SettingsSection
          id="compte"
          index={1}
          label="Compte"
          title="Pseudo, e-mail et mot de passe"
          description="Ton pseudo s'affiche dans l'en-tête et sur ton profil."
          accent={accent}
        >
          <AccountSettingsForm initialName={pseudo} initialEmail={email} />
        </SettingsSection>

        <SettingsSection
          id="recompenses"
          index={2}
          label="Récompenses"
          title="Titre et badge affichés"
          description={`Choisis le titre affiché à côté de ton pseudo et le badge mis en avant sur ton profil pour l'espace ${noun}. Les collections films et séries sont séparées.`}
          accent={accent}
        >
          <BadgeSettings
            key={`badges-${kind}`}
            kind={kind}
            titles={spaceRewards.titles}
            badges={spaceRewards.badges}
            initialTitle={spaceRewards.title?.id ?? ""}
            initialBadge={spaceRewards.badge?.id ?? ""}
          />
        </SettingsSection>

        <SettingsSection
          id="profil-public"
          index={3}
          label="Profil public"
          title={isFilm ? "Apparence et sélection de films" : "Apparence et sélection de séries"}
          description={`Personnalise le haut de ton profil et les ${noun} mis en avant.`}
          accent={accent}
        >
          <SubBlock
            title="Image de fond"
            description={`Choisis une image ${isFilm ? "de film" : "de série"} pour le haut du profil. Elle s'affiche en plein cadre sur 760 px de haut sur ordinateur.`}
          >
            <BackdropPicker key={`fond-${kind}`} kind={kind} current={backdrop} favourites={favourites} />
          </SubBlock>
          <SubBlock
            title={isFilm ? "Films préférés" : "Séries préférées"}
            description={`Choisis jusqu'à 3 ${noun} parmi tes titres notés ou par recherche. Ils s'affichent en bas de l'image de fond de ton profil, alignés avec ton pseudo.`}
          >
            <FavouritesEditor key={`favoris-${kind}`} kind={kind} initial={favourites} suggestions={suggestions} />
          </SubBlock>
          <SubBlock
            title="Ma liste de recommandations"
            description={`Jusqu'à 10 ${noun} affichés sous l'image de fond de ton profil.`}
          >
            <FavouritesEditor
              key={`liste-${kind}`}
              kind={kind}
              initial={recoList}
              suggestions={suggestions}
              max={10}
              action="list"
            />
          </SubBlock>
        </SettingsSection>

        <SettingsSection
          id="plateformes"
          index={4}
          label="Recommandations"
          title="Mes plateformes"
          description="Coche les plateformes que tu utilises. Elles servent au choix « Mes plateformes » sur tes recommandations de films et de séries."
          accent={accent}
        >
          <PlatformSettings options={platformList} initial={prefs.platforms} />
        </SettingsSection>
      </div>
    </main>
  );
}
