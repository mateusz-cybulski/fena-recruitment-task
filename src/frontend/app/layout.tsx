import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fena shop",
  description: "Orders for customers in the United Kingdom and Ireland",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
