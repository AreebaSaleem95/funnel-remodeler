import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Oakline Kitchen & Bath | Custom Kitchen & Bathroom Remodeling",
  description:
    "Design your kitchen in 3D, see an instant price guide, and request your free in-home design visit. Custom cabinetry, stone countertops, and bathroom remodels.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f1ebe3",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="min-h-screen bg-[#FAF9F6] text-[#1C2321] antialiased">
        {children}
      </body>
    </html>
  );
}
