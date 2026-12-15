# LeapLingo

LeapLingo is a beginner-friendly English-learning website. It uses short lessons, Arabic vocabulary support, practice activities, progress tracking, and a focus timer to make daily learning approachable.

## Run the project

1. Download and extract the project folder.
2. Open `index.html` in a modern browser.
3. For the full Progressive Web App (PWA) and offline features, publish the folder on a static HTTPS host such as GitHub Pages. Service workers do not run from ordinary `file://` pages.

## Learning features

- Six learning levels: A1, A2, B1, B2, C1, and C2.
- 39 lessons with 10 vocabulary items per lesson.
- Arabic meanings, pronunciation guides, example sentences, and lesson explanations.
- Lesson practice and a five-question vocabulary quiz.
- Level completion tests; passing requires at least 7 out of 10.
- Sequential lesson and level unlocking.
- XP, coins, badges, stars, and progress indicators.
- Study Library sections for vocabulary, verbs, and grammar.
- Focus timer with session choices and saved timer state.
- Speech playback settings for voice and speed.
- Daily growth and reward tracking.
- Responsive layout and a service worker for supported offline use.

## Project files

- `index.html` — page structure and content sections.
- `style.css` — visual design and responsive styles.
- `lesson-data.js` — lesson explanations and vocabulary.
- `library-data.js` — study-library content.
- `script.js` — lessons, practice, quizzes, speech, progress, and focus timer.
- `daily-growth.js` — daily activity and growth tracking.
- `learning-libraries.js` — vocabulary, verbs, and grammar library interactions.
- `pwa.js`, `sw.js`, `manifest.webmanifest` — install/offline support.
- `images/leaplingo_mascot.png` — LeapLingo mascot.

## Important notes

- Learning progress and settings are stored in the browser's local storage. They are not synchronized between devices or browsers, and clearing browser data can erase them.
- Speech playback depends on the voices available in the user's browser and operating system.
- Speaking-recognition practice depends on browser support for the Web Speech recognition API. It may not be available in every browser or device.
- Offline/PWA behavior requires a supported browser and an HTTPS deployment (or localhost for development).
- The project is a static front-end application. It does not currently include user accounts, a cloud database, or cross-device progress synchronization.

## Verification performed

The JavaScript files passed Node.js syntax checks. Static checks found no duplicate HTML IDs, no broken local asset/script/style references, and no missing in-page anchor targets. The lesson data contains six levels, 39 uniquely identified lessons, and 10 complete vocabulary entries in each lesson.

A full interactive browser test was not performed in this environment. Before presenting, open the deployed site and manually try one lesson, its quiz, a level test, the Study Library filters, speech settings, the focus timer, and a page refresh to confirm saved progress.
