import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "XRPL Visualizer",
  description: "Real-time 3D visualization of the XRP Ledger",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
