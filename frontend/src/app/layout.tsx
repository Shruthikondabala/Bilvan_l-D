import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bilvantis L&D",
  description: "Internal Learning & Development Portal",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
