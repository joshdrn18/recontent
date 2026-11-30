const previous = "https://3781239c.carduniverse-admin.pages.dev";
const game = "https://carduniverse.inipastiuy-41f.workers.dev";
const assets = /* PUBLIC_CONSOLE_ASSETS */ {};
const pageHeaders = {
    "content-type": "text/html; charset=utf-8",
    "content-security-policy": "default-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-robots-tag": "noindex, nofollow"
};

const consoleStyles = `
#cu-nav { background: linear-gradient(165deg, #1e2635, #101720 68%); }
#cu-top { background: linear-gradient(103deg, #292d38, #161e2a 75%); }
#cu-nav a[aria-current="page"] {
    background: linear-gradient(105deg,#d3aa5e2c,#d3aa5e0c);
    color: #ffe3af;
    box-shadow: inset 2px 0 #dfba76;
}
#cu-nav a:focus-visible, #cu-nav summary:focus-visible, #cu-top button:focus-visible {
    outline: 2px solid #e3bf7e;
    outline-offset: 2px;
}
`;

function replaceOnce(source, original, replacement) {
    const offset = source.indexOf(original);
    if (offset < 0 || source.indexOf(original, offset + original.length) >= 0) {
        throw new Error("The pinned admin module has changed.");
    }
    return source.slice(0, offset) + replacement + source.slice(offset + original.length);
}

function updateOperations(source) {
    const capacityInput = '      <label>Member limit <input id="ops-guild-capacity" type="number" required min="5" max="1000" step="1"></label>\n';
    source = replaceOnce(source, JSON.stringify(capacityInput).slice(1, -1), "");
    source = replaceOnce(source, '    const guildCapacity = byId("ops-guild-capacity");\n', "");
    source = replaceOnce(source, "        guildCapacity.disabled = !guild;\n", "");
    source = replaceOnce(source, "Server limit 5–1,000", "Fixed capacity 50");
    source = replaceOnce(source, "        guildCapacity.min = Math.max(5, guild?.member_count ?? 0);\n", "");
    source = replaceOnce(source, '        guildCapacity.value = guild?.member_limit ?? "";\n', "");
    source = replaceOnce(source, "            member_limit:guildCapacity.valueAsNumber,\n", "");
    return replaceOnce(source, "[guildCapacity,guildLevel", "[guildLevel");
}

function updateRecordEditor(source) {
    source = replaceOnce(source, 'N("member_limit","Member capacity",5,1000),', "");
    const marker = "if(meta.children.length)right.append(meta);";
    source = replaceOnce(source, marker,
        'if(type==="guild"){const cap=e("div",undefined,"cue-metric");' +
        'cap.append(e("small","Fixed capacity"),e("b",50));meta.append(cap);}' + marker);
    source = replaceOnce(source, "export async function mount(id,host){", "export async function mount(id,host,preferred){");
    source = replaceOnce(source, "const v=++generation,c=cfg[type];",
        'if(id==="live")history.replaceState(null,"","/#live/"+type);const v=++generation,c=cfg[type];');
    return replaceOnce(source, "await choose(types[0]);}", "await choose(types.includes(preferred)?preferred:types[0]);}");
}

function updateBetaHelp(source) {
    const updated = source
        .replace("Bot-only Ranked testing", "Ranked against AI")
        .replace("Beta Testers always play Ranked against bots. New players under six completed Ranked games and rating at or below 1,200 can receive training bots when no human is queued, with a 40% bot chance when a human is available. Bots and Beta Testers do not appear on the public Ranked ladder.",
            "Beta testers can use the regular Ranked button to play an AI opponent immediately. Results are visible in Battle Records and leave public rating unchanged.")
        .replace("Promote regular collector accounts. Testers keep normal player accounts and game data, but Ranked matchmaking routes them to bots only.",
            "Enable access to Ranked AI duels for a collector. Casual matchmaking stays available.")
        .replaceAll("BOT-ONLY RANKED", "RANKED AI")
        .replaceAll("RANKED TESTS", "RANKED AI DUELS")
        .replace("Beta Tester enabled. Ranked will use bots only.",
            "Beta Tester enabled. Access follows the Ranked AI availability setting.");
    const mount = 'if(name==="beta")loadBeta();';
    return 'import { mountBetaRankedSettings } from "/beta-ranked-settings.js";\n' +
        replaceOnce(updated, mount, 'if(name==="beta"){mountBetaRankedSettings($("beta"),api);loadBeta();}');
}

function gameSession(cookie) {
    return (cookie || "").split(";").map(part => part.trim())
        .find(part => part.startsWith("cu_session="));
}

function connectionResponse(body, status = 200, headers = {}) {
    return Response.json(body, {
        status,
        headers: {"cache-control":"no-store", "x-content-type-options":"nosniff", ...headers}
    });
}

async function probe(origin, path, label, options = {}) {
    try {
        return await fetch(new URL(path, origin), {
            redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(8000), ...options
        });
    } catch {
        throw new Error(label + " did not respond.");
    }
}

async function probeJson(response, label) {
    if (!response.ok) throw new Error(label + " returned HTTP " + response.status + ".");
    const data = await response.json().catch(() => null);
    if (data?.ok !== true) throw new Error(label + " did not return valid status data.");
    return data;
}

async function health(origin, label) {
    const response = await probe(origin, "/api/health", label);
    const data = await probeJson(response, label);
    if (data.database === false) throw new Error(label + " could not connect to the database.");
    const build = response.headers.get("x-carduniverse-build");
    if (data.database !== true || !Number.isSafeInteger(data.cards) || data.cards < 0 || !build) {
        throw new Error(label + " returned incomplete health data.");
    }
    return {ok:true, database:data.database, cards:data.cards, build};
}

async function revisions(origin, label) {
    const response = await probe(origin, "/api/card-image-revisions", label);
    const data = await probeJson(response, label);
    const cards = data.cards;
    if (!Array.isArray(cards) || cards.some(card =>
        typeof card?.card_code !== "string" ||
        typeof card?.art_path !== "string" ||
        !/^\/media\/cards\/full-uploads\/[a-zA-Z0-9_-]+\/[a-f0-9-]+\.(png|jpg|webp)$/.test(card.art_path)
    )) {
        throw new Error(label + " returned invalid card revisions.");
    }
    return cards;
}

async function verifyImage(path, adminPath) {
    const response = await probe(game, path, "Published APK image", {method:"HEAD"});
    const type = response.headers.get("content-type") || "";
    if (!adminPath || path !== adminPath || !response.ok || !type.startsWith("image/")) {
        return {match:false, type};
    }
    const admin = await probe(previous, adminPath, "Published admin image", {method:"HEAD"});
    const tag = response.headers.get("etag");
    const adminTag = admin.headers.get("etag");
    return {
        match: admin.ok && admin.headers.get("content-type") === type &&
            (!tag || !adminTag || tag === adminTag),
        type
    };
}

async function productionConnection(request, url) {
    if (request.method !== "GET") {
        return connectionResponse({ok:false,error:"Method not allowed."}, 405, {allow:"GET"});
    }
    const session = gameSession(request.headers.get("cookie"));
    if (!session) return connectionResponse({ok:false,error:"Master Admin session required."}, 401);

    try {
        const response = await probe(game, "/api/admin/profile", "Master Admin session check",
            {headers:{cookie:session}});
        if (response.status === 401) {
            return connectionResponse({ok:false,error:"Sign in again to verify the production connection."}, 401);
        }
        if (response.status === 403) {
            return connectionResponse({ok:false,error:"Master Admin access is required."}, 403);
        }
        const profile = await probeJson(response, "Master Admin session check");
        if (!(Number(profile.profile?.access_level) >= 100)) {
            return connectionResponse({ok:false,error:"Master Admin access is required."}, 403);
        }

        // Probe the public routes used by the console and APK without forwarding the session.
        const cardCode = url.searchParams.get("card");
        const cardCheck = Promise.all([
            revisions(previous, "Admin card revisions"),
            revisions(game, "APK card revisions")
        ]);
        if (cardCode !== null) {
            const [adminCards, gameCards] = await cardCheck;
            const card = gameCards.find(card => card.card_code === cardCode);
            if (!card) return connectionResponse({ok:false,error:"No published image revision was found for this card."}, 404);
            const adminCard = adminCards.find(item => item.card_code === cardCode);
            return connectionResponse({ok:true, image:await verifyImage(card.art_path, adminCard?.art_path)});
        }

        const [[adminCards, gameCards], admin, backend] = await Promise.all([
            cardCheck,
            health(previous, "Admin game API"),
            health(game, "APK game API")
        ]);
        const adminPaths = new Map(adminCards.map(card => [card.card_code, card.art_path]));
        const revisionMatch = adminPaths.size === adminCards.length &&
            new Set(gameCards.map(card => card.card_code)).size === gameCards.length &&
            adminPaths.size === gameCards.length &&
            gameCards.every(card => adminPaths.get(card.card_code) === card.art_path);
        return connectionResponse({ok:true, admin, game:backend, revisions:gameCards, revisionMatch});
    } catch (error) {
        return connectionResponse({ok:false,error:error.message}, 502);
    }
}

export default {
    async fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === "/console-sync-status") return productionConnection(request, url);
        const read = request.method === "GET" || request.method === "HEAD";
        const key = url.pathname === "/login" ? "/" : url.pathname;
        if (read && Object.hasOwn(assets, key)) {
            const contentType = key === "/" ? "text/html" : key.endsWith(".css") ? "text/css" : "text/javascript";
            const responseHeaders = {
                ...pageHeaders,
                "content-type": contentType + "; charset=utf-8"
            };
            if (request.method === "HEAD") return new Response(null, {headers: responseHeaders});
            const bytes = Uint8Array.from(atob(assets[key]), value => value.charCodeAt(0));
            const body = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
            return new Response(body, {headers: responseHeaders});
        }
        if (read && url.pathname === "/firstlight-console.css") {
            return new Response(request.method === "HEAD" ? null : consoleStyles, {
                headers: {"content-type":"text/css; charset=utf-8", "cache-control":"no-store"}
            });
        }

        // Send session checks and admin edits to the game API without a second Pages proxy.
        const gameRoute = url.pathname.startsWith("/api/admin/") ||
            ["/api/auth/login", "/api/auth/logout", "/api/me"].includes(url.pathname);
        const upstream = gameRoute ? game : previous;
        const target = new URL(upstream);
        target.pathname = url.pathname;
        target.search = url.search;
        const headers = new Headers(request.headers);
        headers.delete("host");
        const origin = headers.get("origin");
        if (!read && origin && origin !== url.origin) {
            return Response.json({ok:false,error:"Open the Admin Console directly at " + url.origin +
                " before saving settings."}, {status:403});
        }
        if (origin === url.origin) headers.set("origin", upstream);
        if (gameRoute) {
            const session = gameSession(headers.get("cookie"));
            headers.delete("cookie");
            if (session) headers.set("cookie", session);
        }
        const result = await fetch(target, {
            method: request.method, headers, body: read ? null : request.body, redirect: "manual"
        });
        const outgoing = new Headers(result.headers);
        const location = outgoing.get("location");
        if (location) {
            const redirect = new URL(location, upstream);
            if (redirect.origin === upstream) outgoing.set("location", redirect.pathname + redirect.search + redirect.hash);
        }

        const editor = url.pathname === "/unified-ops.js" ? updateOperations
            : url.pathname === "/unified-editor.js" ? updateRecordEditor
            : url.pathname === "/unified-phase.js" ? updateBetaHelp : null;
        if (request.method === "GET" && editor && result.ok) {
            // This route serves one bounded JavaScript module from the pinned deployment.
            const source = await result.text();
            if (source.length > 150000) return new Response("Admin tools unavailable", {status: 502});
            outgoing.delete("content-length");
            outgoing.delete("content-encoding");
            outgoing.delete("etag");
            try {
                return new Response(editor(source), {status: result.status, headers: outgoing});
            } catch (error) {
                console.error("Cannot prepare admin editor", error.message);
                return new Response(source, {status: result.status, headers: outgoing});
            }
        }

        return new Response(result.body, {status: result.status, headers: outgoing});
    }
};
