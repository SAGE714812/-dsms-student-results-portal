
// ==============================================
// DSMS RESULTS PORTAL
// GENERATE STUDENT RESULTS
// COMPLETE MASTER SCRIPT
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const periodSelect = $("periodSelect");
    const classSelect = $("classSelect");
    const resultTable = $("resultTable");
    const message = $("message");
    const generateButton = $("generateButton");

    let periods = [];
    let classes = [];
    let previewData = [];

    let previewValid = false;
    let generating = false;

    let previewPeriodId = "";
    let previewClassId = "";

    // ==========================================
    // MESSAGE FUNCTIONS
    // ==========================================

    function showMessage(text, type = "status") {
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
    // RESET PREVIEW
    // ==========================================

    function resetPreview() {

        previewData = [];
        previewValid = false;

        previewPeriodId = "";
        previewClassId = "";

        resultTable.innerHTML =
            '<tr><td colspan="7">No result preview available.</td></tr>';

        $("classInfo").textContent =
            "Select an academic period and class to view the result preview.";

        $("totalStudents").textContent = "0";
        $("resultsReady").textContent = "0";
        $("totalSubjects").textContent = "0";

        generateButton.disabled = true;
        generateButton.textContent = "Generate Results";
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

        periods = data || [];

        periodSelect.innerHTML =
            '<option value="">Select Academic Period</option>';

        periods.forEach(period => {

            const option = document.createElement("option");

            option.value = period.id;

            option.textContent =
                period.academic_session + " - " + period.term +
                (period.is_current ? " (Current)" : "");

            periodSelect.appendChild(option);

        });

        const current = periods.find(p => p.is_current);

        if (current) {
            periodSelect.value = current.id;
        }

        if (!periods.length) {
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

        classes = data || [];

        classSelect.innerHTML =
            '<option value="">Select Class</option>';

        classes.forEach(cls => {

            const option = document.createElement("option");

            option.value = cls.id;
            option.textContent = cls.class_name;

            classSelect.appendChild(option);

        });

        if (!classes.length) {
            classSelect.innerHTML =
                '<option value="">No active classes available</option>';
        }
    }

    // ==========================================
    // LOAD STUDENTS
    // ==========================================

    async function loadStudents(className) {

        const { data, error } = await db
            .from("students")
            .select("id,student_id,full_name,class_name,status,deleted_at")
            .eq("class_name", className)
            .is("deleted_at", null)
            .order("full_name");

        if (error) throw error;

        return data || [];
    }

    // ==========================================
    // LOAD CLASS SUBJECTS
    // ==========================================

    async function loadSubjects(classId) {

        const { data, error } = await db
            .from("subjects")
            .select("id,subject_name,class_id,is_active")
            .eq("class_id", classId)
            .eq("is_active", true)
            .order("subject_name");

        if (error) throw error;

        return data || [];
    }

    // ==========================================
    // LOAD STUDENT SCORES
    // ==========================================

    async function loadScores(studentIds, periodId) {

        if (!studentIds.length) return [];

        const allScores = [];

        // Process student IDs in manageable groups.
        const batchSize = 100;

        for (let i = 0; i < studentIds.length; i += batchSize) {

            const batch = studentIds.slice(i, i + batchSize);

            const { data, error } = await db
                .from("student_scores")
                .select(`
                    student_id,
                    subject_id,
                    academic_period_id,
                    ca_score,
                    exam_score
                `)
                .in("student_id", batch)
                .eq("academic_period_id", periodId);

            if (error) throw error;

            allScores.push(...(data || []));
        }

        return allScores;
    }

    // ==========================================
    // GRADE AND REMARK
    // ==========================================

    function getGrade(score) {

        if (score >= 75) return {
            grade: "A1",
            remark: "Excellent"
        };

        if (score >= 70) return {
            grade: "B2",
            remark: "Very Good"
        };

        if (score >= 65) return {
            grade: "B3",
            remark: "Good"
        };

        if (score >= 60) return {
            grade: "C4",
            remark: "Credit"
        };

        if (score >= 55) return {
            grade: "C5",
            remark: "Credit"
        };

        if (score >= 50) return {
            grade: "C6",
            remark: "Credit"
        };

        if (score >= 45) return {
            grade: "D7",
            remark: "Pass"
        };

        if (score >= 40) return {
            grade: "E8",
            remark: "Pass"
        };

        return {
            grade: "F9",
            remark: "Fail"
        };
    }

    // ==========================================
    // BUILD STUDENT RESULT PREVIEW
    // ==========================================

    async function loadPreview() {

        if (generating) return;

        clearMessage();
        resetPreview();

        const periodId = periodSelect.value;
        const classId = classSelect.value;

        if (!periodId || !classId) {

            showMessage(
                "Select an academic period and class.",
                "error"
            );

            return;
        }

        const period = periods.find(p => p.id === periodId);
        const classItem = classes.find(c => c.id === classId);

        if (!period || !classItem) {

            showMessage(
                "Invalid academic period or class.",
                "error"
            );

            return;
        }

        $("previewButton").disabled = true;
        $("refreshButton").disabled = true;

        $("classInfo").textContent = "Loading result preview...";

        try {

            const studentData = await loadStudents(
                classItem.class_name
            );

            if (!studentData.length) {
                throw new Error("No students found in this class.");
            }

            const subjectData = await loadSubjects(classId);

            if (!subjectData.length) {
                throw new Error(
                    "No active subjects registered for this class."
                );
            }

            const scoreData = await loadScores(
                studentData.map(s => s.id),
                periodId
            );

            const scoreMap = new Map();

            scoreData.forEach(score => {

                scoreMap.set(
                    score.student_id + "_" + score.subject_id,
                    score
                );

            });

            const rows = [];

            let totalSubjectCount = 0;

            for (const student of studentData) {

                let total = 0;
                let completed = 0;
                let valid = true;

                for (const subject of subjectData) {

                    const score = scoreMap.get(
                        student.id + "_" + subject.id
                    );

                    if (!score) {
                        valid = false;
                        continue;
                    }

                    const ca = Number(score.ca_score);
                    const exam = Number(score.exam_score);

                    // IMPORTANT:
                    // No separate CA or examination maximum.
                    // Only the combined total must be 0-100.

                    const combined = ca + exam;

                    if (
                        !Number.isFinite(ca) ||
                        !Number.isFinite(exam) ||
                        ca < 0 ||
                        exam < 0 ||
                        !Number.isFinite(combined) ||
                        combined > 100
                    ) {

                        valid = false;
                        continue;
                    }

                    total += combined;
                    completed++;

                }

                if (completed !== subjectData.length) {
                    valid = false;
                }

                if (valid) {
                    totalSubjectCount += completed;
                }

                rows.push({

                    student,

                    total,

                    completed,

                    average: valid
                        ? total / subjectData.length
                        : 0,

                    valid

                });

            }

            previewData = rows;

            const ready = rows.filter(r => r.valid).length;

            resultTable.innerHTML = rows.map((r, index) => `

                <tr>

                    <td>${index + 1}</td>

                    <td>${escapeHTML(r.student.full_name)}</td>

                    <td>${escapeHTML(r.student.student_id)}</td>

                    <td>
                        ${r.completed}/${subjectData.length}
                    </td>

                    <td>
                        ${r.valid ? r.total.toFixed(2) : "Incomplete"}
                    </td>

                    <td>
                        ${r.valid ? r.average.toFixed(2) : "Incomplete"}
                    </td>

                    <td>
                        ${r.valid ? "Ready" : "Incomplete"}
                    </td>

                </tr>

            `).join("");

            $("classInfo").textContent =
                classItem.class_name + " | " +
                period.academic_session + " | " +
                period.term;

            $("totalStudents").textContent = rows.length;

            $("resultsReady").textContent = ready;

            $("totalSubjects").textContent = totalSubjectCount;

            previewValid =
                rows.length > 0 &&
                ready === rows.length;

            previewPeriodId = periodId;
            previewClassId = classId;

            generateButton.disabled = !previewValid;

            if (previewValid) {

                showMessage(
                    "Preview completed successfully. All students have complete and valid scores. You can now generate results.",
                    "success"
                );

            } else {

                showMessage(
                    "Some students have missing scores or combined subject scores above 100. Correct the affected scores before generating results.",
                    "error"
                );

            }

        } catch (error) {

            resetPreview();

            showMessage(
                "Preview failed: " + error.message,
                "error"
            );

        } finally {

            $("previewButton").disabled = false;
            $("refreshButton").disabled = false;

        }
    }

    // ==========================================
    // GENERATE RESULTS
    // ==========================================

    generateButton.addEventListener("click", async function() {

        if (generating || !previewValid || !previewData.length) {
            return;
        }

        const period = periods.find(
            p => p.id === periodSelect.value
        );

        const classItem = classes.find(
            c => c.id === classSelect.value
        );

        if (!period || !classItem) {

            showMessage(
                "Select a valid academic period and class.",
                "error"
            );

            return;
        }

        if (
            previewPeriodId !== period.id ||
            previewClassId !== classItem.id
        ) {

            showMessage(
                "The selected period or class has changed. Load a new preview.",
                "error"
            );

            resetPreview();
            return;
        }

        const confirmed = confirm(

            "Generate full-term results for " +
            classItem.class_name + "?\n\n" +

            period.academic_session + " - " +
            period.term + "\n\n" +

            "This will save or update the individual subject results for all students in this class.\n\n" +

            "Continue?"

        );

        if (!confirmed) return;

        generating = true;

        generateButton.disabled = true;
        generateButton.textContent = "Generating Results...";

        $("previewButton").disabled = true;
        $("refreshButton").disabled = true;

        try {

            // RELOAD DATA BEFORE SAVING

            const studentData = await loadStudents(
                classItem.class_name
            );

            const subjectData = await loadSubjects(
                classItem.id
            );

            const scores = await loadScores(
                studentData.map(s => s.id),
                period.id
            );

            const scoreMap = new Map();

            scores.forEach(score => {

                scoreMap.set(
                    score.student_id + "_" + score.subject_id,
                    score
                );

            });

            const records = [];

            // VERIFY EVERY STUDENT AND SUBJECT AGAIN

            for (const student of studentData) {

                for (const subject of subjectData) {

                    const score = scoreMap.get(
                        student.id + "_" + subject.id
                    );

                    if (!score) {

                        throw new Error(
                            "Missing score for " +
                            student.full_name +
                            " - " +
                            subject.subject_name
                        );

                    }

                    const ca = Number(score.ca_score);
                    const exam = Number(score.exam_score);

                    // ONLY THE COMBINED TOTAL IS LIMITED TO 100.

                    const total = ca + exam;

                    if (
                        !Number.isFinite(ca) ||
                        !Number.isFinite(exam) ||
                        ca < 0 ||
                        exam < 0 ||
                        !Number.isFinite(total) ||
                        total > 100
                    ) {

                        throw new Error(
                            "Invalid combined score for " +
                            student.full_name +
                            " - " +
                            subject.subject_name +
                            ". CA and Examination together must be between 0 and 100."
                        );

                    }

                    const result = getGrade(total);

                    records.push({

                        student_id: student.id,

                        academic_session:
                            period.academic_session,

                        term:
                            period.term,

                        subject:
                            subject.subject_name,

                        score:
                            total,

                        total_score:
                            100,

                        grade:
                            result.grade,

                        remark:
                            result.remark,

                        assessment_type:
                            "full_term",

                        ca_score:
                            ca,

                        exam_score:
                            exam

                        // approved is intentionally omitted.
                        // Existing approval status is preserved.

                    });

                }

            }

            if (!records.length) {
                throw new Error("No result records were prepared.");
            }

            // ======================================
            // SAVE RESULTS IN BATCHES
            // ======================================

            const batchSize = 100;

            for (let i = 0; i < records.length; i += batchSize) {

                const batch = records.slice(
                    i,
                    i + batchSize
                );

                const { error } = await db
                    .from("results")
                    .upsert(batch, {

                        onConflict:
                            "student_id,academic_session,term,assessment_type,subject"

                    });

                if (error) throw error;

            }

            // ======================================
            // SUCCESS
            // ======================================

            showMessage(

                "Results generated successfully! " +
                records.length +
                " subject results saved for " +
                studentData.length +
                " students.",

                "success"

            );

            generateButton.textContent = "Results Generated";

            previewValid = false;

            // Prevent accidental duplicate generation
            // without loading a fresh preview.

            generateButton.disabled = true;

        } catch (error) {

            showMessage(
                "Result generation failed: " + error.message,
                "error"
            );

            generateButton.disabled = false;
            generateButton.textContent = "Generate Results";

        } finally {

            generating = false;

            $("previewButton").disabled = false;
            $("refreshButton").disabled = false;

        }

    });

    // ==========================================
    // EVENT LISTENERS
    // ==========================================

    $("previewButton").addEventListener(
        "click",
        loadPreview
    );

    $("refreshButton").addEventListener(
        "click",
        loadPreview
    );

    periodSelect.addEventListener("change", function() {

        resetPreview();
        clearMessage();

    });

    classSelect.addEventListener("change", function() {

        resetPreview();
        clearMessage();

    });

    // ==========================================
    // INITIALIZE
    // ==========================================

    try {

        showMessage(
            "Connecting to results database...",
            "status"
        );

        await loadPeriods();

        await loadClasses();

        resetPreview();

        clearMessage();

    } catch (error) {

        showMessage(
            "Initialization failed: " + error.message,
            "error"
        );

    }

});
