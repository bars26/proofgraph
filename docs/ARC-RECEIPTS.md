# Check a ProofGraph score payment on Arc Testnet

An agent comparing three Solidity auditors might request three scores. A client that counts every transaction hash in a response can overstate the number or value of settled transfers. ProofGraph checks each receipt independently of the API response.

## Try it without a wallet

1. Start the app with `npm run dev`. Open [the receipt checker](http://localhost:3000/v2/receipts) from the V2 header.
2. Select **Exact payment**. The offline example passes the same log checks as a network receipt.
3. Select **Half payment**. The amount check now fails. Both examples are synthetic and generate no network traffic to Arc.
4. For a real check, paste an existing public Arc Testnet transaction hash, the buyer address and the expected recipient from the trusted quote. The facilitator paying gas can differ from the buyer. Confirm the recipient independently. The browser reads the chain ID and transaction receipt from the [public RPC](https://rpc.testnet.arc.network). Only a successful match links to Arcscan.

No private key, signature or new transaction is required for these steps.

## Scope

- Check chain ID 5042002, matching transaction hash, success and a direct call to Arc USDC at `0x3600000000000000000000000000000000000000`.
- Require one ERC-3009 AuthorizationUsed event for the buyer and one ERC-20 Transfer from that buyer to the expected recipient emitted by Arc USDC. Check 10,000 base units at six decimals for a 0.01 USDC quote. Ignore removed logs and unrelated contracts. Native gas uses a different decimal scale.
- Treat missing receipts, invalid fields, unsupported payment paths and RPC failures separately from a match. A retry is a read. Do not automatically submit another payment.
- The checker trusts the configured RPC. It does not check finality independently, infer the merchant's identity or authenticate the original quote. Relayed router and batched transfers are out of scope.
- A transfer with the right terms could have been made for another purchase. This is a reconciliation aid. Never use it to unlock a paid response or as a measure of revenue, customer count, agent quality or service delivery.

## Buyer demo

The existing [x402 buyer demo](V2.5.md) can **spend test USDC** when run with keys. Set `PROOFGRAPH_X402_PAY_TO` in the buyer shell to the independently known public recipient to enable reconciliation. The variable controls verification after the transaction. It does not enforce the signing policy. Only run the buyer against a trusted endpoint.

The demo counts each matched hash once per invocation, reports missing or unverifiable receipts separately and excludes gas from the total. The counter resets between invocations. Score ranking stays independent of the payment status.

## Run offline tests

```sh
node --import tsx --test test/score.ts test/settlement.ts
```

## Next experiment

Bind a fresh request ID, expected authorization nonce, agent ID, capability, formula version, response digest and transaction hash into a signed service receipt. Let the buyer independently compare the returned data with the digest and test replay across requests. A signed receipt would attest to what the service issued. An independent buyer acknowledgement would provide separate evidence of delivery.
