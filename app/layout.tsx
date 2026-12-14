import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Oakline Kitchen & Bath | Custom Kitchen & Bathroom Remodeling",
  description:
    "Thoughtful kitchen and bathroom remodeling for US homeowners. Request a transparent, project-specific remodeling quote and schedule a design consultation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF9F6] text-[#1C2321] antialiased">
        {children}
      </body>
    </html>
  );
}
