import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { exportSPKI, generateKeyPair, SignJWT } from "jose";
import { app } from "../src/index.ts";
import { database } from "./sqlite.ts";

const issuer = "https://trip-test.clerk.accounts.dev";
const origin = "https://trip.tixer.dev";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const pem = await exportSPKI(publicKey);
const id = crypto.randomUUID();
const trip = { id, title: "Lisbon", start: "2027-01-03", end: "2027-01-05", cover: "coast", days: {}, items: [] };
const item = { id: crypto.randomUUID(), title: "Book", packed: false, group: "Extras" };

function setup(t: TestContext) {
  const DB = database();
  DB.sqlite.exec("PRAGMA foreign_keys = ON");
  t.after(() => DB.sqlite.close());
  const env = { DB, CLERK_PEM_PUBLIC_KEY: pem, CLERK_ISSUER_URL: issuer };
  function client(user: string, azp = origin) {
    return async (path = "", method = "GET", data?: unknown) => {
      const token = await new SignJWT({ azp, sid: "test_session" })
        .setProtectedHeader({ alg: "RS256" }).setSubject(user).setIssuer(issuer)
        .setNotBefore("0s").setExpirationTime("5m").sign(privateKey);
      return app.request("/api/trips" + path, {
        method, headers: { origin, authorization: user ? "Bearer " + token : "", "content-type": "application/json" },
        body: data ? JSON.stringify(data) : undefined,
      }, env as never);
    };
  }
  return { DB, owner: client("anna"), friend: client("jo"), client };
}

test("Trip requires its own Clerk origin and keeps trips private", async t => {
  const { owner, friend, client } = setup(t);
  assert.equal((await client("")()).status, 401);
  assert.equal((await client("anna", "https://focus.tixer.dev")()).status, 401);
  const preflight = await app.request("/api/trips", { method: "OPTIONS", headers: { origin } });
  assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
  assert.equal((await app.request("/api/tasks", { method: "OPTIONS", headers: { origin } })).headers.get("access-control-allow-origin"), null);
  const create = await owner("", "POST", { trip });
  assert.equal(create.status, 201);
  assert.equal(create.headers.get("cache-control"), "no-store");
  assert.deepEqual(await (await owner()).json(), [{ id, revision: 1, owned: 1 }]);
  assert.deepEqual(await (await friend()).json(), []);
  assert.equal((await friend("/" + id)).status, 404);
  assert.equal((await friend("/" + id, "PUT", { trip, revision: 1 })).status, 404);
  assert.equal((await friend("/" + id + "/invite", "POST")).status, 404);
  assert.equal((await friend("", "POST", { trip })).status, 409);
});

test("members can collaborate, stale writes fail, and removing a member also disables their link", async t => {
  const { owner, friend, DB } = setup(t);
  const path = "/" + id;
  await owner("", "POST", { trip });
  const { token } = await (await owner(path + "/invite", "POST")).json();
  assert.ok(token);
  assert.notEqual(DB.sqlite.prepare("SELECT invite_hash FROM trips").get()?.invite_hash, token);
  const join = () => friend("/join", "POST", { token, name: "Jo" });
  assert.deepEqual(await (await join()).json(), { id });
  assert.equal((await join()).status, 200);
  assert.deepEqual(await (await friend()).json(), [{ id, revision: 1, owned: 0 }]);
  assert.equal((await friend(path + "/invite", "POST")).status, 404);
  assert.equal((await friend(path + "/sharing")).status, 404);
  assert.equal((await friend(path, "DELETE", { revision: 1 })).status, 409);
  const next = { ...trip, items: [item] };
  assert.deepEqual(await (await friend(path, "PUT", { trip: next, revision: 1 })).json(), { revision: 2 });
  assert.equal((await owner(path, "PUT", { trip, revision: 1 })).status, 409);
  assert.equal((await owner(path, "DELETE", { revision: 1 })).status, 409);
  assert.deepEqual((await (await owner(path)).json()).trip, next);
  const { members } = await (await owner(path + "/sharing")).json();
  assert.equal(members.length, 1);
  assert.equal(members[0].name, "Jo");
  assert.equal((await owner(path + "/members/" + members[0].id, "DELETE")).status, 200);
  assert.equal((await join()).status, 404);
  assert.equal((await friend(path)).status, 404);
  assert.equal((await friend(path, "PUT", { trip, revision: 2 })).status, 404);
});

test("invites expire or rotate, editors can leave, deletion cleans up memberships", async t => {
  const { owner, friend, DB } = setup(t);
  const path = "/" + id;
  await owner("", "POST", { trip });
  const invite = async () => (await (await owner(path + "/invite", "POST")).json()).token;
  const join = (token: string) => friend("/join", "POST", { token, name: "Jo" });
  const first = await invite();
  DB.sqlite.exec("UPDATE trips SET invite_expires = '2020-01-01T00:00:00Z'");
  assert.equal((await join(first)).status, 404);
  const second = await invite();
  const last = await invite();
  assert.equal((await join(second)).status, 404);
  assert.equal((await join(last)).status, 200);
  await friend(path + "/members/me", "DELETE");
  assert.equal((await friend(path)).status, 404);
  await join(last);
  await owner(path + "/invite", "DELETE");
  assert.equal((await friend(path)).status, 200);
  assert.equal((await owner(path, "DELETE", { revision: 1 })).status, 200);
  assert.deepEqual(DB.sqlite.prepare("SELECT id FROM trip_members").all(), []);
  assert.deepEqual(await (await friend()).json(), []);
});

test("the API accepts itinerary details and rejects malformed trips", async t => {
  const { owner } = setup(t);
  const event = { id: crypto.randomUUID(), title: "Fly", kind: "Flight", flightCode: "TP1", notes: "", start: 5, end: 70 };
  for (const patch of [{ end: "2027-02-31" }, { items: [item, item] }, { days: { 0: { events: [event, event] } } },
    { days: { 0: { stay: { name: "Hotel", link: "invalid" } } } }, { days: { 3: { events: [event] } } }]) {
    assert.equal((await owner("", "POST", { trip: { ...trip, ...patch } })).status, 400);
  }
  const days = { 0: { events: [event], stay: { name: "Inn", paid: true, link: "https://example.org" } }, 1: { stay: "Guesthouse" } };
  assert.equal((await owner("", "POST", { trip: { ...trip, days } })).status, 201);
});
