# PharmaChain: smart contract, security and testing

Report sections by Halla (smart contract, tests, scripts). Source: `contracts/PharmaRegistry.sol`,
tests: `test/PharmaRegistry.test.js`, scripts: `scripts/deploy.js` and `scripts/seed.js`.

---

## 1. Contract design

### 1.1 Overview

PharmaChain uses a single Solidity contract, **`PharmaRegistry`** (Solidity 0.8.24). It inherits
OpenZeppelin Contracts v5 `AccessControl`. The contract stores medicine batches, the fingerprints
of their boxes and who holds each batch, and it enforces every business rule itself: the website
only displays data and submits transactions. It holds no tokens and no Ether, and none of its
functions are `payable`.

### 1.2 Actors and roles

| Actor | On-chain role | Allowed actions |
|---|---|---|
| Regulator (ANPP) | `DEFAULT_ADMIN_ROLE`, given to the deployer | Approve or revoke actors, recall any batch |
| Manufacturer | `MANUFACTURER_ROLE` | Register batches and serials, send to a distributor, recall its own batches |
| Distributor | `DISTRIBUTOR_ROLE` | Accept batches, send them to a pharmacy |
| Pharmacy | `PHARMACY_ROLE` | Accept batches, mark boxes as sold |
| Public | none | Read only: `verify`, `getBatch`, events |

Companies can't register themselves. Only the regulator can grant a role (`approveActor`), and
it can only grant one of the three actor roles. The regulator also stores a display name for
each actor (`actorName`), which is what patients see on the verification page.

### 1.3 Data model

```solidity
enum Status { Unknown, Genuine, Sold, Recalled, Expired }

struct Batch {
    string lotNumber;  string productCode;  string productName;
    address manufacturer;
    uint64 mfgDate;  uint64 expiryDate;     // unix seconds
    uint32 quantity; uint32 serialCount;    // boxes in the batch / serials registered so far
    address currentHolder; address pendingHolder;   // pendingHolder = 0 when no transfer is waiting
    bool recalled; string recallReason; bool exists;
}

mapping(bytes32 => Batch)   batches;        // batchId => batch
bytes32[]                   batchIds;       // all batches, in creation order
mapping(bytes32 => bytes32) serialToBatch;  // serialHash => batchId (0 = never registered)
mapping(bytes32 => bool)    sold;           // serialHash => already sold?
mapping(address => string)  actorName;      // display name set by the regulator
```

The data follows how the industry works: quality control, traceability and recalls all happen
at **batch** level (one production run), so the batch record holds the dates, the holder and the
recall flag. Each **box** only needs a link to its batch and a "sold" flag.

### 1.4 Identifiers and privacy

```
batchId    = keccak256(abi.encodePacked(manufacturer, lotNumber))
serialHash = keccak256(abi.encodePacked(batchId, serial))
```

- Including the manufacturer's address in `batchId` means two companies can use the same lot
  number without a collision, and a company can't take over another company's batch.
- **Plaintext serial numbers never go on-chain.** Only their hash is stored. The serial itself is
  printed on the box inside its QR code, and the website hashes it again when the box is scanned.
  Anyone reading the blockchain therefore can't list the valid serials and print copies of them.
- Including `batchId` in the serial hash means the same serial text in two different batches
  gives two different hashes.

### 1.5 Batch lifecycle (chain of custody)

```
registerBatch ─▶ addSerials ─▶ sendBatch ─▶ acceptBatch ─▶ sendBatch ─▶ acceptBatch ─▶ markSold (per box)
 (manufacturer)  (manufacturer)  (manuf.→distributor)   (distributor→pharmacy)          (pharmacy)

recallBatch (manufacturer or regulator) is possible at any time: the batch then freezes.
```

Each handover is a **two-step transfer**. `sendBatch` only records a `pendingHolder`, and custody
moves when that receiver calls `acceptBatch`. Nobody can push a batch onto an actor without that
actor's confirmation, and the history records both the sender and the receiver. The direction is
fixed in the contract: a manufacturer can only send to a distributor, a distributor only to a
pharmacy, and a pharmacy can't send at all.

### 1.6 Verification logic

`verify(serialHash)` is a free `view` function that needs no wallet. It checks, in this order:

| Order | Condition | Result | Meaning for the patient |
|---|---|---|---|
| 1 | Serial hash not registered | **Unknown** | Never registered: likely counterfeit |
| 2 | Batch recalled | **Recalled** | Do not use |
| 3 | `block.timestamp >= expiryDate` | **Expired** | Past its expiry date |
| 4 | Box already sold | **Sold** | Already dispensed: this code was probably copied |
| 5 | otherwise | **Genuine** | Registered and not yet sold |

The most serious problems come first. For example, a recalled box always shows *Recalled*, even
if it was sold. Expiry needs no transaction: the contract compares the expiry date with the
current block time on every call.

**Clone detection (our extension):** a QR code can be photocopied, but a box can only be sold
once. When the pharmacy dispenses the genuine box, `markSold` flags its hash, and every copy of
that code then verifies as *Sold*. This is the same idea as the box "decommissioning" required by
EU Regulation 2016/161.

### 1.7 Events and errors

Each state change emits an event: `ActorApproved`, `ActorRevoked`, `BatchRegistered`,
`SerialsAdded`, `BatchSent`, `BatchAccepted`, `BoxSold` and `BatchRecalled`. The batch IDs and
addresses in them are `indexed`. The public timeline of a batch is rebuilt from these events, so
the contract doesn't need to store a history array.

Failed checks revert with one of **18 custom errors** (for example `NotHolder`, `WrongRecipient`,
`AlreadySold` or `BatchIsRecalled`). The website turns each error name into a readable message.
Custom errors also use less gas than revert strings.

---

## 2. Security

### 2.1 Rules enforced by the contract

Every rule is checked inside the contract. Calling the contract directly, without the website,
doesn't get around any of them.

| Threat | How the contract stops it |
|---|---|
| Fake company registers fake batches | `registerBatch` requires `MANUFACTURER_ROLE`, which only the regulator can grant |
| Counterfeit box with an invented serial | Its hash was never registered, so `verify` returns **Unknown** |
| Genuine QR code copied onto fake boxes | The first sale marks the hash as sold, so copies verify as **Sold**, and `markSold` refuses a second sale (`AlreadySold`) |
| Someone else's batch is moved or stolen | Only the `currentHolder` can call `sendBatch` (`NotHolder`), and only the `pendingHolder` can accept (`NotPendingHolder`) |
| Batch pushed onto an actor without consent | Two-step transfer: custody only moves after `acceptBatch` |
| Batch skips a step in the supply chain | The recipient's role is checked at every step (`WrongRecipient`) |
| Faulty batch keeps circulating | `recallBatch` (manufacturer or regulator) blocks `sendBatch`, `acceptBatch`, `markSold` and `addSerials`, and `verify` shows **Recalled** |
| Expired medicine sold | `sendBatch` and `markSold` revert with `BatchIsExpired`, and `verify` shows **Expired** |
| Extra serials added after the batch leaves the factory | `addSerials` requires the caller to be both the manufacturer and the current holder, and caps the total at `quantity` (`TooManySerials`) |
| Same serial registered twice | `DuplicateSerial`, checked across all batches |
| Same lot registered twice | `DuplicateBatch` |
| Competitor recalls your batch | Only the batch's manufacturer or the regulator can recall it (`NotAuthorized`) |
| Regulator locks itself out by mistake | `revokeActor` only accepts the three actor roles, so the admin role can't be revoked (`InvalidRole`) |
| Records quietly edited or deleted | There is no update or delete function. Once a batch, serial, sale or recall is written, the contract can't change it back |

### 2.2 Secure-coding choices

- **Audited access control:** OpenZeppelin `AccessControl` (`onlyRole`), instead of hand-written
  role checks.
- **Checks before effects:** each function validates everything, then writes state, then emits
  its event. The contract makes no external calls and moves no Ether, so re-entrancy isn't
  possible.
- **Overflow:** Solidity 0.8 reverts on arithmetic overflow, and the serial count is checked
  against `quantity` before it increases.
- **No `payable`, no `selfdestruct`, no upgrade proxy:** the rules can't be changed after
  deployment.
- **Minimal on-chain data:** no personal data, and serial numbers are stored as hashes only.

### 2.3 Limitations (honest assessment)

- **The regulator is trusted.** A single admin key approves every actor. In production this
  should be a multisig wallet or a group of regulators.
- **The first scan of a copy can pass.** A copied code verifies as *Genuine* until the genuine
  box is sold. Clone detection only works after the first sale, as in the EU system.
- **Data is only as good as what goes in.** The contract proves *who* registered a batch and that
  it hasn't changed since. It can't check the physical quality of the medicine, or stop an
  approved manufacturer from lying.
- **Guessable serials can be brute-forced.** The demo seed uses serials like `BX-0001`, which
  makes the stored hashes easy to reverse. Batches created from the website use random 8-character
  serials instead, which is what a real deployment needs.
- **A pharmacy is trusted to sell honestly.** It could mark a box as sold without dispensing it.
  This doesn't create fake boxes, but it would make a genuine one show as *Sold*.
- **`getBatchIds()` returns the whole list.** That is fine for a demo. A production version would
  paginate it, or rebuild the list off-chain from events.
- **`block.timestamp` can drift by a few seconds.** That is irrelevant for expiry dates measured
  in months.
- **Local network only.** The project runs on a Hardhat node (chainId 31337). A public chain would
  add gas fees, and a permissioned chain would also hide batch details from the public.

---

## 3. Testing

### 3.1 Approach

The tests use Hardhat, Mocha and Chai, with `@nomicfoundation/hardhat-toolbox`: `loadFixture` to
reset the chain quickly between tests, `revertedWithCustomError` and `emit().withArgs()` to check
each error and event exactly, and `time.increaseTo` to move the blockchain clock and test expiry.
Three fixtures build the starting state: actors approved, a batch with 5 registered serials still
at the factory, and the same batch delivered to the pharmacy.

### 3.2 Results: 44 tests, all passing

| Group | Tests | What is covered |
|---|---:|---|
| Deployment and roles | 7 | Regulator set at deployment; role constants; approve/revoke and their events; invalid roles rejected; regulator can't revoke its own admin role; non-admins can't approve or revoke |
| Batch registration | 7 | Stored fields and event; `batchId` formula; **pharmacy, distributor and stranger can't register** (the access-control demo); duplicate lot; bad dates; zero quantity; unknown batch |
| Serial numbers | 6 | Hashes stored and counted; only the manufacturer can add them; not after the batch leaves the factory; too many serials; duplicate serials (same or other batch, or inside one call); not on a recalled batch |
| Custody (two-step transfer) | 8 | **Full path** manufacturer → distributor → pharmacy → sold with every event; only the holder can send; wrong recipient role at each step; a pharmacy can't send; only the pending holder can accept; no second send while one is pending; unknown batch; a revoked manufacturer can't send |
| Selling and clone detection | 6 | A box is sold once and its copy shows **Sold**; random serial shows **Unknown**; registered box shows **Genuine**; non-pharmacy can't sell; pharmacy not holding the batch can't sell; unknown serial can't be sold |
| Recall | 6 | Recall by the manufacturer (reason visible) and by the regulator; nobody else can recall; no double recall; a recalled batch can't be accepted, sent or sold; *Recalled* takes priority over *Sold* |
| Expiry | 4 | `verify` shows **Expired** at the expiry date; an expired batch can't be sent; its boxes can't be sold; *Expired* takes priority over *Sold* |
| **Total** | **44** | Each of the 8 write functions is tested against unauthorised callers |

### 3.3 Coverage (`npx hardhat coverage`)

| File | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| PharmaRegistry.sol | **100 %** | **100 %** | **100 %** | **100 %** |

Every line, and both outcomes of every `if`/`require`, runs during the tests.

### 3.4 Gas cost (`hardhat-gas-reporter`, optimizer on with 200 runs)

| Function | Average gas | Notes |
|---|---:|---|
| Deployment | 1,767,686 | One-time, 5.9 % of the block limit |
| `registerBatch` | ~230,000 | Stores the batch strings and fields |
| `addSerials` | ~38,000 + ~23,000 per serial | One new storage slot per box; 5 serials ≈ 153,000 |
| `approveActor` | ~75,400 | Role and name |
| `sendBatch` | ~60,100 | Sets the pending holder |
| `acceptBatch` | ~31,600 | Moves custody |
| `markSold` | ~57,200 | One storage slot per sale |
| `recallBatch` | 57,000 – 77,000 | Depends on the length of the reason |
| `revokeActor` | ~29,100 | |
| `verify`, `getBatch`, `getBatchIds` | 0 for users | `view` functions, read for free |

Registering serials costs the most, at about 23,000 gas per box, because each box needs one new
storage slot. The website uploads serials in chunks of 100 (about 2.3 million gas per
transaction), which stays well under the 30 million block gas limit. Patients pay nothing,
because verification is a free read.

### 3.5 Reproducing the results

```bash
npm install          # repo root
npm test             # 44 tests
npm run coverage     # coverage table + HTML report in coverage/
npm run gas          # tests + gas table
```
