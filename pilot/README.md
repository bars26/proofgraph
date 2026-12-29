# ProofGraph Arc Testnet pilot

[Open the pilot](https://proofgraph-arc-pilot.vercel.app/) · [Türkçe](https://proofgraph-arc-pilot.vercel.app/?lang=tr#receipt) · [Counters](https://proofgraph-arc-pilot.vercel.app/?lang=en#stats)

This standalone demo uses the verifier and scoring modules in the parent project. The developer controlled both payment accounts. All job records are examples. The demo never requests a wallet, signs a transaction or accepts a payment.

The browser verifies the recorded signature against the pinned signer and payment terms, checks all four records, recomputes the score and tests an altered copy. It then looks up the existing USDC transaction on Arc Testnet. The edited copy must fail with a signature mismatch. A missing record, network error or mismatched payment cannot count as a completed run. The September comparison data is separate from the signed December snapshot.

## Build and test

With Node 22 or later, install the parent project's dependencies including viem and zod. From this directory run:

    npm install
    npm run bundle
    npm test

Deploy the contents of this folder separately, including the freshly bundled public/app.js, api, lib, package.json and vercel.json. This is a static site with one Node function. Use a private Vercel Blob store connected to this demo only. Keep BLOB_READ_WRITE_TOKEN on the server. The function uses a separate preview counter. The wallet and signing credentials used in checkout are not needed.

Serve public/ locally for the client alone. The optional browser test uses Python Playwright and Chromium. From this folder run python tests/browser.py after installing Playwright and its Chromium browser. Set CHROMIUM_PATH to use an existing executable. This test intercepts both the RPC and activity requests. It does not write to the live counters.

## Measurement limits

GET /api/activity returns only totals. POST accepts one of visit, complete, clear, unclear or problem. The function uses conditional writes to update a single private aggregate. The app stores no IPs, wallet IDs or free text in the counter. As with any web request, infrastructure providers can still process network metadata. The public Arc RPC receives read requests when a check runs.

Daily browser flags use the Europe/Istanbul date. Opening #stats directly only reads counts until a test starts or another section is selected. Counts start with this release. They measure browser-days, successful demo checks and choices, not people, new purchases or independent integrations. Storage clearing, blocked requests, different devices or automated calls can affect these approximate totals. Do not use them as proof of revenue or pilot milestones.
