/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ativa o reaproveitamento de dados prontos no servidor para acelerar o carregamento das páginas
  cacheComponents: true,
  partialPrefetching: true,
  // Libera o carregamento otimizado das imagens oficiais hospedadas no repositório da PokéAPI
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "raw.githubusercontent.com",
        pathname: "/PokeAPI/sprites/**",
      },
    ],
  },
  // Carrega apenas os ícones realmente usados, mantendo o site leve
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
