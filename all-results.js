
// ==============================================
// DSMS RESULTS PORTAL
// ALL STUDENTS' RESULTS
// COMPLETE MASTER SCRIPT
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const periodSelect = $("periodSelect");
    const classSelect = $("classSelect");
    const resultsHead = $("resultsHead");
    const resultsBody = $("resultsBody");
    const message = $("message");

    let periods = [];
    let classes = [];
    let resultRows = [];
    let subjects = [];
    let loading = false;

    // ==========================================
    // MESSAGES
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
    // RESET RESULTS
    // ==========================================

    function resetResults() {

        resultRows = [];
        subjects = [];

        resultsHead.innerHTML = `
            <tr>
                <th>S/N</th>
                <th>Student Name</th>
                <th>Admission No.</th>
                <th>Results</th>
                <th>Average</th>
                <th>Position</th>
            </tr>
        `;

        resultsBody.innerHTML = `
            <tr>
                <td colspan="6">No results loaded.</td>
            </tr>
        `;

        $("totalStudents").textContent = "0";
        $("studentsWithResults").textContent = "0";
        $("totalSubjects").textContent = "0";
        $("classAverage").textContent = "0";

        $("resultInfo").textContent =
            "Select an academic period and class to display results.";

        $("searchInput").value = "";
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

        showMessage(
            "Access error: " + error.message,
            "error"
        );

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
                period.academic_session + " - " +
                period.term +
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
    // PAGINATED DATABASE READ
    // ==========================================

    async function fetchAllRows(queryBuilder) {

        const batchSize = 500;
        const allData = [];

        for (let start = 0; ; start += batchSize) {

            const { data, error } = await queryBuilder
                .range(start, start + batchSize - 1);

            if (error) throw error;

            const batch = data || [];

            allData.push(...batch);

            if (batch.length < batchSize) break;
        }

        return allData;
    }

    // ==========================================
    // LOAD STUDENTS IN CLASS
    // ==========================================

    async function loadStudents(className) {

        return await fetchAllRows(

            db
                .from("students")
                .select("id,student_id,full_name,class_name,deleted_at")
                .eq("class_name", className)
                .is("deleted_at", null)
                .order("full_name")

        );
    }

    // ==========================================
    // LOAD GENERATED RESULTS
    // ==========================================

    async function loadGeneratedResults(studentIds, period) {

        if (!studentIds.length) return [];

        const allResults = [];

        const batchSize = 100;

        for (let i = 0; i < studentIds.length; i += batchSize) {

            const batch = studentIds.slice(i, i + batchSize);

            const records = await fetchAllRows(

                db
                    .from("results")
                    .select(`
                        id,
                        student_id,
                        academic_session,
                        term,
                        subject,
                        score,
                        total_score,
                        grade,
                        remark,
                        assessment_type
                    `)
                    .in("student_id", batch)
                    .eq("academic_session", period.academic_session)
                    .eq("term", period.term)
                    .eq("assessment_type", "full_term")
                    .eq("approved", true)
                    .order("subject")

            );

            allResults.push(...records);
        }

        return allResults;
    }

    // ==========================================
    // FORMAT NUMBER
    // ==========================================

    function formatNumber(value) {

        return Number(value).toFixed(2).replace(/\.00$/, "");
    }

    // ==========================================
    // BUILD CLASS RESULTS
    // ==========================================

    async function loadResults() {

        if (loading) return;

        clearMessage();
        resetResults();

        const periodId = periodSelect.value;
        const classId = classSelect.value;

        if (!periodId || !classId) {

            showMessage(
                "Please select an academic period and class.",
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

        loading = true;

        $("loadResultsButton").disabled = true;
        $("refreshButton").disabled = true;

        showMessage(
            "Loading students and generated results...",
            "status"
        );

        try {

            // LOAD ALL STUDENTS

            const students = await loadStudents(
                classItem.class_name
            );

            if (!students.length) {
                throw new Error(
                    "No registered students found in this class."
                );
            }

            // LOAD GENERATED RESULTS

            const results = await loadGeneratedResults(
                students.map(s => s.id),
                period
            );

            if (!results.length) {
                throw new Error(
                    "No generated results found for this class and academic period. Generate results first."
                );
            }

            // GET SUBJECTS FROM GENERATED RECORDS

            subjects = [
                ...new Set(
                    results.map(r => r.subject).filter(Boolean)
                )
            ].sort((a, b) => a.localeCompare(b));

            if (!subjects.length) {
                throw new Error(
                    "No subjects found in the generated results."
                );
            }

            // ORGANISE RESULTS BY STUDENT

            const resultMap = new Map();

            results.forEach(record => {

                const key =
                    record.student_id + "_" + record.subject;

                if (resultMap.has(key)) {

                    throw new Error(
                        "Duplicate generated result found for student and subject: " +
                        record.subject
                    );

                }

                resultMap.set(key, record);

            });

            // BUILD STUDENT RESULT ROWS

            resultRows = students.map(student => {

                const studentResults = {};

                let total = 0;
                let completed = 0;

                subjects.forEach(subject => {

                    const record = resultMap.get(
                        student.id + "_" + subject
                    );

                    if (!record) {

                        studentResults[subject] = null;
                        return;

                    }

                    const score = Number(record.score);
                    const maximum = Number(record.total_score);

                    if (
                        !Number.isFinite(score) ||
                        !Number.isFinite(maximum) ||
                        score < 0 ||
                        maximum <= 0 ||
                        score > maximum
                    ) {

                        studentResults[subject] = null;
                        return;

                    }

                    studentResults[subject] = record;

                    total += (score / maximum) * 100;

                    completed++;

                });

                const complete =
                    completed === subjects.length;

                const average = complete
                    ? total / subjects.length
                    : null;

                return {

                    student,

                    studentResults,

                    completed,

                    total,

                    average,

                    position: null,

                    complete

                };

            });

            // ======================================
            // CALCULATE CLASS POSITIONS
            // Only students with complete results
            // receive positions.
            // ======================================

            const ranked = resultRows
                .filter(r => r.complete)
                .sort((a, b) => b.average - a.average);

            let previousAverage = null;
            let currentPosition = 0;

            ranked.forEach((row, index) => {

                if (
                    previousAverage === null ||
                    Math.abs(row.average - previousAverage) > 0.000001
                ) {

                    currentPosition = index + 1;

                }

                row.position = currentPosition;

                previousAverage = row.average;

            });

            // SORT CLASS LIST BY POSITION
            // Unranked students appear after ranked students.

            resultRows.sort((a, b) => {

                if (a.complete && b.complete) {
                    return a.position - b.position;
                }

                if (a.complete) return -1;

                if (b.complete) return 1;

                return a.student.full_name.localeCompare(
                    b.student.full_name
                );

            });

            // ======================================
            // SUMMARY
            // ======================================

            const completeStudents = resultRows.filter(
                r => r.complete
            );

            const classAverage = completeStudents.length
                ? completeStudents.reduce(
                    (sum, r) => sum + r.average, 0
                ) / completeStudents.length
                : 0;

            $("totalStudents").textContent = students.length;

            $("studentsWithResults").textContent =
                completeStudents.length;

            $("totalSubjects").textContent = subjects.length;

            $("classAverage").textContent =
                formatNumber(classAverage);

            $("resultHeading").textContent =
                classItem.class_name + " - Class Results";

            $("resultInfo").textContent =
                "Academic Session: " +
                period.academic_session +
                " | Term: " +
                period.term +
                " | Class: " +
                classItem.class_name;

            // ======================================
            // BUILD TABLE HEADER
            // ======================================

            resultsHead.innerHTML = `

                <tr>

                    <th>S/N</th>

                    <th>Student Name</th>

                    <th>Admission No.</th>

                    ${subjects.map(subject => `
                        <th>${escapeHTML(subject)}</th>
                    `).join("")}

                    <th>Subjects Completed</th>

                    <th>Average (%)</th>

                    <th>Position</th>

                </tr>

            `;

            // ======================================
            // DISPLAY TABLE
            // ======================================

            displayResults();

            showMessage(

                "Results loaded successfully. " +
                completeStudents.length +
                " of " +
                students.length +
                " students have complete results.",

                "success"

            );

        } catch (error) {

            resetResults();

            showMessage(
                "Unable to load results: " + error.message,
                "error"
            );

        } finally {

            loading = false;

            $("loadResultsButton").disabled = false;
            $("refreshButton").disabled = false;

        }
    }

    // ==========================================
    // DISPLAY RESULTS AND SEARCH
    // ==========================================

    function displayResults() {

        const search = $("searchInput").value
            .trim()
            .toLowerCase();

        const filtered = resultRows.filter(row => {

            const name = String(
                row.student.full_name || ""
            ).toLowerCase();

            const admission = String(
                row.student.student_id || ""
            ).toLowerCase();

            return (
                name.includes(search) ||
                admission.includes(search)
            );

        });

        if (!filtered.length) {

            resultsBody.innerHTML = `
                <tr>
                    <td colspan="${subjects.length + 6}">
                        No matching students found.
                    </td>
                </tr>
            `;

            return;
        }

        resultsBody.innerHTML = filtered.map((row, index) => {

            const subjectCells = subjects.map(subject => {

                const record = row.studentResults[subject];

                if (!record) {

                    return `
                        <td style="color:#a52828">
                            Missing
                        </td>
                    `;

                }

                return `
                    <td>
                        <strong>${formatNumber(record.score)}</strong>
                        <br>
                        <small>${escapeHTML(record.grade || "-")}</small>
                    </td>
                `;

            }).join("");

            return `

                <tr>

                    <td>${index + 1}</td>

                    <td class="name">
                        ${escapeHTML(row.student.full_name)}
                    </td>

                    <td>
                        ${escapeHTML(row.student.student_id)}
                    </td>

                    ${subjectCells}

                    <td>
                        ${row.completed}/${subjects.length}
                    </td>

                    <td>
                        ${row.complete
                            ? formatNumber(row.average)
                            : "Incomplete"}
                    </td>

                    <td>
                        ${row.complete
                            ? row.position
                            : "-"}
                    </td>

                </tr>

            `;

        }).join("");

    }

    // ==========================================
    // EVENT LISTENERS
    // ==========================================

    $("loadResultsButton").addEventListener(
        "click",
        loadResults
    );

    $("refreshButton").addEventListener(
        "click",
        loadResults
    );

    $("searchInput").addEventListener(
        "input",
        displayResults
    );

    $("- printReportButton").addEventListener(
        "click",
        function() {

            if (!resultRows.length) {

                alert("Load class results before printing.");

                return;

            }

            window.print();

        }
    );

    $("backButton").addEventListener(
        "click",
        function() {
            location.href = "adml.html";
        }
    );

    periodSelect.addEventListener("change", function() {

        resetResults();
        clearMessage();

    });

    classSelect.addEventListener("change", function() {

        resetResults();
        clearMessage();

    });

    // ==========================================
    // INITIALIZE
    // ==========================================

    try {

        showMessage(
            "Connecting to DSMS results database...",
            "status"
        );

        await loadPeriods();

        await loadClasses();

        resetResults();

        clearMessage();

    } catch (error) {

        showMessage(
            "Initialization failed: " + error.message,
            "error"
        );

    }

});
