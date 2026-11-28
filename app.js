"use strict";

const DEMO_DATE = new Date(2026, 10, 28);
const FAMILY_VIEWS = [
  { id: "all", label: "Вся семья" },
  { id: "1", label: "Участник 1" },
  { id: "2", label: "Участник 2" },
  { id: "3", label: "Участник 3" },
  { id: "4", label: "Участник 4" }
];
const COORDINATOR_VIEWS = [
  { id: "coordinator-all", label: "Оба графика" },
  { id: "coordinator-1", label: "Павел" },
  { id: "coordinator-2", label: "Катерина" }
];
const HELPER_VIEWS = [{ id: "assistant", label: "Поручения" }];
const ADULT_IDS = ["1", "2"];
const ASSIGNMENTS = [{ sourceEventId: "lesson", title: "Забрать после занятия", place: "Место уточняется" }];
const INITIAL_EVENTS = [
  { id: "work", title: "Рабочая встреча", start: "09:00", end: "10:00", people: ["1"], tone: "1", private: true },
  { id: "personal", title: "Личное дело", start: "11:00", end: "12:00", people: ["2"], tone: "2", private: true },
  { id: "lesson", title: "Занятие", start: "15:00", end: "16:00", people: ["3"], tone: "3" },
  { id: "training", title: "Тренировка", start: "17:00", end: "18:00", people: ["4"], tone: "4" },
  { id: "shared", title: "Общее дело", start: "19:00", end: "20:00", people: ["1", "2", "3", "4"], tone: "shared" }
];

function cloneEvents(source) {
  return source.map((event) => ({ ...event, people: [...event.people] }));
}

let events = cloneEvents(INITIAL_EVENTS).map((event) => ({ ...event, date: "2026-11-28" }));
let selectedDate = new Date(DEMO_DATE);
let selectedRole = "family";
let selectedView = "all";
let editingId = null;
let nextId = 1;
const undoSnapshots = { family: null, coordinator: null, helper: null };

const tabs = document.querySelector("#view-tabs");
const schedule = document.querySelector("#schedule");
const dayTitle = document.querySelector("#day-title");
const scheduleTitle = document.querySelector("#schedule-title");
const eventCount = document.querySelector("#event-count");
const form = document.querySelector("#event-form");
const formError = document.querySelector("#form-error");
const feedback = document.querySelector("#feedback");
const undoButton = document.querySelector("#undo-action");
const actionBar = document.querySelector("#action-bar");
const assistantNotice = document.querySelector("#assistant-notice");
const coordinatorNotice = document.querySelector("#coordinator-notice");
const scheduleKicker = document.querySelector("#schedule-kicker");
const roleButtons = document.querySelectorAll("[data-role]");
const dateFormatter = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });

function makeElement(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function dateKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function closeForm() {
  form.hidden = true;
  editingId = null;
  formError.hidden = true;
  formError.textContent = "";
}

function isAdultOnly(event) {
  return event.people.length > 0 && event.people.every((person) => ADULT_IDS.includes(person));
}

function activeViews() {
  return selectedRole === "coordinator" ? COORDINATOR_VIEWS
    : selectedRole === "helper" ? HELPER_VIEWS : FAMILY_VIEWS;
}

function setRole(role) {
  selectedRole = role;
  selectedView = activeViews()[0].id;
  undoButton.disabled = !undoSnapshots[role];
  feedback.textContent = "";
  closeForm();
  render();
}

function beginEdit(event = null) {
  if (selectedRole === "helper" || (selectedRole === "coordinator" && event && !isAdultOnly(event))) return;
  editingId = event?.id ?? null;
  form.reset();
  formError.hidden = true;
  const personSelect = document.querySelector("#input-person");
  document.querySelector("#person-label").textContent = selectedRole === "coordinator" ? "Календарь" : "Участник";
  personSelect.replaceChildren();
  for (const person of (selectedRole === "coordinator" ? ADULT_IDS : ["1", "2", "3", "4"])) {
    const option = new Option(selectedRole === "coordinator" ? (person === "1" ? "Павел" : "Катерина") : `Участник ${person}`, person);
    personSelect.add(option);
  }
  if (selectedRole === "coordinator") personSelect.add(new Option("Павел и Катерина", "both"));
  document.querySelector("#form-title").textContent = event ? "Изменить событие" : "Новое событие";
  document.querySelector("#input-title").value = event?.title ?? "";
  personSelect.value = event?.people.length === 2 && isAdultOnly(event) ? "both"
    : event?.people[0] ?? (selectedView.endsWith("-2") || selectedView === "2" ? "2" : "1");
  personSelect.disabled = Boolean(event && event.people.length > 1 && selectedRole !== "coordinator");
  document.querySelector("#input-start").value = event?.start ?? "";
  document.querySelector("#input-end").value = event?.end ?? "";
  form.hidden = false;
  document.querySelector("#input-title").focus();
}

function rememberChange() {
  for (const role of Object.keys(undoSnapshots)) undoSnapshots[role] = null;
  undoSnapshots[selectedRole] = cloneEvents(events);
  undoButton.disabled = false;
}

function renderTabs() {
  tabs.replaceChildren();
  for (const view of activeViews()) {
    const tab = makeElement("button", "view-tab", view.label);
    tab.type = "button";
    tab.id = `view-${view.id}`;
    tab.role = "tab";
    tab.setAttribute("aria-controls", "schedule");
    tab.setAttribute("aria-selected", String(selectedView === view.id));
    tab.tabIndex = selectedView === view.id ? 0 : -1;
    tab.addEventListener("click", () => selectView(view.id));
    tabs.append(tab);
  }
}

function selectView(id, focus = false) {
  if (!activeViews().some((view) => view.id === id)) return;
  selectedView = id;
  closeForm();
  feedback.textContent = "";
  render();
  if (focus) document.querySelector(`#view-${id}`).focus();
}

function renderEvent(event) {
  const isCoordinator = selectedRole === "coordinator";
  const editable = !isCoordinator || isAdultOnly(event);
  const item = makeElement("li", "event");
  item.dataset.tone = event.tone;
  item.dataset.eventId = event.id;
  item.append(makeElement("span", "event-start", event.start));
  const body = makeElement("div", "event-body");
  const title = isCoordinator && !editable ? "Занято" : selectedView === "all" && event.private ? "Занят" : event.title;
  body.append(makeElement("p", "event-title", title));
  body.append(makeElement("p", "event-time", `${event.start}–${event.end}`));
  if (isCoordinator) {
    const adults = event.people.filter((person) => ADULT_IDS.includes(person));
    body.append(makeElement("p", "task-place", adults.map((person) => person === "1" ? "Павел" : "Катерина").join(" и ")));
  } else {
    const people = makeElement("div", "participant-list");
    people.setAttribute("aria-label", `Участники: ${event.people.join(", ")}`);
    for (const person of event.people) people.append(makeElement("span", "participant", person));
    body.append(people);
  }
  if (!editable || selectedView === "all" && event.private) {
    item.append(body);
    return item;
  }
  const actions = makeElement("div", "event-actions");
  const edit = makeElement("button", "event-button", "Изменить");
  edit.type = "button";
  edit.setAttribute("aria-label", `Изменить: ${event.title}`);
  edit.addEventListener("click", () => beginEdit(event));
  const cancel = makeElement("button", "event-button", "Отменить событие");
  cancel.type = "button";
  cancel.setAttribute("aria-label", `Отменить событие: ${event.title}`);
  cancel.addEventListener("click", () => {
    if (!events.some((candidate) => candidate.id === event.id) || selectedRole === "coordinator" && !isAdultOnly(event)) return;
    rememberChange();
    events = events.filter((candidate) => candidate.id !== event.id);
    closeForm();
    feedback.textContent = `Событие «${event.title}» отменено. Можно вернуть последнее действие.`;
    render();
  });
  actions.append(edit, cancel);
  body.append(actions);
  item.append(body);
  return item;
}

function renderAssistant() {
  const assignments = ASSIGNMENTS.map((assignment) => ({
    assignment,
    source: events.find((event) => event.id === assignment.sourceEventId && event.date === dateKey(selectedDate))
  })).filter(({ source }) => source);
  eventCount.textContent = `${assignments.length} ${assignments.length === 1 ? "поручение" : "поручения"}`;
  if (assignments.length === 0) {
    const empty = makeElement("div", "empty-state");
    empty.append(makeElement("span", "empty-symbol", "◇"));
    empty.append(makeElement("h4", "", "Поручений на этот день нет"));
    empty.append(makeElement("p", "", "Помощнице видны только назначенные ей поручения. Выберите 28 ноября, чтобы увидеть пример."));
    schedule.replaceChildren(empty);
    return;
  }
  const list = makeElement("ol", "event-list");
  for (const { assignment, source } of assignments) {
    const item = makeElement("li", "event assistant-task");
    item.append(makeElement("span", "event-start", source.end));
    const body = makeElement("div", "event-body");
    body.append(makeElement("p", "event-title", assignment.title));
    body.append(makeElement("p", "event-time", `Ко времени окончания: ${source.end}`));
    body.append(makeElement("p", "task-place", assignment.place));
    item.append(body);
    list.append(item);
  }
  schedule.replaceChildren(list);
}

function render() {
  dayTitle.textContent = dateFormatter.format(selectedDate);
  const view = activeViews().find((candidate) => candidate.id === selectedView);
  scheduleTitle.textContent = view.label;
  for (const button of roleButtons) button.setAttribute("aria-pressed", String(button.dataset.role === selectedRole));
  renderTabs();
  actionBar.hidden = selectedRole === "helper";
  assistantNotice.hidden = selectedRole !== "helper";
  coordinatorNotice.hidden = selectedRole !== "coordinator";
  scheduleKicker.textContent = selectedRole === "helper" ? "Назначено помощнице" : "Расписание";
  if (selectedRole === "helper") {
    renderAssistant();
    return;
  }

  const visible = events
    .filter((event) => {
      if (event.date !== dateKey(selectedDate)) return false;
      if (selectedRole === "coordinator") return selectedView === "coordinator-all"
        ? event.people.some((person) => ADULT_IDS.includes(person))
        : event.people.includes(selectedView.slice(-1));
      return selectedView === "all" || event.people.includes(selectedView);
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  eventCount.textContent = `${visible.length} ${visible.length === 1 ? "событие" : visible.length >= 2 && visible.length <= 4 ? "события" : "событий"}`;

  if (visible.length === 0) {
    const empty = makeElement("div", "empty-state");
    empty.append(makeElement("span", "empty-symbol", "◇"));
    empty.append(makeElement("h4", "", "На этот день событий нет"));
    empty.append(makeElement("p", "", selectedRole === "coordinator" ? "В этих графиках на выбранный день событий нет. Можно добавить вымышленную встречу." : "Можно добавить вымышленное событие на выбранный день или вернуться к примеру 28 ноября."));
    schedule.replaceChildren(empty);
    return;
  }

  const list = makeElement("ol", "event-list");
  for (const event of visible) list.append(renderEvent(event));
  schedule.replaceChildren(list);
}

tabs.addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const views = activeViews();
  const current = views.findIndex((view) => view.id === selectedView);
  const next = event.key === "Home" ? 0
    : event.key === "End" ? views.length - 1
    : (current + (event.key === "ArrowRight" ? 1 : -1) + views.length) % views.length;
  selectView(views[next].id, true);
});

for (const button of roleButtons) button.addEventListener("click", () => setRole(button.dataset.role));

form.addEventListener("submit", (submitEvent) => {
  submitEvent.preventDefault();
  if (form.hidden || selectedRole === "helper") return;
  const title = document.querySelector("#input-title").value.trim();
  const person = document.querySelector("#input-person").value;
  const selectedPeople = person === "both" ? [...ADULT_IDS] : [person];
  const start = document.querySelector("#input-start").value;
  const end = document.querySelector("#input-end").value;
  const current = events.find((event) => event.id === editingId);
  const error = !title || !start || !end ? "Заполните название и оба времени."
    : start >= end ? "Время окончания должно быть позже начала."
    : selectedRole === "coordinator" && (!selectedPeople.every((id) => ADULT_IDS.includes(id)) || current && !isAdultOnly(current)) ? "Константин может менять только графики Павла и Катерины."
    : editingId && !events.some((event) => event.id === editingId) ? "Событие уже отменено. Закройте форму и выберите другое."
    : "";
  if (error) {
    formError.textContent = error;
    formError.hidden = false;
    return;
  }
  const samePeople = current && ((selectedRole !== "coordinator" && current.people.length > 1) || current.people.join(",") === selectedPeople.join(","));
  if (current && current.title === title && current.start === start && current.end === end && samePeople) {
    closeForm();
    feedback.textContent = "Изменений нет: событие уже сохранено.";
    return;
  }
  rememberChange();
  if (current) {
    Object.assign(current, { title, start, end });
    if (selectedRole === "coordinator" || current.people.length === 1) {
      current.people = selectedPeople;
      current.tone = selectedPeople.length === 2 ? "shared" : person;
    }
  } else {
    events.push({ id: `new-${nextId++}`, date: dateKey(selectedDate), title, start, end, people: selectedPeople, tone: selectedPeople.length === 2 ? "shared" : person });
  }
  closeForm();
  feedback.textContent = current ? "Событие изменено в общем и личном видах." : "Событие добавлено в общий и личный виды.";
  render();
});

document.querySelector("#add-event").addEventListener("click", () => beginEdit());
document.querySelector("#close-form").addEventListener("click", closeForm);
undoButton.addEventListener("click", () => {
  if (!undoSnapshots[selectedRole]) return;
  events = undoSnapshots[selectedRole];
  undoSnapshots[selectedRole] = null;
  undoButton.disabled = true;
  closeForm();
  feedback.textContent = "Последнее действие отменено. Исходное состояние возвращено.";
  render();
});

document.querySelector("#previous-day").addEventListener("click", () => {
  selectedDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() - 1);
  closeForm();
  render();
});
document.querySelector("#next-day").addEventListener("click", () => {
  selectedDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + 1);
  closeForm();
  render();
});
document.querySelector("#demo-day").addEventListener("click", () => {
  selectedDate = new Date(DEMO_DATE);
  closeForm();
  render();
});

render();
