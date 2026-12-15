import type { CallResult } from "./ethCall";
import type { OutputPreview } from "./types";

export function actionLabel(kind?: OutputPreview["kind"]) {
  switch (kind) {
    case "text": return "VIEW CODE";
    case "market-state": return "VIEW SNAPSHOT";
    case "perceptron": return "VIEW WEIGHTS";
    case "html-page": return "OPEN PAGE";
    default: return "RUN MODEL";
  }
}

export function runError(result: Exclude<CallResult, { status: "returned" }>, chainName = "Ethereum") {
  switch (result.status) {
    case "reverted": return "The contract rejected this request. Check your input and try again.";
    case "empty": return "The contract returned no result.";
    case "no-code": return "There’s no contract at this address.";
    case "invalid-output": return "We couldn’t read the result.";
    case "unreachable": return `Couldn’t reach ${chainName}. Try again in a moment.`;
    case "unconfirmed":
    case "disagreement": return "We couldn’t confirm the result. Please try again.";
  }
}
