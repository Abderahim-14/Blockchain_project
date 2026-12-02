# PharmaChain: architecture

## Overview

```mermaid
flowchart TB
  subgraph FE["Front-end — React + Vite + ethers v6"]
    REG["Regulator<br/>approve actors · force recall"]
    MAN["Manufacturer<br/>register batch · serials · QR labels · send · recall"]
    DIS["Distributor<br/>accept · forward"]
    PHA["Pharmacy<br/>accept · mark box sold"]
    PUB["Public verify page<br/>/verify/:batchId/:serial<br/>no wallet"]
  end
  MM(["MetaMask<br/>signs transactions"])
  subgraph CHAIN["Hardhat local network · chainId 31337"]
    SC["PharmaRegistry.sol<br/>OpenZeppelin AccessControl<br/>roles · batches · serial hashes · custody · recall · events"]
  end
  OFF[("Off-chain<br/>products.json · plaintext serials for QR labels")]

  REG & MAN & DIS & PHA --> MM -->|write tx| SC
  PUB -->|read calls + events, JsonRpcProvider| SC
  MAN -.-> OFF
```

## Actors and roles

| Actor | On-chain role | Can do |
|---|---|---|
| Regulator (ANPP) | `DEFAULT_ADMIN_ROLE` | Approve/revoke actors, recall any batch |
| Manufacturer | `MANUFACTURER_ROLE` | Register batches + serials, send to a distributor, recall own batches |
| Distributor | `DISTRIBUTOR_ROLE` | Accept batches, send to a pharmacy |
| Pharmacy | `PHARMACY_ROLE` | Accept batches, mark boxes as sold |
| Public | none | Verify a box, read history |

## Lifecycle of a batch

```mermaid
sequenceDiagram
  participant M as Manufacturer
  participant C as PharmaRegistry
  participant D as Distributor
  participant P as Pharmacy
  participant U as Patient
  M->>C: registerBatch(lot, product, dates, qty)
  M->>C: addSerials(batchId, hashes[])
  M->>C: sendBatch(batchId, distributor)
  D->>C: acceptBatch(batchId)
  D->>C: sendBatch(batchId, pharmacy)
  P->>C: acceptBatch(batchId)
  U->>C: verify(serialHash) → Genuine
  P->>C: markSold(serialHash)
  U->>C: verify(same serialHash) → Sold (a copy is flagged)
  M->>C: recallBatch(batchId, reason)
  U->>C: verify(any box) → Recalled
```

## Verification result

`verify(serialHash)` checks, in order: unknown serial → **Unknown** · recalled → **Recalled** ·
expired → **Expired** · sold → **Sold** · otherwise **Genuine**.

## Identifiers and privacy

- `batchId = keccak256(manufacturer, lotNumber)`
- `serialHash = keccak256(batchId, serial)`: only the hash goes on-chain; plaintext serials are printed on boxes.
- No personal data, tokens or payments on-chain.

## Technologies

| Layer | Choice |
|---|---|
| Smart contract | Solidity 0.8.24, OpenZeppelin Contracts v5 |
| Framework / tests | Hardhat, Mocha + Chai, hardhat coverage |
| Network | Hardhat local node (31337) |
| Front-end | React 18, Vite, React Router, ethers v6, Tailwind CSS |
| Wallet | MetaMask |
| QR | qrcode.react (generate), html5-qrcode (scan) |

## Repository layout

```
contracts/   scripts/   test/     Halla: contract, deploy/seed, tests
frontend/                         Abderahim: React app
data/products.json                demo medicine catalogue
docs/                             ARCHITECTURE · CONTRACT_SPEC · PROBLEM_FACTS
```

Full contract interface: [CONTRACT_SPEC.md](CONTRACT_SPEC.md)
