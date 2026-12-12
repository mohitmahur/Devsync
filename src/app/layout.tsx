import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { DevSyncProvider } from "@/components/providers/DevSyncProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DevSync — Engineering Intelligence & Project Management",
  description:
    "Unified enterprise source of truth connecting Jira, GitLab, Scrum, Sprints, Team Collaboration, Analytics, and AI Project Intelligence.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <DevSyncProvider>{children}</DevSyncProvider>
      </body>
    </html>
  );
}
