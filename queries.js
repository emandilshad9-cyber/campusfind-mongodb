// CampusFind - all project queries as short commands
// Load once inside mongosh:   load("C:/campusfind/queries.js")
// Then type  menu()  to see the command names.

db = db.getSiblingDB("campusfind");

globalThis.menu = function () {
  print("");
  print("=== CampusFind commands (type the name, e.g.  top_category() ) ===");
  print("BASIC");
  print("  newest()            newest reports first");
  print("  counts()            count lost and found separately");
  print("  brand_exists()      items whose brand field exists");
  print("  color_or_brand()    items with color Black or brand Apple");
  print("  by_date()           items between 15 and 20 Nov");
  print("  mark_claimed('House Keys')   update an item's status");
  print("DUPLICATES");
  print("  dupes_find()        show duplicate reports");
  print("  dupes_delete()      delete duplicates, keep the first (no ids to type)");
  print("AGGREGATION");
  print("  top_category()      most frequently lost category");
  print("  top_location()      location with most lost items");
  print("  recovery_rate()     recovery percentage");
  print("  avg_recovery()      average days to recover");
  print("  multi_claims()      items with more than one claim");
  print("INDEXES");
  print("  index_create()      create indexes (category, location, text)");
  print("  index_proof()       explain() before vs after index");
  print("TRANSACTIONS");
  print("  report_lost('Name','Category','Location','User Name')");
  print("  report_found('Name','Category','Location','User Name')");
  print("  rollback_demo()     a transaction that fails and rolls back");
  print("ADMIN");
  print("  pending_claims()    items that have claims waiting for approval");
  print("  approve_claim('Item name','Claimant name','Admin Office')");
  print("                      admin approves one claim, rejects the rest, marks item returned");
  print("");
};

// ---------------- BASIC ----------------
globalThis.newest = function () {
  return db.items.find({}, { name: 1, type: 1, reportedAt: 1, _id: 0 }).sort({ reportedAt: -1 });
};

globalThis.counts = function () {
  print("Lost:  " + db.items.countDocuments({ type: "lost" }));
  print("Found: " + db.items.countDocuments({ type: "found" }));
};

globalThis.brand_exists = function () {
  return db.items.find({ "attributes.brand": { $exists: true } },
    { name: 1, "attributes.brand": 1, _id: 0 });
};

globalThis.color_or_brand = function () {
  return db.items.find(
    { $or: [{ "attributes.color": "Black" }, { "attributes.brand": "Apple" }] },
    { name: 1, attributes: 1, _id: 0 });
};

globalThis.by_date = function () {
  return db.items.find(
    { date: { $gte: ISODate("2026-11-15"), $lte: ISODate("2026-11-20") } },
    { name: 1, date: 1, _id: 0 });
};

globalThis.mark_claimed = function (name) {
  return db.items.updateOne({ name: name }, { $set: { status: "claimed" } });
};

// ---------------- DUPLICATES ----------------
const dupGroup = {
  $group: {
    _id: { name: "$name", category: "$category", location: "$location", date: "$date" },
    count: { $sum: 1 },
    ids: { $push: "$_id" }
  }
};

globalThis.dupes_find = function () {
  return db.items.aggregate([dupGroup, { $match: { count: { $gt: 1 } } }]);
};

globalThis.dupes_delete = function () {
  let removed = 0;
  db.items.aggregate([dupGroup, { $match: { count: { $gt: 1 } } }]).forEach(function (d) {
    d.ids.shift(); // keep the first report, delete the rest
    removed += db.items.deleteMany({ _id: { $in: d.ids } }).deletedCount;
  });
  print("Duplicate reports deleted: " + removed);
};

// ---------------- AGGREGATION ----------------
globalThis.top_category = function () {
  return db.items.aggregate([
    { $match: { type: "lost" } },
    { $group: { _id: "$category", lostCount: { $sum: 1 } } },
    { $sort: { lostCount: -1 } },
    { $limit: 1 }
  ]);
};

globalThis.top_location = function () {
  return db.items.aggregate([
    { $match: { type: "lost" } },
    { $group: { _id: "$location", lostCount: { $sum: 1 } } },
    { $sort: { lostCount: -1 } },
    { $limit: 1 }
  ]);
};

globalThis.recovery_rate = function () {
  return db.items.aggregate([
    { $group: {
        _id: null,
        total: { $sum: 1 },
        returned: { $sum: { $cond: [{ $eq: ["$status", "returned"] }, 1, 0] } } } },
    { $project: {
        _id: 0, total: 1, returned: 1,
        recoveryPercent: { $round: [{ $multiply: [{ $divide: ["$returned", "$total"] }, 100] }, 1] } } }
  ]);
};

globalThis.avg_recovery = function () {
  return db.items.aggregate([
    { $match: { status: "returned", returnedAt: { $ne: null } } },
    { $project: { days: { $divide: [{ $subtract: ["$returnedAt", "$reportedAt"] }, 86400000] } } },
    { $group: { _id: null, avgDaysToRecover: { $avg: "$days" }, itemsReturned: { $sum: 1 } } },
    { $project: { _id: 0, itemsReturned: 1, avgDaysToRecover: { $round: ["$avgDaysToRecover", 1] } } }
  ]);
};

globalThis.multi_claims = function () {
  return db.items.aggregate([
    { $match: { $expr: { $gt: [{ $size: "$claims" }, 1] } } },
    { $project: { _id: 0, name: 1, location: 1, numberOfClaims: { $size: "$claims" } } }
  ]);
};

// ---------------- INDEXES ----------------
globalThis.index_create = function () {
  db.items.createIndex({ category: 1 });
  db.items.createIndex({ location: 1, date: -1 });
  db.items.createIndex({ name: "text", description: "text" });
  print("Indexes now on items:");
  db.items.getIndexes().forEach(function (i) { print("  " + i.name); });
};

globalThis.index_proof = function () {
  function plan() {
    const e = db.items.find({ category: "Electronics" }).explain("executionStats");
    const s = e.queryPlanner.winningPlan;
    const stage = (s.inputStage && s.inputStage.stage) || s.stage;
    print("  stage: " + stage + "   docs examined: " + e.executionStats.totalDocsExamined +
          "   returned: " + e.executionStats.nReturned);
  }
  try { db.items.dropIndex("category_1"); } catch (e) { /* no index yet */ }
  print("BEFORE index on category:");
  plan();
  db.items.createIndex({ category: 1 });
  print("AFTER index on category:");
  plan();
  print("(COLLSCAN = reads every document, IXSCAN = uses the index)");
};

// ---------------- TRANSACTIONS ----------------
function reportInTransaction(type, name, category, location, userName, forceFail) {
  const session = db.getMongo().startSession();
  const sdb = session.getDatabase("campusfind");
  session.startTransaction();
  try {
    const user = sdb.users.findOne({ name: userName });
    if (!user) throw new Error("User not found: " + userName);
    const now = new Date();
    const item = sdb.items.insertOne({
      type: type, name: name, category: category, location: location,
      date: now, reportedAt: now, status: "open", returnedAt: null,
      reportedBy: user._id, attributes: {}, images: [], tags: [], claims: []
    });
    sdb.activity_log.insertOne({
      action: "report_" + type, itemId: item.insertedId, userId: user._id, at: now
    });
    if (forceFail) throw new Error("Simulated failure after both inserts");
    session.commitTransaction();
    print("COMMITTED: '" + name + "' reported and logged together.");
  } catch (e) {
    session.abortTransaction();
    print("ROLLED BACK: " + e.message);
  } finally {
    session.endSession();
  }
}

globalThis.report_lost = function (name, category, location, userName) {
  reportInTransaction("lost", name, category, location, userName, false);
};

globalThis.report_found = function (name, category, location, userName) {
  reportInTransaction("found", name, category, location, userName, false);
};

globalThis.rollback_demo = function () {
  const before = db.items.countDocuments({ name: "Rollback Test Item" });
  reportInTransaction("lost", "Rollback Test Item", "Test", "Library", "Amna Lodhi", true);
  const after = db.items.countDocuments({ name: "Rollback Test Item" });
  print("Items named 'Rollback Test Item' before: " + before + ", after: " + after + "  (should both be 0)");
};

// ---------------- ADMIN ----------------
globalThis.pending_claims = function () {
  return db.items.aggregate([
    { $match: { "claims.status": "pending" } },
    { $project: {
        _id: 0, name: 1, status: 1,
        pendingClaims: { $size: { $filter: { input: "$claims", as: "c", cond: { $eq: ["$$c.status", "pending"] } } } } } }
  ]);
};

// Only a user with role "admin" may approve. Everything happens in one transaction:
// the chosen claim is approved, the other claims are rejected, the item is marked
// returned, and the action is written to activity_log.
globalThis.approve_claim = function (itemName, claimantName, adminName) {
  const session = db.getMongo().startSession();
  const sdb = session.getDatabase("campusfind");
  session.startTransaction();
  try {
    const admin = sdb.users.findOne({ name: adminName });
    if (!admin || admin.role !== "admin") throw new Error("Only an admin can approve claims");

    const claimant = sdb.users.findOne({ name: claimantName });
    if (!claimant) throw new Error("Claimant not found: " + claimantName);

    const item = sdb.items.findOne({
      name: itemName,
      claims: { $elemMatch: { claimantId: claimant._id, status: "pending" } }
    });
    if (!item) throw new Error("No pending claim by " + claimantName + " on " + itemName);

    const now = new Date();
    sdb.items.updateOne(
      { _id: item._id },
      { $set: { "claims.$[mine].status": "approved", "claims.$[others].status": "rejected",
                status: "returned", returnedAt: now } },
      { arrayFilters: [ { "mine.claimantId": claimant._id },
                        { "others.claimantId": { $ne: claimant._id } } ] }
    );
    sdb.activity_log.insertOne({ action: "approve_claim", itemId: item._id, userId: admin._id, at: now });

    session.commitTransaction();
    print("APPROVED by " + adminName + ": '" + itemName + "' returned to " + claimantName + ". Other claims rejected.");
  } catch (e) {
    session.abortTransaction();
    print("NOT APPROVED (rolled back): " + e.message);
  } finally {
    session.endSession();
  }
};

print("Loaded. Type  menu()  to see all commands.");
