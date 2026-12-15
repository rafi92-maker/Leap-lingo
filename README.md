# LeapLingo — guided English learning

LeapLingo is a beginner-friendly English learning project with a clear, step-by-step study path.

## Learning plan
- **A1 · Beginner:** everyday English and simple communication (4 lessons).
- **A2 · Elementary:** familiar conversations and daily situations (5 lessons).
- **B1 · Intermediate:** experiences, opinions, travel, work and study (6 lessons).
- **B2 · Upper-intermediate:** discussions, presentations and natural communication (7 lessons).
- **C1 · Advanced:** academic and professional English (8 lessons).
- **C2 · Proficiency:** precision, nuance and advanced expression (9 lessons).

The course contains **39 lessons and 390 vocabulary entries** in the supplied lesson data. Each lesson includes an English explanation, Arabic support, a model sentence, vocabulary with Arabic meanings and examples, audio pronunciation through the browser, and a short practice quiz. Practice includes meaning choices and true/false questions.

## How learners use it
1. Start at A1 and open the first available lesson.
2. Read the short lesson explanation in English and Arabic.
3. Study the vocabulary and listen to the words.
4. Complete the quick practice.
5. Finish the lesson to unlock the next lesson; finish a level to unlock the next level.
6. Review learned words and see progress in Profile.

## Included
- LeapLingo purple and gold visual identity and official frog mascot.
- Mobile-friendly Home, Words and Profile navigation.
- Visible course progress and sequential lesson unlocking.
- Progress saved locally on the current browser/device.
- Creator introduction and Instagram/Facebook links.

## Audio and saved progress
Pronunciation uses the browser's built-in Speech Synthesis voice. Available voices depend on the device and browser. Progress is stored locally in the current browser and does not automatically sync to other devices.

## Publish with GitHub Pages
Upload the contents of this ZIP to the root of your GitHub repository, keeping the `images` folder and `.github` workflow folder in place. Commit the changes to the `main` branch and allow GitHub Pages to finish deploying. The ZIP does not publish to GitHub automatically.

## Learning Studio additions

The Learning Studio adds an optional placement check, level-filtered grammar lessons and verb library, review of words saved after completed lessons, listening comprehension, browser-supported speaking practice, a guided writing checklist, and printable level-completion certificates. These activities run locally in the browser. The placement check is an informal recommendation, not an official CEFR assessment; the writing activity is a basic checklist, not AI grammar correction. Speech recognition depends on browser support and microphone permission.


## Learning Studio improvements
- Listening now includes multiple passages and questions across levels, with replay and slow playback.
- Audio settings allow a preferred voice style (female/male where the device provides a matching voice) and slow/normal/fast playback.
- Placement results save a recommended level and unlock the learning path up to that level.
- Smart Review is organized into three progressive practice stages.
- Vocabulary Library and Verb Library can be filtered by CEFR level and searched.
- Certificates ask for the learner's name and open a print-ready certificate for completed levels.
- Speaking and Writing tiles are temporarily hidden while those features are being redesigned.
- My Words includes search and level grouping.
- Social links are Instagram and Facebook only; YouTube is not included.

Note: voice availability depends on the browser and operating system. Placement is an estimate, not an accredited CEFR assessment. Certificates are course-completion records, not externally accredited qualifications.


## Final refinement build
- Added Settings to the persistent bottom navigation (Home, Words, Studio, Profile, Settings).
- Centralized voice gender and speed preferences so lesson audio and Studio audio use the same saved settings.
- Listening practice now contains 10 distinct passages and questions for each CEFR level (A1–C2); slow playback uses an explicit slower speech rate.
- Placement recommendation unlocks the path through the assessed level and directs the learner to begin at that level.
- Certificate setup includes learner name, landscape/portrait, font, and three visual styles. The print stylesheet hides the print control from the printed/PDF output.
- Lesson completion offers a clear Next lesson action and a Learning path action. Speaking and Writing Studio tiles are removed for this build.

Audio voice availability depends on the voices installed by the user's browser/operating system. This build was syntax-checked and statically inspected; it has not been tested on every browser/device.


## Final repair notes

- Placement levels are normalized (A1–C2) so the recommended level correctly unlocks and becomes the starting point, even though course display labels include descriptions.
- Continue Learning resumes the last unfinished lesson and advances to the next unfinished lesson within the placement-based learning path.
- Completed lesson progress is synchronized to the legacy progress key so older progress summaries do not drift from the main app.
- Listening now presents two questions per passage: a passage-detail question and a word-recognition question. Each level contains 10 passages.
- Smart Review stages now use distinct tasks: meaning recognition, English-word recall, sentence completion, and typed spelling.
- The service-worker cache was versioned and now includes the Studio script; PWA registration and the web manifest are linked from the main page.

Progress and placement are stored locally in the browser on the device. They do not automatically sync between devices. Browser voice availability varies by device and browser.


## Learning progress and resume behavior

The learning flow saves progress automatically in the browser's local storage.
- Leaving an unfinished lesson resumes at the same step and question.
- An answered quiz question remains answered after reopening, so XP cannot be earned twice for it.
- Completing a lesson marks it complete and points Continue Learning to the next eligible lesson in the learner's placement path.
- Progress is stored per browser and device. It does not automatically sync between devices or browsers; use the same browser/profile and keep the project at the same location when running the local `index.html` file.
- Clearing browser data or resetting progress removes the local saved progress.


## Cloud accounts and cross-device sync (setup required)

The app includes an optional Supabase email/password account and learner-progress sync integration.
It is **not active until a project is configured**:

1. Create a Supabase project.
2. In `supabase-config.js`, set `url` to the project's Project URL and `anonKey` to its public anon key. The anon key is intended for browser use; never put a `service_role` key in this file.
3. Open the Supabase SQL Editor and run `supabase/schema.sql`.
4. In Supabase Authentication settings, configure email confirmation and the allowed site/redirect URLs for your deployed site.
5. Deploy the updated files over the existing GitHub Pages site and test sign-up, email confirmation, sign-in, sign-out, and progress sync on two devices.

Learner progress is stored in the `learner_progress` table. Row Level Security restricts each account to its own row. Until setup is complete, the app continues saving progress locally on the current browser/device. Cloud sync requires an internet connection.

This is an initial account/sync integration scaffold. It does not yet provide password reset UI, social login, server-side AI features, or conflict-resolution history. Test with non-critical sample progress before using it for real learner records.


## Signature Home and Navigation refresh
- Reworked the landing experience around the purple-and-gold LeapLingo brand and official frog mascot.
- Desktop navigation now uses four primary destinations: Home, Studio, Profile, and Settings.
- Mobile navigation uses the same four destinations in a compact bottom bar.
- Word Garden remains available as a Studio shortcut, so the primary navigation stays simple.
- Creator and social links are also visible in the Home footer; the About information remains in Profile.
- Rebuilt the service worker cache list and version to remove malformed duplicate entries from the previous build.

## Current integration status
- The Supabase account and sync code is a starter integration only. It requires a real Supabase project URL and public anon key in `supabase-config.js`, plus applying `supabase/schema.sql` and configuring the desired email-confirmation settings.
- No cloud project credentials are included in this ZIP. Cloud account creation and cross-device synchronization therefore remain inactive until setup is completed.
- The AI tutor, AI writing correction, and reliable pronunciation scoring are not implemented as connected AI services in this build.
- Validation performed for this build: JavaScript syntax checks with Node.js and ZIP integrity check. A real browser/device test and live Supabase authentication/sync test have not been performed.


## Local-first navigation update (v10)
- CEFR level chips are now keyboard-accessible buttons. Selecting a level scrolls to its course section; locked levels remain locked and show the unlock requirement.
- Hero shortcuts now work: Interactive Lessons opens the learning path, Fun Quizzes opens Smart Review, Track Progress opens Profile, and Build Confidence opens Listening practice.
- Cloud account creation and sync UI/scripts were removed; progress remains saved locally on this device. Cloud accounts and sync are deferred.
