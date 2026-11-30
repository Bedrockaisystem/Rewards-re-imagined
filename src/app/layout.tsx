import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Rewards Platform: get paid for surveys, without the grind",
  description: "Set a goal, say how many minutes you have, and see exactly what you will earn. Early access list. Not paying out yet.",
};
export const viewport: Viewport = { themeColor: "#0b0c10" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
