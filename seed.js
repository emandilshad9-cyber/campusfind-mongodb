// CampusFind - Step 3: collections, validation rules and sample data
// Run inside mongosh with:  load("C:/campusfind/seed.js")

db = db.getSiblingDB("campusfind");

// Start clean so the script can be run again safely
db.items.drop();
db.users.drop();
db.activity_log.drop();

// ---------- Collections ----------
db.createCollection("users");
db.createCollection("activity_log");

db.createCollection("items", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["type", "name", "category", "location", "date", "reportedAt", "status"],
      properties: {
        type: { enum: ["lost", "found"] },
        name: { bsonType: "string" },
        category: { bsonType: "string" },
        location: { bsonType: "string" },
        date: { bsonType: "date" },
        reportedAt: { bsonType: "date" },
        status: { enum: ["open", "claimed", "returned"] },
        claims: { bsonType: "array" }
      }
    }
  }
});

// ---------- Users ----------
db.users.insertMany([
  { name: "Eman Dilshad", regNo: "FA23-BCS-017", email: "eman@campus.edu", role: "student" },
  { name: "Amna Lodhi", regNo: "FA23-BCS-011", email: "amna@campus.edu", role: "student" },
  { name: "Aleena Hafeez", regNo: "FA23-BCS-009", email: "aleena@campus.edu", role: "student" },
  { name: "Hamayun Sultan", regNo: "FA23-BCS-021", email: "hamayun@campus.edu", role: "student" },
  { name: "Ali Raza", regNo: "FA22-BCS-101", email: "ali@campus.edu", role: "student" },
  { name: "Sara Khan", regNo: "FA22-BCS-045", email: "sara@campus.edu", role: "student" },
  { name: "Admin Office", regNo: "ADMIN-01", email: "admin@campus.edu", role: "admin" }
]);

const u = n => db.users.findOne({ name: n })._id;
const amna = u("Amna Lodhi"), aleena = u("Aleena Hafeez"), eman = u("Eman Dilshad");
const ali = u("Ali Raza"), sara = u("Sara Khan");

// ---------- Items ----------
db.items.insertMany([
  { type: "lost", name: "Black Wallet", category: "Wallet", location: "Library",
    date: ISODate("2026-11-20"), reportedAt: ISODate("2026-11-20"), status: "returned", returnedAt: ISODate("2026-11-23"),
    reportedBy: amna, attributes: { color: "Black", brand: "Fossil", material: "Leather" },
    images: ["wallet1.jpg"], tags: ["wallet", "student card"],
    claims: [{ claimantId: amna, claimedAt: ISODate("2026-11-22"), proof: "Described card number", status: "approved" }] },

  { type: "found", name: "iPhone 13", category: "Mobile Phone", location: "Cafeteria",
    date: ISODate("2026-11-18"), reportedAt: ISODate("2026-11-18"), status: "claimed", returnedAt: null,
    reportedBy: sara, attributes: { brand: "Apple", model: "iPhone 13", color: "Blue" },
    images: ["phone1.jpg", "phone2.jpg"], tags: ["phone", "apple"],
    claims: [
      { claimantId: ali, claimedAt: ISODate("2026-11-19"), proof: "Knows lock screen", status: "pending" },
      { claimantId: eman, claimedAt: ISODate("2026-11-20"), proof: "Has the box", status: "pending" }
    ] },

  { type: "lost", name: "Student ID Card", category: "ID Card", location: "Admin Block",
    date: ISODate("2026-11-15"), reportedAt: ISODate("2026-11-15"), status: "open", returnedAt: null,
    reportedBy: aleena, attributes: {}, images: [], tags: ["id"], claims: [] },

  { type: "found", name: "Casio Calculator", category: "Electronics", location: "Lab 3",
    date: ISODate("2026-11-10"), reportedAt: ISODate("2026-11-10"), status: "returned", returnedAt: ISODate("2026-11-12"),
    reportedBy: sara, attributes: { brand: "Casio", model: "fx-991" }, images: [], tags: ["calculator"],
    claims: [{ claimantId: ali, claimedAt: ISODate("2026-11-11"), proof: "Name written inside", status: "approved" }] },

  { type: "lost", name: "Blue Water Bottle", category: "Bottle", location: "Ground",
    date: ISODate("2026-11-05"), reportedAt: ISODate("2026-11-05"), status: "open", returnedAt: null,
    reportedBy: eman, attributes: { color: "Blue", brand: "Milton" }, images: [], tags: ["bottle"], claims: [] },

  // Duplicate of the Student ID Card report above (for the duplicates query)
  { type: "lost", name: "Student ID Card", category: "ID Card", location: "Admin Block",
    date: ISODate("2026-11-15"), reportedAt: ISODate("2026-11-16"), status: "open", returnedAt: null,
    reportedBy: aleena, attributes: {}, images: [], tags: ["id"], claims: [] },

  { type: "found", name: "House Keys", category: "Keys", location: "Library",
    date: ISODate("2026-11-22"), reportedAt: ISODate("2026-11-22"), status: "open", returnedAt: null,
    reportedBy: amna, attributes: { color: "Silver", keyring: "Red tag" }, images: [], tags: ["keys"], claims: [] },

  { type: "lost", name: "Laptop Charger", category: "Electronics", location: "Lab 3",
    date: ISODate("2026-11-12"), reportedAt: ISODate("2026-11-12"), status: "returned", returnedAt: ISODate("2026-11-19"),
    reportedBy: eman, attributes: { brand: "HP", color: "Black" }, images: [], tags: ["charger"],
    claims: [{ claimantId: eman, claimedAt: ISODate("2026-11-18"), proof: "Sticker on cable", status: "approved" }] },

  { type: "found", name: "Black Umbrella", category: "Accessories", location: "Cafeteria",
    date: ISODate("2026-11-24"), reportedAt: ISODate("2026-11-24"), status: "open", returnedAt: null,
    reportedBy: sara, attributes: { color: "Black" }, images: [], tags: ["umbrella"], claims: [] },

  { type: "lost", name: "Notebook", category: "Books", location: "Library",
    date: ISODate("2026-10-28"), reportedAt: ISODate("2026-10-28"), status: "open", returnedAt: null,
    reportedBy: ali, attributes: { color: "Green" }, images: [], tags: ["notebook"], claims: [] },

  { type: "lost", name: "Wireless Earbuds", category: "Electronics", location: "Library",
    date: ISODate("2026-11-17"), reportedAt: ISODate("2026-11-17"), status: "open", returnedAt: null,
    reportedBy: aleena, attributes: { brand: "Samsung", color: "White" }, images: [], tags: ["earbuds"],
    claims: [
      { claimantId: sara, claimedAt: ISODate("2026-11-21"), proof: "Case has a scratch", status: "pending" },
      { claimantId: ali, claimedAt: ISODate("2026-11-22"), proof: "Matches serial", status: "pending" }
    ] },

  { type: "found", name: "Grey Backpack", category: "Bag", location: "Ground",
    date: ISODate("2026-11-19"), reportedAt: ISODate("2026-11-19"), status: "returned", returnedAt: ISODate("2026-11-21"),
    reportedBy: amna, attributes: { color: "Grey", brand: "Adidas" }, images: [], tags: ["bag"],
    claims: [{ claimantId: ali, claimedAt: ISODate("2026-11-20"), proof: "Described contents", status: "approved" }] }
]);

// ---------- Check ----------
print("Users:  " + db.users.countDocuments() + "  (expected 7)");
print("Items:  " + db.items.countDocuments() + "  (expected 12)");
print("Done. Try: db.items.findOne({ name: 'iPhone 13' })");
