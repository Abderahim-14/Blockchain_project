# PharmaChain: Pharmaceutical Anti-Counterfeit Verification DApp

ENSIA · Introduction to Blockchain · Mini-project 2026/2027 (topic 2)
Team (G8, Section 2): Abderahim Khefif (lead, front-end) · Hala Boutaya (smart contract) · Wanis Hadj Mohammed (slides, demo video)

**Live:** website <https://blockchain-project-mocha.vercel.app> · contract on Sepolia
[`0xfb28E612b013083e2a376D603A81975e989234Dc`](https://sepolia.etherscan.io/address/0xfb28E612b013083e2a376D603A81975e989234Dc)
· try a box: [Doliprane BX-0007](https://blockchain-project-mocha.vercel.app/verify/0xe9f972e18a5665857db37424c4d2d79efb37797ad497584f8141e24e93fa72f8/BX-0007)

Manufacturers register medicine batches and the hashed serial number of every box. Each handover
(manufacturer → distributor → pharmacy) is confirmed by both sides on-chain. Anyone can scan a box's
QR code and see whether it is **Genuine**, **Unknown** (counterfeit), **Already sold** (copied code),
**Recalled** or **Expired**, plus the batch's full history.

## Repository

```
contracts/        PharmaRegistry.sol (spec in docs/CONTRACT_SPEC.md)
test/             44 Hardhat + Chai tests, 100% coverage
scripts/          deploy.js (contract + actors) · seed.js (demo batches) · wallets/fund/verify (Sepolia)
frontend/         React + Vite + ethers v6 app
data/products.json   demo medicine catalogue
docs/             ARCHITECTURE · CONTRACT_SPEC · PROBLEM_FACTS · REPORT_CONTRACT
```

## Run it locally

Needs Node.js 20+ and MetaMask in Chrome. All blockchain commands run from the **repo root**.

**Terminal 1: local blockchain**
```bash
npm install
npm run node            # Hardhat node on :8545, prints 20 test accounts + private keys
```

**Terminal 2: deploy + demo data**
```bash
npm run deploy          # deploys, approves the 5 actors, writes frontend/src/contract/PharmaRegistry.json
npm run seed            # creates the 3 demo batches, writes frontend/public/serials/
```

**Terminal 3: front-end**
```bash
cd frontend
npm install
npm run dev             # http://localhost:5173
```

**Tests**
```bash
npm test                # 44 tests
npm run coverage        # coverage report
npm run gas             # gas used by each function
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

### Demo data after `npm run deploy` + `npm run seed`
- **Doliprane 1000 mg, lot D2612A** (Sanofi): full journey to Pharmacie El Amel. Serials `BX-0001` to `BX-0020`.
- **Amoxicilline 500 mg, lot A2611B** (Saidal): at the distributor.
- **Ibuprofène 400 mg, lot I2612C** (Saidal): still at the factory, ready to send.

Try `http://localhost:5173/verify/<DolipraneBatchId>/BX-0007`, or open *Labels* on the manufacturer page and scan.

### Scanning with a phone
Phone and laptop on the same Wi-Fi: open `http://<laptop-IP>:5173` on the phone. The verify page reads
the chain at `http://<laptop-IP>:8545`, which works because the node listens on `0.0.0.0`.
The phone camera only works on `https` or `localhost`; over plain Wi-Fi, use the phone's normal camera app
on the printed QR (it opens the verify link directly).

## Deploy on Sepolia (shared network)

On a local node the whole chain lives on one laptop: if it stops, nobody can verify anything. On the
public **Sepolia** test network the contract runs on thousands of independent nodes, and every actor
(regulator, manufacturer, distributor, pharmacy, patient) reaches the same contract from their own
device. Test ETH is free and has no value.

**1. Create the six actor wallets** (test keys, saved in the git-ignored `.env`):
```bash
npm install
npm run wallets          # prints the 6 addresses: regulator, Sanofi, Saidal, Pharma Est, El Amel, Ibn Sina
```

**2. Get test ETH for the regulator.** Paste the Regulator address into a Sepolia faucet, e.g.
[Google Cloud faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) or
[Alchemy faucet](https://www.alchemy.com/faucets/ethereum-sepolia). About 0.05 Sepolia ETH is enough.

**3. Share the ETH, deploy, seed** (each step waits for real blocks, ~12 s each):
```bash
npm run fund:sepolia     # regulator sends each actor enough test ETH for its own gas
npm run deploy:sepolia   # deploys + approves the 5 actors, writes frontend/src/contract/sepolia.json
npm run seed:sepolia     # 3 demo batches, writes frontend/public/serials-sepolia/
```
Then commit `frontend/src/contract/sepolia.json` and `frontend/public/serials-sepolia/` so the hosted
site uses this deployment. To start over, run `deploy:sepolia` and `seed:sepolia` again.

**4. (Optional) Publish the source on Etherscan**, so anyone can read the rules the contract enforces:
put a free `ETHERSCAN_API_KEY` in `.env`, then `npm run verify:sepolia`.

**5. Host the website on Vercel.** New Project → import this GitHub repo → *Root Directory* `frontend`
→ add the environment variable `VITE_NETWORK=sepolia` → Deploy. You get a public `https://` link, so the
phone camera scanner works too. Each push to `main` redeploys it.

To run the site locally against Sepolia: `cd frontend && VITE_NETWORK=sepolia npm run dev`.

**MetaMask for the demo:** import each actor's private key from `.env` (*Add account → Import account*)
and pick the Sepolia network (the site offers to switch). The public RPC used by default is
`https://ethereum-sepolia-rpc.publicnode.com`; set `SEPOLIA_RPC_URL` (scripts) and `VITE_RPC_URL`
(site) to use your own Alchemy or Infura endpoint instead.

## Front-end overview
- `src/lib/chain.js`: contract address/ABI, read-only provider, ID hashing (same formulas as the contract), readable error messages
- `src/lib/wallet.jsx`: MetaMask connection, role detection, transaction helper; every write is dry-run first so reverts show the contract's own error
- `src/lib/data.jsx`: loads batches, actors and every contract event once, refreshes on each new block; all dashboards read from it
- `src/pages/`: Home · Regulator (overview) · Manufacturer · Distributor · Pharmacy (counter) · Verify (public, no wallet) · Scan · BatchHistory · Labels
- Design: Figma file "Blcokchain_project" (screens 00–05); Tailwind tokens in `tailwind.config.js` match its colour styles
- Plaintext serials never go on-chain: batches created in the UI keep them in the browser (for printing labels); only `keccak256(batchId, serial)` is stored.
