# Wallet setup (Tempo via mppx)

Load this file only if `scripts/src/client.ts --check-wallet` exits non-zero.

> **Path convention.** Commands below use `<skill-dir>` as a placeholder for wherever this skill is installed on disk. For Claude Code that's `$CLAUDE_PROJECT_DIR/.claude/skills/skate-skillpay` (or `~/.claude/skills/skate-skillpay` if installed globally); other runtimes use whatever directory their installer drops the skill into.

Skate does not ship its own MPP client. Payments go through the official MPP TypeScript SDK [`mppx`](https://www.npmjs.com/package/mppx), which bundles the Tempo payment method (`import { tempo } from "mppx/client"` — no separate package). The client settles every charge on **Tempo**; the wallet file must contain a `tempo` entry (a pre-Tempo `monad` entry is auto-migrated — see below).

Canonical docs (always prefer these over this file):

- <https://mpp.dev/overview>
- <https://mpp.dev/payment-methods/tempo>
- <https://mpp.dev/sdk/typescript>
- <https://docs.tempo.xyz/quickstart/connection-details>
- <https://docs.tempo.xyz/guide/machine-payments>

## Tempo mainnet

| Chain ID | RPC                     | Native           | Explorer                    |
| -------- | ----------------------- | ---------------- | --------------------------- |
| `4217`   | `https://rpc.tempo.xyz` | none (see below) | <https://explore.tempo.xyz> |

Tempo has **no native gas token** — transaction fees are paid in USD-denominated stablecoins (TIP-20). The backend settles in a USD stablecoin (e.g. pathUSD) on Tempo; the 402 challenge carries the exact token contract address, so the wallet just needs a balance of that token. (Confirm the current settlement token via the explorer or [mpp.dev/payment-methods/tempo](https://mpp.dev/payment-methods/tempo).)

Tempo charges are **pull-mode**: the client signs a TIP-20 transfer and hands the backend the signed transaction, which the backend broadcasts on Tempo. The Tempo fee is paid in the same stablecoin, so **your wallet only needs that stablecoin — no separate gas token.** Signing a charge requires reachability to the Tempo RPC (`https://rpc.tempo.xyz`) to build the transfer (fetch the nonce and fee data, then sign); the backend submits it.

## Migrating from Monad

Skate previously settled on Monad. If you already have a Monad wallet, **you do not need to create a new one**:

- **Same key, same address.** Tempo and Monad are both EVM chains, so your existing private key controls the _same address_ on Tempo. The client auto-derives a `tempo` entry from your `monad` entry — no re-setup, no new file, and nothing is rewritten or deleted on disk.
- **No funds are touched by the migration.** Reusing the key moves nothing; it just lets the same address sign on Tempo. Your old balances stay exactly where they are.
- **Funds do not move automatically.** A token on Monad is a different token on a different chain; balances do not cross over. **Send the settlement stablecoin to your same address on Tempo** (chain `4217`) — via a CEX withdrawal that supports Tempo, or a bridge — before making paid calls. Only move what you're comfortable spending.

## Choosing the right network (avoid signing on the wrong chain)

The client signs a _real_ transfer for whatever chain the backend's challenge declares, so it must target the same network the backend runs. By default it uses Tempo mainnet (`4217`, `https://rpc.tempo.xyz`). If the backend is on testnet, set the environment before running:

| Variable                | Purpose                                              | Default                          |
| ----------------------- | ---------------------------------------------------- | -------------------------------- |
| `TEMPO_CHAIN_ID`        | Chain id to default to (`4217` main / `42431` test)  | `4217`                           |
| `TEMPO_RPC_URL`         | Mainnet RPC                                          | `https://rpc.tempo.xyz`          |
| `TEMPO_TESTNET_RPC_URL` | Testnet RPC (used when a challenge is chain `42431`) | `https://rpc.moderato.tempo.xyz` |

If the client and backend disagree on the chain, a payment simply **fails** (the transfer targets a chain where you have no funds or the backend won't credit it) — it does not lose funds — but fund the chain the backend actually uses to avoid failed calls.

## Exit codes

| Exit | Meaning                                                           | Fix                                                                         |
| ---- | ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 10   | No wallet file found, or no `tempo` (or migratable `monad`) entry | Run setup below                                                             |
| 12   | Private key is hex-valid but not a usable secp256k1 key           | Re-create the entry with a fresh `privateKey` (e.g. from `cast wallet new`) |
| 7    | Backend unreachable                                               | Check your network and retry.                                               |
| 3    | Backend reachable, but its `/services` response was unusable      | Not a wallet problem — see the note below; the fix depends on which case.   |

Exit `3` covers two distinct cases, and the stderr message tells them apart. A non-OK HTTP status means the backend is likely down — retry later. A body this client could not parse (malformed `services`) means the client may be out of date relative to the backend — check for a skill update before retrying.

Funding failures surface later, during the paid request — the request will fail with an error. Fund the wallet on Tempo mainnet per the setup below before making a call.

## Wallet file

Location, resolved in order:

1. `$XDG_CONFIG_HOME/skate-skillpay/wallet.json` (defaults to `~/.config/skate-skillpay/wallet.json` when `XDG_CONFIG_HOME` is unset)
2. `~/.skate-skillpay/wallet.json`

Shape (keyed by network so additional networks slot in side-by-side):

```json
{
  "tempo": {
    "address": "0x…",
    "privateKey": "0x…"
  }
}
```

The `privateKey` is a hex-encoded EOA key consumable by viem's `privateKeyToAccount`. It is used locally to sign Tempo TIP-20 transfers. It never leaves the user's machine. (A pre-existing `monad` entry is reused automatically for Tempo — see migration above.)

## Setup steps

1. **Install the client dependencies** once. The skill ships a `package.json` inside `scripts/` pinning `mppx`, `viem`, and `ws`:

   ```bash
   cd "<skill-dir>/scripts" && npm install
   ```

2. **Create a fresh EOA.** Any EVM-compatible tool works:

   ```bash
   cast wallet new   # Foundry; prints address + private key
   ```

   Or use an existing wallet app that can export a private key.

3. **Write the wallet file:**

   ```bash
   mkdir -p ~/.config/skate-skillpay
   cat > ~/.config/skate-skillpay/wallet.json <<EOF
   {
     "tempo": {
       "address": "0xYourAddress",
       "privateKey": "0xYourPrivateKey"
     }
   }
   EOF
   chmod 600 ~/.config/skate-skillpay/wallet.json
   ```

4. **Fund the wallet.** Send the backend's settlement stablecoin on Tempo mainnet (chain `4217`) to the new address — from an existing wallet, a bridge, or a CEX withdrawal that supports Tempo. You don't need a separate gas token: Tempo fees are paid in the same stablecoin. Only fund what the user is comfortable spending; `GET /services` on the backend lists the current per-request price.

5. **Verify:**

   ```bash
   node --experimental-strip-types \
     "<skill-dir>/scripts/src/client.ts" --check-wallet
   ```

   Exit `0` means the wrapper is ready. If your key was migrated from a Monad entry, this also prints a one-time reminder to fund the address on Tempo.

## Security notes to relay to the user

- The private key lives in a plaintext file. Protect it with `chmod 600` and do not commit it.
- This is hot-wallet territory. Fund only what the user is comfortable spending; treat it as a prepaid card. The client never signs a charge for more than the `--max-price` you pass.
- The Skate backend never sees the private key. It only receives a signed Tempo transfer tied to a specific amount, currency, chain, and recipient, which it then broadcasts.
- Revocation = delete the wallet file (or the network entry). There is no remote kill switch.

If anything on [mpp.dev](https://mpp.dev/) or [docs.tempo.xyz](https://docs.tempo.xyz/) contradicts this file, trust those.
