import { GENERATION_BY_ID, isStarterFinalPokemon } from "@/lib/generations";
import {
  POKEMON_TYPES,
  analyzeTeam,
  getAttackerProfile,
  getDefensiveMultiplier,
  getStabSuperEffectiveTargets,
} from "@/lib/type-chart";

// Ordem fixa dos 6 papéis no modo otimizado: trio base (Água, Fogo, Planta) + 3 de cobertura
export const TEAM_SLOT_ROLES = ["water", "fire", "grass", "coverage", "coverage", "coverage"];

export const RECOMMENDATIONS_PER_SLOT = 3;

// Converte o inicial escolhido (forma básica ou final) para a evolução final e o slot certo
export function resolveFixedStarter(generation, fixedStarterSlug) {
  if (!fixedStarterSlug) {
    return null;
  }

  const normalized = fixedStarterSlug.trim().toLowerCase();
  const genMeta = GENERATION_BY_ID.get(generation);
  if (!genMeta) {
    return null;
  }

  if (
    normalized === genMeta.starterBaseSlugs.water ||
    normalized === genMeta.starterFinalSlugs.water
  ) {
    return { finalSlug: genMeta.starterFinalSlugs.water, role: "water", slotIndex: 0 };
  }
  if (
    normalized === genMeta.starterBaseSlugs.fire ||
    normalized === genMeta.starterFinalSlugs.fire
  ) {
    return { finalSlug: genMeta.starterFinalSlugs.fire, role: "fire", slotIndex: 1 };
  }
  if (
    normalized === genMeta.starterBaseSlugs.grass ||
    normalized === genMeta.starterFinalSlugs.grass
  ) {
    return { finalSlug: genMeta.starterFinalSlugs.grass, role: "grass", slotIndex: 2 };
  }

  return null;
}

// Gera uma pequena variação previsível para desempatar escolhas quando o usuário pede "Nova Variação"
function deterministicJitter(slug, seed) {
  if (seed <= 0) {
    return 0;
  }
  let hash = seed * 2654435761;
  for (let i = 0; i < slug.length; i += 1) {
    hash = Math.imul(hash ^ slug.charCodeAt(i), 16777619);
  }
  const normalized = ((hash >>> 0) % 1000) / 1000;
  return normalized * 8;
}

// Dá uma nota estratégica para um candidato considerando o time atual:
// 1) cobre fraquezas abertas e evita acumular fraquezas repetidas;
// 2) aumenta a variedade de tipos no ataque;
// 3) valoriza status totais (BST) mais altos;
// 4) equilibra atacantes físicos e especiais.
export function scoreCandidateForTeam(candidate, currentTeam, role, variationSeed = 0) {
  let score = 0;

  // 1. Análise defensiva contra cada um dos 18 tipos
  for (const attackingType of POKEMON_TYPES) {
    let weakCount = 0;
    let resistCount = 0;
    let immuneCount = 0;

    for (const member of currentTeam) {
      const m = getDefensiveMultiplier(attackingType, member.types);
      if (m === 0) {
        immuneCount += 1;
      } else if (m < 1) {
        resistCount += 1;
      } else if (m > 1) {
        weakCount += 1;
      }
    }

    const candidateMult = getDefensiveMultiplier(attackingType, candidate.types);
    const isUncoveredWeakness = weakCount > 0 && resistCount + immuneCount === 0;
    const isHeavyWeakness = weakCount >= 2 && resistCount + immuneCount < weakCount;

    // Premia fortemente quem resiste ou é imune às fraquezas mais urgentes do time
    if (isUncoveredWeakness || isHeavyWeakness) {
      const urgencyMultiplier = isUncoveredWeakness ? 1.2 : 1;
      if (candidateMult === 0) {
        score += 15 * urgencyMultiplier;
      } else if (candidateMult <= 0.25) {
        score += 12 * urgencyMultiplier;
      } else if (candidateMult <= 0.5) {
        score += 10 * urgencyMultiplier;
      }
    } else if (resistCount + immuneCount === 0) {
      if (candidateMult === 0) {
        score += 4.5;
      } else if (candidateMult < 1) {
        score += 2.5;
      }
    }

    // Desconta pontos se o candidato piorar uma fraqueza que o time já tem
    if (candidateMult >= 4) {
      score -= weakCount > 0 ? 18 : 8;
    } else if (candidateMult > 1) {
      if (weakCount >= 2) {
        score -= 12;
      } else if (weakCount === 1 && resistCount + immuneCount === 0) {
        score -= 6.5;
      } else {
        score -= 1.5;
      }
    }
  }

  // 2. Cobertura ofensiva e diversidade de tipagens
  const existingOffensiveTargets = new Set();
  const existingTeamTypes = new Set();

  for (const member of currentTeam) {
    for (const type of member.types) {
      existingTeamTypes.add(type);
    }
    for (const target of getStabSuperEffectiveTargets(member.types)) {
      existingOffensiveTargets.add(target);
    }
  }

  let newOffensiveCount = 0;
  for (const target of getStabSuperEffectiveTargets(candidate.types)) {
    if (!existingOffensiveTargets.has(target)) {
      newOffensiveCount += 1;
    }
  }
  score += Math.min(newOffensiveCount * 4.2, 24);

  // Evita repetir os mesmos tipos em vários membros do time
  let overlappingTypes = 0;
  for (const type of candidate.types) {
    if (existingTeamTypes.has(type)) {
      overlappingTypes += 1;
    }
  }
  if (role === "coverage") {
    score -= overlappingTypes * 5.5;
  } else if (overlappingTypes > 0) {
    score -= overlappingTypes * 3;
  }

  if (candidate.types.length === 2) {
    score += 3.5;
  }

  // 3. Força geral medida pela soma dos status base (BST)
  score += ((candidate.bst - 360) / 240) * 28;

  // 4. Equilíbrio entre atacantes físicos e especiais
  let physicalCount = 0;
  let specialCount = 0;
  for (const member of currentTeam) {
    const profile = getAttackerProfile(member);
    if (profile === "physical") {
      physicalCount += 1;
    } else if (profile === "special") {
      specialCount += 1;
    }
  }

  const candidateProfile = getAttackerProfile(candidate);
  if (physicalCount > specialCount) {
    if (candidateProfile === "special") {
      score += 11;
    } else if (candidateProfile === "mixed") {
      score += 4;
    } else {
      score -= 4.5;
    }
  } else if (specialCount > physicalCount) {
    if (candidateProfile === "physical") {
      score += 11;
    } else if (candidateProfile === "mixed") {
      score += 4;
    } else {
      score -= 4.5;
    }
  } else if (candidateProfile === "mixed") {
    score += 3;
  }

  const peakOffense = Math.max(candidate.stats.attack, candidate.stats.specialAttack);
  if (peakOffense >= 110) {
    score += 4;
  } else if (peakOffense >= 95) {
    score += 2;
  }

  return score + deterministicJitter(candidate.slug, variationSeed);
}

function matchesSlotRole(pokemon, role) {
  if (role === "coverage" || role === "random") {
    return true;
  }
  return pokemon.types.includes(role);
}

// Embaralha uma lista inteira de forma justa para que todos os itens tenham a mesma chance
function shuffleWithRng(items, rng) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

// Monta 6 slots de forma totalmente aleatória (sem exigir Água/Fogo/Planta),
// mantendo travas, inicial fixo opcional, limite de 1 inicial e 3 opções por slot.
function buildRandomTeam(input) {
  const { candidates, options, lockedSlots = [], rng = Math.random } = input;

  const candidateBySlug = new Map();
  for (const candidate of candidates) {
    if (!candidateBySlug.has(candidate.slug)) {
      candidateBySlug.set(candidate.slug, candidate);
    }
  }
  const shuffledPool = shuffleWithRng(Array.from(candidateBySlug.values()), rng);

  const slotStates = Array.from({ length: 6 }, () => null);
  const usedPrimarySpeciesIds = new Set();
  let starterUsedInPrimary = false;

  // Passo 1: mantém exatamente como estão os slots travados pelo usuário
  for (const locked of lockedSlots) {
    if (locked.slotIndex < 0 || locked.slotIndex >= 6) {
      continue;
    }
    const recommendations =
      locked.recommendations && locked.recommendations.length > 0
        ? locked.recommendations
        : [locked.pokemon];
    const safeSelectedIndex =
      locked.selectedIndex !== undefined &&
      locked.selectedIndex >= 0 &&
      locked.selectedIndex < recommendations.length
        ? locked.selectedIndex
        : 0;

    const activeLocked = recommendations[safeSelectedIndex];
    slotStates[locked.slotIndex] = {
      slotIndex: locked.slotIndex,
      role: "random",
      locked: true,
      isManual: Boolean(locked.isManual),
      selectedIndex: safeSelectedIndex,
      recommendations,
    };
    usedPrimarySpeciesIds.add(activeLocked.nationalDexNumber);
    if (isStarterFinalPokemon(activeLocked)) {
      starterUsedInPrimary = true;
    }
  }

  // Passo 2: se o usuário fixou um inicial e o limite de iniciais permitir, coloca-o no primeiro slot livre
  const fixedStarter = resolveFixedStarter(options.generation, options.fixedStarterSlug);
  if (fixedStarter && !(options.limitOneStarter && starterUsedInPrimary)) {
    const starterPokemon = candidateBySlug.get(fixedStarter.finalSlug);
    const targetSlotIndex = slotStates.findIndex((slot) => slot === null);
    if (
      starterPokemon &&
      targetSlotIndex !== -1 &&
      !usedPrimarySpeciesIds.has(starterPokemon.nationalDexNumber)
    ) {
      slotStates[targetSlotIndex] = {
        slotIndex: targetSlotIndex,
        role: fixedStarter.role,
        locked: false,
        selectedIndex: 0,
        recommendations: [starterPokemon],
      };
      usedPrimarySpeciesIds.add(starterPokemon.nationalDexNumber);
      if (isStarterFinalPokemon(starterPokemon)) {
        starterUsedInPrimary = true;
      }
    }
  }

  // Passo 3: sorteia o titular aleatório de cada slot ainda vazio sem repetir espécies
  for (let slotIndex = 0; slotIndex < 6; slotIndex += 1) {
    if (slotStates[slotIndex] !== null) {
      continue;
    }

    const disallowStarter = options.limitOneStarter && starterUsedInPrimary;
    let picked =
      shuffledPool.find(
        (candidate) =>
          !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
          !(disallowStarter && isStarterFinalPokemon(candidate)),
      ) ?? null;

    // Caso extremo: se o filtro deixar apenas iniciais disponíveis, libera para não deixar slot vazio
    if (!picked) {
      picked =
        shuffledPool.find((candidate) => !usedPrimarySpeciesIds.has(candidate.nationalDexNumber)) ??
        null;
    }

    if (!picked) {
      slotStates[slotIndex] = {
        slotIndex,
        role: "random",
        locked: false,
        selectedIndex: 0,
        recommendations: [],
      };
      continue;
    }

    slotStates[slotIndex] = {
      slotIndex,
      role: "random",
      locked: false,
      selectedIndex: 0,
      recommendations: [picked],
    };
    usedPrimarySpeciesIds.add(picked.nationalDexNumber);
    if (isStarterFinalPokemon(picked)) {
      starterUsedInPrimary = true;
    }
  }

  // Passo 4: sorteia mais 2 opções alternativas clicáveis para cada slot destravado
  const usedAlternativeSlugs = new Set();
  for (const slot of slotStates) {
    const active = slot?.recommendations[slot.selectedIndex];
    if (active) {
      usedAlternativeSlugs.add(active.slug);
    }
  }

  const finalSlots = slotStates.map((slot, slotIndex) => {
    if (!slot) {
      return {
        slotIndex,
        role: "random",
        locked: false,
        selectedIndex: 0,
        recommendations: [],
      };
    }

    if (slot.locked || slot.recommendations.length === 0) {
      return slot;
    }

    const primaryPick = slot.recommendations[0];
    const recommendations = [primaryPick];
    const slotSpeciesSet = new Set([primaryPick.nationalDexNumber]);

    // Se outro slot já tem um inicial, evita sugerir iniciais nas opções extras deste slot
    const otherHasStarter = slotStates.some((otherSlot, idx) => {
      if (idx === slotIndex || !otherSlot) {
        return false;
      }
      const otherMember = otherSlot.recommendations[otherSlot.selectedIndex];
      return otherMember ? isStarterFinalPokemon(otherMember) : false;
    });
    const disallowStarterAlt = options.limitOneStarter && otherHasStarter;

    const strictAlts = shuffledPool.filter(
      (candidate) =>
        candidate.slug !== primaryPick.slug &&
        !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
        !(disallowStarterAlt && isStarterFinalPokemon(candidate)),
    );
    const baseAlts =
      strictAlts.length >= RECOMMENDATIONS_PER_SLOT - 1
        ? strictAlts
        : shuffledPool.filter(
            (candidate) =>
              candidate.slug !== primaryPick.slug &&
              !usedPrimarySpeciesIds.has(candidate.nationalDexNumber),
          );
    const altCandidates = shuffleWithRng(baseAlts, rng);

    const prioritized = [
      ...altCandidates.filter((c) => !usedAlternativeSlugs.has(c.slug)),
      ...altCandidates.filter((c) => usedAlternativeSlugs.has(c.slug)),
    ];

    for (const candidate of prioritized) {
      if (recommendations.length >= RECOMMENDATIONS_PER_SLOT) {
        break;
      }
      if (slotSpeciesSet.has(candidate.nationalDexNumber)) {
        continue;
      }
      recommendations.push(candidate);
      slotSpeciesSet.add(candidate.nationalDexNumber);
      usedAlternativeSlugs.add(candidate.slug);
    }

    return {
      ...slot,
      recommendations,
    };
  });

  const activeTeam = finalSlots
    .map((slot) => slot.recommendations[slot.selectedIndex])
    .filter(Boolean);

  return {
    slots: finalSlots,
    analysis: analyzeTeam(activeTeam),
  };
}

// Função principal do Team Builder: decide entre o modo aleatório ou o modo otimizado
export function buildStrategicTeam(input) {
  if (input.options.mode === "random") {
    return buildRandomTeam(input);
  }

  const { candidates, options, lockedSlots = [], variationSeed = 0 } = input;

  const candidateBySlug = new Map();
  for (const candidate of candidates) {
    if (!candidateBySlug.has(candidate.slug)) {
      candidateBySlug.set(candidate.slug, candidate);
    }
  }
  const uniqueCandidates = Array.from(candidateBySlug.values());

  const slotStates = Array.from({ length: 6 }, () => null);
  const usedPrimarySpeciesIds = new Set();
  let starterUsedInPrimary = false;

  // Passo 1: aplica primeiro todos os slots que o usuário travou
  for (const locked of lockedSlots) {
    if (locked.slotIndex < 0 || locked.slotIndex >= 6) {
      continue;
    }
    const role = TEAM_SLOT_ROLES[locked.slotIndex];
    const recommendations =
      locked.recommendations && locked.recommendations.length > 0
        ? locked.recommendations
        : [locked.pokemon];
    const safeSelectedIndex =
      locked.selectedIndex !== undefined &&
      locked.selectedIndex >= 0 &&
      locked.selectedIndex < recommendations.length
        ? locked.selectedIndex
        : 0;

    const activeLocked = recommendations[safeSelectedIndex];
    slotStates[locked.slotIndex] = {
      slotIndex: locked.slotIndex,
      role,
      locked: true,
      isManual: Boolean(locked.isManual),
      selectedIndex: safeSelectedIndex,
      recommendations,
    };
    usedPrimarySpeciesIds.add(activeLocked.nationalDexNumber);
    if (isStarterFinalPokemon(activeLocked)) {
      starterUsedInPrimary = true;
    }
  }

  const getCurrentPrimaryTeam = () => {
    const team = [];
    for (const slot of slotStates) {
      if (slot && slot.recommendations[slot.selectedIndex]) {
        team.push(slot.recommendations[slot.selectedIndex]);
      }
    }
    return team;
  };

  // Passo 2: fixa o inicial escolhido no seu slot correspondente (Água, Fogo ou Planta)
  const fixedStarter = resolveFixedStarter(options.generation, options.fixedStarterSlug);
  const pinnedPrimarySlugBySlot = new Map();

  if (
    fixedStarter &&
    slotStates[fixedStarter.slotIndex] === null &&
    !(options.limitOneStarter && starterUsedInPrimary)
  ) {
    const starterPokemon = candidateBySlug.get(fixedStarter.finalSlug);
    if (starterPokemon && !usedPrimarySpeciesIds.has(starterPokemon.nationalDexNumber)) {
      slotStates[fixedStarter.slotIndex] = {
        slotIndex: fixedStarter.slotIndex,
        role: fixedStarter.role,
        locked: false,
        selectedIndex: 0,
        recommendations: [starterPokemon],
      };
      usedPrimarySpeciesIds.add(starterPokemon.nationalDexNumber);
      pinnedPrimarySlugBySlot.set(fixedStarter.slotIndex, starterPokemon.slug);
      if (isStarterFinalPokemon(starterPokemon)) {
        starterUsedInPrimary = true;
      }
    }
  }

  // Passo 3: escolhe o melhor titular para cada slot livre em sequência (Água, Fogo, Planta, 3 Cobertura)
  for (let slotIndex = 0; slotIndex < 6; slotIndex += 1) {
    if (slotStates[slotIndex] !== null) {
      continue;
    }

    const role = TEAM_SLOT_ROLES[slotIndex];
    const currentTeam = getCurrentPrimaryTeam();
    const disallowStarter = options.limitOneStarter && starterUsedInPrimary;

    // Tenta respeitar tipo do slot + limite de inicial; relaxa apenas se o filtro deixar opções insuficientes
    const roleMatchesStrict = uniqueCandidates.filter(
      (candidate) =>
        !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
        matchesSlotRole(candidate, role) &&
        !(disallowStarter && isStarterFinalPokemon(candidate)),
    );
    const roleMatchesRelaxed =
      roleMatchesStrict.length > 0
        ? roleMatchesStrict
        : uniqueCandidates.filter(
            (candidate) =>
              !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
              matchesSlotRole(candidate, role),
          );
    const eligible =
      roleMatchesRelaxed.length > 0
        ? roleMatchesRelaxed
        : uniqueCandidates.filter(
            (candidate) =>
              !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
              !(disallowStarter && isStarterFinalPokemon(candidate)),
          );
    const finalEligible =
      eligible.length > 0
        ? eligible
        : uniqueCandidates.filter(
            (candidate) => !usedPrimarySpeciesIds.has(candidate.nationalDexNumber),
          );

    if (finalEligible.length === 0) {
      slotStates[slotIndex] = {
        slotIndex,
        role,
        locked: false,
        selectedIndex: 0,
        recommendations: [],
      };
      continue;
    }

    const ranked = finalEligible
      .map((candidate) => ({
        candidate,
        score: scoreCandidateForTeam(candidate, currentTeam, role, variationSeed),
      }))
      .toSorted((a, b) => b.score - a.score || b.candidate.bst - a.candidate.bst);

    const primaryPick = ranked[0].candidate;
    slotStates[slotIndex] = {
      slotIndex,
      role,
      locked: false,
      selectedIndex: 0,
      recommendations: [primaryPick],
    };
    usedPrimarySpeciesIds.add(primaryPick.nationalDexNumber);
    if (isStarterFinalPokemon(primaryPick)) {
      starterUsedInPrimary = true;
    }
  }

  // Passo 4: gera mais 2 alternativas clicáveis por slot avaliando o encaixe com os outros 5 titulares
  const usedAlternativeSlugs = new Set();
  for (const slot of slotStates) {
    if (slot && slot.recommendations[slot.selectedIndex]) {
      usedAlternativeSlugs.add(slot.recommendations[slot.selectedIndex].slug);
    }
  }

  const finalSlots = slotStates.map((slot, slotIndex) => {
    const role = TEAM_SLOT_ROLES[slotIndex];
    if (!slot) {
      return {
        slotIndex,
        role,
        locked: false,
        selectedIndex: 0,
        recommendations: [],
      };
    }

    if (slot.locked) {
      return slot;
    }

    const primaryPick = slot.recommendations[0];
    if (!primaryPick) {
      return slot;
    }

    const otherTeammates = [];
    const otherSpeciesIds = new Set();
    for (let i = 0; i < slotStates.length; i += 1) {
      if (i === slotIndex) {
        continue;
      }
      const otherSlot = slotStates[i];
      const otherMember = otherSlot?.recommendations[otherSlot.selectedIndex];
      if (otherMember) {
        otherTeammates.push(otherMember);
        otherSpeciesIds.add(otherMember.nationalDexNumber);
      }
    }

    const otherHasStarter = otherTeammates.some((member) => isStarterFinalPokemon(member));
    const disallowStarterAlt = options.limitOneStarter && otherHasStarter;

    const altPoolStrict = uniqueCandidates.filter(
      (candidate) =>
        candidate.slug !== primaryPick.slug &&
        candidate.nationalDexNumber !== primaryPick.nationalDexNumber &&
        !otherSpeciesIds.has(candidate.nationalDexNumber) &&
        matchesSlotRole(candidate, role) &&
        !(disallowStarterAlt && isStarterFinalPokemon(candidate)),
    );

    const altPoolRoleRelaxed =
      altPoolStrict.length >= RECOMMENDATIONS_PER_SLOT - 1
        ? altPoolStrict
        : uniqueCandidates.filter(
            (candidate) =>
              candidate.slug !== primaryPick.slug &&
              candidate.nationalDexNumber !== primaryPick.nationalDexNumber &&
              !otherSpeciesIds.has(candidate.nationalDexNumber) &&
              !(disallowStarterAlt && isStarterFinalPokemon(candidate)),
          );

    const altPool =
      altPoolRoleRelaxed.length >= RECOMMENDATIONS_PER_SLOT - 1
        ? altPoolRoleRelaxed
        : uniqueCandidates.filter(
            (candidate) =>
              candidate.slug !== primaryPick.slug &&
              candidate.nationalDexNumber !== primaryPick.nationalDexNumber &&
              !otherSpeciesIds.has(candidate.nationalDexNumber),
          );

    const rankedAlts = altPool
      .map((candidate) => {
        // Pequena penalidade para evitar repetir a mesma opção alternativa em vários slots
        const reusePenalty = usedAlternativeSlugs.has(candidate.slug) ? -12 : 0;
        const score =
          scoreCandidateForTeam(candidate, otherTeammates, role, variationSeed) + reusePenalty;
        return { candidate, score };
      })
      .toSorted((a, b) => b.score - a.score || b.candidate.bst - a.candidate.bst);

    const recommendations = [primaryPick];
    const slotSpeciesSet = new Set([primaryPick.nationalDexNumber]);

    for (const item of rankedAlts) {
      if (recommendations.length >= RECOMMENDATIONS_PER_SLOT) {
        break;
      }
      if (slotSpeciesSet.has(item.candidate.nationalDexNumber)) {
        continue;
      }
      recommendations.push(item.candidate);
      slotSpeciesSet.add(item.candidate.nationalDexNumber);
      usedAlternativeSlugs.add(item.candidate.slug);
    }

    const pinnedSlug = pinnedPrimarySlugBySlot.get(slotIndex);
    const selectedIndex =
      pinnedSlug !== undefined
        ? Math.max(
            0,
            recommendations.findIndex((rec) => rec.slug === pinnedSlug),
          )
        : 0;

    return {
      slotIndex,
      role,
      locked: false,
      selectedIndex,
      recommendations,
    };
  });

  const activeTeam = finalSlots
    .map((slot) => slot.recommendations[slot.selectedIndex])
    .filter(Boolean);

  return {
    slots: finalSlots,
    analysis: analyzeTeam(activeTeam),
  };
}
