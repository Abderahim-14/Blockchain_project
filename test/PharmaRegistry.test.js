const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const DAY = 86400;
const Status = { Unknown: 0n, Genuine: 1n, Sold: 2n, Recalled: 3n, Expired: 4n };

// Same formulas as the contract and the front-end
const batchIdOf = (manufacturer, lot) => ethers.solidityPackedKeccak256(["address", "string"], [manufacturer, lot]);
const serialHashOf = (batchId, serial) => ethers.solidityPackedKeccak256(["bytes32", "string"], [batchId, serial]);

describe("PharmaRegistry", function () {
  // Deployed contract + approved actors, no batch yet.
  async function deployFixture() {
    const [regulator, sanofi, saidal, distributor, pharmacy, pharmacy2, stranger] = await ethers.getSigners();
    const registry = await (await ethers.getContractFactory("PharmaRegistry")).deploy();

    const M = await registry.MANUFACTURER_ROLE();
    const D = await registry.DISTRIBUTOR_ROLE();
    const P = await registry.PHARMACY_ROLE();
    await registry.approveActor(sanofi.address, M, "Sanofi Algérie");
    await registry.approveActor(saidal.address, M, "Saidal");
    await registry.approveActor(distributor.address, D, "Pharma Est");
    await registry.approveActor(pharmacy.address, P, "Pharmacie El Amel");
    await registry.approveActor(pharmacy2.address, P, "Pharmacie Ibn Sina");

    const now = await time.latest();
    return { registry, regulator, sanofi, saidal, distributor, pharmacy, pharmacy2, stranger, M, D, P, now };
  }

  // One Doliprane batch of 5 boxes registered by Sanofi, serials uploaded, still at the factory.
  async function batchFixture() {
    const f = await deployFixture();
    const { registry, sanofi, now } = f;
    const lot = "D2612A";
    const expiry = now + 365 * DAY;
    await registry.connect(sanofi).registerBatch(lot, "PARA-1000-TAB", "Doliprane 1000 mg", now - 30 * DAY, expiry, 5);
    const batchId = batchIdOf(sanofi.address, lot);
    const serials = ["BX-0001", "BX-0002", "BX-0003", "BX-0004", "BX-0005"];
    const hashes = serials.map(s => serialHashOf(batchId, s));
    await registry.connect(sanofi).addSerials(batchId, hashes);
    return { ...f, lot, expiry, batchId, serials, hashes };
  }

  // Same batch, delivered all the way to the pharmacy.
  async function atPharmacyFixture() {
    const f = await batchFixture();
    const { registry, sanofi, distributor, pharmacy, batchId } = f;
    await registry.connect(sanofi).sendBatch(batchId, distributor.address);
    await registry.connect(distributor).acceptBatch(batchId);
    await registry.connect(distributor).sendBatch(batchId, pharmacy.address);
    await registry.connect(pharmacy).acceptBatch(batchId);
    return f;
  }

  // ------------------------------------------------------------------
  describe("Deployment and roles", function () {
    it("makes the deployer the regulator, named ANPP", async function () {
      const { registry, regulator } = await loadFixture(deployFixture);
      expect(await registry.hasRole(ethers.ZeroHash, regulator.address)).to.equal(true);
      expect(await registry.actorName(regulator.address)).to.equal("ANPP");
    });

    it("exposes the role constants the front-end expects", async function () {
      const { M, D, P } = await loadFixture(deployFixture);
      expect(M).to.equal(ethers.id("MANUFACTURER_ROLE"));
      expect(D).to.equal(ethers.id("DISTRIBUTOR_ROLE"));
      expect(P).to.equal(ethers.id("PHARMACY_ROLE"));
    });

    it("lets the regulator approve an actor, storing its name and emitting ActorApproved", async function () {
      const { registry, stranger, D } = await loadFixture(deployFixture);
      await expect(registry.approveActor(stranger.address, D, "Hydra Pharm"))
        .to.emit(registry, "ActorApproved").withArgs(stranger.address, D, "Hydra Pharm");
      expect(await registry.hasRole(D, stranger.address)).to.equal(true);
      expect(await registry.actorName(stranger.address)).to.equal("Hydra Pharm");
    });

    it("rejects approving a role that is not one of the 3 actor roles", async function () {
      const { registry, stranger } = await loadFixture(deployFixture);
      await expect(registry.approveActor(stranger.address, ethers.ZeroHash, "Fake admin"))
        .to.be.revertedWithCustomError(registry, "InvalidRole");
      await expect(registry.approveActor(stranger.address, ethers.id("OTHER_ROLE"), "x"))
        .to.be.revertedWithCustomError(registry, "InvalidRole");
    });

    it("lets the regulator revoke an actor, emitting ActorRevoked", async function () {
      const { registry, pharmacy2, P } = await loadFixture(deployFixture);
      await expect(registry.revokeActor(pharmacy2.address, P))
        .to.emit(registry, "ActorRevoked").withArgs(pharmacy2.address, P);
      expect(await registry.hasRole(P, pharmacy2.address)).to.equal(false);
    });

    it("stops the regulator from revoking its own admin role by mistake", async function () {
      const { registry, regulator } = await loadFixture(deployFixture);
      await expect(registry.revokeActor(regulator.address, ethers.ZeroHash))
        .to.be.revertedWithCustomError(registry, "InvalidRole");
    });

    it("rejects approveActor and revokeActor from anyone but the regulator", async function () {
      const { registry, sanofi, stranger, M } = await loadFixture(deployFixture);
      await expect(registry.connect(stranger).approveActor(stranger.address, M, "Fake Labs"))
        .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
      await expect(registry.connect(sanofi).revokeActor(sanofi.address, M))
        .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
    });
  });

  // ------------------------------------------------------------------
  describe("Batch registration", function () {
    it("registers a batch with the right fields and emits BatchRegistered", async function () {
      const { registry, sanofi, now } = await loadFixture(deployFixture);
      const id = batchIdOf(sanofi.address, "L001");
      await expect(registry.connect(sanofi).registerBatch("L001", "PARA-1000-TAB", "Doliprane 1000 mg", now, now + 100 * DAY, 10))
        .to.emit(registry, "BatchRegistered").withArgs(id, sanofi.address, "L001", "Doliprane 1000 mg");

      const b = await registry.getBatch(id);
      expect(b.lotNumber).to.equal("L001");
      expect(b.productCode).to.equal("PARA-1000-TAB");
      expect(b.manufacturer).to.equal(sanofi.address);
      expect(b.currentHolder).to.equal(sanofi.address);
      expect(b.pendingHolder).to.equal(ethers.ZeroAddress);
      expect(b.quantity).to.equal(10n);
      expect(b.serialCount).to.equal(0n);
      expect(b.recalled).to.equal(false);
      expect(b.exists).to.equal(true);
      expect(await registry.getBatchIds()).to.deep.equal([id]);
    });

    it("returns the batchId computed as keccak256(manufacturer, lotNumber)", async function () {
      const { registry, sanofi, now } = await loadFixture(deployFixture);
      const returned = await registry.connect(sanofi).registerBatch.staticCall("L002", "X", "Y", now, now + DAY * 10, 1);
      expect(returned).to.equal(batchIdOf(sanofi.address, "L002"));
    });

    it("rejects registerBatch from a pharmacy, a distributor or a stranger (demo: forbidden action)", async function () {
      const { registry, pharmacy, distributor, stranger, now } = await loadFixture(deployFixture);
      for (const who of [pharmacy, distributor, stranger]) {
        await expect(registry.connect(who).registerBatch("FAKE-001", "PARA-1000-TAB", "Doliprane 1000 mg", now, now + DAY * 10, 10))
          .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
      }
    });

    it("rejects a duplicate lot from the same manufacturer, but allows the same lot for another one", async function () {
      const { registry, sanofi, saidal, now } = await loadFixture(deployFixture);
      await registry.connect(sanofi).registerBatch("L003", "X", "Y", now, now + DAY * 10, 1);
      await expect(registry.connect(sanofi).registerBatch("L003", "X", "Y", now, now + DAY * 10, 1))
        .to.be.revertedWithCustomError(registry, "DuplicateBatch");
      await expect(registry.connect(saidal).registerBatch("L003", "X", "Y", now, now + DAY * 10, 1)).to.not.be.reverted;
    });

    it("rejects bad dates: expiry before manufacturing or already in the past", async function () {
      const { registry, sanofi, now } = await loadFixture(deployFixture);
      await expect(registry.connect(sanofi).registerBatch("L004", "X", "Y", now + DAY * 10, now + DAY, 1))
        .to.be.revertedWithCustomError(registry, "InvalidDates");
      await expect(registry.connect(sanofi).registerBatch("L005", "X", "Y", now - DAY * 400, now - DAY, 1))
        .to.be.revertedWithCustomError(registry, "InvalidDates");
    });

    it("rejects a quantity of zero", async function () {
      const { registry, sanofi, now } = await loadFixture(deployFixture);
      await expect(registry.connect(sanofi).registerBatch("L006", "X", "Y", now, now + DAY * 10, 0))
        .to.be.revertedWithCustomError(registry, "InvalidQuantity");
    });

    it("reverts getBatch with UnknownBatch for a batch that doesn't exist", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.getBatch(ethers.id("nope"))).to.be.revertedWithCustomError(registry, "UnknownBatch");
    });
  });

  // ------------------------------------------------------------------
  describe("Serial numbers", function () {
    it("stores serial hashes, counts them and emits SerialsAdded", async function () {
      const { registry, sanofi, now } = await loadFixture(deployFixture);
      await registry.connect(sanofi).registerBatch("S001", "X", "Y", now, now + DAY * 10, 3);
      const id = batchIdOf(sanofi.address, "S001");
      const hashes = ["A", "B"].map(s => serialHashOf(id, s));
      await expect(registry.connect(sanofi).addSerials(id, hashes)).to.emit(registry, "SerialsAdded").withArgs(id, 2);
      expect(await registry.serialToBatch(hashes[0])).to.equal(id);
      expect((await registry.getBatch(id)).serialCount).to.equal(2n);
    });

    it("rejects addSerials from anyone but the batch's manufacturer", async function () {
      const { registry, saidal, stranger, batchId } = await loadFixture(batchFixture);
      await expect(registry.connect(saidal).addSerials(batchId, [ethers.id("x")]))
        .to.be.revertedWithCustomError(registry, "NotManufacturer");
      await expect(registry.connect(stranger).addSerials(batchId, [ethers.id("x")]))
        .to.be.revertedWithCustomError(registry, "NotManufacturer");
    });

    it("rejects addSerials once the batch has left the factory", async function () {
      const { registry, sanofi, distributor, now } = await loadFixture(deployFixture);
      await registry.connect(sanofi).registerBatch("S002", "X", "Y", now, now + DAY * 10, 5);
      const id = batchIdOf(sanofi.address, "S002");
      await registry.connect(sanofi).sendBatch(id, distributor.address);
      await registry.connect(distributor).acceptBatch(id);
      await expect(registry.connect(sanofi).addSerials(id, [ethers.id("late")]))
        .to.be.revertedWithCustomError(registry, "NotHolder");
    });

    it("rejects more serials than boxes in the batch", async function () {
      const { registry, sanofi, batchId } = await loadFixture(batchFixture); // 5/5 already used
      await expect(registry.connect(sanofi).addSerials(batchId, [serialHashOf(batchId, "BX-0006")]))
        .to.be.revertedWithCustomError(registry, "TooManySerials");
    });

    it("rejects a serial that is already registered (in this or another batch)", async function () {
      const { registry, sanofi, now, hashes } = await loadFixture(batchFixture);
      await registry.connect(sanofi).registerBatch("S003", "X", "Y", now, now + DAY * 10, 5);
      const id = batchIdOf(sanofi.address, "S003");
      await expect(registry.connect(sanofi).addSerials(id, [hashes[0]]))
        .to.be.revertedWithCustomError(registry, "DuplicateSerial");
      const fresh = serialHashOf(id, "NEW-1");
      await expect(registry.connect(sanofi).addSerials(id, [fresh, fresh]))
        .to.be.revertedWithCustomError(registry, "DuplicateSerial");
    });

    it("rejects addSerials on a recalled batch", async function () {
      const { registry, sanofi, now } = await loadFixture(deployFixture);
      await registry.connect(sanofi).registerBatch("S004", "X", "Y", now, now + DAY * 10, 5);
      const id = batchIdOf(sanofi.address, "S004");
      await registry.connect(sanofi).recallBatch(id, "Contamination");
      await expect(registry.connect(sanofi).addSerials(id, [ethers.id("x")]))
        .to.be.revertedWithCustomError(registry, "BatchIsRecalled");
    });
  });

  // ------------------------------------------------------------------
  describe("Custody (two-step transfer)", function () {
    it("follows the full path manufacturer -> distributor -> pharmacy -> sold, with events", async function () {
      const { registry, sanofi, distributor, pharmacy, batchId, hashes } = await loadFixture(batchFixture);

      await expect(registry.connect(sanofi).sendBatch(batchId, distributor.address))
        .to.emit(registry, "BatchSent").withArgs(batchId, sanofi.address, distributor.address);
      let b = await registry.getBatch(batchId);
      expect(b.currentHolder).to.equal(sanofi.address);      // still the sender until accepted
      expect(b.pendingHolder).to.equal(distributor.address);

      await expect(registry.connect(distributor).acceptBatch(batchId))
        .to.emit(registry, "BatchAccepted").withArgs(batchId, sanofi.address, distributor.address);
      await registry.connect(distributor).sendBatch(batchId, pharmacy.address);
      await expect(registry.connect(pharmacy).acceptBatch(batchId))
        .to.emit(registry, "BatchAccepted").withArgs(batchId, distributor.address, pharmacy.address);
      b = await registry.getBatch(batchId);
      expect(b.currentHolder).to.equal(pharmacy.address);
      expect(b.pendingHolder).to.equal(ethers.ZeroAddress);

      expect((await registry.verify(hashes[0]))[0]).to.equal(Status.Genuine);
      await expect(registry.connect(pharmacy).markSold(hashes[0]))
        .to.emit(registry, "BoxSold").withArgs(batchId, hashes[0], pharmacy.address);
      expect((await registry.verify(hashes[0]))[0]).to.equal(Status.Sold);
    });

    it("rejects sendBatch from anyone but the current holder", async function () {
      const { registry, saidal, distributor, stranger, batchId } = await loadFixture(batchFixture);
      for (const who of [saidal, distributor, stranger]) {
        await expect(registry.connect(who).sendBatch(batchId, distributor.address))
          .to.be.revertedWithCustomError(registry, "NotHolder");
      }
    });

    it("rejects the wrong recipient role at each step", async function () {
      const { registry, sanofi, saidal, distributor, pharmacy, stranger, batchId } = await loadFixture(batchFixture);
      // manufacturer -> pharmacy / stranger / manufacturer: not allowed
      for (const to of [pharmacy, stranger, saidal]) {
        await expect(registry.connect(sanofi).sendBatch(batchId, to.address))
          .to.be.revertedWithCustomError(registry, "WrongRecipient");
      }
      // distributor -> distributor / manufacturer: not allowed
      await registry.connect(sanofi).sendBatch(batchId, distributor.address);
      await registry.connect(distributor).acceptBatch(batchId);
      await expect(registry.connect(distributor).sendBatch(batchId, sanofi.address))
        .to.be.revertedWithCustomError(registry, "WrongRecipient");
      await expect(registry.connect(distributor).sendBatch(batchId, distributor.address))
        .to.be.revertedWithCustomError(registry, "WrongRecipient");
    });

    it("doesn't let a pharmacy send a batch on", async function () {
      const { registry, pharmacy, pharmacy2, distributor, batchId } = await loadFixture(atPharmacyFixture);
      await expect(registry.connect(pharmacy).sendBatch(batchId, pharmacy2.address))
        .to.be.revertedWithCustomError(registry, "WrongRecipient");
      await expect(registry.connect(pharmacy).sendBatch(batchId, distributor.address))
        .to.be.revertedWithCustomError(registry, "WrongRecipient");
    });

    it("rejects acceptBatch by anyone but the pending holder", async function () {
      const { registry, sanofi, distributor, pharmacy, stranger, batchId } = await loadFixture(batchFixture);
      await expect(registry.connect(distributor).acceptBatch(batchId)) // nothing sent yet
        .to.be.revertedWithCustomError(registry, "NotPendingHolder");
      await registry.connect(sanofi).sendBatch(batchId, distributor.address);
      for (const who of [pharmacy, stranger, sanofi]) {
        await expect(registry.connect(who).acceptBatch(batchId))
          .to.be.revertedWithCustomError(registry, "NotPendingHolder");
      }
    });

    it("rejects a second send while a transfer is still pending", async function () {
      const { registry, sanofi, distributor, D, stranger, batchId } = await loadFixture(batchFixture);
      await registry.approveActor(stranger.address, D, "Second distributor");
      await registry.connect(sanofi).sendBatch(batchId, distributor.address);
      await expect(registry.connect(sanofi).sendBatch(batchId, stranger.address))
        .to.be.revertedWithCustomError(registry, "TransferPending");
    });

    it("rejects sending or accepting an unknown batch", async function () {
      const { registry, sanofi, distributor } = await loadFixture(deployFixture);
      await expect(registry.connect(sanofi).sendBatch(ethers.id("ghost"), distributor.address))
        .to.be.revertedWithCustomError(registry, "UnknownBatch");
      await expect(registry.connect(distributor).acceptBatch(ethers.id("ghost")))
        .to.be.revertedWithCustomError(registry, "UnknownBatch");
    });

    it("stops a manufacturer whose role was revoked from sending", async function () {
      const { registry, sanofi, distributor, M, batchId } = await loadFixture(batchFixture);
      await registry.revokeActor(sanofi.address, M);
      await expect(registry.connect(sanofi).sendBatch(batchId, distributor.address))
        .to.be.revertedWithCustomError(registry, "WrongRecipient");
    });
  });

  // ------------------------------------------------------------------
  describe("Selling and clone detection", function () {
    it("sells a box only once; a copied code then verifies as Sold", async function () {
      const { registry, pharmacy, hashes } = await loadFixture(atPharmacyFixture);
      await registry.connect(pharmacy).markSold(hashes[1]);
      expect(await registry.sold(hashes[1])).to.equal(true);
      await expect(registry.connect(pharmacy).markSold(hashes[1]))
        .to.be.revertedWithCustomError(registry, "AlreadySold");
      expect((await registry.verify(hashes[1]))[0]).to.equal(Status.Sold);
      expect((await registry.verify(hashes[2]))[0]).to.equal(Status.Genuine); // other boxes unaffected
    });

    it("returns Unknown (and batchId 0) for a serial that was never registered", async function () {
      const { registry, batchId } = await loadFixture(atPharmacyFixture);
      const [status, id] = await registry.verify(serialHashOf(batchId, "FAKE-9999"));
      expect(status).to.equal(Status.Unknown);
      expect(id).to.equal(ethers.ZeroHash);
    });

    it("returns Genuine and the right batchId for a registered box", async function () {
      const { registry, batchId, hashes } = await loadFixture(batchFixture);
      const [status, id] = await registry.verify(hashes[0]);
      expect(status).to.equal(Status.Genuine);
      expect(id).to.equal(batchId);
    });

    it("rejects markSold from a non-pharmacy account", async function () {
      const { registry, sanofi, distributor, stranger, hashes } = await loadFixture(atPharmacyFixture);
      for (const who of [sanofi, distributor, stranger]) {
        await expect(registry.connect(who).markSold(hashes[0]))
          .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
      }
    });

    it("rejects markSold by a pharmacy that doesn't hold the batch", async function () {
      const { registry, pharmacy2, hashes } = await loadFixture(atPharmacyFixture);
      await expect(registry.connect(pharmacy2).markSold(hashes[0]))
        .to.be.revertedWithCustomError(registry, "NotHolder");
    });

    it("rejects markSold for an unknown serial", async function () {
      const { registry, pharmacy } = await loadFixture(atPharmacyFixture);
      await expect(registry.connect(pharmacy).markSold(ethers.id("fake box")))
        .to.be.revertedWithCustomError(registry, "UnknownSerial");
    });
  });

  // ------------------------------------------------------------------
  describe("Recall", function () {
    it("lets the manufacturer recall its batch; everyone sees Recalled and the reason", async function () {
      const { registry, sanofi, batchId, hashes } = await loadFixture(atPharmacyFixture);
      await expect(registry.connect(sanofi).recallBatch(batchId, "Contamination found"))
        .to.emit(registry, "BatchRecalled").withArgs(batchId, sanofi.address, "Contamination found");
      const b = await registry.getBatch(batchId);
      expect(b.recalled).to.equal(true);
      expect(b.recallReason).to.equal("Contamination found");
      expect((await registry.verify(hashes[0]))[0]).to.equal(Status.Recalled);
    });

    it("lets the regulator force a recall", async function () {
      const { registry, regulator, batchId } = await loadFixture(batchFixture);
      await expect(registry.connect(regulator).recallBatch(batchId, "ANPP order"))
        .to.emit(registry, "BatchRecalled").withArgs(batchId, regulator.address, "ANPP order");
    });

    it("rejects a recall by anyone else, including the holder and other manufacturers", async function () {
      const { registry, saidal, distributor, pharmacy, stranger, batchId } = await loadFixture(atPharmacyFixture);
      for (const who of [saidal, distributor, pharmacy, stranger]) {
        await expect(registry.connect(who).recallBatch(batchId, "x"))
          .to.be.revertedWithCustomError(registry, "NotAuthorized");
      }
    });

    it("rejects recalling twice and recalling an unknown batch", async function () {
      const { registry, sanofi, batchId } = await loadFixture(batchFixture);
      await registry.connect(sanofi).recallBatch(batchId, "first");
      await expect(registry.connect(sanofi).recallBatch(batchId, "again"))
        .to.be.revertedWithCustomError(registry, "AlreadyRecalled");
      await expect(registry.connect(sanofi).recallBatch(ethers.id("ghost"), "x"))
        .to.be.revertedWithCustomError(registry, "UnknownBatch");
    });

    it("blocks a recalled batch from being sent, accepted or sold", async function () {
      const { registry, sanofi, distributor, batchId } = await loadFixture(batchFixture);
      // pending transfer, then recall: the receiver can no longer accept
      await registry.connect(sanofi).sendBatch(batchId, distributor.address);
      await registry.connect(sanofi).recallBatch(batchId, "Bad seal");
      await expect(registry.connect(distributor).acceptBatch(batchId))
        .to.be.revertedWithCustomError(registry, "BatchIsRecalled");

      // a recalled batch already at the pharmacy can't be sold
      const f = await atPharmacyFixture();
      await f.registry.connect(f.sanofi).recallBatch(f.batchId, "Bad seal");
      await expect(f.registry.connect(f.pharmacy).markSold(f.hashes[0]))
        .to.be.revertedWithCustomError(f.registry, "BatchIsRecalled");
      // and a recalled batch at the distributor can't move on
      const g = await batchFixture();
      await g.registry.connect(g.sanofi).sendBatch(g.batchId, g.distributor.address);
      await g.registry.connect(g.distributor).acceptBatch(g.batchId);
      await g.registry.recallBatch(g.batchId, "ANPP order");
      await expect(g.registry.connect(g.distributor).sendBatch(g.batchId, g.pharmacy.address))
        .to.be.revertedWithCustomError(g.registry, "BatchIsRecalled");
    });

    it("reports Recalled before Sold for a box that was sold and then recalled", async function () {
      const { registry, sanofi, pharmacy, batchId, hashes } = await loadFixture(atPharmacyFixture);
      await registry.connect(pharmacy).markSold(hashes[0]);
      await registry.connect(sanofi).recallBatch(batchId, "Late recall");
      expect((await registry.verify(hashes[0]))[0]).to.equal(Status.Recalled);
    });
  });

  // ------------------------------------------------------------------
  describe("Expiry", function () {
    it("verify returns Expired once the expiry date is reached", async function () {
      const { registry, expiry, hashes } = await loadFixture(atPharmacyFixture);
      expect((await registry.verify(hashes[0]))[0]).to.equal(Status.Genuine);
      await time.increaseTo(expiry);
      expect((await registry.verify(hashes[0]))[0]).to.equal(Status.Expired);
    });

    it("blocks sending an expired batch", async function () {
      const { registry, sanofi, distributor, expiry, batchId } = await loadFixture(batchFixture);
      await time.increaseTo(expiry);
      await expect(registry.connect(sanofi).sendBatch(batchId, distributor.address))
        .to.be.revertedWithCustomError(registry, "BatchIsExpired");
    });

    it("blocks selling a box from an expired batch", async function () {
      const { registry, pharmacy, expiry, hashes } = await loadFixture(atPharmacyFixture);
      await time.increaseTo(expiry);
      await expect(registry.connect(pharmacy).markSold(hashes[0]))
        .to.be.revertedWithCustomError(registry, "BatchIsExpired");
    });

    it("reports Expired before Sold for a sold box past its expiry date", async function () {
      const { registry, pharmacy, expiry, hashes } = await loadFixture(atPharmacyFixture);
      await registry.connect(pharmacy).markSold(hashes[0]);
      await time.increaseTo(expiry);
      expect((await registry.verify(hashes[0]))[0]).to.equal(Status.Expired);
    });
  });
});
