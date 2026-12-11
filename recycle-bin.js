
document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const table = $("recycleTable");
    const message = $("message");
    const searchInput = $("searchInput");

    let deletedStudents = [];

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

    if (!db) {
        showMessage("Supabase connection not found.", "error");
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
        showMessage("Access error: " + error.message, "error");
        return;
    }

    // LOAD DELETED STUDENTS

    async function loadDeletedStudents() {

        table.innerHTML =
            '<tr><td colspan="7">Loading deleted students...</td></tr>';

        try {
            const { data, error } = await db
                .from("students")
                .select("id,student_id,full_name,class_name,sex,status,deleted_at")
                .not("deleted_at", "is", null)
                .order("deleted_at", { ascending: false });

            if (error) throw error;

            deletedStudents = data || [];
            displayStudents();

        } catch (error) {
            table.innerHTML =
                '<tr><td colspan="7">Unable to load Recycle Bin.</td></tr>';

            showMessage("Loading failed: " + error.message, "error");
        }
    }

    // DISPLAY DELETED STUDENTS

    function displayStudents() {

        const search = searchInput.value.toLowerCase().trim();

        const filtered = deletedStudents.filter(s =>
            String(s.student_id).toLowerCase().includes(search) ||
            String(s.full_name).toLowerCase().includes(search)
        );

        if (!filtered.length) {
            table.innerHTML =
                '<tr><td colspan="7">Recycle Bin is empty.</td></tr>';
            return;
        }

        table.innerHTML = filtered.map((s, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(s.student_id)}</td>
                <td>${escapeHTML(s.full_name)}</td>
                <td>${escapeHTML(s.class_name)}</td>
                <td>${escapeHTML(s.sex || "-")}</td>
                <td>
                    ${s.deleted_at
                        ? escapeHTML(new Date(s.deleted_at).toLocaleString())
                        : "-"}
                </td>
                <td>
                    <div class="actions">

                        <button class="green"
                            data-action="restore"
                            data-id="${escapeHTML(s.id)}">
                            Restore
                        </button>

                        <button class="red"
                            data-action="permanent"
                            data-id="${escapeHTML(s.id)}">
                            Permanently Delete
                        </button>

                    </div>
                </td>
            </tr>
        `).join("");
    }

    // RESTORE STUDENT

    async function restoreStudent(id) {

        const student = deletedStudents.find(s => s.id === id);
        if (!student) return;

        if (!confirm(
            `Restore ${student.full_name}?\n\nThe student will return to All Students.`
        )) return;

        const { data, error } = await db
            .from("students")
            .update({ deleted_at: null })
            .eq("id", id)
            .not("deleted_at", "is", null)
            .select("id");

        if (error) throw error;

        if (!data || data.length === 0) {
            throw new Error("Student could not be restored. Check administrator permissions.");
        }

        showMessage(
            student.full_name +
            " restored successfully. Existing records are preserved.",
            "success"
        );

        await loadDeletedStudents();
    }

    // PERMANENTLY DELETE STUDENT

    async function permanentlyDeleteStudent(id) {

        const student = deletedStudents.find(s => s.id === id);
        if (!student) return;

        const confirmation = prompt(
            `PERMANENTLY DELETE ${student.full_name}?\n\n` +
            `This cannot be undone.\n\n` +
            `All academic records belonging to this student will also be permanently deleted.\n\n` +
            `Type PERMANENT DELETE to confirm.`
        );

        if (confirmation !== "PERMANENT DELETE") return;

        const { data, error } = await db.rpc(
            "dsms_permanently_delete_student",
            {
                p_student_uuid: id
            }
        );

        if (error) throw error;

        if (!data || data.success !== true) {
            throw new Error(
                data?.message || "Permanent deletion was not confirmed."
            );
        }

        showMessage(
            student.full_name + " was permanently deleted.",
            "success"
        );

        await loadDeletedStudents();
    }

    // TABLE ACTIONS

    table.addEventListener("click", async function(event) {

        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const action = button.dataset.action;
        const id = button.dataset.id;

        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = "Please wait...";

        try {
            if (action === "restore") {
                await restoreStudent(id);
            }

            if (action === "permanent") {
                await permanentlyDeleteStudent(id);
            }

        } catch (error) {
            showMessage(
                "Operation failed: " + error.message,
                "error"
            );

        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    });

    // SEARCH

    searchInput.addEventListener("input", displayStudents);

    // START

    await loadDeletedStudents();

});
