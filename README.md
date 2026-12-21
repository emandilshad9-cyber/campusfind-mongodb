# CampusFind — Database

CampusFind is a campus lost-and-found app built on MongoDB. This repository contains the database setup and sample data used to understand and test the project.

## Collections

| Collection | Purpose | Count in seed |
|------------|---------|---------------|
| `users` | Students and admin accounts (`name`, `regNo`, `email`, `role`) | 7 |
| `items` | Lost/found item listings | 12 |
| `activity_log` | Audit log of actions | 0 (empty, created in seed) |

### `items` schema (validation rules)

Required fields: `type`, `name`, `category`, `location`, `date`, `reportedAt`, `status`

- `type`: `"lost"` or `"found"`
- `status`: `"open"`, `"claimed"` or `"returned"`
- Optional: `returnedAt`, `reportedBy`, `attributes`, `images`, `tags`, `claims` (array of `{ claimantId, claimedAt, proof, status }`)

## Files

- `seed.js` — creates the database, collections and validation rules, and inserts 7 users + 12 items
- `add_data.js` — adds additional/sample data
- `queries.js` — example queries showing how the data is used
- `app/` — the application (`server.js`, `package.json`, `public/index.html`)

## Seed data notes

- 7 users: 6 students (`FA23-BCS-*`, `FA22-BCS-*`) and 1 admin (`admin@campus.edu`, role `admin`)
- 12 items: mix of lost/found across locations (Library, Cafeteria, Lab 3, Ground, Admin Block)
- Includes one intentional duplicate **Student ID Card** (Admin Block) for the duplicates query
- Items cover all three statuses: `open`, `claimed`, `returned`

## Running the seed (optional)

```javascript
// inside mongosh
load("C:/campusfind/seed.js")
