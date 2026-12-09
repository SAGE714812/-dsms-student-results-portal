
// ==============================================
// DSMS RESULTS PORTAL
// STUDENT REGISTRATION MODULE
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;

    const registrationSection =
        document.getElementById("registrationSection");

    const accessMessage =
        document.getElementById("accessMessage");

    const studentForm =
        document.getElementById("studentForm");

    const saveButton =
        document.getElementById("saveButton");

    const formMessage =
        document.getElementById("formMessage");

    // ==========================================
    // CHECK DATABASE CONNECTION
    // ==========================================

    if (!db) {
        accessMessage.innerHTML =
            "<h2>Connection Error</h2><p>Supabase connection not found. Check supabase.js.</p>";
        return;
    }

    // ==========================================
    // VERIFY ADMINISTRATOR LOGIN
    // ==========================================

    try {

        const { data: sessionData, error: sessionError } =
            await db.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData.session?.user;

        if (!user) {
            window.location.href = "adml.html";
            return;
        }

        const { data: admin, error: adminError } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (adminError) throw adminError;

        if (!admin) {
            await db.auth.signOut();
            alert("Administrator access denied.");
            window.location.href = "adml.html";
            return;
        }

        accessMessage.classList.add("hidden");
        registrationSection.classList.remove("hidden");

    } catch (error) {

        accessMessage.innerHTML =
            "<h2>Access Error</h2><p>" +
            escapeHTML(error.message) +
            "</p>";

        return;
    }

    // ==========================================
    // SAFE MESSAGE DISPLAY
    // ==========================================

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, function (char) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[char];
        });
    }

    function showMessage(message, type) {
        formMessage.textContent = message;
        formMessage.className = "message " + type;
    }

    // ==========================================
    // SECURE PIN HASHING
    // ==========================================

    async function hashStudentPIN(pin) {

        if (!window.crypto?.subtle) {
            throw new Error(
                "Secure PIN hashing requires HTTPS or localhost."
            );
        }

        const encoder = new TextEncoder();

        const salt = window.crypto.getRandomValues(
            new Uint8Array(16)
        );

        const key = await window.crypto.subtle.importKey(
            "raw",
            encoder.encode(pin),
            "PBKDF2",
            false,
            ["deriveBits"]
        );

        const iterations = 310000;

        const hash = await window.crypto.subtle.deriveBits(
            {
                name: "PBKDF2",
                salt: salt,
                iterations: iterations,
                hash: "SHA-256"
            },
            key,
            256
        );

        function toHex(buffer) {
            return Array.from(new Uint8Array(buffer))
                .map(byte => byte.toString(16).padStart(2, "0"))
                .join("");
        }

        return (
            "pbkdf2-sha256$" +
            iterations + "$" +
            toHex(salt) + "$" +
            toHex(hash)
        );
    }

    // ==========================================
    // REGISTER STUDENT
    // ==========================================

    studentForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const studentId =
            document.getElementById("studentId").value.trim();

        const fullName =
            document.getElementById("fullName").value.trim();

        const className =
            document.getElementById("className").value.trim();

        const sex =
            document.getElementById("sex").value;

        const pin =
            document.getElementById("pin").value;

        const confirmPin =
            document.getElementById("confirmPin").value;

        const status =
            document.getElementById("status").value;

        formMessage.className = "message";
        formMessage.textContent = "";

        // Validate fields
        if (!studentId || !fullName || !className) {
            showMessage("Please complete all required fields.", "error");
            return;
        }

        if (!/^\d{6,12}$/.test(pin)) {
            showMessage(
                "PIN must contain between 6 and 12 digits.",
                "error"
            );
            return;
        }

        if (pin !== confirmPin) {
            showMessage("The PIN entries do not match.", "error");
            return;
        }

        if (!["Male", "Female"].includes(sex)) {
            showMessage("Please select the student's sex.", "error");
            return;
        }

        if (!["active", "inactive"].includes(status)) {
            showMessage("Invalid student status.", "error");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Registering Student...";

        try {

            // Hash the PIN before saving
            const pinHash = await hashStudentPIN(pin);

            // Save student to Supabase
            const { data, error } = await db
                .from("students")
                .insert([
                    {
                        student_id: studentId,
                        full_name: fullName,
                        class_name: className,
                        pin_hash: pinHash,
                        sex: sex,
                        status: status
                    }
                ])
                .select("id, student_id, full_name")
                .single();

            if (error) throw error;

            showMessage(
                "Student registered successfully! Student ID: " +
                data.student_id,
                "success"
            );

            studentForm.reset();

            console.log("DSMS Student Registered:", data);

        } catch (error) {

            console.error("Student registration error:", error);

            if (error.code === "23505") {

                showMessage(
                    "This Student ID is already registered.",
                    "error"
                );

            } else {

                showMessage(
                    "Registration failed: " + error.message,
                    "error"
                );

            }

        } finally {

            saveButton.disabled = false;
            saveButton.textContent = "Register Student";

        }

    });

});
