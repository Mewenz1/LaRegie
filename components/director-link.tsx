"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

/** Identifiants déjà trouvés pour un nom de personne, pour ne pas refaire la requête. */
const ids = new Map<string, number | null>();
const pending = new Map<string, Promise<number | null>>();

function lookup(name: string): Promise<number | null> {
  const known = ids.get(name);
  if (known !== undefined) return Promise.resolve(known);
  const inFlight = pending.get(name);
  if (inFlight) return inFlight;
  const req = fetch(`/api/person-id?name=${encodeURIComponent(name)}`)
    .then((res) => (res.ok ? res.json() : null))
    .then((json: { id?: number | null } | null) => {
      const id = typeof json?.id === "number" ? json.id : null;
      ids.set(name, id);
      return id;
    })
    .catch(() => null)
    .finally(() => {
      pending.delete(name);
    });
  pending.set(name, req);
  return req;
}

/**
 * Nom d'un réalisateur ou d'un créateur, cliquable vers sa fiche personne.
 * Avec `id`, le lien est immédiat ; sans `id`, l'identifiant est cherché par le nom.
 */
export function DirectorLink({
  name,
  id,
  className = "",
  children,
}: {
  name: string;
  id?: number | null;
  className?: string;
  children?: ReactNode;
}) {
  const [personId, setPersonId] = useState<number | null>(id ?? null);

  useEffect(() => {
    if (id != null) {
      setPersonId(id);
      return;
    }
    setPersonId(ids.get(name) ?? null);
    let alive = true;
    void lookup(name).then((found) => {
      if (alive) setPersonId(found);
    });
    return () => {
      alive = false;
    };
  }, [name, id]);

  const linkClass = `underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-accent hover:decoration-solid ${className}`;
  const content = children ?? name;

  if (personId == null) return <span className={className}>{content}</span>;
  return (
    <Link href={`/personnes/${personId}`} aria-label={`Voir la fiche de ${name}`} className={linkClass}>
      {content}
    </Link>
  );
}
