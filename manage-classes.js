
// ==============================================
// DSMS RESULTS PORTAL
// MANAGE CLASSES
// COMPLETE MASTER SCRIPT
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const form = $("classForm");
    const table = $("classTable");
    const message = $("message");
    const saveButton = $("saveButton");

    let classes = [];

    // ==========================================
    // MESSAGE
    // ==========================================

    function showMessage(text, type) {
        message.textContent = text;
        message.className = "message " + type;
    }

    function clearMessage() {
        message.textContent = "";
        message.className = "message";
    }

    // ==========================================
    // HTML PROTECTION
    // ==========================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[c]);
    }

    // ==========================================
    // CHECK SUPABASE
    // ==========================================

    if (!db) {
        showMessage(
            "Supabase connection not found. Check supabase.js.",
            "error"
        );
        return;
    }

    // ==========================================
    // VERIFY ADMINISTRATOR
    // ==========================================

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

        showMessage(
            "Access error: " + error.message,
            "error"
        );
        return;
    }

    // ==========================================
    // LOAD REGISTERED CLASSES
    // ==========================================

    async function loadClasses() {

        table.innerHTML =
            '<tr><td colspan="5">Loading classes...</td></tr>';

        try {

            const { data, error } = await db
                .from("classes")
                .select("id,class_name,is_active,created_at")
                .order("class_name", { ascending: true });

            if (error) throw error;

            classes = data || [];

            displayClasses();

        } catch (error) {

            table.innerHTML =
                '<tr><td colspan="5">Unable to load classes.</td></tr>';

            throw error;
        }
    }

    // ==========================================
    // DISPLAY CLASSES
    // ==========================================

    function displayClasses() {

        if (!classes.length) {

            table.innerHTML =
                '<tr><td colspan="5">No classes registered yet.</td></tr>';

            return;
        }

        table.innerHTML = classes.map((c, index) => {

            const created = c.created_at
                ? new Date(c.created_at).toLocaleDateString()
                : "Not available";

            return `
                <tr>

                    <td>${index + 1}</td>

                    <td>${escapeHTML(c.class_name)}</td>

                    <td>
                        <span class="badge ${c.is_active ? "" : "inactive"}">
                            ${c.is_active ? "Active" : "Inactive"}
                        </span>
                    </td>

                    <td>${escapeHTML(created)}</td>

                    <td>
                        <div class="actions">

                            <button
                                class="gold"
                                data-action="edit"
                                data-id="${escapeHTML(c.id)}">
                                Edit
                            </button>

                            <button
                                class="${c.is_active ? "grey" : "green"}"
                                data-action="toggle"
                                data-id="${escapeHTML(c.id)}">
                                ${c.is_active ? "Deactivate" : "Activate"}
                            </button>

                        </div>
                    </td>

                </tr>
            `;
        }).join("");
    }

    // ==========================================
    // RESET FORM
    // ==========================================

    function resetForm() {

        form.reset();

        $("classUuid").value = "";

        saveButton.textContent = "Add Class";

        $("cancelButton").classList.add("hidden");
    }

    // ==========================================
    // EDIT CLASS
    // ==========================================

    function editClass(id) {

        const selectedClass = classes.find(c => c.id === id);

        if (!selectedClass) return;

        $("classUuid").value = selectedClass.id;

        $("className").value = selectedClass.class_name;

        saveButton.textContent = "Update Class";

        $("cancelButton").classList.remove("hidden");

        clearMessage();

        form.scrollIntoView({ behavior: "smooth" });
    }

    // ==========================================
    // ADD OR UPDATE CLASS
    // ==========================================

    form.addEventListener("submit", async function(event) {

        event.preventDefault();

        const id = $("classUuid").value;

        const className = $("className").value.trim();

        if (!className) {
            showMessage("Enter a class name.", "error");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {

            // CHECK DUPLICATE CLASS NAME

            let duplicateQuery = db
                .from("classes")
                .select("id")
                .ilike("class_name", className);

            if (id) {
                duplicateQuery = duplicateQuery.neq("id", id);
            }

            const { data: duplicate, error: duplicateError } =
                await duplicateQuery;

            if (duplicateError) throw duplicateError;

            if (duplicate && duplicate.length) {

                throw new Error(
                    "This class already exists."
                );
            }

            // UPDATE EXISTING CLASS

            if (id) {

                const { data, error } = await db
                    .from("classes")
                    .update({
                        class_name: className
                    })
                    .eq("id", id)
                    .select("id");

                if (error) throw error;

                if (!data || !data.length) {
                    throw new Error(
                        "Class was not updated. Check database permissions."
                    );
                }

                showMessage(
                    "Class updated successfully.",
                    "success"
                );

            }

            // ADD NEW CLASS

            else {

                const { data, error } = await db
                    .from("classes")
                    .insert({
                        class_name: className,
                        is_active: true
                    })
                    .select("id");

                if (error) throw error;

                if (!data || !data.length) {
                    throw new Error(
                        "Class was not saved. Check database permissions."
                    );
                }

                showMessage(
                    "Class added successfully.",
                    "success"
                );
            }

            resetForm();

            await loadClasses();

        } catch (error) {

            showMessage(
                "Save failed: " + error.message,
                "error"
            );

        } finally {

            saveButton.disabled = false;

            saveButton.textContent =
                $("classUuid").value
                    ? "Update Class"
                    : "Add Class";
        }

    });

    // ==========================================
    // ACTIVATE / DEACTIVATE CLASS
    // ==========================================

    async function toggleClass(id) {

        const selectedClass = classes.find(c => c.id === id);

        if (!selectedClass) return;

        const newStatus = !selectedClass.is_active;

        const action = newStatus ? "Activate" : "Deactivate";

        if (!confirm(
            `${action} ${selectedClass.class_name}?`
        )) return;

        try {

            const { data, error } = await db
                .from("classes")
                .update({
                    is_active: newStatus
                })
                .eq("id", id)
                .select("id");

            if (error) throw error;

            if (!data || !data.length) {
                throw new Error("Class status was not changed.");
            }

            showMessage(
                `${selectedClass.class_name} ${newStatus ? "activated" : "deactivated"} successfully.`,
                "success"
            );

            await loadClasses();

        } catch (error) {

            showMessage(
                "Status update failed: " + error.message,
                "error"
            );
        }
    }

    // ==========================================
    // TABLE BUTTON ACTIONS
    // ==========================================

    table.addEventListener("click", async function(event) {

        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const id = button.dataset.id;

        const action = button.dataset.action;

        button.disabled = true;

        try {

            if (action === "edit") {
                editClass(id);
            }

            if (action === "toggle") {
                await toggleClass(id);
            }

        } finally {

            button.disabled = false;
        }
    });

    // ==========================================
    // CANCEL EDIT
    // ==========================================

    $("cancelButton").addEventListener("click", function() {

        resetForm();

        clearMessage();

    });

    // ==========================================
    // INITIALIZE
    // ==========================================

    try {

        await loadClasses();

    } catch (error) {

        showMessage(
            "Initialization failed: " + error.message,
            "error"
        );
    }

});
