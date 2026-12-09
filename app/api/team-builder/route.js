import { NextResponse } from "next/server";
import { generateStrategicTeam } from "@/lib/team-builder-service";

const SLUG_PATTERN = /^[a-z0-9-]+$/;

function parseGeneration(value) {
  const num = Number(value);
  return Number.isInteger(num) && num >= 1 && num <= 9 ? num : 9;
}

function parseSlug(value) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized.length > 64 || !SLUG_PATTERN.test(normalized)) {
    return null;
  }
  return normalized;
}

// Limpa e valida a lista de slots travados recebida do navegador antes de recalcular o time
function parseLockedSlots(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const parsed = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const slotIndex = Number(item.slotIndex);
    const slug = parseSlug(item.slug);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= 6 || !slug) {
      continue;
    }

    const recommendationSlugs = Array.isArray(item.recommendationSlugs)
      ? item.recommendationSlugs
          .map((rec) => parseSlug(rec))
          .filter(Boolean)
          .slice(0, 3)
      : undefined;

    const selectedIndex =
      typeof item.selectedIndex === "number" &&
      Number.isInteger(item.selectedIndex) &&
      item.selectedIndex >= 0 &&
      item.selectedIndex < 3
        ? item.selectedIndex
        : 0;

    parsed.push({
      slotIndex,
      slug,
      recommendationSlugs,
      selectedIndex,
      isManual: Boolean(item.isManual),
    });
  }

  return parsed;
}

// Endpoint que recebe as preferências do usuário e devolve um time de 6 Pokémon (otimizado ou aleatório)
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição JSON inválido." }, { status: 400 });
  }

  const options = {
    mode: body.options?.mode === "random" ? "random" : "optimized",
    generation: parseGeneration(body.options?.generation),
    onlyNewInGeneration: Boolean(body.options?.onlyNewInGeneration),
    includeSpecial: Boolean(body.options?.includeSpecial),
    limitOneStarter: body.options?.limitOneStarter !== false,
    fixedStarterSlug: parseSlug(body.options?.fixedStarterSlug),
  };

  const lockedSlots = parseLockedSlots(body.lockedSlots);
  const rawSeed = Number(body.variationSeed ?? 0);
  const variationSeed =
    Number.isFinite(rawSeed) && rawSeed >= 0 ? Math.floor(rawSeed) % 100_000 : 0;

  try {
    const result = await generateStrategicTeam({
      options,
      lockedSlots,
      variationSeed,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Não foi possível gerar o time neste momento. Tente novamente.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
