import {
  TEMPO_RPC_URL,
  TEMPO_CHAIN_ID,
  TEMPO_TESTNET_RPC_URL,
  TEMPO_TESTNET_CHAIN_ID,
} from "./constants.ts";
import { loadTempoSdk } from "./mppx.ts";
import { extractChallengeAmount } from "./response.ts";

function rpcFor(chainId: number): string {
  return chainId === TEMPO_TESTNET_CHAIN_ID
    ? TEMPO_TESTNET_RPC_URL
    : TEMPO_RPC_URL;
}

function tempoChain(chainId: number) {
  return {
    id: chainId,
    name: `Tempo ${chainId}`,
    rpcUrls: { default: { http: [rpcFor(chainId)] } },
    nativeCurrency: { name: "pathUSD", symbol: "pathUSD", decimals: 6 },
  } as const;
}

export type TempoPayer = {
  address: `0x${string}`;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
};

export type TempoPayerOptions = {
  maxPrice: number;
  onPay: (usd: number) => void;
  onRefuse: (reason: string) => void;
};

export async function createTempoPayer(
  privateKey: `0x${string}`,
  opts: TempoPayerOptions,
): Promise<TempoPayer> {
  const { Mppx, tempo, privateKeyToAccount, createWalletClient, http } =
    await loadTempoSdk();

  const account = privateKeyToAccount(privateKey);

  const makeClient = (chainId?: number) => {
    const id = chainId ?? TEMPO_CHAIN_ID;
    return createWalletClient({
      account,
      chain: tempoChain(id),
      transport: http(rpcFor(id)),
    });
  };

  const mppx = Mppx.create({
    polyfill: false,
    methods: [
      tempo.charge({
        account,
        mode: "pull",
        getClient: ({ chainId }: { chainId?: number }) => makeClient(chainId),
      }),
    ],
    onChallenge: async (
      challenge: unknown,
      helpers: { createCredential: () => Promise<string> },
    ) => {
      const usd = extractChallengeAmount(challenge);

      if (!Number.isFinite(usd) || usd <= 0) {
        opts.onRefuse("unparseable challenge amount");
        return undefined;
      }

      if (usd > opts.maxPrice) {
        opts.onRefuse(
          `challenge $${usd} exceeds --max-price $${opts.maxPrice}`,
        );
        return undefined;
      }

      opts.onPay(usd);
      return helpers.createCredential();
    },
  });

  return {
    address: account.address,
    fetch: (url, init) => mppx.fetch(url, init),
  };
}
