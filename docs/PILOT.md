# ProofGraph on Arc Testnet

## Walkthrough without funds

1. Open the homepage and compare Solidity Audit with Research. The bundled samples use the production scoring function with simulated counterparties and verifiers at a fixed date. Switch agents, inspect evidence and export a comparison. Evidence volume determines confidence together with the number of distinct verifier addresses. Addresses alone cannot establish independence.
2. Choose **Run demo**. A local example checks synthetic USDC logs, signs the selected result using an ephemeral example identity and verifies the signature. **Test an edited score** changes the result locally and exercises the rejection path. This never creates an onchain transaction.
3. Switch to **Arc Testnet**, enter two to four numeric agent IDs, then compare. These are actual API reads. The registry includes test fixtures. A matched document hash establishes integrity only. A failed request prevents partial rankings. An HTTP 402 stops the comparison without paying.
4. Open **Agent explorer** for the complete scorecard. **Verify receipt** supports a transfer check and a separate signed file check. Demo files cannot pass as testnet proofs.

## Run locally

Use Node 22 or 24 and the locked dependencies. Run `npm ci`, then `npm run dev`. The comparison and example run without wallet configuration. Check the implementation with `node --import tsx --test test/score.ts test/settlement.ts test/pilot.ts` and `npm run build`.

## Optional paid pilot

The procedure below sends one 0.01 test USDC authorization for agent 42, Solidity Audit. The facilitator pays network gas separately. Use dedicated test accounts, a trusted deployment and private environment configuration. Keep every secret out of browser fields, screenshots, repositories and shell history.

- **Server only** — Configure X402_FACILITATOR_PRIVATE_KEY for a testnet-only account with gas, PROOFGRAPH_X402_PAY_TO for the beneficiary and PROOFGRAPH_RECEIPT_PRIVATE_KEY for a separate, unfunded signing identity. Do not expose server keys via NEXT_PUBLIC variables. Without the facilitator the API stays free. Without the receipt key no signed service header is issued.
- **Buyer only** — Set X402_BUYER_PRIVATE_KEY for a separate testnet buyer. Set PROOFGRAPH_BASE_URL, PROOFGRAPH_X402_PAY_TO and PROOFGRAPH_RECEIPT_SIGNER to the trusted deployment URL, independent recipient address and public receipt signer address. Verify all three out of band before proceeding. Never use the Questbook wallet or any production key for this test.
- **Preflight** — Request `/v2/api/score?agent=42&capability=Solidity%20Audit&x402=require` without signing. Expect HTTP 402 and a payment-required header with the agreed terms. Confirm the receipt signer is configured on the server. A free response alone does not test payments.
- **Only after authorizing a purchase**, run `npm run x402:proof -- --pay-test-usdc`. The buyer makes one signed request, checks the returned score, request nonce, payment terms, transaction hash and expected signer, then writes a local JSON file. Review the status of the separate RPC check. An ambiguous timeout or missing file does not rule out settlement. Inspect the transaction before retrying.
- **Review** — Open /v2/receipts, expand the file verifier and supply the JSON file and the independently known public signing address. The browser validates the signature locally, then looks up the transaction and authorization nonce. This step does not initiate any transfers.

## What the checks establish

The server issues a base64 JSON header named `proofgraph-receipt` only on a successful x402 score settlement when configured. Combine its fields with `body`, the unmodified UTF-8 response text. Reformatting the body breaks verification. See src/lib/serviceProof.ts for the domain-separated message and src/lib/issueProof.ts for issuance. The signature binds the chain, USDC contract, amount, payer, recipient, EIP-3009 authorization nonce, settlement hash, agent ID, task, formula and response digest.

A verified file shows what the pinned service signed. It does not prove service quality, delivery to a particular human, a new purchase on every presentation, or finality independently of the public RPC. The CLI checks the buyer's original request. The standalone verifier checks consistency with the signed record. Consumers must store used transaction hashes and nonces durably before granting entitlements. Never authorize access solely from a file.

The current service uses per-instance free quotas and dedicated test keys. Production deployment needs a persistent ledger, key management, monitoring and an independent review.

## Browser wallet test

The optional /v2/wallet-test page checks an EIP-3009 transfer on Arc Testnet between two distinct test accounts controlled by one tester. Fund only the first address using the Circle testnet faucet. The second address is a public recipient address. Never enter private keys or recovery phrases.

The review step reads a public agent 42 score and the payer's balance. The sender authorizes a single 0.01 test USDC transfer, then broadcasts transferWithAuthorization through the wallet and pays gas. The first signature is already an authorization. Rejecting the transaction cannot revoke it. No backend facilitator key is needed. The browser stores public receipt details for the tab and can recheck a downloaded file using the transaction hash. Use the explorer to investigate uncertain results instead of retrying.

The nonce commits to a random salt, the score response digest and the test terms. This proves a payer commitment to bytes. Anyone could supply their own bytes. This flow cannot establish who served the score, an x402 purchase, a distinct customer, or trading volume. Use the separate paid pilot for server-issued receipts.
