import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SimulationBanner } from "@/components/SimulationBanner";
import { PRODUCT_NAME, SIMULATION_LABEL } from "@/lib/copy";
import "./globals.css";

export const metadata: Metadata = {
  title: `${PRODUCT_NAME} demo`,
  description: SIMULATION_LABEL,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        <SimulationBanner />
        {children}
      </body>
    </html>
  );
}
