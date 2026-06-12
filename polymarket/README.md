# polymarket

An agent skill for [Polymarket](https://polymarket.com)'s real-time CLOB **WebSocket market channel** — live order books, price changes, trades, and top-of-book for prediction-market outcomes. Token-id discovery is documented against the public [Gamma](https://gamma-api.polymarket.com) and [CLOB](https://clob.polymarket.com) REST APIs. Drops into any agent runtime that consumes the [`skills`](https://github.com/vercel-labs/skills) format.

The market channel (`wss://ws-subscriptions-clob.polymarket.com/ws/market`) is **public and free** — there is no API key. The skill's primary path is a direct connection. When a runtime can't open an outbound WebSocket to Polymarket (or the user wants a metered, managed relay), the [`skate-skillpay`](../skate-skillpay/) proxy can carry the stream for a per-connection-minute fee in stablecoin, matched against the brand **Polymarket** / symbol `polymarket_ws_market`.

## What's in this folder

```txt
polymarket/
├── SKILL.md                 agent-facing instructions (when/how to use)
├── README.md                this file (human-facing overview)
├── LICENSE
└── references/
    └── market-channel.md    full message catalog + token-id discovery
```

There is no `scripts/` directory — direct connections use any WebSocket client the runtime exposes (`wscat`, the `ws` package, a browser `WebSocket`), and the paid path reuses the `skate-skillpay` client. Nothing Polymarket-specific to compile.

## Install

```bash
npx skills add skate-org/skills --skill polymarket
```

To enable the per-minute paid relay, install [`skate-skillpay`](../skate-skillpay/) alongside it:

```bash
npx skills add skate-org/skills --skill skate-skillpay
```

## Use

Ask your agent for live Polymarket data — _"stream the order book for the 'Bitcoin $150k by June 2026' market"_, _"alert me when Yes on market X crosses $0.60"_, _"show the last trades on this outcome"_. The agent resolves the market's token ids over the Gamma/CLOB REST APIs, opens the WebSocket market channel, subscribes, and relays events. If direct egress isn't available and `skate-skillpay` is installed, it routes the stream through the paid proxy and tells you the per-minute cost first.

## Environment

No environment variables. The market channel is public. The paid path draws from the local Tempo MPP wallet configured for `skate-skillpay` (see that skill's `references/wallet-setup.md`).

## License

See [`LICENSE`](./LICENSE).
