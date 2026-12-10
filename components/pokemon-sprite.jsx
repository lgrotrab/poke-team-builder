"use client";

import { useState } from "react";
import Image from "next/image";

// Ícone SVG local leve (Pokébola neutra) usado quando um Pokémon não possui sprite local
const FALLBACK_POKEBALL_ICON = (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="h-3/5 w-3/5 text-zinc-400"
    aria-hidden="true"
  >
    <circle cx="24" cy="24" r="20" stroke="currentColor" strokeWidth="3" />
    <path d="M4 24H17M31 24H44" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <circle cx="24" cy="24" r="6" stroke="currentColor" strokeWidth="3" />
  </svg>
);

// Exibe o sprite local do Pokémon com troca automática para o sprite secundário
// e placeholder seguro quando spriteUrl é null (ex.: formas fora do catálogo)
export function PokemonSprite({
  src,
  fallbackSrc = null,
  alt,
  width,
  height,
  className = "",
  loading,
  fetchPriority,
  priority,
  sizes,
}) {
  const sourceKey = `${src ?? ""}|${fallbackSrc ?? ""}`;
  const [failure, setFailure] = useState({ key: sourceKey, stage: 0 });

  const stage = failure.key === sourceKey ? failure.stage : 0;
  const primaryUrl = typeof src === "string" && src.length > 0 ? src : null;
  const secondaryUrl =
    typeof fallbackSrc === "string" && fallbackSrc.length > 0 && fallbackSrc !== primaryUrl
      ? fallbackSrc
      : null;

  let activeSrc = null;
  if (stage === 0) {
    activeSrc = primaryUrl ?? secondaryUrl;
  } else if (stage === 1 && primaryUrl) {
    activeSrc = secondaryUrl;
  }

  if (!activeSrc) {
    return (
      <div
        role="img"
        aria-label={`Sprite de ${alt} indisponível`}
        className={`flex items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-100/80 ${className}`}
      >
        {FALLBACK_POKEBALL_ICON}
      </div>
    );
  }

  return (
    <Image
      src={activeSrc}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      fetchPriority={fetchPriority}
      priority={priority}
      sizes={sizes}
      className={className}
      onError={() => {
        setFailure((current) => {
          const currentStage = current.key === sourceKey ? current.stage : 0;
          const nextStage = currentStage === 0 && primaryUrl && secondaryUrl ? 1 : 2;
          return { key: sourceKey, stage: nextStage };
        });
      }}
    />
  );
}
