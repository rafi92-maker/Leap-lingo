const courses = window.LEAPLINGO_COURSES;
const expectedLessonCounts = [4, 5, 6, 7, 8, 9];
const learningCourses = Array.isArray(courses)
  ? courses.filter((course) => ["a1", "a2", "b1", "b2", "c1", "c2"].includes(course.id))
  : [];

if (!Array.isArray(courses) || courses.length !== 6) {
  throw new Error("LeapLingo lesson data must contain all six CEFR levels.");
}

const courseById = new Map();
const lessonById = new Map();

for (const [courseIndex, course] of courses.entries()) {
  if (course.lessons.length !== expectedLessonCounts[courseIndex]) {
    throw new Error(`${course.level} has an unexpected number of lessons.`);
  }
  courseById.set(course.id, course);

  for (const lesson of course.lessons) {
    if (lessonById.has(lesson.id) || lesson.vocabulary.length !== 10) {
      throw new Error(`Lesson data is invalid for "${lesson.id}".`);
    }
    for (const word of lesson.vocabulary) {
      if (!word.word || !word.arabic || !word.pronunciation || !word.example) {
        throw new Error(`Vocabulary data is incomplete in "${lesson.id}".`);
      }
    }
    lessonById.set(lesson.id, { ...lesson, courseId: course.id });
  }
}

const menuButton = document.querySelector("#menu-toggle");
const mainMenu = document.querySelector("#main-menu");

if (!menuButton || !mainMenu) {
  throw new Error("LeapLingo navigation controls are missing.");
}

function setMenuOpen(isOpen) {
  mainMenu.classList.toggle("open", isOpen);
  menuButton.setAttribute("aria-expanded", String(isOpen));
  menuButton.setAttribute(
    "aria-label",
    isOpen ? "Close navigation menu" : "Open navigation menu",
  );
}

menuButton.addEventListener("click", () => {
  setMenuOpen(menuButton.getAttribute("aria-expanded") !== "true");
});

for (const link of mainMenu.querySelectorAll("a")) {
  link.addEventListener("click", () => setMenuOpen(false));
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setMenuOpen(false);
  }
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 760) {
    setMenuOpen(false);
  }
});

const progressKey = "leaplingo-learning-progress-v1";
const emptyProgress = () => ({
  version: 1,
  xp: 0,
  coins: 0,
  completed: {},
  scores: {},
  badges: {},
  passedLevels: {},
  lastLessonId: null,
});
let progress = emptyProgress();
let storageAvailable = true;
let storageMessage = "";
const speechPreferenceKey = "leaplingo-speech-settings-v1";
const speechRecognitionStartTimeoutMs = 15000;
const speechRecognitionStopTimeoutMs = 5000;
const speechPreferences = {
  voice: "female",
  rate: 1,
};
let speechPreferenceMessage = "";
let englishVoices = [];
let speechQueue = [];
let speechQueueIndex = 0;
let speechSession = 0;
let activeSpeechTarget = null;
let autoExpandedSpeechCard = false;

const speechRates = [0.7, 1, 1.2];

function loadSpeechPreferences() {
  try {
    const saved = window.localStorage.getItem(speechPreferenceKey);
    if (saved === null) {
      return;
    }

    const parsed = JSON.parse(saved);
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      ["male", "female"].includes(parsed.voice) &&
      speechRates.includes(parsed.rate)
    ) {
      speechPreferences.voice = parsed.voice;
      speechPreferences.rate = parsed.rate;
    }
  } catch (error) {
    speechPreferenceMessage =
      "Voice settings could not be loaded. Current settings will work for this visit.";
    console.error("LeapLingo could not load speech preferences.", error);
  }
}

function saveSpeechPreferences() {
  try {
    window.localStorage.setItem(
      speechPreferenceKey,
      JSON.stringify(speechPreferences),
    );
    speechPreferenceMessage = "";
    return true;
  } catch (error) {
    speechPreferenceMessage =
      "Voice settings could not be saved. They will reset when you leave.";
    console.error("LeapLingo could not save speech preferences.", error);
    return false;
  }
}

function speechSynthesisApi() {
  return "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window
    ? window.speechSynthesis
    : null;
}

function getEnglishVoices() {
  const synthesis = speechSynthesisApi();
  if (!synthesis) {
    englishVoices = [];
    return englishVoices;
  }

  englishVoices = synthesis
    .getVoices()
    .filter((voice) => /^en(?:-|$)/i.test(voice.lang || ""));
  return englishVoices;
}

function classifyVoice(voice) {
  const declaredGender = String(voice.gender || "").toLowerCase();
  if (declaredGender === "male" || declaredGender === "female") {
    return declaredGender;
  }

  const name = voice.name.toLowerCase();
  const containsToken = (token) =>
    new RegExp(`(^|[^a-z])${token}([^a-z]|$)`).test(name);
  const femaleNames = [
    "female", "samantha", "victoria", "susan", "zira", "ava", "emily",
    "jenny", "aria", "natasha", "olivia", "sarah", "hazel", "libby",
    "joanna", "fiona", "karen", "allison", "kathy", "moira", "tessa",
  ];
  const maleNames = [
    "male", "david", "mark", "daniel", "james", "alex", "george", "guy",
    "tom", "richard", "arthur", "fred", "lee", "oliver", "aaron", "jorge",
  ];

  if (femaleNames.some(containsToken)) {
    return "female";
  }
  if (maleNames.some(containsToken)) {
    return "male";
  }
  return null;
}

function getEnglishVoice(type = speechPreferences.voice) {
  if (!englishVoices.length) {
    getEnglishVoices();
  }

  return (
    englishVoices.find((voice) => classifyVoice(voice) === type) ||
    englishVoices.find((voice) => voice.default) ||
    englishVoices[0] ||
    null
  );
}

function getVoiceDescription(type) {
  if (!speechSynthesisApi()) {
    return "Not available in this browser";
  }
  const voice = getEnglishVoice(type);
  if (!voice) {
    return "Waiting for English voices";
  }

  const actualType = classifyVoice(voice);
  const fallbackNote =
    actualType && actualType !== type ? " · closest available voice" : "";
  return `${voice.name} (${voice.lang})${fallbackNote}`;
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function loadProgress() {
  try {
    const saved = window.localStorage.getItem(progressKey);
    if (saved === null) {
      return;
    }

    const parsed = JSON.parse(saved);
    if (
      !isRecord(parsed) ||
      parsed.version !== 1 ||
      !Number.isInteger(parsed.xp) ||
      parsed.xp < 0 ||
      (parsed.coins !== undefined &&
        (!Number.isInteger(parsed.coins) || parsed.coins < 0)) ||
      !isRecord(parsed.completed) ||
      !isRecord(parsed.scores) ||
      (parsed.badges !== undefined && !isRecord(parsed.badges)) ||
      (parsed.passedLevels !== undefined && !isRecord(parsed.passedLevels))
    ) {
      throw new Error("The saved progress has an unsupported format.");
    }

    progress.xp = parsed.xp;
    progress.coins = parsed.coins ?? 0;
    if (typeof parsed.lastLessonId === "string" && lessonById.has(parsed.lastLessonId)) {
      progress.lastLessonId = parsed.lastLessonId;
    }
    const knownBadges = new Set([
      "first-leap",
      ...courses.map((course) => `level-${course.id}`),
    ]);
    for (const [badgeId, earned] of Object.entries(parsed.badges || {})) {
      if (knownBadges.has(badgeId) && earned === true) {
        progress.badges[badgeId] = true;
      }
    }
    for (const [lessonId, completed] of Object.entries(parsed.completed)) {
      if (lessonById.has(lessonId) && completed === true) {
        progress.completed[lessonId] = true;
      }
    }
    for (const [lessonId, score] of Object.entries(parsed.scores)) {
      if (
        lessonById.has(lessonId) &&
        isRecord(score) &&
        Number.isInteger(score.best) &&
        Number.isInteger(score.latest) &&
        Number.isInteger(score.attempts) &&
        score.best >= 0 &&
        score.best <= 5 &&
        score.latest >= 0 &&
        score.latest <= 5 &&
        score.attempts > 0
      ) {
        progress.scores[lessonId] = {
          best: score.best,
          latest: score.latest,
          attempts: score.attempts,
        };
      }
    }
    for (const [index, course] of learningCourses.entries()) {
      if (
        parsed.passedLevels?.[course.id] === true &&
        levelIsUnlocked(index) &&
        completedCount(course) === course.lessons.length
      ) {
        progress.passedLevels[course.id] = true;
      }
    }
  } catch (error) {
    storageAvailable = false;
    storageMessage =
      "Saved progress could not be read or stored. Learning still works, but progress will not persist.";
    console.error("LeapLingo could not load saved progress.", error);
  }
}

const lessonDialog = document.querySelector("#lesson-dialog");
const lessonDialogClose = document.querySelector("#lesson-dialog-close");
const lessonBack = document.querySelector("#lesson-back");
const courseListView = document.querySelector("#course-list-view");
const lessonPlayer = document.querySelector("#lesson-player");
const lessonLevel = document.querySelector("#lesson-dialog-level");
const lessonTitle = document.querySelector("#lesson-dialog-title");
const lessonSummary = document.querySelector("#lesson-dialog-summary");
const learningProgressSummary = document.querySelector(
  "#learning-progress-summary",
);
const storageNotice = document.querySelector("#storage-notice");
const lessonList = document.querySelector("#lesson-list");
const lessonContent = document.querySelector("#lesson-content");
const settingsDialog = document.querySelector("#settings-dialog");
const settingsOpen = document.querySelector("#settings-open");
const settingsClose = document.querySelector("#settings-close");
const levelPickerView = document.querySelector("#level-picker-view");
const levelDetailView = document.querySelector("#level-detail-view");
const levelDetailContent = document.querySelector("#level-detail-content");
const levelBackButton = document.querySelector("#level-back");

if (
  !lessonDialog ||
  !lessonDialogClose ||
  !lessonBack ||
  !courseListView ||
  !lessonPlayer ||
  !lessonLevel ||
  !lessonTitle ||
  !lessonSummary ||
  !learningProgressSummary ||
  !storageNotice ||
  !lessonList ||
  !lessonContent ||
  !settingsDialog ||
  !settingsOpen ||
  !settingsClose ||
  !levelPickerView ||
  !levelDetailView ||
  !levelDetailContent ||
  !levelBackButton
) {
  throw new Error("The LeapLingo learning workspace or settings controls are incomplete.");
}

let activeCourse = null;
let activeLesson = null;
let activeTopicButton = null;
let activeRecognition = null;
let activeRecognitionSession = null;
let quizState = null;
let finalTestState = null;
let currentLevelId = "a1";
let activeLessonStepIndex = 0;
let previousPageScrollY = 0;

function showLessonWorkspace() {
  if (!lessonDialog.hidden) return;
  previousPageScrollY = window.scrollY;
  document.body.classList.add("lesson-open");
  lessonDialog.hidden = false;
  window.scrollTo(0, 0);
}

function lessonIsComplete(lessonId) {
  return progress.completed[lessonId] === true;
}

function completedCount(course) {
  return course.lessons.filter((lesson) => lessonIsComplete(lesson.id)).length;
}

function starsForScore(score = 0) {
  if (score >= 5) return 3;
  if (score >= 3) return 2;
  if (score > 0) return 1;
  return 0;
}

function courseStarCount(course) {
  return course.lessons.reduce(
    (total, lesson) => total + starsForScore(progress.scores[lesson.id]?.best),
    0,
  );
}

function earnedBadgeCount() {
  return Object.values(progress.badges).filter(Boolean).length;
}

function levelIsUnlocked(courseIndex) {
  return courseIndex === 0 || progress.passedLevels[learningCourses[courseIndex - 1]?.id] === true;
}

function levelLessonCount(course) {
  return completedCount(course);
}

function nextLessonIndex(course) {
  return course.lessons.findIndex((lesson) => !lessonIsComplete(lesson.id));
}

function levelIsReadyForTest(course) {
  return completedCount(course) === course.lessons.length;
}

function updateLevelPicker() {
  for (const [index, course] of learningCourses.entries()) {
    const card = document.querySelector(`[data-level-card="${course.id}"]`);
    if (!card) continue;

    const unlocked = levelIsUnlocked(index);
    const completed = progress.passedLevels[course.id] === true;
    const current = unlocked && !completed && currentLevelId === course.id;
    const state = completed ? "Completed" : !unlocked ? "Locked" : current ? "Current" : "Available";
    const stateBadge = card.querySelector("[data-level-state]");
    const count = card.querySelector("[data-level-count]");
    const button = card.querySelector("[data-open-level]");
    if (stateBadge) {
      stateBadge.textContent = state;
      stateBadge.className = `badge ${completed ? "success" : current ? "gold" : ""}`;
    }
    if (count) {
      count.textContent = `${levelLessonCount(course)} / ${course.lessons.length} lessons`;
    }
    if (button) {
      button.textContent = !unlocked ? "Locked" : completed ? "Review level" : current ? "Continue" : "Start level";
      button.disabled = !unlocked;
      button.setAttribute("aria-label", `${button.textContent}: ${course.level}`);
    }
    const progressBar = card.querySelector(`[data-course-progress="${course.id}"]`);
    const percent = Math.round((completedCount(course) / course.lessons.length) * 100);
    if (progressBar) {
      progressBar.setAttribute("aria-valuenow", String(percent));
      const fill = progressBar.querySelector(".progress-fill");
      if (fill) fill.style.width = `${percent}%`;
    }
    card.dataset.state = state.toLowerCase();
  }
}

function renderLevelPage(course) {
  const courseIndex = learningCourses.findIndex((item) => item.id === course.id);
  if (courseIndex < 0 || !levelIsUnlocked(courseIndex)) {
    return false;
  }

  currentLevelId = course.id;
  const completed = completedCount(course);
  const percent = Math.round((completed / course.lessons.length) * 100);
  const firstIncomplete = nextLessonIndex(course);
  const lessonMarkup = course.lessons.map((lesson, index) => {
    const isComplete = lessonIsComplete(lesson.id);
    const isAvailable = isComplete || index === firstIncomplete;
    const score = progress.scores[lesson.id];
    return `
      <li class="level-lesson ${isComplete ? "is-complete" : ""} ${!isAvailable ? "is-locked" : ""}">
        <span class="level-lesson-marker" aria-hidden="true">${isComplete ? "✓" : String(index + 1).padStart(2, "0")}</span>
        <div class="level-lesson-info"><strong>${escapeHTML(lesson.title)}</strong><small>${isComplete ? `Quest complete · ${score?.best ?? 0}/5 best` : isAvailable ? "Your next quest · vocabulary and games" : "Complete the previous quest to unlock"}</small></div>
        <button class="btn ${isAvailable ? "btn-secondary" : "btn-locked"} btn-sm" type="button" data-level-lesson="${escapeHTML(lesson.id)}" ${isAvailable ? "" : "disabled"}>${isComplete ? "Replay" : isAvailable ? "Play" : "🔒"}</button>
      </li>`;
  }).join("");
  const testReady = levelIsReadyForTest(course);
  const passed = progress.passedLevels[course.id] === true;
  const testLabel = passed
    ? "Level complete! Retake final test"
    : testReady
      ? "Start the level final test"
      : `Complete all ${course.lessons.length} quests to unlock`;

  levelDetailContent.innerHTML = `
    <header class="level-page-header">
      <div class="level-mascot"><img src="images/leaplingo_mascot.png" alt="LeapLingo frog mascot" width="100" height="100"></div>
      <div class="level-page-intro"><span class="eyebrow">${escapeHTML(course.level)} · Learning world</span><h2>${escapeHTML(course.title)}</h2><p>One small leap at a time! Finish each quest to unlock the next one.</p></div>
      <div class="game-wallet level-wallet" aria-label="Your learning rewards">
        <span class="game-stat"><span aria-hidden="true">⭐</span><strong>${courseStarCount(course)}</strong><small>Stars</small></span>
        <span class="game-stat"><span aria-hidden="true">🪙</span><strong>${progress.coins}</strong><small>Coins</small></span>
        <span class="game-stat"><span aria-hidden="true">✨</span><strong>${progress.xp}</strong><small>XP</small></span>
        <span class="game-stat"><span aria-hidden="true">🏅</span><strong>${earnedBadgeCount()}</strong><small>Badges</small></span>
      </div>
    </header>
    <section class="level-progress-panel" aria-label="${escapeHTML(course.level)} progress">
      <div class="level-progress-heading"><strong>Your journey</strong><span>${completed} of ${course.lessons.length} topics · ${percent}%</span></div>
      <div class="progress" role="progressbar" aria-label="Completed topics" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><div class="progress-fill" style="width:${percent}%"></div></div>
      <p>Explore the vocabulary and games inside each quest. Your progress saves automatically.</p>
    </section>
    <ol class="level-lesson-path" aria-label="${escapeHTML(course.level)} lesson path">${lessonMarkup}</ol>
    <section class="level-final-test">
      <div class="final-test-icon" aria-hidden="true">${passed ? "🏆" : "👑"}</div>
      <div><span class="eyebrow">Level boss battle</span><h3>Final test</h3><p>${passed ? "You passed this level and unlocked the next learning world." : "Pass with 7 out of 10 correct answers to unlock the next level."}</p></div>
      <button class="btn btn-primary" type="button" data-start-final-test="${course.id}" ${testReady ? "" : "disabled"}>${testLabel}</button>
    </section>
    <p class="storage-notice" role="status" aria-live="polite">${escapeHTML(storageMessage)}</p>
  `;
  levelPickerView.hidden = true;
  levelDetailView.hidden = false;
  levelBackButton.focus({ preventScroll: true });
  updateLevelPicker();
  return true;
}

function showLevelPicker() {
  levelDetailView.hidden = true;
  levelPickerView.hidden = false;
  updateLevelPicker();
  document.querySelector("#levels .section-header")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function updateStorageNotice() {
  storageNotice.textContent = storageMessage;
  const lessonNotice = lessonContent.querySelector(".lesson-storage-notice");
  if (lessonNotice) {
    lessonNotice.textContent = storageMessage;
  }
}

function updateProgressBars() {
  for (const course of courses) {
    const bar = document.querySelector(
      `[data-course-progress="${course.id}"]`,
    );
    if (!bar) {
      continue;
    }

    const percent = Math.round(
      (completedCount(course) / course.lessons.length) * 100,
    );
    bar.setAttribute("aria-valuenow", String(percent));
    const fill = bar.querySelector(".progress-fill");
    if (fill) {
      fill.style.width = `${percent}%`;
    }
  }
}

function updateCourseSummary(course) {
  learningProgressSummary.textContent =
    `${completedCount(course)} of ${course.lessons.length} lessons complete · ${courseStarCount(course)} stars · ${progress.xp} XP · ${progress.coins} coins`;
}

function updateLessonGameHud(course) {
  const completed = completedCount(course);
  const percent = Math.round((completed / course.lessons.length) * 100);
  const progressBar = lessonContent.querySelector("#lesson-course-progress");
  const progressFill = lessonContent.querySelector("#lesson-course-progress-fill");
  const xpCount = lessonContent.querySelector("#lesson-xp-count");
  const coinCount = lessonContent.querySelector("#lesson-coin-count");
  const starCount = lessonContent.querySelector("#lesson-star-count");
  const badgeCount = lessonContent.querySelector("#lesson-badge-count");

  if (progressBar) {
    progressBar.setAttribute("aria-valuenow", String(percent));
  }
  if (progressFill) {
    progressFill.style.width = `${percent}%`;
  }
  if (xpCount) xpCount.textContent = String(progress.xp);
  if (coinCount) coinCount.textContent = String(progress.coins);
  if (starCount) {
    starCount.textContent = `${courseStarCount(course)}/${course.lessons.length * 3}`;
  }
  if (badgeCount) badgeCount.textContent = String(earnedBadgeCount());

  const questCount = lessonContent.querySelector("#lesson-course-progress-label");
  if (questCount) {
    questCount.textContent = `${completed} of ${course.lessons.length} topics complete`;
  }
}

function persistProgress() {
  if (!storageAvailable) {
    return false;
  }

  try {
    window.localStorage.setItem(progressKey, JSON.stringify(progress));
    storageMessage = "";
    updateStorageNotice();
    window.dispatchEvent(new Event("leaplingo:daily-progress"));
    return true;
  } catch (error) {
    storageAvailable = false;
    storageMessage =
      "Your browser could not save progress. Your current lesson still works, but progress may be lost.";
    console.error("LeapLingo could not save progress.", error);
    updateStorageNotice();
    return false;
  }
}

function updateProgressUI() {
  updateProgressBars();
  updateLevelPicker();
  if (activeCourse) {
    updateCourseSummary(activeCourse);
    renderCourseLessons(activeCourse);
    if (activeLesson) {
      updateLessonGameHud(activeCourse);
    }
  }

  const statusLine = lessonContent.querySelector(".lesson-status-line");
  if (statusLine && activeLesson) {
    const score = progress.scores[activeLesson.id];
    statusLine.textContent = lessonIsComplete(activeLesson.id)
      ? `Completed · Best quiz score ${score?.best ?? 0}/5 · ${progress.xp} XP total`
      : `Not completed yet · ${progress.xp} XP total`;
  }
  updateStorageNotice();
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function renderCourseLessons(course) {
  lessonList.replaceChildren();
  const firstIncomplete = nextLessonIndex(course);
  for (const lesson of course.lessons) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const title = document.createElement("span");
    const detail = document.createElement("small");
    const score = progress.scores[lesson.id];

    button.type = "button";
    button.className = "lesson-topic-button";
    button.dataset.lessonId = lesson.id;
    title.textContent = lesson.title;
    const index = course.lessons.indexOf(lesson);
    const available = lessonIsComplete(lesson.id) || index === firstIncomplete;
    detail.textContent = lessonIsComplete(lesson.id)
      ? `Completed · Best ${score?.best ?? 0}/5`
      : available
        ? "Your next quest"
        : "Complete the previous quest to unlock";
    button.disabled = !available;
    button.classList.toggle("is-locked", !available);
    button.append(title, detail);
    button.addEventListener("click", () => {
      activeTopicButton = button;
      openLesson(lesson);
    });
    item.append(button);
    lessonList.append(item);
  }
}

function openCourse(courseId) {
  const course = courseById.get(courseId);
  if (!course) {
    throw new Error(`No learning level found for "${courseId}".`);
  }
  const courseIndex = learningCourses.findIndex((item) => item.id === course.id);
  if (courseIndex < 0 || !levelIsUnlocked(courseIndex)) {
    return;
  }

  activeCourse = course;
  activeLesson = null;
  courseListView.hidden = false;
  lessonPlayer.hidden = true;
  lessonBack.hidden = true;
  lessonDialog.setAttribute("aria-label", `${course.level} lessons`);
  lessonLevel.textContent = course.level;
  lessonTitle.textContent = course.title;
  lessonSummary.textContent =
    `Choose a topic to begin. Each lesson includes vocabulary, explanation, practice, speaking, and a five-question quiz.`;
  updateCourseSummary(course);
  renderCourseLessons(course);
  updateStorageNotice();
  showLessonWorkspace();
}

for (const button of document.querySelectorAll("[data-course]")) {
  button.addEventListener("click", () => openCourse(button.dataset.course));
}

document.querySelector("#levels").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  if (button.matches("[data-open-level]")) {
    const course = courseById.get(button.dataset.openLevel);
    if (course) renderLevelPage(course);
  } else if (button.matches("[data-level-lesson]")) {
    const lesson = lessonById.get(button.dataset.levelLesson);
    const course = lesson && courseById.get(lesson.courseId);
    const courseIndex = learningCourses.findIndex((item) => item.id === course?.id);
    if (!lesson || !course || courseIndex < 0 || !levelIsUnlocked(courseIndex)) return;
    const lessonIndex = course.lessons.findIndex((item) => item.id === lesson.id);
    const available = lessonIsComplete(lesson.id) || lessonIndex === nextLessonIndex(course);
    if (!available) return;

    activeCourse = course;
    activeLesson = null;
    courseListView.hidden = true;
    lessonPlayer.hidden = false;
    lessonBack.hidden = true;
    lessonDialog.setAttribute("aria-label", `${course.level}: ${lesson.title}`);
    updateStorageNotice();
    showLessonWorkspace();
    openLesson(lesson, false);
  } else if (button.matches("[data-start-final-test]")) {
    const course = courseById.get(button.dataset.startFinalTest);
    if (course && levelIsReadyForTest(course)) startLevelFinalTest(course);
  } else if (button.matches("[data-final-answer]")) {
    answerFinalTest(button);
  } else if (button.matches("[data-final-next]")) {
    finalTestState.index += 1;
    finalTestState.answered = false;
    if (finalTestState.index === finalTestState.questions.length) {
      finishLevelFinalTest();
    } else {
      renderFinalTestQuestion();
    }
  } else if (button.matches("[data-retry-final-test]")) {
    const course = courseById.get(button.dataset.retryFinalTest);
    if (course) startLevelFinalTest(course);
  }
});

levelBackButton.addEventListener("click", showLevelPicker);

document.querySelector("[data-continue-learning]")?.addEventListener("click", (event) => {
  const button = event.currentTarget;
  const lesson = lessonById.get(button.dataset.lastLessonId)
    || lessonById.get(courseById.get("a1")?.lessons[0]?.id);
  if (!lesson) return;
  const course = courseById.get(lesson.courseId);
  const courseIndex = learningCourses.findIndex((item) => item.id === course?.id);
  if (!course || courseIndex < 0 || !levelIsUnlocked(courseIndex)) return;

  event.preventDefault();
  activeCourse = course;
  activeLesson = null;
  courseListView.hidden = true;
  lessonPlayer.hidden = false;
  lessonBack.hidden = true;
  lessonDialog.setAttribute("aria-label", `${course.level}: ${lesson.title}`);
  updateStorageNotice();
  showLessonWorkspace();
  openLesson(lesson, false);
});

function normalizeAnswer(value) {
  return String(value)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function makeOptionIndices(correctIndex, seed) {
  const offsets = [0, 2, 4, 6];
  const shift = seed % offsets.length;
  return offsets
    .slice(shift)
    .concat(offsets.slice(0, shift))
    .map((offset) => (correctIndex + offset) % 10);
}

function makeFillPrompt(lesson) {
  const target = lesson.vocabulary[6];
  const escapedWord = target.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const prompt = target.example.replace(
    new RegExp(escapedWord, "i"),
    "_____",
  );
  return { target, prompt };
}

function lessonPlaybackMarkup() {
  return `
    <details class="lesson-audio">
      <summary id="lesson-audio-title"><span aria-hidden="true">🎧</span> Lesson audio <small>Playback and voice controls</small></summary>
      <p>Lesson audio uses your global voice and speed settings.</p>
      <div class="speech-playback" role="group" aria-label="Lesson audio playback">
        <button class="lesson-action" type="button" data-action="play-lesson">Play lesson</button>
        <button class="lesson-action" type="button" data-action="pause-speech">Pause</button>
        <button class="lesson-action" type="button" data-action="resume-speech">Resume</button>
        <button class="lesson-action" type="button" data-action="stop-speech">Stop</button>
        <button class="lesson-action" type="button" data-action="open-global-settings">Voice and speed settings</button>
      </div>
      <p class="lesson-feedback speech-status" data-feedback="speech-status" aria-live="polite">${escapeHTML(speechPreferenceMessage || "Playback uses your global voice and speed settings.")}</p>
    </details>
  `;
}

function renderLesson(lesson) {
  const vocabularyMarkup = lesson.vocabulary.map((word, index) => `
    <details class="vocabulary-card flashcard" data-speech-highlight="vocabulary-${index}">
      <summary class="flashcard-front">
        <span class="flashcard-number">${String(index + 1).padStart(2, "0")}</span>
        <span class="flashcard-word">${escapeHTML(word.word)}</span>
        <span class="flashcard-hint" aria-hidden="true">Flip to learn ✨</span>
      </summary>
      <div class="flashcard-back">
        <p class="lesson-arabic flashcard-meaning" lang="ar" dir="rtl">${escapeHTML(word.arabic)}</p>
        <p class="pronunciation">Say it: ${escapeHTML(word.pronunciation)}</p>
        <p class="flashcard-example"><strong>Try it:</strong> ${escapeHTML(word.example)}</p>
        <button class="lesson-action" type="button" data-action="speak" data-text="${escapeHTML(`${word.word}. ${word.example}`)}" aria-label="Listen to ${escapeHTML(word.word)} and its example">Listen</button>
      </div>
    </details>
  `).join("");

  const matchingWords = lesson.vocabulary.slice(0, 4);
  const matchingOptions = matchingWords
    .map((word, index) => ({ word, index }))
    .reverse();
  const matchingMarkup = matchingWords.map((word, index) => `
    <label class="matching-row">
      <span>${escapeHTML(word.word)}</span>
      <select data-match-index="${index}" aria-label="Arabic translation for ${escapeHTML(word.word)}">
        <option value="">Choose a translation</option>
        ${matchingOptions.map(({ word: optionWord, index: optionIndex }) => `
          <option value="${optionIndex}">${escapeHTML(optionWord.arabic)}</option>
        `).join("")}
      </select>
    </label>
  `).join("");

  const mcqIndex = 4;
  const practiceOptions = makeOptionIndices(mcqIndex, 2);
  const practiceMarkup = practiceOptions.map((index) => `
    <button class="lesson-option" type="button" data-action="select-practice-choice" data-option-index="${index}" aria-pressed="false">${escapeHTML(lesson.vocabulary[index].word)}</button>
  `).join("");

  const fill = makeFillPrompt(lesson);
  const sentenceTokens = lesson.model.split(/\s+/);
  const shuffledTokens = sentenceTokens.map((_, index) => index).reverse();
  const sentenceTiles = shuffledTokens.map((index) => `
    <button class="builder-token" type="button" data-action="builder-token" data-token-index="${index}">${escapeHTML(sentenceTokens[index])}</button>
  `).join("");

  lessonContent.innerHTML = `
    <article class="lesson-content">
      <header class="lesson-content-header">
        <div class="lesson-game-topline">
          <div class="lesson-study-buddy">
            <div class="lesson-mascot-frame">
              <img src="images/leaplingo_mascot.png" alt="" width="68" height="68">
            </div>
            <div>
              <span class="eyebrow">Learning quest</span>
              <p class="buddy-message">One small leap at a time!</p>
            </div>
          </div>
          <div class="lesson-heading">
            <span class="eyebrow">${escapeHTML(activeCourse.level)} · Your next quest</span>
            <h2 id="lesson-title" tabindex="-1">${escapeHTML(lesson.title)}</h2>
          </div>
          <div class="game-wallet" aria-label="Your learning rewards">
            <span class="game-stat"><span aria-hidden="true">⭐</span><strong id="lesson-star-count">0/0</strong><small>Stars</small></span>
            <span class="game-stat"><span aria-hidden="true">🪙</span><strong id="lesson-coin-count">0</strong><small>Coins</small></span>
            <span class="game-stat"><span aria-hidden="true">✨</span><strong id="lesson-xp-count">0</strong><small>XP</small></span>
            <span class="game-stat"><span aria-hidden="true">🏅</span><strong id="lesson-badge-count">0</strong><small>Badges</small></span>
          </div>
        </div>
        <div class="quest-progress">
          <div class="quest-progress-label">
            <span class="quest-level">${escapeHTML(activeCourse.level)}</span>
            <span class="quest-progress-meta">
              <span id="lesson-course-progress-label"></span>
              <span class="lesson-status-line"></span>
            </span>
          </div>
          <div class="quest-progress-track" id="lesson-course-progress" role="progressbar" aria-label="Level lesson progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <span class="quest-progress-fill" id="lesson-course-progress-fill"></span>
          </div>
        </div>
        <p class="lesson-storage-notice storage-notice" role="status" aria-live="polite"></p>
      </header>

      ${lessonPlaybackMarkup()}

      <nav class="lesson-step-nav" aria-label="Lesson activities">
        <button class="lesson-step-button" type="button" data-action="previous-lesson-step" aria-label="Previous activity">← Previous</button>
        <span class="lesson-step-label" id="lesson-step-label" aria-live="polite"></span>
        <button class="lesson-step-button lesson-step-next" type="button" data-action="next-lesson-step" aria-label="Next activity">Next →</button>
      </nav>

      <section class="lesson-section" data-lesson-step data-step-label="Boss quiz" aria-labelledby="lesson-quiz-heading">
        <h3 id="lesson-quiz-heading" tabindex="-1"><span class="quest-icon" aria-hidden="true">🏆</span> Boss quiz</h3>
        <p>Answer five questions. Get at least 3 right to complete your quest and collect rewards.</p>
        <div class="quiz-panel" id="quiz-panel" aria-live="polite"></div>
      </section>

      <section class="lesson-section" data-lesson-step data-step-label="Vocabulary" aria-labelledby="lesson-vocabulary-heading" hidden>
        <h3 id="lesson-vocabulary-heading" tabindex="-1"><span class="quest-icon" aria-hidden="true">🃏</span> Flip &amp; learn</h3>
        <p>Tap a card to reveal its Arabic meaning, pronunciation, and example. Flip as many times as you like.</p>
        <div class="vocabulary-grid">${vocabularyMarkup}</div>
      </section>

      <section class="lesson-section" data-lesson-step data-step-label="Quick lesson" data-speech-highlight="explanation" aria-labelledby="lesson-explanation-heading" hidden>
        <h3 id="lesson-explanation-heading" tabindex="-1"><span class="quest-icon" aria-hidden="true">💡</span> Quick lesson</h3>
        <p>${escapeHTML(lesson.explanation)}</p>
        <p class="lesson-arabic" lang="ar" dir="rtl">${escapeHTML(lesson.arabicExplanation)}</p>
        <p><strong>Example:</strong> ${escapeHTML(lesson.model)}</p>
        <button class="lesson-action" type="button" data-action="speak" data-text="${escapeHTML(lesson.explanation)}">Listen to explanation</button>
      </section>

      <section class="lesson-section" data-lesson-step data-step-label="Word match" aria-labelledby="lesson-matching-heading" hidden>
        <h3 id="lesson-matching-heading" tabindex="-1"><span class="quest-icon" aria-hidden="true">🧩</span> Match the words</h3>
        <article class="practice-card" data-matching>
          <p>Choose the Arabic meaning for each English word.</p>
          <div class="matching-list">${matchingMarkup}</div>
          <button class="lesson-action" type="button" data-action="check-matching">Check matches</button>
          <p class="lesson-feedback" data-feedback="matching" aria-live="polite"></p>
        </article>
      </section>

      <section class="lesson-section" data-lesson-step data-step-label="Pick a word" aria-labelledby="lesson-mcq-heading" hidden>
        <h3 id="lesson-mcq-heading" tabindex="-1"><span class="quest-icon" aria-hidden="true">🎮</span> Pick the word</h3>
        <article class="practice-card" data-practice-mcq data-correct-index="${mcqIndex}">
          <p>Which English word means <span lang="ar" dir="rtl">${escapeHTML(lesson.vocabulary[mcqIndex].arabic)}</span>?</p>
          <div class="lesson-options">${practiceMarkup}</div>
          <button class="lesson-action" type="button" data-action="check-practice-mcq">Check answer</button>
          <p class="lesson-feedback" data-feedback="mcq" aria-live="polite"></p>
        </article>
      </section>

      <section class="lesson-section" data-lesson-step data-step-label="Fill the gap" aria-labelledby="lesson-fill-heading" hidden>
        <h3 id="lesson-fill-heading" tabindex="-1"><span class="quest-icon" aria-hidden="true">✏️</span> Fill the gap</h3>
        <article class="practice-card" data-fill-answer="${escapeHTML(fill.target.word)}">
          <p>${escapeHTML(fill.prompt)}</p>
          <input class="lesson-input" type="text" data-fill-input aria-label="Missing English word" autocomplete="off">
          <button class="lesson-action" type="button" data-action="check-fill">Check answer</button>
          <p class="lesson-feedback" data-feedback="fill" aria-live="polite"></p>
        </article>
      </section>

      <section class="lesson-section" data-lesson-step data-step-label="Build a sentence" aria-labelledby="lesson-builder-heading" hidden>
        <h3 id="lesson-builder-heading" tabindex="-1"><span class="quest-icon" aria-hidden="true">🧱</span> Build a sentence</h3>
        <article class="practice-card" data-sentence="${escapeHTML(lesson.model)}">
          <p>Select the words in the correct order.</p>
          <div class="sentence-output" data-sentence-output aria-live="polite"></div>
          <div class="sentence-tiles">${sentenceTiles}</div>
          <button class="lesson-action" type="button" data-action="check-builder">Check sentence</button>
          <button class="lesson-action" type="button" data-action="reset-builder">Start again</button>
          <p class="lesson-feedback" data-feedback="builder" aria-live="polite"></p>
        </article>
      </section>

      <section class="lesson-section" data-lesson-step data-step-label="Listen &amp; speak" aria-labelledby="lesson-speaking-heading" hidden>
        <h3 id="lesson-speaking-heading" tabindex="-1"><span class="quest-icon" aria-hidden="true">🎧</span> Listen &amp; speak</h3>
        <p>Listen to the sentence, then say it aloud. Click Stop Recording when you are done. If speech recognition is unavailable or microphone access is denied, type your answer and check it.</p>
        <p class="speaking-model" data-speech-highlight="model-sentence">${escapeHTML(lesson.model)}</p>
        <div class="speech-transcript" data-speech-transcript role="status" aria-live="polite">Your recognized words will appear here.</div>
        <div class="speaking-controls">
          <button class="lesson-action" type="button" data-action="speak" data-speech-target="model-sentence" data-text="${escapeHTML(lesson.model)}">Listen</button>
          <button class="lesson-action" type="button" data-action="start-speaking" aria-label="Speak the example sentence into your microphone">Speak with microphone</button>
          <button class="lesson-action" type="button" data-action="stop-speaking" disabled>Stop Recording</button>
          <button class="lesson-action" type="button" data-action="retry-speaking">Retry</button>
          <input class="lesson-input" type="text" data-speaking-input aria-label="Type the sentence you practiced" placeholder="Type the sentence you said">
          <button class="lesson-action" type="button" data-action="check-speaking">Check speaking</button>
        </div>
        <p class="lesson-feedback" data-feedback="speaking" aria-live="polite"></p>
        <p class="lesson-feedback" data-feedback="listening" aria-live="polite"></p>
      </section>
    </article>
  `;

  activeLesson = lesson;
  activeLessonStepIndex = 0;
  updateLessonStep(0, false);
  quizState = {
    questions: [0, 2, 4, 6, 8].map((vocabularyIndex, index) => ({
      vocabularyIndex,
      options: makeOptionIndices(vocabularyIndex, index),
    })),
    index: 0,
    score: 0,
    answered: false,
  };
  updateProgressUI();
  renderQuizQuestion();
}

function updateLessonStep(index, focusHeading = true) {
  const steps = [...lessonContent.querySelectorAll("[data-lesson-step]")];
  if (!steps.length) return;

  const nextStepIndex = Math.max(0, Math.min(index, steps.length - 1));
  if (
    nextStepIndex !== activeLessonStepIndex &&
    steps[activeLessonStepIndex]?.dataset.stepLabel === "Listen & speak"
  ) {
    stopActiveRecognition();
  }
  activeLessonStepIndex = nextStepIndex;
  steps.forEach((step, stepIndex) => {
    step.hidden = stepIndex !== activeLessonStepIndex;
  });
  const currentStep = steps[activeLessonStepIndex];
  const label = lessonContent.querySelector("#lesson-step-label");
  if (label) {
    label.textContent = `Activity ${activeLessonStepIndex + 1} of ${steps.length} · ${currentStep.dataset.stepLabel}`;
  }
  updateLessonStepNavigation(steps);
  if (focusHeading) {
    window.scrollTo(0, 0);
    currentStep.querySelector("h3")?.focus({ preventScroll: true });
  }
}

function updateLessonStepNavigation(
  steps = [...lessonContent.querySelectorAll("[data-lesson-step]")],
) {
  if (!steps.length) return;
  const previous = lessonContent.querySelector('[data-action="previous-lesson-step"]');
  const next = lessonContent.querySelector('[data-action="next-lesson-step"]');
  const currentStep = steps[activeLessonStepIndex];
  const atLastStep = activeLessonStepIndex === steps.length - 1;
  const speakingFeedback = lessonContent.querySelector('[data-feedback="speaking"]');
  const canFinishLesson =
    atLastStep &&
    currentStep?.dataset.stepLabel === "Listen & speak" &&
    speakingFeedback?.classList.contains("is-correct");

  if (previous) previous.disabled = activeLessonStepIndex === 0;
  if (next) {
    next.disabled = atLastStep && !canFinishLesson;
    next.textContent = canFinishLesson ? "Finish lesson →" : "Next →";
    next.setAttribute(
      "aria-label",
      canFinishLesson ? "Finish lesson and return to lessons" : "Next activity",
    );
  }
}

function openLesson(lesson, showTopicBack = true) {
  cancelSpeechPlayback();
  if (progress.lastLessonId !== lesson.id) {
    progress.lastLessonId = lesson.id;
    persistProgress();
  }
  courseListView.hidden = true;
  lessonPlayer.hidden = false;
  lessonBack.hidden = !showTopicBack;
  lessonDialog.setAttribute("aria-label", `${activeCourse.level}: ${lesson.title}`);
  renderLesson(lesson);
  window.scrollTo(0, 0);
  lessonContent.querySelector("#lesson-title").focus({ preventScroll: true });
}

function showCourseTopics() {
  cancelSpeechPlayback();
  stopActiveRecognition();
  lessonPlayer.hidden = true;
  courseListView.hidden = false;
  lessonBack.hidden = true;
  lessonDialog.setAttribute("aria-label", `${activeCourse.level} lessons`);
  renderCourseLessons(activeCourse);
  updateCourseSummary(activeCourse);
  updateStorageNotice();
  window.scrollTo(0, 0);
  const topicButton = activeTopicButton
    ? lessonList.querySelector(`[data-lesson-id="${activeTopicButton.dataset.lessonId}"]`)
    : null;
  topicButton?.focus();
}

function closeLessonDialog() {
  if (lessonDialog.hidden) return;
  lessonDialog.hidden = true;
  document.body.classList.remove("lesson-open");
  cancelSpeechPlayback();
  stopActiveRecognition();
  lessonPlayer.hidden = true;
  courseListView.hidden = false;
  lessonBack.hidden = true;
  activeLesson = null;
  activeCourse = null;
  activeTopicButton = null;
  const currentCourse = courseById.get(currentLevelId);
  if (currentCourse && !levelDetailView.hidden) {
    renderLevelPage(currentCourse);
  }
  window.scrollTo(0, previousPageScrollY);
}

lessonBack.addEventListener("click", showCourseTopics);
lessonDialogClose.addEventListener("click", closeLessonDialog);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !settingsDialog.open && !lessonDialog.hidden) {
    closeLessonDialog();
  }
});

function setFeedback(element, message, isCorrect) {
  element.textContent = message;
  element.classList.toggle("is-correct", Boolean(message) && isCorrect);
  element.classList.toggle("is-incorrect", Boolean(message) && !isCorrect);
}

function setPracticeCardState(card, isCorrect) {
  card.classList.toggle("is-correct", isCorrect);
  card.classList.toggle("is-incorrect", !isCorrect);
}

function clearPracticeCardState(card, feedbackSelector) {
  card.classList.remove("is-correct", "is-incorrect");
  const feedback = card.querySelector(feedbackSelector);
  if (feedback) {
    setFeedback(feedback, "", false);
  }
}

function checkMatching() {
  const selects = [...lessonContent.querySelectorAll("[data-match-index]")];
  let correct = 0;
  for (const select of selects) {
    const isCorrect =
      select.value !== "" &&
      Number(select.value) === Number(select.dataset.matchIndex);
    select.parentElement.classList.toggle("match-correct", isCorrect);
    select.parentElement.classList.toggle(
      "match-incorrect",
      select.value !== "" && !isCorrect,
    );
    if (isCorrect) {
      correct += 1;
    }
  }

  const answers = activeLesson.vocabulary
    .slice(0, 4)
    .map((word) => `${word.word} → ${word.arabic}`)
    .join(" · ");
  const feedback = lessonContent.querySelector('[data-feedback="matching"]');
  const message =
    correct === 4
      ? "Brilliant matching! You got every pair."
      : correct
        ? `Nice work — ${correct} of 4 are right. Correct pairs: ${answers}`
        : `Good try! Check these pairs, then give it another go: ${answers}`;
  setFeedback(feedback, message, correct >= 3);
}

function checkPracticeChoice() {
  const card = lessonContent.querySelector("[data-practice-mcq]");
  const feedback = card.querySelector('[data-feedback="mcq"]');
  if (card.dataset.selectedIndex === undefined) {
    setFeedback(feedback, "Choose an answer first.", false);
    return;
  }
  const correctIndex = Number(card.dataset.correctIndex);
  const isCorrect = Number(card.dataset.selectedIndex) === correctIndex;
  const correctWord = activeLesson.vocabulary[correctIndex];
  for (const option of card.querySelectorAll("[data-action='select-practice-choice']")) {
    option.classList.remove("is-correct-option", "is-wrong-option");
    const optionIndex = Number(option.dataset.optionIndex);
    if (optionIndex === correctIndex) {
      option.classList.add("is-correct-option");
    } else if (optionIndex === Number(card.dataset.selectedIndex)) {
      option.classList.add("is-wrong-option");
    }
  }
  setPracticeCardState(card, isCorrect);
  setFeedback(
    feedback,
    isCorrect
      ? `Lovely choice! ${correctWord.word} means ${correctWord.arabic}.`
      : `Good try! The answer is ${correctWord.word} (${correctWord.arabic}).`,
    isCorrect,
  );
}

function checkFillAnswer() {
  const card = lessonContent.querySelector("[data-fill-answer]");
  const answer = card.dataset.fillAnswer;
  const input = card.querySelector("[data-fill-input]");
  const isCorrect = normalizeAnswer(input.value) === normalizeAnswer(answer);
  const feedback = card.querySelector('[data-feedback="fill"]');
  setPracticeCardState(card, isCorrect);
  setFeedback(
    feedback,
    isCorrect
      ? "You got it! Say the full sentence out loud."
      : `Keep going! The word is "${answer}". Try the whole sentence again.`,
    isCorrect,
  );
}

function builderWords(output) {
  const indexes = JSON.parse(output.dataset.tokenIndexes || "[]");
  const tokens = activeLesson.model.split(/\s+/);
  return indexes.map((index) => tokens[index]);
}

function checkSentenceBuilder() {
  const output = lessonContent.querySelector("[data-sentence-output]");
  const builtSentence = builderWords(output).join(" ");
  const isCorrect = normalizeAnswer(builtSentence) === normalizeAnswer(activeLesson.model);
  const card = output.closest(".practice-card");
  setPracticeCardState(card, isCorrect);
  setFeedback(
    lessonContent.querySelector('[data-feedback="builder"]'),
    isCorrect
      ? "Sentence complete! You built it perfectly."
      : "Almost there! Move the tiles into the right order and try again.",
    isCorrect,
  );
}

function speak(
  text,
  status,
  target = null,
  voiceType = speechPreferences.voice,
  onStateChange = null,
) {
  const synthesis = speechSynthesisApi();
  if (!synthesis) {
    status.textContent = "Text-to-speech is not available in this browser.";
    onStateChange?.("unavailable");
    return;
  }

  cancelSpeechPlayback();
  const session = speechSession;
  const utterance = makeSpeechUtterance(text, target, voiceType);
  utterance.onstart = () => {
    if (session !== speechSession) return;
    setSpeechHighlight(target);
    status.textContent = `Playing with ${getVoiceDescription(voiceType)} at ${speechPreferences.rate.toFixed(1)}× speed.`;
    onStateChange?.("start");
  };
  utterance.onend = () => {
    if (session !== speechSession) return;
    clearSpeechHighlight();
    status.textContent = "Listen again or try saying the sentence aloud.";
    onStateChange?.("end");
  };
  utterance.onerror = (event) => {
    if (session !== speechSession || event.error === "canceled") return;
    clearSpeechHighlight();
    status.textContent = "The audio could not be played. Try another browser voice.";
    onStateChange?.("error", event);
    console.error("LeapLingo speech playback failed.", event.error);
  };
  status.textContent = "Preparing English audio…";
  synthesis.speak(utterance);
  return utterance;
}

function makeSpeechUtterance(text, target, voiceType = speechPreferences.voice) {
  const utterance = new window.SpeechSynthesisUtterance(text);
  const voice = getEnglishVoice(voiceType);
  utterance.lang = voice?.lang || "en-US";
  if (voice) {
    utterance.voice = voice;
  }
  utterance.rate = speechPreferences.rate;
  utterance.onstart = () => setSpeechHighlight(target);
  utterance.onend = clearSpeechHighlight;
  return utterance;
}

function setSpeechHighlight(target, revealFlashcard = false) {
  clearSpeechHighlight();
  if (target?.isConnected) {
    if (
      revealFlashcard &&
      target.matches?.("details.flashcard") &&
      !target.open
    ) {
      target.open = true;
      autoExpandedSpeechCard = true;
    }
    target.classList.add("is-speaking");
    activeSpeechTarget = target;
  }
}

function clearSpeechHighlight() {
  activeSpeechTarget?.classList.remove("is-speaking");
  if (
    autoExpandedSpeechCard &&
    activeSpeechTarget?.matches?.("details.flashcard")
  ) {
    activeSpeechTarget.open = false;
  }
  activeSpeechTarget = null;
  autoExpandedSpeechCard = false;
}

function cancelSpeechPlayback() {
  speechSession += 1;
  speechQueue = [];
  speechQueueIndex = 0;
  const synthesis = speechSynthesisApi();
  synthesis?.cancel();
  clearSpeechHighlight();
}

window.LEAPLINGO_SPEECH = Object.freeze({
  speak(text, status, onStateChange) {
    return speak(text, status, null, speechPreferences.voice, onStateChange);
  },
  cancel: cancelSpeechPlayback,
});

function updateSpeechStatus(message) {
  const settingsStatus = settingsDialog.querySelector("#speech-settings-status");
  const lessonStatus = lessonContent.querySelector('[data-feedback="speech-status"]');
  if (settingsStatus) {
    settingsStatus.textContent = message;
  }
  if (lessonStatus) {
    lessonStatus.textContent = message;
  }
}

function renderSpeechPreferences() {
  for (const button of settingsDialog.querySelectorAll("[data-voice-type]")) {
    if (button.dataset.action === "select-speech-voice") {
      button.setAttribute("aria-pressed", String(button.dataset.voiceType === speechPreferences.voice));
    }
  }
  for (const description of settingsDialog.querySelectorAll("[data-voice-description]")) {
    description.textContent = getVoiceDescription(description.dataset.voiceDescription);
  }
  for (const button of settingsDialog.querySelectorAll("[data-speed]")) {
    button.setAttribute(
      "aria-pressed",
      String(Number(button.dataset.speed) === speechPreferences.rate),
    );
  }

  const status = settingsDialog.querySelector("#speech-settings-status");
  if (status && !speechPreferenceMessage) {
    status.textContent = !speechSynthesisApi()
      ? "Speech playback is not available in this browser. Your preferences can still be saved."
      : englishVoices.length
        ? "Voice and speed apply to all lesson audio."
        : "Waiting for English voices. The browser default will be used if none are available.";
  }
}

function selectSpeechVoice(type) {
  if (!["male", "female"].includes(type)) {
    throw new Error(`Unsupported voice selection: ${type}`);
  }
  speechPreferences.voice = type;
  saveSpeechPreferences();
  cancelSpeechPlayback();
  renderSpeechPreferences();
  updateSpeechStatus(
    speechPreferenceMessage ||
      `Selected ${type} voice: ${getVoiceDescription(type)}. Preview it or play the lesson.`,
  );
}

function selectSpeechSpeed(rate) {
  if (!speechRates.includes(rate)) {
    throw new Error(`Unsupported speech speed: ${rate}`);
  }
  speechPreferences.rate = rate;
  saveSpeechPreferences();
  cancelSpeechPlayback();
  renderSpeechPreferences();
  updateSpeechStatus(
    speechPreferenceMessage ||
      `Speed set to ${rate.toFixed(1)}×. Press Play or Listen to hear it.`,
  );
}

function previewSpeechVoice(type) {
  const status = settingsDialog.querySelector("#speech-settings-status");
  const voice = getEnglishVoice(type);
  if (!voice) {
    status.textContent =
      "No English voices are available yet. This browser may load voices shortly.";
    return;
  }
  speak(
    type === "female"
      ? "Hello! This is a preview of the female English voice."
      : "Hello! This is a preview of the male English voice.",
    status,
    null,
    type,
  );
}

function openSpeechSettings() {
  setMenuOpen(false);
  renderSpeechPreferences();
  settingsDialog.showModal();
}

function closeSpeechSettings() {
  if (settingsDialog.open) {
    settingsDialog.close();
  }
}

settingsOpen.addEventListener("click", openSpeechSettings);
settingsClose.addEventListener("click", closeSpeechSettings);
settingsDialog.addEventListener("click", (event) => {
  if (event.target === settingsDialog) {
    closeSpeechSettings();
  }
});
settingsDialog.addEventListener("close", cancelSpeechPlayback);
settingsDialog.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || !settingsDialog.contains(button)) {
    return;
  }

  if (button.dataset.action === "select-speech-voice") {
    selectSpeechVoice(button.dataset.voiceType);
  } else if (button.dataset.action === "preview-speech-voice") {
    previewSpeechVoice(button.dataset.voiceType);
  } else if (button.dataset.action === "select-speech-speed") {
    selectSpeechSpeed(Number(button.dataset.speed));
  }
});

function getLessonSpeechQueue() {
  const segments = [
    {
      text: `Explanation. ${activeLesson.explanation}`,
      target: lessonContent.querySelector('[data-speech-highlight="explanation"]'),
    },
    {
      text: `Example sentence. ${activeLesson.model}`,
      target: lessonContent.querySelector('[data-speech-highlight="model-sentence"]'),
    },
  ];

  for (const [index, word] of activeLesson.vocabulary.entries()) {
    segments.push({
      text: `${word.word}. ${word.example}`,
      target: lessonContent.querySelector(
        `[data-speech-highlight="vocabulary-${index}"]`,
      ),
    });
  }
  return segments;
}

function playNextSpeechSegment(session) {
  if (session !== speechSession) {
    return;
  }
  if (speechQueueIndex >= speechQueue.length) {
    speechQueue = [];
    clearSpeechHighlight();
    updateSpeechStatus("Lesson audio finished.");
    return;
  }

  const synthesis = speechSynthesisApi();
  if (!synthesis) {
    updateSpeechStatus("Text-to-speech is not available in this browser.");
    return;
  }

  const segment = speechQueue[speechQueueIndex];
  const utterance = makeSpeechUtterance(segment.text, segment.target);
  utterance.onstart = () => {
    if (session !== speechSession) return;
    const speechStep = segment.target?.closest("[data-lesson-step]");
    const stepIndex = speechStep
      ? [...lessonContent.querySelectorAll("[data-lesson-step]")].indexOf(speechStep)
      : -1;
    if (stepIndex >= 0 && stepIndex !== activeLessonStepIndex) {
      updateLessonStep(stepIndex, false);
      window.scrollTo(0, 0);
    }
    setSpeechHighlight(segment.target, true);
    updateSpeechStatus(
      `Playing ${speechQueueIndex + 1} of ${speechQueue.length} · ${getVoiceDescription(speechPreferences.voice)} · ${speechPreferences.rate.toFixed(1)}×`,
    );
  };
  utterance.onend = () => {
    if (session !== speechSession) return;
    clearSpeechHighlight();
    speechQueueIndex += 1;
    playNextSpeechSegment(session);
  };
  utterance.onerror = (event) => {
    if (session !== speechSession || event.error === "canceled") return;
    cancelSpeechPlayback();
    updateSpeechStatus(
      "Lesson audio stopped because the selected voice could not play. Try another voice.",
    );
    console.error("LeapLingo lesson audio failed.", event.error);
  };
  synthesis.speak(utterance);
}

function playLessonSpeech() {
  if (!speechSynthesisApi()) {
    updateSpeechStatus("Text-to-speech is not available in this browser.");
    return;
  }

  cancelSpeechPlayback();
  speechQueue = getLessonSpeechQueue();
  const session = speechSession;
  updateSpeechStatus("Starting lesson audio…");
  playNextSpeechSegment(session);
}

function pauseSpeech() {
  const synthesis = speechSynthesisApi();
  if (!synthesis || (!synthesis.speaking && !synthesis.pending)) {
    updateSpeechStatus("There is no audio playing to pause.");
    return;
  }
  synthesis.pause();
  updateSpeechStatus("Audio paused. Select Resume to continue.");
}

function resumeSpeech() {
  const synthesis = speechSynthesisApi();
  if (!synthesis) {
    updateSpeechStatus("Text-to-speech is not available in this browser.");
    return;
  }
  synthesis.resume();
  updateSpeechStatus("Audio resumed.");
}

function stopSpeech() {
  cancelSpeechPlayback();
  updateSpeechStatus("Audio stopped.");
}

function initializeSpeechVoices() {
  const synthesis = speechSynthesisApi();
  if (!synthesis) {
    return;
  }

  getEnglishVoices();
  const refresh = () => {
    getEnglishVoices();
    renderSpeechPreferences();
  };
  if (typeof synthesis.addEventListener === "function") {
    synthesis.addEventListener("voiceschanged", refresh);
  } else {
    synthesis.onvoiceschanged = refresh;
  }
}

function setSpeakingStatus(message) {
  const feedback = lessonContent.querySelector('[data-feedback="speaking"]');
  feedback.textContent = message;
  feedback.classList.remove("is-correct", "is-incorrect");
  updateLessonStepNavigation();
}

function updateSpeakingControls(isListening) {
  const startButton = lessonContent.querySelector('[data-action="start-speaking"]');
  const stopButton = lessonContent.querySelector('[data-action="stop-speaking"]');
  const retryButton = lessonContent.querySelector('[data-action="retry-speaking"]');
  const input = lessonContent.querySelector("[data-speaking-input]");
  const checkButton = lessonContent.querySelector('[data-action="check-speaking"]');
  if (startButton) {
    startButton.disabled = isListening;
    startButton.classList.toggle("is-listening", isListening);
    startButton.textContent = isListening ? "Listening…" : "Speak with microphone";
  }
  if (stopButton) stopButton.disabled = !isListening;
  if (retryButton) retryButton.disabled = isListening;
  if (input) input.disabled = isListening;
  if (checkButton) checkButton.disabled = isListening;
}

function clearSpeechRecognitionTimers(session) {
  if (session.startTimeout !== null) {
    window.clearTimeout(session.startTimeout);
    session.startTimeout = null;
  }
  if (session.stopTimeout !== null) {
    window.clearTimeout(session.stopTimeout);
    session.stopTimeout = null;
  }
}

function abortSpeechRecognition(recognition) {
  if (typeof recognition.abort !== "function") return;
  try {
    recognition.abort();
  } catch (error) {
    console.error("LeapLingo could not abort speech recognition.", error);
  }
}

function stopActiveRecognition() {
  if (!activeRecognition) return;
  const recognition = activeRecognition;
  activeRecognition = null;
  if (activeRecognitionSession) {
    clearSpeechRecognitionTimers(activeRecognitionSession);
    activeRecognitionSession.shouldContinue = false;
    activeRecognitionSession = null;
  }
  updateSpeakingControls(false);
  abortSpeechRecognition(recognition);
}

function tokenizeSpeechAnswer(value) {
  return normalizeAnswer(value).replace(/'/g, "").split(/\s+/).filter(Boolean);
}

function compareSpeechWords(target, answer) {
  const targetWords = tokenizeSpeechAnswer(target);
  const answerWords = tokenizeSpeechAnswer(answer);
  const distances = Array.from({ length: targetWords.length + 1 }, () =>
    Array(answerWords.length + 1).fill(0),
  );

  for (let targetIndex = 0; targetIndex <= targetWords.length; targetIndex += 1) {
    distances[targetIndex][0] = targetIndex;
  }
  for (let answerIndex = 0; answerIndex <= answerWords.length; answerIndex += 1) {
    distances[0][answerIndex] = answerIndex;
  }

  for (let targetIndex = 1; targetIndex <= targetWords.length; targetIndex += 1) {
    for (let answerIndex = 1; answerIndex <= answerWords.length; answerIndex += 1) {
      const substitutionCost =
        targetWords[targetIndex - 1] === answerWords[answerIndex - 1] ? 0 : 1;
      distances[targetIndex][answerIndex] = Math.min(
        distances[targetIndex - 1][answerIndex] + 1,
        distances[targetIndex][answerIndex - 1] + 1,
        distances[targetIndex - 1][answerIndex - 1] + substitutionCost,
      );
    }
  }

  const alignment = [];
  let targetIndex = targetWords.length;
  let answerIndex = answerWords.length;
  while (targetIndex > 0 || answerIndex > 0) {
    if (
      targetIndex > 0 &&
      answerIndex > 0 &&
      targetWords[targetIndex - 1] === answerWords[answerIndex - 1] &&
      distances[targetIndex][answerIndex] === distances[targetIndex - 1][answerIndex - 1]
    ) {
      alignment.unshift({
        target: targetWords[--targetIndex],
        answer: answerWords[--answerIndex],
        correct: true,
      });
    } else if (
      targetIndex > 0 &&
      answerIndex > 0 &&
      distances[targetIndex][answerIndex] === distances[targetIndex - 1][answerIndex - 1] + 1
    ) {
      alignment.unshift({
        target: targetWords[--targetIndex],
        answer: answerWords[--answerIndex],
        correct: false,
      });
    } else if (
      targetIndex > 0 &&
      distances[targetIndex][answerIndex] === distances[targetIndex - 1][answerIndex] + 1
    ) {
      alignment.unshift({
        target: targetWords[--targetIndex],
        answer: null,
        correct: false,
      });
    } else {
      alignment.unshift({
        target: null,
        answer: answerWords[--answerIndex],
        correct: false,
      });
    }
  }

  return {
    alignment,
    isCorrect:
      targetWords.length > 0 &&
      alignment.length === targetWords.length &&
      alignment.every((word) => word.correct),
    repeatWords: alignment
      .filter((word) => !word.correct && word.target)
      .map((word) => word.target),
    extraWords: alignment
      .filter((word) => !word.target && word.answer)
      .map((word) => word.answer),
  };
}

function appendSpeechWordLine(output, label, alignment, side) {
  const line = document.createElement("p");
  line.className = "speech-comparison-line";
  const heading = document.createElement("strong");
  heading.textContent = `${label}:`;
  line.append(heading);

  const wordList = document.createElement("span");
  wordList.className = "speech-word-list";
  for (const word of alignment) {
    const value = word[side];
    const token = document.createElement("span");
    token.className = `speech-word ${word.correct ? "is-word-correct" : "is-word-incorrect"}`;
    if (value) {
      token.textContent = value;
    } else if (side === "answer" && word.target) {
      token.textContent = "missing";
      token.setAttribute("aria-label", `missing ${word.target}`);
    } else {
      continue;
    }
    wordList.append(token);
  }
  line.append(wordList);
  output.append(line);
}

function renderSpeechComparison(output, target, answer, source) {
  const comparison = compareSpeechWords(target, answer);
  output.replaceChildren();
  output.setAttribute("aria-live", "polite");
  appendSpeechWordLine(output, "Target", comparison.alignment, "target");
  appendSpeechWordLine(
    output,
    source === "speech" ? "You said" : "Your answer",
    comparison.alignment,
    "answer",
  );

  if (!comparison.isCorrect) {
    const retryLine = document.createElement("p");
    retryLine.className = "speech-comparison-line speech-repeat-line";
    const retryLabel = document.createElement("strong");
    retryLabel.textContent = comparison.repeatWords.length
      ? "Repeat:"
      : "Try again:";
    retryLine.append(retryLabel);
    const retryWords = [
      ...comparison.repeatWords,
      ...comparison.extraWords.map((word) => `remove “${word}”`),
    ];
    const retryText = document.createElement("span");
    retryText.textContent = retryWords.length
      ? retryWords.join(" · ")
      : "Say the target sentence again.";
    retryLine.append(retryText);
    output.append(retryLine);
  }
  return comparison;
}

function finishSpeakingSession(session, shouldCheck) {
  if (activeRecognitionSession !== session) return;
  clearSpeechRecognitionTimers(session);
  activeRecognitionSession = null;
  activeRecognition = null;
  updateSpeakingControls(false);
  const transcriptOutput = lessonContent.querySelector("[data-speech-transcript]");
  transcriptOutput.setAttribute("aria-live", "polite");
  const transcript = (session.liveTranscript || session.finalTranscript).trim();
  lessonContent.querySelector("[data-speaking-input]").value = transcript;

  if (shouldCheck && transcript) {
    checkSpeaking("speech");
  } else if (session.errorMessage) {
    setSpeakingStatus(session.errorMessage);
  } else {
    transcriptOutput.textContent = "No speech was detected. Try again or type your answer.";
    setSpeakingStatus("No speech was detected. Try again or type your answer.");
  }
}

function scheduleRecognitionStopTimeout(recognition, session, message) {
  if (session.stopTimeout !== null) {
    window.clearTimeout(session.stopTimeout);
  }
  session.stopTimeout = window.setTimeout(() => {
    if (activeRecognition !== recognition || activeRecognitionSession !== session) return;
    session.errorMessage = message;
    finishSpeakingSession(session, false);
    abortSpeechRecognition(recognition);
  }, speechRecognitionStopTimeoutMs);
}

function startRecognitionSession(Recognition, session) {
  let recognition;
  try {
    recognition = new Recognition();
  } catch (error) {
    session.shouldContinue = false;
    session.errorMessage =
      "Speech recognition could not start. Check microphone permissions or type the sentence instead.";
    finishSpeakingSession(session, false);
    console.error("LeapLingo could not create speech recognition.", error);
    return;
  }

  activeRecognition = recognition;
  recognition.lang = "en-US";
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;
  let runFinalTranscript = "";
  let runInterimTranscript = "";
  session.startTimeout = window.setTimeout(() => {
    if (activeRecognition !== recognition || activeRecognitionSession !== session) return;
    session.errorMessage =
      "Speech recognition did not start within 15 seconds. Check microphone permission, retry, or type your answer.";
    finishSpeakingSession(session, false);
    abortSpeechRecognition(recognition);
  }, speechRecognitionStartTimeoutMs);
  recognition.onstart = () => {
    if (activeRecognition === recognition && activeRecognitionSession === session) {
      window.clearTimeout(session.startTimeout);
      session.startTimeout = null;
      setSpeakingStatus("Listening now. Keep speaking; click Stop Recording when you are done.");
    }
  };
  recognition.onresult = (event) => {
    if (activeRecognition !== recognition || activeRecognitionSession !== session) return;
    window.clearTimeout(session.startTimeout);
    session.startTimeout = null;
    runFinalTranscript = "";
    runInterimTranscript = "";
    for (let index = 0; index < event.results.length; index += 1) {
      const result = event.results[index];
      const words = result[0]?.transcript || "";
      if (result.isFinal) {
        runFinalTranscript += words;
      } else {
        runInterimTranscript += words;
      }
    }
    session.liveTranscript = [
      session.finalTranscript,
      runFinalTranscript,
      runInterimTranscript,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    const transcriptOutput = lessonContent.querySelector("[data-speech-transcript]");
    transcriptOutput.setAttribute("aria-live", "off");
    transcriptOutput.textContent = session.liveTranscript || "Listening for your words…";
    lessonContent.querySelector("[data-speaking-input]").value = [
      session.finalTranscript,
      runFinalTranscript,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
  };
  recognition.onerror = (event) => {
    if (activeRecognition !== recognition || activeRecognitionSession !== session) return;
    const error = event.error || "unknown";
    window.clearTimeout(session.startTimeout);
    session.startTimeout = null;
    if (error === "no-speech") {
      setSpeakingStatus("Still listening. Speak when you are ready.");
      return;
    }
    if (session.userStopped && error === "aborted") return;
    session.shouldContinue = false;
    session.errorMessage = speechRecognitionErrorMessage(error);
    setSpeakingStatus(session.errorMessage);
    scheduleRecognitionStopTimeout(
      recognition,
      session,
      `${session.errorMessage} Recording did not stop; retry or type your answer.`,
    );
  };
  recognition.onend = () => {
    if (activeRecognition !== recognition || activeRecognitionSession !== session) return;
    clearSpeechRecognitionTimers(session);
    session.finalTranscript = [
      session.finalTranscript,
      runFinalTranscript,
      runInterimTranscript,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    session.liveTranscript = session.finalTranscript;

    if (session.shouldContinue) {
      startRecognitionSession(Recognition, session);
    } else {
      finishSpeakingSession(session, session.userStopped);
    }
  };

  try {
    recognition.start();
  } catch (error) {
    if (activeRecognition === recognition) {
      session.shouldContinue = false;
      window.clearTimeout(session.startTimeout);
      session.startTimeout = null;
      session.errorMessage =
        "The microphone could not start. Check microphone permissions or type the sentence instead.";
      finishSpeakingSession(session, false);
    }
    console.error("LeapLingo speech recognition could not start.", error);
  }
}

function stopSpeakingPractice() {
  if (!activeRecognition || !activeRecognitionSession) return;
  const recognition = activeRecognition;
  const session = activeRecognitionSession;
  session.shouldContinue = false;
  session.userStopped = true;
  setSpeakingStatus("Finishing your recording…");
  scheduleRecognitionStopTimeout(
    recognition,
    session,
    "Speech recognition did not stop in time. Retry or type your answer.",
  );
  try {
    recognition.stop();
  } catch (error) {
    session.errorMessage = "Speech recognition could not stop. Retry or type your answer.";
    finishSpeakingSession(session, false);
    abortSpeechRecognition(recognition);
    console.error("LeapLingo could not stop speech recognition.", error);
  }
}

function checkSpeaking(source = "typed") {
  const input = lessonContent.querySelector("[data-speaking-input]");
  const feedback = lessonContent.querySelector('[data-feedback="speaking"]');
  const transcriptOutput = lessonContent.querySelector("[data-speech-transcript]");
  const transcript = input.value.trim();
  if (activeRecognition) {
    setSpeakingStatus("Keep speaking, then click Stop Recording to check your answer.");
    return;
  }
  if (!transcript) {
    transcriptOutput.textContent = "Your recognized or typed words will appear here.";
    setSpeakingStatus("Say or type the example sentence before checking your answer.");
    return;
  }

  const comparison = renderSpeechComparison(
    transcriptOutput,
    activeLesson.model,
    transcript,
    source,
  );
  let message;
  if (comparison.isCorrect) {
    message =
      source === "speech"
        ? "Correct! Your spoken sentence matches the example."
        : "Correct! Your typed answer matches the example.";
  } else {
    const repeatWords = comparison.repeatWords.join(" ");
    const extraWords = comparison.extraWords.length
      ? ` Remove extra words: ${comparison.extraWords.join(" ")}.`
      : "";
    message = repeatWords
      ? `Try Again. Repeat these words: ${repeatWords}.${extraWords}`
      : `Try Again.${extraWords || " Please say the target sentence again."}`;
  }
  setFeedback(feedback, message, comparison.isCorrect);
  updateLessonStepNavigation();
}

function speechRecognitionErrorMessage(error) {
  const messages = {
    "not-allowed":
      "Microphone access was denied. Allow microphone permission in your browser, then try again or type the sentence.",
    "service-not-allowed":
      "Speech recognition is blocked by the browser. Check microphone permissions or type the sentence instead.",
    "audio-capture":
      "No microphone was found. Connect a microphone or type the sentence instead.",
    network:
      "Speech recognition could not connect. Check your internet connection or type the sentence.",
    aborted:
      "Listening stopped. Click the microphone to try again or type the sentence.",
  };
  return messages[error] || `Microphone error: ${error}. You can try again or type the sentence.`;
}

function startSpeakingPractice() {
  stopActiveRecognition();
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const input = lessonContent.querySelector("[data-speaking-input]");
  const transcriptOutput = lessonContent.querySelector("[data-speech-transcript]");
  if (typeof Recognition !== "function") {
    transcriptOutput.setAttribute("aria-live", "polite");
    setSpeakingStatus(
      "Speech recognition is unavailable in this browser. Type the sentence below and select Check speaking.",
    );
    updateSpeakingControls(false);
    lessonContent.querySelector("[data-speaking-input]").focus();
    return;
  }

  input.value = "";
  transcriptOutput.textContent = "Your recognized words will appear here.";
  transcriptOutput.setAttribute("aria-live", "off");
  activeRecognitionSession = {
    finalTranscript: "",
    liveTranscript: "",
    shouldContinue: true,
    userStopped: false,
    errorMessage: "",
    startTimeout: null,
    stopTimeout: null,
  };
  setSpeakingStatus("Requesting microphone access…");
  updateSpeakingControls(true);
  startRecognitionSession(Recognition, activeRecognitionSession);
}

function quizQuestionsFor(lesson) {
  return [0, 2, 4, 6, 8].map((vocabularyIndex, index) => ({
    vocabularyIndex,
    options: makeOptionIndices(vocabularyIndex, index),
  }));
}

function renderQuizQuestion() {
  const panel = lessonContent.querySelector("#quiz-panel");
  const question = quizState.questions[quizState.index];
  const progressPercent = Math.round(
    (quizState.index / quizState.questions.length) * 100,
  );
  quizState.answered = false;
  panel.innerHTML = `
    <div class="quiz-mini-hud">
      <span class="quiz-round-label">ROUND ${quizState.index + 1} / ${quizState.questions.length}</span>
      <span class="quiz-live-score">⭐ ${quizState.score} correct</span>
    </div>
    <p class="quiz-question">What does <strong>${escapeHTML(activeLesson.vocabulary[question.vocabularyIndex].word)}</strong> mean in Arabic?</p>
    <div class="lesson-options quiz-answer-grid">
      ${question.options.map((index) => `
        <button class="lesson-option" type="button" data-action="quiz-answer" data-option-index="${index}">${escapeHTML(activeLesson.vocabulary[index].arabic)}</button>
      `).join("")}
    </div>
    <div class="quiz-progress-track" role="progressbar" aria-label="Quiz progress" aria-valuemin="0" aria-valuemax="${quizState.questions.length}" aria-valuenow="${quizState.index}">
      <span class="quiz-progress-fill" style="width: ${progressPercent}%"></span>
    </div>
    <p class="lesson-feedback" id="quiz-feedback" aria-live="polite"></p>
  `;
}

function awardBadge(badgeId) {
  if (progress.badges[badgeId]) {
    return false;
  }
  progress.badges[badgeId] = true;
  return true;
}

function finalTestQuestions(course) {
  const pool = course.lessons.flatMap((lesson) =>
    lesson.vocabulary.map((word, vocabularyIndex) => ({
      lesson,
      word,
      vocabularyIndex,
    })),
  );
  return Array.from({ length: 10 }, (_, index) => {
    const item = pool[Math.floor((index * (pool.length - 1)) / 9)];
    return {
      ...item,
      options: makeOptionIndices(item.vocabularyIndex, index),
    };
  });
}

function renderFinalTestQuestion() {
  const host = levelDetailContent.querySelector("#level-final-test-content");
  if (!host || !finalTestState) return;
  const question = finalTestState.questions[finalTestState.index];
  const number = finalTestState.index + 1;
  host.innerHTML = `
    <div class="final-test-question-heading"><span>QUESTION ${number} / 10</span><strong>⭐ ${finalTestState.score} correct</strong></div>
    <div class="quiz-progress-track" role="progressbar" aria-label="Final test progress" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${number - 1}"><span class="quiz-progress-fill" style="width:${((number - 1) / 10) * 100}%"></span></div>
    <p class="quiz-question">What does <strong>${escapeHTML(question.word.word)}</strong> mean in Arabic?</p>
    <div class="lesson-options quiz-answer-grid">
      ${question.options.map((index) => `<button class="lesson-option" type="button" data-final-answer="${index}">${escapeHTML(question.lesson.vocabulary[index].arabic)}</button>`).join("")}
    </div>
    <p class="lesson-feedback" data-final-feedback aria-live="polite"></p>
  `;
}

function startLevelFinalTest(course) {
  if (!levelIsReadyForTest(course)) return;
  finalTestState = {
    course,
    questions: finalTestQuestions(course),
    index: 0,
    score: 0,
    answered: false,
  };
  const host = levelDetailContent.querySelector(".level-final-test");
  host.classList.add("is-playing");
  host.querySelector("#level-final-test-content")?.remove();
  const content = document.createElement("div");
  content.id = "level-final-test-content";
  content.className = "final-test-play-area";
  host.append(content);
  host.querySelector("[data-start-final-test]")?.setAttribute("hidden", "");
  renderFinalTestQuestion();
  content.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function answerFinalTest(button) {
  if (!finalTestState || finalTestState.answered) return;
  const question = finalTestState.questions[finalTestState.index];
  const selectedIndex = Number(button.dataset.finalAnswer);
  const correctIndex = question.vocabularyIndex;
  const isCorrect = selectedIndex === correctIndex;
  finalTestState.answered = true;
  if (isCorrect) {
    finalTestState.score += 1;
  }
  for (const option of levelDetailContent.querySelectorAll("[data-final-answer]")) {
    option.disabled = true;
    const optionIndex = Number(option.dataset.finalAnswer);
    if (optionIndex === correctIndex) option.classList.add("is-correct-option");
    else if (option === button) option.classList.add("is-wrong-option");
  }
  const answer = question.word;
  const feedback = levelDetailContent.querySelector("[data-final-feedback]");
  setFeedback(
    feedback,
    isCorrect
      ? `Fantastic! ${answer.word} means ${answer.arabic}.`
      : `Keep going! The answer is ${answer.word} (${answer.arabic}).`,
    isCorrect,
  );
  const next = document.createElement("button");
  next.className = "lesson-action";
  next.type = "button";
  next.dataset.finalNext = "";
  next.textContent = finalTestState.index === 9 ? "See my result" : "Next question";
  levelDetailContent.querySelector("#level-final-test-content").append(next);
  updateLevelPicker();
}

function finishLevelFinalTest() {
  const { course, score } = finalTestState;
  const passed = score >= 7;
  const firstPass = passed && progress.passedLevels[course.id] !== true;
  let earnedLevelBadge = false;
  if (firstPass) {
    progress.passedLevels[course.id] = true;
    progress.xp += 50;
    progress.coins += 25;
    earnedLevelBadge = awardBadge(`level-${course.id}`);
  }
  persistProgress();
  window.dispatchEvent(new Event("leaplingo:learning-activity"));
  renderLevelPage(course);
  const testPanel = levelDetailContent.querySelector(".level-final-test");
  testPanel.classList.add("is-playing");
  testPanel.querySelector("[data-start-final-test]")?.setAttribute("hidden", "");
  const host = document.createElement("div");
  host.id = "level-final-test-content";
  host.className = "final-test-play-area";
  host.innerHTML = `
    <div class="quiz-result ${passed ? "quiz-result-win" : "quiz-result-try-again"}">
      <div class="celebration-icon" aria-hidden="true">${passed ? "🎉" : "🌱"}</div>
      <span class="quest-complete-label">${passed ? "Level cleared" : "Almost there"}</span>
      <h4>${passed ? "You leaped to the finish!" : "Review and try again!"}</h4>
      <p class="quiz-score">Final score: ${score} / 10</p>
      <p>${passed ? "You passed! The next level is now unlocked." : "You need 7 correct answers to pass this level."}</p>
      ${firstPass ? '<p class="reward-pop">✨ +50 bonus XP · 🪙 +25 bonus coins</p>' : ""}
      ${earnedLevelBadge ? `<p class="unlocked-badge">🏅 ${escapeHTML(badgeName(`level-${course.id}`))}</p>` : ""}
      <button class="lesson-action" type="button" data-retry-final-test="${course.id}">Try the final test again</button>
    </div>
  `;
  testPanel.append(host);
}

function badgeName(badgeId) {
  if (badgeId === "first-leap") {
    return "First Leap";
  }
  const courseId = badgeId.replace(/^level-/, "");
  return `${courseById.get(courseId)?.level.split(" · ")[0] || "Level"} Champion`;
}

function recordQuizResult(lesson, score) {
  const previous = progress.scores[lesson.id] || {
    best: 0,
    latest: 0,
    attempts: 0,
  };
  progress.scores[lesson.id] = {
    best: Math.max(previous.best, score),
    latest: score,
    attempts: previous.attempts + 1,
  };

  const reward = {
    xp: 0,
    coins: 0,
    badges: [],
    levelUp: false,
    completedNow: false,
  };
  if (score >= 3) {
    if (!lessonIsComplete(lesson.id)) {
      progress.completed[lesson.id] = true;
      progress.xp += 20;
      progress.coins += 10;
      reward.xp = 20;
      reward.coins = 10;
      reward.completedNow = true;
    }

    if (completedCount(activeCourse) > 0 && awardBadge("first-leap")) {
      reward.badges.push("first-leap");
    }
  }

  persistProgress();
  window.dispatchEvent(new Event("leaplingo:learning-activity"));
  updateProgressUI();
  return reward;
}

function finishQuiz() {
  const quizPanel = lessonContent.querySelector("#quiz-panel");
  const passed = quizState.score >= 3;
  const reward = recordQuizResult(activeLesson, quizState.score);
  const best = progress.scores[activeLesson.id].best;
  const stars = starsForScore(quizState.score);
  const starMarkup = [1, 2, 3]
    .map((star) => `<span class="${star <= stars ? "earned-star" : "empty-star"}" aria-hidden="true">${star <= stars ? "★" : "☆"}</span>`)
    .join("");
  const badgeMarkup = reward.badges
    .map((badgeId) => `<span class="unlocked-badge">🏅 ${escapeHTML(badgeName(badgeId))}</span>`)
    .join("");
  const completionMessage = !passed
    ? "Every try helps you grow. Review a card, then come back for another round."
    : reward.completedNow
      ? "Quest complete! You earned new rewards."
      : "Lovely review! You can replay this quest whenever you like.";
  quizPanel.innerHTML = `
    <div class="quiz-result ${passed ? "quiz-result-win" : "quiz-result-try-again"}">
      <div class="celebration-icon" aria-hidden="true">${passed ? "🎉" : "🌱"}</div>
      <span class="quest-complete-label">${passed ? "Quest complete" : "Keep growing"}</span>
      <h4>${passed ? "You did it!" : "Great effort!"}</h4>
      <p class="quiz-score">Final score: ${quizState.score} / ${quizState.questions.length}</p>
      <div class="quiz-stars" aria-label="${stars} of 3 stars earned">${starMarkup}</div>
      <p>${completionMessage}</p>
      ${reward.xp ? `<p class="reward-pop">✨ +${reward.xp} XP <span aria-hidden="true">·</span> 🪙 +${reward.coins} coins</p>` : ""}
      ${reward.levelUp ? `<p class="level-up-banner">🚀 LEVEL UP! You mastered ${escapeHTML(activeCourse.level.split(" · ")[0])}!</p>` : ""}
      ${badgeMarkup ? `<div class="unlocked-badges">${badgeMarkup}</div>` : ""}
      <p class="quiz-best-score">Best score: ${best} / ${quizState.questions.length} <span aria-hidden="true">·</span> ${progress.xp} XP <span aria-hidden="true">·</span> ${progress.coins} coins</p>
      <button class="lesson-action" type="button" data-action="retry-quiz">Try quiz again</button>
    </div>
  `;
}

function answerQuizQuestion(button) {
  if (quizState.answered) {
    return;
  }

  const question = quizState.questions[quizState.index];
  const selectedIndex = Number(button.dataset.optionIndex);
  const correctIndex = question.vocabularyIndex;
  const isCorrect = selectedIndex === correctIndex;
  quizState.answered = true;
  if (isCorrect) {
    quizState.score += 1;
  }

  for (const option of lessonContent.querySelectorAll('[data-action="quiz-answer"]')) {
    option.disabled = true;
    const optionIndex = Number(option.dataset.optionIndex);
    if (optionIndex === correctIndex) {
      option.classList.add("is-correct-option");
    } else if (option === button && !isCorrect) {
      option.classList.add("is-wrong-option");
    }
  }

  button.setAttribute("aria-pressed", "true");
  const progressBar = lessonContent.querySelector(".quiz-progress-track");
  const progressFill = lessonContent.querySelector(".quiz-progress-fill");
  const answeredCount = quizState.index + 1;
  progressBar.setAttribute("aria-valuenow", String(answeredCount));
  progressFill.style.width =
    `${Math.round((answeredCount / quizState.questions.length) * 100)}%`;
  const answer = activeLesson.vocabulary[correctIndex];
  const feedback = lessonContent.querySelector("#quiz-feedback");
  setFeedback(
    feedback,
    isCorrect
      ? `Brilliant! ${answer.word} means ${answer.arabic}. Keep it up!`
      : `Good try! The answer is ${answer.word} (${answer.arabic}). You’re learning with every round.`,
    isCorrect,
  );

  const nextButton = document.createElement("button");
  nextButton.className = "lesson-action";
  nextButton.type = "button";
  nextButton.dataset.action = "next-quiz-question";
  nextButton.textContent =
    quizState.index === quizState.questions.length - 1
      ? "See final score"
      : "Next question";
  lessonContent.querySelector("#quiz-panel").append(nextButton);
}

function handleLessonClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button || !lessonContent.contains(button)) {
    return;
  }

  const action = button.dataset.action;
  if (action === "previous-lesson-step") {
    cancelSpeechPlayback();
    updateLessonStep(activeLessonStepIndex - 1);
  } else if (action === "next-lesson-step") {
    cancelSpeechPlayback();
    const steps = [...lessonContent.querySelectorAll("[data-lesson-step]")];
    if (activeLessonStepIndex === steps.length - 1) {
      const feedback = lessonContent.querySelector('[data-feedback="speaking"]');
      if (feedback?.classList.contains("is-correct")) {
        showCourseTopics();
      }
    } else {
      updateLessonStep(activeLessonStepIndex + 1);
    }
  } else if (action === "speak") {
    const target = button.dataset.speechTarget
      ? lessonContent.querySelector(
          `[data-speech-highlight="${button.dataset.speechTarget}"]`,
        )
      : button.closest("[data-speech-highlight]");
    speak(
      button.dataset.text,
      lessonContent.querySelector('[data-feedback="listening"]'),
      target,
    );
  } else if (action === "play-lesson") {
    playLessonSpeech();
  } else if (action === "pause-speech") {
    pauseSpeech();
  } else if (action === "resume-speech") {
    resumeSpeech();
  } else if (action === "stop-speech") {
    stopSpeech();
  } else if (action === "open-global-settings") {
    openSpeechSettings();
  } else if (action === "select-practice-choice") {
    const card = button.closest("[data-practice-mcq]");
    clearPracticeCardState(card, '[data-feedback="mcq"]');
    card.dataset.selectedIndex = button.dataset.optionIndex;
    for (const option of card.querySelectorAll("[data-action='select-practice-choice']")) {
      option.classList.remove("is-correct-option", "is-wrong-option");
      option.setAttribute("aria-pressed", String(option === button));
    }
  } else if (action === "check-matching") {
    checkMatching();
  } else if (action === "check-practice-mcq") {
    checkPracticeChoice();
  } else if (action === "check-fill") {
    checkFillAnswer();
  } else if (action === "builder-token") {
    const output = lessonContent.querySelector("[data-sentence-output]");
    clearPracticeCardState(output.closest(".practice-card"), '[data-feedback="builder"]');
    const indexes = JSON.parse(output.dataset.tokenIndexes || "[]");
    indexes.push(Number(button.dataset.tokenIndex));
    output.dataset.tokenIndexes = JSON.stringify(indexes);
    output.textContent = builderWords(output).join(" ");
    button.disabled = true;
  } else if (action === "reset-builder") {
    const output = lessonContent.querySelector("[data-sentence-output]");
    output.dataset.tokenIndexes = "[]";
    output.textContent = "";
    clearPracticeCardState(output.closest(".practice-card"), '[data-feedback="builder"]');
    for (const tile of lessonContent.querySelectorAll('[data-action="builder-token"]')) {
      tile.disabled = false;
    }
  } else if (action === "check-builder") {
    checkSentenceBuilder();
  } else if (action === "start-speaking") {
    startSpeakingPractice();
  } else if (action === "stop-speaking") {
    stopSpeakingPractice();
  } else if (action === "retry-speaking") {
    startSpeakingPractice();
  } else if (action === "check-speaking") {
    checkSpeaking();
  } else if (action === "quiz-answer") {
    answerQuizQuestion(button);
  } else if (action === "next-quiz-question") {
    quizState.index += 1;
    if (quizState.index === quizState.questions.length) {
      finishQuiz();
    } else {
      renderQuizQuestion();
    }
  } else if (action === "retry-quiz") {
    quizState = {
      questions: quizQuestionsFor(activeLesson),
      index: 0,
      score: 0,
      answered: false,
    };
    renderQuizQuestion();
  }
}

lessonContent.addEventListener("click", handleLessonClick);
lessonContent.addEventListener("input", (event) => {
  if (!event.target.matches("[data-speaking-input]")) return;
  const feedback = lessonContent.querySelector('[data-feedback="speaking"]');
  feedback.textContent = "";
  feedback.classList.remove("is-correct", "is-incorrect");
  updateLessonStepNavigation();
});
lessonContent.addEventListener("change", (event) => {
  if (event.target.matches("[data-speaking-input]")) {
    const feedback = lessonContent.querySelector('[data-feedback="speaking"]');
    feedback.textContent = "";
    feedback.classList.remove("is-correct", "is-incorrect");
    updateLessonStepNavigation();
  } else if (event.target.matches("[data-match-index]")) {
    for (const select of lessonContent.querySelectorAll("[data-match-index]")) {
      select.parentElement.classList.remove("match-correct", "match-incorrect");
    }
    setFeedback(lessonContent.querySelector('[data-feedback="matching"]'), "", false);
  } else if (event.target.matches("[data-fill-input]")) {
    clearPracticeCardState(
      event.target.closest(".practice-card"),
      '[data-feedback="fill"]',
    );
  }
});

loadProgress();
loadSpeechPreferences();
initializeSpeechVoices();
renderSpeechPreferences();
updateProgressBars();
updateLevelPicker();
updateStorageNotice();

const focusCountdown = document.querySelector("#focus-countdown");
const focusToggle = document.querySelector("#focus-toggle");
const focusReset = document.querySelector("#focus-reset");
const focusStatus = document.querySelector("#focus-status");
const focusDurationInputs = [...document.querySelectorAll('input[name="focus-duration"]')];
const focusRemaining = document.querySelector("#focus-remaining");
const focusProgress = document.querySelector("#focus-progress");
const focusProgressFill = document.querySelector("#focus-progress-fill");

if (!focusCountdown || !focusToggle || !focusReset || !focusStatus || focusDurationInputs.length !== 3) {
  throw new Error("The LeapLingo focus timer controls are missing.");
}

const allowedFocusDurations = [15, 25, 45];
const focusTimeStorageKey = "leaplingo-daily-focus-v1";
const focusSessionStorageKey = "leaplingo-focus-session-v1";
let selectedFocusDuration = 25;
let sessionDurationSeconds = selectedFocusDuration * 60;
let secondsRemaining = sessionDurationSeconds;
let endTime = 0;
let timerInterval = null;
let sessionLocked = false;
let focusSegmentStartedAt = 0;
let focusSegmentStartRemaining = 0;
let focusSegmentSecondsRecorded = 0;
let focusStatusMessage = focusStatus.textContent;
let focusStorageMessage = "";
let focusTimeStorageAvailable = true;
let focusTimeByDate = {};
let timerStatus = "ready";
let completionAnnounced = false;

function focusDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function updateFocusStatus(message = focusStatusMessage) {
  focusStatusMessage = message;
  focusStatus.textContent = [message, focusStorageMessage].filter(Boolean).join(" ");
}

function loadFocusTime() {
  let saved;
  try {
    saved = window.localStorage.getItem(focusTimeStorageKey);
    if (!saved) return;
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new TypeError("Saved focus time must be a date-to-seconds map.");
    }
    for (const [date, seconds] of Object.entries(parsed)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(seconds) || seconds < 0) {
        throw new TypeError("Saved focus time contains an invalid entry.");
      }
    }
    focusTimeByDate = parsed;
  } catch (error) {
    focusTimeStorageAvailable = false;
    focusStorageMessage = "Study time could not be loaded or saved on this device.";
    console.error("Unable to load daily focus time:", error);
  }
}

function persistFocusTime() {
  if (!focusTimeStorageAvailable || !focusSegmentStartedAt) return;
  const elapsed = Math.min(
    focusSegmentStartRemaining,
    Math.floor((Date.now() - focusSegmentStartedAt) / 1000),
  );
  const addedSeconds = elapsed - focusSegmentSecondsRecorded;
  if (addedSeconds <= 0) return;

  focusSegmentSecondsRecorded = elapsed;
  const date = focusDateKey();
  focusTimeByDate[date] = (focusTimeByDate[date] || 0) + addedSeconds;
  try {
    window.localStorage.setItem(focusTimeStorageKey, JSON.stringify(focusTimeByDate));
    window.dispatchEvent(new CustomEvent("leaplingo:study-time", {
      detail: { seconds: focusTimeByDate[date] },
    }));
  } catch (error) {
    focusTimeStorageAvailable = false;
    focusStorageMessage = "Study time could not be saved on this device.";
    console.error("Unable to save daily focus time:", error);
    updateFocusStatus();
  }
}

function persistFocusSession() {
  try {
    window.localStorage.setItem(focusSessionStorageKey, JSON.stringify({
      durationMinutes: selectedFocusDuration,
      remainingSeconds: secondsRemaining,
      status: timerStatus,
      endTime: timerStatus === "running" ? endTime : 0,
      completed: timerStatus === "completed",
    }));
  } catch (error) {
    console.error("Unable to save the active focus session:", error);
  }
}

function restoreFocusSession() {
  try {
    const saved = window.localStorage.getItem(focusSessionStorageKey);
    if (!saved) return;
    const session = JSON.parse(saved);
    if (!allowedFocusDurations.includes(session.durationMinutes)
      || !Number.isSafeInteger(session.remainingSeconds)
      || session.remainingSeconds < 0) return;

    selectedFocusDuration = session.durationMinutes;
    sessionDurationSeconds = selectedFocusDuration * 60;
    secondsRemaining = session.remainingSeconds;
    endTime = Number.isSafeInteger(session.endTime) ? session.endTime : 0;

    focusDurationInputs.forEach((input) => {
      input.checked = Number(input.value) === selectedFocusDuration;
    });

    if (session.status === "running" && endTime > 0) {
      secondsRemaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
      if (secondsRemaining === 0) {
        timerStatus = "completed";
        completionAnnounced = true;
      } else {
        timerStatus = "running";
        sessionLocked = true;
      }
    } else if (session.status === "paused") {
      timerStatus = "paused";
      sessionLocked = true;
    } else if (session.status === "completed" || session.completed) {
      timerStatus = "completed";
      secondsRemaining = 0;
      completionAnnounced = true;
    } else {
      timerStatus = "ready";
    }
  } catch (error) {
    console.error("Unable to restore the active focus session:", error);
  }
}

loadFocusTime();
restoreFocusSession();
updateFocusStatus();

function updateFocusDurationControls() {
  focusDurationInputs.forEach((input) => {
    input.disabled = sessionLocked;
  });

  if (focusToggle) {
    if (timerStatus === "running") {
      focusToggle.textContent = "Pause Focus";
    } else if (timerStatus === "paused") {
      focusToggle.textContent = "Resume Focus";
    } else {
      focusToggle.textContent = "Start Focus";
    }
  }
}

function renderCountdown() {
  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  focusCountdown.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  const elapsedSeconds = Math.max(0, sessionDurationSeconds - secondsRemaining);
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  const progressPercentage = sessionDurationSeconds
    ? Math.min(100, Math.round((elapsedSeconds / sessionDurationSeconds) * 100))
    : 0;

  if (focusRemaining) {
    focusRemaining.textContent = `${minutes} ${minutes === 1 ? "minute" : "minutes"} remaining`;
  }
  if (focusProgress) {
    focusProgress.setAttribute("aria-valuemax", String(selectedFocusDuration));
    focusProgress.setAttribute("aria-valuenow", String(elapsedMinutes));
  }
  if (focusProgressFill) {
    focusProgressFill.style.width = `${progressPercentage}%`;
  }
}

focusDurationInputs.forEach((input) => {
  input.addEventListener("change", () => {
    if (sessionLocked) return;
    const duration = Number(input.value);
    if (!allowedFocusDurations.includes(duration)) return;

    selectedFocusDuration = duration;
    sessionDurationSeconds = selectedFocusDuration * 60;
    secondsRemaining = sessionDurationSeconds;
    endTime = 0;
    renderCountdown();
    timerStatus = "ready";
    sessionLocked = false;
    completionAnnounced = false;
    focusToggle.textContent = "Start Focus";
    updateFocusStatus(`Ready for a ${selectedFocusDuration}-minute session.`);
    persistFocusSession();
    updateFocusDurationControls();
  });
});

function pauseTimer() {
  if (timerInterval !== null) {
    persistFocusTime();
    secondsRemaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
    window.clearInterval(timerInterval);
    timerInterval = null;
  }
  focusSegmentStartedAt = 0;
  timerStatus = secondsRemaining === 0 ? "completed" : "paused";
  sessionLocked = secondsRemaining > 0;
  completionAnnounced = timerStatus === "completed";
  renderCountdown();
  updateFocusDurationControls();

  if (timerStatus === "completed") {
    updateFocusStatus("Focus session complete. Great work!");
  } else {
    updateFocusStatus("Focus session paused.");
  }
  persistFocusSession();
}

function completeTimerOnce() {
  if (timerInterval !== null) {
    window.clearInterval(timerInterval);
    timerInterval = null;
  }
  persistFocusTime();
  secondsRemaining = 0;
  endTime = 0;
  focusSegmentStartedAt = 0;
  timerStatus = "completed";
  sessionLocked = false;
  renderCountdown();
  updateFocusDurationControls();

  if (!completionAnnounced) {
    completionAnnounced = true;
    updateFocusStatus("Focus session complete. Great work!");
  }
  persistFocusSession();
}

function startTimer() {
  if (timerInterval !== null) {
    pauseTimer();
    return;
  }

  if (secondsRemaining === 0) {
    secondsRemaining = sessionDurationSeconds;
  }

  sessionLocked = true;
  timerStatus = "running";
  completionAnnounced = false;
  if (!(endTime > Date.now())) {
    endTime = Date.now() + secondsRemaining * 1000;
  }
  focusSegmentStartedAt = Date.now();
  focusSegmentStartRemaining = secondsRemaining;
  focusSegmentSecondsRecorded = 0;
  updateFocusStatus(`${selectedFocusDuration}-minute focus session in progress.`);
  updateFocusDurationControls();
  persistFocusSession();

  timerInterval = window.setInterval(() => {
    secondsRemaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
    renderCountdown();
    persistFocusTime();

    if (secondsRemaining === 0) {
      completeTimerOnce();
    }
  }, 250);
}

focusToggle.addEventListener("click", () => {
  if (timerInterval !== null || timerStatus === "running") {
    pauseTimer();
  } else {
    startTimer();
  }
});

focusReset.addEventListener("click", () => {
  if (timerInterval !== null) {
    persistFocusTime();
    window.clearInterval(timerInterval);
    timerInterval = null;
  }
  focusSegmentStartedAt = 0;
  sessionLocked = false;
  timerStatus = "ready";
  completionAnnounced = false;
  secondsRemaining = sessionDurationSeconds;
  endTime = 0;
  renderCountdown();
  updateFocusDurationControls();
  updateFocusStatus(`Timer reset. Press Start Focus to begin a ${selectedFocusDuration}-minute session.`);
  persistFocusSession();
});

renderCountdown();
updateFocusDurationControls();
if (timerStatus === "running") {
  updateFocusStatus(`${selectedFocusDuration}-minute focus session in progress.`);
  startTimer();
} else if (timerStatus === "paused") {
  updateFocusStatus("Focus session paused.");
} else if (timerStatus === "completed") {
  updateFocusStatus("Focus session complete. Great work!");
}
