import type { PreparedCallTarget, ReturnShape } from "./types";
import { isValidReturnShape } from "./preview";

// Ethereum mainnet endpoints. The quorum below requires at least two to agree.
// Some entries decode an image inside the EVM and need more than 50M gas.
// Some public endpoints allow only 50M gas for one eth_call. One host can also
// send one request to a capped backend and the next to an uncapped backend.
// The list is long enough that two endpoints still finish those calls.
export const RPC_URLS = [
  "https://ethereum-rpc.publicnode.com",
  "https://rpc.mevblocker.io",
  "https://mainnet.gateway.tenderly.co",
  "https://eth.drpc.org",
  "https://1rpc.io/eth",
] as const;
const CHAIN_ID = 1;
const MAX_BLOCK_LAG = 16n;

const RPC_TIMEOUT_MS = 15_000;
const RPC_RETRY_DELAY_MS = 1_000;
const RETRYABLE_HTTP_STATUSES = new Set([429, 502, 503, 504]);
const HEX_BYTES = /^0x(?:[0-9a-fA-F]{2})*$/;
const HEX_QUANTITY = /^0x(?:0|[1-9a-fA-F][0-9a-fA-F]*)$/;
const BLOCK_HASH = /^0x[0-9a-fA-F]{64}$/;

type Hex = `0x${string}`;

class EndpointError extends Error {}

class JsonRpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 300);
}

function retryDelay(response: Response): number {
  const retryAfter = response.headers.get("Retry-After");
  if (retryAfter !== null) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1_000, 2_000);
    }
  }
  return RPC_RETRY_DELAY_MS;
}

async function rpcRequest(
  url: string,
  method:
    | "eth_blockNumber"
    | "eth_call"
    | "eth_chainId"
    | "eth_getBlockByNumber"
    | "eth_getCode",
  params: unknown[],
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), RPC_TIMEOUT_MS);

  try {
    let response: Response | undefined;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let currentResponse: Response;
      try {
        currentResponse = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          referrerPolicy: "no-referrer",
          signal: controller.signal,
        });
      } catch (error) {
        throw new EndpointError(errorMessage(error));
      }
      response = currentResponse;

      if (
        currentResponse.ok ||
        attempt > 0 ||
        !RETRYABLE_HTTP_STATUSES.has(currentResponse.status)
      ) {
        break;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, retryDelay(currentResponse)),
      );
    }

    if (!response) {
      throw new EndpointError("the server returned no response");
    }
    if (!response.ok) {
      throw new EndpointError(`HTTP ${response.status}`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new EndpointError("the server returned invalid JSON");
    }

    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new EndpointError("the server returned an invalid response");
    }

    const record = payload as Record<string, unknown>;
    const hasResult = Object.hasOwn(record, "result");
    const hasError = Object.hasOwn(record, "error");
    if (
      record.jsonrpc !== "2.0" ||
      record.id !== 1 ||
      hasResult === hasError
    ) {
      throw new EndpointError("the server returned an invalid JSON-RPC envelope");
    }

    if (hasError) {
      const error = record.error;
      if (!error || typeof error !== "object" || Array.isArray(error)) {
        throw new EndpointError("the server returned an invalid error");
      }
      const code = "code" in error && typeof error.code === "number" ? error.code : 0;
      const message =
        "message" in error && typeof error.message === "string"
          ? error.message
          : "JSON-RPC request failed";
      throw new JsonRpcError(code, message.slice(0, 300));
    }

    return record.result;
  } finally {
    clearTimeout(timeout);
  }
}

function isHexBytes(value: unknown): value is Hex {
  return typeof value === "string" && HEX_BYTES.test(value);
}

function parseQuantity(value: unknown, method: string): bigint {
  if (typeof value !== "string" || !HEX_QUANTITY.test(value)) {
    throw new EndpointError(`${method} returned an invalid quantity`);
  }
  return BigInt(value);
}

function isRevert(error: JsonRpcError): boolean {
  return /revert|invalid opcode|execution (?:error|failed)/i.test(error.message);
}

type VerifiedResult =
  | { status: "returned"; bytes: Hex; byteLength: number }
  | { status: "empty" }
  | { status: "mismatch"; actualBytes: number; expectedBytes: number }
  | { status: "no-code" }
  | { status: "reverted"; reason: string };

type ReturnedResult = Extract<VerifiedResult, { status: "returned" }> & {
  blockNumber: Hex;
  providers: number;
  // Endpoints that agreed on the block and the bytecode but refused to run the
  // call. The result reports them and does not count them as providers.
  refusals?: string[];
};

type InvalidOutputResult = Omit<ReturnedResult, "status"> & {
  status: "invalid-output";
  expectedShape: ReturnShape;
};

export type CallResult =
  | ReturnedResult
  | InvalidOutputResult
  | Exclude<VerifiedResult, { status: "returned" }>
  | {
      status: "unconfirmed";
      result: VerifiedResult;
      observations: string[];
    }
  | { status: "disagreement"; observations: string[] }
  | { status: "unreachable"; message: string };

async function probeEndpoint(url: string): Promise<bigint> {
  const [rawChainId, rawBlockNumber] = await Promise.all([
    rpcRequest(url, "eth_chainId", []),
    rpcRequest(url, "eth_blockNumber", []),
  ]);
  const reportedChainId = parseQuantity(rawChainId, "eth_chainId");
  if (reportedChainId !== BigInt(CHAIN_ID)) {
    throw new EndpointError(
      `the server reported chain ${reportedChainId}, but the live check needs chain ${CHAIN_ID}`,
    );
  }

  return parseQuantity(rawBlockNumber, "eth_blockNumber");
}

async function verifyEndpoint(
  url: string,
  entry: PreparedCallTarget,
  blockNumber: bigint,
  blockTag: Hex,
): Promise<{ blockHash: Hex; code: Hex; result: VerifiedResult }> {
  const rawBlock = await rpcRequest(url, "eth_getBlockByNumber", [blockTag, false]);
  if (!rawBlock || typeof rawBlock !== "object" || Array.isArray(rawBlock)) {
    throw new EndpointError(`block ${blockTag} is unavailable`);
  }
  const block = rawBlock as Record<string, unknown>;
  if (
    parseQuantity(block.number, "eth_getBlockByNumber") !== blockNumber ||
    typeof block.hash !== "string" ||
    !BLOCK_HASH.test(block.hash)
  ) {
    throw new EndpointError("eth_getBlockByNumber returned an invalid block");
  }
  const blockHash = block.hash as Hex;
  const blockSelector = { blockHash, requireCanonical: true };

  const [code, callOutcome] = await Promise.all([
    rpcRequest(url, "eth_getCode", [entry.address, blockSelector]),
    rpcRequest(url, "eth_call", [
      { to: entry.address, data: entry.call.calldata },
      blockSelector,
    ]).then(
      (data) => ({ ok: true as const, data }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
  ]);

  if (!isHexBytes(code)) {
    throw new EndpointError("eth_getCode returned invalid bytes");
  }
  if (code === "0x") {
    return { blockHash, code, result: { status: "no-code" } };
  }

  if (!callOutcome.ok) {
    if (callOutcome.error instanceof JsonRpcError && isRevert(callOutcome.error)) {
      return {
        blockHash,
        code,
        result: { status: "reverted", reason: callOutcome.error.message },
      };
    }
    throw callOutcome.error;
  }

  const data = callOutcome.data;
  if (!isHexBytes(data)) {
    throw new EndpointError("eth_call returned invalid bytes");
  }
  if (data === "0x") {
    return { blockHash, code, result: { status: "empty" } };
  }

  const byteLength = (data.length - 2) / 2;
  if (entry.call.expectedReturnBytes !== undefined && byteLength !== entry.call.expectedReturnBytes) {
    return {
      blockHash,
      code,
      result: {
        status: "mismatch",
        actualBytes: byteLength,
        expectedBytes: entry.call.expectedReturnBytes,
      },
    };
  }
  return {
    blockHash,
    code,
    result: { status: "returned", bytes: data, byteLength },
  };
}

function outcomeKey(result: VerifiedResult): string {
  switch (result.status) {
    case "returned":
      return `returned:${result.bytes.toLowerCase()}`;
    case "mismatch":
      return `mismatch:${result.actualBytes}:${result.expectedBytes}`;
    case "reverted":
      return "reverted";
    default:
      return result.status;
  }
}

function byteCount(count: number): string {
  return count === 1 ? "1 byte" : `${count} bytes`;
}

const SHAPE_NAMES: Record<ReturnShape, string> = {
  text: "program text",
  svg: "an SVG image",
  "token-uri": "token metadata with an embedded image",
  "market-state": "saved model state",
  "html-page": "an HTML page",
  "chat-answer": "a chat reply",
  "chat-exchange": "a stored chat exchange",
};

const REFUSAL_HEADING =
  "these servers agreed on the block and the contract code, but refused to run the call:";

function summarizeOutcome(result: VerifiedResult): string {
  switch (result.status) {
    case "returned": {
      const preview =
        result.bytes.length <= 22
          ? result.bytes
          : `${result.bytes.slice(0, 12)}…${result.bytes.slice(-8)}`;
      return `returned ${byteCount(result.byteLength)} (${preview})`;
    }
    case "empty":
      return "returned no bytes";
    case "mismatch":
      return `returned ${byteCount(result.actualBytes)}, but the entry expects ${byteCount(result.expectedBytes)}`;
    case "no-code":
      return "reported no contract code";
    case "reverted":
      return `rejected the call: ${result.reason}`;
  }
}

function endpointName(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

type EndpointCheck =
  | {
      url: string;
      blockHash: Hex;
      code: Hex;
      result: VerifiedResult;
    }
  | { url: string; error: string };

function summarizeCheck(check: EndpointCheck, blockTag: Hex): string {
  if ("error" in check) {
    return `${endpointName(check.url)}: unavailable (${check.error})`;
  }
  return `${endpointName(check.url)}: block ${BigInt(blockTag)} (${check.blockHash.slice(0, 12)}…), ${summarizeOutcome(check.result)}`;
}

export async function performCall(entry: PreparedCallTarget): Promise<CallResult> {
  const probes = await Promise.all(
    RPC_URLS.map(async (url) => {
      try {
        return {
          url,
          head: await probeEndpoint(url),
        } as const;
      } catch (error) {
        return { url, error: errorMessage(error) } as const;
      }
    }),
  );
  const availableProbes = probes.filter(
    (probe): probe is Extract<(typeof probes)[number], { head: bigint }> =>
      "head" in probe,
  );
  if (availableProbes.length === 0) {
    return {
      status: "unreachable",
      message: probes
        .map((probe) => `${endpointName(probe.url)}: ${probe.error}`)
        .join("; "),
    };
  }

  // Pick a shared recent block without letting one severely lagging node drag
  // healthy endpoints back into pruned history.
  let maxHead = availableProbes[0].head;
  for (const probe of availableProbes.slice(1)) {
    if (probe.head > maxHead) maxHead = probe.head;
  }
  const freshProbes = availableProbes.filter(
    (probe) => maxHead - probe.head <= MAX_BLOCK_LAG,
  );
  let commonBlock: bigint;
  if (freshProbes.length >= 2) {
    commonBlock = freshProbes[0].head;
    for (const probe of freshProbes.slice(1)) {
      if (probe.head < commonBlock) commonBlock = probe.head;
    }
  } else if (availableProbes.length >= 2) {
    const sortedDesc = availableProbes
      .map((probe) => probe.head)
      .sort((a, b) => (b > a ? 1 : b < a ? -1 : 0));
    commonBlock = sortedDesc[1];
  } else {
    commonBlock = availableProbes[0].head;
  }
  const blockTag = `0x${commonBlock.toString(16)}` as Hex;

  const checks: EndpointCheck[] = await Promise.all(
    probes.map(async (probe) => {
      if (probe.head === undefined) {
        return { url: probe.url, error: probe.error };
      }
      try {
        return {
          url: probe.url,
          ...(await verifyEndpoint(probe.url, entry, commonBlock, blockTag)),
        };
      } catch (error) {
        return { url: probe.url, error: errorMessage(error) };
      }
    }),
  );
  const completed = checks.filter(
    (check): check is Extract<EndpointCheck, { result: VerifiedResult }> =>
      "result" in check,
  );
  if (completed.length === 0) {
    return {
      status: "unreachable",
      message: checks.map((check) => summarizeCheck(check, blockTag)).join("; "),
    };
  }

  // Every endpoint must report the same block hash and the same bytecode.
  // A difference in either one is a real disagreement about state and fails
  // the check.
  const chainKeys = completed.map(
    ({ blockHash, code }) => `${blockHash.toLowerCase()}:${code.toLowerCase()}`,
  );

  // An endpoint that refuses to run the call gives no result, so it cannot
  // confirm or contradict the others. Public endpoints cap eth_call gas, so one
  // endpoint can reject a heavy decode while the others finish it. When the
  // others agree, set those refusals aside and report them with the result.
  // A contract that really reverts does so on every endpoint. Then `executed`
  // is empty, and the revert is still reported as a failure.
  const executed = completed.filter(({ result }) => result.status !== "reverted");
  const quorum = executed.length >= 2 ? executed : completed;
  const refusals = completed
    .filter((check) => !quorum.includes(check))
    .map((check) => summarizeCheck(check, blockTag));

  const agreementKeys = quorum.map(
    ({ blockHash, code, result }) =>
      `${blockHash.toLowerCase()}:${code.toLowerCase()}:${outcomeKey(result)}`,
  );
  if (new Set(chainKeys).size > 1 || new Set(agreementKeys).size > 1) {
    return {
      status: "disagreement",
      observations: checks.map((check) => summarizeCheck(check, blockTag)),
    };
  }

  const agreedResult = quorum[0].result;
  if (quorum.length < 2) {
    return {
      status: "unconfirmed",
      result: agreedResult,
      observations: checks.map((check) => summarizeCheck(check, blockTag)),
    };
  }

  if (agreedResult.status === "returned") {
    const returned: ReturnedResult = {
      ...agreedResult,
      blockNumber: blockTag,
      providers: quorum.length,
      ...(refusals.length > 0 ? { refusals } : {}),
    };
    // The providers already agree on the complete payload. Validate its shape
    // once, after the agreement check and the quorum check pass.
    if (entry.call.returnShape && !isValidReturnShape(entry.call.returnShape, returned.bytes)) {
      return { ...returned, status: "invalid-output", expectedShape: entry.call.returnShape };
    }
    return returned;
  }
  return agreedResult;
}

export interface CallDescription {
  ok: boolean;
  message: string;
  details?: string[];
}

// The one source of the visitor-facing text for every outcome. The browser
// button and scripts/verify-models.ts both use it.
export function describeResult(result: CallResult): CallDescription {
  switch (result.status) {
    case "returned":
      return {
        ok: true,
        message: `passed: ${result.providers} public Ethereum servers returned the same contract code and the same ${result.byteLength}-byte result at block ${BigInt(result.blockNumber)}.`,
        ...(result.refusals
          ? { details: [REFUSAL_HEADING, ...result.refusals] }
          : {}),
      };
    case "empty":
      return { ok: false, message: "failed: the call returned no bytes." };
    case "mismatch":
      return {
        ok: false,
        message: `failed: the call returned ${byteCount(result.actualBytes)}, but the entry expects ${byteCount(result.expectedBytes)}.`,
      };
    case "invalid-output":
      return {
        ok: false,
        message: "failed: the returned bytes do not match the output format that this entry expects.",
        details: [
          `Expected output format: ${SHAPE_NAMES[result.expectedShape]}.`,
          `${result.providers} public Ethereum servers returned the same ${byteCount(result.byteLength)} at block ${BigInt(result.blockNumber)}.`,
          ...(result.refusals ? [REFUSAL_HEADING, ...result.refusals] : []),
        ],
      };
    case "no-code":
      return {
        ok: false,
        message: "failed: no contract code exists at this address.",
      };
    case "reverted":
      return {
        ok: false,
        message: `failed: the contract rejected the call. Reason: ${result.reason}`,
      };
    case "disagreement":
      return {
        ok: false,
        message: "failed: the public Ethereum servers returned different results.",
        details: result.observations,
      };
    case "unconfirmed":
      return {
        ok: false,
        message:
          "not confirmed: only one public Ethereum server completed the call. A live check needs two servers that agree.",
        details: result.observations,
      };
    case "unreachable":
      return {
        ok: false,
        message: `could not complete the live check: ${result.message}`,
      };
  }
}
