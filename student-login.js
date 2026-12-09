
document.addEventListener("DOMContentLoaded", () => {

    const supabase = window.dsmsSupabase;

    const loginForm = document.getElementById("studentLoginForm");
    const studentIdInput = document.getElementById("studentId");
    const studentPinInput = document.getElementById("studentPin");
    const loginButton = document.getElementById("loginButton");
    const message = document.getElementById("message");

    if (!supabase) {
        message.textContent = "Database connection failed. Please try again.";
        message.className = "message error";
        return;
    }

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const student_id = studentIdInput.value.trim().toUpperCase();
        const pin = studentPinInput.value.trim();

        if (!student_id || !pin) {
            showMessage("Enter your Student ID and PIN.", "error");
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "PLEASE WAIT...";
        showMessage("Verifying your details...", "success");

        try {

            // Call the secure Supabase Edge Function
            const { data, error } = await supabase.functions.invoke(
                "student-login",
                {
                    body: {
                        student_id: student_id,
                        pin: pin
                    }
                }
            );

            if (error) {
                console.error("Login error:", error);
                throw new Error("Unable to verify login. Check your details and try again.");
            }

            if (
                !data ||
                !data.access_token ||
                !data.refresh_token ||
                !data.student
            ) {
                throw new Error(
                    data?.message || "Invalid Student ID or PIN."
                );
            }

            // Establish authenticated Supabase session
            const { error: sessionError } = await supabase.auth.setSession({
                access_token: data.access_token,
                refresh_token: data.refresh_token
            });

            if (sessionError) {
                throw sessionError;
            }

            // Save student information for the dashboard
            sessionStorage.setItem(
                "dsmsStudent",
                JSON.stringify(data.student)
            );

            showMessage("Login successful! Opening your dashboard...", "success");

            // Open student dashboard
            window.location.href = "student-dashboard.html";

        } catch (error) {

            console.error("Student login failed:", error);

            showMessage(
                error.message || "Login failed. Please try again.",
                "error"
            );

            loginButton.disabled = false;
            loginButton.textContent = "STUDENT LOGIN";

        }

    });

    function showMessage(text, type) {
        message.textContent = text;
        message.className = "message " + type;
    }

});
