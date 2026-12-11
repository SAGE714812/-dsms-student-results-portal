
// ==============================================
// DSMS RESULTS PORTAL
// ALL STUDENTS MANAGEMENT
// UPPERCASE PASSWORD UPDATE
// SAFE DELETE AND RESTORE
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const table = $("studentsTable");
    const message = $("message");
    const editForm = $("editForm");

    let students = [];

    function showMessage(text, type) {
        if (!message) return;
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

    function statusBadge(status) {
        const css = status === "active" ? "active" : "inactive";
        return `<span class="status ${css}">${escapeHTML(status)}</span>`;
    }

    if (!db || !table || !editForm) {
        showMessage(
            "Required page elements or Supabase connection are missing.",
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
        showMessage("Access error: " + error.message, "error");
        return;
    }

    // ==========================================
    // CREATE PASSWORD FIELDS
    // ==========================================

    if (!$("editPin")) {

        const pinBox = document.createElement("div");

        pinBox.style.marginTop = "15px";

        pinBox.innerHTML = `
            <label for="editPin">New Student Password</label>

            <input
                type="text"
                id="editPin"
                autocomplete="off"
                placeholder="Enter uppercase letters only"
                title="Uppercase letters only"
            >

            <label for="editConfirmPin">Confirm New Password</label>

            <input
                type="text"
                id="editConfirmPin"
                autocomplete="off"
                placeholder="Confirm new password"
                title="Uppercase letters only"
            >

            <small>
                Use uppercase letters only. Leave both fields blank
                to keep the current password.
            </small>
        `;

        editForm.appendChild(pinBox);
    }

    const editPin = $("editPin");
    const editConfirmPin = $("editConfirmPin");

    // ==========================================
    // UPPERCASE LETTERS ONLY
    // ==========================================

    [editPin, editConfirmPin].forEach(input => {

        input.addEventListener("input", function () {

            this.value = this.value
                .toUpperCase()
                .replace(/[^A-Z]/g, "");

        });

    });

    // ==========================================
    // LOAD STUDENTS
    // ==========================================

    async function loadStudents() {

        table.innerHTML =
            '<tr><td colspan="7">Loading students...</td></tr>';

        try {

            const { data, error } = await db
                .from("students")
                .select(
                    "id,student_id,full_name,class_name,sex,status,deleted_at,created_at"
                )
                .is("deleted_at", null)
                .order("full_name");

            if (error) throw error;

            students = data || [];

            await updateStatistics();
            populateClasses();
            displayStudents();

            if (message) message.className = "message";

        } catch (error) {

            table.innerHTML =
                '<tr><td colspan="7">Unable to load students.</td></tr>';

            showMessage(
                "Loading failed: " + error.message,
                "error"
            );
        }
    }

    // ==========================================
    // STATISTICS
    // ==========================================

    async function updateStatistics() {

        if ($("activeCount")) {
            $("activeCount").textContent =
                students.filter(s => s.status === "active").length;
        }

        if ($("inactiveCount")) {
            $("inactiveCount").textContent =
                students.filter(s => s.status === "inactive").length;
        }

        if ($("totalCount")) {
            $("totalCount").textContent = students.length;
        }

        if ($("deletedCount")) {

            try {

                const { count, error } = await db
                    .from("students")
                    .select("id", { count: "exact", head: true })
                    .not("deleted_at", "is", null);

                if (error) throw error;

                $("deletedCount").textContent = count ?? 0;

            } catch (error) {

                $("deletedCount").textContent = "—";

                console.error(
                    "Recycle Bin count:",
                    error.message
                );
            }
        }
    }

    // ==========================================
    // CLASS FILTER
    // ==========================================

    function populateClasses() {

        const select = $("classFilter");
        if (!select) return;

        const previous = select.value;

        const classes = [...new Set(
            students.map(s => s.class_name).filter(Boolean)
        )].sort();

        select.innerHTML =
            '<option value="">All Classes</option>';

        classes.forEach(className => {

            const option = document.createElement("option");

            option.value = className;
            option.textContent = className;

            select.appendChild(option);

        });

        select.value = previous;
    }

    // ==========================================
    // DISPLAY STUDENTS
    // ==========================================

    function displayStudents() {

        const search = $("searchInput").value.toLowerCase().trim();
        const selectedClass = $("classFilter").value;

        const filtered = students.filter(s => {

            const matchesSearch =
                String(s.student_id).toLowerCase().includes(search) ||
                String(s.full_name).toLowerCase().includes(search);

            const matchesClass =
                !selectedClass || s.class_name === selectedClass;

            return matchesSearch && matchesClass;
        });

        if (!filtered.length) {

            table.innerHTML =
                '<tr><td colspan="7">No matching students found.</td></tr>';

            return;
        }

        table.innerHTML = filtered.map((s, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(s.student_id)}</td>
                <td>${escapeHTML(s.full_name)}</td>
                <td>${escapeHTML(s.class_name)}</td>
                <td>${escapeHTML(s.sex || "-")}</td>
                <td>${statusBadge(s.status)}</td>
                <td>
                    <div class="actions">

                        <button class="gold"
                            data-action="edit"
                            data-id="${escapeHTML(s.id)}">
                            Edit
                        </button>

                        <button class="${s.status === "active" ? "grey" : "green"}"
                            data-action="toggle"
                            data-id="${escapeHTML(s.id)}">
                            ${s.status === "active" ? "Deactivate" : "Activate"}
                        </button>

                        <button class="red"
                            data-action="delete"
                            data-id="${escapeHTML(s.id)}">
                            Delete
                        </button>

                    </div>
                </td>
            </tr>
        `).join("");
    }

    // ==========================================
    // EDIT STUDENT
    // ==========================================

    function openEdit(id) {

        const student = students.find(s => s.id === id);
        if (!student) return;

        $("editUuid").value = student.id;
        $("editStudentId").value = student.student_id;
        $("editFullName").value = student.full_name;
        $("editClassName").value = student.class_name;
        $("editSex").value = student.sex || "Male";
        $("editStatus").value = student.status;

        editPin.value = "";
        editConfirmPin.value = "";

        $("editPanel").classList.remove("hidden");

        $("editPanel").scrollIntoView({
            behavior: "smooth"
        });
    }

    // ==========================================
    // SAVE STUDENT DETAILS AND PASSWORD
    // ==========================================

    editForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const id = $("editUuid").value;

        const studentId = $("editStudentId").value.trim();
        const fullName = $("editFullName").value.trim();
        const className = $("editClassName").value.trim();

        const pin = editPin.value;
        const confirmPin = editConfirmPin.value;

        if (!studentId || !fullName || !className) {
            showMessage(
                "Complete all required student details.",
                "error"
            );
            return;
        }

        if (!["Male", "Female"].includes($("editSex").value)) {
            showMessage("Select a valid student sex.", "error");
            return;
        }

        if (!["active", "inactive"].includes($("editStatus").value)) {
            showMessage("Select a valid student status.", "error");
            return;
        }

        if (pin || confirmPin) {

            if (!/^[A-Z]+$/.test(pin)) {
                showMessage(
                    "Password must contain uppercase letters only.",
                    "error"
                );
                return;
            }

            if (pin !== confirmPin) {
                showMessage(
                    "The password entries do not match.",
                    "error"
                );
                return;
            }
        }

        const updateData = {
            student_id: studentId,
            full_name: fullName,
            class_name: className,
            sex: $("editSex").value,
            status: $("editStatus").value
        };

        const updateButton = $("updateButton");

        updateButton.disabled = true;
        updateButton.textContent = "Saving...";

        try {

            // Update ordinary student details first.
            const { data, error } = await db
                .from("students")
                .update(updateData)
                .eq("id", id)
                .is("deleted_at", null)
                .select("id");

            if (error) throw error;

            if (!data || data.length === 0) {
                throw new Error(
                    "Student details were not updated. Check administrator permissions."
                );
            }

            // Update password only if a new one was entered.
            if (pin) {

                const { data: pinResult, error: pinError } = await db.rpc(
                    "dsms_update_student_pin",
                    {
                        p_student_uuid: id,
                        p_pin: pin
                    }
                );

                if (pinError) {
                    throw new Error(
                        "Student details were saved, but password update failed: " +
                        pinError.message
                    );
                }

                if (!pinResult || pinResult.success !== true) {
                    throw new Error(
                        "Student details were saved, but password update was not confirmed."
                    );
                }
            }

            showMessage(
                pin
                    ? "Student details and password updated successfully."
                    : "Student details updated successfully.",
                "success"
            );

            $("editPanel").classList.add("hidden");

            await loadStudents();

        } catch (error) {

            showMessage(
                "Update result: " + error.message,
                "error"
            );

            await loadStudents();

        } finally {

            updateButton.disabled = false;
            updateButton.textContent = "Save Changes";
        }
    });

    // ==========================================
    // CANCEL EDIT
    // ==========================================

    $("cancelEdit").addEventListener("click", function() {
        $("editPanel").classList.add("hidden");
    });

    // ==========================================
    // ACTIVATE / DEACTIVATE
    // ==========================================

    async function toggleStatus(id) {

        const student = students.find(s => s.id === id);
        if (!student) return;

        const newStatus =
            student.status === "active" ? "inactive" : "active";

        if (!confirm(
            `Change ${student.full_name}'s status to ${newStatus}?`
        )) return;

        try {

            const { data, error } = await db
                .from("students")
                .update({ status: newStatus })
                .eq("id", id)
                .is("deleted_at", null)
                .select("id");

            if (error) throw error;

            if (!data || data.length === 0) {
                throw new Error("Student status was not changed.");
            }

            showMessage(
                "Student status updated successfully.",
                "success"
            );

            await loadStudents();

        } catch (error) {

            showMessage(
                "Status update failed: " + error.message,
                "error"
            );
        }
    }

    // ==========================================
    // SAFE SOFT DELETE
    // ==========================================

    async function deleteStudent(id) {

        const student = students.find(s => s.id === id);
        if (!student) return;

        const confirmation = prompt(
            `Move ${student.full_name} to the Recycle Bin?\n\nTheir results will be preserved.\n\nType DELETE to confirm.`
        );

        if (confirmation !== "DELETE") return;

        try {

            const { data, error } = await db
                .from("students")
                .update({
                    deleted_at: new Date().toISOString()
                })
                .eq("id", id)
                .is("deleted_at", null)
                .select("id");

            if (error) throw error;

            if (!data || data.length === 0) {
                throw new Error(
                    "Student could not be moved to the Recycle Bin."
                );
            }

            showMessage(
                "Student moved to Recycle Bin. Existing results are preserved.",
                "success"
            );

            await loadStudents();

        } catch (error) {

            showMessage(
                "Delete failed: " + error.message,
                "error"
            );
        }
    }

    // ==========================================
    // TABLE ACTIONS
    // ==========================================

    table.addEventListener("click", async function(event) {

        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        button.disabled = true;

        try {

            if (action === "edit") openEdit(id);
            if (action === "toggle") await toggleStatus(id);
            if (action === "delete") await deleteStudent(id);

        } finally {

            button.disabled = false;
        }
    });

    // ==========================================
    // SEARCH, FILTER AND REFRESH
    // ==========================================

    $("searchInput").addEventListener("input", displayStudents);
    $("classFilter").addEventListener("change", displayStudents);
    $("refreshButton").addEventListener("click", loadStudents);

    // ==========================================
    // START
    // ==========================================

    await loadStudents();

});
