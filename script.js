(() => {
  const form = document.getElementById("signup-form");
  if (!form) return;

  const passwordInput = document.getElementById("password");
  const confirmPasswordInput = document.getElementById("confirm-password");
  const passwordError = document.getElementById("password-error");
  const confirmPasswordError = document.getElementById("confirm-password-error");
  const formStatus = document.getElementById("form-status");
  const fields = [...form.querySelectorAll("input, select, textarea")];
  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");

  // Track which fields the user has interacted with / blurred
  const interactionState = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();
  let hasSubmitted = false;

  // One polite live region for error announcements on blur/change
  const announcer = document.createElement("div");
  announcer.setAttribute("aria-live", "polite");
  announcer.classList.add("visually-hidden");
  document.body.append(announcer);
  let announceTimer;
  let announcedField;

  const getState = (el) => {
    let state = interactionState.get(el);
    if (!state) {
      state = { hasInteracted: false, hasBlurred: false };
      interactionState.set(el, state);
    }
    return state;
  };

  const setErrorText = (el, text) => {
    if (!el) return;
    el.innerHTML = "";
    const icon = document.createElement("span");
    icon.setAttribute("role", "img");
    icon.setAttribute("aria-label", "Error");
    icon.textContent = "⚠";
    el.append(icon, ` ${text}`);
  };

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy
      .querySelectorAll('[role="img"][aria-label]')
      .forEach((n) => n.replaceWith(`${n.getAttribute("aria-label")}: `));
    return copy.textContent.replace(/\s+/g, " ").trim();
  };

  const announceError = (el) => {
    const errorEl = document.getElementById(el.dataset.error);
    if (!errorEl) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
    clearTimeout(announceTimer);
    announcer.textContent = "";
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(errorEl);
    }, 500);
  };

  const validatePasswordMatch = () => {
    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;
    const confirmState = getState(confirmPasswordInput);
    const shouldCheckMismatch =
      hasSubmitted || (confirmPassword.length > 0 && confirmState.hasBlurred);

    // Clear custom validity first so native validity checks run cleanly
    passwordInput.setCustomValidity("");
    confirmPasswordInput.setCustomValidity("");
    passwordInput.classList.remove("password-mismatch");
    confirmPasswordInput.classList.remove("password-mismatch");

    if (password.length > 0 && password.length < 8) {
      setErrorText(passwordError, "Password must be at least 8 characters.");
    } else if (password.length === 0) {
      setErrorText(passwordError, "Enter a password (at least 8 characters).");
    }

    if (confirmPassword.length === 0) {
      setErrorText(confirmPasswordError, "Please confirm your password.");
      return;
    }

    if (password !== confirmPassword) {
      confirmPasswordInput.setCustomValidity("Passwords do not match.");
      setErrorText(confirmPasswordError, "Passwords do not match.");

      if (shouldCheckMismatch) {
        passwordInput.classList.add("password-mismatch");
        confirmPasswordInput.classList.add("password-mismatch");
        if (password.length >= 8) {
          setErrorText(passwordError, "Passwords do not match.");
        }
      }
      return;
    }

    // Passwords match — clear any prior mismatch text
    setErrorText(confirmPasswordError, "Passwords do not match.");
    if (password.length >= 8) {
      setErrorText(passwordError, "Password must be at least 8 characters.");
    }
  };

  const isFieldVisuallyInvalid = (el) => {
    if (
      el.classList.contains("password-mismatch") ||
      el.classList.contains("user-invalid-fallback")
    ) {
      return true;
    }
    if (supportsUserInvalid) return el.matches(":user-invalid");
    return false;
  };

  const syncFallbackClass = (el, forceShow = false) => {
    if (!el.checkValidity) return;
    const valid = el.validity.valid && !el.classList.contains("password-mismatch");
    if (valid) {
      el.classList.remove("user-invalid-fallback");
      if (!supportsUserInvalid) el.classList.add("user-valid-fallback");
      return;
    }
    const state = getState(el);
    const shouldFlag =
      forceShow ||
      hasSubmitted ||
      (!supportsUserInvalid && state.hasInteracted && state.hasBlurred);
    if (shouldFlag) {
      el.classList.add("user-invalid-fallback");
      el.classList.remove("user-valid-fallback");
    }
  };

  const syncAria = (el, announce = false) => {
    if (!el?.matches?.("input, select, textarea")) return;
    const invalid = isFieldVisuallyInvalid(el);

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = "";
      }
    }
  };

  const updatePasswordFields = (announce = false) => {
    validatePasswordMatch();
    syncFallbackClass(passwordInput);
    syncFallbackClass(confirmPasswordInput);
    syncAria(passwordInput, announce);
    syncAria(confirmPasswordInput, announce);
  };

  // Start every field at aria-invalid="false"
  fields.forEach((el) => syncAria(el));

  // Password visibility toggles
  form.querySelectorAll(".toggle-password").forEach((button) => {
    button.addEventListener("click", () => {
      const target = document.getElementById(button.dataset.target);
      if (!target) return;
      const showing = target.type === "password";
      target.type = showing ? "text" : "password";
      button.setAttribute("aria-pressed", String(showing));
      const fieldLabel =
        button.dataset.target === "confirm-password"
          ? "confirm password"
          : "password";
      button.setAttribute(
        "aria-label",
        showing ? `Hide ${fieldLabel}` : `Show ${fieldLabel}`,
      );
    });
  });

  // Event listeners following blur-to-validate, input-to-clear timing
  form.addEventListener(
    "blur",
    (e) => {
      const el = e.target;
      if (!el?.matches?.("input, select, textarea")) return;
      const state = getState(el);
      state.hasBlurred = true;

      if (el === passwordInput || el === confirmPasswordInput) {
        updatePasswordFields(true);
      } else {
        syncFallbackClass(el);
        syncAria(el, true);
      }
    },
    true,
  );

  form.addEventListener("input", (e) => {
    const el = e.target;
    if (!el?.matches?.("input, select, textarea")) return;
    const state = getState(el);
    state.hasInteracted = true;

    if (!formStatus.hidden) {
      formStatus.hidden = true;
      formStatus.textContent = "";
    }

    if (el === passwordInput || el === confirmPasswordInput) {
      // Clear errors as soon as the user fixes them; keep mismatch live only if already flagged
      updatePasswordFields(false);
    } else {
      syncFallbackClass(el);
      if (el.hasAttribute("aria-invalid")) syncAria(el, false);
    }
  });

  form.addEventListener(
    "invalid",
    (e) => {
      const el = e.target;
      if (!el?.matches?.("input, select, textarea")) return;
      const state = getState(el);
      state.hasInteracted = true;
      state.hasBlurred = true;
      announced.add(el);
      syncFallbackClass(el, true);
      syncAria(el, false);
    },
    true,
  );

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    hasSubmitted = true;

    // Validate password match before checking overall form validity
    validatePasswordMatch();

    const isValid = form.checkValidity();
    if (!isValid) {
      fields.forEach((el) => {
        const state = getState(el);
        state.hasInteracted = true;
        state.hasBlurred = true;
        syncFallbackClass(el, true);
        syncAria(el, false);
      });

      const firstInvalid = fields.find(
        (el) => !el.validity.valid || el.classList.contains("password-mismatch"),
      );
      if (firstInvalid) firstInvalid.focus();
      formStatus.hidden = true;
      formStatus.textContent = "";
      return;
    }

    const firstName = document.getElementById("first-name").value.trim();
    const lastName = document.getElementById("last-name").value.trim();
    formStatus.textContent = `Account created for ${firstName} ${lastName}! (Demo form — no data was sent.)`;
    formStatus.hidden = false;

    form.reset();
    hasSubmitted = false;
    fields.forEach((el) => {
      interactionState.delete(el);
      el.setCustomValidity("");
      el.classList.remove("password-mismatch", "user-invalid-fallback", "user-valid-fallback");
      flagged.delete(el);
      announced.delete(el);
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
    });
    setErrorText(passwordError, "Password must be at least 8 characters.");
    setErrorText(confirmPasswordError, "Passwords do not match.");
  });

  form.addEventListener(
    "reset",
    () => {
      setTimeout(() => {
        fields.forEach((el) => syncAria(el, false));
      });
    },
    true,
  );
})();
