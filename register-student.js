
// ==============================================
// DSMS RESULTS PORTAL
// STUDENT REGISTRATION MODULE
// UPPERCASE LETTER PASSWORD VERSION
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

    const pinInput = document.getElementById("pin");
    const confirmPinInput = document.getElementById("confirmPin");

    function showMessage(message, type) {
        formMessage.textContent = message;
        formMessage.className = "message " + type;
    }

    // CHECK DATABASE CONNECTION
    if (!db) {
        accessMessage.textContent =
            "Database connection failed. Check supabase.js.";
        return;
    }

    // PASSWORD INPUT: UPPERCASE LETTERS ONLY
    [pinInput, confirmPinInput].forEach(function (input) {
        input.setAttribute("type", "text");
        input.setAttribute("autocomplete", "off");
        input.setAttribute("pattern", "[A-Z]+");
        input.setAttribute("title", "Use uppercase letters only.");

        input.addEventListener("input", function () {
            input.value = input.value.toUpperCase().replace(/[^A-Z]/g, "");
        });
    });

    // VERIFY ADMINISTRATOR
    try {

        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        const user = data.session?.user;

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

        accessMessage.textContent =
            "Access error: " + error.message;

        return;
    }

    // REGISTER STUDENT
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

        const pin = pinInput.value;

        const confirmPin = confirmPinInput.value;

        const status =
            document.getElementById("status").value;

        formMessage.className = "message";
        formMessage.textContent = "";

        if (!studentId || !fullName || !className) {
            showMessage("Complete all required fields.", "error");
            return;
        }

        if (!/^[A-Z]+$/.test(pin)) {
            showMessage(
                "Password must contain uppercase letters only.",
                "error"
            );
            return;
        }

        if (pin !== confirmPin) {
            showMessage("Password entries do not match.", "error");
            return;
        }

        if (!["Male", "Female"].includes(sex)) {
            showMessage("Select the student's sex.", "error");
            return;
        }

        if (!["active", "inactive"].includes(status)) {
            showMessage("Invalid student status.", "error");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Registering Student...";

        try {

            const { data, error } = await db.rpc(
                "dsms_register_student",
                {
                    p_student_id: studentId,
                    p_full_name: fullName,
                    p_class_name: className,
                    p_pin: pin,
                    p_sex: sex,
                    p_status: status
                }
            );

            if (error) throw error;

            showMessage(
                "Student registered successfully! Student ID: " +
                data.student_id,
                "success"
            );

            studentForm.reset();

            console.log("DSMS Student Registered:", data);

        } catch (error) {

            console.error("Registration error:", error);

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
