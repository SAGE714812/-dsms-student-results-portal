
document.addEventListener("DOMContentLoaded", async () => {
  const db = window.dsmsSupabase;

  const periodSelect = document.getElementById("periodSelect");
  const classSelect = document.getElementById("classSelect");
  const resultsTable = document.getElementById("resultsTable");
  const pageMessage = document.getElementById("pageMessage");
  const actionMessage = document.getElementById("actionMessage");
  const approveButton = document.getElementById("approveButton");
  const refreshButton = document.getElementById("refreshButton");

  const studentCount = document.getElementById("studentCount");
  const resultCount = document.getElementById("resultCount");
  const approvedCount = document.getElementById("approvedCount");

  let pendingResults = [];

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function showPageMessage(message, type = "") {
    pageMessage.className = "message " + type;
    pageMessage.textContent = message;
  }

  function showActionMessage(message, type = "") {
    actionMessage.className = "message " + type;
    actionMessage.textContent = message;
  }

  function resetDisplay(message = "Select a session, term and class.") {
    pendingResults = [];
    resultsTable.innerHTML =
      `<tr><td colspan="8">${escapeHTML(message)}</td></tr>`;

    studentCount.textContent = "0";
    resultCount.textContent = "0";
    approveButton.disabled = true;
  }

  async function verifyAdmin() {
    const { data: { user }, error } = await db.auth.getUser();

    if (error || !user) {
      window.location.href = "adml.html";
      return false;
    }

    const { data: admin, error: adminError } = await db
      .from("admin_users")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError || !admin) {
      await db.auth.signOut();
      window.location.href = "adml.html";
      return false;
    }

    return true;
  }

  async function loadPeriods() {
    const { data, error } = await db
      .from("academic_periods")
      .select("academic_session, term, is_current")
      .order("created_at", { ascending: false });

    if (error) throw error;

    periodSelect.innerHTML =
      '<option value="">Select academic session and term</option>';

    const seen = new Set();

    (data || []).forEach(period => {
      const session = period.academic_session;
      const term = period.term;
      const key = `${session}|||${term}`;

      if (!session || !term || seen.has(key)) return;
      seen.add(key);

      const option = document.createElement("option");
      option.value = key;
      option.textContent = `${session} - ${term}`;
      option.dataset.current = period.is_current ? "true" : "false";

      if (period.is_current) option.selected = true;

      periodSelect.appendChild(option);
    });
  }

  async function loadClasses() {
    const { data, error } = await db
      .from("classes")
      .select("class_name")
      .eq("is_active", true)
      .order("class_name");

    if (error) throw error;

    classSelect.innerHTML =
      '<option value="">Select class</option>';

    const uniqueClasses = [...new Set(
      (data || []).map(item => item.class_name).filter(Boolean)
    )];

    uniqueClasses.forEach(className => {
      const option = document.createElement("option");
      option.value = className;
      option.textContent = className;
      classSelect.appendChild(option);
    });
  }

  async function loadPendingResults() {
    showActionMessage("");
    approvedCount.textContent = "0";

    const periodValue = periodSelect.value;
    const className = classSelect.value;

    if (!periodValue || !className) {
      resetDisplay();
      return;
    }

    const [session, term] = periodValue.split("|||");

    approveButton.disabled = true;
    resultsTable.innerHTML =
      '<tr><td colspan="8">Loading results...</td></tr>';

    const { data, error } = await db
      .from("results")
      .select(`
        id,
        student_id,
        subject,
        ca_score,
        exam_score,
        score,
        total_score,
        grade,
        remark,
        approved,
        students!inner (
          student_id,
          full_name,
          class_name,
          deleted_at
        )
      `)
      .eq("academic_session", session)
      .eq("term", term)
      .eq("assessment_type", "full_term")
      .eq("approved", false)
      .eq("students.class_name", className)
      .is("students.deleted_at", null)
      .order("subject", { ascending: true });

    if (error) {
      resetDisplay("Could not load results.");
      showActionMessage(error.message, "error");
      return;
    }

    pendingResults = data || [];

    const uniqueStudents = new Set(
      pendingResults.map(result => result.student_id)
    );

    studentCount.textContent = uniqueStudents.size;
    resultCount.textContent = pendingResults.length;

    if (pendingResults.length === 0) {
      resetDisplay(
        "No pending results found for this class and academic period. They may already be approved, or results may not have been generated."
      );
      return;
    }

    pendingResults.sort((a, b) => {
      const nameA = a.students?.full_name || "";
      const nameB = b.students?.full_name || "";

      return nameA.localeCompare(nameB) ||
        (a.subject || "").localeCompare(b.subject || "");
    });

    resultsTable.innerHTML = pendingResults.map(result => {
      const student = result.students || {};

      return `
        <tr>
          <td>${escapeHTML(student.student_id)}</td>
          <td>${escapeHTML(student.full_name)}</td>
          <td>${escapeHTML(result.subject)}</td>
          <td>${escapeHTML(result.ca_score)}</td>
          <td>${escapeHTML(result.exam_score)}</td>
          <td>${escapeHTML(result.total_score ?? result.score)}</td>
          <td>${escapeHTML(result.grade)}</td>
          <td>${escapeHTML(result.remark)}</td>
        </tr>
      `;
    }).join("");

    approveButton.disabled = false;

    showActionMessage(
      `${pendingResults.length} pending subject results found for ${className}. Review them before approval.`,
      "success"
    );
  }

  async function approveResults() {
    if (!pendingResults.length) {
      showActionMessage("There are no pending results to approve.", "error");
      return;
    }

    const periodValue = periodSelect.value;
    const className = classSelect.value;

    if (!periodValue || !className) return;

    const [session, term] = periodValue.split("|||");

    const confirmation = window.confirm(
      `You are about to approve ${pendingResults.length} subject results for ${className}, ${session} ${term}.\n\nHave you checked the scores and confirmed they are correct?`
    );

    if (!confirmation) return;

    approveButton.disabled = true;
    refreshButton.disabled = true;
    showActionMessage("Approving results...");

    const resultIds = pendingResults.map(result => result.id);

    const { data, error } = await db
      .from("results")
      .update({ approved: true })
      .in("id", resultIds)
      .eq("approved", false)
      .select("id");

    refreshButton.disabled = false;

    if (error) {
      approveButton.disabled = false;
      showActionMessage(
        "Approval failed: " + error.message,
        "error"
      );
      return;
    }

    const numberApproved = (data || []).length;
    approvedCount.textContent = numberApproved;

    if (numberApproved !== resultIds.length) {
      showActionMessage(
        `Only ${numberApproved} of ${resultIds.length} results were approved. Refresh the page and check the remaining results.`,
        "error"
      );
    } else {
      showActionMessage(
        `Success! All ${numberApproved} subject results for ${className} have been approved. They are now eligible to appear on the student results portal.`,
        "success"
      );
    }

    await loadPendingResults();
  }

  periodSelect.addEventListener("change", loadPendingResults);
  classSelect.addEventListener("change", loadPendingResults);
  refreshButton.addEventListener("click", loadPendingResults);
  approveButton.addEventListener("click", approveResults);

  try {
    if (!db) {
      throw new Error("Supabase connection was not found. Check supabase.js.");
    }

    const authorised = await verifyAdmin();
    if (!authorised) return;

    await Promise.all([
      loadPeriods(),
      loadClasses()
    ]);

    showPageMessage("Select the academic period and class to review pending results.", "success");

    if (periodSelect.value && classSelect.value) {
      await loadPendingResults();
    }
  } catch (error) {
    showPageMessage(error.message || "The approval page could not be loaded.", "error");
  }
});
