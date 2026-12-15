(() => {
  "use strict";
  const courses = Array.isArray(window.LEAPLINGO_COURSES) ? window.LEAPLINGO_COURSES : [];
  const $ = (selector, root=document) => root.querySelector(selector);
  const screens = [...document.querySelectorAll(".screen")];
  const KEY = "leaplingo-simple-progress-v2";
  const LEGACY_KEYS = ["leaplingo-simple-progress-v1", "leaplingo-learning-progress-v1"];
  const empty = {done:[], xp:0, streak:0, lastDay:"", words:[], currentLessonId:"", lessonSession:null};
  const levelNotes = {
    a1:"Start with everyday words, introductions, numbers and simple requests.",
    a2:"Build everyday conversations and talk about familiar situations.",
    b1:"Share experiences, opinions and messages with growing confidence.",
    b2:"Communicate naturally in discussions, presentations and real situations.",
    c1:"Develop precise, flexible English for academic and professional settings.",
    c2:"Refine fluent communication, subtle meaning, style and advanced expression."
  };
  let state = load();
  let activeLesson = null, quiz = [], qIndex = 0, correctCount = 0, stage = "intro";
  const lessons = courses.flatMap(course => course.lessons.map(lesson => ({...lesson, courseId:course.id, courseTitle:course.level})));
  const totalLessons = lessons.length;

  function load(){
    try {
      let raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!raw) for (const key of LEGACY_KEYS) { raw = JSON.parse(localStorage.getItem(key) || "null"); if(raw) break; }
      // Migrate the earlier dashboard progress format as well as the previous app format.
      if (raw && !Array.isArray(raw.done) && raw.completed && typeof raw.completed === "object") {
        const migratedDone = Object.keys(raw.completed).filter(id => raw.completed[id] === true);
        raw = {...empty, done:migratedDone, xp:Number(raw.xp)||0, currentLessonId:typeof raw.lastLessonId === "string" ? raw.lastLessonId : ""};
      }
      if (!raw || !Array.isArray(raw.done)) return {...empty};
      return {...empty, ...raw, done:[...new Set(raw.done.filter(id => typeof id === "string"))], words:Array.isArray(raw.words)?raw.words:[], currentLessonId:typeof raw.currentLessonId==="string"?raw.currentLessonId:"", lessonSession:raw.lessonSession&&typeof raw.lessonSession==="object"?raw.lessonSession:null};
    } catch { return {...empty}; }
  }
  function save(){
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      // Keep the legacy dashboard summary in sync for older components still reading it.
      const completed = Object.fromEntries(state.done.map(id => [id, true]));
      localStorage.setItem("leaplingo-learning-progress-v1", JSON.stringify({completed, xp:state.xp, lastLessonId:state.currentLessonId || null, passedLevels:{}}));
    } catch {}
    updateStats();
  }
  function dayKey(){ const d=new Date(); return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`; }
  function updateStats(){
    $("#xp").textContent=state.xp; $("#streak").textContent=state.streak;
    $("#profileXp").textContent=state.xp; $("#profileLessons").textContent=state.done.length;
    $("#profileWords").textContent=state.words.length;
    $("#overallProgressText").textContent=`${state.done.length} of ${totalLessons} lessons`;
    $("#overallProgressFill").style.width=`${totalLessons?state.done.length/totalLessons*100:0}%`;
    const percent=totalLessons?Math.round(state.done.length/totalLessons*100):0;
    const ring=$("#homeProgressRing"); if(ring){ring.style.setProperty("--progress",`${percent}%`);$("#homeProgressPercent").textContent=`${percent}%`;$("#homeLessonsDone").textContent=state.done.length;$("#homeWordsDone").textContent=state.words.length;}
  }
  function toast(message){ const el=$("#toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2200); }
  function show(id){
    screens.forEach(screen=>screen.classList.toggle("active",screen.id===id));
    document.querySelectorAll(".nav-item").forEach(button=>button.classList.toggle("selected",button.dataset.screen===id));
    window.scrollTo({top:0,behavior:"smooth"});
    if(id==="home") renderPath(); if(id==="words") renderWords();
  }
  function levelCode(value){ return String(value||"").trim().slice(0,2).toUpperCase(); }
  function getPlacementIndex(){
    let placed = ""; try { placed = localStorage.getItem("leaplingo-placement-level") || ""; } catch {}
    return courses.findIndex(c=>levelCode(c.level)===levelCode(placed));
  }
  function isCourseUnlocked(index){
    const placedIndex = getPlacementIndex();
    if(placedIndex>=0 && index<=placedIndex) return true;
    return index===0 || courses[index-1].lessons.every(lesson=>state.done.includes(lesson.id));
  }
  function isLessonUnlocked(courseIndex, lessonIndex){
    if(!isCourseUnlocked(courseIndex)) return false;
    if(lessonIndex===0) return true;
    return state.done.includes(courses[courseIndex].lessons[lessonIndex-1].id);
  }
  function getNextLesson(){
    // Resume the last lesson the learner opened, unless it has already been completed.
    const saved = lessons.find(lesson=>lesson.id===state.currentLessonId && !state.done.includes(lesson.id));
    if(saved) return saved;
    const placedIndex=getPlacementIndex();
    const eligible=placedIndex>=0
      ? lessons.filter(lesson=>courses.findIndex(course=>course.level===lesson.courseTitle)>=placedIndex)
      : lessons;
    return eligible.find(lesson=>!state.done.includes(lesson.id)) || null;
  }
  function renderPath(){
    const wrap=$("#lessonPath"); wrap.innerHTML="";
    courses.forEach((course, courseIndex)=>{
      const open=isCourseUnlocked(courseIndex);
      const finished=course.lessons.filter(lesson=>state.done.includes(lesson.id)).length;
      const percent=Math.round(finished/course.lessons.length*100);
      const section=document.createElement("section"); section.className=`course-section ${open?"course-open":"course-locked"}`;
      const heading=document.createElement("div"); heading.className="course-heading";
      heading.innerHTML=`<div class="course-heading-main"><span class="course-symbol">${open?"🌱":"🔒"}</span><div><span class="course-level">${course.level}</span><h3>${course.title}</h3><p>${levelNotes[course.id]||"Keep learning and take the next step."}</p></div></div><span class="course-count">${finished}/${course.lessons.length}</span>`;
      const track=document.createElement("div"); track.className="course-track"; track.innerHTML=`<span style="width:${percent}%"></span>`;
      section.append(heading,track);
      if(open){
        const list=document.createElement("div"); list.className="course-lessons";
        course.lessons.forEach((lesson, lessonIndex)=>{
          const done=state.done.includes(lesson.id), available=isLessonUnlocked(courseIndex,lessonIndex);
          const button=document.createElement("button"); button.type="button"; button.className=`lesson-node ${done?"done":available?"available":"locked"}`; button.disabled=!available;
          const icon=done?"✓":available?"📘":"🔒";
          const status=done?"Completed":available?"Ready to start":"Complete the lesson above first";
          button.innerHTML=`<span class="node-icon">${icon}</span><span class="node-copy"><strong>${lesson.title}</strong><small>${status}</small></span><span class="node-state">${done?"DONE":available?"START":"LOCKED"}</span>`;
          if(available) button.addEventListener("click",()=>startLesson(lesson));
          list.append(button);
        });
        section.append(list);
      } else {
        const note=document.createElement("p"); note.className="locked-note"; note.textContent="Complete the previous level to unlock this level."; section.append(note);
      }
      wrap.append(section);
    });
    const next=getNextLesson();
    $("#continueBtn").innerHTML=next?`${state.done.length || state.lessonSession ? "Continue learning" : "Start learning"} <span>→</span>`:"Review your words <span>→</span>";
    const continueAction=()=>next?startLesson(next):show("words");
    $("#continueBtn").onclick=continueAction;
    const placementIndex=getPlacementIndex();
    const current=courses.find((course,index)=>index >= Math.max(0,placementIndex) && isCourseUnlocked(index) && course.lessons.some(lesson=>!state.done.includes(lesson.id)))||courses[courses.length-1];
    $("#currentLevel").textContent=current?.level||"A1 · Beginner";
    const roadmap=$("#homeLevelRoadmap"); if(roadmap){roadmap.innerHTML="";courses.forEach((course,index)=>{const open=isCourseUnlocked(index),active=course===current;const item=document.createElement("button");item.type="button";item.className=`roadmap-level ${active?"active":""} ${open?"":"locked"}`;item.setAttribute("aria-label",`${course.level} ${open?(active?"in progress":"unlocked"):"locked"}. View level`);item.innerHTML=`<strong>${course.level}</strong><small>${open?(active?"In progress":"Unlocked"):"🔒 Locked"}</small>`;item.addEventListener("click",()=>{const target=document.querySelectorAll(".course-section")[index];if(target){target.scrollIntoView({behavior:"smooth",block:"start"});target.classList.add("level-highlight");window.setTimeout(()=>target.classList.remove("level-highlight"),1300);}if(!open)toast(`${course.level} is locked. Complete the previous level to unlock it.`);});roadmap.append(item);});}
    updateStats();
  }
  function audioPrefs(){try{return JSON.parse(localStorage.getItem("leaplingo-audio-settings")||'{"gender":"female","speed":"0.85"}')}catch{return {gender:"female",speed:"0.85"}}}
  function speak(text, speedOverride){
    if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){toast("Audio is not supported in this browser.");return;}
    const prefs=audioPrefs(), voices=window.speechSynthesis.getVoices().filter(v=>/^en[-_]/i.test(v.lang));
    const gender=prefs.gender||"female";
    const voice=voices.find(v=>gender==="female"?/female|samantha|victoria|zira|karen|susan|moira|ava|aria/i.test(v.name):/male|daniel|david|alex|fred|james|guy|mark/i.test(v.name));
    window.speechSynthesis.cancel(); const utterance=new SpeechSynthesisUtterance(text);utterance.lang="en-US";utterance.rate=Number(speedOverride||prefs.speed||.85);utterance.pitch=1;
    if(voice)utterance.voice=voice;utterance.onerror=()=>toast("Audio could not play. Try another voice or browser.");window.speechSynthesis.speak(utterance);
  }

  function persistLessonSession(){
    if(!activeLesson || state.done.includes(activeLesson.id)) return;
    state.currentLessonId=activeLesson.id;
    state.lessonSession={lessonId:activeLesson.id,stage,qIndex,correctCount,quiz,answered:!!(state.lessonSession&&state.lessonSession.answered),answerCorrect:state.lessonSession?.answerCorrect??null};
    save();
  }
  function startLesson(lesson){
    const resume=state.lessonSession && state.lessonSession.lessonId===lesson.id && !state.done.includes(lesson.id);
    activeLesson=lesson;
    if(resume){
      stage=["intro","words","quiz"].includes(state.lessonSession.stage)?state.lessonSession.stage:"intro";
      qIndex=Number.isInteger(state.lessonSession.qIndex)?state.lessonSession.qIndex:0;
      correctCount=Number(state.lessonSession.correctCount)||0;
      quiz=Array.isArray(state.lessonSession.quiz)?state.lessonSession.quiz:[];
    } else {
      state.currentLessonId=lesson.id; stage="intro"; qIndex=0; correctCount=0; quiz=[];
      state.lessonSession={lessonId:lesson.id,stage:"intro",qIndex:0,correctCount:0,quiz:[],answered:false,answerCorrect:null};
      save();
    }
    show("lesson"); renderLesson();
  }
  function topProgress(step,total){ $("#lessonProgress").style.width=`${Math.round(step/total*100)}%`; $("#lessonStep").textContent=`${step}/${total}`; }
  function renderLesson(){
    const box=$("#lessonContent");
    if(stage==="intro"){
      topProgress(1,3);
      box.innerHTML=`<article class="lesson-card"><p class="eyebrow">${activeLesson.courseTitle||"YOUR LESSON"}</p><h1>${activeLesson.title}</h1><p>${activeLesson.explanation}</p><p class="arabic" lang="ar">${activeLesson.arabicExplanation}</p><div class="example">${activeLesson.model}<br><button class="listen" id="listenModel" type="button">🔊 Listen</button></div><p class="sub">First, learn these useful words. Take your time!</p><div class="action-row"><button class="primary" id="toWords" type="button">Learn words →</button></div></article>`;
      $("#listenModel").onclick=()=>speak(activeLesson.model); $("#toWords").onclick=()=>{stage="words";persistLessonSession();renderLesson();};
    } else if(stage==="words"){
      topProgress(2,3); const words=activeLesson.vocabulary||[];
      box.innerHTML=`<article class="lesson-card"><p class="eyebrow">STEP 2 · VOCABULARY</p><h1>Learn the words</h1><p class="sub">Read the meaning and example. Tap the speaker to listen.</p><div id="lessonWords"></div><div class="action-row"><button class="primary" id="toQuiz" type="button">Practice →</button></div></article>`;
      const list=$("#lessonWords");
      words.forEach(word=>{const row=document.createElement("div");row.className="vocab-card";row.innerHTML=`<div><strong>${word.word}</strong><p class="arabic" lang="ar">${word.arabic}</p><p>${word.example}</p></div><button class="listen" type="button" aria-label="Listen to ${word.word}">🔊</button>`;row.querySelector("button").onclick=()=>speak(word.word);list.append(row);});
      $("#toQuiz").onclick=()=>{makeQuiz();stage="quiz";persistLessonSession();renderLesson();};
    } else renderQuestion();
  }
  function makeQuiz(){
    const words=activeLesson.vocabulary||[]; const selected=words.slice(0,Math.min(5,words.length));
    quiz=selected.map((word,index)=>{
      if(index%2===1 && words.length>1){
        const isTrue=index%4===1; const meaning=isTrue?word:words.find(item=>item!==word);
        return {type:"truefalse",word,meaning,correct:isTrue};
      }
      const distractors=words.filter(item=>item!==word).sort(()=>Math.random()-.5).slice(0,3);
      return {type:"choice",word,choices:[word,...distractors].sort(()=>Math.random()-.5)};
    }); qIndex=0; correctCount=0; if(activeLesson){state.lessonSession={lessonId:activeLesson.id,stage:"quiz",qIndex,correctCount,quiz,answered:false,answerCorrect:null};save();}
  }
  function answerQuestion(correct,button){
    if($("#nextQuestion").hidden===false)return;
    if(correct){correctCount++;state.xp+=10;$("#feedback").textContent="Excellent! Correct answer. ⭐";$("#feedback").className="feedback good";}
    else {$("#feedback").textContent=`Good try! The correct meaning is: ${quiz[qIndex].word.arabic}`;$("#feedback").className="feedback bad";}
    if(button)button.classList.add(correct?"correct":"wrong");
    [...$("#answers").children].forEach(item=>item.disabled=true); $("#nextQuestion").hidden=false;
    state.lessonSession={lessonId:activeLesson.id,stage:"quiz",qIndex,correctCount,quiz,answered:true,answerCorrect:!!correct}; save();
  }
  function renderQuestion(){
    topProgress(3,3); if(qIndex>=quiz.length){finishLesson();return;}
    const q=quiz[qIndex], box=$("#lessonContent");
    box.innerHTML=`<article class="lesson-card"><p class="eyebrow">STEP 3 · QUICK PRACTICE · ${qIndex+1} OF ${quiz.length}</p><h1>${q.type==="choice"?"Choose the correct meaning":"True or false?"}</h1><div class="question">${q.type==="choice"?q.word.word:`${q.word.word} means “${q.meaning.arabic}”.`}</div><button class="listen" id="hearQuestion" type="button">🔊 Listen</button><div class="answers" id="answers"></div><p class="feedback" id="feedback" aria-live="polite"></p><div class="action-row"><button class="primary" id="nextQuestion" type="button" hidden>Continue →</button></div></article>`;
    $("#hearQuestion").onclick=()=>speak(q.word.word); const answers=$("#answers");
    if(q.type==="choice") q.choices.forEach(choice=>{const button=document.createElement("button");button.className="answer";button.textContent=choice.arabic;button.onclick=()=>answerQuestion(choice===q.word,button);answers.append(button);});
    else [true,false].forEach(value=>{const button=document.createElement("button");button.className="answer";button.textContent=value?"True":"False";button.onclick=()=>answerQuestion(value===q.correct,button);answers.append(button);});
    const savedAnswer=state.lessonSession&&state.lessonSession.lessonId===activeLesson.id&&state.lessonSession.qIndex===qIndex&&state.lessonSession.answered;
    if(savedAnswer){
      [...answers.children].forEach(item=>{item.disabled=true;});
      const fb=$("#feedback"); fb.textContent=state.lessonSession.answerCorrect?"Excellent! Correct answer. ⭐":`Good try! The correct meaning is: ${q.word.arabic}`;
      fb.className=`feedback ${state.lessonSession.answerCorrect?"good":"bad"}`;
      $("#nextQuestion").hidden=false;
    }
    $("#nextQuestion").onclick=()=>{qIndex++;state.lessonSession={lessonId:activeLesson.id,stage:"quiz",qIndex,correctCount,quiz,answered:false,answerCorrect:null};save();renderQuestion();};
  }
  function finishLesson(){
    const id=activeLesson.id;
    if(!state.done.includes(id)){
      state.done.push(id); state.xp+=25; const today=dayKey();
      if(state.lastDay!==today){const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);const yesterdayKey=`${yesterday.getFullYear()}-${yesterday.getMonth()+1}-${yesterday.getDate()}`;state.streak=state.lastDay===yesterdayKey?state.streak+1:1;state.lastDay=today;}
      (activeLesson.vocabulary||[]).forEach(word=>{if(!state.words.some(item=>item.word===word.word))state.words.push({word:word.word,arabic:word.arabic,example:word.example,level:activeLesson.courseTitle||"Lesson words"});});
    }
    // The next lesson follows the learner's placement level and the current course sequence.
    state.currentLessonId="";
    state.lessonSession=null;
    const nextLesson=getNextLesson();
    state.currentLessonId=nextLesson?nextLesson.id:"";
    save();
    const box=$("#lessonContent"); box.innerHTML=`<article class="lesson-card completion-card"><div class="completion-frog">🎉🐸</div><p class="eyebrow">LESSON COMPLETE</p><h1>Excellent work!</h1><p>You finished <strong>${activeLesson.title}</strong>.</p><p class="arabic" lang="ar">أحسنت! أنهيت الدرس بنجاح.</p><div class="example">You earned ⭐ 25 points<br>You answered ${correctCount} of ${quiz.length} questions correctly.</div><div class="action-row"><button class="primary" id="nextLessonBtn" type="button">Next lesson →</button><button class="secondary" id="backHome" type="button">Learning path</button></div></article>`;
    $("#lessonProgress").style.width="100%"; $("#lessonStep").textContent="Done";
    $("#nextLessonBtn").disabled=!nextLesson;$("#nextLessonBtn").textContent=nextLesson?"Next lesson →":"All lessons completed!";
    $("#nextLessonBtn").onclick=()=>nextLesson?startLesson(nextLesson):show("home");
    $("#backHome").onclick=()=>{show("home");renderPath();}; updateStats();
  }
  function renderWords(){
    const box=$("#wordList");box.innerHTML="";
    if(!state.words.length){box.innerHTML='<p class="sub">Finish a lesson to build your personal vocabulary collection. Words will be grouped here for easy review.</p>';return;}
    box.innerHTML='<div class="word-tools"><input id="myWordSearch" class="tool-input" placeholder="Search your words…"><select id="myWordLevel" class="tool-select"><option value="all">All lessons</option></select><span class="small-note">'+state.words.length+' saved words</span></div><div id="myWordGroups"></div>';
    const sel=box.querySelector('#myWordLevel'); [...new Set(state.words.map(w=>w.level||"Lesson words"))].forEach(l=>sel.insertAdjacentHTML('beforeend',`<option>${l}</option>`));
    const draw=()=>{const q=box.querySelector('#myWordSearch').value.toLowerCase(), l=sel.value; const arr=state.words.filter(w=>(l==='all'||(w.level||"Lesson words")===l)&&[w.word,w.arabic,w.example].join(' ').toLowerCase().includes(q));const groups={};arr.forEach(w=>(groups[w.level||"Lesson words"]??=[]).push(w));box.querySelector('#myWordGroups').innerHTML=Object.entries(groups).map(([name,ws])=>`<section class="word-group"><h2>${name} <small>${ws.length} words</small></h2><div class="word-grid">${ws.map(w=>`<article class="word-tile"><strong>${w.word}</strong><p class="arabic" lang="ar">${w.arabic||''}</p><p>${w.example||''}</p><button class="listen" data-word="${w.word.replace(/"/g,'&quot;')}">🔊 Listen</button></article>`).join('')}</div></section>`).join('')||'<p>No matching words. Try another search.</p>';box.querySelectorAll('[data-word]').forEach(b=>b.onclick=()=>speak(b.dataset.word));};box.querySelector('#myWordSearch').oninput=draw;sel.onchange=draw;draw();
  }
  $("#backPath").onclick=()=>{show("home");renderPath();};
  document.querySelectorAll(".nav-item").forEach(button=>button.addEventListener("click",()=>show(button.dataset.screen)));
  document.querySelectorAll("[data-open-screen]").forEach(button=>button.addEventListener("click",()=>show(button.dataset.openScreen)));
  document.querySelectorAll("[data-quick-action]").forEach(button=>button.addEventListener("click",()=>{
    const action=button.dataset.quickAction;
    if(action==="lessons"){show("home");document.querySelector(".learning-overview")?.scrollIntoView({behavior:"smooth",block:"start"});}
    if(action==="quizzes"){show("studio");document.querySelector('[data-tool="review"]')?.click();}
    if(action==="progress"){show("profile");}
    if(action==="confidence"){show("studio");document.querySelector('[data-tool="listening"]')?.click();}
  }));
  const voiceGender=$("#globalVoiceGender"),voiceSpeed=$("#globalVoiceSpeed");
  function syncAudioSettings(){const p=audioPrefs();if(voiceGender)voiceGender.value=p.gender||"female";if(voiceSpeed)voiceSpeed.value=p.speed||"0.85";}
  function saveAudioSettings(){try{localStorage.setItem("leaplingo-audio-settings",JSON.stringify({gender:voiceGender?.value||"female",speed:voiceSpeed?.value||"0.85"}));}catch{}}
  voiceGender?.addEventListener("change",saveAudioSettings);voiceSpeed?.addEventListener("change",saveAudioSettings);
  $("#testGlobalVoice")?.addEventListener("click",()=>{saveAudioSettings();speak("Hello! Welcome to LeapLingo. Let's learn English together.");});syncAudioSettings();
  const resetButton=$("#resetProgress"); if(resetButton) resetButton.onclick=()=>{if(confirm("Are you sure you want to reset all your progress on this device?")){state={...empty,done:[],words:[],currentLessonId:"",lessonSession:null};save();renderPath();show("home");toast("Your progress has been reset.");}};
  if("speechSynthesis" in window) window.speechSynthesis.getVoices();
  updateStats(); renderPath();
})();
