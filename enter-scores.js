
// ==============================================
// DSMS RESULTS PORTAL
// ENTER STUDENT SCORES
// COMPLETE MASTER SCRIPT
// UPDATED SCORE VALIDATION
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const periodSelect = $("periodSelect");
    const classSelect = $("classSelect");
    const studentSelect = $("studentSelect");

    const scoreTable = $("scoreTable");
    const message = $("message");
    const saveButton = $("saveButton");

    let students = [];
    let subjects = [];
    let scores = [];

    let selectedStudent = null;
    let selectedPeriod = null;

    // ==========================================
    // MESSAGE
    // ==========================================

    function showMessage(text, type = "info") {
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
    // CHECK DATABASE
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
    // LOAD ACADEMIC PERIODS
    // ==========================================

    async function loadPeriods() {

        periodSelect.innerHTML =
            '<option value="">Loading periods...</option>';

        const { data, error } = await db
            .from("academic_periods")
            .select("id,academic_session,term,is_current")
            .order("created_at", { ascending: false });

        if (error) throw error;

        periodSelect.innerHTML =
            '<option value="">Select Academic Period</option>';

        (data || []).forEach(period => {

            const option = document.createElement("option");

            option.value = period.id;

            option.textContent =
                period.academic_session + " - " + period.term;

            if (period.is_current) {
                option.textContent += " (Current)";
            }

            periodSelect.appendChild(option);

        });

        const current = (data || []).find(p => p.is_current);

        if (current) {
            periodSelect.value = current.id;
            selectedPeriod = current.id;
        }

        if (!data || !data.length) {
            periodSelect.innerHTML =
                '<option value="">No academic periods registered</option>';
        }
    }

    // ==========================================
    // LOAD CLASSES
    // ==========================================

    async function loadClasses() {

        classSelect.innerHTML =
            '<option value="">Loading classes...</option>';

        const { data, error } = await db
            .from("classes")
            .select("id,class_name,is_active")
            .eq("is_active", true)
            .order("class_name");

        if (error) throw error;

        classSelect.innerHTML =
            '<option value="">Select Class</option>';

        (data || []).forEach(cls => {

            const option = document.createElement("option");

            option.value = cls.class_name;
            option.textContent = cls.class_name;

            classSelect.appendChild(option);

        });

        if (!data || !data.length) {
            classSelect.innerHTML =
                '<option value="">No active classes available</option>';
        }
    }

    // ==========================================
    // LOAD STUDENTS
    // ==========================================

    async function loadStudents() {

        const className = classSelect.value;

        studentSelect.disabled = true;

        studentSelect.innerHTML =
            '<option value="">Loading students...</option>';

        clearMessage();

        resetScoreDisplay();

        if (!className) {
            studentSelect.innerHTML =
                '<option value="">Select class first</option>';
            return;
        }

        const { data, error } = await db
            .from("students")
            .select("id,student_id,full_name,class_name,status,deleted_at")
            .eq("class_name", className)
            .is("deleted_at", null)
            .order("full_name");

        if (error) throw error;

        students = data || [];

        studentSelect.innerHTML =
            '<option value="">Select Student</option>';

        students.forEach(student => {

            const option = document.createElement("option");

            option.value = student.id;

            option.textContent =
                student.full_name + " (" + student.student_id + ")";

            studentSelect.appendChild(option);

        });

        studentSelect.disabled = false;

        if (!students.length) {

            studentSelect.innerHTML =
                '<option value="">No students found in this class</option>';

            studentSelect.disabled = true;
        }
    }

    // ==========================================
    // RESET SCORE DISPLAY
    // ==========================================

    function resetScoreDisplay() {

        selectedStudent = null;
        subjects = [];
        scores = [];

        $("studentInfo").textContent =
            "Select a student to display their subjects and scores.";

        scoreTable.innerHTML =
            '<tr><td colspan="5">No student selected.</td></tr>';

        $("subjectCount").textContent = "0";
        $("scoredCount").textContent = "0";
        $("overallTotal").textContent = "0";

        saveButton.disabled = true;
    }

    // ==========================================
    // GET CLASS UUID
    // ==========================================

    async function getClassIds(className) {

        const { data, error } = await db
            .from("classes")
            .select("id")
            .eq("class_name", className)
            .eq("is_active", true);

        if (error) throw error;

        return (data || []).map(c => c.id);
    }

    // ==========================================
    // LOAD SUBJECTS AND SCORES
    // ==========================================

    async function loadStudentScores() {

        const studentId = studentSelect.value;
        const periodId = periodSelect.value;
        const className = classSelect.value;

        if (!studentId || !periodId || !className) {
            resetScoreDisplay();
            return;
        }

        selectedStudent = students.find(s => s.id === studentId);
        selectedPeriod = periodId;

        if (!selectedStudent) return;

        scoreTable.innerHTML =
            '<tr><td colspan="5">Loading student subjects...</td></tr>';

        saveButton.disabled = true;

        try {

            const classIds = await getClassIds(className);

            if (!classIds.length) {
                throw new Error("Class record not found.");
            }

            // LOAD ACTIVE SUBJECTS

            const { data: subjectData, error: subjectError } =
                await db
                    .from("subjects")
                    .select("id,subject_name,class_id,is_active")
                    .eq("is_active", true)
                    .in("class_id", classIds)
                    .order("subject_name");

            if (subjectError) throw subjectError;

            subjects = subjectData || [];

            if (!subjects.length) {

                scoreTable.innerHTML =
                    '<tr><td colspan="5">No active subjects registered for this class.</td></tr>';

                $("studentInfo").textContent =
                    selectedStudent.full_name;

                $("subjectCount").textContent = "0";

                return;
            }

            // LOAD EXISTING SCORES

            const { data: scoreData, error: scoreError } =
                await db
                    .from("student_scores")
                    .select("*")
                    .eq("student_id", studentId)
                    .eq("academic_period_id", periodId);

            if (scoreError) throw scoreError;

            scores = scoreData || [];

            displayScores();

            saveButton.disabled = false;

        } catch (error) {

            scoreTable.innerHTML =
                '<tr><td colspan="5">Unable to load subjects and scores.</td></tr>';

            showMessage("Loading failed: " + error.message, "error");
        }
    }

    // ==========================================
    // DISPLAY SCORES
    // ==========================================

    function displayScores() {

        $("studentInfo").textContent =
            "Student: " + selectedStudent.full_name +
            " | Admission No: " + selectedStudent.student_id +
            " | Class: " + selectedStudent.class_name;

        scoreTable.innerHTML = subjects.map((subject, index) => {

            const existing = scores.find(
                s => s.subject_id === subject.id
            );

            const ca = existing ? existing.ca_score : "";
            const exam = existing ? existing.exam_score : "";

            const total =
                (ca === "" ? 0 : Number(ca)) +
                (exam === "" ? 0 : Number(exam));

            return `
                <tr data-subject="${escapeHTML(subject.id)}">

                    <td>${index + 1}</td>

                    <td>${escapeHTML(subject.subject_name)}</td>

                    <td>
                        <input
                            type="number"
                            class="score-input ca-score"
                            min="0"
                            step="0.01"
                            value="${ca}"
                            placeholder="Enter CA"
                        >
                    </td>

                    <td>
                        <input
                            type="number"
                            class="score-input exam-score"
                            min="0"
                            step="0.01"
                            value="${exam}"
                            placeholder="Enter Exam"
                        >
                    </td>

                    <td class="total">${formatScore(total)}</td>

                </tr>
            `;

        }).join("");

        updateSummary();
    }

    // ==========================================
    // FORMAT SCORE
    // ==========================================

    function formatScore(value) {
        return Number(value).toFixed(2).replace(/\.00$/, "");
    }

    // ==========================================
    // UPDATE TOTALS
    // ==========================================

    function updateSummary() {

        let scored = 0;
        let overall = 0;

        document.querySelectorAll("#scoreTable tr[data-subject]")
            .forEach(row => {

                const caInput = row.querySelector(".ca-score");
                const examInput = row.querySelector(".exam-score");

                const ca = caInput.value === "" ? 0 : Number(caInput.value);
                const exam = examInput.value === "" ? 0 : Number(examInput.value);

                const total = ca + exam;

                row.querySelector(".total").textContent =
                    formatScore(total);

                if (caInput.value !== "" || examInput.value !== "") {
                    scored++;
                }

                overall += total;
            });

        $("subjectCount").textContent = subjects.length;
        $("scoredCount").textContent = scored;
        $("overallTotal").textContent = formatScore(overall);
    }

    // ==========================================
    // SCORE INPUT VALIDATION
    // ONLY COMBINED TOTAL MUST NOT EXCEED 100
    // ==========================================

    scoreTable.addEventListener("input", function(event) {

        if (
            event.target.classList.contains("ca-score") ||
            event.target.classList.contains("exam-score")
        ) {

            const row = event.target.closest("tr");

            const caInput = row.querySelector(".ca-score");
            const examInput = row.querySelector(".exam-score");

            caInput.setCustomValidity("");
            examInput.setCustomValidity("");

            const ca = caInput.value === "" ? 0 : Number(caInput.value);
            const exam = examInput.value === "" ? 0 : Number(examInput.value);

            if (caInput.value !== "" && (!Number.isFinite(ca) || ca < 0)) {
                caInput.setCustomValidity("CA score cannot be negative.");
            }

            if (examInput.value !== "" && (!Number.isFinite(exam) || exam < 0)) {
                examInput.setCustomValidity("Examination score cannot be negative.");
            }

            if (ca + exam > 100) {
                event.target.setCustomValidity(
                    "CA and Examination combined must not exceed 100."
                );
            }

            updateSummary();
        }
    });

    // ==========================================
    // SAVE ALL SCORES
    // ==========================================

    saveButton.addEventListener("click", async function() {

        if (!selectedStudent || !selectedPeriod || !subjects.length) {
            showMessage("Select a period, class and student.", "error");
            return;
        }

        const rows = [
            ...document.querySelectorAll("#scoreTable tr[data-subject]")
        ];

        const records = [];

        for (const row of rows) {

            const caInput = row.querySelector(".ca-score");
            const examInput = row.querySelector(".exam-score");

            const caText = caInput.value.trim();
            const examText = examInput.value.trim();

            if (caText === "" && examText === "") continue;

            if (caText === "" || examText === "") {
                showMessage(
                    "Enter both CA and Examination scores for each subject you want to save.",
                    "error"
                );
                return;
            }

            const ca = Number(caText);
            const exam = Number(examText);

            if (
                !Number.isFinite(ca) ||
                !Number.isFinite(exam) ||
                ca < 0 ||
                exam < 0
            ) {
                showMessage(
                    "Scores must be valid numbers and cannot be negative.",
                    "error"
                );
                return;
            }

            const total = ca + exam;

            if (total > 100) {
                showMessage(
                    "Invalid score: CA and Examination combined must not exceed 100. Subject: " +
                    row.cells[1].textContent,
                    "error"
                );
                return;
            }

            records.push({

                student_id: selectedStudent.id,

                subject_id: row.dataset.subject,

                academic_period_id: selectedPeriod,

                ca_score: ca,

                exam_score: exam,

                updated_at: new Date().toISOString()

            });
        }

        if (!records.length) {
            showMessage("Enter at least one subject score.", "error");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving Scores...";

        try {

            const { error } = await db
                .from("student_scores")
                .upsert(records, {
                    onConflict:
                        "student_id,subject_id,academic_period_id"
                });

            if (error) throw error;

            showMessage(
                "Student scores saved successfully.",
                "success"
            );

            await loadStudentScores();

        } catch (error) {

            showMessage(
                "Saving failed: " + error.message,
                "error"
            );

        } finally {

            saveButton.disabled = false;
            saveButton.textContent = "Save All Student Scores";
        }
    });

    // ==========================================
    // CLASS CHANGE
    // ==========================================

    classSelect.addEventListener("change", async function() {

        try {
            await loadStudents();
        } catch (error) {
            showMessage(
                "Unable to load students: " + error.message,
                "error"
            );
        }
    });

    // ==========================================
    // STUDENT CHANGE
    // ==========================================

    studentSelect.addEventListener("change", async function() {

        clearMessage();

        try {
            await loadStudentScores();
        } catch (error) {
            showMessage(
                "Unable to load scores: " + error.message,
                "error"
            );
        }
    });

    // ==========================================
    // PERIOD CHANGE
    // ==========================================

    periodSelect.addEventListener("change", async function() {

        selectedPeriod = periodSelect.value;

        clearMessage();

        if (studentSelect.value) {
            await loadStudentScores();
        }
    });

    // ==========================================
    // REFRESH
    // ==========================================

    $("refreshButton").addEventListener("click", async function() {

        if (!studentSelect.value) {
            showMessage("Select a student first.", "error");
            return;
        }

        try {

            await loadStudentScores();

            showMessage(
                "Scores refreshed successfully.",
                "success"
            );

        } catch (error) {

            showMessage(
                "Refresh failed: " + error.message,
                "error"
            );
        }
    });

    // ==========================================
    // INITIALIZE
    // ==========================================

    try {

        showMessage(
            "Connecting to results database...",
            "info"
        );

        await loadPeriods();
        await loadClasses();

        resetScoreDisplay();

        clearMessage();

    } catch (error) {

        showMessage(
            "Initialization failed: " + error.message,
            "error"
        );
    }

});
