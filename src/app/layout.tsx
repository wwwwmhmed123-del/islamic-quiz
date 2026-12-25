import type { Metadata, Viewport } from "next";
import { Cairo, Amiri } from "next/font/google";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-cairo",
  display: "swap",
});

const amiri = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#0d4a3a",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "سابق بالخيرات | لعبة تحدي المعرفة الإسلامية",
  description:
    "لعبة أسئلة إسلامية تفاعلية بنظام تحدي الوقت والسرعة في قصص الأنبياء، القرآن الكريم، السيرة النبوية، الفقه والعبادات، وسير الصحابة الكرام.",
  manifest: "/islamic-quiz/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "سابق بالخيرات",
  },
  icons: {
    icon: [
      { url: "/islamic-quiz/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/islamic-quiz/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/islamic-quiz/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} ${amiri.variable}`}>
      <body>{children}</body>
    </html>
  );
}
