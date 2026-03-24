import type { Metadata } from "next";
import "./globals.css";

const STUDIO = process.env.NEXT_PUBLIC_STUDIO_NAME ?? "Pottery Studio";

export const metadata: Metadata = {
  title: STUDIO,
  description: "Shelf management",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full bg-zinc-950 text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
