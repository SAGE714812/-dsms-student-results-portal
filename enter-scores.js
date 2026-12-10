
document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;

    const periodSelect = document.getElementById("periodSelect");
    const classSelect = document.getElementById("classSelect");
    const studentSelect = document.getElementById("studentSelect");

    const message = document.getElementById("message");
    const studentInfo = document.getElementById("studentInfo");
    const scoreTable = document.getElementById("scoreTable");

    const subjectCount = document.getElementById("subjectCount");
    const scoredCount = document.getElementById("scoredCount");
    const overallTotal = document.getElementById("overallTotal");

    const saveButton = document.getElementById("saveButton");
    const refreshButton = document.getElementById("refreshButton");

    let currentSubjects = [];

    function showMessage(text, type = "info") {
        message.textContent = text;
        message.className = "message " + type;
    }

    function clearMessage() {
        message.textContent = "";
        message.className = "message";
    }

    function normalise(value) {
        return String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function fillSelect(select, rows, placeholder, valueField, labelFunction) {
        select.innerHTML = "";

        const first = document.createElement("option");
        first.value = "";
        first.textContent = placeholder;
        select.appendChild(first);

        rows.forEach(row => {
            const option = document.createElement("option");
            option.value = row[valueField];
            option.textContent = labelFunction(row);
            select.appendChild(option);
        });
    }

    async function verifyAdmin() {
        const { data, error } = await db.auth.getUser();

        if (error || !data.user) {
            showMessage("Please log in as administrator.", "error");
            return false;
        }

        const { data: admin, error: adminError } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", data.user.id)
            .maybeSingle();

        if (adminError || !admin) {
            showMessage("Administrator access could not be verified.", "error");
            return false;
        }

        return true;
    }

    async function loadPeriods() {
        const { data, error } = await db
            .from("academic_periods")
            .select("id, academic_session, term, is_current")
            .order("created_at", { ascending: false });

        if (error) {
            showMessage("Academic period error: " + error.message, "error");
            return;
        }

        fillSelect(
            periodSelect,
            data || [],
            "Select Academic Period",
            "id",
            row => `${row.academic_session} - ${row.term}${row.is_current ? " (Current)" : ""}`
        );

        const current = (data || []).find(row => row.is_current);

        if (current) periodSelect.value = current.id;
    }

    async function loadClasses() {
        const { data, error } = await db
            .from("classes")
            .select("id, class_name, is_active")
            .eq("is_active", true)
            .order("class_name");

        if (error) {
            showMessage("Class loading error: " + error.message, "error");
            return;
        }

        fillSelect(
            classSelect,
            data || [],
            "Select Class",
            "id",
            row => row.class_name
        );
    }

    function resetScoreDisplay() {
        currentSubjects = [];

        scoreTable.innerHTML =
            '<tr><td colspan="5">No student selected.</td></tr>';

        studentInfo.textContent =
            "Select a student to display their subjects and scores.";

        subjectCount.textContent = "0";
        scoredCount.textContent = "0";
        overallTotal.textContent = "0";

        saveButton.disabled = true;
    }

    // LOAD STUDENTS IN SELECTED CLASS
    async function loadStudents() {
        const selectedClassId = classSelect.value;

        studentSelect.innerHTML =
            '<option value="">Select Student</option>';

        studentSelect.disabled = true;

        resetScoreDisplay();
        clearMessage();

        if (!selectedClassId) {
            studentSelect.innerHTML =
                '<option value="">Select class first</option>';
            return;
        }

        const { data, error } = await db
            .from("students")
            .select("id, student_id, full_name, class_name, status, deleted_at")
            .is("deleted_at", null)
            .order("full_name");

        if (error) {
            showMessage("Student loading error: " + error.message, "error");
            return;
        }

        const { data: selectedClass, error: classError } = await db
            .from("classes")
            .select("class_name")
            .eq("id", selectedClassId)
            .single();

        if (classError) {
            showMessage("Could not identify selected class: " + classError.message, "error");
            return;
        }

        const activeStudents = (data || []).filter(student =>
            normalise(student.class_name) === normalise(selectedClass.class_name) &&
            normalise(student.status) === "active" &&
            student.deleted_at === null
        );

        activeStudents.forEach(student => {
            const option = document.createElement("option");
            option.value = student.id;
            option.textContent =
                `${student.full_name} (${student.student_id})`;
            studentSelect.appendChild(option);
        });

        studentSelect.disabled = activeStudents.length === 0;

        if (!activeStudents.length) {
            showMessage("No active students found in " + selectedClass.class_name, "error");
        } else {
            showMessage(
                activeStudents.length + " student(s) loaded successfully. Select a student.",
                "success"
            );
        }
    }

    // CORRECTED: LOAD SUBJECTS DIRECTLY FROM SUBJECTS TABLE
    async function loadClassSubjects(classId) {

        const { data: subjects, error } = await db
            .from("subjects")
            .select("id, subject_name, class_id, is_active, status")
            .eq("class_id", classId)
            .order("subject_name");

        if (error) {
            showMessage("Subject loading error: " + error.message, "error");
            console.error("Subject query error:", error);
            return [];
        }

        const activeSubjects = (subjects || []).filter(subject =>
            subject.is_active !== false &&
            normalise(subject.status) !== "inactive"
        );

        console.log("Subjects assigned to selected class:", activeSubjects);

        if (!activeSubjects.length) {
            showMessage(
                "No active subjects were found for this class. Check the class assignment and subject status.",
                "error"
            );
        }

        return activeSubjects;
    }

    async function loadExistingScores(studentId, periodId) {
        const { data, error } = await db
            .from("student_scores")
            .select("id, subject_id, ca_score, exam_score")
            .eq("student_id", studentId)
            .eq("academic_period_id", periodId);

        if (error) {
            showMessage("Existing scores error: " + error.message, "error");
            return [];
        }

        return data || [];
    }

    function updateSummary() {
        const rows = scoreTable.querySelectorAll("tr[data-subject-id]");

        let completed = 0;
        let total = 0;

        rows.forEach(row => {
            const ca = row.querySelector(".ca-input").value;
            const exam = row.querySelector(".exam-input").value;

            if (ca !== "" && exam !== "") {
                completed++;
                total += Number(ca) + Number(exam);
            }
        });

        subjectCount.textContent = rows.length;
        scoredCount.textContent = completed;
        overallTotal.textContent = total.toFixed(2);

        saveButton.disabled = rows.length === 0;
    }

    async function displayScoreTable() {
        clearMessage();

        const studentId = studentSelect.value;
        const periodId = periodSelect.value;
        const classId = classSelect.value;

        if (!studentId || !periodId || !classId) {
            resetScoreDisplay();
            return;
        }

        const studentName =
            studentSelect.options[studentSelect.selectedIndex].textContent;

        saveButton.disabled = true;

        const subjects = await loadClassSubjects(classId);

        currentSubjects = subjects;

        if (!subjects.length) {
            resetScoreDisplay();
            return;
        }

        const existingScores =
            await loadExistingScores(studentId, periodId);

        const scoreMap = new Map();

        existingScores.forEach(score => {
            scoreMap.set(score.subject_id, score);
        });

        studentInfo.textContent =
            "Student: " + studentName + " | Class: " +
            classSelect.options[classSelect.selectedIndex].textContent;

        scoreTable.innerHTML = "";

        subjects.forEach((subject, index) => {
            const existing = scoreMap.get(subject.id);

            const ca = existing?.ca_score ?? "";
            const exam = existing?.exam_score ?? "";

            const row = document.createElement("tr");
            row.dataset.subjectId = subject.id;

            row.innerHTML = `
                <td>${index + 1}</td>
                <td>${escapeHTML(subject.subject_name)}</td>
                <td>
                    <input type="number" class="ca-input score-input"
                        min="0" max="100" step="0.01" value="${ca}">
                </td>
                <td>
                    <input type="number" class="exam-input score-input"
                        min="0" max="100" step="0.01" value="${exam}">
                </td>
                <td class="total-cell total">
                    ${(Number(ca || 0) + Number(exam || 0)).toFixed(2)}
                </td>
            `;

            scoreTable.appendChild(row);
        });

        scoreTable.querySelectorAll("input").forEach(input => {
            input.addEventListener("input", function () {
                const row = input.closest("tr");

                const ca = Number(row.querySelector(".ca-input").value || 0);
                const exam = Number(row.querySelector(".exam-input").value || 0);

                row.querySelector(".total-cell").textContent =
                    (ca + exam).toFixed(2);

                updateSummary();
            });
        });

        updateSummary();

        showMessage(subjects.length + " subjects loaded successfully.", "success");
    }

    // SAVE SCORES
    async function saveScores() {
        clearMessage();

        const studentId = studentSelect.value;
        const periodId = periodSelect.value;

        if (!studentId || !periodId) {
            showMessage("Select a student and academic period.", "error");
            return;
        }

        const rows = scoreTable.querySelectorAll("tr[data-subject-id]");

        if (!rows.length) {
            showMessage("No subject scores available to save.", "error");
            return;
        }

        const records = [];

        for (const row of rows) {
            const caText = row.querySelector(".ca-input").value.trim();
            const examText = row.querySelector(".exam-input").value.trim();

            if (caText === "" && examText === "") continue;

            if (caText === "" || examText === "") {
                showMessage("Enter both CA and Examination scores for each subject you are saving.", "error");
                return;
            }

            const ca = Number(caText);
            const exam = Number(examText);

            if (
                !Number.isFinite(ca) ||
                !Number.isFinite(exam) ||
                ca < 0 || exam < 0 ||
                ca + exam > 100
            ) {
                showMessage("Invalid score. CA plus Examination must not exceed 100.", "error");
                return;
            }

            records.push({
                student_id: studentId,
                subject_id: row.dataset.subjectId,
                academic_period_id: periodId,
                ca_score: ca,
                exam_score: exam
            });
        }

        if (!records.length) {
            showMessage("Enter at least one score before saving.", "error");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            for (const record of records) {
                const { data: existing, error: findError } = await db
                    .from("student_scores")
                    .select("id")
                    .eq("student_id", record.student_id)
                    .eq("subject_id", record.subject_id)
                    .eq("academic_period_id", record.academic_period_id)
                    .maybeSingle();

                if (findError) throw findError;

                let response;

                if (existing) {
                    response = await db
                        .from("student_scores")
                        .update({
                            ca_score: record.ca_score,
                            exam_score: record.exam_score,
                            updated_at: new Date().toISOString()
                        })
                        .eq("id", existing.id);
                } else {
                    response = await db
                        .from("student_scores")
                        .insert(record);
                }

                if (response.error) throw response.error;
            }

            showMessage(records.length + " subject score(s) saved successfully.", "success");

            await displayScoreTable();

        } catch (error) {
            console.error("Save scores error:", error);
            showMessage("Could not save scores: " + error.message, "error");
        } finally {
            saveButton.textContent = "Save All Student Scores";
            saveButton.disabled = false;
        }
    }

    // EVENTS
    classSelect.addEventListener("change", loadStudents);
    studentSelect.addEventListener("change", displayScoreTable);

    periodSelect.addEventListener("change", function () {
        if (studentSelect.value) displayScoreTable();
    });

    saveButton.addEventListener("click", saveScores);

    refreshButton.addEventListener("click", async function () {
        if (classSelect.value) {
            await loadStudents();
        } else {
            await loadPeriods();
            await loadClasses();
        }
    });

    // INITIALISE
    if (!db) {
        showMessage("Supabase connection not found. Check supabase.js.", "error");
        return;
    }

    if (!await verifyAdmin()) return;

    await loadPeriods();
    await loadClasses();

    studentSelect.disabled = true;
    saveButton.disabled = true;

});
