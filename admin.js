
// ==============================================
// DSMS RESULTS PORTAL
// ADMIN LOGIN AND DASHBOARD MANAGEMENT
// ==============================================

document.addEventListener("DOMContentLoaded", function () {

    const db = window.dsmsSupabase;

    const loginForm = document.getElementById("adminLoginForm");
    const loginSection = document.getElementById("loginSection");
    const dashboardSection = document.getElementById("dashboardSection");
    const loginMessage = document.getElementById("loginMessage");
    const loginButton = document.getElementById("loginButton");
    const logoutButton = document.getElementById("logoutButton");
    const welcomeMessage = document.getElementById("welcomeMessage");

    // Check Supabase connection
    if (!db) {
        loginMessage.textContent =
            "Database connection failed. Please check supabase.js.";
        return;
    }

    // ==========================================
    // SHOW LOGIN
    // ==========================================

    function showLogin() {
        loginSection.classList.remove("hidden");
        dashboardSection.classList.add("hidden");
    }

    // ==========================================
    // SHOW DASHBOARD
    // ==========================================

    async function showDashboard(user) {

        loginSection.classList.add("hidden");
        dashboardSection.classList.remove("hidden");

        welcomeMessage.textContent =
            "Welcome, " + (user.email || "Administrator");

        await loadDashboardStatistics();
    }

    // ==========================================
    // LOAD DASHBOARD STATISTICS
    // ==========================================

    async function getCount(tableName) {

        const { count, error } = await db
            .from(tableName)
            .select("*", { count: "exact", head: true });

        if (error) {
            console.error("Statistics error:", tableName, error.message);
            return "--";
        }

        return count ?? 0;
    }

    async function loadDashboardStatistics() {

        const totalStudents = document.getElementById("totalStudents");
        const totalSubjects = document.getElementById("totalSubjects");
        const totalPeriods = document.getElementById("totalPeriods");
        const totalReports = document.getElementById("totalReports");

        totalStudents.textContent = "Loading...";
        totalSubjects.textContent = "Loading...";
        totalPeriods.textContent = "Loading...";
        totalReports.textContent = "Loading...";

        const [students, subjects, periods, reports] =
            await Promise.all([
                getCount("students"),
                getCount("subjects"),
                getCount("academic_periods"),
                getCount("student_reports")
            ]);

        totalStudents.textContent = students;
        totalSubjects.textContent = subjects;
        totalPeriods.textContent = periods;
        totalReports.textContent = reports;
    }

    // ==========================================
    // VERIFY ADMINISTRATOR
    // ==========================================

    async function verifyAdministrator(user) {

        const { data, error } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (error) {
            throw new Error(
                "Unable to verify administrator access: " + error.message
            );
        }

        if (!data) {
            await db.auth.signOut();
            throw new Error(
                "This account is not registered as a DSMS administrator."
            );
        }

        return true;
    }

    // ==========================================
    // ADMIN LOGIN
    // ==========================================

    loginForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        loginButton.disabled = true;
        loginButton.textContent = "Checking...";
        loginMessage.textContent = "";

        try {

            const { data, error } = await db.auth.signInWithPassword({
                email: email,
                password: password
            });

            if (error) throw error;

            await verifyAdministrator(data.user);

            await showDashboard(data.user);

        } catch (error) {

            loginMessage.textContent = error.message;
            console.error("DSMS login error:", error);

        } finally {

            loginButton.disabled = false;
            loginButton.textContent = "Login to Dashboard";

        }

    });

    // ==========================================
    // LOGOUT
    // ==========================================

    logoutButton.addEventListener("click", async function () {

        logoutButton.disabled = true;
        logoutButton.textContent = "Logging out...";

        try {

            const { error } = await db.auth.signOut();

            if (error) throw error;

            showLogin();
            loginForm.reset();
            loginMessage.textContent = "";

        } catch (error) {

            alert("Logout failed: " + error.message);

        } finally {

            logoutButton.disabled = false;
            logoutButton.textContent = "Logout";

        }

    });

    // ==========================================
    // RESTORE EXISTING LOGIN SESSION
    // ==========================================

    async function checkExistingSession() {

        try {

            const { data, error } = await db.auth.getSession();

            if (error) throw error;

            if (data.session) {

                await verifyAdministrator(data.session.user);
                await showDashboard(data.session.user);

            } else {

                showLogin();

            }

        } catch (error) {

            console.error("Session check:", error.message);
            await db.auth.signOut();
            showLogin();

        }
    }

    // START PORTAL
    checkExistingSession();

});


