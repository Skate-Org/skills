# crude-oil-signals

An agent skill for **Crude Oil Signals** — a real-time WebSocket feed of derived WTI crude-oil (`CL`) alpha signals: option skew (25-delta risk reversal), implied volatility and term structure, futures order-flow and book imbalance, the live CME forward mid price, and Hyperliquid funding. A full snapshot is pushed roughly once per second. Drops into any agent runtime that consumes the [`skills`](https://github.com/vercel-labs/skills) format.

Unlike the public market feeds in this repo, **this stream is not public** — it sits behind an operator-held API key. The only way to consume it is the metered [`skate-skillpay`](../skate-skillpay/) relay, which carries the stream for a per-connection-minute fee in stablecoin, matched against the brand **Crude Oil Signals** / symbol `cl_market`. There is no free direct path.

It is a **derived-signal** feed — not raw ticks, order books, or OHLC bars. For a plain crude price or history, use a market-data API instead (e.g. the `alphavantage` skill's `WTI`/`BRENT` functions).

## What's in this folder

```txt
crude-oil-signals/
├── SKILL.md                agent-facing instructions (when/how to use)
├── README.md               this file (human-facing overview)
├── LICENSE
└── references/
    └── stream.md           subscribe message, every server message type, full field catalog
```

There is no `scripts/` directory — the paid path reuses the `skate-skillpay` client; nothing here to compile.

## Install

```bash
npx skills add skate-org/skills --skill crude-oil-signals
```

This feed is paid-only, so install [`skate-skillpay`](../skate-skillpay/) alongside it:

```bash
npx skills add skate-org/skills --skill skate-skillpay
```

## Use

Ask your agent for live crude-oil signals — _"watch crude oil skew for 3 minutes"_, _"what's WTI implied vol and term slope right now"_, _"is futures flow buy- or sell-heavy on crude"_. The agent confirms the per-minute cost, opens the paid session through `skate-skillpay`, subscribes to `CL`, and relays each `snapshot` message. Every connection bills per minute, so the agent quotes the cost before connecting. For open-ended watches the agent can buy one minute and auto-extend the same session with per-minute top-ups (`--topup-minutes`/`--max-topups`), so you only pay for the minutes actually used.

## Environment

No environment variables of its own. The paid path draws from the local Tempo MPP wallet configured for `skate-skillpay` (see that skill's [`references/wallet-setup.md`](../skate-skillpay/references/wallet-setup.md)).

## License

See [`LICENSE`](./LICENSE).
