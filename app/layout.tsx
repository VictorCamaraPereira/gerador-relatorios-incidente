import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gerador de Relatórios de Incidente",
  description: "Transforme informações bagunçadas de um incidente em relatório profissional exportável em PDF e JSON. Dados apenas no navegador.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
