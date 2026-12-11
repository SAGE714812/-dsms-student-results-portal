
document.addEventListener("DOMContentLoaded", () => {

    const db = window.dsmsSupabase;

    const loginForm = document.getElementById("studentLoginForm");
    const studentIdInput = document.getElementById("studentId");
    const studentPinInput = document.getElementById("studentPin");
    const loginButton = document.getElementById("loginButton");
    const message = document.getElementById("message");

    function showMessage(text, type) {
        if (!message) return;
        message.textContent = text;
        message.className = "message " + type;
    }

    if (!loginForm || !studentIdInput || !studentPinInput ||
        !loginButton || !message) {
        console.error("Student login HTML elements are missing.");
        return;
    }

    if (!db) {
        showMessage("Database connection failed.", "error");
        return;
    }

    // UPPERCASE LETTERS ONLY
    studentPinInput.setAttribute("type", "text");
    studentPinInput.setAttribute("autocomplete", "off");
    studentPinInput.setAttribute("pattern", "[A-Z]+");
    studentPinInput.setAttribute("title", "Use uppercase letters only.");

    studentPinInput.addEventListener("input", () => {
        studentPinInput.value =
            studentPinInput.value.toUpperCase().replace(/[^A-Z]/g, "");
    });

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const student_id = studentIdInput.value.trim().toUpperCase();
        const pin = studentPinInput.value.trim();

        if (!student_id || !/^[A-Z]+$/.test(pin)) {
            showMessage(
                "Enter your Student ID and uppercase-letter password only.",
                "error"
            );
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "VERIFYING...";

        showMessage("Verifying your login details...", "status");

        try {

            const { data, error } = await db.functions.invoke(
                "bright-service",
                {
                    body: {
                        action: "student_login",
                        student_id,
                        pin
                    }
                }
            );

            if (error) {
                console.error("Function error:", error);
                throw new Error(
                    "Unable to contact the results server. Please try again."
                );
            }

            if (!data || !data.success || !data.student) {
                throw new Error(
                    data?.message || "Incorrect Student ID or password."
                );
            }

            sessionStorage.setItem(
                "dsmsStudent",
                JSON.stringify(data.student)
            );

            sessionStorage.setItem(
                "dsmsStudentResults",
                JSON.stringify(data.results || [])
            );

            showMessage(
                "Login successful. Opening your dashboard...",
                "success"
            );

            window.location.href = "student-dashboard.html";

        } catch (error) {

            console.error("Student login error:", error);

            showMessage(
                error.message || "Login failed. Please try again.",
                "error"
            );

            loginButton.disabled = false;
            loginButton.textContent = "STUDENT LOGIN";
        }

    });

});
