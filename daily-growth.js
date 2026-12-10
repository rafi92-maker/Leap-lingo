(() => {
  const storageKey = "leaplingo-daily-growth-v1";
  const lessonProgressKey = "leaplingo-learning-progress-v1";
  const focusTimeKey = "leaplingo-daily-focus-v1";
  const vocabularyProgressKey = "leaplingo-vocabulary-progress-v1";
  const section = document.querySelector("#daily-growth");
  if (!section) return;

  const homeDashboard = document.querySelector("#welcome");
  const rewardsSection = document.querySelector("#rewards");
  const status = section.querySelector("[data-growth-status]");
  const lessonCountOutput = section.querySelector("[data-daily-lessons-completed]");
  const habitCountOutput = section.querySelector("[data-daily-habits-completed]");
  const studyTimeOutput = section.querySelector("[data-daily-study-time]");
  const rewardGoalControls = Object.fromEntries(["xp", "streak", "level"].map((id) => {
    const card = rewardsSection?.querySelector(`[data-reward-goal="${id}"]`);
    return [id, card && {
      card,
      description: card.querySelector("[data-reward-description]"),
      progress: card.querySelector(`[data-reward-progress="${id}"]`),
      fill: card.querySelector(`[data-reward-fill="${id}"]`),
      count: card.querySelector(`[data-reward-count="${id}"]`),
      status: card.querySelector(`[data-reward-status="${id}"]`),
    }];
  }));
  const homeDashboardControls = homeDashboard && {
    continueButton: homeDashboard.querySelector("[data-continue-learning]"),
    lastLessonTitle: homeDashboard.querySelector("[data-last-lesson-title]"),
    completedLessons: homeDashboard.querySelector("[data-home-lessons-completed]"),
    learnedVocabulary: homeDashboard.querySelector("[data-home-learned-vocabulary]"),
    xp: homeDashboard.querySelector("[data-home-xp]"),
    streak: homeDashboard.querySelector("[data-home-streak]"),
    habitSummary: homeDashboard.querySelector("[data-home-habit-summary]"),
    habits: homeDashboard.querySelector("[data-home-habits]"),
    taskSummary: homeDashboard.querySelector("[data-home-task-summary]"),
    tasks: homeDashboard.querySelector("[data-home-tasks]"),
    taskProgress: homeDashboard.querySelector("[data-home-task-progress]"),
    taskFill: homeDashboard.querySelector("[data-home-task-fill]"),
  };
  if (!lessonCountOutput || !habitCountOutput || !studyTimeOutput) {
    throw new Error("The Daily Progress summary controls are incomplete.");
  }
  const lessons = (window.LEAPLINGO_COURSES || []).flatMap((course) => course.lessons);
  const courses = window.LEAPLINGO_COURSES || [];
  const lessonIds = new Set(lessons.map((lesson) => lesson.id));
  const lessonsById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const vocabularyIds = new Set(
    (window.LEAPLINGO_VOCABULARY || []).map((item) => item.id),
  );
  if (homeDashboard && Object.values(homeDashboardControls).some((element) => !element)) {
    throw new Error("The homepage learning dashboard controls are incomplete.");
  }
  if (!rewardsSection || Object.values(rewardGoalControls).some((controls) =>
    !controls || Object.values(controls).some((element) => !element))) {
    throw new Error("The Rewards goal cards are incomplete.");
  }
  let storageAvailable = true;
  let storageMessage = "";
  let lessonSummaryMessage = "";
  let focusSummaryMessage = "";
  let vocabularySummaryMessage = "";
  let invalidLessonProgressLogged = false;
  let invalidFocusTimeLogged = false;
  let invalidVocabularyProgressLogged = false;

  function createEmptyState() {
    return {
      habits: [
        { id: "habit-vocabulary", title: "Learn 5 new words" },
        { id: "habit-listening", title: "Listen to English for 10 minutes" },
        { id: "habit-speaking", title: "Speak English out loud" },
      ],
      tasks: [],
      weeklyGoals: [],
      completedGoals: [],
      habitChecks: {},
      activityDays: [],
      rewardedActions: [],
      rewardPoints: 0,
    };
  }

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isDateKey(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  function isValidState(value) {
    return isRecord(value)
      && Array.isArray(value.habits)
      && value.habits.every((item) => isRecord(item)
        && typeof item.id === "string"
        && typeof item.title === "string")
      && Array.isArray(value.tasks)
      && value.tasks.every((item) => isRecord(item)
        && typeof item.id === "string"
        && typeof item.title === "string"
        && typeof item.completed === "boolean")
      && Array.isArray(value.weeklyGoals)
      && value.weeklyGoals.every((item) => isRecord(item)
        && typeof item.id === "string"
        && typeof item.title === "string"
        && Number.isSafeInteger(item.target)
        && item.target > 0
        && Number.isSafeInteger(item.progress)
        && item.progress >= 0
        && typeof item.weekKey === "string"
        && typeof item.completedThisWeek === "boolean")
      && Array.isArray(value.completedGoals)
      && value.completedGoals.every((item) => isRecord(item)
        && typeof item.id === "string"
        && typeof item.title === "string"
        && isDateKey(item.date))
      && isRecord(value.habitChecks)
      && Object.values(value.habitChecks).every((ids) => Array.isArray(ids)
        && ids.every((id) => typeof id === "string"))
      && Array.isArray(value.activityDays)
      && value.activityDays.every(isDateKey)
      && Array.isArray(value.rewardedActions)
      && value.rewardedActions.every((item) => typeof item === "string")
      && Number.isSafeInteger(value.rewardPoints)
      && value.rewardPoints >= 0;
  }

  function setStatus() {
    if (!status) return;
    const storageStatus = storageAvailable
      ? storageMessage || "Your growth progress saves automatically on this device."
      : storageMessage || "Saving is unavailable in this browser session; your progress may not persist after closing the page.";
    status.textContent = [
      storageStatus,
      lessonSummaryMessage,
      focusSummaryMessage,
      vocabularySummaryMessage,
    ]
      .filter(Boolean)
      .join(" ");
  }

  function loadState() {
    let savedState;
    try {
      savedState = localStorage.getItem(storageKey);
    } catch (error) {
      storageAvailable = false;
      storageMessage = "Daily Growth could not access saved data. You can continue, but progress may not persist.";
      console.error("Unable to load Daily Growth data:", error);
      return createEmptyState();
    }

    if (!savedState) return createEmptyState();
    let parsedState;
    try {
      parsedState = JSON.parse(savedState);
    } catch (error) {
      storageMessage = "Saved Daily Growth data could not be read. New progress will be saved separately.";
      console.error("Unable to parse Daily Growth data:", error);
      return createEmptyState();
    }
    if (!isValidState(parsedState)) {
      storageMessage = "Saved Daily Growth data has an invalid format. New progress will be saved separately.";
      console.error("Daily Growth data has an invalid format.");
      return createEmptyState();
    }
    return parsedState;
  }

  let state = loadState();

  function saveState() {
    if (!storageAvailable) {
      setStatus();
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      storageMessage = "";
    } catch (error) {
      storageAvailable = false;
      storageMessage = "Daily Growth could not save to this device. You can continue, but progress may not persist.";
      console.error("Unable to save Daily Growth data:", error);
    }
    setStatus();
  }

  function dateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getLevelProgress(completedLessons = {}, lastLessonId = null, passedLevels = {}) {
    const levels = courses.map((course) => ({
      course,
      completed: course.lessons.filter((lesson) => completedLessons[lesson.id] === true).length,
      total: course.lessons.length,
      passed: passedLevels[course.id] === true,
    }));
    const lastCourseId = lessonsById.get(lastLessonId)?.courseId;
    const current = levels.find((level) => level.course.id === lastCourseId && !level.passed)
      || levels.find((level) => !level.passed)
      || levels[levels.length - 1];
    return {
      current,
      finishedLevel: levels.find((level) => level.completed === level.total) || null,
    };
  }

  function emptyLearningProgress() {
    return {
      completed: 0,
      total: lessonIds.size,
      xp: 0,
      lastLessonId: null,
      ...getLevelProgress(),
    };
  }

  function readLearningProgressData() {
    const total = lessonIds.size;
    let saved;
    try {
      saved = localStorage.getItem(lessonProgressKey);
    } catch (error) {
      if (!invalidLessonProgressLogged) {
        console.error("Unable to read completed lesson progress:", error);
        invalidLessonProgressLogged = true;
      }
      lessonSummaryMessage = "Lesson progress summary is unavailable in this browser.";
      return emptyLearningProgress();
    }
    if (!saved) {
      lessonSummaryMessage = "";
      return emptyLearningProgress();
    }

    try {
      const parsed = JSON.parse(saved);
      if (!isRecord(parsed)
        || !isRecord(parsed.completed)
        || !Number.isSafeInteger(parsed.xp)
        || parsed.xp < 0
        || (parsed.passedLevels !== undefined && !isRecord(parsed.passedLevels))) {
        throw new TypeError("Saved lesson progress has an invalid format.");
      }
      const completed = [...lessonIds].filter((id) => parsed.completed[id] === true).length;
      const lastLessonId = typeof parsed.lastLessonId === "string" && lessonsById.has(parsed.lastLessonId)
        ? parsed.lastLessonId
        : null;
      lessonSummaryMessage = "";
      return {
        completed,
        total,
        xp: parsed.xp,
        lastLessonId,
        ...getLevelProgress(parsed.completed, lastLessonId, parsed.passedLevels || {}),
      };
    } catch (error) {
      if (!invalidLessonProgressLogged) {
        console.error("Unable to parse completed lesson progress:", error);
        invalidLessonProgressLogged = true;
      }
      lessonSummaryMessage = "Lesson progress summary is unavailable in this browser.";
      return emptyLearningProgress();
    }
  }

  function readLearnedVocabularyCount() {
    let saved;
    try {
      saved = localStorage.getItem(vocabularyProgressKey);
    } catch (error) {
      vocabularySummaryMessage = "Learned vocabulary summary is unavailable in this browser.";
      if (!invalidVocabularyProgressLogged) {
        console.error("Unable to read learned vocabulary progress:", error);
        invalidVocabularyProgressLogged = true;
      }
      return 0;
    }
    if (!saved) {
      vocabularySummaryMessage = "";
      return 0;
    }

    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== "string")) {
        throw new TypeError("Saved learned vocabulary must be a list of IDs.");
      }
      vocabularySummaryMessage = "";
      return new Set(parsed.filter((id) => vocabularyIds.has(id))).size;
    } catch (error) {
      vocabularySummaryMessage = "Learned vocabulary summary is unavailable in this browser.";
      if (!invalidVocabularyProgressLogged) {
        console.error("Unable to parse learned vocabulary progress:", error);
        invalidVocabularyProgressLogged = true;
      }
      return 0;
    }
  }

  function readTodayStudySeconds() {
    let saved;
    try {
      saved = localStorage.getItem(focusTimeKey);
    } catch (error) {
      if (!invalidFocusTimeLogged) {
        console.error("Unable to read saved study time:", error);
        invalidFocusTimeLogged = true;
      }
      focusSummaryMessage = "Study time summary is unavailable in this browser.";
      return 0;
    }
    if (!saved) {
      focusSummaryMessage = "";
      return 0;
    }

    try {
      const parsed = JSON.parse(saved);
      if (!isRecord(parsed)) throw new TypeError("Saved study time has an invalid format.");
      const seconds = parsed[dateKey()] ?? 0;
      if (!Number.isSafeInteger(seconds) || seconds < 0) {
        throw new TypeError("Saved study time must be a non-negative number of seconds.");
      }
      focusSummaryMessage = "";
      return seconds;
    } catch (error) {
      if (!invalidFocusTimeLogged) {
        console.error("Unable to parse saved study time:", error);
        invalidFocusTimeLogged = true;
      }
      focusSummaryMessage = "Study time summary is unavailable in this browser.";
      return 0;
    }
  }

  function formatStudyTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    if (hours > 0) return `${hours} hr ${remainingMinutes} min`;
    return `${minutes} min`;
  }


  function updateRewardGoal(id, value, max, countText, unlocked, description, statusText) {
    const controls = rewardGoalControls[id];
    const progressValue = Math.min(value, max);
    controls.progress.setAttribute("aria-valuemax", String(max));
    controls.progress.setAttribute("aria-valuenow", String(progressValue));
    controls.fill.style.width = `${Math.round((progressValue / max) * 100)}%`;
    controls.count.textContent = countText;
    controls.description.textContent = description;
    controls.status.textContent = statusText;
    controls.status.className = `badge ${unlocked ? "success" : "gold"}`;
    controls.card.classList.toggle("is-unlocked", unlocked);
    controls.card.dataset.goalState = unlocked ? "unlocked" : "in-progress";
  }

  function updateRewardGoals(learning) {
    const streaks = getStreaks();
    const currentLevel = learning.current;
    const levelName = currentLevel?.course.level.split(" · ")[0] || "A1";
    const currentLevelCount = currentLevel?.completed || 0;
    const currentLevelTotal = currentLevel?.total || 1;
    const xpUnlocked = learning.xp >= 250;
    const streakUnlocked = streaks.best >= 7;
    const levelUnlocked = Boolean(learning.finishedLevel);

    updateRewardGoal(
      "xp",
      learning.xp,
      250,
      `${learning.xp} / 250 XP`,
      xpUnlocked,
      "Earn XP by completing lessons and practice.",
      xpUnlocked ? "Achievement unlocked!" : "In progress",
    );
    updateRewardGoal(
      "streak",
      streaks.best,
      7,
      `${Math.min(streaks.best, 7)} / 7 study days`,
      streakUnlocked,
      "Complete a learning activity on consecutive days.",
      streakUnlocked ? "Achievement unlocked!" : "Best streak",
    );
    updateRewardGoal(
      "level",
      currentLevelCount,
      currentLevelTotal,
      `${currentLevelCount} / ${currentLevelTotal} lessons · ${levelName}`,
      levelUnlocked,
      `Complete all ${currentLevelTotal} lessons in your current ${levelName} level.`,
      levelUnlocked
        ? `Achievement unlocked · ${learning.finishedLevel.course.level.split(" · ")[0]}`
        : "In progress",
    );
  }

  function updateDailySnapshot() {
    const lessons = readLearningProgressData();
    updateRewardGoals(lessons);
    const checkedHabits = new Set(state.habitChecks[dateKey()] || []);
    const studySeconds = readTodayStudySeconds();
    lessonCountOutput.textContent = `${lessons.completed} / ${lessons.total}`;
    const completedHabits = state.habits.filter((habit) => checkedHabits.has(habit.id)).length;
    habitCountOutput.textContent = `${completedHabits} / ${state.habits.length}`;
    studyTimeOutput.textContent = formatStudyTime(studySeconds);

    if (homeDashboardControls) {
      const currentStreak = getStreaks().current;
      const lastLesson = lessons.lastLessonId ? lessonsById.get(lessons.lastLessonId) : null;
      const firstLesson = (window.LEAPLINGO_COURSES || [])
        .find((course) => course.id === "a1")?.lessons[0];
      homeDashboardControls.completedLessons.textContent = `${lessons.completed} / ${lessons.total}`;
      homeDashboardControls.learnedVocabulary.textContent = String(readLearnedVocabularyCount());
      homeDashboardControls.xp.textContent = String(lessons.xp);
      homeDashboardControls.streak.textContent =
        `${currentStreak} ${currentStreak === 1 ? "day" : "days"}`;
      if (lastLesson) {
        homeDashboardControls.continueButton.dataset.lastLessonId = lastLesson.id;
        homeDashboardControls.lastLessonTitle.textContent = `Last lesson: ${lastLesson.title}`;
      } else {
        delete homeDashboardControls.continueButton.dataset.lastLessonId;
        homeDashboardControls.lastLessonTitle.textContent = firstLesson
          ? `Start: ${firstLesson.title}`
          : "Choose a lesson";
      }
      homeDashboardControls.continueButton.setAttribute(
        "aria-label",
        `Continue Learning. ${homeDashboardControls.lastLessonTitle.textContent}`,
      );
    }
    setStatus();
  }

  function renderHomeList(list, entries, type, emptyMessage) {
    list.replaceChildren();
    if (!entries.length) {
      const item = document.createElement("li");
      item.className = "home-dashboard-empty";
      item.textContent = emptyMessage;
      list.append(item);
      return;
    }

    entries.forEach((entry) => {
      const item = document.createElement("li");
      const label = document.createElement("label");
      label.className = "home-dashboard-check";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = entry.completed;
      checkbox.dataset[type === "habit" ? "homeHabitCheck" : "homeTaskCheck"] = entry.id;
      checkbox.setAttribute("aria-label", `${entry.completed ? "Mark incomplete" : "Complete"}: ${entry.title}`);
      const title = document.createElement("span");
      title.textContent = entry.title;
      label.append(checkbox, title);
      item.append(label);
      list.append(item);
    });
  }

  function renderHomeDashboard() {
    updateDailySnapshot();
    if (!homeDashboardControls) return;
    const checkedHabits = new Set(state.habitChecks[dateKey()] || []);
    const habits = state.habits.map((habit) => ({
      ...habit,
      completed: checkedHabits.has(habit.id),
    }));
    const tasks = state.tasks.map((task) => ({
      ...task,
      completed: task.completed,
    }));
    const completedHabits = habits.filter((habit) => habit.completed).length;
    const completedTasks = tasks.filter((task) => task.completed).length;
    homeDashboardControls.habitSummary.textContent =
      `${completedHabits} of ${habits.length} completed today`;
    homeDashboardControls.taskSummary.textContent = tasks.length
      ? `${completedTasks} of ${tasks.length} planned tasks complete`
      : "No study tasks planned yet.";
    const taskProgress = tasks.length ? Math.round((completedTasks / tasks.length) * 100) : 0;
    homeDashboardControls.taskProgress.setAttribute("aria-valuemax", String(Math.max(1, tasks.length)));
    homeDashboardControls.taskProgress.setAttribute("aria-valuenow", String(completedTasks));
    homeDashboardControls.taskFill.style.width = `${taskProgress}%`;
    renderHomeList(
      homeDashboardControls.habits,
      habits,
      "habit",
      "No daily habits yet. Add one in My Daily Growth.",
    );
    renderHomeList(
      homeDashboardControls.tasks,
      tasks,
      "task",
      "No tasks planned yet. Add one in My Daily Growth.",
    );
  }

  function weekKey(date = new Date()) {
    const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return dateKey(monday);
  }

  function recordActivity() {
    const today = dateKey();
    if (state.activityDays.includes(today)) return false;
    state.activityDays.push(today);
    state.activityDays.sort();
    return true;
  }

  function awardPoints(actionId, amount) {
    if (state.rewardedActions.includes(actionId)) return;
    state.rewardedActions.push(actionId);
    state.rewardPoints += amount;
  }

  function revokePoints(actionId, amount) {
    if (!state.rewardedActions.includes(actionId)) return;
    state.rewardedActions = state.rewardedActions.filter((id) => id !== actionId);
    state.rewardPoints = Math.max(0, state.rewardPoints - amount);
  }

  function revokeRewardPrefix(prefix, amount) {
    const matchingActions = state.rewardedActions.filter((id) => id.startsWith(prefix));
    matchingActions.forEach((id) => {
      state.rewardedActions = state.rewardedActions.filter((actionId) => actionId !== id);
      state.rewardPoints = Math.max(0, state.rewardPoints - amount);
    });
  }

  function updateWeeklyGoals() {
    const currentWeek = weekKey();
    let changed = false;
    state.weeklyGoals.forEach((goal) => {
      if (goal.weekKey !== currentWeek) {
        goal.weekKey = currentWeek;
        goal.progress = 0;
        goal.completedThisWeek = false;
        changed = true;
      }
    });
    if (changed) saveState();
  }

  function showEmpty(list, message) {
    const item = document.createElement("li");
    item.className = "growth-empty";
    item.textContent = message;
    list.append(item);
  }

  function removeButton(action, id, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "growth-remove";
    button.dataset.growthAction = action;
    button.dataset.growthId = id;
    button.setAttribute("aria-label", `Remove ${label}`);
    button.textContent = "×";
    return button;
  }

  function renderHabits() {
    const list = section.querySelector("[data-growth-habits]");
    const today = dateKey();
    const checked = new Set(state.habitChecks[today] || []);
    list.replaceChildren();

    if (!state.habits.length) showEmpty(list, "Add a small habit to start your daily routine.");
    state.habits.forEach((habit) => {
      const item = document.createElement("li");
      item.className = "growth-list-item";
      const label = document.createElement("label");
      label.className = `growth-check-label${checked.has(habit.id) ? " is-complete" : ""}`;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = checked.has(habit.id);
      checkbox.dataset.growthHabitCheck = habit.id;
      const title = document.createElement("span");
      title.textContent = habit.title;
      label.append(checkbox, title);
      item.append(label, removeButton("remove-habit", habit.id, habit.title));
      list.append(item);
    });
    section.querySelector("[data-growth-habit-summary]").textContent =
      `${checked.size} of ${state.habits.length} habits completed today`;
  }

  function renderTasks() {
    const list = section.querySelector("[data-growth-tasks]");
    list.replaceChildren();
    if (!state.tasks.length) showEmpty(list, "Your planner is clear. Add a task for your next study session.");
    state.tasks.forEach((task) => {
      const item = document.createElement("li");
      item.className = "growth-list-item";
      const label = document.createElement("label");
      label.className = `growth-check-label${task.completed ? " is-complete" : ""}`;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = task.completed;
      checkbox.dataset.growthTaskCheck = task.id;
      const title = document.createElement("span");
      title.textContent = task.title;
      label.append(checkbox, title);
      item.append(label, removeButton("remove-task", task.id, task.title));
      list.append(item);
    });
    const completeCount = state.tasks.filter((task) => task.completed).length;
    section.querySelector("[data-growth-task-summary]").textContent =
      `${completeCount} of ${state.tasks.length} study tasks completed`;
  }

  function renderGoals() {
    const list = section.querySelector("[data-growth-goals]");
    const currentWeek = weekKey();
    list.replaceChildren();
    section.querySelector("[data-growth-week-label]").textContent =
      `Week of ${new Date(`${currentWeek}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
    if (!state.weeklyGoals.length) showEmpty(list, "Set a weekly goal, then log each time you make progress.");

    state.weeklyGoals.forEach((goal) => {
      const item = document.createElement("li");
      item.className = "growth-goal-item";
      const heading = document.createElement("div");
      heading.className = "growth-goal-heading";
      const title = document.createElement("strong");
      title.textContent = goal.title;
      const count = document.createElement("span");
      count.textContent = `${goal.progress} / ${goal.target}`;
      heading.append(title, count);

      const track = document.createElement("div");
      track.className = "growth-progress-track";
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", `${goal.title} progress`);
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", String(goal.target));
      track.setAttribute("aria-valuenow", String(goal.progress));
      const fill = document.createElement("span");
      fill.style.width = `${Math.min(100, (goal.progress / goal.target) * 100)}%`;
      track.append(fill);

      const controls = document.createElement("div");
      controls.className = "growth-goal-controls";
      if (goal.progress < goal.target) {
        const progressButton = document.createElement("button");
        progressButton.type = "button";
        progressButton.className = "btn btn-secondary btn-sm";
        progressButton.dataset.growthAction = "goal-progress";
        progressButton.dataset.growthId = goal.id;
        progressButton.textContent = "Log progress";
        controls.append(progressButton);
      } else {
        const completed = document.createElement("span");
        completed.className = "growth-goal-complete";
        completed.textContent = "Goal complete!";
        controls.append(completed);
      }
      controls.append(removeButton("remove-goal", goal.id, goal.title));
      item.append(heading, track, controls);
      list.append(item);
    });
  }

  function getStreaks() {
    const dates = [...new Set(state.activityDays)].sort();
    if (!dates.length) return { current: 0, best: 0 };
    const dayNumber = (key) => {
      const [year, month, day] = key.split("-").map(Number);
      return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
    };
    let best = 1;
    let run = 1;
    for (let index = 1; index < dates.length; index += 1) {
      if (dayNumber(dates[index]) - dayNumber(dates[index - 1]) === 1) {
        run += 1;
        best = Math.max(best, run);
      } else {
        run = 1;
      }
    }
    const todayNumber = dayNumber(dateKey());
    const latestNumber = dayNumber(dates[dates.length - 1]);
    if (todayNumber - latestNumber > 1) return { current: 0, best };
    let current = 1;
    for (let index = dates.length - 1; index > 0; index -= 1) {
      if (dayNumber(dates[index]) - dayNumber(dates[index - 1]) !== 1) break;
      current += 1;
    }
    return { current, best };
  }

  function renderAchievements() {
    const streaks = getStreaks();
    const learning = readLearningProgressData();
    section.querySelector("[data-growth-current-streak]").textContent =
      `${streaks.current} ${streaks.current === 1 ? "day" : "days"}`;
    section.querySelector("[data-growth-best-streak]").textContent =
      `${streaks.best} ${streaks.best === 1 ? "day" : "days"}`;
    section.querySelector("[data-growth-completed-goals]").textContent =
      String(state.completedGoals.length);
    section.querySelector("[data-growth-points]").textContent = `${state.rewardPoints} pts`;

    const completedCount = state.completedGoals.length;
    const badges = [
      { title: "First goal", earned: completedCount >= 1 },
      { title: "Goal getter", earned: completedCount >= 5 },
      { title: "3-day streak", earned: streaks.best >= 3 },
      { title: "7-day streak", earned: streaks.best >= 7 },
      { title: "250 XP", earned: learning.xp >= 250 },
      { title: "Level finisher", earned: Boolean(learning.finishedLevel) },
    ];
    const badgeList = section.querySelector("[data-growth-badges]");
    badgeList.replaceChildren();
    badges.forEach((badge) => {
      const item = document.createElement("span");
      item.className = `growth-badge${badge.earned ? " is-earned" : ""}`;
      item.textContent = `${badge.earned ? "★" : "☆"} ${badge.title}`;
      badgeList.append(item);
    });

    const completedList = section.querySelector("[data-growth-completed-list]");
    completedList.replaceChildren();
    const recent = state.completedGoals.slice(-4).reverse();
    if (!recent.length) {
      showEmpty(completedList, "Your completed weekly goals will show up here.");
      return;
    }
    recent.forEach((goal) => {
      const item = document.createElement("li");
      item.className = "growth-completed-item";
      const title = document.createElement("span");
      title.textContent = goal.title;
      const date = document.createElement("time");
      date.dateTime = goal.date;
      date.textContent = new Date(`${goal.date}T00:00:00`)
        .toLocaleDateString(undefined, { month: "short", day: "numeric" });
      item.append(title, date);
      completedList.append(item);
    });
  }

  function render() {
    updateWeeklyGoals();
    renderHabits();
    renderTasks();
    renderGoals();
    renderHomeDashboard();
    renderAchievements();
    setStatus();
  }

  function addEntry(form, type) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = form.querySelector(`[name="${type}"]`);
      const title = input.value.trim();
      if (!title) {
        storageMessage = "Please enter a name before adding it.";
        setStatus();
        input.focus();
        return;
      }
      const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      if (type === "goal") {
        const target = Number(form.querySelector('[name="target"]').value);
        if (!Number.isSafeInteger(target) || target < 1 || target > 100) {
          storageMessage = "Choose a weekly goal target between 1 and 100.";
          setStatus();
          return;
        }
        state.weeklyGoals.push({
          id,
          title,
          target,
          progress: 0,
          weekKey: weekKey(),
          completedThisWeek: false,
        });
      } else if (type === "habit") {
        state.habits.push({ id, title });
      } else {
        state.tasks.push({ id, title, completed: false });
      }
      form.reset();
      saveState();
      render();
    });
  }

  function handleChange(event) {
    const checkbox = event.target;
    if (checkbox.matches("[data-growth-habit-check]")) {
      const id = checkbox.dataset.growthHabitCheck;
      const today = dateKey();
      const checked = new Set(state.habitChecks[today] || []);
      if (checkbox.checked) {
        checked.add(id);
        awardPoints(`habit:${today}:${id}`, 5);
      } else {
        checked.delete(id);
        revokePoints(`habit:${today}:${id}`, 5);
      }
      state.habitChecks[today] = [...checked];
    } else if (checkbox.matches("[data-growth-task-check]")) {
      const task = state.tasks.find((item) => item.id === checkbox.dataset.growthTaskCheck);
      if (!task) return;
      task.completed = checkbox.checked;
      if (checkbox.checked) {
        awardPoints(`task:${task.id}`, 10);
      } else {
        revokePoints(`task:${task.id}`, 10);
      }
    } else {
      return;
    }
    saveState();
    render();
  }

  function handleHomeDashboardChange(event) {
    const checkbox = event.target;
    if (checkbox.matches("[data-home-habit-check]")) {
      const id = checkbox.dataset.homeHabitCheck;
      if (!state.habits.some((habit) => habit.id === id)) return;
      const today = dateKey();
      const checked = new Set(state.habitChecks[today] || []);
      if (checkbox.checked) {
        checked.add(id);
        awardPoints(`habit:${today}:${id}`, 5);
      } else {
        checked.delete(id);
        revokePoints(`habit:${today}:${id}`, 5);
      }
      state.habitChecks[today] = [...checked];
    } else if (checkbox.matches("[data-home-task-check]")) {
      const task = state.tasks.find((item) => item.id === checkbox.dataset.homeTaskCheck);
      if (!task) return;
      task.completed = checkbox.checked;
      if (checkbox.checked) {
        awardPoints(`task:${task.id}`, 10);
      } else {
        revokePoints(`task:${task.id}`, 10);
      }
    } else {
      return;
    }
    saveState();
    render();
  }

  function handleClick(event) {
    const button = event.target.closest("[data-growth-action]");
    if (!button) return;
    const { growthAction: action, growthId: id } = button.dataset;
    if (action === "goal-progress") {
      const goal = state.weeklyGoals.find((item) => item.id === id);
      if (!goal || goal.progress >= goal.target) return;
      goal.progress += 1;
      awardPoints(`goal-progress:${goal.id}:${goal.weekKey}:${goal.progress}`, 5);
      if (goal.progress === goal.target && !goal.completedThisWeek) {
        goal.completedThisWeek = true;
        state.completedGoals.push({
          id: `${goal.id}:${goal.weekKey}`,
          title: goal.title,
          date: dateKey(),
        });
        awardPoints(`goal-completed:${goal.id}:${goal.weekKey}`, 20);
      }
    } else if (action === "remove-habit") {
      state.habits = state.habits.filter((item) => item.id !== id);
      Object.entries(state.habitChecks).forEach(([date, checked]) => {
        const index = checked.indexOf(id);
        if (index >= 0) {
          checked.splice(index, 1);
          revokePoints(`habit:${date}:${id}`, 5);
        }
      });
    } else if (action === "remove-task") {
      state.tasks = state.tasks.filter((item) => item.id !== id);
      revokePoints(`task:${id}`, 10);
    } else if (action === "remove-goal") {
      revokeRewardPrefix(`goal-progress:${id}:`, 5);
      revokeRewardPrefix(`goal-completed:${id}:`, 20);
      state.completedGoals = state.completedGoals.filter((goal) => !goal.id.startsWith(`${id}:`));
      state.weeklyGoals = state.weeklyGoals.filter((item) => item.id !== id);
    } else {
      return;
    }
    saveState();
    render();
  }

  addEntry(section.querySelector('[data-growth-form="habit"]'), "habit");
  addEntry(section.querySelector('[data-growth-form="task"]'), "task");
  addEntry(section.querySelector('[data-growth-form="goal"]'), "goal");
  section.addEventListener("change", handleChange);
  section.addEventListener("click", handleClick);
  homeDashboard?.addEventListener("change", handleHomeDashboardChange);
  window.addEventListener("leaplingo:daily-progress", () => {
    renderHomeDashboard();
    renderAchievements();
  });
  window.addEventListener("leaplingo:learning-activity", () => {
    if (recordActivity()) saveState();
    render();
  });
  window.addEventListener("leaplingo:study-time", (event) => {
    if (!Number.isSafeInteger(event.detail?.seconds) || event.detail.seconds < 0) return;
    studyTimeOutput.textContent = formatStudyTime(event.detail.seconds);
    setStatus();
  });
  window.addEventListener("storage", (event) => {
    if (!event.key
      || [lessonProgressKey, focusTimeKey, storageKey, vocabularyProgressKey].includes(event.key)) {
      render();
    }
  });
  window.addEventListener("hashchange", () => {
    if (["#home", "#daily-growth"].includes(window.location.hash)) render();
  });
  render();
})();
