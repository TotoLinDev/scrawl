import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const onest = localFont({
  src: "../../node_modules/@fontsource-variable/onest/files/onest-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-onest",
});

const bagel = localFont({
  src: "../../node_modules/@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-bagel",
});

export const metadata: Metadata = {
  title: "SCRAWL",
  description: "Draw on a tee, wear it, and pass it on to a friend.",
  // Chat apps show opengraph-image.tsx next to a link.
  metadataBase: new URL("https://scrawl-tee.vercel.app"),
  openGraph: { title: "SCRAWL", siteName: "SCRAWL", type: "website", url: "/" },
  twitter: { card: "summary_large_image" },
  // Not finished. Remove before submitting.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#ffd21f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bagel.variable} ${onest.variable}`}>
      <body>{children}</body>
    </html>
  );
}
