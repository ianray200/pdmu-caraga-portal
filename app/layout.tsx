import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.pdmu13.com"),
  alternates: {
    canonical: "https://www.pdmu13.com",
  },
  title: {
    default: "PDMU Webportal • DILG Caraga Region XIII",
    template: "%s | PDMU Webportal",
  },
  description:
    "Project Development and Management Unit (PDMU) Web Portal — DILG Caraga Region XIII.",
  icons: {
    icon: [{ url: "/logo/pdmu-logo.png", type: "image/png" }],
    shortcut: "/logo/pdmu-logo.png",
    apple: "/logo/pdmu-logo.png",
  },
  openGraph: {
    type: "website",
    url: "https://www.pdmu13.com",
    siteName: "PDMU Webportal",
    title: "PDMU Webportal • DILG Caraga Region XIII",
    description:
      "Project Development and Management Unit (PDMU) Web Portal — DILG Caraga Region XIII.",
    images: [
      {
        url: "https://www.pdmu13.com/og-pdmu.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "PDMU Webportal — DILG Caraga Region XIII",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PDMU Webportal • DILG Caraga Region XIII",
    description:
      "Project Development and Management Unit (PDMU) Web Portal — DILG Caraga Region XIII.",
    images: ["https://www.pdmu13.com/og-pdmu.png"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
