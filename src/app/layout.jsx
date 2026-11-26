import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// Carrega as fontes padrão do projeto no topo para evitar piscadas ao abrir a página
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "Pokédex Team Builder",
  description:
    "Pokédex completa das Gerações 1 a 9 com formas regionais e Team Builder estratégico com análise de cobertura de tipos em tempo real.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
