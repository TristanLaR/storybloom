import type { Metadata } from "next";
import { fraunces, nunito } from "@/components/home/fonts";
import { ConvexClientProvider } from "@/components/providers/convex-provider";
import "./globals.css";
// The root 404 boundary and the site share this shell. Load its styles once,
// so live CSS updates always have a mounted stylesheet to replace.
import "@/components/storybook/story.module.css";

export const metadata: Metadata = {
  title: "StoryBloom | Personalized children’s books",
  icons: { icon: "/storybloom/bloom.svg" },
  description:
    "Create a personalized children’s book starring your little reader. Preview the cover for free, shape the story and bring it to life with illustrations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${fraunces.variable} ${nunito.variable}`}>
      <body className="font-sans antialiased">
        <ConvexClientProvider>{children}</ConvexClientProvider>
      </body>
    </html>
  );
}
