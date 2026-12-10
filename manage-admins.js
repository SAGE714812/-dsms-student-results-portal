
document.addEventListener("DOMContentLoaded", async function () {
  const db = window.dsmsSupabase;
  const $ = id => document.getElementById(id);

  const inviteSection = $("inviteSection");
  const inviteForm = $("inviteForm");
  const inviteButton = $("inviteButton");
  const inviteMessage = $("inviteMessage");
  const adminTableBody = $("adminTableBody");
  const loadingMessage = $("loadingMessage");
  const listMessage = $("listMessage");

  function showMessage(element, message, success = false) {
    element.textContent = message;
    element.style.color = success ? "#16803c" : "#c0392b";
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  if (!db) {
    loadingMessage.textContent = "Supabase connection is unavailable.";
    return;
  }

  // VERIFY SIGNED-IN ADMINISTRATOR
  const { data: sessionData, error: sessionError } =
    await db.auth.getSession();

  if (sessionError || !sessionData?.session) {
    window.location.href = "adml.html";
    return;
  }

  async function callAdminService(action, extra = {}) {
    const { data, error } = await db.functions.invoke(
      "dsms-admin-service",
      {
        body: {
          action,
          ...extra
        }
      }
    );

    if (error) {
      console.error("Administrator service error:", error);
      throw new Error(
        data?.message || error.message || "Unable to contact administrator service."
      );
    }

    if (!data?.success) {
      throw new Error(data?.message || "The request could not be completed.");
    }

    return data;
  }

  // LOAD ADMINISTRATORS
  async function loadAdministrators() {
    loadingMessage.hidden = false;
    loadingMessage.textContent = "Loading administrators...";
    adminTableBody.innerHTML = "";
    listMessage.textContent = "";

    try {
      const data = await callAdminService("list_admins");

      // Only Main Administrator can see invitation form.
      inviteSection.hidden = data.can_manage !== true;

      const administrators = data.administrators || [];

      if (!administrators.length) {
        loadingMessage.textContent = "No administrator accounts found.";
        return;
      }

      loadingMessage.hidden = true;

      adminTableBody.innerHTML = administrators.map(admin => {
        const roleLabel = admin.role === "main_admin"
          ? "Main Administrator"
          : "Administrator";

        return `
          <tr>
            <td>${escapeHTML(admin.email)}</td>
            <td><span class="role">${escapeHTML(roleLabel)}</span></td>
            <td>${escapeHTML(admin.status)}</td>
          </tr>
        `;
      }).join("");

    } catch (error) {
      loadingMessage.textContent = "Unable to load administrators.";
      showMessage(listMessage, error.message);
      console.error(error);
    }
  }

  // INVITE NEW ADMINISTRATOR
  inviteForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const emailInput = $("adminEmail");
    const email = emailInput.value.trim().toLowerCase();

    if (!email) {
      showMessage(inviteMessage, "Enter an email address.");
      return;
    }

    inviteButton.disabled = true;
    inviteButton.textContent = "Sending invitation...";
    inviteMessage.textContent = "";

    try {
      const data = await callAdminService("invite_admin", {
        email
      });

      showMessage(
        inviteMessage,
        data.message || "Invitation sent successfully.",
        true
      );

      inviteForm.reset();

      await loadAdministrators();

    } catch (error) {
      showMessage(inviteMessage, error.message);
      console.error(error);

    } finally {
      inviteButton.disabled = false;
      inviteButton.textContent = "Send Invitation";
    }
  });

  await loadAdministrators();
});
