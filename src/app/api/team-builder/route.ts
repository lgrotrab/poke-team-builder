import { NextRequest, NextResponse } from "next/server";
import { generateStrategicTeam, type LockedSlotRequest } from "@/services/team-builder-service";
import type { GenerationId } from "@/types/pokemon";
import type { TeamBuilderOptions } from "@/types/team-builder";

const SLUG_PATTERN = /^[a-z0-9-]+$/;

interface TeamBuilderPostPayload {
  options?: {
    mode?: unknown;
    generation?: unknown;
    onlyNewInGeneration?: unknown;
    includeSpecial?: unknown;
    limitOneStarter?: unknown;
    fixedStarterSlug?: unknown;
  };
  lockedSlots?: unknown;
  variationSeed?: unknown;
}

function parseGeneration(value: unknown): GenerationId {
  const num = Number(value);
  if (Number.isInteger(num) && num >= 1 && num <= 9) {
    return num as GenerationId;
  }
  return 9;
}

function parseSlug(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized.length > 64 || !SLUG_PATTERN.test(normalized)) {
    return null;
  }
  return normalized;
}

function parseLockedSlots(value: unknown): LockedSlotRequest[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const parsed: LockedSlotRequest[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as Record<string, unknown>;
    const slotIndex = Number(record.slotIndex);
    const slug = parseSlug(record.slug);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= 6 || !slug) {
      continue;
    }

    const recommendationSlugs = Array.isArray(record.recommendationSlugs)
      ? record.recommendationSlugs
          .map((rec) => parseSlug(rec))
          .filter((rec): rec is string => rec !== null)
          .slice(0, 3)
      : undefined;

    const selectedIndex =
      typeof record.selectedIndex === "number" &&
      Number.isInteger(record.selectedIndex) &&
      record.selectedIndex >= 0 &&
      record.selectedIndex < 3
        ? record.selectedIndex
        : 0;

    parsed.push({
      slotIndex,
      slug,
      recommendationSlugs,
      selectedIndex,
    });
  }

  return parsed;
}

export async function POST(request: NextRequest) {
  let body: TeamBuilderPostPayload;
  try {
    body = (await request.json()) as TeamBuilderPostPayload;
  } catch {
    return NextResponse.json({ error: "Corpo da requisição JSON inválido." }, { status: 400 });
  }

  const options: TeamBuilderOptions = {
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
