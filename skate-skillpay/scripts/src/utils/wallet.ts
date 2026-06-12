import { readFileSync, existsSync, statSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { BACKEND_URL, die, ExitCode, TEMPO_CHAIN_ID } from "./constants.ts";
import { loadMppxCore } from "./mppx.ts";
import { registerSecret } from "./redact.ts";
import { LEGACY_WALLET_KEY } from "../types.ts";
import type {
  WalletFile,
  NetworkEntry,
  ServiceEntry,
  ServicesInfo,
} from "../types.ts";

const HEX_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const HEX_PRIVATE_KEY = /^0x[0-9a-fA-F]{64}$/;

export function walletPath(): string | undefined {
  const xdg = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
  const candidates = [
    join(xdg, "skate-skillpay/wallet.json"),
    join(homedir(), ".skate-skillpay/wallet.json"),
  ];

  return candidates.find((p) => existsSync(p));
}

function tightenPermissions(p: string): void {
  if (process.platform === "win32") {
    return;
  }

  try {
    if ((statSync(p).mode & 0o077) !== 0) {
      chmodSync(p, 0o600);
    }
  } catch {
    // best-effort; if we can't stat or chmod, fall through and let the read attempt fail naturally
  }
}

function validateEntry(entry: unknown): NetworkEntry | undefined {
  if (!entry || typeof entry !== "object") {
    return undefined;
  }

  const e = entry as Partial<NetworkEntry>;

  if (!e.address || !HEX_ADDRESS.test(e.address)) {
    return undefined;
  }

  if (!e.privateKey || !HEX_PRIVATE_KEY.test(e.privateKey)) {
    return undefined;
  }

  registerSecret(e.privateKey);
  return { address: e.address, privateKey: e.privateKey };
}

function parseWalletEntries():
  | { tempo?: NetworkEntry; legacy?: NetworkEntry }
  | undefined {
  const p = walletPath();
  if (!p) {
    return undefined;
  }

  tightenPermissions(p);
  let raw: unknown;

  try {
    raw = JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return undefined;
  }

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }

  const obj = raw as Record<string, unknown>;

  return {
    tempo: validateEntry(obj["tempo"]),
    legacy: validateEntry(obj[LEGACY_WALLET_KEY]),
  };
}

export function loadWallets(): WalletFile | undefined {
  const parsed = parseWalletEntries();
  if (!parsed) {
    return undefined;
  }

  const out: WalletFile = {};

  if (parsed.tempo) {
    out.tempo = parsed.tempo;
  } else if (parsed.legacy) {
    out.tempo = {
      address: parsed.legacy.address,
      privateKey: parsed.legacy.privateKey,
    };
  }

  return out;
}

export function wasTempoAutoMigrated(): boolean {
  const parsed = parseWalletEntries();
  return !!parsed && !parsed.tempo && !!parsed.legacy;
}

export async function fetchServices(): Promise<ServicesInfo> {
  let raw: {
    services?: unknown;
    paymentMethod?: string;
    nextCursor?: string | null;
  };

  try {
    const res = await fetch(`${BACKEND_URL}/services`);

    if (!res.ok) {
      return die(
        ExitCode.BackendError,
        `backend ${BACKEND_URL} returned ${res.status} on /services`,
      );
    }

    raw = (await res.json()) as typeof raw;
  } catch (e) {
    return die(
      ExitCode.Network,
      `cannot reach backend at ${BACKEND_URL}: ${(e as Error).message}`,
    );
  }

  if (!Array.isArray(raw.services)) {
    return die(
      ExitCode.BackendError,
      `backend at ${BACKEND_URL} returned a malformed services array on /services`,
    );
  }

  const services = raw.services.filter(
    (s): s is ServiceEntry =>
      !!s &&
      typeof s === "object" &&
      typeof (s as ServiceEntry).symbol === "string",
  );

  return {
    services,
    nextCursor: raw.nextCursor ?? null,
    paymentMethod: raw.paymentMethod,
  };
}

export function pickWalletEntry(): NetworkEntry {
  const wallets = loadWallets();

  if (!wallets?.tempo) {
    die(ExitCode.NoWallet, "no Tempo wallet — see references/wallet-setup.md");
  }

  return wallets.tempo;
}

export async function checkWallet() {
  const entry = pickWalletEntry();
  await fetchServices();

  try {
    const { privateKeyToAccount } = await loadMppxCore();
    privateKeyToAccount(entry.privateKey);
  } catch (e) {
    die(
      ExitCode.InvalidKey,
      `Tempo private key is not a usable secp256k1 key: ${(e as Error).message}`,
    );
  }

  if (wasTempoAutoMigrated()) {
    process.stderr.write(
      `[skate] Your existing Monad wallet key now also controls ${entry.address} on Tempo — no new wallet needed.\n` +
        `[skate] Note: balances do NOT carry over from Monad. Fund ${entry.address} with the settlement stablecoin on Tempo (chain ${TEMPO_CHAIN_ID}) before paying.\n` +
        `[skate] See references/wallet-setup.md for how to move funds.\n`,
    );
  }

  process.stdout.write(`ok ${entry.address} tempo (backend ${BACKEND_URL})\n`);
  process.exit(ExitCode.Ok);
}
