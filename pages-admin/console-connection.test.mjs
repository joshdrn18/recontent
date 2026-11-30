import assert from "node:assert/strict";
import test from "node:test";
import consoleWorker from "./current-console-overlay.mjs";

const endpoint = "https://carduniverse-admin.pages.dev/console-sync-status";
const consoleOrigin = "https://3781239c.carduniverse-admin.pages.dev";
const gameOrigin = "https://carduniverse.inipastiuy-41f.workers.dev";
const card = {card_code:"FL-001", art_path:"/media/cards/full-uploads/card_one/1234.webp"};
const request = (query = "") => new Request(endpoint + query, {
    headers:{cookie:"other=fixture; cu_session=example"}
});

function fixtures(t, {profile = 200, database = true, adminCards = [card], adminTag = "rev-one"} = {}) {
    return t.mock.method(globalThis, "fetch", async (url, options) => {
        const cookie = new Headers(options.headers).get("cookie");
        assert.equal(options.redirect, "manual");
        assert.ok(url.origin === consoleOrigin || url.origin === gameOrigin);
        if (url.pathname === "/api/admin/profile") {
            assert.equal(url.origin, gameOrigin);
            assert.equal(cookie, "cu_session=example");
            return Response.json({ok:profile === 200, profile:{access_level:100}}, {status:profile});
        }
        assert.equal(cookie, null);
        if (url.pathname === "/api/health") {
            return Response.json({ok:true,database,cards:69},
                {headers:{"x-carduniverse-build":"v221"}});
        }
        if (url.pathname === "/api/card-image-revisions") {
            return Response.json({ok:true,cards:url.origin === consoleOrigin ? adminCards : [card]});
        }
        assert.equal(url.pathname, card.art_path);
        assert.equal(options.method, "HEAD");
        return new Response(null, {headers:{
            "content-type":"image/webp", etag:url.origin === consoleOrigin ? adminTag : "rev-one"
        }});
    });
}

test("checks both public endpoints after direct Master Admin verification", async t => {
    const fetchMock = fixtures(t);
    const response = await consoleWorker.fetch(request());
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const health = {ok:true, database:true, cards:69, build:"v221"};
    assert.deepEqual(await response.json(), {
        ok:true, admin:health, game:health, revisions:[card], revisionMatch:true
    });
    assert.equal(fetchMock.mock.callCount(), 5);
});

test("keeps diagnostics protected without querying public data", async t => {
    const fetchMock = fixtures(t, {profile:401});
    const anonymous = await consoleWorker.fetch(new Request(endpoint));
    const expired = await consoleWorker.fetch(request());
    assert.equal(anonymous.status, 401);
    assert.equal(expired.status, 401);
    assert.match((await expired.json()).error, /Sign in again/);
    assert.equal(fetchMock.mock.callCount(), 1);
});

test("denies a signed-in account without Master Admin access", async t => {
    const fetchMock = fixtures(t, {profile:403});
    const response = await consoleWorker.fetch(request());
    assert.equal(response.status, 403);
    assert.equal(fetchMock.mock.callCount(), 1);
});

test("reports a database error instead of confirming a connection", async t => {
    fixtures(t, {database:false});
    const response = await consoleWorker.fetch(request());
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /could not connect to the database/);
});

test("reports a published revision mismatch independently of API health", async t => {
    fixtures(t, {adminCards:[]});
    const response = await consoleWorker.fetch(request());
    assert.equal(response.status, 200);
    assert.equal((await response.json()).revisionMatch, false);
});

test("compares published images using only catalog paths and their response headers", async t => {
    for (const [tag, match] of [["rev-one",true], ["rev-two",false]]) {
        fixtures(t, {adminTag:tag});
        const response = await consoleWorker.fetch(request("?card=FL-001"));
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {ok:true,image:{match,type:"image/webp"}});
        t.mock.restoreAll();
    }
});
