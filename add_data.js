// CampusFind - adds 40 extra sample items so the demo has realistic volume
// Run inside mongosh with:  load("C:/campusfind/add_data.js")
// Safe to run again: it removes its own earlier items first (those tagged "bulk").

db = db.getSiblingDB("campusfind");

db.items.deleteMany({ tags: "bulk" });

const users = db.users.find({ role: "student" }).toArray();

const templates = [
  { name: "Wallet", category: "Wallet", attrs: { material: "Leather" } },
  { name: "Mobile Phone", category: "Mobile Phone", attrs: { brand: "Samsung", model: "Galaxy A54" } },
  { name: "Laptop Charger", category: "Electronics", attrs: { brand: "Dell" } },
  { name: "Backpack", category: "Bag", attrs: { brand: "Adidas" } },
  { name: "Textbook", category: "Books", attrs: { subject: "Databases" } },
  { name: "Keys", category: "Keys", attrs: { keyring: "Blue tag" } },
  { name: "Water Bottle", category: "Bottle", attrs: { brand: "Milton" } },
  { name: "Umbrella", category: "Accessories", attrs: {} },
  { name: "Student ID Card", category: "ID Card", attrs: {} },
  { name: "Earphones", category: "Electronics", attrs: { brand: "Realme" } }
];
const colors = ["Black", "Blue", "Red", "Grey", "White", "Green"];
const locations = ["Library", "Cafeteria", "Lab 3", "Admin Block", "Ground", "Mosque", "Parking"];

const docs = [];
for (let i = 0; i < 40; i++) {
  const t = templates[i % templates.length];
  const color = colors[i % colors.length];
  const location = locations[(i * 3) % locations.length];
  const type = i % 3 === 0 ? "found" : "lost";

  const date = new Date(Date.UTC(2026, 8, 1 + (i * 2) % 80));          // 1 Sep onwards, unique dates
  const reportedAt = new Date(date.getTime() + (i % 2) * 86400000);

  let status = "open";
  let returnedAt = null;
  let claims = [];
  const claimer = users[(i + 2) % users.length]._id;
  const claimer2 = users[(i + 3) % users.length]._id;

  if (i % 4 === 0) {                      // returned items
    status = "returned";
    returnedAt = new Date(reportedAt.getTime() + (2 + (i % 6)) * 86400000);
    claims = [{ claimantId: claimer, claimedAt: new Date(reportedAt.getTime() + 86400000),
                proof: "Described the item", status: "approved" }];
  } else if (i % 7 === 0) {               // claimed, waiting for admin
    status = "claimed";
    claims = [{ claimantId: claimer, claimedAt: new Date(reportedAt.getTime() + 86400000),
                proof: "Knows contents", status: "pending" }];
  } else if (i % 9 === 0) {               // open with two competing claims
    claims = [
      { claimantId: claimer, claimedAt: new Date(reportedAt.getTime() + 86400000), proof: "Has a photo", status: "pending" },
      { claimantId: claimer2, claimedAt: new Date(reportedAt.getTime() + 2 * 86400000), proof: "Knows a mark on it", status: "pending" }
    ];
  }

  docs.push({
    type: type,
    name: color + " " + t.name,
    category: t.category,
    description: color + " " + t.name.toLowerCase() + " " + (type === "lost" ? "lost" : "found") + " near " + location,
    location: location,
    date: date,
    reportedAt: reportedAt,
    status: status,
    returnedAt: returnedAt,
    reportedBy: users[i % users.length]._id,
    attributes: Object.assign({ color: color }, t.attrs),
    images: [],
    tags: ["bulk", t.category.toLowerCase()],
    claims: claims
  });
}

db.items.insertMany(docs);

print("Added " + docs.length + " items.");
print("Total items now: " + db.items.countDocuments());
print("Lost: " + db.items.countDocuments({ type: "lost" }) + "   Found: " + db.items.countDocuments({ type: "found" }));
