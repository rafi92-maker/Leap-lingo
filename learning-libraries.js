(() => {
  const vocabulary = window.LEAPLINGO_VOCABULARY;
  const verbs = window.LEAPLINGO_VERBS;
  const grammar = window.LEAPLINGO_GRAMMAR;
  const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const levelNames = {
    A1: "Beginner",
    A2: "Elementary",
    B1: "Intermediate",
    B2: "Upper Intermediate",
    C1: "Advanced",
    C2: "Proficiency",
  };

  if (!Array.isArray(vocabulary) || !Array.isArray(verbs) || !Array.isArray(grammar)) {
    throw new Error("The LeapLingo learning library data is missing.");
  }
  for (const [name, items] of [["vocabulary", vocabulary], ["verbs", verbs], ["grammar", grammar]]) {
    if (levels.some((level) => !items.some((item) => item.level === level))) {
      throw new Error(`The ${name} library must include all six CEFR levels.`);
    }
  }
  for (const level of levels.slice(0, 4)) {
    if (vocabulary.filter((item) => item.level === level).length < 30) {
      throw new Error(`The ${level} vocabulary library must include at least 30 words.`);
    }
  }
  if (verbs.length < 100) {
    throw new Error("The verb library must include at least 100 verbs.");
  }

  function getRequired(selector) {
    const element = document.querySelector(selector);
    if (!element) throw new Error(`The learning library control "${selector}" is missing.`);
    return element;
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function recordLearningActivity() {
    window.dispatchEvent(new Event("leaplingo:learning-activity"));
  }

  function setArabic(element, text) {
    element.textContent = text;
    element.lang = "ar";
    element.dir = "rtl";
  }

  function createOption(value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  }

  function shuffle(items) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
  }

  const mainSections = [...document.querySelectorAll("main > section")];
  const libraryPageIds = ["vocabulary", "verbs", "grammar"];
  const routedPageIds = [...libraryPageIds, "focus"];
  const routedPages = new Map(
    routedPageIds.map((id) => [id, getRequired(`#${id}`)]),
  );
  const main = getRequired("main");
  const originalTitle = document.title;
  const vocabSearch = getRequired("[data-vocab-search]");
  const vocabLevel = getRequired("[data-vocab-level]");
  const vocabTopic = getRequired("[data-vocab-topic]");
  const vocabGrid = getRequired("[data-vocab-grid]");
  const vocabCount = getRequired("[data-vocab-count]");
  const vocabStatus = getRequired("[data-vocab-status]");
  const verbsSearch = getRequired("[data-verbs-search]");
  const verbsLevel = getRequired("[data-verbs-level]");
  const verbsGrid = getRequired("[data-verbs-grid]");
  const verbsCount = getRequired("[data-verbs-count]");
  const verbQuizStart = getRequired("[data-verb-quiz-start]");
  const verbQuizStatus = getRequired("[data-verb-quiz-status]");
  const verbQuizArea = getRequired("[data-verb-quiz-area]");
  const grammarLevel = getRequired("[data-grammar-level]");
  const grammarList = getRequired("[data-grammar-list]");
  const grammarCount = getRequired("[data-grammar-count]");
  const audioStatuses = new Map(
    libraryPageIds.map((id) => [id, routedPages.get(id).querySelector("[data-audio-status]")]),
  );

  function renderPageFromHash() {
    const hashId = window.location.hash.slice(1);
    const activePage = routedPages.get(hashId);
    if (activeListenButton && activeListenButton.closest(".library-section") !== activePage) {
      const previousButton = activeListenButton;
      stopSpeech();
      setAudioStatus(previousButton, "Audio stopped because you left this page.");
    }
    mainSections.forEach((section) => {
      section.hidden = activePage
        ? section !== activePage
        : section.classList.contains("library-section") || section.id === "focus";
    });
    const pageTitle = activePage?.id === "focus"
      ? "Focus Timer"
      : activePage && `${activePage.id[0].toUpperCase()}${activePage.id.slice(1)}`;
    document.title = pageTitle ? `${pageTitle} · LeapLingo` : originalTitle;

    document.querySelectorAll(".nav-links a").forEach((link) => {
      const isCurrent = window.location.hash
        ? link.hash === window.location.hash
        : link.hash === "#home";
      link.classList.toggle("active", isCurrent);
      if (isCurrent) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    const scrollTarget = activePage || (hashId ? document.getElementById(hashId) : null);
    if (scrollTarget) {
      const scrollToTarget = () => scrollTarget.scrollIntoView({ block: "start" });
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(scrollToTarget);
      } else {
        scrollToTarget();
      }
    }
  }

  function listenButton(text, label, compact = false) {
    const button = createElement("button", "library-listen-button", compact ? "🔊" : "🔊 Listen");
    button.type = "button";
    button.dataset.libraryListen = "";
    button.dataset.listenText = text;
    button.dataset.listenLabel = label;
    button.dataset.listenCompact = String(compact);
    button.setAttribute("aria-label", `Listen to ${label}`);
    button.setAttribute("aria-pressed", "false");
    return button;
  }

  let activeListenButton = null;
  let activeUtterance = null;
  let activeSpeechToken = null;
  let cancelActiveSpeech = null;

  function setAudioStatus(button, message) {
    const section = button.closest(".library-section");
    const status = section && audioStatuses.get(section.id);
    if (status) status.textContent = message;
  }

  function resetActiveAudioButton() {
    if (!activeListenButton) return;
    activeListenButton.textContent = activeListenButton.dataset.listenCompact === "true" ? "🔊" : "🔊 Listen";
    activeListenButton.setAttribute("aria-pressed", "false");
    activeListenButton.setAttribute("aria-label", `Listen to ${activeListenButton.dataset.listenLabel}`);
    activeListenButton = null;
  }

  function stopSpeech() {
    const cancel = cancelActiveSpeech;
    activeSpeechToken = null;
    activeUtterance = null;
    cancelActiveSpeech = null;
    resetActiveAudioButton();
    try {
      if (cancel) cancel();
      else if (window.LEAPLINGO_SPEECH?.cancel) window.LEAPLINGO_SPEECH.cancel();
      else window.speechSynthesis?.cancel();
    } catch (error) {
      console.error("Unable to stop speech playback:", error);
    }
  }

  function finishLibraryAudio(button, token, message) {
    if (activeSpeechToken !== token) return;
    activeSpeechToken = null;
    activeUtterance = null;
    cancelActiveSpeech = null;
    resetActiveAudioButton();
    setAudioStatus(button, message);
  }

  function handleLibraryAudio(event) {
    const button = event.target.closest("[data-library-listen]");
    if (!button) return;
    if (activeListenButton === button) {
      stopSpeech();
      setAudioStatus(button, "Audio stopped.");
      return;
    }

    const sharedSpeech = window.LEAPLINGO_SPEECH;
    const synthesis = window.speechSynthesis;
    const hasBrowserSpeech = synthesis && typeof window.SpeechSynthesisUtterance === "function";
    if ((!sharedSpeech || typeof sharedSpeech.speak !== "function") && !hasBrowserSpeech) {
      setAudioStatus(button, "Speech playback is not available in this browser. You can still read the pronunciation.");
      return;
    }

    stopSpeech();
    const token = {};
    activeSpeechToken = token;
    activeListenButton = button;
    button.textContent = button.dataset.listenCompact === "true" ? "⏹" : "⏹ Stop";
    button.setAttribute("aria-pressed", "true");
    button.setAttribute("aria-label", `Stop listening to ${button.dataset.listenLabel}`);
    setAudioStatus(button, "Preparing English audio…");

    if (sharedSpeech && typeof sharedSpeech.speak === "function") {
      cancelActiveSpeech = () => sharedSpeech.cancel();
      try {
        sharedSpeech.speak(button.dataset.listenText, audioStatuses.get(button.closest(".library-section").id), (state) => {
          if (activeSpeechToken !== token) return;
          if (state === "start") setAudioStatus(button, "Playing English audio…");
          else if (state === "end") finishLibraryAudio(button, token, "Audio finished.");
          else if (state === "unavailable") {
            finishLibraryAudio(button, token, "Speech playback is not available in this browser. You can still read the pronunciation.");
          } else if (state === "error") {
            finishLibraryAudio(button, token, "Audio could not be played. Please try again or check your browser’s sound settings.");
          }
        });
      } catch (error) {
        finishLibraryAudio(button, token, "Audio could not be started. Please try again.");
        console.error("Unable to start shared speech playback:", error);
      }
      return;
    }

    let utterance;
    try {
      utterance = new window.SpeechSynthesisUtterance(button.dataset.listenText);
    } catch (error) {
      finishLibraryAudio(button, token, "Audio could not be prepared. Please try again.");
      console.error("Unable to prepare speech synthesis:", error);
      return;
    }
    utterance.lang = "en-US";
    utterance.rate = 0.85;
    activeUtterance = utterance;
    cancelActiveSpeech = () => synthesis.cancel();

    utterance.onstart = () => {
      if (activeSpeechToken === token) setAudioStatus(button, "Playing English audio…");
    };
    utterance.onend = () => {
      finishLibraryAudio(button, token, "Audio finished.");
    };
    utterance.onerror = (error) => {
      if (activeSpeechToken !== token) return;
      finishLibraryAudio(button, token, "Audio could not be played. Please try again or check your browser’s sound settings.");
      console.error("Speech synthesis playback failed:", error);
    };

    try {
      synthesis.speak(utterance);
    } catch (error) {
      finishLibraryAudio(button, token, "Audio could not be started. Please try again.");
      console.error("Unable to start speech synthesis:", error);
    }
  }

  const vocabularyStorageKey = "leaplingo-vocabulary-progress-v1";
  const vocabularyIds = new Set(vocabulary.map((item) => item.id));
  const learnedWords = new Set();
  let vocabularyStorageAvailable = true;
  let vocabularyStorageMessage = "";

  function loadLearnedWords() {
    let saved;
    try {
      saved = window.localStorage.getItem(vocabularyStorageKey);
    } catch (error) {
      vocabularyStorageAvailable = false;
      vocabularyStorageMessage = "Learned words cannot be loaded from this browser. You can still use the vocabulary library.";
      console.error("Unable to load learned vocabulary:", error);
      return;
    }
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== "string")) {
        throw new TypeError("Saved vocabulary progress must be a list of word IDs.");
      }
      parsed.filter((id) => vocabularyIds.has(id)).forEach((id) => learnedWords.add(id));
    } catch (error) {
      vocabularyStorageMessage = "Saved word progress could not be read. New vocabulary progress can still be saved.";
      console.error("Invalid saved vocabulary progress:", error);
    }
  }

  function saveLearnedWords() {
    if (!vocabularyStorageAvailable) {
      updateVocabularyStatus();
      return;
    }
    try {
      window.localStorage.setItem(vocabularyStorageKey, JSON.stringify([...learnedWords]));
      vocabularyStorageMessage = "";
    } catch (error) {
      vocabularyStorageAvailable = false;
      vocabularyStorageMessage = "Learned words could not be saved on this device. You can continue using the library.";
      console.error("Unable to save learned vocabulary:", error);
    }
    updateVocabularyStatus();
  }

  function updateVocabularyStatus() {
    const count = learnedWords.size;
    const learnedMessage = `${count} word${count === 1 ? "" : "s"} learned`;
    vocabStatus.textContent = vocabularyStorageMessage
      ? `${learnedMessage} · ${vocabularyStorageMessage}`
      : `${learnedMessage} · progress saves on this device`;
  }

  function updateTopicOptions() {
    const previousTopic = vocabTopic.value;
    const selectedLevel = vocabLevel.value;
    const topics = [...new Set(vocabulary
      .filter((item) => selectedLevel === "all" || item.level === selectedLevel)
      .map((item) => item.topic))].sort((a, b) => a.localeCompare(b));

    vocabTopic.replaceChildren(createOption("all", "All topics · كل الموضوعات"));
    topics.forEach((topic) => vocabTopic.append(createOption(topic, topic)));
    vocabTopic.value = topics.includes(previousTopic) ? previousTopic : "all";
  }

  function renderVocabulary() {
    const query = vocabSearch.value.trim().normalize("NFKC").toLocaleLowerCase();
    const selectedLevel = vocabLevel.value;
    const selectedTopic = vocabTopic.value;
    const visibleWords = vocabulary.filter((item) => {
      if (selectedLevel !== "all" && item.level !== selectedLevel) return false;
      if (selectedTopic !== "all" && item.topic !== selectedTopic) return false;
      if (!query) return true;
      return [
        item.word,
        item.arabic,
        item.pronunciation,
        item.example,
        item.exampleArabic,
        item.topic,
      ].some((value) => value.normalize("NFKC").toLocaleLowerCase().includes(query));
    });

    vocabGrid.replaceChildren();
    if (!visibleWords.length) {
      vocabGrid.append(createElement("p", "library-empty", "No words match those filters. Try another search or level."));
    }

    visibleWords.forEach((item) => {
      const learned = learnedWords.has(item.id);
      const card = createElement("article", `library-card vocabulary-card${learned ? " is-learned" : ""}`);
      const meta = createElement("div", "library-card-meta");
      meta.append(
        createElement("span", "library-level-tag", `${item.level} · ${levelNames[item.level]}`),
        createElement("span", "library-topic-tag", item.topic),
      );
      const wordRow = createElement("div", "library-word-row");
      const word = createElement("h3", "library-word", item.word);
      wordRow.append(word, listenButton(item.word, `word ${item.word}`));
      const meaning = createElement("p", "library-meaning");
      setArabic(meaning, item.arabic);
      const pronunciation = createElement("p", "library-pronunciation", `Pronunciation · ${item.pronunciation}`);
      const exampleRow = createElement("div", "library-example-row");
      const exampleLabel = createElement("span", "library-field-label", "Example");
      const example = createElement("p", "library-example", item.example);
      exampleRow.append(exampleLabel, example, listenButton(item.example, `example sentence for ${item.word}`));
      const exampleArabic = createElement("p", "library-example-arabic");
      setArabic(exampleArabic, item.exampleArabic);
      const button = createElement(
        "button",
        `btn btn-sm vocab-learn-button${learned ? " is-learned" : ""}`,
        learned ? "✓ Learned · تم التعلّم" : "Mark as learned · علّمت الكلمة",
      );
      button.type = "button";
      button.dataset.vocabToggle = item.id;
      button.setAttribute("aria-pressed", String(learned));
      card.append(meta, wordRow, meaning, pronunciation, exampleRow, exampleArabic, button);
      vocabGrid.append(card);
    });
    vocabCount.textContent = `Showing ${visibleWords.length} of ${vocabulary.length} words`;
    updateVocabularyStatus();
  }

  function renderVerbCard(item) {
    const card = createElement("article", "library-card verb-card");
    const meta = createElement("div", "library-card-meta");
    meta.append(createElement("span", "library-level-tag", `${item.level} · ${levelNames[item.level]}`));
    const titleRow = createElement("div", "library-word-row");
    const title = createElement("h3", "library-word", item.base);
    titleRow.append(title, listenButton(item.base, `verb ${item.base}`));
    const pronunciation = createElement("p", "library-pronunciation", `Pronunciation · ${item.pronunciation}`);
    const meaning = createElement("p", "library-meaning");
    setArabic(meaning, item.arabic);
    const forms = createElement("dl", "verb-forms");
    [
      ["Base form · المصدر", item.base],
      ["Past simple · الماضي", item.pastSimple],
      ["Past participle · التصريف الثالث", item.pastParticiple],
    ].forEach(([label, value], index) => {
      const group = createElement("div", "verb-form");
      const definition = createElement("dd");
      definition.append(createElement("span", "", value));
      if (index > 0) definition.append(listenButton(value, `${label.toLowerCase()} ${value}`, true));
      group.append(createElement("dt", "", label), definition);
      forms.append(group);
    });
    const exampleRow = createElement("div", "library-example-row");
    const exampleLabel = createElement("span", "library-field-label", "Example");
    const example = createElement("p", "library-example", item.example);
    exampleRow.append(exampleLabel, example, listenButton(item.example, `example sentence for ${item.base}`));
    const exampleArabic = createElement("p", "library-example-arabic");
    setArabic(exampleArabic, item.exampleArabic);
    card.append(meta, titleRow, pronunciation, meaning, forms, exampleRow, exampleArabic);
    return card;
  }

  function renderVerbs() {
    const query = verbsSearch.value.trim().normalize("NFKC").toLocaleLowerCase();
    const selectedLevel = verbsLevel.value;
    const visibleVerbs = verbs.filter((item) => {
      if (selectedLevel !== "all" && item.level !== selectedLevel) return false;
      if (!query) return true;
      return [
        item.base,
        item.pastSimple,
        item.pastParticiple,
        item.arabic,
        item.pronunciation,
        item.example,
        item.exampleArabic,
      ].some((value) => value.normalize("NFKC").toLocaleLowerCase().includes(query));
    });

    verbsGrid.replaceChildren();
    if (!visibleVerbs.length) {
      verbsGrid.append(createElement("p", "library-empty", "No verbs match those filters. Try another search or level."));
    }
    visibleVerbs.forEach((item) => verbsGrid.append(renderVerbCard(item)));
    verbsCount.textContent = `Showing ${visibleVerbs.length} of ${verbs.length} verbs`;
  }

  const verbQuizLength = 5;
  let verbQuiz = null;

  function createVerbQuestions() {
    const selectedLevel = verbsLevel.value;
    const pool = verbs.filter((item) => selectedLevel === "all" || item.level === selectedLevel);
    if (!pool.length) return [];
    const targets = shuffle(pool).slice(0, Math.min(verbQuizLength, pool.length));
    const allQuestions = targets.map((item, index) => {
      const form = index % 2 === 0 ? "pastSimple" : "pastParticiple";
      const formLabel = form === "pastSimple" ? "past simple · الماضي البسيط" : "past participle · التصريف الثالث";
      const answer = item[form];
      const distractors = shuffle([...new Set(verbs.map((verbItem) => verbItem[form]))])
        .filter((value) => value !== answer)
        .slice(0, 2);
      return {
        item,
        formLabel,
        answer,
        options: shuffle([answer, ...distractors]),
      };
    });
    while (allQuestions.length < verbQuizLength) {
      allQuestions.push(allQuestions[allQuestions.length % targets.length]);
    }
    return allQuestions;
  }

  function renderVerbQuiz() {
    verbQuizArea.replaceChildren();
    if (!verbQuiz) {
      verbQuizArea.hidden = true;
      verbQuizStatus.textContent = "Choose a level, then start when you are ready.";
      return;
    }
    verbQuizArea.hidden = false;
    if (verbQuiz.index >= verbQuiz.questions.length) {
      const result = createElement("div", "verb-quiz-result");
      result.append(
        createElement("strong", "", `${verbQuiz.score} / ${verbQuiz.questions.length}`),
        createElement("p", "", verbQuiz.score === verbQuiz.questions.length
          ? "Excellent work! · أحسنت!"
          : "Good practice! Review the forms and try another round. · تدريب جيد! راجع التصريفات وحاول مرة أخرى."),
      );
      verbQuizArea.append(result);
      verbQuizStatus.textContent = `Quiz complete · انتهى التحدي`;
      verbQuizStart.textContent = "Play another round";
      return;
    }

    const current = verbQuiz.questions[verbQuiz.index];
    verbQuiz.answered = false;
    verbQuizStatus.textContent = `Question ${verbQuiz.index + 1} of ${verbQuiz.questions.length} · Score ${verbQuiz.score}`;
    const question = createElement("p", "verb-quiz-question");
    question.textContent = `What is the ${current.formLabel} of “${current.item.base}” (${current.item.arabic})?`;
    const options = createElement("div", "verb-quiz-options");
    current.options.forEach((option, index) => {
      const button = createElement("button", "verb-quiz-option", option);
      button.type = "button";
      button.dataset.verbAnswer = String(index);
      options.append(button);
    });
    const feedback = createElement("p", "verb-quiz-feedback");
    feedback.dataset.verbQuizFeedback = "";
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    verbQuizArea.append(question, options, feedback);
  }

  function startVerbQuiz() {
    const questions = createVerbQuestions();
    if (!questions.length) {
      verbQuiz = null;
      verbQuizArea.hidden = false;
      verbQuizArea.replaceChildren(createElement("p", "library-empty", "There are no verbs for this level yet."));
      verbQuizStatus.textContent = "Unable to start the quiz.";
      return;
    }
    verbQuiz = { questions, index: 0, score: 0, answered: false };
    verbQuizStart.textContent = "Restart quiz";
    renderVerbQuiz();
  }

  function handleVerbQuizClick(event) {
    const answerButton = event.target.closest("[data-verb-answer]");
    if (answerButton && verbQuiz && !verbQuiz.answered) {
      const current = verbQuiz.questions[verbQuiz.index];
      const selectedIndex = Number(answerButton.dataset.verbAnswer);
      const selected = current.options[selectedIndex];
      const correct = selected === current.answer;
      verbQuiz.answered = true;
      if (correct) verbQuiz.score += 1;
      verbQuizArea.querySelectorAll("[data-verb-answer]").forEach((button) => {
        button.disabled = true;
        if (button.textContent === current.answer) button.classList.add("is-correct");
        if (button === answerButton && !correct) button.classList.add("is-incorrect");
      });
      const feedback = verbQuizArea.querySelector("[data-verb-quiz-feedback]");
      feedback.className = `verb-quiz-feedback ${correct ? "is-correct" : "is-incorrect"}`;
      feedback.textContent = correct
        ? "Correct! · صحيح"
        : `Try again next time. Correct answer: ${current.answer}. · الإجابة الصحيحة: ${current.answer}.`;
      const next = createElement("button", "btn btn-secondary btn-sm verb-quiz-next", "Next question · السؤال التالي");
      next.type = "button";
      next.dataset.verbQuizNext = "";
      verbQuizArea.append(next);
      return;
    }

    if (event.target.closest("[data-verb-quiz-next]") && verbQuiz?.answered) {
      if (verbQuiz.index === verbQuiz.questions.length - 1) {
        recordLearningActivity();
      }
      verbQuiz.index += 1;
      renderVerbQuiz();
    }
  }

  function renderGrammarExercise(rule, exerciseData, exerciseIndex) {
    const form = createElement("form", "grammar-exercise");
    form.dataset.grammarExercise = `${rule.id}-${exerciseIndex + 1}`;
    const fieldset = document.createElement("fieldset");
    const legend = createElement("legend", "", `${exerciseIndex + 1}. ${exerciseData.prompt}`);
    fieldset.append(legend);
    const choiceLabels = [];
    exerciseData.choices.forEach((choice, index) => {
      const label = createElement("label", "grammar-choice");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = form.dataset.grammarExercise;
      input.value = choice;
      const text = createElement("span", "", choice);
      label.append(input, text);
      fieldset.append(label);
      choiceLabels.push(label);
    });

    const controls = createElement("div", "grammar-exercise-controls");
    const hintButton = createElement("button", "btn btn-secondary btn-sm", "Show hint · تلميح");
    hintButton.type = "button";
    hintButton.setAttribute("aria-expanded", "false");
    const hint = createElement("p", "grammar-hint", exerciseData.hint);
    hint.hidden = true;
    const check = createElement("button", "btn btn-primary btn-sm", "Check answer · تحقّق من الإجابة");
    check.type = "submit";
    controls.append(hintButton, check);
    const feedback = createElement("p", "grammar-feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    form.append(fieldset, controls, hint, feedback);

    hintButton.addEventListener("click", () => {
      hint.hidden = !hint.hidden;
      hintButton.setAttribute("aria-expanded", String(!hint.hidden));
      hintButton.textContent = hint.hidden ? "Show hint · تلميح" : "Hide hint · إخفاء التلميح";
    });

    form.addEventListener("change", () => {
      feedback.textContent = "";
      feedback.className = "grammar-feedback";
      choiceLabels.forEach((label) => label.classList.remove("is-correct", "is-incorrect"));
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const selected = form.querySelector('input[type="radio"]:checked');
      choiceLabels.forEach((label) => label.classList.remove("is-correct", "is-incorrect"));
      if (!selected) {
        feedback.className = "grammar-feedback is-prompt";
        feedback.textContent = "Choose an answer first. · اختر إجابة أولًا.";
        return;
      }
      const isCorrect = selected.value === exerciseData.answer;
      const correctIndex = exerciseData.choices.indexOf(exerciseData.answer);
      if (correctIndex >= 0) choiceLabels[correctIndex].classList.add("is-correct");
      if (!isCorrect) selected.closest("label").classList.add("is-incorrect");
      feedback.className = `grammar-feedback ${isCorrect ? "is-correct" : "is-incorrect"}`;
      feedback.textContent = isCorrect
        ? `Correct! ${exerciseData.explanation} ${exerciseData.explanationArabic}`
        : `Try again. Correct answer: ${exerciseData.answer}. ${exerciseData.explanation} ${exerciseData.explanationArabic}`;
      recordLearningActivity();
    });

    return form;
  }

  function renderGrammarLesson(rule) {
    const details = createElement("details", "grammar-lesson");
    const summary = document.createElement("summary");
    const summaryMeta = createElement("div", "grammar-summary-meta");
    summaryMeta.append(
      createElement("span", "library-level-tag", `${rule.level} · ${levelNames[rule.level]}`),
      createElement("strong", "grammar-lesson-title", rule.title),
    );
    const arabicTitle = createElement("span", "grammar-title-arabic");
    setArabic(arabicTitle, rule.titleArabic);
    summary.append(summaryMeta, arabicTitle);

    const body = createElement("div", "grammar-lesson-body");
    const explanations = createElement("div", "grammar-explanations");
    explanations.append(
      createElement("p", "grammar-explanation", rule.explanation),
    );
    const explanationArabic = createElement("p", "grammar-explanation grammar-explanation-arabic");
    setArabic(explanationArabic, rule.explanationArabic);
    explanations.append(explanationArabic);
    const examples = createElement("div", "grammar-examples");
    rule.examples.forEach((exampleData) => {
      const example = createElement("article", "grammar-example");
      const englishRow = createElement("div", "grammar-example-english-row");
      englishRow.append(
        createElement("p", "grammar-example-english", exampleData.english),
        listenButton(exampleData.english, "grammar example"),
      );
      example.append(englishRow);
      const arabic = createElement("p", "grammar-example-arabic");
      setArabic(arabic, exampleData.arabic);
      example.append(arabic);
      examples.append(example);
    });
    const exerciseHeading = createElement("h4", "grammar-practice-heading", "Try it · جرّب");
    const exercises = createElement("div", "grammar-exercises");
    rule.exercises.forEach((exerciseData, index) => {
      exercises.append(renderGrammarExercise(rule, exerciseData, index));
    });
    body.append(explanations, examples, exerciseHeading, exercises);
    details.append(summary, body);
    return details;
  }

  function renderGrammar() {
    const selectedLevel = grammarLevel.value;
    const visibleRules = grammar.filter((rule) => selectedLevel === "all" || rule.level === selectedLevel);
    grammarList.replaceChildren();
    if (!visibleRules.length) {
      grammarList.append(createElement("p", "library-empty", "No grammar lessons are available at this level yet."));
    }
    visibleRules.forEach((rule) => grammarList.append(renderGrammarLesson(rule)));
    grammarCount.textContent = `${visibleRules.length} grammar lessons · ${visibleRules.reduce((total, rule) => total + rule.exercises.length, 0)} practice questions`;
  }

  loadLearnedWords();
  updateTopicOptions();
  renderVocabulary();
  renderVerbs();
  renderGrammar();
  renderVerbQuiz();

  vocabSearch.addEventListener("input", renderVocabulary);
  vocabLevel.addEventListener("change", () => {
    updateTopicOptions();
    renderVocabulary();
  });
  vocabTopic.addEventListener("change", renderVocabulary);
  vocabGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-vocab-toggle]");
    if (!button) return;
    const id = button.dataset.vocabToggle;
    if (!vocabularyIds.has(id)) return;
    const markingLearned = !learnedWords.has(id);
    if (markingLearned) learnedWords.add(id);
    else learnedWords.delete(id);
    saveLearnedWords();
    if (markingLearned) recordLearningActivity();
    renderVocabulary();
  });

  verbsSearch.addEventListener("input", renderVerbs);
  verbsLevel.addEventListener("change", () => {
    renderVerbs();
    verbQuiz = null;
    verbQuizStart.textContent = "Start a 5-question quiz";
    renderVerbQuiz();
  });
  verbQuizStart.addEventListener("click", startVerbQuiz);
  verbQuizArea.addEventListener("click", handleVerbQuizClick);
  grammarLevel.addEventListener("change", renderGrammar);
  main.addEventListener("click", handleLibraryAudio);
  window.addEventListener("hashchange", renderPageFromHash);
  renderPageFromHash();

  const menuLibraryLinks = document.querySelectorAll(".nav-library-menu a");
  menuLibraryLinks.forEach((link) => {
    link.addEventListener("click", () => {
      link.closest(".nav-library")?.querySelector("details")?.removeAttribute("open");
    });
  });
})();
