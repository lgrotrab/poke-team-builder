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
  // Carrega apenas os ícones realmente usados e embute o CSS enxuto no HTML para eliminar bloqueio na 1ª visita
  experimental: {
    optimizePackageImports: ["lucide-react"],
    inlineCss: true,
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
