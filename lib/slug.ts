export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function genreSlug(name: string) {
  return slugify(name);
}

/** "Corée du Sud" -> "coree-du-sud", "États-Unis" -> "etats-unis" */
export function countrySlug(name: string) {
  return slugify(name);
}
