import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";

const [title, ...paragraphs] = readFileSync(join(process.cwd(), "LICENSE"), "utf8")
  .trim()
  .split(/\r?\n\r?\n/);

const description = "The MIT License for the Onchain Neural Network Registry.";
const url = process.env.NEXT_PUBLIC_SITE_URL ? "/license/" : undefined;

export const metadata: Metadata = {
  title,
  description,
  alternates: url ? { canonical: url } : null,
  openGraph: { title, description, url, type: "website" },
  twitter: { title, description, card: "summary" },
};

export default function LicensePage() {
  return (
    <div className="shell">
      <header className="nav">
        <Link className="telemetry-jump" href="/">← Back to registry</Link>
      </header>
      <main id="content" className="hero">
        <h1 className="nav-title">{title}</h1>
        {paragraphs.map((paragraph) => (
          <p className="text" key={paragraph}>{paragraph}</p>
        ))}
      </main>
    </div>
  );
}
