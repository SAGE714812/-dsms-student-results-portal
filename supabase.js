
// ======================================
// DSMS RESULTS PORTAL
// SUPABASE CONNECTION
// ======================================

const DSMS_SUPABASE_URL = "https://bdbfnkkpsnjcjibtfeue.supabase.co";

const DSMS_SUPABASE_KEY = "sb_publishable_L-9QCSkIOn0zyIqpc3ZUsQ__JDErobl";

// Check that Supabase library has loaded
if (!window.supabase || !window.supabase.createClient) {

    console.error("Supabase library failed to load.");

} else {

    // Create DSMS database connection
    window.dsmsSupabase = window.supabase.createClient(
        DSMS_SUPABASE_URL,
        DSMS_SUPABASE_KEY
    );

    console.log("DSMS Supabase client initialized successfully.");
}
