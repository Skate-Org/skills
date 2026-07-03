import { ALLOWED_METHODS, ExitCode, die } from "./constants.ts";
import type { Args } from "../types.ts";

export function parseArgs(argv: string[]): Args {
  const out: Args = {
    ws: false,
    stream: false,
    subscribe: [],
    checkWallet: false,
    listServices: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];

    const next = () => {
      const v = argv[++i];
      if (v === undefined) {
        return die(ExitCode.Usage, `missing value for ${a}`);
      }

      return v;
    };

    switch (a) {
      case "--body": {
        out.body = next();
        break;
      }
      case "--check-wallet": {
        out.checkWallet = true;
        break;
      }
      case "--list-services": {
        out.listServices = true;
        break;
      }
      case "--max-price": {
        out.maxPrice = Number(next());
        break;
      }
      case "--method": {
        out.method = next()?.toUpperCase();
        break;
      }
      case "--path": {
        out.path = next();
        break;
      }
      case "--query": {
        out.query = next();
        break;
      }
      case "--service": {
        out.service = next();
        break;
      }
      case "--stream": {
        out.stream = true;
        break;
      }
      case "--ws": {
        out.ws = true;
        break;
      }
      case "--minutes": {
        out.minutes = Number(next());
        break;
      }
      case "--subscribe": {
        out.subscribe.push(next());
        break;
      }
      case "--ping": {
        out.ping = next();
        break;
      }
      case "--ping-interval-sec": {
        out.pingIntervalSec = Number(next());
        break;
      }
      case "--max-messages": {
        out.maxMessages = Number(next());
        break;
      }
      case "--topup-minutes": {
        out.topupMinutes = Number(next());
        break;
      }
      case "--max-topups": {
        out.maxTopups = Number(next());
        break;
      }
      default: {
        die(ExitCode.Usage, `unknown arg: ${a}`);
      }
    }
  }

  return out;
}

export function validateArgs(args: Args) {
  if (!args.service || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(args.service)) {
    return die(ExitCode.Usage, "invalid --service");
  }

  if (!args.method || !ALLOWED_METHODS.has(args.method)) {
    return die(
      ExitCode.Usage,
      `invalid --method (one of ${[...ALLOWED_METHODS].join(",")})`,
    );
  }

  if (!args.path || !args.path.startsWith("/") || args.path.includes("..")) {
    return die(ExitCode.Usage, "invalid --path");
  }

  if (
    typeof args.maxPrice !== "number" ||
    !Number.isFinite(args.maxPrice) ||
    args.maxPrice <= 0
  ) {
    return die(
      ExitCode.Usage,
      "--max-price required and must be a positive finite number",
    );
  }

  if (args.body !== undefined) {
    try {
      JSON.parse(args.body);
    } catch {
      return die(ExitCode.Usage, "--body is not valid JSON");
    }
  }

  if (args.query !== undefined) {
    try {
      const q = JSON.parse(args.query);

      if (typeof q !== "object" || q === null || Array.isArray(q)) {
        throw 0;
      }
    } catch {
      die(ExitCode.Usage, "--query must be a JSON object");
    }
  }
}

export function validateWsArgs(args: Args) {
  if (!args.service || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(args.service)) {
    return die(ExitCode.Usage, "invalid --service");
  }

  if (!args.path || !args.path.startsWith("/") || args.path.includes("..")) {
    return die(ExitCode.Usage, "invalid --path");
  }

  if (
    typeof args.maxPrice !== "number" ||
    !Number.isFinite(args.maxPrice) ||
    args.maxPrice <= 0
  ) {
    return die(
      ExitCode.Usage,
      "--max-price required and must be a positive finite number",
    );
  }

  if (args.minutes === undefined) {
    args.minutes = 1;
  }

  if (
    !Number.isInteger(args.minutes) ||
    args.minutes < 1 ||
    args.minutes > 1440
  ) {
    return die(
      ExitCode.Usage,
      "--minutes must be an integer between 1 and 1440",
    );
  }

  for (const sub of args.subscribe) {
    try {
      JSON.parse(sub);
    } catch {
      return die(ExitCode.Usage, "each --subscribe value must be valid JSON");
    }
  }

  if (
    args.maxMessages !== undefined &&
    (!Number.isInteger(args.maxMessages) || args.maxMessages < 1)
  ) {
    return die(ExitCode.Usage, "--max-messages must be a positive integer");
  }

  if (
    args.maxTopups !== undefined &&
    (!Number.isInteger(args.maxTopups) ||
      args.maxTopups < 0 ||
      args.maxTopups > 1440)
  ) {
    return die(
      ExitCode.Usage,
      "--max-topups must be an integer between 0 and 1440",
    );
  }

  if (
    args.topupMinutes !== undefined &&
    (!Number.isInteger(args.topupMinutes) ||
      args.topupMinutes < 1 ||
      args.topupMinutes > 1440)
  ) {
    return die(
      ExitCode.Usage,
      "--topup-minutes must be an integer between 1 and 1440",
    );
  }

  if (
    args.pingIntervalSec !== undefined &&
    (!Number.isFinite(args.pingIntervalSec) || args.pingIntervalSec <= 0)
  ) {
    return die(ExitCode.Usage, "--ping-interval-sec must be a positive number");
  }
}
