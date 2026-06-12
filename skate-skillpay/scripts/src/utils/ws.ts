import {
  die,
  ExitCode,
  USER_AGENT,
  BACKEND_URL,
  WS_BACKEND_URL,
  MAX_PAYMENT_ATTEMPTS,
  TIME_TO_FIRST_BYTE_MS,
} from "./constants.ts";
import { loadWebSocket } from "./mppx.ts";
import { redactText } from "./redact.ts";
import { describe402 } from "./response.ts";
import { createTempoPayer, type TempoPayer } from "./tempo.ts";
import type { Args } from "../types.ts";
import { fetchServices, pickWalletEntry } from "./wallet.ts";

type SessionInfo = { sessionId: string; remainingMs: number };

async function createSession(
  payer: TempoPayer,
  symbol: string,
  minutes: number,
  getRefusal: () => string | undefined,
  clearRefusal: () => void,
): Promise<SessionInfo> {
  const url = `${BACKEND_URL}/tempo/sessions`;
  let attempt = 0;

  while (true) {
    attempt++;
    clearRefusal();

    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), TIME_TO_FIRST_BYTE_MS);

    let res: Response;
    try {
      res = await payer.fetch(url, {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "user-agent": USER_AGENT,
          "content-type": "application/json",
        },
        body: JSON.stringify({ symbol, minutes }),
      });
    } catch (e) {
      const err = e as Error;
      const networky =
        err.name === "AbortError" ||
        err.name === "TimeoutError" ||
        (err.name === "TypeError" && err.message === "fetch failed");

      return die(
        networky ? ExitCode.Network : ExitCode.PaymentFailed,
        `${networky ? "network" : "payment"} error creating session: ${err.message}`,
      );
    } finally {
      clearTimeout(timeout);
    }

    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        sessionId?: string;
        remainingMs?: number;
      };

      if (!data.sessionId) {
        return die(ExitCode.BackendError, "session response missing sessionId");
      }

      return {
        sessionId: data.sessionId,
        remainingMs: Number(data.remainingMs ?? minutes * 60_000),
      };
    }

    const refusal = getRefusal();
    if (refusal) {
      return die(ExitCode.MaxPriceExceeded, refusal);
    }

    // A receipt header means the charge settled — never retry (would double-pay).
    const charged =
      res.headers.has("payment-receipt") ||
      res.headers.has("x-mpp-amount-paid");
    const reason = await describe402(res);

    if (!charged && res.status === 402 && attempt < MAX_PAYMENT_ATTEMPTS) {
      process.stderr.write(
        `[skate] session payment rejected (${reason}); retrying ` +
          `(attempt ${attempt + 1}/${MAX_PAYMENT_ATTEMPTS})\n`,
      );
      continue;
    }

    return die(
      ExitCode.PaymentFailed,
      charged
        ? `backend reported a charge but returned ${res.status} — not retrying: ${reason}`
        : `backend rejected session payment after ${attempt} attempt(s): ${reason}`,
    );
  }
}

export async function runWs(args: Args) {
  const symbol = args.service!;
  const minutes = args.minutes!;

  const { services } = await fetchServices();

  if (!services.some((s) => s.symbol === symbol)) {
    die(
      ExitCode.Usage,
      `unknown service "${symbol}" — backend supports: ${
        services.map((s) => s.symbol).join(", ") || "(none)"
      }`,
    );
  }

  const entry = pickWalletEntry();

  let refusalReason: string | undefined;
  let paidUsd: number | undefined;

  const payer = await createTempoPayer(entry.privateKey, {
    maxPrice: args.maxPrice!,
    onPay: (usd) => {
      paidUsd = usd;
    },
    onRefuse: (reason) => {
      refusalReason = reason;
    },
  });

  const session = await createSession(
    payer,
    symbol,
    minutes,
    () => refusalReason,
    () => {
      refusalReason = undefined;
    },
  );

  const formatted =
    paidUsd === undefined
      ? "?"
      : paidUsd < 0.01
        ? paidUsd.toFixed(6)
        : paidUsd.toFixed(2);
  process.stderr.write(
    `[skate] paying $${formatted} for a ${minutes}-minute session\n`,
  );

  const WebSocket = await loadWebSocket();
  const url = `${WS_BACKEND_URL}/ws/proxy/${encodeURIComponent(
    symbol,
  )}${args.path}`;

  await new Promise<void>((resolve) => {
    const ws = new WebSocket(url, {
      headers: { Authorization: `Session ${session.sessionId}` },
    });

    let msgCount = 0;
    let settled = false;
    let pingTimer: NodeJS.Timeout | undefined;

    const finish = (code: number, note?: string) => {
      if (settled) {
        return;
      }

      settled = true;
      if (pingTimer) {
        clearInterval(pingTimer);
      }

      if (note) {
        process.stderr.write(note);
      }

      try {
        ws.close();
      } catch {
        // already closing
      }

      resolve();
      process.exit(code);
    };

    ws.on("open", () => {
      for (const sub of args.subscribe) {
        ws.send(sub);
      }

      if (args.ping) {
        const intervalMs = (args.pingIntervalSec ?? 30) * 1000;

        pingTimer = setInterval(() => {
          if (ws.readyState === ws.OPEN) {
            ws.send(args.ping!);
          }
        }, intervalMs);

        pingTimer.unref?.();
      }
    });

    ws.on("message", (data: Buffer | string) => {
      msgCount++;
      const text =
        typeof data === "string" ? data : Buffer.from(data).toString("utf8");

      process.stdout.write(redactText(text) + "\n");

      if (args.maxMessages !== undefined && msgCount >= args.maxMessages) {
        finish(ExitCode.Ok, `[skate] received ${msgCount} message(s)\n`);
      }
    });

    ws.on("close", (code: number, reason: Buffer) => {
      const r = reason?.toString() ?? "";

      finish(
        ExitCode.Ok,
        `[skate] session closed${r ? ` (${redactText(r)})` : ""}\n`,
      );

      void code;
    });

    ws.on("error", (err: Error) => {
      finish(
        ExitCode.Network,
        `[skate] websocket error: ${redactText(err.message)}\n`,
      );
    });

    const fallbackMs = minutes * 60_000 + 15_000;
    setTimeout(() => {
      finish(ExitCode.Ok, `[skate] session window elapsed\n`);
    }, fallbackMs).unref?.();
  });
}
