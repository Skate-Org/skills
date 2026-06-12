# Polymarket CLOB WebSocket — Market Channel Reference

Public, no-auth real-time feed for prediction-market order books and trades.

- **Endpoint:** `wss://ws-subscriptions-clob.polymarket.com/ws/market`
- **Canonical docs:** <https://docs.polymarket.com/developers/CLOB/websocket/wss-overview> and `/market-channel`

All prices and sizes are sent as **strings**. `timestamp` is a Unix-**milliseconds** string. Branch every payload on its `event_type` field.

---

## 1. Subscribing

Send this **immediately on open** (the connection delivers nothing until you subscribe):

```json
{
  "assets_ids": ["<token_id_1>", "<token_id_2>"],
  "type": "market",
  "custom_feature_enabled": true
}
```

| Field                    | Type           | Notes                                                                                          |
| ------------------------ | -------------- | ---------------------------------------------------------------------------------------------- |
| `assets_ids`             | string[]       | ERC-1155 outcome token ids to watch (note the plural field name).                              |
| `type`                   | string         | `"market"`.                                                                                    |
| `custom_feature_enabled` | boolean (opt.) | `true` → also receive `best_bid_ask`, `new_market`, `market_resolved`. Omit for the base feed. |

No `auth` object — that is only for the private `/ws/user` channel. You can change the watch set after connecting by sending a message with an `operation` field (`"subscribe"` / `"unsubscribe"`).

**Keepalive:** send the literal text `PING` (not JSON) on a ~10-second heartbeat; the server replies `PONG`. (Polymarket's own docs are slightly inconsistent on the exact cadence — a 10s client ping is the safe documented behavior; verify against a live connection if exact timing matters.)

---

## 2. Discovering token ids (REST)

A binary market has a `conditionId` (the on-chain CTF condition — the `market` field in WS events) and **two** ERC-1155 positional token ids, one per outcome. Those token ids are what you subscribe to.

**Gamma API** — `GET https://gamma-api.polymarket.com/markets`

| Query param         | Purpose                            |
| ------------------- | ---------------------------------- |
| `active=true`       | Only currently tradable markets    |
| `closed=false`      | Exclude resolved/closed markets    |
| `slug=<slug>`       | Look up one market by its URL slug |
| `tag_id=<id>`       | Filter by category tag             |
| `limit`/`offset`    | Pagination                         |
| `order`/`ascending` | Sort                               |

Each market returns `clobTokenIds`, a JSON-encoded array: **index 0 = Yes token, index 1 = No token**, paired 1:1 with the `outcomes` / `outcomePrices` arrays. Single market: `.../markets/{id}` or `?slug=<slug>`.

**CLOB REST** — `GET https://clob.polymarket.com/markets` (paginate via `next_cursor`) and `.../sampling-markets`. Each market object lists `tokens: [{ token_id, outcome, price }, ...]`. Per-token reads without subscribing:

```
GET https://clob.polymarket.com/price?token_id=<id>&side=buy|sell
GET https://clob.polymarket.com/book?token_id=<id>
```

---

## 3. Event types

### `book` — full L2 snapshot

Sent on subscribe, and re-sent whenever a trade changes the book.

```json
{
  "event_type": "book",
  "asset_id": "65818619657568813474341868652308942079804919287380422192892211131408793125422",
  "market": "0xbd31dc8a20211944f6b70f31557f1001557b59905b7738480ca09bd4532f84af",
  "bids": [{ "price": ".48", "size": "30" }],
  "asks": [{ "price": ".52", "size": "25" }],
  "timestamp": "123456789000",
  "hash": "0x0..."
}
```

### `price_change` — book deltas

Emitted when orders are placed or cancelled. Deltas are **batched** per market in a `price_changes` array; each entry carries its own `asset_id`.

```json
{
  "event_type": "price_change",
  "market": "0x5f65177b394277fd294cd75650044e32ba009a95022d88a0c1d565897d72f8f1",
  "price_changes": [
    {
      "asset_id": "71321045679252212594626385532706912750332728571942532289631379312455583992563",
      "price": "0.5",
      "size": "200",
      "side": "BUY",
      "hash": "56621a121a47ed9333273e21c83b660cff37ae50",
      "best_bid": "0.5",
      "best_ask": "1"
    }
  ],
  "timestamp": "1757908892351"
}
```

### `tick_size_change` — minimum tick changed

Fires when the book price crosses > 0.96 or < 0.04. **Orders using the old tick size are rejected afterward.**

```json
{
  "event_type": "tick_size_change",
  "asset_id": "65818619657568813474341868652308942079804919287380422192892211131408793125422",
  "market": "0xbd31dc8a20211944f6b70f31557f1001557b59905b7738480ca09bd4532f84af",
  "old_tick_size": "0.01",
  "new_tick_size": "0.001",
  "timestamp": "100000000"
}
```

### `last_trade_price` — a match occurred

```json
{
  "event_type": "last_trade_price",
  "asset_id": "114122071509644379678018727908709560226618148003371446110114509806601493071694",
  "market": "0x6a67b9d828d53862160e470329ffea5246f338ecfffdf2cab45211ec578b0347",
  "price": "0.456",
  "side": "BUY",
  "size": "219.217767",
  "fee_rate_bps": "0",
  "timestamp": "1750428146322"
}
```

---

## 4. Extra events (require `custom_feature_enabled: true`)

### `best_bid_ask` — top of book + spread

```json
{
  "event_type": "best_bid_ask",
  "market": "0x0005c0...",
  "asset_id": "85354956...",
  "best_bid": "0.73",
  "best_ask": "0.77",
  "spread": "0.04",
  "timestamp": "1766789469958"
}
```

### `new_market`

Fields: `id`, `question`, `market`, `slug`, `assets_ids` (array), `outcomes` (array), `active`, `timestamp`.

### `market_resolved`

Fields: `id`, `market`, `winning_asset_id`, `winning_outcome`, `timestamp`.

---

## 5. The private `/ws/user` channel (out of scope)

`wss://.../ws/user` delivers per-account order/trade lifecycle events and **requires an `auth` object** with L2 API credentials (`apiKey`, `secret`, `passphrase`) derived from the operator's wallet. Because it is account-scoped and credential-bearing, it cannot be served by a shared public proxy and is not covered by this skill.

---

## Notes / uncertainties

- The exact `PING`/`PONG` cadence is documented inconsistently by Polymarket; a ~10s client heartbeat is the reliable choice.
- The no-subscribe idle timeout exists but is not numerically documented — always subscribe right after open.
- The Yes=index 0 / No=index 1 ordering of `clobTokenIds` is from Polymarket's market-data docs and is consistent across their SDK examples.
