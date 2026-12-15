(() => {
  "use strict";
  const courses = Array.isArray(window.LEAPLINGO_COURSES) ? window.LEAPLINGO_COURSES : [];
  const $ = (s, r=document) => r.querySelector(s);
  const screens = [...document.querySelectorAll(".screen")];
  const KEY = "leaplingo-simple-progress-v1";
  const oldKeys = ["leaplingo-learning-progress-v1"];
  const empty = {done:[], xp:0, hearts:5, streak:0, lastDay:"", words:[]};
  let state = load();
  let activeLesson = null, quiz = [], qIndex = 0, correctCount = 0, stage = "intro";
  function load(){
    try { const raw=JSON.parse(localStorage.getItem(KEY)||"null"); return raw && Array.isArray(raw.done) ? {...empty,...raw} : {...empty}; }
    catch { return {...empty}; }
  }
  function save(){ try{localStorage.setItem(KEY,JSON.stringify(state));}catch{} updateStats(); }
  function dayKey(){const d=new Date();return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;}
  function updateStats(){
    $("#xp").textContent=state.xp; $("#streak").textContent=state.streak;
    $("#profileXp").textContent=state.xp; $("#profileLessons").textContent=state.done.length; $("#profileWords").textContent=state.words.length;
  }
  function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2100);}
  function show(id){
    screens.forEach(s=>s.classList.toggle("active",s.id===id));
    document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("selected",b.dataset.screen===id));
    window.scrollTo({top:0,behavior:"smooth"});
    if(id==="home") renderPath(); if(id==="words") renderWords();
  }
  function allLessons(){return courses.flatMap(c=>c.lessons.map(l=>({...l,courseId:c.id,courseTitle:c.level})));}
  const lessons=allLessons();
  function unlocked(courseIndex){
    if(courseIndex===0)return true;
    const previous=courses[courseIndex-1];
    return previous.lessons.every(l=>state.done.includes(l.id));
  }
  function renderPath(){
    const wrap=$("#lessonPath");wrap.innerHTML="";
    courses.forEach((course,ci)=>{
      const open=unlocked(ci);
      const label=document.createElement("div");label.className="path-node";
      const card=document.createElement("div");card.className="lesson-node";card.style.cursor="default";
      const finished=course.lessons.filter(l=>state.done.includes(l.id)).length;
      card.innerHTML=`<div class="node-icon">${open?"🌱":"🔒"}</div><div class="node-copy"><strong>${course.level}</strong><small>${course.title} · ${finished}/${course.lessons.length} lessons</small></div><span class="node-state">${open?"OPEN":"LOCKED"}</span>`;
      label.append(card);wrap.append(label);
      if(!open)return;
      course.lessons.forEach((lesson,li)=>{
        const isDone=state.done.includes(lesson.id);
        const prev=li===0 || state.done.includes(course.lessons[li-1].id);
        const node=document.createElement("div");node.className="path-node";
        const btn=document.createElement("button");btn.className="lesson-node "+(isDone?"done":prev?"available":"");btn.disabled=!prev;
        btn.innerHTML=`<span class="node-icon">${isDone?"⭐":prev?"📘":"🔒"}</span><span class="node-copy"><strong>${lesson.title}</strong><small>${isDone?"Completed":prev?"Tap to start your lesson":"Complete the lesson above first"}</small></span><span class="node-state">${isDone?"✓":prev?"START":"🔒"}</span>`;
        btn.addEventListener("click",()=>startLesson(lesson));node.append(btn);wrap.append(node);
      });
    });
    const next=lessons.find(l=>!state.done.includes(l.id));
    $("#continueBtn").textContent=next?"Continue learning →":"Review your words →";
    $("#continueBtn").onclick=()=>next?startLesson(next):show("words");
    const current=courses.find((c,i)=>unlocked(i)&&c.lessons.some(l=>!state.done.includes(l.id)))||courses[courses.length-1];
    $("#currentLevel").textContent=current?.level||"A1 · Beginner";
  }
  function speak(text){
    if(!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)){toast("Audio is not supported in this browser.");return;}
    window.speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text);u.lang="en-US";u.rate=.82;u.pitch=1;
    const voices=window.speechSynthesis.getVoices();
    const voice=voices.find(v=>/^en[-_]US/i.test(v.lang))||voices.find(v=>/^en/i.test(v.lang));
    if(voice)u.voice=voice;
    u.onerror=()=>toast("Could not play audio. Please try again.");
    window.speechSynthesis.speak(u);
  }
  function startLesson(lesson){
    activeLesson=lesson;stage="intro";show("lesson");renderLesson();
  }
  function topProgress(step,total){$("#lessonProgress").style.width=`${Math.round(step/total*100)}%`;$("#lessonStep").textContent=`${step}/${total}`;}
  function renderLesson(){
    const box=$("#lessonContent");
    if(stage==="intro"){
      topProgress(1,3);
      box.innerHTML=`<article class="lesson-card"><p class="eyebrow">${activeLesson.level||courses.find(c=>c.lessons.some(l=>l.id===activeLesson.id))?.level||"A1 · BEGINNER"}</p><h1>${activeLesson.title}</h1><p>${activeLesson.explanation}</p><p class="arabic" lang="ar">${activeLesson.arabicExplanation}</p><div class="example">${activeLesson.model}<br><button class="listen" id="listenModel">🔊 Listen</button></div><p class="sub">First, learn these useful words. Take your time!</p><div class="action-row"><button class="primary" id="toWords">Learn words →</button></div></article>`;
      $("#listenModel").onclick=()=>speak(activeLesson.model);$("#toWords").onclick=()=>{stage="words";renderLesson();};
    }else if(stage==="words"){
      topProgress(2,3);
      const words=activeLesson.vocabulary||[];
      box.innerHTML=`<article class="lesson-card"><p class="eyebrow">STEP 2 · VOCABULARY</p><h1>Learn the words</h1><p class="sub">Tap the speaker to hear each word.</p><div id="lessonWords"></div><div class="action-row"><button class="primary" id="toQuiz">Practice →</button></div></article>`;
      const list=$("#lessonWords");
      words.forEach(w=>{const row=document.createElement("div");row.className="vocab-card";row.innerHTML=`<div><strong>${w.word}</strong><p class="arabic" lang="ar">${w.arabic}</p><p>${w.example}</p></div><button class="listen" type="button" aria-label="Listen to ${w.word}">🔊</button>`;row.querySelector("button").onclick=()=>speak(w.word);list.append(row);});
      $("#toQuiz").onclick=()=>{makeQuiz();stage="quiz";renderLesson();};
    }else{
      renderQuestion();
    }
  }
  function makeQuiz(){
    const words=activeLesson.vocabulary||[];
    quiz=words.slice(0,Math.min(5,words.length)).map((w,i)=>{
      const distractors=words.filter(x=>x!==w).sort(()=>Math.random()-.5).slice(0,3);
      const choices=[w,...distractors].sort(()=>Math.random()-.5);
      return {word:w,choices};
    });qIndex=0;correctCount=0;
  }
  function renderQuestion(){
    topProgress(3,3);
    const box=$("#lessonContent");
    if(qIndex>=quiz.length){finishLesson();return;}
    const q=quiz[qIndex];
    box.innerHTML=`<article class="lesson-card"><p class="eyebrow">STEP 3 · QUICK PRACTICE</p><h1>Choose the correct meaning</h1><div class="question">${q.word.word}</div><button class="listen" id="hearQuestion">🔊 Listen</button><div class="answers" id="answers"></div><p class="feedback" id="feedback" aria-live="polite"></p><div class="action-row"><button class="primary" id="nextQuestion" hidden>Continue →</button></div></article>`;
    $("#hearQuestion").onclick=()=>speak(q.word.word);
    q.choices.forEach(choice=>{
      const b=document.createElement("button");b.className="answer";b.textContent=choice.arabic;
      b.onclick=()=>{
        if($("#nextQuestion").hidden===false)return;
        const good=choice===q.word;
        b.classList.add(good?"correct":"wrong");
        if(good){correctCount++;state.xp+=10;$("#feedback").textContent="Excellent! Correct answer. ⭐";$("#feedback").className="feedback good";}
        else{$("#feedback").textContent=`Good try! The correct meaning is: ${q.word.arabic}`;$("#feedback").className="feedback bad";}
        [...$("#answers").children].forEach(x=>x.disabled=true);
        $("#nextQuestion").hidden=false;save();
      };
      $("#answers").append(b);
    });
    $("#nextQuestion").onclick=()=>{qIndex++;renderQuestion();};
  }
  function finishLesson(){
    const id=activeLesson.id;
    if(!state.done.includes(id)){
      state.done.push(id);state.xp+=25;
      const today=dayKey();
      if(state.lastDay!==today){
        const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);
        const yKey=`${yesterday.getFullYear()}-${yesterday.getMonth()+1}-${yesterday.getDate()}`;
        state.streak=state.lastDay===yKey?state.streak+1:1;state.lastDay=today;
      }
      (activeLesson.vocabulary||[]).forEach(w=>{if(!state.words.some(x=>x.word===w.word))state.words.push({word:w.word,arabic:w.arabic,example:w.example});});
      save();
    }
    const box=$("#lessonContent");
    box.innerHTML=`<article class="lesson-card" style="text-align:center"><div style="font-size:4rem">🎉🐸</div><p class="eyebrow">LESSON COMPLETE</p><h1>Excellent work!</h1><p>You finished <strong>${activeLesson.title}</strong>.</p><p class="arabic" lang="ar">أحسنت! أنهيت الدرس بنجاح.</p><div class="example">You earned ⭐ 25 points<br>You answered ${correctCount} of ${quiz.length} questions correctly.</div><button class="primary" id="backHome">Continue your journey →</button></article>`;
    $("#lessonProgress").style.width="100%";$("#lessonStep").textContent="Done";
    $("#backHome").onclick=()=>{show("home");renderPath();};
    updateStats();
  }
  function renderWords(){
    const box=$("#wordList");box.innerHTML="";
    if(!state.words.length){box.innerHTML='<p class="sub">Finish your first lesson and your learned words will appear here.</p>';return;}
    state.words.slice().reverse().forEach(w=>{const el=document.createElement("div");el.className="word-tile";el.innerHTML=`<strong>${w.word}</strong><p class="arabic" lang="ar">${w.arabic}</p><p>${w.example}</p><button class="listen">🔊 Listen</button>`;el.querySelector("button").onclick=()=>speak(w.word);box.append(el);});
  }
  $("#backPath").onclick=()=>{show("home");renderPath();};
  document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>show(b.dataset.screen)));
  $("#resetProgress").onclick=()=>{if(confirm("Are you sure you want to reset all your progress?")){state={...empty};save();renderPath();show("home");toast("Your progress has been reset.");}};
  if("speechSynthesis" in window){window.speechSynthesis.getVoices();window.speechSynthesis.onvoiceschanged=()=>window.speechSynthesis.getVoices();}
  updateStats();renderPath();
})();