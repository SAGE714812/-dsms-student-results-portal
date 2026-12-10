
// ==============================================
// DSMS RESULTS PORTAL
// MANAGE SUBJECTS
// SUBJECT STATISTICS AND CLASS ASSIGNMENTS
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const form = $("subjectForm");
    const table = $("subjectTable");
    const message = $("message");
    const saveButton = $("saveButton");
    const classSelect = $("classId");
    const filterClass = $("filterClass");
    const cancelButton = $("cancelButton");
    const searchSubject = $("searchSubject");

    let classes = [];
    let subjects = [];
    let assignments = [];

    // ==========================================
    // CHECK REQUIRED HTML ELEMENTS
    // ==========================================

    const required = [
        "subjectForm",
        "subjectTable",
        "message",
        "saveButton",
        "classId",
        "filterClass",
        "subjectUuid",
        "subjectName",
        "cancelButton",
        "totalSubjects",
        "activeSubjects",
        "inactiveSubjects",
        "searchSubject"
    ];

    for (const id of required) {
        if (!$(id)) {
            console.error("Missing HTML element:", id);
            return;
        }
    }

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
    // DATABASE CONNECTION
    // ==========================================

    if (!db) {
        showMessage(
            "Supabase connection not found. Check supabase.js.",
            "error"
        );
        return;
    }

    // ==========================================
    // VERIFY ADMIN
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
    // CLASS ASSIGNMENT SUMMARY DISPLAY
    // ==========================================

    const classHint = document.querySelector(".class-hint");

    const assignmentSummary = document.createElement("p");
    assignmentSummary.style.marginTop = "10px";
    assignmentSummary.style.fontWeight = "bold";
    assignmentSummary.style.color = "#10264b";
    assignmentSummary.textContent =
        "Assigned subjects in selected class: 0";

    if (classHint) {
        classHint.appendChild(assignmentSummary);
    }

    // ==========================================
    // LOAD CLASSES
    // ==========================================

    async function loadClasses() {

        classSelect.innerHTML =
            '<option value="">Loading classes...</option>';

        filterClass.innerHTML =
            '<option value="">Loading classes...</option>';

        const { data, error } = await db
            .from("classes")
            .select("id,class_name,is_active")
            .eq("is_active", true)
            .order("class_name", { ascending: true });

        if (error) throw error;

        classes = data || [];

        classSelect.innerHTML =
            '<option value="">Select Class</option>';

        filterClass.innerHTML =
            '<option value="">Select Class to View Subjects</option>';

        classes.forEach(c => {

            const option1 = document.createElement("option");
            option1.value = c.id;
            option1.textContent = c.class_name;
            classSelect.appendChild(option1);

            const option2 = document.createElement("option");
            option2.value = c.id;
            option2.textContent = c.class_name;
            filterClass.appendChild(option2);

        });

        if (!classes.length) {

            classSelect.innerHTML =
                '<option value="">No active classes available</option>';

            filterClass.innerHTML =
                '<option value="">No active classes available</option>';
        }
    }

    // ==========================================
    // LOAD SUBJECT ASSIGNMENTS
    // FROM class_subjects TABLE
    // ==========================================

    async function loadAssignments() {

        const { data, error } = await db
            .from("class_subjects")
            .select("class_name,subject_id");

        if (error) throw error;

        assignments = data || [];
    }

    // ==========================================
    // UPDATE SUBJECT STATISTICS
    // ==========================================

    function updateStatistics() {

        const total = subjects.length;

        const active = subjects.filter(
            s => s.is_active === true
        ).length;

        const inactive = subjects.filter(
            s => s.is_active === false
        ).length;

        $("totalSubjects").textContent = total;
        $("activeSubjects").textContent = active;
        $("inactiveSubjects").textContent = inactive;
    }

    // ==========================================
    // COUNT DISTINCT ASSIGNED SUBJECTS
    // FOR SELECTED CLASS
    // ==========================================

    function updateAssignmentSummary() {

        const selectedClassId = filterClass.value;

        if (!selectedClassId) {
            assignmentSummary.textContent =
                "Assigned subjects in selected class: 0";
            return;
        }

        const selectedClass = classes.find(c =>
            String(c.id) === String(selectedClassId)
        );

        if (!selectedClass) return;

        const className = selectedClass.class_name
            .trim()
            .toLowerCase();

        const assignedSubjectIds = new Set(
            assignments
                .filter(a =>
                    String(a.class_name || "")
                        .trim()
                        .toLowerCase() === className
                )
                .map(a => a.subject_id)
        );

        assignmentSummary.textContent =
            "Assigned subjects in " +
            selectedClass.class_name +
            ": " +
            assignedSubjectIds.size;
    }

    // ==========================================
    // LOAD SUBJECTS
    // ==========================================

    async function loadSubjects() {

        table.innerHTML =
            '<tr><td colspan="5">Loading subjects...</td></tr>';

        const { data, error } = await db
            .from("subjects")
            .select(`
                id,
                subject_name,
                class_id,
                is_active,
                created_at
            `)
            .order("subject_name");

        if (error) throw error;

        subjects = data || [];

        updateStatistics();
        displaySubjects();
    }

    // ==========================================
    // DISPLAY SUBJECTS
    // ==========================================

    function displaySubjects() {

        const selectedClass = filterClass.value;

        if (!selectedClass) {

            table.innerHTML =
                '<tr><td colspan="5">Select a class to view subjects.</td></tr>';

            updateAssignmentSummary();
            return;
        }

        const searchText = searchSubject.value
            .trim()
            .toLowerCase();

        const filtered = subjects.filter(s => {

            const matchesClass =
                String(s.class_id) === String(selectedClass);

            const matchesSearch =
                String(s.subject_name || "")
                    .toLowerCase()
                    .includes(searchText);

            return matchesClass && matchesSearch;
        });

        updateAssignmentSummary();

        if (!filtered.length) {

            table.innerHTML =
                '<tr><td colspan="5">No matching subjects found for this class.</td></tr>';

            return;
        }

        table.innerHTML = filtered.map((s, index) => {

            const className = classes.find(c =>
                String(c.id) === String(s.class_id)
            )?.class_name || "Unknown Class";

            return `
                <tr>
                    <td>${index + 1}</td>

                    <td>${escapeHTML(s.subject_name)}</td>

                    <td>${escapeHTML(className)}</td>

                    <td>
                        <span class="badge ${s.is_active ? "" : "inactive"}">
                            ${s.is_active ? "Active" : "Inactive"}
                        </span>
                    </td>

                    <td>
                        <div class="actions">

                            <button type="button"
                                class="gold"
                                data-action="edit"
                                data-id="${escapeHTML(s.id)}">
                                Edit
                            </button>

                            <button type="button"
                                class="${s.is_active ? "grey" : "green"}"
                                data-action="toggle"
                                data-id="${escapeHTML(s.id)}">
                                ${s.is_active ? "Deactivate" : "Activate"}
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

        $("subjectUuid").value = "";

        saveButton.textContent = "Add Subject";

        cancelButton.classList.add("hidden");
    }

    // ==========================================
    // EDIT SUBJECT
    // ==========================================

    function editSubject(id) {

        const subject = subjects.find(s =>
            String(s.id) === String(id)
        );

        if (!subject) return;

        $("subjectUuid").value = subject.id;
        $("subjectName").value = subject.subject_name;

        classSelect.value = subject.class_id;
        filterClass.value = subject.class_id;

        displaySubjects();

        saveButton.textContent = "Update Subject";

        cancelButton.classList.remove("hidden");

        clearMessage();

        form.scrollIntoView({ behavior: "smooth" });
    }

    // ==========================================
    // SAVE OR UPDATE SUBJECT
    // ==========================================

    form.addEventListener("submit", async function(event) {

        event.preventDefault();

        const id = $("subjectUuid").value;
        const subjectName = $("subjectName").value.trim();
        const classId = classSelect.value;

        if (!subjectName || !classId) {
            showMessage(
                "Enter subject name and select a class.",
                "error"
            );
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {

            let duplicateQuery = db
                .from("subjects")
                .select("id")
                .ilike("subject_name", subjectName)
                .eq("class_id", classId);

            if (id) {
                duplicateQuery = duplicateQuery.neq("id", id);
            }

            const { data: duplicate, error: duplicateError } =
                await duplicateQuery;

            if (duplicateError) throw duplicateError;

            if (duplicate && duplicate.length > 0) {
                throw new Error(
                    "This subject is already registered for this class."
                );
            }

            if (id) {

                const { error } = await db
                    .from("subjects")
                    .update({
                        subject_name: subjectName,
                        class_id: classId
                    })
                    .eq("id", id);

                if (error) throw error;

            } else {

                const { error } = await db
                    .from("subjects")
                    .insert({
                        subject_name: subjectName,
                        class_id: classId
                    });

                if (error) throw error;
            }

            filterClass.value = classId;

            resetForm();

            await loadSubjects();

            showMessage(
                id
                    ? "Subject updated successfully."
                    : "Subject added successfully.",
                "success"
            );

        } catch (error) {

            showMessage(
                "Save failed: " + error.message,
                "error"
            );

        } finally {

            saveButton.disabled = false;

            saveButton.textContent =
                $("subjectUuid").value
                    ? "Update Subject"
                    : "Add Subject";
        }
    });

    // ==========================================
    // ACTIVATE / DEACTIVATE SUBJECT
    // ==========================================

    async function toggleSubject(id) {

        const subject = subjects.find(s =>
            String(s.id) === String(id)
        );

        if (!subject) return;

        const newStatus = !subject.is_active;

        if (!confirm(
            `${newStatus ? "Activate" : "Deactivate"} ${subject.subject_name}?`
        )) return;

        try {

            const { error } = await db
                .from("subjects")
                .update({ is_active: newStatus })
                .eq("id", id);

            if (error) throw error;

            await loadSubjects();

            showMessage(
                "Subject status updated successfully.",
                "success"
            );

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
                editSubject(id);
            }

            if (action === "toggle") {
                await toggleSubject(id);
            }

        } finally {

            button.disabled = false;
        }
    });

    // ==========================================
    // CLASS FILTER
    // ==========================================

    filterClass.addEventListener("change", function() {

        clearMessage();
        displaySubjects();

    });

    // ==========================================
    // SUBJECT SEARCH
    // ==========================================

    searchSubject.addEventListener("input", function() {
        displaySubjects();
    });

    // ==========================================
    // CANCEL EDIT
    // ==========================================

    cancelButton.addEventListener("click", function() {

        resetForm();
        clearMessage();

    });

    // ==========================================
    // INITIALIZE
    // ==========================================

    try {

        await loadClasses();
        await loadAssignments();
        await loadSubjects();

    } catch (error) {

        console.error("Manage Subjects Error:", error);

        showMessage(
            "Initialization failed: " + error.message,
            "error"
        );
    }

});
