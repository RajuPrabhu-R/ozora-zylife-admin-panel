import { auth, db } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const CLOUDINARY_CLOUD_NAME = "iky4tmx6";
const CLOUDINARY_UPLOAD_PRESET = "ozora-certificates"; // exact preset name you created

const loginView = document.getElementById("login-view");
const dashboardView = document.getElementById("dashboard-view");

let dashboardUnsubscribers = [];
let allProducts = [];
let allCertificates = [];

function cleanupDashboardListeners() {
  dashboardUnsubscribers.forEach((unsub) => {
    if (typeof unsub === "function") unsub();
  });
  dashboardUnsubscribers = [];
  allProducts = [];
  allCertificates = [];
}

onAuthStateChanged(auth, (user) => {
  cleanupDashboardListeners();
  if (user) {
    loginView?.classList.add("hidden");
    dashboardView?.classList.remove("hidden");
    dashboardView?.classList.add("flex");
    initDashboardListeners();
  } else {
    loginView?.classList.remove("hidden");
    dashboardView?.classList.add("hidden");
    dashboardView?.classList.remove("flex");
  }
});

document.getElementById("login-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("login-error");
  const submitBtn = e.target.querySelector('button[type="submit"]');
  errEl?.classList.add("hidden");
  if (submitBtn) submitBtn.disabled = true;

  try {
    await signInWithEmailAndPassword(
      auth,
      document.getElementById("admin-email")?.value.trim() || "",
      document.getElementById("admin-password")?.value || ""
    );
  } catch (err) {
    console.error("Login error:", err);
    if (errEl) {
      errEl.textContent = "Invalid admin email or password.";
      errEl.classList.remove("hidden");
    }
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

document.getElementById("logout-btn")?.addEventListener("click", async () => {
  cleanupDashboardListeners();
  await signOut(auth);
});

// --- Navigation Tabs ---
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.className =
        "tab-btn px-5 py-2.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-white border border-zinc-200 text-zinc-700 cursor-pointer";
    });
    btn.className =
      "tab-btn px-5 py-2.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-[#277161] text-white cursor-pointer";

    const target = btn.dataset.tab;
    ["products", "enquiries", "stats", "certificates", "marquee"].forEach((t) => {
      document.getElementById(`tab-${t}`)?.classList.toggle("hidden", t !== target);
    });
  });
});

// --- Products Modal & CRUD ---
const modal = document.getElementById("product-form-modal");

const openFormModal = (item = null) => {
  document.getElementById("product-form-title").textContent = item ? "Edit Product" : "Add Product";
  document.getElementById("prod-id").value = item?.id || "";
  document.getElementById("prod-title").value = item?.title || "";
  document.getElementById("prod-category").value = item?.category || "Allopathy";
  document.getElementById("prod-box-title").value = item?.boxTitle || "";
  document.getElementById("prod-box-sub").value = item?.boxSub || "";
  document.getElementById("prod-box-qty").value = item?.boxQty || "";
  document.getElementById("prod-pack").value = item?.pack || "";
  document.getElementById("prod-desc").value = item?.description || "";
  modal?.classList.remove("hidden");
  modal?.classList.add("flex");
};

const closeFormModal = () => {
  modal?.classList.add("hidden");
  modal?.classList.remove("flex");
};

document.getElementById("open-product-form-btn")?.addEventListener("click", () => openFormModal());
document.getElementById("close-product-form-btn")?.addEventListener("click", closeFormModal);
document.getElementById("cancel-product-btn")?.addEventListener("click", closeFormModal);

document.getElementById("product-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  const id = document.getElementById("prod-id")?.value || "";
  const payload = {
    title: document.getElementById("prod-title")?.value.trim() || "",
    category: document.getElementById("prod-category")?.value || "Allopathy",
    boxTitle: document.getElementById("prod-box-title")?.value.trim() || "",
    boxSub: document.getElementById("prod-box-sub")?.value.trim() || "",
    boxQty: document.getElementById("prod-box-qty")?.value.trim() || "",
    pack: document.getElementById("prod-pack")?.value.trim() || "",
    description: document.getElementById("prod-desc")?.value.trim() || "",
    updatedAt: serverTimestamp(),
  };

  try {
    if (id) {
      await updateDoc(doc(db, "products", id), payload);
    } else {
      await addDoc(collection(db, "products"), { ...payload, createdAt: serverTimestamp() });
    }
    closeFormModal();
  } catch (error) {
    console.error("Failed to save product:", error);
    alert("Could not save product. Please try again.");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

// --- About Stats ---
document.getElementById("stats-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    await setDoc(
      doc(db, "settings", "general"),
      {
        formulations: Number(document.getElementById("stat-formulations")?.value || 0),
        labTested: Number(document.getElementById("stat-lab")?.value || 0),
        clinics: Number(document.getElementById("stat-clinics")?.value || 0),
      },
      { merge: true }
    );
    const msg = document.getElementById("stats-saved");
    msg?.classList.remove("hidden");
    setTimeout(() => msg?.classList.add("hidden"), 3000);
  } catch (error) {
    console.error("Failed to update counters:", error);
    alert("Could not update counters.");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

// --- Certificates Section (Cloudinary Upload + Firestore Storage) ---
const certificateForm = document.getElementById("certificate-form");
const certificateId = document.getElementById("certificate-id");
const certificateUrlInput = document.getElementById("certificate-url");
const certificateFileInput = document.getElementById("certificate-file");
const uploadCertificateBtn = document.getElementById("upload-certificate-btn");
const certificateFileName = document.getElementById("certificate-file-name");
const viewCertificateLink = document.getElementById("view-certificate-link");
const certificateFormTitle = document.getElementById("certificate-form-title");
const certificateFormMessage = document.getElementById("certificate-form-message");
const cancelCertificateEdit = document.getElementById("cancel-certificate-edit");
const adminCertificatesList = document.getElementById("admin-certificates-list");

function getSafeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function resetCertificateForm() {
  certificateForm?.reset();
  if (certificateId) certificateId.value = "";
  if (certificateFileInput) certificateFileInput.value = "";
  if (certificateFileName) {
    certificateFileName.textContent = "No file selected (PDF, JPG, PNG)";
  }
  if (certificateFormTitle) certificateFormTitle.textContent = "Add Certificate";
  cancelCertificateEdit?.classList.add("hidden");
  certificateFormMessage?.classList.add("hidden");
  if (viewCertificateLink) {
    viewCertificateLink.href = "#";
    viewCertificateLink.classList.add("hidden");
  }
}

function showCertificateMessage(message, isError = false) {
  if (!certificateFormMessage) return;
  certificateFormMessage.textContent = message;
  certificateFormMessage.className = `text-xs font-semibold ${
    isError ? "text-red-600" : "text-[#277161]"
  }`;
  certificateFormMessage.classList.remove("hidden");
}

uploadCertificateBtn?.addEventListener("click", () => {
  certificateFileInput?.click();
});

certificateFileInput?.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  if (file.size > 10 * 1024 * 1024) {
    showCertificateMessage("File size must be under 10 MB.", true);
    certificateFileInput.value = "";
    return;
  }

  if (certificateFileName) {
    certificateFileName.textContent = `Uploading: ${file.name}...`;
  }
  if (uploadCertificateBtn) {
    uploadCertificateBtn.disabled = true;
    uploadCertificateBtn.textContent = "Uploading...";
  }
  certificateFormMessage?.classList.add("hidden");

  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`,
      {
        method: "POST",
        body: formData,
      }
    );

    const result = await response.json();
    if (!response.ok || !result.secure_url) {
      throw new Error(result.error?.message || "Cloudinary upload failed");
    }

    const downloadUrl = result.secure_url;
    if (certificateUrlInput) certificateUrlInput.value = downloadUrl;
    if (certificateFileName) certificateFileName.textContent = `Uploaded: ${file.name}`;
    if (viewCertificateLink) {
      viewCertificateLink.href = downloadUrl;
      viewCertificateLink.classList.remove("hidden");
    }
    showCertificateMessage("Document uploaded! Click Save Certificate to store in Firebase.");
  } catch (error) {
    console.error("Failed to upload certificate file:", error);
    if (certificateFileName) certificateFileName.textContent = "Upload failed";
    showCertificateMessage(
      "Could not upload document. Verify your Cloudinary Cloud Name and Unsigned Upload Preset.",
      true
    );
  } finally {
    if (uploadCertificateBtn) {
      uploadCertificateBtn.disabled = false;
      uploadCertificateBtn.textContent = "Upload Document";
    }
  }
});

function renderCertificates() {
  if (!adminCertificatesList) return;
  adminCertificatesList.replaceChildren();

  if (allCertificates.length === 0) {
    const empty = document.createElement("p");
    empty.className = "text-sm text-zinc-500";
    empty.textContent = "No certificates added yet.";
    adminCertificatesList.append(empty);
    return;
  }

  allCertificates.forEach((certificate) => {
    const card = document.createElement("div");
    card.className =
      "bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col justify-between space-y-4";

    const content = document.createElement("div");
    const title = document.createElement("h4");
    title.className = "text-xs font-bold uppercase tracking-wider text-[#277161]";
    title.textContent = certificate.title;
    content.append(title);

    if (certificate.description) {
      const description = document.createElement("p");
      description.className =
        "text-sm text-zinc-700 whitespace-pre-line bg-[#FAF9F6] p-3 rounded-xl border border-zinc-200/70 mt-2";
      description.textContent = certificate.description;
      content.append(description);
    }

    const safeHref = getSafeHttpsUrl(certificate.fileUrl);
    if (safeHref) {
      const link = document.createElement("a");
      link.href = safeHref;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className =
        "inline-flex items-center gap-1 mt-3 text-xs font-semibold text-[#277161] hover:underline";
      link.textContent = "View Certificate Document →";
      content.append(link);
    }

    const actions = document.createElement("div");
    actions.className = "flex items-center justify-between pt-2";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "text-xs font-semibold text-[#277161] hover:underline cursor-pointer";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => editCertificate(certificate.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "text-xs font-semibold text-red-600 hover:underline cursor-pointer";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteCertificate(certificate.id));

    actions.append(editButton, deleteButton);
    card.append(content, actions);
    adminCertificatesList.append(card);
  });
}

function editCertificate(id) {
  const certificate = allCertificates.find((item) => item.id === id);
  if (!certificate) return;

  if (certificateId) certificateId.value = certificate.id;
  document.getElementById("certificate-name").value = certificate.title;
  document.getElementById("certificate-description").value = certificate.description;
  if (certificateUrlInput) certificateUrlInput.value = certificate.fileUrl || "";
  if (certificateFileName) {
    certificateFileName.textContent = certificate.fileUrl
      ? "Existing document attached (upload new to replace)"
      : "No file selected (PDF, JPG, PNG)";
  }

  const safeHref = getSafeHttpsUrl(certificate.fileUrl);
  if (viewCertificateLink) {
    if (safeHref) {
      viewCertificateLink.href = safeHref;
      viewCertificateLink.classList.remove("hidden");
    } else {
      viewCertificateLink.href = "#";
      viewCertificateLink.classList.add("hidden");
    }
  }

  if (certificateFormTitle) certificateFormTitle.textContent = "Edit Certificate";
  cancelCertificateEdit?.classList.remove("hidden");
  certificateFormMessage?.classList.add("hidden");
  certificateForm?.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function deleteCertificate(id) {
  if (!confirm("Delete this certificate?")) return;
  try {
    await deleteDoc(doc(db, "certificates", id));
    if (certificateId?.value === id) resetCertificateForm();
    showCertificateMessage("Certificate deleted.");
  } catch (error) {
    console.error("Unable to delete certificate from Firestore.", error);
    showCertificateMessage("Could not delete certificate. Check Firestore write permissions.", true);
  }
}

certificateForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  certificateFormMessage?.classList.add("hidden");
  const submitBtn = certificateForm.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  const rawUrl = certificateUrlInput ? certificateUrlInput.value.trim() : "";
  if (rawUrl && !getSafeHttpsUrl(rawUrl)) {
    showCertificateMessage("Please enter a valid https:// certificate link.", true);
    if (submitBtn) submitBtn.disabled = false;
    return;
  }

  const payload = {
    title: document.getElementById("certificate-name")?.value.trim() || "",
    description: document.getElementById("certificate-description")?.value.trim() || "",
    fileUrl: rawUrl,
    updatedAt: serverTimestamp(),
  };

  try {
    if (certificateId?.value) {
      await updateDoc(doc(db, "certificates", certificateId.value), payload);
    } else {
      await addDoc(collection(db, "certificates"), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    resetCertificateForm();
    showCertificateMessage("Certificate saved to Firebase.");
  } catch (error) {
    console.error("Unable to save certificate to Firestore.", error);
    showCertificateMessage("Could not save certificate. Check Firestore write permissions.", true);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

cancelCertificateEdit?.addEventListener("click", resetCertificateForm);

// --- Marquee Banner Editor ---
const marqueeEditorList = document.getElementById("marquee-items-editor");

function addMarqueeRow(text = "", label = "") {
  if (!marqueeEditorList) return;

  const row = document.createElement("div");
  row.className =
    "marquee-editor-row flex flex-col sm:flex-row gap-3 items-stretch sm:items-center bg-[#FAF9F6] p-3.5 rounded-xl border border-zinc-200";

  const textInput = document.createElement("input");
  textInput.type = "text";
  textInput.placeholder = "Offer Text (e.g. WHO-GMP Certified Formulations)";
  textInput.value = text;
  textInput.required = true;
  textInput.className =
    "marquee-input-text flex-1 px-4 py-2.5 rounded-xl bg-white border border-zinc-300 text-sm focus:outline-none focus:border-[#277161]";

  const labelInput = document.createElement("input");
  labelInput.type = "text";
  labelInput.placeholder = "Highlight Label (e.g. BULK ORDERS OPEN)";
  labelInput.value = label;
  labelInput.className =
    "marquee-input-label sm:w-64 px-4 py-2.5 rounded-xl bg-white border border-zinc-300 text-sm focus:outline-none focus:border-[#277161]";

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.textContent = "Delete";
  removeBtn.className =
    "px-3.5 py-2.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100 cursor-pointer";
  removeBtn.addEventListener("click", () => row.remove());

  row.append(textInput, labelInput, removeBtn);
  marqueeEditorList.append(row);
}

document.getElementById("add-marquee-row-btn")?.addEventListener("click", () => {
  addMarqueeRow();
});

document.getElementById("marquee-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  const items = Array.from(document.querySelectorAll(".marquee-editor-row"))
    .map((row) => ({
      text: row.querySelector(".marquee-input-text")?.value.trim() || "",
      label: row.querySelector(".marquee-input-label")?.value.trim() || "",
    }))
    .filter((item) => item.text || item.label);

  try {
    await setDoc(
      doc(db, "settings", "marquee"),
      { items, updatedAt: serverTimestamp() },
      { merge: true }
    );
    const msg = document.getElementById("marquee-saved");
    msg?.classList.remove("hidden");
    setTimeout(() => msg?.classList.add("hidden"), 3000);
  } catch (error) {
    console.error("Failed to save marquee items:", error);
    alert("Could not save marquee items.");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

// --- Dashboard Firestore Listeners (XSS-Safe Rendering) ---
function initDashboardListeners() {
  cleanupDashboardListeners();

  const unsubProducts = onSnapshot(
    query(collection(db, "products"), orderBy("createdAt", "desc")),
    (snap) => {
      allProducts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const kpiProducts = document.getElementById("kpi-products");
      if (kpiProducts) kpiProducts.textContent = String(allProducts.length);

      const tbody = document.getElementById("admin-products-tbody");
      if (!tbody) return;
      tbody.replaceChildren();

      allProducts.forEach((p) => {
        const tr = document.createElement("tr");
        tr.className = "hover:bg-zinc-50";

        const tdTitle = document.createElement("td");
        tdTitle.className = "px-5 py-4 font-semibold text-zinc-900";
        tdTitle.textContent = p.title || "";

        const tdCat = document.createElement("td");
        tdCat.className = "px-5 py-4";
        const badge = document.createElement("span");
        badge.className = `px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
          p.category === "Ayurveda"
            ? "bg-[#f38021]/15 text-[#f38021]"
            : "bg-[#277161]/15 text-[#277161]"
        }`;
        badge.textContent = p.category || "Allopathy";
        tdCat.append(badge);

        const tdPack = document.createElement("td");
        tdPack.className = "px-5 py-4 text-zinc-600";
        tdPack.textContent = p.pack || "";

        const tdActions = document.createElement("td");
        tdActions.className = "px-5 py-4 text-right space-x-2";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className =
          "px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold hover:bg-zinc-100 cursor-pointer";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => openFormModal(p));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className =
          "px-3 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100 cursor-pointer";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", async () => {
          if (confirm("Delete this product?")) await deleteDoc(doc(db, "products", p.id));
        });

        tdActions.append(editBtn, delBtn);
        tr.append(tdTitle, tdCat, tdPack, tdActions);
        tbody.append(tr);
      });
    },
    (error) => {
      console.error("Unable to load products from Firestore.", error);
    }
  );

  const unsubEnquiries = onSnapshot(
    query(collection(db, "enquiries"), orderBy("createdAt", "desc")),
    (snap) => {
      const enquiries = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const kpiTotal = document.getElementById("kpi-total-enquiries");
      const kpiNew = document.getElementById("kpi-new-enquiries");
      if (kpiTotal) kpiTotal.textContent = String(enquiries.length);
      if (kpiNew) {
        kpiNew.textContent = String(enquiries.filter((e) => (e.status || "New") === "New").length);
      }

      const container = document.getElementById("admin-enquiries-list");
      if (!container) return;
      container.replaceChildren();

      enquiries.forEach((enq) => {
        const card = document.createElement("div");
        card.className =
          "bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col justify-between space-y-4";

        const top = document.createElement("div");
        const headerRow = document.createElement("div");
        headerRow.className = "flex items-center justify-between gap-2 mb-2";

        const typeSpan = document.createElement("span");
        typeSpan.className = "text-xs font-bold uppercase tracking-wider text-[#277161]";
        typeSpan.textContent = enq.queryType || "Requirement List";

        const status = enq.status || "New";
        const statusSpan = document.createElement("span");
        statusSpan.className = `px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
          status === "New" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
        }`;
        statusSpan.textContent = status;
        headerRow.append(typeSpan, statusSpan);

        const nameEl = document.createElement("h3");
        nameEl.className = "font-bold text-zinc-950";
        nameEl.textContent = enq.name || "";

        const contactEl = document.createElement("p");
        contactEl.className = "text-xs text-zinc-500 mb-3";
        contactEl.textContent = enq.contact || "";

        const msgEl = document.createElement("p");
        msgEl.className =
          "text-sm text-zinc-700 whitespace-pre-line bg-[#FAF9F6] p-3 rounded-xl border border-zinc-200/70";
        msgEl.textContent = enq.message || "";

        top.append(headerRow, nameEl, contactEl, msgEl);

        const actions = document.createElement("div");
        actions.className = "flex items-center justify-between pt-2";

        const doneBtn = document.createElement("button");
        doneBtn.type = "button";
        doneBtn.className = "text-xs font-semibold text-[#277161] hover:underline cursor-pointer";
        doneBtn.textContent = "Mark as Contacted";
        doneBtn.addEventListener("click", async () => {
          await updateDoc(doc(db, "enquiries", enq.id), { status: "Contacted" });
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "text-xs font-semibold text-red-600 hover:underline cursor-pointer";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", async () => {
          if (confirm("Delete this enquiry?")) await deleteDoc(doc(db, "enquiries", enq.id));
        });

        actions.append(doneBtn, delBtn);
        card.append(top, actions);
        container.append(card);
      });
    },
    (error) => {
      console.error("Unable to load enquiries from Firestore.", error);
    }
  );

  const unsubCertificates = onSnapshot(
    query(collection(db, "certificates")),
    (snapshot) => {
      allCertificates = snapshot.docs.map((document) => {
        const data = document.data();
        const title =
          typeof data.title === "string" && data.title.trim()
            ? data.title.trim()
            : typeof data.name === "string" && data.name.trim()
              ? data.name.trim()
              : document.id;
        const description =
          typeof data.description === "string" ? data.description.trim() : "";
        const fileUrl =
          typeof data.fileUrl === "string"
            ? data.fileUrl.trim()
            : typeof data.url === "string"
              ? data.url.trim()
              : "";
        return { id: document.id, title, description, fileUrl };
      });
      renderCertificates();
    },
    (error) => {
      console.error("Unable to load certificates from Firestore.", error);
      if (adminCertificatesList) {
        adminCertificatesList.textContent =
          "Saved certificate entries could not be loaded. Check Firestore read permissions.";
      }
    }
  );

  dashboardUnsubscribers.push(unsubProducts, unsubEnquiries, unsubCertificates);

  getDoc(doc(db, "settings", "general")).then((snap) => {
    if (snap.exists()) {
      const d = snap.data();
      document.getElementById("stat-formulations").value = d.formulations ?? 50;
      document.getElementById("stat-lab").value = d.labTested ?? 100;
      document.getElementById("stat-clinics").value = d.clinics ?? 1200;
    }
  });

  getDoc(doc(db, "settings", "marquee")).then((snap) => {
    if (!marqueeEditorList) return;
    marqueeEditorList.replaceChildren();
    const items = snap.exists() && Array.isArray(snap.data().items) ? snap.data().items : [];
    if (items.length === 0) {
      addMarqueeRow();
    } else {
      items.forEach((item) => addMarqueeRow(item.text || "", item.label || ""));
    }
  });
}