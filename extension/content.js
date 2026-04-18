(() => {
  if (window.__aqbobekExternalAgentLoaded) return;
  window.__aqbobekExternalAgentLoaded = true;

  const STORAGE_KEY = "aqbobek_demo_database_v2";

  const state = {
    appointments: ["ЛФК", "Массаж", "Психолог", "Физиотерапия"],
    schedule: [],
  };

  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .trim();
  }

  function speak(message) {
    return message;
  }

  function loadDatabase() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  }

  function saveDatabase(database) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
    window.KmisDB?.saveSnapshot(database).catch((error) => console.warn("IndexedDB save failed:", error));
    document.dispatchEvent(new CustomEvent("kmis:database-updated"));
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

  function logExternalAction(database, action, patient) {
    database.actionLog ||= [];
    const entry = {
      id: `log-ext-${Date.now()}`,
      at: nowStamp(),
      user: "Aqbobek AI Agent",
      action,
      patient,
      source: "Chrome Extension",
    };
    database.actionLog.unshift(entry);
    database.actionLog = database.actionLog.slice(0, 80);
    window.KmisDB?.appendAuditLog(entry).catch((error) => console.warn("IndexedDB log save failed:", error));
  }

  function recordExternalAction(action, patient = document.querySelector("[data-kmis-current-patient]")?.textContent || "не выбран") {
    const database = loadDatabase();
    if (!database) return;
    logExternalAction(database, action, patient);
    saveDatabase(database);
  }

  function highlight(element) {
    if (!element) return;
    element.classList.add("aqb-highlight");
    element.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => element.classList.remove("aqb-highlight"), 1400);
  }

  function clickNav(page) {
    const nav = document.querySelector(`[data-kmis-nav="${page}"]`);
    if (nav) {
      nav.click();
      highlight(nav);
      return true;
    }

    const aliases = {
      primary: ["первичный", "прием", "осмотр"],
      schedule: ["расписание", "процедур"],
      services: ["услуги", "дневники"],
      epicrisis: ["эпикриз", "выпис"],
    };
    const candidates = [...document.querySelectorAll("button,a,[role='tab']")];
    const found = candidates.find((node) => aliases[page].every((word) => normalize(node.textContent).includes(word)));
    if (!found) return false;

    found.click();
    highlight(found);
    return true;
  }

  function addPatientFromExtension(payload) {
    const database = loadDatabase();
    if (!database) return { ok: false, message: "Сначала войдите в КМИС, чтобы инициализировать базу." };

    database.patients ||= [];
    database.users ||= [];
    database.registry ||= [];

    const patientId = `pat-ext-${Date.now()}`;
    const userId = `usr-ext-${Date.now()}`;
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
    const email = payload.email || `${patientId}@patient.demo`;
    const time = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(new Date());

    database.patients.push(patient);
    database.users.push({
      id: userId,
      email,
      password: "1234",
      role: "patient",
      profileId: patientId,
      status: "Активен",
    });
    database.registry.unshift({
      id: `reg-ext-${Date.now()}`,
      time,
      patientId,
      patientName: patient.name,
      guardian: patient.guardian,
      status: "Добавлен внешним расширением",
    });
    logExternalAction(database, "Добавлен пациент через внешний AI-агент", patient.name);
    saveDatabase(database);
    clickNav("database");
    return { ok: true, message: `Пациент ${patient.name} добавлен в базу. Логин родителя: ${email}, пароль: 1234.` };
  }

  function replaceAbsentSpecialist(service, reason = "специалист отсутствует") {
    const database = loadDatabase();
    const replacementMap = {
      "ЛФК": { service: "Физиотерапия", specialist: "Руслан" },
      "Массаж": { service: "Физиотерапия", specialist: "Руслан" },
      "Психолог": { service: "ЛФК", specialist: "Ермек" },
      "Физиотерапия": { service: "ЛФК", specialist: "Ермек" },
    };
    const replacement = replacementMap[service] || replacementMap["Массаж"];
    const rows = [...document.querySelectorAll('[data-kmis-table="schedule"] tbody tr')].filter((row) => !row.classList.contains("empty-row"));
    let changed = 0;

    database.replacements ||= [];
    rows.forEach((row) => {
      const cells = row.querySelectorAll("td");
      if (cells[3]?.textContent.trim() !== service) return;
      const date = cells[1].textContent;
      database.replacements.unshift({
        id: `rep-ext-${Date.now()}-${changed}`,
        date,
        from: `${service} · ${cells[4].textContent}`,
        to: `${replacement.service} · ${replacement.specialist}`,
        reason,
      });
      cells[3].textContent = replacement.service;
      cells[4].textContent = replacement.specialist;
      changed += 1;
    });

    logExternalAction(database, `Перестроено расписание из-за отсутствия: ${service}`, document.querySelector("[data-kmis-current-patient]")?.textContent || "не выбран");
    saveDatabase(database);
    clickNav("specialistsStatus");
    return { ok: true, message: changed ? `Готово: ${changed} процедур заменено на ${replacement.service}.` : `Процедур ${service} в текущем расписании не найдено.` };
  }

  function parseAbsentSpecialist(command) {
    const text = normalize(command);
    if (text.includes("лфк")) return "ЛФК";
    if (text.includes("массаж")) return "Массаж";
    if (text.includes("психолог")) return "Психолог";
    if (text.includes("физио")) return "Физиотерапия";
    return "Массаж";
  }

  function parsePatientCommand(command) {
    const text = command.replace(/^.*?(добавь|зарегистрируй)\s+пациента\s*/i, "").trim();
    const parts = text.split(/[,;]\s*/).filter(Boolean);
    const patient = {
      name: parts[0] || "Новый пациент",
      age: "",
      diagnosis: "Ожидает первичного приема",
      guardian: "",
      phone: "",
    };
    parts.slice(1).forEach((part) => {
      const lower = normalize(part);
      if (lower.includes("лет") || lower.includes("год")) patient.age = part;
      else if (lower.includes("мать") || lower.includes("отец") || lower.includes("представ")) patient.guardian = part;
      else if (lower.includes("+7") || lower.includes("тел")) patient.phone = part.replace(/^телефон\s*:?/i, "");
      else patient.diagnosis = part;
    });
    return patient;
  }

  function selectPatient(command) {
    const patients = [...document.querySelectorAll("[data-kmis-patient]")];
    const text = normalize(command);
    const found = patients.find((node) => {
      const patient = normalize(node.dataset.kmisPatient || node.textContent);
      return patient.split(" ").some((part) => part.length > 3 && text.includes(part));
    });
    if (!found) return false;

    found.click();
    highlight(found);
    return true;
  }

  function writeField(name, value) {
    const direct = document.querySelector(`[data-kmis-field="${name}"]`);
    if (direct) {
      direct.value = value;
      direct.dispatchEvent(new Event("input", { bubbles: true }));
      highlight(direct);
      return true;
    }

    const labels = {
      complaints: ["жалобы"],
      anamnesis: ["анамнез"],
      objective: ["объектив"],
      neuro: ["невролог"],
      appointments: ["назнач"],
      recommendations: ["рекомендац"],
      "course-dynamics": ["динамика"],
      "final-recommendations": ["итоговые"],
    };
    const label = [...document.querySelectorAll("label")].find((node) =>
      labels[name]?.some((alias) => normalize(node.textContent).includes(alias))
    );
    const field = label?.querySelector("textarea,input");
    if (!field) return false;

    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    highlight(field);
    return true;
  }

  function extractSection(text, names, stopNames) {
    const safe = text.replace(/\s+/g, " ");
    const escaped = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    const stops = stopNames.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    const regex = new RegExp(`(?:${escaped})\\s*:?\\s*([\\s\\S]*?)(?=(?:${stops})\\s*:?|$)`, "i");
    return safe.match(regex)?.[1]?.trim().replace(/[.;]\s*$/, "") || "";
  }

  function sentenceFallback(text, keywords) {
    return text
      .split(/(?<=[.!?])\s+|;\s+/)
      .filter((part) => keywords.some((keyword) => normalize(part).includes(keyword)))
      .join(" ")
      .trim();
  }

  function parseClinicalText(text) {
    const stops = ["жалобы", "анамнез", "объективный статус", "неврологический статус", "назначения", "рекомендации"];
    const parsed = {
      complaints: extractSection(text, ["жалобы"], stops),
      anamnesis: extractSection(text, ["анамнез", "анамнез заболевания"], stops),
      objective: extractSection(text, ["объективный статус", "осмотр"], stops),
      neuro: extractSection(text, ["неврологический статус", "невростатус"], stops),
      appointments: extractSection(text, ["назначения", "план"], stops),
      recommendations: extractSection(text, ["рекомендации"], stops),
    };

    parsed.complaints ||= sentenceFallback(text, ["жалоб", "устает", "боль", "сон", "напряж"]);
    parsed.anamnesis ||= sentenceFallback(text, ["анамнез", "диагноз", "курс", "роды"]);
    parsed.objective ||= sentenceFallback(text, ["тонус", "движ", "ходь", "контакт", "сознание"]);
    parsed.neuro ||= sentenceFallback(text, ["рефлекс", "парез", "менинге", "чувств"]);
    parsed.appointments ||= sentenceFallback(text, ["лфк", "массаж", "психолог", "физио"]);
    parsed.recommendations ||= sentenceFallback(text, ["домаш", "контроль", "повтор"]);
    return parsed;
  }

  function getStorage(keys) {
    return new Promise((resolve) => {
      if (!globalThis.chrome?.storage?.sync) {
        resolve({});
        return;
      }
      chrome.storage.sync.get(keys, resolve);
    });
  }

  async function parseClinicalTextWithLLM(text) {
    const config = await getStorage(["aqbLlmEndpoint", "aqbLlmApiKey", "aqbLlmModel"]);
    if (!config.aqbLlmEndpoint || !config.aqbLlmApiKey) return parseClinicalText(text);

    try {
      const response = await fetch(config.aqbLlmEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.aqbLlmApiKey}`,
        },
        body: JSON.stringify({
          model: config.aqbLlmModel || "gpt-4.1-mini",
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "Ты медицинский RPA-парсер. Верни только JSON с ключами complaints, anamnesis, objective, neuro, appointments, recommendations. Не добавляй вымышленных фактов.",
            },
            { role: "user", content: text },
          ],
        }),
      });
      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      return content ? JSON.parse(content) : parseClinicalText(text);
    } catch (error) {
      console.warn("Aqbobek LLM parser fallback:", error);
      return parseClinicalText(text);
    }
  }

  async function fillPrimary(text) {
    clickNav("primary");
    const parsed = await parseClinicalTextWithLLM(text);
    Object.entries(parsed).forEach(([key, value]) => {
      if (value) writeField(key, value);
    });

    const appointmentsText = normalize(parsed.appointments);
    state.appointments = ["ЛФК", "Массаж", "Психолог", "Физиотерапия"].filter((item) =>
      appointmentsText.includes(normalize(item))
    );
    if (!state.appointments.length) state.appointments = ["ЛФК", "Массаж", "Психолог", "Физиотерапия"];

    recordExternalAction("Автозаполнен первичный осмотр");
    return { ok: true, message: "Осмотр заполнен по подкатегориям." };
  }

  function nextWorkingDays(count) {
    const days = [];
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    while (days.length < count) {
      const day = date.getDay();
      if (day !== 0 && day !== 6) days.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return days;
  }

  function parseRuDate(value) {
    const match = String(value || "").match(/(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/);
    if (!match) return new Date();
    const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
    date.setHours(0, 0, 0, 0);
    return date;
  }

  function workingDaysFrom(startDate, count) {
    const days = [];
    const date = new Date(startDate);
    date.setHours(0, 0, 0, 0);
    while (days.length < count) {
      const day = date.getDay();
      if (day !== 0 && day !== 6) days.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return days;
  }

  function getSpecialists() {
    const fromDom = [...document.querySelectorAll("[data-specialist]")].map((node) => ({
      name: node.dataset.specialist,
      slots: (node.dataset.slots || "").split(",").filter(Boolean),
    }));
    return fromDom.length
      ? fromDom
      : [
          { name: "ЛФК", slots: ["09:00", "10:20", "11:40", "14:00", "15:20"] },
          { name: "Массаж", slots: ["09:40", "11:00", "12:20", "14:40", "16:00"] },
          { name: "Психолог", slots: ["10:00", "11:30", "13:30", "15:00"] },
          { name: "Физиотерапия", slots: ["09:20", "10:40", "12:00", "15:40"] },
        ];
  }

  function formatDate(date) {
    return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  }

  function getSpecialistPerson(service) {
    if (service === "ЛФК") return "Ермек";
    if (service === "Массаж") return "Айдана";
    if (service === "Психолог") return "Мадина";
    return "Руслан";
  }

  function generateSchedule() {
    clickNav("schedule");
    const tbody = document.querySelector('[data-kmis-table="schedule"] tbody');
    if (!tbody) {
      return { ok: false, message: "Не найдена таблица расписания." };
    }

    const specialists = getSpecialists();
    const days = nextWorkingDays(9);
    const used = new Set();
    const rows = [];

    days.forEach((date, dayIndex) => {
      state.appointments.forEach((service, serviceIndex) => {
        const specialist = specialists.find((item) => normalize(service).includes(normalize(item.name))) || specialists[serviceIndex % specialists.length];
        const availableSlot = specialist.slots.find((slot) => !used.has(`${formatDate(date)}-${slot}`)) || specialist.slots[0];
        used.add(`${formatDate(date)}-${availableSlot}`);
        rows.push({
          day: dayIndex + 1,
          date: formatDate(date),
          time: availableSlot,
          service: specialist.name,
          specialist: getSpecialistPerson(specialist.name),
        });
      });
    });

    state.schedule = rows;
    tbody.innerHTML = rows
      .map(
        (row) => `
          <tr>
            <td>${row.day}</td>
            <td>${row.date}</td>
            <td>${row.time}</td>
            <td>${row.service}</td>
            <td>${row.specialist}</td>
            <td><span class="status planned">Запланировано</span></td>
          </tr>
        `
      )
      .join("");

    hydrateServices(rows.slice(0, 4));
    highlight(tbody.querySelector("tr"));
    recordExternalAction(`Сформировано расписание: ${rows.length} назначений`);
    return { ok: true, message: `Расписание готово: ${rows.length} назначений.` };
  }

  function parseCourseCommand(command) {
    const text = normalize(command);
    const patientMatch = command.match(/запиши\s+(.+?)\s+на\s+/i);
    const dateMatch = command.match(/(?:начало|с)\s*(\d{1,2}[.\/-]\d{1,2}[.\/-]\d{4})/i);
    const daysMatch = command.match(/(?:до|на)\s*(\d{1,2})\s*(?:дн|дней|дня)/i);
    const services = [];
    if (text.includes("массаж")) services.push("Массаж");
    if (text.includes("лфк")) services.push("ЛФК");
    if (text.includes("психолог")) services.push("Психолог");
    if (text.includes("физио")) services.push("Физиотерапия");
    return {
      patientName: patientMatch?.[1]?.trim() || "Новый пациент",
      startDate: parseRuDate(dateMatch?.[1]),
      daysCount: Number(daysMatch?.[1] || 9),
      services: services.length ? services : ["ЛФК", "Массаж"],
    };
  }

  function ensurePatientForCourse(name) {
    const found = [...document.querySelectorAll("[data-kmis-patient]")].find((node) => normalize(node.dataset.kmisPatient).includes(normalize(name)));
    if (found) {
      found.click();
      return { created: false, name: found.dataset.kmisPatient };
    }
    addPatientFromExtension({
      name,
      age: "не указано",
      diagnosis: "Ожидает первичного приема",
      guardian: "Законный представитель не указан",
      phone: "не указано",
      email: `${name.toLowerCase().replace(/\s+/g, ".")}@patient.demo`,
    });
    return { created: true, name };
  }

  function scheduleCourseFromCommand(command) {
    const plan = parseCourseCommand(command);
    const patient = ensurePatientForCourse(plan.patientName);
    clickNav("schedule");

    const tbody = document.querySelector('[data-kmis-table="schedule"] tbody');
    if (!tbody) return { ok: false, message: "Не найдена таблица расписания." };

    const specialists = getSpecialists();
    const days = workingDaysFrom(plan.startDate, plan.daysCount);
    const used = new Set();
    const rows = [];

    days.forEach((date, dayIndex) => {
      plan.services.forEach((service, serviceIndex) => {
        const specialist = specialists.find((item) => normalize(service).includes(normalize(item.name))) || specialists[serviceIndex % specialists.length];
        const availableSlot = specialist.slots.find((slot) => !used.has(`${formatDate(date)}-${slot}`)) || specialist.slots[0];
        used.add(`${formatDate(date)}-${availableSlot}`);
        rows.push({
          day: dayIndex + 1,
          date: formatDate(date),
          time: availableSlot,
          service: specialist.name,
          specialist: getSpecialistPerson(specialist.name),
        });
      });
    });

    state.appointments = plan.services;
    state.schedule = rows;
    tbody.innerHTML = rows
      .map(
        (row) => `
          <tr>
            <td>${row.day}</td>
            <td>${row.date}</td>
            <td>${row.time}</td>
            <td>${row.service}</td>
            <td>${row.specialist}</td>
            <td><span class="status planned">Запланировано</span></td>
          </tr>
        `
      )
      .join("");
    hydrateServices(rows.slice(0, 4));
    recordExternalAction(`Назначен курс ${plan.services.join(", ")} на ${plan.daysCount} рабочих дней`, patient.name);
    return {
      ok: true,
      message: `${patient.created ? "Пациент создан. " : ""}${plan.patientName}: ${rows.length} процедур с ${formatDate(plan.startDate)} на ${plan.daysCount} рабочих дней.`,
    };
  }

  function hydrateServices(rows) {
    const tbody = document.querySelector('[data-kmis-table="services"] tbody');
    if (!tbody || !rows.length) return;
    tbody.innerHTML = rows
      .map(
        (row, index) => `
          <tr data-service-row>
            <td data-service-time>${row.time}</td>
            <td data-service-name>${row.service}</td>
            <td>${row.specialist}</td>
            <td><textarea ${index === 0 ? 'data-kmis-field="service-diary"' : ""} placeholder="Короткий результат процедуры"></textarea></td>
            <td><span class="status planned" ${index === 0 ? "data-service-status" : ""}>Запланировано</span></td>
          </tr>
        `
      )
      .join("");
  }

  function completeService(command) {
    clickNav("services");
    const serviceName = ["ЛФК", "Массаж", "Психолог", "Физиотерапия"].find((name) => normalize(command).includes(normalize(name)));
    const rows = [...document.querySelectorAll("[data-service-row]")];
    const row = rows.find((item) => !serviceName || normalize(item.textContent).includes(normalize(serviceName))) || rows[0];
    if (!row) {
      return { ok: false, message: "Не найдена строка услуги." };
    }

    const diary = row.querySelector("textarea");
    const status = row.querySelector(".status, [data-service-status]");
    const result = command.replace(/.*выполнено[,:\s-]*/i, "").trim() || "Процедура выполнена, переносимость удовлетворительная.";
    const timestamp = new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());

    diary.value = `${timestamp}. ${result}`;
    diary.dispatchEvent(new Event("input", { bubbles: true }));
    status.textContent = `Выполнено · ${timestamp}`;
    status.classList.remove("planned");
    status.classList.add("done");
    highlight(row);
    recordExternalAction("Поставлен статус выполнено");
    return { ok: true, message: `Статус выполнено поставлен: ${timestamp}.` };
  }

  function buildEpicrisis() {
    clickNav("epicrisis");
    writeField("course-dynamics", "На фоне курса отмечается лучшая переносимость нагрузки, снижение мышечного напряжения, повышение активности в упражнениях.");
    writeField("final-recommendations", "Продолжить домашний комплекс ЛФК и растяжки, соблюдать ортопедический режим, контроль невролога, повторный курс через 3 месяца.");
    recordExternalAction("Подготовлен выписной эпикриз");
    return { ok: true, message: "Выписной эпикриз подготовлен." };
  }

  function fillEpicrisisFromPreview(command) {
    const preview = command.replace(/^.*?превью\s*:/i, "").trim();
    clickNav("epicrisis");
    const dynamics = [
      "Динамика за курс оценена на основании клинического наблюдения и загруженных врачом материалов.",
      "Отмечается стабилизация переносимости реабилитационной нагрузки, улучшение постурального контроля и снижение выраженности мышечного напряжения при выполнении упражнений.",
      preview.slice(0, 900),
    ].join(" ");
    const recommendations = [
      "Рекомендовано продолжить индивидуальный комплекс ЛФК, ежедневную мягкую растяжку целевых мышечных групп, контроль невролога и повторный курс медицинской реабилитации по плану.",
      "Документ заполнен после подтверждения врача; автоматическое сохранение без участия специалиста не выполнялось.",
    ].join(" ");
    writeField("course-dynamics", dynamics);
    writeField("final-recommendations", recommendations);
    recordExternalAction("Эпикриз заполнен после подтвержденного превью");
    return { ok: true, message: "Эпикриз заполнен по подтвержденному превью врача." };
  }

  async function runCommand(raw) {
    const command = String(raw || "").trim();
    if (!command) return { ok: false, message: "Пустая команда." };
    const text = normalize(command);

    if (text.includes("иванов") || text.includes("садыкова") || text.includes("петров")) selectPatient(command);

    if (text.includes("подтвержденному превью")) return fillEpicrisisFromPreview(command);
    if (text.includes("эпикриз") || text.includes("выпис")) return buildEpicrisis();
    if (text.includes("запиши") && (text.includes("массаж") || text.includes("лфк") || text.includes("процед"))) return scheduleCourseFromCommand(command);
    if (text.includes("добав") && text.includes("пациент")) return addPatientFromExtension(parsePatientCommand(command));
    if (text.includes("зарегистр") && text.includes("пациент")) return addPatientFromExtension(parsePatientCommand(command));
    if ((text.includes("отсутств") || text.includes("замен")) && text.includes("специал")) return replaceAbsentSpecialist(parseAbsentSpecialist(command), "замена по команде внешнего агента");
    if (text.includes("распис")) return generateSchedule();
    if (text.includes("выполн")) return completeService(command);

    if (text.includes("первич") || text.includes("прием") || text.includes("осмотр")) {
      clickNav("primary");
      recordExternalAction("Открыт первичный прием");
      return { ok: true, message: "Первичный прием открыт." };
    }

    if (text.includes("жалоб") || text.includes("анамнез") || text.includes("назнач")) return fillPrimary(command);

    return { ok: false, message: "Сценарий не распознан." };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "AQB_ADD_PATIENT") {
      sendResponse(addPatientFromExtension(message.patient || {}));
      return false;
    }
    if (message?.type !== "AQB_RUN_COMMAND") return false;
    runCommand(message.command)
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  });
})();

