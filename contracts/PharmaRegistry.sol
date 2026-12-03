// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/// @title PharmaRegistry: pharmaceutical anti-counterfeit registry (PharmaChain)
/// @notice Manufacturers register medicine batches and the hashed serial number of every box.
///         Custody moves manufacturer -> distributor -> pharmacy through two-step transfers.
///         Anyone can verify a box: Genuine, Unknown (counterfeit), Sold (copied code),
///         Recalled or Expired.
/// @dev Interface follows docs/CONTRACT_SPEC.md exactly; the front-end depends on every name below.
contract PharmaRegistry is AccessControl {
    // ------------------------------------------------------------------
    // Roles (DEFAULT_ADMIN_ROLE = regulator, inherited from AccessControl)
    // ------------------------------------------------------------------

    bytes32 public constant MANUFACTURER_ROLE = keccak256("MANUFACTURER_ROLE");
    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");
    bytes32 public constant PHARMACY_ROLE = keccak256("PHARMACY_ROLE");

    // ------------------------------------------------------------------
    // Data
    // ------------------------------------------------------------------

    /// @dev Order matters: the front-end maps the numeric value to these labels.
    enum Status { Unknown, Genuine, Sold, Recalled, Expired }

    struct Batch {
        string lotNumber;
        string productCode;    // id from data/products.json, e.g. "PARA-1000-TAB"
        string productName;    // e.g. "Doliprane 1000 mg"
        address manufacturer;
        uint64 mfgDate;        // unix seconds
        uint64 expiryDate;     // unix seconds
        uint32 quantity;       // number of boxes in the batch
        uint32 serialCount;    // serials added so far (<= quantity)
        address currentHolder;
        address pendingHolder; // address(0) when no transfer is waiting
        bool recalled;
        string recallReason;
        bool exists;
    }

    /// @dev batchId = keccak256(abi.encodePacked(manufacturer, lotNumber))
    mapping(bytes32 => Batch) private batches;
    /// @dev Every batchId in creation order (lets the front-end list all batches).
    bytes32[] private batchIds;
    /// @notice serialHash => batchId (bytes32(0) means the box was never registered).
    /// @dev serialHash = keccak256(abi.encodePacked(batchId, serial)); plaintext serials never go on-chain.
    mapping(bytes32 => bytes32) public serialToBatch;
    /// @notice serialHash => true once a pharmacy has sold (dispensed) the box.
    mapping(bytes32 => bool) public sold;
    /// @notice Display name of each actor, set by the regulator.
    mapping(address => string) public actorName;

    // ------------------------------------------------------------------
    // Events (the public timeline is rebuilt from these)
    // ------------------------------------------------------------------

    event ActorApproved(address indexed account, bytes32 indexed role, string name);
    event ActorRevoked(address indexed account, bytes32 indexed role);
    event BatchRegistered(bytes32 indexed batchId, address indexed manufacturer, string lotNumber, string productName);
    event SerialsAdded(bytes32 indexed batchId, uint256 count);
    event BatchSent(bytes32 indexed batchId, address indexed from, address indexed to);
    event BatchAccepted(bytes32 indexed batchId, address indexed from, address indexed to);
    event BoxSold(bytes32 indexed batchId, bytes32 indexed serialHash, address indexed pharmacy);
    event BatchRecalled(bytes32 indexed batchId, address indexed by, string reason);

    // ------------------------------------------------------------------
    // Custom errors (the front-end turns each name into a readable message)
    // ------------------------------------------------------------------

    error InvalidRole();
    error DuplicateBatch();
    error InvalidDates();
    error InvalidQuantity();
    error UnknownBatch();
    error NotManufacturer();   // not the batch's manufacturer
    error NotHolder();         // not the current holder
    error NotPendingHolder();
    error TransferPending();
    error WrongRecipient();    // recipient doesn't have the next role
    error BatchIsRecalled();
    error BatchIsExpired();
    error AlreadyRecalled();
    error TooManySerials();
    error DuplicateSerial();
    error UnknownSerial();
    error AlreadySold();
    error NotAuthorized();     // recall by someone who is neither manufacturer nor regulator

    /// @notice The deployer becomes the regulator (ANPP).
    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        actorName[msg.sender] = "ANPP";
    }

    // ------------------------------------------------------------------
    // Regulator
    // ------------------------------------------------------------------

    /// @notice Approve a company as manufacturer, distributor or pharmacy.
    function approveActor(address account, bytes32 role, string calldata name)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        if (!_isActorRole(role)) revert InvalidRole();
        _grantRole(role, account);
        actorName[account] = name;
        emit ActorApproved(account, role, name);
    }

    /// @notice Remove a company's role.
    /// @dev Restricted to the 3 actor roles so the regulator can't remove its own admin role by mistake.
    function revokeActor(address account, bytes32 role) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (!_isActorRole(role)) revert InvalidRole();
        _revokeRole(role, account);
        emit ActorRevoked(account, role);
    }

    // ------------------------------------------------------------------
    // Manufacturer
    // ------------------------------------------------------------------

    /// @notice Register a new batch. The caller becomes its manufacturer and first holder.
    function registerBatch(
        string calldata lotNumber,
        string calldata productCode,
        string calldata productName,
        uint64 mfgDate,
        uint64 expiryDate,
        uint32 quantity
    ) external onlyRole(MANUFACTURER_ROLE) returns (bytes32 batchId) {
        batchId = keccak256(abi.encodePacked(msg.sender, lotNumber));
        if (batches[batchId].exists) revert DuplicateBatch();
        if (expiryDate <= mfgDate || expiryDate <= block.timestamp) revert InvalidDates();
        if (quantity == 0) revert InvalidQuantity();

        Batch storage b = batches[batchId];
        b.lotNumber = lotNumber;
        b.productCode = productCode;
        b.productName = productName;
        b.manufacturer = msg.sender;
        b.mfgDate = mfgDate;
        b.expiryDate = expiryDate;
        b.quantity = quantity;
        b.currentHolder = msg.sender;
        b.exists = true;
        batchIds.push(batchId);

        emit BatchRegistered(batchId, msg.sender, lotNumber, productName);
    }

    /// @notice Register the hashed serial numbers of the boxes in a batch (can be called in chunks).
    function addSerials(bytes32 batchId, bytes32[] calldata serialHashes) external {
        Batch storage b = _batch(batchId);
        if (b.manufacturer != msg.sender) revert NotManufacturer();
        if (b.currentHolder != msg.sender) revert NotHolder();
        if (b.recalled) revert BatchIsRecalled();
        if (b.serialCount + serialHashes.length > b.quantity) revert TooManySerials();

        for (uint256 i = 0; i < serialHashes.length; i++) {
            if (serialToBatch[serialHashes[i]] != bytes32(0)) revert DuplicateSerial();
            serialToBatch[serialHashes[i]] = batchId;
        }
        b.serialCount += uint32(serialHashes.length);

        emit SerialsAdded(batchId, serialHashes.length);
    }

    // ------------------------------------------------------------------
    // Custody: two-step transfer (send, then the receiver accepts)
    // ------------------------------------------------------------------

    /// @notice Offer the batch to the next actor. Manufacturer -> distributor -> pharmacy only.
    function sendBatch(bytes32 batchId, address to) external {
        Batch storage b = _batch(batchId);
        if (b.currentHolder != msg.sender) revert NotHolder();
        if (b.pendingHolder != address(0)) revert TransferPending();
        if (b.recalled) revert BatchIsRecalled();
        if (block.timestamp >= b.expiryDate) revert BatchIsExpired();

        if (b.manufacturer == msg.sender && hasRole(MANUFACTURER_ROLE, msg.sender)) {
            if (!hasRole(DISTRIBUTOR_ROLE, to)) revert WrongRecipient();
        } else if (hasRole(DISTRIBUTOR_ROLE, msg.sender)) {
            if (!hasRole(PHARMACY_ROLE, to)) revert WrongRecipient();
        } else {
            revert WrongRecipient(); // pharmacies (and revoked actors) can't send
        }

        b.pendingHolder = to;
        emit BatchSent(batchId, msg.sender, to);
    }

    /// @notice The receiver confirms the handover and becomes the holder.
    function acceptBatch(bytes32 batchId) external {
        Batch storage b = _batch(batchId);
        if (b.pendingHolder != msg.sender) revert NotPendingHolder();
        if (b.recalled) revert BatchIsRecalled();

        address from = b.currentHolder;
        b.currentHolder = msg.sender;
        b.pendingHolder = address(0);

        emit BatchAccepted(batchId, from, msg.sender);
    }

    // ------------------------------------------------------------------
    // Pharmacy
    // ------------------------------------------------------------------

    /// @notice Mark a box as sold. A copy of the same code will then verify as `Sold`.
    function markSold(bytes32 serialHash) external onlyRole(PHARMACY_ROLE) {
        bytes32 batchId = serialToBatch[serialHash];
        if (batchId == bytes32(0)) revert UnknownSerial();
        Batch storage b = batches[batchId];
        if (b.currentHolder != msg.sender) revert NotHolder();
        if (b.recalled) revert BatchIsRecalled();
        if (block.timestamp >= b.expiryDate) revert BatchIsExpired();
        if (sold[serialHash]) revert AlreadySold();

        sold[serialHash] = true;
        emit BoxSold(batchId, serialHash, msg.sender);
    }

    // ------------------------------------------------------------------
    // Recall
    // ------------------------------------------------------------------

    /// @notice Recall a batch. Allowed for its manufacturer or the regulator. Visible to everyone.
    function recallBatch(bytes32 batchId, string calldata reason) external {
        Batch storage b = _batch(batchId);
        if (b.manufacturer != msg.sender && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) revert NotAuthorized();
        if (b.recalled) revert AlreadyRecalled();

        b.recalled = true;
        b.recallReason = reason;
        emit BatchRecalled(batchId, msg.sender, reason);
    }

    // ------------------------------------------------------------------
    // Views (used by the front-end; free to call)
    // ------------------------------------------------------------------

    function getBatch(bytes32 batchId) external view returns (Batch memory) {
        return _batch(batchId);
    }

    function getBatchIds() external view returns (bytes32[] memory) {
        return batchIds;
    }

    /// @notice Verify a box. Order: Unknown -> Recalled -> Expired -> Sold -> Genuine.
    function verify(bytes32 serialHash) external view returns (Status status, bytes32 batchId) {
        batchId = serialToBatch[serialHash];
        if (batchId == bytes32(0)) return (Status.Unknown, bytes32(0));
        Batch storage b = batches[batchId];
        if (b.recalled) return (Status.Recalled, batchId);
        if (block.timestamp >= b.expiryDate) return (Status.Expired, batchId);
        if (sold[serialHash]) return (Status.Sold, batchId);
        return (Status.Genuine, batchId);
    }

    // ------------------------------------------------------------------
    // Internal helpers
    // ------------------------------------------------------------------

    function _batch(bytes32 batchId) private view returns (Batch storage b) {
        b = batches[batchId];
        if (!b.exists) revert UnknownBatch();
    }

    function _isActorRole(bytes32 role) private pure returns (bool) {
        return role == MANUFACTURER_ROLE || role == DISTRIBUTOR_ROLE || role == PHARMACY_ROLE;
    }
}
