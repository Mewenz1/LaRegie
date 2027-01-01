function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase();
}

/** Photo ronde d'une personne (réalisateur, créateur, acteur), ou initiales si aucune photo. */
export function PersonAvatar({
  name,
  photo,
  className = "h-11 w-11",
}: {
  name: string;
  photo: string | null;
  className?: string;
}) {
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-raised shadow-[0_0_0_2px_color-mix(in_srgb,var(--color-accent)_25%,transparent)] ${className}`}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-110"
        />
      ) : (
        <span aria-hidden="true" className="font-display text-[13px] uppercase leading-none text-faint">
          {initialsOf(name)}
        </span>
      )}
    </span>
  );
}
