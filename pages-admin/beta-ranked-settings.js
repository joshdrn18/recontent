const endpoint = "/api/admin/beta-ranked-settings";
const descriptions = {
    EASY: "Lower opponent power and fewer attacks.",
    NORMAL: "Matched power and balanced moves.",
    HARD: "Higher opponent power and more attacks."
};

export function mountBetaRankedSettings(target, api) {
    if (!target || target.querySelector("[data-beta-ai]")) return;
    const panel = document.createElement("section");
    panel.className = "panel";
    panel.setAttribute("data-beta-ai", "");
    panel.setAttribute("aria-labelledby", "beta-ai-title");
    panel.innerHTML = `
        <style>
            [data-beta-ai] .beta-ai-controls {
                display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:14px 0;
            }
            [data-beta-ai] .beta-ai-field {
                display:flex;flex-direction:column;justify-content:space-between;gap:6px;
                background:#101925;border:1px solid #35455a;border-radius:10px;padding:12px;
                min-width:0;
            }
            [data-beta-ai] .beta-ai-field label { color:#f1e9dc;font-weight:650; }
            [data-beta-ai] .beta-ai-field select {
                min-height:38px;color:#f1e9dc;background:#141f2e;border:1px solid #51647d;
                border-radius:7px;padding:0 8px;font:inherit;
            }
            [data-beta-ai] .beta-ai-switch { display:flex;align-items:center;gap:8px;min-height:38px; }
            [data-beta-ai] .beta-ai-switch input { width:18px;height:18px;accent-color:#e0bc7e; }
            [data-beta-ai] :is(select,input):focus-visible { outline:2px solid #f0d19b;outline-offset:2px; }
            [data-beta-ai] .beta-ai-buttons { display:flex;align-items:center;flex-wrap:wrap;gap:8px; }
            [data-beta-ai] .beta-ai-status { margin:9px 0 0;min-height:1.5em; }
            [data-beta-ai] .beta-ai-status[data-tone="error"] { color:#ffc1bc; }
            [data-beta-ai] .beta-ai-status[data-tone="success"] { color:#a7e6c8; }
            @media (max-width:560px) { [data-beta-ai] .beta-ai-controls { grid-template-columns:1fr; } }
        </style>
        <h3 id="beta-ai-title">Ranked AI Settings</h3>
        <p>Manage new Beta Ranked duels against Firstlight Sentinel.</p>
        <form>
            <div class="beta-ai-controls">
                <div class="beta-ai-field">
                    <label for="beta-ai-enabled">Availability</label>
                    <label class="beta-ai-switch">
                        <input id="beta-ai-enabled" type="checkbox" disabled>
                        <span>Allow new Ranked AI duels</span>
                    </label>
                    <small class="muted">Pausing lets current duels finish.</small>
                </div>
                <div class="beta-ai-field">
                    <label for="beta-ai-difficulty">Difficulty for new duels</label>
                    <select id="beta-ai-difficulty" aria-describedby="beta-ai-description" disabled>
                        <option value="EASY">Easy</option>
                        <option value="NORMAL" selected>Normal</option>
                        <option value="HARD">Hard</option>
                    </select>
                    <small id="beta-ai-description" class="muted"></small>
                </div>
            </div>
            <div class="beta-ai-buttons">
                <button class="btn" type="submit" disabled>Save AI Settings</button>
                <button class="btn secondary" type="button" data-beta-ai-reload>Reload Settings</button>
            </div>
            <p class="beta-ai-status" role="status"></p>
        </form>`;
    const hero = target.querySelector(".hero");
    if (hero) hero.after(panel);
    else target.prepend(panel);

    const form = panel.querySelector("form");
    const enabled = panel.querySelector("#beta-ai-enabled");
    const difficulty = panel.querySelector("#beta-ai-difficulty");
    const description = panel.querySelector("#beta-ai-description");
    const save = form.querySelector('[type="submit"]');
    const reload = form.querySelector("[data-beta-ai-reload]");
    const status = form.querySelector('[role="status"]');
    let config = null;
    let busy = false;
    let conflicted = false;

    function show(message, tone = "") {
        status.textContent = message;
        status.dataset.tone = tone;
    }

    function updateControls() {
        description.textContent = descriptions[difficulty.value];
        const editable = !!config && !busy && !conflicted;
        enabled.disabled = !editable;
        difficulty.disabled = !editable;
        save.disabled = !editable ||
            (config.enabled === enabled.checked && config.difficulty === difficulty.value);
        reload.disabled = busy;
    }

    function accept(result) {
        const record = result.config;
        if (typeof record?.enabled !== "boolean" || !Object.hasOwn(descriptions, record.difficulty) ||
            !Number.isSafeInteger(record.revision)) throw new Error("Ranked AI settings could not be read.");
        config = record;
        enabled.checked = config.enabled;
        difficulty.value = config.difficulty;
        conflicted = false;
    }

    async function load() {
        busy = true;
        updateControls();
        show("Loading Ranked AI settings…");
        try {
            accept(await api(endpoint));
            show("");
        } catch (error) {
            show(error.message, "error");
        } finally {
            busy = false;
            updateControls();
        }
    }

    form.addEventListener("input", () => {
        show("");
        updateControls();
    });
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (save.disabled) return;
        const values = {enabled:enabled.checked,difficulty:difficulty.value,revision:config.revision};
        busy = true;
        updateControls();
        show("Saving Ranked AI settings…");
        try {
            const result = await api(endpoint, "PUT", values);
            accept(result);
            show(result.message || "Ranked AI settings saved.", "success");
        } catch (error) {
            conflicted = error.status === 409;
            show(error.message, "error");
        } finally {
            busy = false;
            updateControls();
        }
    });
    reload.addEventListener("click", load);
    void load();
}
