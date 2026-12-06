
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ledger",
  description: "A shared, private running ledger",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-body">{children}</body>
    </html>
  );
}
