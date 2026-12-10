/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ativa o reaproveitamento de dados prontos no servidor para acelerar o carregamento das páginas
  cacheComponents: true,
  partialPrefetching: true,
  // Serve os sprites .webp já otimizados direto da CDN sem consumir a cota de Image Optimization da Vercel
  images: {
    unoptimized: true,
  },
  // Garante o banco SQLite apenas nas rotas/páginas que o consultam (sem empacotar no proxy.js)
  outputFileTracingIncludes: {
    "/": ["./data/pokeapi.sqlite"],
    "/pokemon/**/*": ["./data/pokeapi.sqlite"],
    "/api/**/*": ["./data/pokeapi.sqlite"],
  },
  // Impede que os milhares de sprites estáticos em public/sprites/ entrem nas Serverless Functions
  outputFileTracingExcludes: {
    "/*": ["./public/sprites/**/*"],
    "/**/*": ["./public/sprites/**/*"],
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
