import { ExitCode, die } from "./constants.ts";

export async function loadMppxCore() {
  try {
    const mppx = await import("mppx/client");
    const viem = await import("viem/accounts");

    return { Mppx: mppx.Mppx, privateKeyToAccount: viem.privateKeyToAccount };
  } catch (e) {
    die(
      ExitCode.PaymentFailed,
      `mppx/viem not installed — run \`npm install\` in scripts/: ${
        (e as Error).message
      }`,
    );
  }
}

export async function loadTempoSdk() {
  try {
    const viem = await import("viem");
    const mppx = await import("mppx/client");
    const viemAccounts = await import("viem/accounts");

    return {
      http: viem.http,
      Mppx: mppx.Mppx,
      tempo: mppx.tempo,
      createWalletClient: viem.createWalletClient,
      privateKeyToAccount: viemAccounts.privateKeyToAccount,
    };
  } catch (e) {
    die(
      ExitCode.PaymentFailed,
      `mppx/viem not installed — run \`npm install\` in scripts/: ${
        (e as Error).message
      }`,
    );
  }
}

export async function loadWebSocket() {
  try {
    const mod = await import("ws");

    return (mod.default ?? mod.WebSocket) as typeof import("ws").WebSocket;
  } catch (e) {
    die(
      ExitCode.Network,
      `ws not installed — run \`npm install\` in scripts/: ${
        (e as Error).message
      }`,
    );
  }
}
