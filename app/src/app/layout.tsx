import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";

const sans = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });
const serif = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal", "italic"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Orbit — your people. one savings circle.",
  description:
    "The savings circle your family already runs — ajo, tanda, chit fund, susu — kept honest by a shared ledger, across borders.",
};

export const viewport: Viewport = { themeColor: "#f6f3ea", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
