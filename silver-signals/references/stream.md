# Silver Signals — stream protocol & field catalog

The full wire protocol for the `silver_market` WebSocket stream, reached through the
`skate-skillpay` proxy. Load this when you need the exact subscribe message,
message types, or the meaning of a snapshot field.

## Connection

- Through the proxy: `wss://<backend>/skate-skillpay/ws/proxy/silver_market/ws/stream/SILVER`, opened by the `skate-skillpay` client in `--ws` mode (it attaches the paid `Session` authorization for you).
- The upstream stream is **not public** — it lives behind an operator API key that the proxy injects. There is no free direct path; access is always the paid relay.
- Only the **`SILVER`** (COMEX silver) stream is exposed through `silver_market` (`allowedPathPrefixes: /ws/stream/SILVER`). The upstream also runs `CL` (WTI crude) and `GOLD` (COMEX gold) streams, but they are served by their own services (`cl_market`, `gold_market`), not this one.

## Client → server messages

**Subscribe** (send once on open — the server streams nothing until it arrives):

```json
{ "t": "subscribe", "symbols": ["SILVER"] }
```

**Unsubscribe**:

```json
{ "t": "unsubscribe", "symbols": ["SILVER"] }
```

You may only subscribe to a symbol you are entitled to (paid for). Through `silver_market` that is `SILVER`.

## Server → client messages

Every frame is JSON with a `t` (type) discriminator. Branch on it.

| `t`                    | When                                 | Shape                                                                                                                                                                                                                                         |
| ---------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `snapshot`             | ~1×/second, continuously             | `{ t, data: AlphaSnapshot }` — the payload you care about                                                                                                                                                                                     |
| `subscription`         | after connect and each (un)subscribe | `{ t, active: string[], entitled: string[] }` — ack; ignore                                                                                                                                                                                   |
| `payment-receipt`      | on connect / after a top-up          | `{ t, reference, expiresAt }` — internal; ignore                                                                                                                                                                                              |
| `payment-need-voucher` | shortly before the paid window ends  | `{ t, reason }` — billing is governed by the `skate-skillpay` session, not by you: to keep streaming, run with `--max-topups` so the client extends the same session in place (see SKILL.md "How to connect"); otherwise let the window close |
| `error`                | on a bad/unentitled message          | `{ t, code, message }` — surface `message`                                                                                                                                                                                                    |

### `snapshot` payload (`data`)

```json
{
  "sym": "SILVER",
  "seq": 89012,
  "ts": 1739372400123,
  "health": "ok",
  "fields": {
    "rr25": { "v": 0.0234, "ts": 1739372400100 },
    "rr25_d4h": { "v": -0.0012, "ts": 1739372400100 },
    "skew_signal": { "v": 0.0834, "ts": 1739372400100 },
    "atm_iv": { "v": 0.2712, "ts": 1739372400100 },
    "iv_term_slope": { "v": 0.0045, "ts": 1739372400100 },
    "cme_fwd_mid": { "v": 31.845, "ts": 1739372399987 },
    "cme_hl_basis_bps": { "v": 0.0, "ts": 1739372400100 },
    "signed_flow_10": { "v": 2340.5, "ts": 1739372400100 },
    "imb_5": { "v": 0.0623, "ts": 1739372400100 },
    "funding": { "v": 0.000164, "ts": 1739372400050 },
    "gex_put_wall": { "v": null, "ts": 1739372400100 },
    "gex_call_wall": { "v": null, "ts": 1739372400100 },
    "spot_vs_walls": { "v": null, "ts": 1739372400100 }
  }
}
```

Envelope fields:

| Field    | Type   | Meaning                                                                                                         |
| -------- | ------ | --------------------------------------------------------------------------------------------------------------- |
| `sym`    | string | Instrument — `"SILVER"` (COMEX silver)                                                                          |
| `seq`    | number | Monotonic per-symbol sequence. A gap (`seq` jumps by >1) means a snapshot was dropped in transit                |
| `ts`     | number | Epoch ms when the snapshot was assembled                                                                        |
| `health` | string | `"ok"` = underlying futures quote is fresh (<5s); `"stale_chain"` = stale/missing data, treat fields as suspect |
| `fields` | object | The signals below. Each is a `FieldValue`: `{ "v": number \| null, "ts": number }` with its own freshness `ts`  |

Each snapshot is **complete** — all fields every time, not deltas. `v` is `null` when a field isn't computed yet or is stale.

### Field catalog

| Field              | Unit / range                     | Meaning                                                                                                |
| ------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `rr25`             | vol points                       | 25-delta risk reversal: put IV(0.25Δ) − call IV(0.25Δ). Positive = puts richer (downside fear)         |
| `rr25_d4h`         | vol points                       | Change in `rr25` over a trailing window (velocity of skew). `null` until enough history                |
| `skew_signal`      | [-1, 1]                          | EWMA-smoothed directional tilt. `>0` bullish (calls bid), `<0` bearish (puts bid)                      |
| `atm_iv`           | annualized vol (e.g. 0.27 = 27%) | At-the-money implied vol of the front expiry                                                           |
| `iv_term_slope`    | vol points                       | IV(next expiry) − IV(front expiry). Positive = upward-sloping term structure                           |
| `cme_fwd_mid`      | USD / troy ounce                 | Mid price of the live COMEX silver futures front contract `(bid+ask)/2`                                |
| `cme_hl_basis_bps` | basis points                     | CME↔Hyperliquid basis. Currently hardcoded `0` (placeholder)                                           |
| `signed_flow_10`   | signed contracts                 | Buy-initiated (+) minus sell-initiated (−) futures volume over a 10s trailing window                   |
| `imb_5`            | [-1, 1]                          | Top-5 order-book imbalance `(bidSz−askSz)/(bidSz+askSz)`. `>0` = bid-heavy                             |
| `funding`          | per-interval rate                | Hyperliquid perpetual funding for the corresponding silver perp, polled ~30s. `null` if none is listed |
| `gex_put_wall`     | USD / troy ounce                 | Gamma put wall — **not yet computed** (`null`); pending open-interest pipeline                         |
| `gex_call_wall`    | USD / troy ounce                 | Gamma call wall — **not yet computed** (`null`)                                                        |
| `spot_vs_walls`    | —                                | Spot position relative to the gamma walls — **not yet computed** (`null`)                              |

## Cadence, keepalive, reconnect

- **Cadence:** ~1 snapshot per second. A connected client that stops seeing snapshots for >5s should treat the link as dead.
- **Keepalive:** the upstream relies on transport-level WebSocket ping/pong (handled by the proxy); there is no application ping message to send. The 1 Hz snapshot flow is the liveness signal.
- **Snapshot semantics:** full snapshot each tick (no deltas). On (re)subscribe the server immediately sends the latest snapshot. There is no historical backfill — a reconnect resumes at the current snapshot; use `seq` to detect gaps.

## What the data is

Derived, real-time **alpha signals** for COMEX silver — option skew (`rr25`, `skew_signal`), implied-vol level and term structure (`atm_iv`, `iv_term_slope`), futures microstructure (`signed_flow_10`, `imb_5`), the live forward price (`cme_fwd_mid`), and perp funding (`funding`). It is **not** raw tick data or OHLC bars. Computed from live COMEX (Databento) feeds plus Hyperliquid, emitted once per second.
