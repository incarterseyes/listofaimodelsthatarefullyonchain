import { readFileSync, writeFileSync } from "node:fs";
import { ImageResponse } from "next/og";
import { loadModels, networkLabel } from "@/lib/models";
import { version } from "@/package.json";

// Use the same font files on every machine so contributors can compare PNGs.
function font(weight: 400 | 600) {
  const file = `@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-${weight}-normal.woff`;
  return { name: "IBM Plex Mono", weight, data: readFileSync(require.resolve(file)) };
}

export async function renderSocialImage() {
  const models = loadModels();
  const count = models.length;
  const border = "2px solid #383838";
  const image = new ImageResponse(
    <div style={{
      display: "flex", width: "100%", height: "100%", padding: 48,
      background: "#0c0c0c", color: "#f2f2f2", fontFamily: "IBM Plex Mono",
    }}>
      <div style={{
        display: "flex", flexDirection: "column", justifyContent: "space-between",
        width: "100%", padding: "32px 44px", background: "#141414", border,
      }}>
        <div style={{ display: "flex", alignItems: "center", borderBottom: border, paddingBottom: 24 }}>
          <svg width="32" height="32" viewBox="0 0 64 64">
            <path fill="#00ff87" d="M32 5l4 19 14-10-10 14 19 4-19 4 10 14-14-10-4 19-4-19-14 10 10-14-19-4 19-4-10-14 14 10z" />
          </svg>
          <span style={{ marginLeft: 14, fontSize: 22, fontWeight: 600 }}>
            listofaimodelsthatarefullyonchain.com
          </span>
          <span style={{ marginLeft: "auto", padding: "5px 14px", border, color: "#c0c0c0", fontSize: 18 }}>
            {`v${version}`}
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 26, color: "#bcbcbc" }}>
          <span style={{ fontSize: 54, fontWeight: 600, color: "#f2f2f2", marginBottom: 16 }}>
            ONCHAIN MODEL REGISTRY
          </span>
          <span>Explore neural networks built with onchain code and data.</span>
          <span>Try a model in your browser without a wallet.</span>
        </div>
        <div style={{ display: "flex", borderTop: border, paddingTop: 24, fontSize: 20, letterSpacing: 1 }}>
          <span style={{ color: "#00ff87" }}>{`${count} MODELS`}</span>
          <span style={{ marginLeft: 16, color: "#a8a8a8" }}>{`· ${networkLabel(models)}`}</span>
        </div>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: [font(400), font(600)] },
  );
  return Buffer.from(await image.arrayBuffer());
}

if (require.main === module) {
  void renderSocialImage().then((png) => writeFileSync("public/og.png", png));
}
