const STORAGE_KEY = "aqbobek_demo_database_v2";

const seedDatabase = {
  doctors: [
    {
      id: "doc-1",
      name: "Д-р Нурланова Айгуль",
      role: "Врач-реабилитолог",
      email: "doctor@aqbobek.kz",
      phone: "+7 701 000 10 10",
    },
    {
      id: "doc-2",
      name: "Ермек Тлеубаев",
      role: "Инструктор ЛФК",
      email: "lfk@aqbobek.kz",
      phone: "+7 702 000 20 20",
    },
    {
      id: "doc-3",
      name: "Айдана Сейдахмет",
      role: "Массажист",
      email: "massage@aqbobek.kz",
      phone: "+7 705 000 30 30",
    },
  ],
  patients: [
    {
      id: "pat-1",
      name: "Иванов Тимур",
      age: "8 лет",
      birthdate: "14.02.2018",
      iin: "180214******",
      diagnosis: "ДЦП, спастическая диплегия",
      course: "Повторный курс · 14 дней",
      guardian: "Мать: Иванова Алия Сериковна",
      phone: "+7 701 234 56 78",
      address: "г. Актобе, ул. Абая, 18",
      consent: "Согласие законного представителя получено",
    },
    {
      id: "pat-2",
      name: "Садыкова Амина",
      age: "6 лет",
      birthdate: "03.09.2019",
      iin: "190903******",
      diagnosis: "ЗРР, мышечный гипотонус",
      course: "Первичный курс · 14 дней",
      guardian: "Отец: Садыков Марат Ерланович",
      phone: "+7 707 111 45 90",
      address: "г. Актобе, мкр. Батыс-2, 41",
      consent: "Согласие законного представителя получено",
    },
    {
      id: "pat-3",
      name: "Петров Артем",
      age: "10 лет",
      birthdate: "22.05.2015",
      iin: "150522******",
      diagnosis: "Последствия ЧМТ, атактический синдром",
      course: "Контрольный курс · 14 дней",
      guardian: "Мать: Петрова Елена Андреевна",
      phone: "+7 777 890 12 34",
      address: "г. Актобе, пр. Мира, 7",
      consent: "Согласие законного представителя получено",
    },
  ],
  users: [
    {
      id: "usr-1",
      email: "doctor@aqbobek.kz",
      password: "1234",
      role: "doctor",
      profileId: "doc-1",
      status: "Активен",
    },
    {
      id: "usr-2",
      email: "parent@demo.kz",
      password: "1234",
      role: "patient",
      profileId: "pat-1",
      status: "Активен",
    },
    {
      id: "usr-3",
      email: "admin@aqbobek.kz",
      password: "1234",
      role: "admin",
      profileId: "doc-1",
      status: "Активен",
    },
  ],
  registry: [
    {
      id: "reg-1",
      time: "09:00",
      patientId: "pat-1",
      patientName: "Иванов Тимур",
      guardian: "Мать: Иванова Алия Сериковна",
      status: "На первичном приеме",
    },
    {
      id: "reg-2",
      time: "10:20",
      patientId: "pat-2",
      patientName: "Садыкова Амина",
      guardian: "Отец: Садыков Марат Ерланович",
      status: "Ожидает врача",
    },
  ],
  actionLog: [
    {
      id: "log-1",
      at: "18.04.2026, 09:00",
      user: "Д-р Нурланова Айгуль",
      action: "Открыта смена врача",
      patient: "Иванов Тимур",
      source: "КМИС",
    },
  ],
  appointments: [
    {
      id: "apt-1",
      patientId: "pat-1",
      patientName: "Иванов Тимур",
      doctor: "Д-р Нурланова Айгуль",
      date: "2026-04-20",
      time: "09:00",
      status: "Подтверждено",
    },
  ],
  replacements: [],
};

const authScreen = document.querySelector("[data-auth-screen]");
const appShell = document.querySelector("[data-app-shell]");
const loginForm = document.querySelector("[data-login-form]");
const registerForm = document.querySelector("[data-register-form]");
const registryForm = document.querySelector("[data-registry-form]");
const appointmentForm = document.querySelector("[data-appointment-form]");
const absenceForm = document.querySelector("[data-absence-form]");
const currentUser = document.querySelector("[data-current-user]");
const currentRole = document.querySelector("[data-current-role]");
const logoutBtn = document.querySelector("[data-logout]");
const currentPatient = document.querySelector("[data-kmis-current-patient]");
const search = document.querySelector("#patientSearch");
const patientList = document.querySelector("[data-kmis-region='patients']");

const patientFields = {
  age: document.querySelector("[data-patient-age]"),
  birthdate: document.querySelector("[data-patient-birthdate]"),
  iin: document.querySelector("[data-patient-iin]"),
  diagnosis: document.querySelector("[data-patient-diagnosis]"),
  course: document.querySelector("[data-patient-course]"),
  guardian: document.querySelector("[data-patient-guardian]"),
  phone: document.querySelector("[data-patient-phone]"),
  address: document.querySelector("[data-patient-address]"),
  consent: document.querySelector("[data-patient-consent]"),
};

function loadDatabase() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seedDatabase));
    return JSON.parse(JSON.stringify(seedDatabase));
  }
  return JSON.parse(stored);
}

function saveDatabase(database) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
  window.KmisDB?.saveSnapshot(database).catch((error) => console.warn("IndexedDB save failed:", error));
}

let database = loadDatabase();
let session = null;

function roleLabel(role) {
  if (role === "doctor") return "Врач";
  if (role === "admin") return "Администратор";
  return "Пациент";
}

function getProfile(user) {
  if (!user) return null;
  const collection = user.role === "patient" ? database.patients : database.doctors;
  return collection.find((item) => item.id === user.profileId) || null;
}

function nowStamp() {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

function ensureCollections() {
  database.registry ||= [];
  database.actionLog ||= [];
  database.appointments ||= [];
  database.replacements ||= [];
}

function visiblePatientsForSession() {
  if (session?.role !== "patient") return database.patients;
  const patient = getProfile(session);
  return patient ? [patient] : database.patients.slice(0, 1);
}

function logAction(action, patient = currentPatient?.textContent || "не выбран", source = "КМИС") {
  ensureCollections();
  const actor = session ? getProfile(session)?.name || session.email : "Гость";
  const entry = {
    id: `log-${Date.now()}`,
    at: nowStamp(),
    user: actor,
    action,
    patient,
    source,
  };
  database.actionLog.unshift(entry);
  database.actionLog = database.actionLog.slice(0, 80);
  window.KmisDB?.appendAuditLog(entry).catch((error) => console.warn("IndexedDB log save failed:", error));
  saveDatabase(database);
  renderActionLog();
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function hydrateFromIndexedDb() {
  try {
    const snapshot = await window.KmisDB?.loadSnapshot();
    if (!snapshot) {
      await window.KmisDB?.saveSnapshot(database);
      return;
    }
    database = snapshot;
    saveDatabase(database);
    if (session) {
      renderPatientList(visiblePatientsForSession());
      renderDatabaseTables();
      renderRegistry();
      renderActionLog();
      renderReplacements();
      renderPortal(getProfile(session));
    }
  } catch (error) {
    console.warn("IndexedDB load failed, localStorage fallback is active:", error);
  }
}

function openPanel(name) {
  document.querySelectorAll("[data-target]").forEach((tab) => tab.classList.toggle("active", tab.dataset.target === name));
  document.querySelectorAll("[data-kmis-page]").forEach((panel) => panel.classList.toggle("active", panel.dataset.kmisPage === name));
  if (session && name !== "actionLog") logAction(`Открыта вкладка: ${name}`, currentPatient?.textContent || "не выбран");
}

function updatePatientPassport(patient) {
  if (!patient) return;
  currentPatient.textContent = patient.name;
  search.value = patient.name;
  Object.entries(patientFields).forEach(([key, node]) => {
    if (node && patient[key]) node.textContent = patient[key];
  });
}

function renderPatientList(visiblePatients) {
  patientList.innerHTML = visiblePatients
    .map(
      (patient, index) => `
        <button
          class="patient-card ${index === 0 ? "active" : ""}"
          data-kmis-patient="${patient.name}"
          data-patient-id="${patient.id}"
          type="button"
        >
          <strong>${patient.name}</strong>
          <span>${patient.age} · ${patient.diagnosis}</span>
        </button>
      `
    )
    .join("");

  patientList.querySelectorAll("[data-patient-id]").forEach((button) => {
    button.addEventListener("click", () => {
      patientList.querySelectorAll(".patient-card").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      const patient = database.patients.find((item) => item.id === button.dataset.patientId);
      updatePatientPassport(patient);
      logAction("Выбран пациент", patient?.name || "не выбран");
    });
  });

  updatePatientPassport(visiblePatients[0]);
}

function renderDatabaseTables() {
  const doctorsTable = document.querySelector("[data-doctors-table]");
  const patientsTable = document.querySelector("[data-patients-table]");
  const usersTable = document.querySelector("[data-users-table]");
  const dbCount = document.querySelector("[data-db-count]");

  doctorsTable.innerHTML = database.doctors
    .map((doctor) => `<tr><td>${doctor.name}</td><td>${doctor.role}</td><td>${doctor.email}</td><td>${doctor.phone}</td></tr>`)
    .join("");

  patientsTable.innerHTML = database.patients
    .map((patient) => `<tr><td>${patient.name}</td><td>${patient.age}</td><td>${patient.diagnosis}</td><td>${patient.guardian}</td></tr>`)
    .join("");

  usersTable.innerHTML = database.users
    .map((user) => {
      const profile = getProfile(user);
      return `<tr><td>${user.email}</td><td>${roleLabel(user.role)}</td><td>${profile?.name || "Профиль не найден"}</td><td>${user.status}</td></tr>`;
    })
    .join("");

  dbCount.textContent = `${database.doctors.length + database.patients.length + database.users.length} записей`;
}

function renderRegistry() {
  ensureCollections();
  const registryTable = document.querySelector("[data-registry-table]");
  const registryCount = document.querySelector("[data-registry-count]");
  registryTable.innerHTML = database.registry
    .map((item) => `<tr><td>${item.time}</td><td>${item.patientName}</td><td>${item.guardian}</td><td>${item.status}</td></tr>`)
    .join("");
  registryCount.textContent = `${database.registry.length} записей`;
}

function renderNotifications(patient) {
  ensureCollections();
  const list = document.querySelector("[data-notifications-list]");
  if (!list || !patient) return;
  const today = new Date().toISOString().slice(0, 10);
  const items = database.appointments.filter((item) => item.patientId === patient.id);
  const todays = items.filter((item) => item.date === today);
  const future = items.filter((item) => item.date >= today).slice(0, 4);
  const notifications = [];
  todays.forEach((item) => notifications.push(`Сегодня в ${item.time}: прием у ${item.doctor}.`));
  future.forEach((item) => notifications.push(`${item.date} в ${item.time}: ${item.doctor}, статус ${item.status}.`));
  list.innerHTML = notifications.length ? notifications.map((item) => `<li>${item}</li>`).join("") : "<li>Ближайших посещений нет.</li>";
}

function renderReplacements() {
  ensureCollections();
  const table = document.querySelector("[data-replacements-table]");
  if (!table) return;
  if (!database.replacements.length) {
    table.innerHTML = `<tr class="empty-row"><td colspan="4">Замен пока нет.</td></tr>`;
    return;
  }
  table.innerHTML = database.replacements
    .map((item) => `<tr><td>${item.date}</td><td>${item.from}</td><td>${item.to}</td><td>${item.reason}</td></tr>`)
    .join("");
}

function renderActionLog() {
  ensureCollections();
  const logTable = document.querySelector("[data-action-log-table]");
  const logCount = document.querySelector("[data-log-count]");
  logTable.innerHTML = database.actionLog
    .map((item) => `<tr><td>${item.at}</td><td>${item.user}</td><td>${item.action}</td><td>${item.patient}</td><td>${item.source}</td></tr>`)
    .join("");
  logCount.textContent = `${database.actionLog.length} событий`;
}

function createPatientRecord(payload, source = "Регистратура") {
  ensureCollections();
  const patientId = `pat-${Date.now()}`;
  const userId = `usr-${Date.now()}`;
  const email = payload.email || `${patientId}@patient.demo`;
  const patient = {
    id: patientId,
    name: payload.name || "Новый пациент",
    age: payload.age || "не указано",
    birthdate: payload.birthdate || "не указано",
    iin: payload.iin || "не указано",
    diagnosis: payload.diagnosis || "Ожидает первичного приема",
    course: payload.course || "Новый курс · ожидает назначения",
    guardian: payload.guardian || "Законный представитель не указан",
    phone: payload.phone || "не указано",
    address: payload.address || "не указано",
    consent: payload.consent || "Согласие нужно проверить на приеме",
  };
  const user = {
    id: userId,
    email,
    password: "1234",
    role: "patient",
    profileId: patientId,
    status: "Активен",
  };
  const time = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(new Date());

  database.patients.push(patient);
  database.users.push(user);
  database.registry.unshift({
    id: `reg-${Date.now()}`,
    time,
    patientId,
    patientName: patient.name,
    guardian: patient.guardian,
    status: "Новая регистрация",
  });

  saveDatabase(database);
  renderPatientList(visiblePatientsForSession());
  renderDatabaseTables();
  renderRegistry();
  logAction("Добавлен новый пациент", patient.name, source);
  return patient;
}

function renderPortal(patient) {
  if (!patient) return;
  document.querySelector("[data-portal-name]").textContent = patient.name;
  document.querySelector("[data-portal-child]").textContent = patient.name;
  document.querySelector("[data-portal-guardian]").textContent = patient.guardian;
  document.querySelector("[data-portal-phone]").textContent = patient.phone;
  document.querySelector("[data-portal-diagnosis]").textContent = patient.diagnosis;
  document.querySelector("[data-portal-course]").textContent = patient.course;
  document.querySelector("[data-portal-consent]").textContent = patient.consent;
  renderNotifications(patient);
}

function createAppointment(patient, payload, source = "Личный кабинет") {
  ensureCollections();
  const appointment = {
    id: `apt-${Date.now()}`,
    patientId: patient.id,
    patientName: patient.name,
    doctor: payload.doctor,
    date: payload.date,
    time: payload.time,
    status: "Подтверждено",
  };
  database.appointments.unshift(appointment);
  database.registry.unshift({
    id: `reg-apt-${Date.now()}`,
    time: payload.time,
    patientId: patient.id,
    patientName: patient.name,
    guardian: patient.guardian,
    status: `Запись к врачу: ${payload.doctor}, ${payload.date}`,
  });
  saveDatabase(database);
  renderRegistry();
  renderNotifications(patient);
  logAction("Пациент записался к врачу", patient.name, source);
}

function replaceAbsentSpecialist(service, reason = "специалист отсутствует") {
  ensureCollections();
  const scheduleRows = [...document.querySelectorAll('[data-kmis-table="schedule"] tbody tr')].filter((row) => !row.classList.contains("empty-row"));
  const replacementMap = {
    "ЛФК": { service: "Физиотерапия", specialist: "Руслан" },
    "Массаж": { service: "Физиотерапия", specialist: "Руслан" },
    "Психолог": { service: "ЛФК", specialist: "Ермек" },
    "Физиотерапия": { service: "ЛФК", specialist: "Ермек" },
  };
  const replacement = replacementMap[service] || replacementMap["Массаж"];
  let changed = 0;
  scheduleRows.forEach((row) => {
    const cells = row.querySelectorAll("td");
    if (cells[3]?.textContent.trim() !== service) return;
    const date = cells[1].textContent;
    database.replacements.unshift({
      id: `rep-${Date.now()}-${changed}`,
      date,
      from: `${service} · ${cells[4].textContent}`,
      to: `${replacement.service} · ${replacement.specialist}`,
      reason,
    });
    cells[3].textContent = replacement.service;
    cells[4].textContent = replacement.specialist;
    changed += 1;
  });
  saveDatabase(database);
  renderReplacements();
  logAction(`Перестроено расписание из-за отсутствия: ${service}`, currentPatient?.textContent || "не выбран", "КМИС");
  return changed;
}

function applyRoleAccess(user) {
  const role = user.role;
  document.body.dataset.role = role;

  document.querySelectorAll("[data-role-tab]").forEach((tab) => {
    tab.hidden = !tab.dataset.roleTab.split(" ").includes(role);
  });
  document.querySelectorAll("[data-role-panel]").forEach((panel) => {
    panel.hidden = !panel.dataset.rolePanel.split(" ").includes(role);
  });

  if (role === "patient") {
    const patient = getProfile(user);
    renderPatientList(patient ? [patient] : database.patients.slice(0, 1));
    renderPortal(patient);
    openPanel("patientPortal");
    return;
  }

  renderPatientList(database.patients);
  openPanel("primary");
}

function login(user) {
  session = user;
  const profile = getProfile(user);
  authScreen.hidden = true;
  appShell.hidden = false;
  currentUser.textContent = profile?.name || user.email;
  currentRole.textContent = roleLabel(user.role);
  applyRoleAccess(user);
  renderDatabaseTables();
  renderRegistry();
  renderActionLog();
  renderReplacements();
  logAction("Вход в систему", profile?.name || user.email);
}

function authenticate(email, password) {
  return database.users.find((user) => user.email.toLowerCase() === email.toLowerCase() && user.password === password);
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(loginForm);
  const user = authenticate(form.get("email"), form.get("password"));
  if (!user) {
    alert("Пользователь не найден или пароль неверный.");
    return;
  }
  login(user);
});

registerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(registerForm);
  const patient = createPatientRecord({
    name: form.get("name"),
    age: "не указано",
    birthdate: "не указано",
    iin: "не указано",
    diagnosis: "Ожидает первичного приема",
    course: "Новый курс · ожидает назначения",
    guardian: form.get("guardian"),
    phone: form.get("phone"),
    address: "не указано",
    consent: "Согласие нужно проверить на приеме",
    email: form.get("email"),
  }, "Экран регистрации");
  alert(`Пациент зарегистрирован. Логин: ${form.get("email")}, пароль: 1234`);
  registerForm.reset();
});

registryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(registryForm);
  const patient = createPatientRecord(Object.fromEntries(form.entries()), "Регистратура");
  updatePatientPassport(patient);
  openPanel("database");
  registryForm.reset();
});

appointmentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const patient = getProfile(session);
  if (!patient) return;
  const form = new FormData(appointmentForm);
  createAppointment(patient, Object.fromEntries(form.entries()));
});

absenceForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(absenceForm);
  const changed = replaceAbsentSpecialist(form.get("service"), form.get("reason"));
  alert(changed ? `Расписание обновлено: ${changed} замен.` : "В расписании нет процедур выбранного специалиста.");
});

document.querySelectorAll("[data-demo-login]").forEach((button) => {
  button.addEventListener("click", () => {
    loginForm.elements.email.value = button.dataset.demoLogin;
    loginForm.elements.password.value = "1234";
  });
});

document.querySelectorAll("[data-target]").forEach((tab) => {
  tab.addEventListener("click", () => openPanel(tab.dataset.target));
});

document.querySelector("[data-export-db]").addEventListener("click", () => {
  logAction("Экспортирована база данных", currentPatient?.textContent || "не выбран");
  downloadJson(`aqbobek-kmis-db-${Date.now()}.json`, database);
});

document.querySelector("[data-export-logs]").addEventListener("click", async () => {
  let logs = database.actionLog;
  try {
    const indexedLogs = await window.KmisDB?.loadAuditLogs();
    if (indexedLogs?.length) logs = indexedLogs;
  } catch (error) {
    console.warn("IndexedDB logs export fallback:", error);
  }
  logAction("Экспортирован журнал действий", currentPatient?.textContent || "не выбран");
  downloadJson(`aqbobek-action-log-${Date.now()}.json`, logs);
});

logoutBtn.addEventListener("click", () => {
  session = null;
  appShell.hidden = true;
  authScreen.hidden = false;
});

document.addEventListener("aqbobek:open-panel", (event) => openPanel(event.detail));

window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY) return;
  database = loadDatabase();
  renderPatientList(visiblePatientsForSession());
  renderDatabaseTables();
  renderRegistry();
  renderActionLog();
  renderReplacements();
});

document.addEventListener("kmis:database-updated", () => {
  database = loadDatabase();
  renderPatientList(visiblePatientsForSession());
  renderDatabaseTables();
  renderRegistry();
  renderActionLog();
  renderReplacements();
});

document.addEventListener("kmis:replace-specialist", (event) => {
  const changed = replaceAbsentSpecialist(event.detail.service, event.detail.reason);
  event.detail.result = changed;
});

hydrateFromIndexedDb();

