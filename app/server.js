// CampusFind v2: accounts, report approval by admin, evidence-based claims
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { MongoClient, ObjectId } = require('mongodb');
const client = new MongoClient('mongodb://127.0.0.1:27017/?directConnection=true');
let db; const sessions = new Map();
const hash = (pw, salt = crypto.randomBytes(8).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const same = (pw, h) => hash(pw, h.split(':')[0]) === h;
const readBody = req => new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => r(d ? JSON.parse(d) : {})); });
const who = req => sessions.get(((req.headers.cookie || '').match(/sid=(\w+)/) || [])[1]);
const start = u => { const t = crypto.randomBytes(16).toString('hex'); sessions.set(t, { id: u._id, name: u.name, role: u.role }); return `sid=${t}; Path=/; HttpOnly`; };
const need = u => { if (!u) throw new Error('Please log in first'); return u; };
const adminOnly = u => { if (need(u).role !== 'admin') throw new Error('Only an admin can do this'); return u; };
const tx = async fn => { const s = client.startSession(); try { await s.withTransaction(() => fn(s)); return { ok: true }; } catch (e) { return { ok: false, message: e.message }; } finally { await s.endSession(); } };
const log = (s, action, itemId, userId) => db.collection('activity_log').insertOne({ action, itemId, userId, at: new Date() }, { session: s });
const items = () => db.collection('items'), users = () => db.collection('users');
const PUB = { approval: 'approved' };

const routes = {
  'GET /api/me': async (r, q, u) => ({ user: u ? { name: u.name, role: u.role } : null }),
  'POST /api/logout': async (r) => ({ ok: true, _cookie: 'sid=; Path=/; Max-Age=0' }),

  'POST /api/register': async (req) => {
    const b = await readBody(req);
    if (!b.name || !b.email || !b.password) return { ok: false, message: 'Name, email and password are required' };
    if (await users().findOne({ email: b.email })) return { ok: false, message: 'This email is already registered' };
    const u = { name: b.name, regNo: b.regNo || '', email: b.email, role: 'student', passwordHash: hash(b.password) };
    u._id = (await users().insertOne(u)).insertedId;
    return { ok: true, _cookie: start(u) };
  },
  'POST /api/login': async (req) => {
    const b = await readBody(req), u = await users().findOne({ email: b.email });
    if (!u || !u.passwordHash || !same(b.password || '', u.passwordHash)) return { ok: false, message: 'Wrong email or password' };
    return { ok: true, _cookie: start(u) };
  },

  'GET /api/stats': async () => {
    const [total, lost, found, returned] = await Promise.all([items().countDocuments(PUB), items().countDocuments({ ...PUB, type: 'lost' }),
      items().countDocuments({ ...PUB, type: 'found' }), items().countDocuments({ ...PUB, status: 'returned' })]);
    const top = f => items().aggregate([{ $match: { ...PUB, type: 'lost' } }, { $group: { _id: '$' + f, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 6 }]).toArray();
    return { total, lost, found, returned, recoveryPercent: total ? Math.round(returned / total * 1000) / 10 : 0, byCategory: await top('category'), byLocation: await top('location') };
  },
  'GET /api/items': async (req, url) => {
    const q = { ...PUB }, p = url.searchParams;
    if (p.get('type')) q.type = p.get('type'); if (p.get('status')) q.status = p.get('status');
    const rx = k => ({ $regex: p.get(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' });
    if (p.get('category')) q.category = rx('category'); if (p.get('location')) q.location = rx('location'); if (p.get('color')) q['attributes.color'] = rx('color'); if (p.get('brand')) q['attributes.brand'] = rx('brand');
    if (p.get('q')) q.name = { $regex: p.get('q').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    return items().find(q, { projection: { name: 1, type: 1, category: 1, location: 1, status: 1, reportedAt: 1, 'attributes.brand': 1, 'attributes.color': 1 } }).sort({ reportedAt: -1 }).limit(100).toArray();
  },
  'GET /api/mine': async (r, q, u) => items().find({ reportedBy: new ObjectId(need(u).id) }, { projection: { name: 1, type: 1, approval: 1, status: 1 } }).sort({ reportedAt: -1 }).toArray(),

  'POST /api/report': async (req, q, u) => { const b = await readBody(req);
    try { need(u); } catch (e) { return { ok: false, message: e.message }; }
    const r = await tx(async s => { const now = new Date();
      const i = await items().insertOne({ type: b.type, name: b.name, category: b.category, location: b.location, date: now, reportedAt: now, status: 'open', approval: 'pending',
        returnedAt: null, reportedBy: new ObjectId(u.id), attributes: { ...(b.color && { color: b.color }), ...(b.brand && { brand: b.brand }) }, images: [], tags: [], claims: [] }, { session: s });
      await log(s, 'report_' + b.type, i.insertedId, new ObjectId(u.id)); });
    return r.ok ? { ok: true, message: 'Report saved. It is waiting for admin approval before it becomes public.' } : r; },

  'POST /api/claim': async (req, q, u) => { const b = await readBody(req);
    try { need(u); } catch (e) { return { ok: false, message: e.message }; }
    if (!b.proof) return { ok: false, message: 'Please describe your proof of ownership' };
    const r = await items().updateOne({ _id: new ObjectId(b.itemId), ...PUB, status: { $ne: 'returned' }, 'claims.claimantId': { $ne: new ObjectId(u.id) } },
      { $push: { claims: { claimantId: new ObjectId(u.id), claimedAt: new Date(), proof: b.proof, status: 'pending' } }, $set: { status: 'claimed' } });
    return r.matchedCount ? { ok: true, message: 'Claim sent. The admin will review the proof of every claimant.' } : { ok: false, message: 'You already claimed this item, or it is not available' }; },

  'GET /api/admin/reports': async (r, q, u) => { adminOnly(u);
    const rows = await items().find({ approval: 'pending' }).sort({ reportedAt: 1 }).toArray();
    const us = await users().find({ _id: { $in: rows.map(x => x.reportedBy) } }).toArray();
    return rows.map(x => ({ _id: x._id, name: x.name, type: x.type, category: x.category, location: x.location, by: (us.find(y => y._id.equals(x.reportedBy)) || {}).name })); },
  'POST /api/admin/report': async (req, q, u) => { const b = await readBody(req);
    return tx(async s => { adminOnly(u); const id = new ObjectId(b.itemId);
      await items().updateOne({ _id: id }, { $set: { approval: b.decision === 'approve' ? 'approved' : 'rejected' } }, { session: s });
      await log(s, b.decision + '_report', id, new ObjectId(u.id)); }); },

  'GET /api/admin/claims': async (r, q, u) => { adminOnly(u);
    const rows = await items().find({ ...PUB, 'claims.status': 'pending' }).toArray();
    const ids = rows.flatMap(x => x.claims.map(c => c.claimantId)), us = await users().find({ _id: { $in: ids } }).toArray();
    return rows.map(x => ({ _id: x._id, name: x.name, claims: x.claims.map(c => { const p = us.find(y => y._id.equals(c.claimantId)) || {};
      return { claimantId: c.claimantId, who: p.name, regNo: p.regNo, proof: c.proof, status: c.status, at: c.claimedAt }; }) })); },
  'POST /api/admin/approve': async (req, q, u) => { const b = await readBody(req);
    return tx(async s => { adminOnly(u); const id = new ObjectId(b.itemId), cid = new ObjectId(b.claimantId), now = new Date();
      const r = await items().updateOne({ _id: id, claims: { $elemMatch: { claimantId: cid, status: 'pending' } } },
        { $set: { 'claims.$[m].status': 'approved', 'claims.$[o].status': 'rejected', status: 'returned', returnedAt: now } },
        { arrayFilters: [{ 'm.claimantId': cid }, { 'o.claimantId': { $ne: cid } }], session: s });
      if (!r.matchedCount) throw new Error('No pending claim found');
      await log(s, 'approve_claim', id, new ObjectId(u.id)); }); },

  'GET /api/usage': async () => ({ counts: { items: await items().countDocuments(), users: await users().countDocuments(), activity_log: await db.collection('activity_log').countDocuments() },
    log: await db.collection('activity_log').aggregate([{ $sort: { at: -1 } }, { $limit: 15 },
      { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'u' } }, { $lookup: { from: 'items', localField: 'itemId', foreignField: '_id', as: 'i' } },
      { $project: { _id: 0, action: 1, at: 1, by: { $arrayElemAt: ['$u.name', 0] }, item: { $arrayElemAt: ['$i.name', 0] } } }]).toArray() })
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost'), h = routes[req.method + ' ' + url.pathname];
  if (h) { let out, code = 200; try { out = await h(req, url, who(req)); } catch (e) { out = { ok: false, message: e.message }; }
    const hd = { 'Content-Type': 'application/json' }; if (out && out._cookie) { hd['Set-Cookie'] = out._cookie; delete out._cookie; }
    res.writeHead(code, hd); return res.end(JSON.stringify(out)); }
  fs.readFile(path.join(__dirname, 'public', 'index.html'), (e, d) => { if (e) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(d); });
}).listen(3000, async () => {
  await client.connect(); db = client.db('campusfind');
  await items().updateMany({ approval: { $exists: false } }, { $set: { approval: 'approved' } });   // old items count as approved
  for (const u of await users().find({ passwordHash: { $exists: false } }).toArray())              // give existing users a starting password
    await users().updateOne({ _id: u._id }, { $set: { passwordHash: hash(u.role === 'admin' ? 'admin123' : 'campus123') } });
  console.log('CampusFind running at http://localhost:3000  (Ctrl+C to stop)');
});
