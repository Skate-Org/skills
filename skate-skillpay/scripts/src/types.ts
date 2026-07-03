export const PAYMENT_METHODS = ["tempo"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const LEGACY_WALLET_KEY = "monad";

export type Args = {
  body?: string;
  path?: string;
  query?: string;
  method?: string;
  stream: boolean;
  service?: string;
  maxPrice?: number;
  checkWallet: boolean;
  listServices: boolean;

  // WebSocket mode (--ws)
  ws: boolean;
  ping?: string;
  minutes?: number;
  maxTopups?: number;
  subscribe: string[];
  maxMessages?: number;
  topupMinutes?: number;
  pingIntervalSec?: number;
};

export type NetworkEntry = {
  address: `0x${string}`;
  privateKey: `0x${string}`;
};

export type WalletFile = Partial<Record<PaymentMethod, NetworkEntry>>;

export type ServiceEntry = {
  name?: string;
  symbol: string;
  type?: "http" | "ws";
  minPriceUsd?: number;
  allowedPathPrefixes?: string[];
};

export type ServicesInfo = {
  paymentMethod?: string;
  services: ServiceEntry[];
  nextCursor?: string | null;
};
