import { loadModels } from "@/lib/models";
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
    "A read-only request that asks a contract to run a function and return an answer. Nothing on Ethereum is changed or spent.",
  ],
  [
    "BLOCK",
    "A numbered batch of updates added to Ethereum together, like a new page in a shared ledger. Live checks read every server at the same block so their answers match.",
  ],
  [
    "BYTE",
    "A basic unit of digital data: eight bits, enough for one number from 0 to 255. Raw results display each byte as two hexadecimal characters (0–9 and a–f).",
  ],
  [
    "CONTRACT STORAGE",
    "A contract's own permanent notebook on Ethereum, where it saves values that any program or reader can inspect.",
  ],
  [
    "DATA CONTRACT",
    "A contract published purely as a permanent vault for data, such as a model's weights, so other contracts or your browser can read it later.",
  ],
  [
    "BYTECODE",
    "A contract's program translated into the compact machine instructions that Ethereum actually runs.",
  ],
  [
    "DERIVED AT READ TIME",
    "Weights calculated fresh from live onchain activity each time the model runs, rather than saved in advance. Given the same block, the calculation always produces the same weights.",
  ],
  [
    "NFT",
    "A unique digital token tracked by an Ethereum contract under its own token ID. Minting creates a token; burning permanently destroys it.",
  ],
  [
    "SEED",
    "A starting number fed into a model to steer what it generates. The same seed always produces the exact same output.",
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
            A neural network learns from examples, distilling what it knows into
            numbers called weights. Every model here keeps both its weights and
            its code on Ethereum mainnet (the world computer, a public network
            of machines sharing one unchangeable record), with no outside
            servers or file hosts. Each is a contract, a program fixed at a
            public address. Open any entry to run a live check from your browser
            and watch it answer.
          </p>
          <div className="telemetry-strip">
            <p className="telemetry-stats">
              <span>{models.length} MODELS</span>
              <span className="sep" aria-hidden="true">
                ·
              </span>
              <span>ETHEREUM MAINNET</span>
            </p>
            <a className="telemetry-jump" href="#method">
              ↓ METHOD &amp; TERMS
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
            <EntryAccordion
              key={model.slug}
              entry={model}
              index={index + 1}
              defaultOpen={index === models.length - 1}
            />
          ))}
          <p className="catalog-footnote">
            Live checks ask several independent public Ethereum servers directly
            from your browser, passing only when at least two agree on the exact
            block, contract code, and answer.
          </p>
        </section>

        <hr className="rule" />

        <div className="footer-cards">
          <Card title="METHOD" id="method">
            <p className="text">
              A model qualifies only when Ethereum mainnet holds both its
              learned weights and the code that runs it, never external file
              networks, outside servers, or offchain computers that run the
              network elsewhere and post only a proof of the answer. Each entry
              states where the computation actually happens: inside Ethereum
              itself, or inside your browser using code and data read straight
              from Ethereum.
            </p>
            <p className="text">
              Before each update goes live, automated checks verify every
              entry&apos;s fields, links, and expected output size, then send
              its registered call to several independent public Ethereum
              servers. A check passes only when at least two servers return the
              same contract code and the exact same bytes at the same block.
              Automation proves that anyone can repeat the call; it cannot
              verify what the code means, so a human reviewer also inspects the
              source code and project evidence. To add or correct an entry, open
              a{" "}
              <a href={REPO} target="_blank" rel="noopener noreferrer">
                pull request on GitHub
              </a>
              .
            </p>
          </Card>

          <Card title="TERMS" id="terms">
            <SimpleTable
              caption="Terms used on this page"
              rows={TERMS}
              firstColumnHeader
              wrap
            />
          </Card>
        </div>
      </main>
    </div>
  );
}
