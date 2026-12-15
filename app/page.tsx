import Link from "next/link";
import { loadModels, networkLabel } from "@/lib/models";
import { Card } from "@/components/Card";
import { SimpleTable } from "@/components/SimpleTable";
import { EntryAccordion } from "@/components/EntryAccordion";
import { EntryHashController } from "@/components/EntryHashController";
import packageJson from "@/package.json";

const REPO =
  "https://github.com/incarterseyes/listofaimodelsthatarefullyonchain";

const TERMS: [string, string][] = [
  [
    "CALL",
    "A read-only request that asks a contract to run a function and return an answer. Nothing onchain is changed or spent.",
  ],
  [
    "BLOCK",
    "A group of transactions recorded together onchain. A block number lets you look up the state of a contract at that point in time.",
  ],
  [
    "CONTRACT STORAGE",
    "A contract's own permanent notebook onchain, where it saves values that any program or reader can inspect.",
  ],
  [
    "DATA CONTRACT",
    "A contract published purely as a permanent vault for data, such as a model's weights, so other contracts or your browser can read it later.",
  ],
  [
    "BYTECODE",
    "A contract's program translated into the compact machine instructions that the Ethereum Virtual Machine (EVM) actually runs. BNB Smart Chain runs the same EVM.",
  ],
  [
    "DERIVED AT READ TIME",
    "The program calculates weights when it runs. It can use a stored seed or a snapshot of onchain activity. The same data always produces the same weights.",
  ],
  [
    "NFT",
    "A unique digital token tracked by a contract under its own token ID. Minting creates a token; burning permanently destroys it.",
  ],
  [
    "SEED",
    "A starting number that helps a model choose what to generate. Changing it can give you a different result.",
  ],
];

export default function Page() {
  const models = loadModels();

  return (
    <div className="shell">
      <header className="nav">
        <span className="nav-logo" aria-hidden="true">
          ✶
        </span>
        <h1 className="nav-title">listofaimodelsthatarefullyonchain.com</h1>
        <span className="badge">VERSION {packageJson.version}</span>
      </header>

      <main id="content">
        <section className="hero" aria-label="Registry overview">
          <p className="hero-lead">
            Every neural network on this list runs using only code and data
            from one blockchain: Ethereum or BNB Smart Chain. Open an entry to
            try a model, see what it makes, or explore the code behind it. No
            wallet needed.
          </p>
          <Card title="METHOD" id="method">
            <p className="text">
              Ethereum mainnet or BNB Smart Chain mainnet must store the
              complete program. It can run directly on that chain or in your
              browser. Some networks read
              stored weights. Others calculate them from onchain data, such
              as a stored seed. The same data must always produce the same
              weights. Training is optional.
            </p>
            <p className="text">
              I review the contract and try the model before adding it here.
              To suggest a model or correct an entry, open a{" "}
              <a
                href={REPO}
                data-destination="GITHUB"
                target="_blank"
                rel="noopener noreferrer"
              >
                pull request on GitHub
              </a>
              .
            </p>
          </Card>
          <div className="telemetry-strip">
            <p className="telemetry-stats">
              <span>{models.length} MODELS</span>
              <span className="sep" aria-hidden="true">
                ·
              </span>
              <span>{networkLabel(models)}</span>
            </p>
            <a className="telemetry-jump" href="#terms">
              ↓ GLOSSARY
            </a>
          </div>
        </section>

        <hr className="rule" />

        <section className="catalog" aria-label="Model entries">
          <EntryHashController />
          <div className="catalog-head" aria-hidden="true">
            <span />
            <span>#</span>
            <span>MODEL</span>
            <span>AUTHOR</span>
            <span className="col-year">YEAR</span>
          </div>
          {models.map((model, index) => (
            <EntryAccordion key={model.slug} entry={model} index={index + 1} />
          ))}
          <p className="catalog-footnote">
            Your browser sends inputs to public Ethereum and BNB Smart Chain
            servers. Please leave personal information out of your prompts.
          </p>
        </section>

        <hr className="rule" />

        <Card title="GLOSSARY" id="terms">
          <SimpleTable
            caption="Terms used on this page"
            rows={TERMS}
            firstColumnHeader
            wrap
          />
        </Card>
      </main>

      <footer className="site-footer">
        <span>© 2026 Carter Robertson</span>
        <Link href="/license/">MIT License</Link>
        <a
          href="https://x.com/InCartersEyes"
          data-destination="X"
          target="_blank"
          rel="noopener noreferrer"
        >
          @InCartersEyes
        </a>
      </footer>
    </div>
  );
}
