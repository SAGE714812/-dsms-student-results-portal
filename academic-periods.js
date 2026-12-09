
// ==============================================
// DSMS RESULTS PORTAL
// ACADEMIC SESSIONS & TERMS MANAGEMENT
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const form = $("periodForm");
    const table = $("periodTable");
    const message = $("message");
    const saveButton = $("saveButton");

    let periods = [];

    function showMessage(text, type) {
        message.textContent = text;
        message.className = "message " + type;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[c]);
    }

    // DATABASE CONNECTION

    if (!db) {
        showMessage("Supabase connection not found. Check supabase.js.", "error");
        return;
    }

    // VERIFY ADMINISTRATOR

    try {

        const { data: sessionData, error: sessionError } =
            await db.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData.session?.user;

        if (!user) {
            location.href = "adml.html";
            return;
        }

        const { data: admin, error } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (error) throw error;

        if (!admin) {
            await db.auth.signOut();
            location.href = "adml.html";
            return;
        }

    } catch (error) {

        showMessage("Administrator verification failed: " + error.message, "error");
        return;
    }

    // LOAD ACADEMIC PERIODS

    async function loadPeriods() {

        table.innerHTML =
            '<tr><td colspan="5">Loading academic periods...</td></tr>';

        try {

            const { data, error } = await db
                .from("academic_periods")
                .select("id,academic_session,term,is_current,created_at")
                .order("academic_session", { ascending: false })
                .order("term");

            if (error) throw error;

            periods = data || [];

            displayPeriods();

        } catch (error) {

            table.innerHTML =
                '<tr><td colspan="5">Unable to load academic periods.</td></tr>';

            showMessage("Loading failed: " + error.message, "error");
        }
    }

    // DISPLAY PERIODS

    function displayPeriods() {

        if (!periods.length) {
            table.innerHTML =
                '<tr><td colspan="5">No academic periods created yet.</td></tr>';
            return;
        }

        table.innerHTML = periods.map((period, index) => `

            <tr>
                <td>${index + 1}</td>

                <td>${escapeHTML(period.academic_session)}</td>

                <td>${escapeHTML(period.term)}</td>

                <td>
                    ${
                        period.is_current
                        ? '<span class="badge">CURRENT PERIOD</span>'
                        : 'Not Current'
                    }
                </td>

                <td>
                    ${
                        period.is_current
                        ? '<button type="button" disabled>Current</button>'
                        : `<button type="button" class="gold"
                            data-action="current"
                            data-id="${escapeHTML(period.id)}">
                            Set as Current
                           </button>`
                    }
                </td>
            </tr>

        `).join("");
    }

    // CREATE ACADEMIC PERIOD

    form.addEventListener("submit", async function(event) {

        event.preventDefault();

        const academicSession =
            $("academicSession").value.trim();

        const term = $("term").value;

        const makeCurrent = $("makeCurrent").checked;

        if (!/^\d{4}\/\d{4}$/.test(academicSession)) {
            showMessage(
                "Enter the session in this format: 2026/2027.",
                "error"
            );
            return;
        }

        const years = academicSession.split("/").map(Number);

        if (years[1] !== years[0] + 1) {
            showMessage(
                "The second year must be exactly one year after the first.",
                "error"
            );
            return;
        }

        if (!["First Term", "Second Term", "Third Term"].includes(term)) {
            showMessage("Please select a valid term.", "error");
            return;
        }

        const duplicate = periods.some(p =>
            p.academic_session === academicSession &&
            p.term === term
        );

        if (duplicate) {
            showMessage(
                "This academic session and term already exist.",
                "error"
            );
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {

            // Remove current status from existing periods if requested.
            // Restore the previous current period if insertion fails.

            const previousCurrent = periods.find(p => p.is_current);

            if (makeCurrent && previousCurrent) {

                const { error } = await db
                    .from("academic_periods")
                    .update({ is_current: false })
                    .eq("is_current", true);

                if (error) throw error;
            }

            const { error } = await db
                .from("academic_periods")
                .insert({
                    academic_session: academicSession,
                    term: term,
                    is_current: makeCurrent
                });

            if (error) {

                if (makeCurrent && previousCurrent) {
                    await db
                        .from("academic_periods")
                        .update({ is_current: true })
                        .eq("id", previousCurrent.id);
                }

                throw error;
            }

            showMessage(
                "Academic period created successfully.",
                "success"
            );

            form.reset();
            $("makeCurrent").checked = true;

            await loadPeriods();

        } catch (error) {

            if (error.code === "23505") {
                showMessage(
                    "This academic period already exists.",
                    "error"
                );
            } else {
                showMessage(
                    "Saving failed: " + error.message,
                    "error"
                );
            }

        } finally {

            saveButton.disabled = false;
            saveButton.textContent = "Save Academic Period";
        }
    });

    // SET CURRENT ACADEMIC PERIOD

    async function setCurrentPeriod(id) {

        const period = periods.find(p => p.id === id);

        if (!period) return;

        if (!confirm(
            `Set ${period.academic_session} - ${period.term} as the current academic period?`
        )) return;

        try {

            const { error: clearError } = await db
                .from("academic_periods")
                .update({ is_current: false })
                .eq("is_current", true);

            if (clearError) throw clearError;

            const { error: updateError } = await db
                .from("academic_periods")
                .update({ is_current: true })
                .eq("id", id);

            if (updateError) {

                // Restore previous current period if the new update fails.
                const previous = periods.find(p => p.is_current);

                if (previous) {
                    await db
                        .from("academic_periods")
                        .update({ is_current: true })
                        .eq("id", previous.id);
                }

                throw updateError;
            }

            showMessage(
                "Current academic period updated successfully.",
                "success"
            );

            await loadPeriods();

        } catch (error) {

            showMessage(
                "Unable to change current period: " + error.message,
                "error"
            );
        }
    }

    // TABLE ACTIONS

    table.addEventListener("click", async function(event) {

        const button = event.target.closest("button[data-action]");

        if (!button) return;

        if (button.dataset.action === "current") {

            button.disabled = true;

            await setCurrentPeriod(button.dataset.id);
        }
    });

    // START

    await loadPeriods();

});
