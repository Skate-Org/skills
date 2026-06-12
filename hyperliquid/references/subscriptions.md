# Hyperliquid WebSocket Reference

- **Mainnet:** `wss://api.hyperliquid.xyz/ws` • **Testnet:** `wss://api.hyperliquid-testnet.xyz/ws`
- **Canonical docs:** <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket>

Everything is JSON. Numeric fields are generally sent as **strings** — parse before arithmetic.

---

## 1. Subscribe / unsubscribe envelope

```json
{ "method": "subscribe",   "subscription": { "type": "<type>", ... } }
{ "method": "unsubscribe", "subscription": { "type": "<type>", ... } }
```

To unsubscribe, resend the identical `subscription` object. Each subscribe is acked:

```json
{ "channel": "subscriptionResponse", "data": { "method": "subscribe", "subscription": { ... } } }
```

Data messages then arrive as `{ "channel": "<type>", "data": <payload> }`.

---

## 2. Public subscriptions (no address)

| `type`           | `subscription` fields                                       | Notes                                                      |
| ---------------- | ----------------------------------------------------------- | ---------------------------------------------------------- |
| `allMids`        | `{ "type": "allMids", "dex": "<dex>" }`                     | `dex` optional (defaults to the perp dex).                 |
| `l2Book`         | `{ "type": "l2Book", "coin": "<coin>" }`                    | Optional `nSigFigs`, `mantissa` for price aggregation.     |
| `trades`         | `{ "type": "trades", "coin": "<coin>" }`                    |                                                            |
| `candle`         | `{ "type": "candle", "coin": "<coin>", "interval": "<i>" }` | Intervals: `1m,3m,5m,15m,30m,1h,2h,4h,8h,12h,1d,3d,1w,1M`. |
| `bbo`            | `{ "type": "bbo", "coin": "<coin>" }`                       | Best bid/offer only.                                       |
| `activeAssetCtx` | `{ "type": "activeAssetCtx", "coin": "<coin>" }`            | Mark price, funding, open interest, etc.                   |

---

## 3. User-scoped subscriptions (require `"user": "0x…"`)

The `user` address is public input — these are read-only feeds, **no signature required**.

| `type`                        | `subscription` fields                                            | Notes                                                     |
| ----------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------- |
| `activeAssetData`             | `{ "type": "activeAssetData", "user": "<addr>", "coin": "<c>" }` | Also needs `coin`.                                        |
| `notification`                | `{ "type": "notification", "user": "<addr>" }`                   |                                                           |
| `webData2`                    | `{ "type": "webData2", "user": "<addr>" }`                       | Frontend-aggregate feed (see note below).                 |
| `orderUpdates`                | `{ "type": "orderUpdates", "user": "<addr>" }`                   | Authoritative order lifecycle.                            |
| `userEvents`                  | `{ "type": "userEvents", "user": "<addr>" }`                     | **Not guaranteed complete** — don't rely on it for state. |
| `userFills`                   | `{ "type": "userFills", "user": "<addr>" }`                      | Optional `aggregateByTime` boolean. Authoritative fills.  |
| `userFundings`                | `{ "type": "userFundings", "user": "<addr>" }`                   |                                                           |
| `userNonFundingLedgerUpdates` | `{ "type": "userNonFundingLedgerUpdates", "user": "<addr>" }`    |                                                           |
| `userTwapSliceFills`          | `{ "type": "userTwapSliceFills", "user": "<addr>" }`             |                                                           |
| `userTwapHistory`             | `{ "type": "userTwapHistory", "user": "<addr>" }`                |                                                           |

> **`webData2` vs `webData3`:** `webData2` is the long-standing name (still in the Python SDK); the current docs page also lists `webData3` as a newer variant of the same frontend-aggregate feed. Use `webData2` unless you specifically need the newer revision. For authoritative account state prefer `userFills` / `orderUpdates`.

---

## 4. Data-message shapes

```json
{
  "channel": "allMids",
  "data": { "mids": { "BTC": "65000.0", "ETH": "3200.5" } }
}
```

```json
{
  "channel": "l2Book",
  "data": {
    "coin": "ETH",
    "levels": [
      [{ "px": "3200.0", "sz": "1.5", "n": 3 }], // bids
      [{ "px": "3200.5", "sz": "2.0", "n": 5 }] // asks
    ],
    "time": 1750000000000
  }
}
```

```json
{
  "channel": "trades",
  "data": [
    {
      "coin": "ETH",
      "side": "B",
      "px": "3200.1",
      "sz": "0.4",
      "hash": "0x…",
      "time": 1750000000000,
      "tid": 123456,
      "users": ["0x…", "0x…"]
    }
  ]
}
```

```json
{
  "channel": "candle",
  "data": [
    {
      "t": 1750000000000,
      "T": 1750000059999,
      "s": "ETH",
      "i": "1m",
      "o": 3200,
      "c": 3201,
      "h": 3202,
      "l": 3199,
      "v": 12.5,
      "n": 42
    }
  ]
}
```

`candle` fields: `t`=open ms, `T`=close ms, `s`=symbol, `i`=interval, `o/c/h/l`=OHLC, `v`=volume, `n`=trade count.

---

## 5. Keepalive

- Client ping: `{ "method": "ping" }` → server pong: `{ "channel": "pong" }`.
- **Idle timeout: 60 seconds** — the server closes any connection it hasn't sent a message to in the last 60s. On quiet subscriptions, ping every ~30s.

---

## 6. `post` method — tunnel info/exchange over WS

```json
{ "method": "post", "id": 1, "request": { "type": "info" | "action", "payload": { ... } } }
```

`method` and a unique `id` are mandatory. Response:

```json
{ "channel": "post", "data": { "id": 1, "response": { "type": "info" | "action" | "error", "payload": { ... } } } }
```

On error, `type` is `"error"` and the payload is a string mirroring the HTTP status/description the equivalent REST call would return. `type: "action"` requests are signed, account-mutating exchange calls — treat as advanced.

---

## 7. Rate limits (WebSocket, per IP)

- Max **10** connections.
- Max **1000** subscriptions.
- Max **10** unique users across user-scoped subscriptions.
- Max **2000** messages/minute across all connections.
- Max **100** simultaneous inflight `post` messages.
- Max **30** new connections/minute.

`post` requests also count against Hyperliquid's address-based request weighting (≈1 request per 1 USDC of cumulative traded volume, with a 10,000-request initial buffer), same as the HTTP `info`/`exchange` endpoints.

Source: <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/rate-limits-and-user-limits>
