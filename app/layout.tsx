import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Link from "next/link";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "QuotePilot",
  description: "Smart Quotes. Better Follow-Ups. More Jobs.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-gray-50 text-gray-900`}>
        <nav className="bg-white border-b shadow-sm">
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <Link href="/" className="text-2xl font-bold text-gray-900 tracking-tight">
              QuotePilot
            </Link>
            <div className="flex items-center gap-8 text-sm font-medium">
              <Link href="/" className="text-gray-600 hover:text-gray-900 transition">
                Dashboard
              </Link>
              <Link href="/quotes-list" className="text-gray-600 hover:text-gray-900 transition">
                Quotes
              </Link>
              <Link href="/customers" className="text-gray-600 hover:text-gray-900 transition">
                Customers
              </Link>
              <Link
                href="/quotes"
                className="bg-blue-600 text-white px-5 py-2.5 rounded-lg hover:bg-blue-700 transition shadow-sm"
              >
                + New Quote
              </Link>
            </div>
          </div>
        </nav>

        <main className="min-h-screen">{children}</main>

        <footer className="border-t bg-white mt-12">
          <div className="max-w-7xl mx-auto px-6 py-6 text-center text-sm text-gray-500">
            QuotePilot • Built for contractors
          </div>
        </footer>
      </body>
    </html>
  );
}
