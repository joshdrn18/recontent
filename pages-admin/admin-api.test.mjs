import assert from "node:assert/strict";
import test from "node:test";
import consoleWorker from "./current-console-overlay.mjs";

const consoleOrigin = "https://carduniverse-admin.pages.dev";
const game = "https://carduniverse.inipastiuy-41f.workers.dev";

function edit(path, method, body, origin = consoleOrigin) {
    return new Request(consoleOrigin + path, {
        method,
        headers:{origin,cookie:"theme=dark; cu_session=example","content-type":"application/json"},
        body:JSON.stringify(body)
    });
}

test("sends an authenticated Welcome Bonus save directly to the game API", async t => {
    const bonus = {coins:350,gems:25,starter_pack_quantity:2};
    const upstream = t.mock.method(globalThis, "fetch", async (target, options) => {
        assert.equal(target.href, game + "/api/admin/welcome-bonus");
        assert.equal(options.method, "PUT");
        assert.equal(options.headers.get("origin"), game);
        assert.equal(options.headers.get("cookie"), "cu_session=example");
        assert.deepEqual(await new Response(options.body).json(), bonus);
        return Response.json({ok:true,config:bonus});
    });
    const result = await consoleWorker.fetch(edit("/api/admin/welcome-bonus", "PUT", bonus));
    assert.equal(result.status, 200);
    assert.deepEqual((await result.json()).config, bonus);
    assert.equal(upstream.mock.callCount(), 1);
});

test("leaves admin authorization to the game API for other editors", async t => {
    const upstream = t.mock.method(globalThis, "fetch", async (target, options) => {
        assert.equal(target.href, game + "/api/admin/guilds/fixture");
        assert.equal(options.method, "PATCH");
        return Response.json({ok:false,error:"Master Admin access required."},{status:403});
    });
    const response = await consoleWorker.fetch(edit("/api/admin/guilds/fixture", "PATCH", {minimum_level:3}));
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, "Master Admin access required.");
    assert.equal(upstream.mock.callCount(), 1);
});

test("rejects foreign-origin writes before contacting the game API", async t => {
    const upstream = t.mock.method(globalThis, "fetch");
    const result = await consoleWorker.fetch(edit("/api/admin/welcome-bonus", "PUT", {coins:1},
        "https://unrelated.example"));
    assert.equal(result.status, 403);
    assert.match((await result.json()).error, /Open the Admin Console directly/);
    assert.equal(upstream.mock.callCount(), 0);
});
