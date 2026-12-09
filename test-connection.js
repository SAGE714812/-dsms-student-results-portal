
// ======================================
// DSMS RESULTS PORTAL
// DATABASE CONNECTION TEST
// ======================================

(async function () {

    console.log("Starting DSMS database connection test...");

    try {

        // Check whether the Supabase client exists
        if (!window.dsmsSupabase) {
            throw new Error(
                "DSMS Supabase client not found. Check supabase.js."
            );
        }

        // Test database access
        const { data, error } = await window.dsmsSupabase
            .from("academic_periods")
            .select("id")
            .limit(1);

        if (error) {
            console.error("DSMS DATABASE ERROR:", error.message);
            return;
        }

        console.log("DSMS DATABASE CONNECTION SUCCESSFUL!");
        console.log("Academic periods query completed.");
        console.log("Records returned:", data.length);

    } catch (err) {

        console.error("DSMS CONNECTION ERROR:", err.message);

    }

})();
