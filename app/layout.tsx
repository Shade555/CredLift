import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "CredLift — Indian Credit Score Diagnostics, Simulator & Loan Savings",
  description:
    "X-ray your 300–900 credit score, execute personalized 30/60/90-day action plans, simulate scenarios in real time, optimize card payoffs, and unlock home loan refinancing savings.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F6F8FB] text-[#0F1B2D] font-sans selection:bg-[#2D5BFF]/15 selection:text-[#1D4ED8]">
        {children}
      </body>
    </html>
  );
}
