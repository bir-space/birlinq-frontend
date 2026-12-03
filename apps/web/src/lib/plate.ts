import { LIMITS } from "@birlinq/api";

/**
 * Kazakhstan licence plates (FE-020).
 *
 * A plate is stored the way it is printed: latin letters and digits, no
 * separators. The 2012 standard has two layouts, both ending in a two-digit
 * region code:
 *
 *   123 ABC 02   private owner — 3 digits, 3 letters, region
 *   123 AB 02    legal entity  — 3 digits, 2 letters, region
 *
 * The backend accepts any string up to LIMITS.licensePlate characters and
 * does not check the layout, so neither does this module refuse anything:
 * cars on foreign or pre-2012 plates are common in Kazakhstan, and an owner
 * must be able to save the plate that is actually on the car. Recognising the
 * layout only drives a non-blocking hint and the spaced display form.
 */

/**
 * Cyrillic letters that look like the latin ones used on plates. On a Russian
 * or Kazakh keyboard layout an owner types these without noticing, and
 * dropping them would silently turn `123АВС02` into `12302`. Kazakh `Ү` and
 * `І` are included for the same reason. Anything else non-latin is dropped.
 */
const CYRILLIC_LOOKALIKES: Readonly<Record<string, string>> = {
  А: "A",
  В: "B",
  Е: "E",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  У: "Y",
  Х: "X",
  Ү: "Y",
  І: "I",
};

/**
 * Region codes 01–20: the seventeen original regions and cities of
 * republican significance (01 Astana … 17 Shymkent) and the three regions
 * created in 2022 (18 Abai, 19 Zhetysu, 20 Ulytau).
 */
const MAX_REGION = 20;

const KZ_PLATE = /^(\d{3})([A-Z]{2,3})(\d{2})$/;

/**
 * Normalise on every keystroke, so the field never holds something other
 * than the canonical stored form and the owner sees it while typing.
 */
export function normalizePlate(value: string): string {
  return value
    .toUpperCase()
    .replace(/[Ѐ-ӿ]/g, (ch) => CYRILLIC_LOOKALIKES[ch] ?? "")
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, LIMITS.licensePlate);
}

export type KzPlate = {
  digits: string;
  letters: string;
  region: string;
  kind: "private" | "legal";
};

/** The parts of a 2012-standard plate, or null for any other layout. */
export function parseKzPlate(value: string): KzPlate | null {
  const match = KZ_PLATE.exec(normalizePlate(value));
  if (!match) return null;
  const [, digits, letters, region] = match as unknown as [string, string, string, string];
  const code = Number(region);
  if (code < 1 || code > MAX_REGION) return null;
  return {
    digits,
    letters,
    region,
    kind: letters.length === 3 ? "private" : "legal",
  };
}

export function isKzPlate(value: string): boolean {
  return parseKzPlate(value) !== null;
}

/**
 * `123ABC02` → `123 ABC 02`, as printed. Any other layout is shown exactly as
 * stored — a foreign plate is not ours to reformat.
 */
export function formatPlate(value: string): string {
  const plate = parseKzPlate(value);
  return plate ? `${plate.digits} ${plate.letters} ${plate.region}` : value;
}
