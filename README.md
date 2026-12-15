# LeapLingo — simplified learning experience

LeapLingo has been reorganized around a simple, connected learning path.

## How learners use it
1. Open Home and tap **Start learning**.
2. Complete the lesson introduction.
3. Review the vocabulary and tap the speaker to hear English pronunciation.
4. Answer the short meaning quiz.
5. Earn points and unlock the next lesson.
6. Review learned words or check progress from the bottom navigation.

## Included
- Original LeapLingo purple and gold colors and official frog mascot.
- Six CEFR levels (A1–C2), 39 lessons and 390 vocabulary entries from the existing lesson data.
- Sequential lesson unlocking and local progress saving.
- Browser text-to-speech for words and example sentences.
- Mobile-first three-button navigation: Home, Words, Profile.

## Audio note
Pronunciation uses the browser's built-in Speech Synthesis voice. Audio works on supported browsers when the page is served over HTTPS (GitHub Pages is HTTPS). The learner must tap a speaker button to start playback. Available voices depend on the device and browser language settings.

## Publish on GitHub Pages
Replace these three files in the repository root:
- `index.html`
- `style.css`
- `script.js`

Keep the existing `lesson-data.js` and `images/leaplingo_mascot.png` files. Commit the changes, then wait for GitHub Pages to publish. Open the site and refresh it fully.

## Progress storage
Progress is saved in the current browser on the current device using localStorage. It does not sync between devices or browsers.
