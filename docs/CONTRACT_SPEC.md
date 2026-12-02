# PharmaRegistry.sol: contract spec

Decided by Abderahim, implemented by Halla. The front-end is built against exactly these
names, so **tell Abderahim before changing any name, argument or event**.

- Solidity `^0.8.24`, OpenZeppelin Contracts v5 `AccessControl`
- One contract: `contracts/PharmaRegistry.sol`
- Local Hardhat network only (chainId 31337). No tokens, no `payable`, no money.

---

## 1. Roles

| Role | Constant | Who |
|---|---|---|
| Regulator | `DEFAULT_ADMIN_ROLE` | Deployer. Approves actors, can force a recall |
| Manufacturer | `MANUFACTURER_ROLE = keccak256("MANUFACTURER_ROLE")` | Registers batches and serials, sends batches, recalls |
| Distributor | `DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE")` | Accepts batches, forwards them to pharmacies |
| Pharmacy | `PHARMACY_ROLE = keccak256("PHARMACY_ROLE")` | Accepts batches, marks boxes as sold |
| Public | none | Read-only (`verify`, `getBatch`, events) |

The role constants must be `public` so the front-end can read them.

## 2. Data

```solidity
enum Status { Unknown, Genuine, Sold, Recalled, Expired }

struct Batch {
    string  lotNumber;
    string  productCode;     // id from data/products.json, e.g. "PARA-1000-TAB"
    string  productName;     // e.g. "Doliprane 1000 mg, tablets"
    address manufacturer;
    uint64  mfgDate;         // unix seconds
    uint64  expiryDate;      // unix seconds
    uint32  quantity;        // number of boxes in the batch
    uint32  serialCount;     // serials added so far (<= quantity)
    address currentHolder;
    address pendingHolder;   // address(0) when no transfer is waiting
    bool    recalled;
    string  recallReason;
    bool    exists;
}

mapping(bytes32 => Batch)   batches;          // batchId => batch
bytes32[]                   batchIds;         // every batchId, in creation order
mapping(bytes32 => bytes32) public serialToBatch;  // serialHash => batchId (0 = unknown)
mapping(bytes32 => bool)    public sold;           // serialHash => sold?
mapping(address => string)  public actorName;      // display name set by the regulator
```

**IDs (the front-end computes them the same way):**

```solidity
batchId    = keccak256(abi.encodePacked(manufacturer, lotNumber));   // (address, string)
serialHash = keccak256(abi.encodePacked(batchId, serial));           // (bytes32, string)
```

Plaintext serial numbers **never** go on-chain, only `serialHash`.

## 3. Functions

### Regulator

| Function | Rules |
|---|---|
| `approveActor(address account, bytes32 role, string name)` | only `DEFAULT_ADMIN_ROLE`; `role` must be one of the 3 actor roles; grants the role, stores `actorName[account] = name`; emits `ActorApproved` |
| `revokeActor(address account, bytes32 role)` | only `DEFAULT_ADMIN_ROLE`; revokes the role; emits `ActorRevoked` |

### Manufacturer

| Function | Rules |
|---|---|
| `registerBatch(string lotNumber, string productCode, string productName, uint64 mfgDate, uint64 expiryDate, uint32 quantity) returns (bytes32 batchId)` | only `MANUFACTURER_ROLE`; `batchId` not already used; `expiryDate > mfgDate`; `expiryDate > block.timestamp`; `quantity > 0`; holder = caller; push to `batchIds`; emits `BatchRegistered` |
| `addSerials(bytes32 batchId, bytes32[] serialHashes)` | caller is the batch's manufacturer **and** still the current holder; not recalled; `serialCount + length <= quantity`; each hash not already registered; emits `SerialsAdded` |

### Custody (two-step transfer)

| Function | Rules |
|---|---|
| `sendBatch(bytes32 batchId, address to)` | caller is `currentHolder`; no pending transfer; not recalled; not expired; **manufacturer can only send to a distributor, distributor can only send to a pharmacy**, pharmacy cannot send; sets `pendingHolder = to`; emits `BatchSent` |
| `acceptBatch(bytes32 batchId)` | caller is `pendingHolder`; not recalled; moves `currentHolder`, clears `pendingHolder`; emits `BatchAccepted` |

### Pharmacy

| Function | Rules |
|---|---|
| `markSold(bytes32 serialHash)` | only `PHARMACY_ROLE`; serial known; caller is the batch's `currentHolder`; not recalled; not expired; not already sold; sets `sold = true`; emits `BoxSold` |

### Recall

| Function | Rules |
|---|---|
| `recallBatch(bytes32 batchId, string reason)` | caller is the batch's manufacturer **or** the regulator; batch exists; not already recalled; emits `BatchRecalled` |

### Views (used by the front-end)

| Function | Returns |
|---|---|
| `getBatch(bytes32 batchId) view returns (Batch)` | the struct (reverts `UnknownBatch` if missing) |
| `getBatchIds() view returns (bytes32[])` | every batchId (fine for a demo) |
| `verify(bytes32 serialHash) view returns (Status status, bytes32 batchId)` | see order below |

**`verify` order:** unknown serial → `Unknown`; batch recalled → `Recalled`;
`block.timestamp >= expiryDate` → `Expired`; sold → `Sold`; otherwise `Genuine`.

## 4. Events

```solidity
event ActorApproved(address indexed account, bytes32 indexed role, string name);
event ActorRevoked(address indexed account, bytes32 indexed role);
event BatchRegistered(bytes32 indexed batchId, address indexed manufacturer, string lotNumber, string productName);
event SerialsAdded(bytes32 indexed batchId, uint256 count);
event BatchSent(bytes32 indexed batchId, address indexed from, address indexed to);
event BatchAccepted(bytes32 indexed batchId, address indexed from, address indexed to);
event BoxSold(bytes32 indexed batchId, bytes32 indexed serialHash, address indexed pharmacy);
event BatchRecalled(bytes32 indexed batchId, address indexed by, string reason);
```

The public page rebuilds each batch's timeline from these events.

## 5. Custom errors

The front-end turns these names into readable messages, so keep them exactly:

```solidity
error InvalidRole();
error DuplicateBatch();
error InvalidDates();
error InvalidQuantity();
error UnknownBatch();
error NotManufacturer();      // not the batch's manufacturer
error NotHolder();            // not the current holder
error NotPendingHolder();
error TransferPending();
error WrongRecipient();       // recipient doesn't have the next role
error BatchIsRecalled();
error BatchIsExpired();
error AlreadyRecalled();
error TooManySerials();
error DuplicateSerial();
error UnknownSerial();
error AlreadySold();
error NotAuthorized();        // recall by someone who is neither manufacturer nor regulator
```

Role checks use OpenZeppelin's `onlyRole`, which reverts with `AccessControlUnauthorizedAccount`.

## 6. Hand-off to the front-end

`scripts/deploy.js` must write `frontend/src/contract/PharmaRegistry.json`:

```json
{ "address": "0x...", "chainId": 31337, "abi": [ ... ] }
```

Demo accounts (Hardhat default accounts):

| # | Actor |
|---|---|
| 0 | Regulator (ANPP) |
| 1 | Manufacturer: Sanofi Algérie |
| 2 | Manufacturer: Saidal |
| 3 | Distributor: Pharma Est |
| 4 | Pharmacy: Pharmacie El Amel, Bab Ezzouar |
| 5 | Pharmacy: Pharmacie Ibn Sina, Hydra |

## 7. Tests Halla must cover (at least 20)

- Every write function rejects an unauthorised caller
- Full path: register → serials → manufacturer → distributor → pharmacy → sold
- Wrong recipient role is rejected; accept by the wrong account is rejected
- Duplicate batch, duplicate serial, too many serials, bad dates are rejected
- Recall by manufacturer and by regulator; a recalled batch can't move or be sold
- Expiry with `time.increase`: verify says `Expired`, sending and selling revert
- A box can be sold once; `verify` returns `Sold` after, `Unknown` for a random serial
