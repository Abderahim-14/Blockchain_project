// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

contract PharmaRegistry is AccessControl {
    bytes32 public constant MANUFACTURER_ROLE = keccak256("MANUFACTURER_ROLE");
    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");
    bytes32 public constant PHARMACY_ROLE = keccak256("PHARMACY_ROLE");

    enum Status { Unknown, Genuine, Sold, Recalled, Expired }

    struct Batch {
        string lotNumber; string productCode; string productName; address manufacturer;
        uint64 mfgDate; uint64 expiryDate; uint32 quantity; uint32 serialCount;
        address currentHolder; address pendingHolder; bool recalled; string recallReason; bool exists;
    }

    mapping(bytes32 => Batch) private batches;
    bytes32[] private batchIds;
    mapping(bytes32 => bytes32) public serialToBatch;
    mapping(bytes32 => bool) public sold;
    mapping(address => string) public actorName;

    event ActorApproved(address indexed account, bytes32 indexed role, string name);
    event ActorRevoked(address indexed account, bytes32 indexed role);
    event BatchRegistered(bytes32 indexed batchId, address indexed manufacturer, string lotNumber, string productName);
    event SerialsAdded(bytes32 indexed batchId, uint256 count);
    event BatchSent(bytes32 indexed batchId, address indexed from, address indexed to);
    event BatchAccepted(bytes32 indexed batchId, address indexed from, address indexed to);
    event BoxSold(bytes32 indexed batchId, bytes32 indexed serialHash, address indexed pharmacy);
    event BatchRecalled(bytes32 indexed batchId, address indexed by, string reason);

    error InvalidRole(); error DuplicateBatch(); error InvalidDates(); error InvalidQuantity();
    error UnknownBatch(); error NotManufacturer(); error NotHolder(); error NotPendingHolder();
    error TransferPending(); error WrongRecipient(); error BatchIsRecalled(); error BatchIsExpired();
    error AlreadyRecalled(); error TooManySerials(); error DuplicateSerial(); error UnknownSerial();
    error AlreadySold(); error NotAuthorized();

    constructor() { _grantRole(DEFAULT_ADMIN_ROLE, msg.sender); actorName[msg.sender] = "ANPP"; }

    function approveActor(address account, bytes32 role, string calldata name) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (role != MANUFACTURER_ROLE && role != DISTRIBUTOR_ROLE && role != PHARMACY_ROLE) revert InvalidRole();
        _grantRole(role, account); actorName[account] = name; emit ActorApproved(account, role, name);
    }
    function revokeActor(address account, bytes32 role) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _revokeRole(role, account); emit ActorRevoked(account, role);
    }

    function registerBatch(string calldata lotNumber, string calldata productCode, string calldata productName,
        uint64 mfgDate, uint64 expiryDate, uint32 quantity) external onlyRole(MANUFACTURER_ROLE) returns (bytes32 id) {
        id = keccak256(abi.encodePacked(msg.sender, lotNumber));
        if (batches[id].exists) revert DuplicateBatch();
        if (expiryDate <= mfgDate || expiryDate <= block.timestamp) revert InvalidDates();
        if (quantity == 0) revert InvalidQuantity();
        Batch storage b = batches[id];
        b.lotNumber = lotNumber; b.productCode = productCode; b.productName = productName; b.manufacturer = msg.sender;
        b.mfgDate = mfgDate; b.expiryDate = expiryDate; b.quantity = quantity; b.currentHolder = msg.sender; b.exists = true;
        batchIds.push(id);
        emit BatchRegistered(id, msg.sender, lotNumber, productName);
    }

    function addSerials(bytes32 id, bytes32[] calldata hashes) external {
        Batch storage b = _batch(id);
        if (b.manufacturer != msg.sender) revert NotManufacturer();
        if (b.currentHolder != msg.sender) revert NotHolder();
        if (b.recalled) revert BatchIsRecalled();
        if (b.serialCount + hashes.length > b.quantity) revert TooManySerials();
        for (uint256 i; i < hashes.length; i++) {
            if (serialToBatch[hashes[i]] != bytes32(0)) revert DuplicateSerial();
            serialToBatch[hashes[i]] = id;
        }
        b.serialCount += uint32(hashes.length);
        emit SerialsAdded(id, hashes.length);
    }

    function sendBatch(bytes32 id, address to) external {
        Batch storage b = _batch(id);
        if (b.currentHolder != msg.sender) revert NotHolder();
        if (b.pendingHolder != address(0)) revert TransferPending();
        if (b.recalled) revert BatchIsRecalled();
        if (block.timestamp >= b.expiryDate) revert BatchIsExpired();
        if (hasRole(MANUFACTURER_ROLE, msg.sender) && b.manufacturer == msg.sender) {
            if (!hasRole(DISTRIBUTOR_ROLE, to)) revert WrongRecipient();
        } else if (hasRole(DISTRIBUTOR_ROLE, msg.sender)) {
            if (!hasRole(PHARMACY_ROLE, to)) revert WrongRecipient();
        } else revert WrongRecipient();
        b.pendingHolder = to;
        emit BatchSent(id, msg.sender, to);
    }

    function acceptBatch(bytes32 id) external {
        Batch storage b = _batch(id);
        if (b.pendingHolder != msg.sender) revert NotPendingHolder();
        if (b.recalled) revert BatchIsRecalled();
        address from = b.currentHolder;
        b.currentHolder = msg.sender; b.pendingHolder = address(0);
        emit BatchAccepted(id, from, msg.sender);
    }

    function markSold(bytes32 serialHash) external onlyRole(PHARMACY_ROLE) {
        bytes32 id = serialToBatch[serialHash];
        if (id == bytes32(0)) revert UnknownSerial();
        Batch storage b = batches[id];
        if (b.currentHolder != msg.sender) revert NotHolder();
        if (b.recalled) revert BatchIsRecalled();
        if (block.timestamp >= b.expiryDate) revert BatchIsExpired();
        if (sold[serialHash]) revert AlreadySold();
        sold[serialHash] = true;
        emit BoxSold(id, serialHash, msg.sender);
    }

    function recallBatch(bytes32 id, string calldata reason) external {
        Batch storage b = _batch(id);
        if (b.manufacturer != msg.sender && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) revert NotAuthorized();
        if (b.recalled) revert AlreadyRecalled();
        b.recalled = true; b.recallReason = reason;
        emit BatchRecalled(id, msg.sender, reason);
    }

    function getBatch(bytes32 id) external view returns (Batch memory) { return _batchView(id); }
    function getBatchIds() external view returns (bytes32[] memory) { return batchIds; }

    function verify(bytes32 serialHash) external view returns (Status, bytes32) {
        bytes32 id = serialToBatch[serialHash];
        if (id == bytes32(0)) return (Status.Unknown, bytes32(0));
        Batch storage b = batches[id];
        if (b.recalled) return (Status.Recalled, id);
        if (block.timestamp >= b.expiryDate) return (Status.Expired, id);
        if (sold[serialHash]) return (Status.Sold, id);
        return (Status.Genuine, id);
    }

    function _batch(bytes32 id) private view returns (Batch storage b) { b = batches[id]; if (!b.exists) revert UnknownBatch(); }
    function _batchView(bytes32 id) private view returns (Batch memory) { if (!batches[id].exists) revert UnknownBatch(); return batches[id]; }
}
