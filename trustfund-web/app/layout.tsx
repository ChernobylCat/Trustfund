import type { Metadata } from "next";
import "./globals.css";
import ClientWalletProvider from "@/components/ClientWalletProvider";

export const metadata: Metadata = {
  title: "TrustFund",
  description: "Milestone-based Crowdfunding Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-gray-900 text-white">
        <ClientWalletProvider>
          {children}
        </ClientWalletProvider>
      </body>
    </html>
  );
}

