import { COUNTRY_FR } from "@/lib/countries";

const CODE_BY_NAME = new Map(Object.entries(COUNTRY_FR).map(([code, name]) => [name, code]));

/** Drapeau minuscule, purement décoratif. */
export function CountryFlag({ name }: { name: string }) {
  const code = CODE_BY_NAME.get(name) ?? (COUNTRY_FR[name.toUpperCase()] ? name.toUpperCase() : undefined);
  if (!code) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/w20/${code.toLowerCase()}.png`}
      alt=""
      aria-hidden="true"
      width={15}
      height={11}
      loading="lazy"
      className="country-flag"
    />
  );
}
