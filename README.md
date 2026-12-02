# PharmaChain: Pharmaceutical Anti-Counterfeit Verification DApp

ENSIA · Introduction to Blockchain · Mini-project 2026/2027 (topic 2)
Team: Abderahim Khefif (lead, front-end) · Halla (smart contract) · Wanis (report, slides, demo video)

Manufacturers register medicine batches and the hashed serial number of every box. Each handover
(manufacturer → distributor → pharmacy) is confirmed by both sides on-chain. Anyone can scan a box's
QR code and see whether it is **Genuine**, **Unknown** (counterfeit), **Already sold** (copied code),
**Recalled** or **Expired**, plus the batch's full history.

## Repository

```
contracts/        PharmaRegistry.sol: Halla (spec in docs/CONTRACT_SPEC.md)
test/             Hardhat tests: Halla
scripts/          deploy + seed: Halla
frontend/         React + Vite + ethers v6 app: Abderahim
dev-chain/        TEMPORARY stand-in contract + seed so the front-end runs today; delete once Halla's is ready
data/products.json   demo medicine catalogue
docs/             CONTRACT_SPEC.md (what the contract must do) · PROBLEM_FACTS.md (sources for report)
```

## Run it locally

Needs Node.js 20+ and MetaMask in Chrome.

**Terminal 1: local blockchain**
```bash
cd dev-chain            # later: the repo root, with Halla's Hardhat project
npm install
npm run node            # Hardhat node on :8545, prints 20 test accounts + private keys
```

**Terminal 2: deploy + demo data**
```bash
cd dev-chain
npm run deploy          # writes frontend/src/contract/PharmaRegistry.json and public/serials/
```

**Terminal 3: front-end**
```bash
cd frontend
npm install
npm run dev             # http://localhost:5173
```

### MetaMask setup (once)
1. Add network: **Hardhat Local**, RPC `http://127.0.0.1:8545`, chain ID `31337`, symbol ETH
   (the app also offers to add it when you click *Connect wallet*).
2. Import accounts #0 to #5 using the private keys printed by `npm run node`:

| # | Actor | Dashboard |
|---|---|---|
| 0 | ANPP — regulator | /regulator |
| 1 | Sanofi Algérie (Manufacturer) | /manufacturer |
| 2 | Saidal (Manufacturer) | /manufacturer |
| 3 | Pharma Est — distributor | /distributor |
| 4 | Pharmacie El Amel, Bab Ezzouar (Pharmacy) | /pharmacy |
| 5 | Pharmacie Ibn Sina, Hydra (Pharmacy) | /pharmacy |

3. **Every time you restart the node:** MetaMask → Settings → Advanced → *Clear activity tab data*
   (otherwise it reuses old nonces and transactions fail).

### Demo data after `npm run deploy`
- **Doliprane 1000 mg, lot D2612A** (Sanofi): full journey to Pharmacie El Amel. Serials `BX-0001` to `BX-0020`.
- **Amoxicilline 500 mg, lot A2611B** (Saidal): at the distributor.
- **Ibuprofène 400 mg, lot I2612C** (Saidal): still at the factory, ready to send.

Try `http://localhost:5173/verify/<DolipraneBatchId>/BX-0007`, or open *Labels* on the manufacturer page and scan.

### Scanning with a phone
Phone and laptop on the same Wi-Fi: open `http://<laptop-IP>:5173` on the phone. The verify page reads
the chain at `http://<laptop-IP>:8545`, which works because the node listens on `0.0.0.0`.
The phone camera only works on `https` or `localhost`; over plain Wi-Fi, use the phone's normal camera app
on the printed QR (it opens the verify link directly).

## Front-end overview
- `src/lib/chain.js`: contract address/ABI, read-only provider, ID hashing (same formulas as the contract), readable error messages
- `src/lib/wallet.jsx`: MetaMask connection, role detection, transaction helper; every write is dry-run first so reverts show the contract's own error
- `src/lib/data.jsx`: loads batches, actors and every contract event once, refreshes on each new block; all dashboards read from it
- `src/pages/`: Home · Regulator (overview) · Manufacturer · Distributor · Pharmacy (counter) · Verify (public, no wallet) · Scan · BatchHistory · Labels
- Design: Figma file "Blcokchain_project" (screens 00–05); Tailwind tokens in `tailwind.config.js` match its colour styles
- Plaintext serials never go on-chain: batches created in the UI keep them in the browser (for printing labels); only `keccak256(batchId, serial)` is stored.
