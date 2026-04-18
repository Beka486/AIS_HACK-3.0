const demoDictation =
  "Жалобы: ребенок быстро устает при ходьбе, напряжение в ногах, сон спокойный. Анамнез: диагноз ДЦП, спастическая диплегия, проходит повторный курс реабилитации, после прошлого курса улучшилась опора. Объективный статус: сознание ясное, контакт доступен, мышечный тонус повышен в икроножных мышцах, объем движений умеренно ограничен, ходьба с поддержкой. Неврологический статус: сухожильные рефлексы оживлены, патологических менингеальных знаков нет. Назначения: ЛФК ежедневно, массаж нижних конечностей, психолог, физиотерапия. Рекомендации: домашняя растяжка, контроль невролога, повторный курс через три месяца.";

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const statusEl = document.querySelector("#status");
const commandEl = document.querySelector("#command");
const runBtn = document.querySelector("#run");
const listenBtn = document.querySelector("#listen");
const demoFillBtn = document.querySelector("#demoFill");
const addPatientForm = document.querySelector("#addPatientForm");
const medicalFilesInput = document.querySelector("#medicalFiles");
const templateFilesInput = document.querySelector("#templateFiles");
const smartPreset = document.querySelector("#smartPreset");
const previewEpicrisisBtn = document.querySelector("#previewEpicrisis");
const previewBox = document.querySelector("#previewBox");
const previewText = document.querySelector("#previewText");
const confirmPreviewBtn = document.querySelector("#confirmPreview");
let recognition = null;
let listening = false;
let pendingPreview = "";

function setStatus(message) {
  statusEl.textContent = message;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendCommand(command) {
  const text = String(command || "").trim();
  if (!text) {
    setStatus("Команда пустая.");
    return;
  }

  const tab = await getActiveTab();
  if (!tab?.id) {
    setStatus("Не нашла активную вкладку.");
    return;
  }

  setStatus("Агент выполняет команду во вкладке...");
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "AQB_RUN_COMMAND", command: text });
    setStatus(response?.message || "Команда выполнена.");
  } catch (error) {
    setStatus("Content script не доступен. Откройте http://localhost:4173/mock-damumed/ и обновите страницу.");
  }
}

async function sendPatient(patient) {
  const tab = await getActiveTab();
  if (!tab?.id) {
    setStatus("Не нашла активную вкладку.");
    return;
  }

  setStatus("Добавляю пациента во вкладке КМИС...");
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "AQB_ADD_PATIENT", patient });
    setStatus(response?.message || "Пациент добавлен.");
  } catch (error) {
    setStatus("Content script не доступен. Откройте страницу КМИС и обновите ее.");
  }
}

async function readFiles(input) {
  const files = [...(input.files || [])];
  const chunks = await Promise.all(
    files.map(
      (file) =>
        new Promise((resolve) => {
          if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
            resolve(`[${file.name}] PDF загружен. Для демо учитывается как внешний медицинский документ: анализы/справка/выписка.`);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => resolve(`[${file.name}]\n${String(reader.result).slice(0, 2500)}`);
          reader.onerror = () => resolve(`[${file.name}] файл не прочитан`);
          reader.readAsText(file);
        })
    )
  );
  return chunks.join("\n\n");
}

function presetText(value) {
  if (value === "cp") return "Пресет: ДЦП, спастическая диплегия. Использовать термины: мышечный тонус, объем активных движений, постуральный контроль, переносимость нагрузки.";
  if (value === "speech") return "Пресет: задержка речевого развития. Использовать термины: экспрессивная речь, понимание обращенной речи, артикуляционный праксис, коммуникативная активность.";
  if (value === "trauma") return "Пресет: последствия ЧМТ. Использовать термины: координация, атактический синдром, когнитивная выносливость, нейродинамика.";
  return "Автоподбор пресета по диагнозу пациента и загруженным шаблонам.";
}

async function buildPreview() {
  const medical = await readFiles(medicalFilesInput);
  const templates = await readFiles(templateFilesInput);
  const preset = presetText(smartPreset.value);
  pendingPreview = [
    "Проект выписного эпикриза подготовлен во внешнем расширении.",
    preset,
    "Стиль: профессиональная медицинская терминология, без бытовых формулировок.",
    medical ? `Учтены внешние файлы:\n${medical}` : "Внешние файлы не загружены.",
    templates ? `Учтен пользовательский датасет врача:\n${templates}` : "Пользовательские шаблоны не загружены.",
    "Безопасность: документ не будет сохранен без подтверждения врача.",
  ].join("\n\n");
  previewText.textContent = pendingPreview;
  previewBox.hidden = false;
  setStatus("Превью готово. Проверьте текст и подтвердите заполнение.");
}

async function confirmPreview() {
  if (!pendingPreview) {
    setStatus("Сначала сформируйте превью.");
    return;
  }
  await sendCommand(`Заполни эпикриз по подтвержденному превью: ${pendingPreview}`);
}

function setupRecognition() {
  if (!Recognition) {
    setStatus("Web Speech API недоступен. Используйте текстовую команду.");
    return;
  }

  recognition = new Recognition();
  recognition.lang = "ru-RU";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onstart = () => {
    listening = true;
    listenBtn.textContent = "Слушаю...";
    setStatus("Слушаю врача.");
  };

  recognition.onresult = (event) => {
    const text = [...event.results].map((result) => result[0].transcript).join(" ");
    commandEl.value = text;
    if (event.results[event.results.length - 1].isFinal) sendCommand(text);
  };

  recognition.onerror = () => {
    setStatus("Микрофон не дал результат. Введите команду текстом.");
  };

  recognition.onend = () => {
    listening = false;
    listenBtn.textContent = "Голос";
  };
}

runBtn.addEventListener("click", () => sendCommand(commandEl.value));
listenBtn.addEventListener("click", () => {
  if (!recognition) setupRecognition();
  if (!recognition) return;
  if (listening) recognition.stop();
  else recognition.start();
});

commandEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.ctrlKey) sendCommand(commandEl.value);
});

demoFillBtn.addEventListener("click", () => {
  commandEl.value = demoDictation;
  sendCommand(demoDictation);
});

addPatientForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(addPatientForm);
  sendPatient(Object.fromEntries(form.entries()));
});

previewEpicrisisBtn.addEventListener("click", buildPreview);
confirmPreviewBtn.addEventListener("click", confirmPreview);

document.querySelectorAll("[data-command]").forEach((button) => {
  button.addEventListener("click", () => {
    commandEl.value = button.dataset.command;
    sendCommand(button.dataset.command);
  });
});
