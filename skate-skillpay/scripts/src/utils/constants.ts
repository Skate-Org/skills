import { redactText } from "./redact.ts";

export const MAX_PAYMENT_ATTEMPTS = 3;
export const TIME_TO_FIRST_BYTE_MS = 30_000;

export const TOPUP_LEAD_MS = 15_000;
export const USER_AGENT = "skate-skillpay/0.3.0";

export const BACKEND_URL = "https://api2.skatechain.org/skate-skillpay";
export const WS_BACKEND_URL = BACKEND_URL.replace(/^http/, "ws");

export const TEMPO_MAINNET_CHAIN_ID = 4217;
export const TEMPO_TESTNET_CHAIN_ID = 42431;

export const TEMPO_CHAIN_ID =
  Number(process.env.TEMPO_CHAIN_ID) || TEMPO_MAINNET_CHAIN_ID;
export const TEMPO_RPC_URL =
  process.env.TEMPO_RPC_URL ?? "https://rpc.tempo.xyz";
export const TEMPO_TESTNET_RPC_URL =
  process.env.TEMPO_TESTNET_RPC_URL ?? "https://rpc.moderato.tempo.xyz";

export const ALLOWED_METHODS = new Set([
  "GET",
  "PUT",
  "POST",
  "PATCH",
  "DELETE",
]);

export const ExitCode = {
  Ok: 0,
  Usage: 2,
  Network: 7,
  NoWallet: 10,
  InvalidKey: 12,
  BackendError: 3,
  PaymentFailed: 5,
  MaxPriceExceeded: 4,
} as const;

export function die(code: number, msg: string): never {
  process.stderr.write(`skate-skillpay: ${redactText(msg)}\n`);
  process.exit(code);
}
