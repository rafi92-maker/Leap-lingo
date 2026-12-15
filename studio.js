(() => {
  "use strict";
  const $ = (s, r=document) => r.querySelector(s);
  const panel = $("#studioPanel");
  const vocab = window.LEAPLINGO_VOCABULARY || [];
  const verbs = window.LEAPLINGO_VERBS || [];
  const grammar = window.LEAPLINGO_GRAMMAR || [];
  const levels = ["A1","A2","B1","B2","C1","C2"];
  const getProgress = () => { try { return JSON.parse(localStorage.getItem("leaplingo-simple-progress-v2") || "{}"); } catch { return {}; } };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const speak = (text) => {
    if (!window.speechSynthesis) { alert("Audio playback is not supported in this browser."); return; }
    const gender=$("#voiceGender")?.value || "female", rate=Number($("#voiceSpeed")?.value || .85);
    const voices=speechSynthesis.getVoices();
    const candidates=voices.filter(v=>/^en[-_]/i.test(v.lang));
    const voice=candidates.find(v=>gender==="female"?/female|samantha|victoria|zira|karen|susan|moira/i.test(v.name):/male|daniel|david|alex|fred|james/i.test(v.name)) || candidates[0];
    speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(text);u.lang="en-US";u.rate=rate;if(voice)u.voice=voice;speechSynthesis.speak(u);
  };
  function card(title, body="") { panel.innerHTML=`<article class="studio-activity"><h2>${title}</h2>${body}</article>`; }
  function levelSelect(id="toolLevel") { return `<label class="tool-label" for="${id}">Choose level</label><select id="${id}" class="tool-select">${levels.map(l=>`<option>${l}</option>`).join("")}</select>`; }
  function openTool(name) {
    if(name==="placement") return placement();
    if(name==="grammar") return grammarTool();
    if(name==="verbs") return verbsTool();
    if(name==="vocabulary") return vocabularyTool();
    if(name==="review") return reviewTool();
    if(name==="listening") return listeningTool();
    if(name==="speaking") return speakingTool();
    if(name==="writing") return writingTool();
    if(name==="certificate") return certificateTool();
  }
  function placement() {
    const pool=vocab.filter(w=>levels.includes(w.level));
    const qs=levels.flatMap(level=>pool.filter(w=>w.level===level).slice(0,3).map(w=>({w,level})));
    let i=0, scoreByLevel=Object.fromEntries(levels.map(l=>[l,0])), countByLevel=Object.fromEntries(levels.map(l=>[l,0]));
    function render(){
      if(i>=qs.length){
        let level="A1"; for(const l of levels){if(countByLevel[l]>=2 && scoreByLevel[l]>=2) level=l; else break;}
        try{localStorage.setItem("leaplingo-placement-level",level);}catch{}
        const desc={A1:"Beginner",A2:"Elementary",B1:"Intermediate",B2:"Upper-Intermediate",C1:"Advanced",C2:"Proficient"}[level];
        card("Your recommended starting level",`<div class="result-bubble">${level}</div><h3>${desc}</h3><p>You answered ${Object.values(scoreByLevel).reduce((a,b)=>a+b,0)} questions correctly. Your learning path is now unlocked up to ${level}. You can start there without completing every earlier level.</p><p class="tool-muted">This is an initial placement estimate. You can change your level later.</p><button class="primary" id="levelDone">Open my learning path</button>`);
        $("#levelDone").onclick=()=>{document.querySelector('[data-screen="home"]')?.click();};
        return;
      }
      const q=qs[i], choices=[q.w,...pool.filter(x=>x!==q.w).sort(()=>Math.random()-.5).slice(0,3)].sort(()=>Math.random()-.5);
      card(`Level check · ${i+1}/${qs.length}`,`<p>Choose the correct Arabic meaning:</p><h3 class="tool-question">${esc(q.w.word)}</h3><div class="tool-options">${choices.map((c,n)=>`<button class="tool-option" data-choice="${n}">${esc(c.arabic)}</button>`).join("")}</div><p class="tool-muted">Level: ${q.level} · Questions become more challenging.</p>`);
      panel.querySelectorAll("[data-choice]").forEach(b=>b.onclick=()=>{const ok=choices[Number(b.dataset.choice)]===q.w;if(ok)scoreByLevel[q.level]++;countByLevel[q.level]++;i++;render();});
    } render();
  }
  function grammarTool(){
    card("Grammar lessons",`${levelSelect()}<div id="grammarResults" class="tool-list"></div>`);
    const render=()=>{const level=$("#toolLevel").value;const list=grammar.filter(g=>g.level===level);$("#grammarResults").innerHTML=list.length?list.map(g=>`<details class="tool-detail"><summary><strong>${esc(g.title)}</strong><span>${esc(g.level)}</span></summary><p>${esc(g.explanation)}</p><p class="arabic" dir="rtl">${esc(g.explanationArabic)}</p>${(g.examples||[]).map(e=>`<div class="tool-example"><strong>${esc(e.english)}</strong><p class="arabic" dir="rtl">${esc(e.arabic)}</p><button class="listen" data-say="${esc(e.english)}">🔊 Listen</button></div>`).join("")}${(g.exercises||[]).map(e=>`<div class="tool-example"><strong>${esc(e.prompt)}</strong><p>${esc(e.options?.join(" · ")||"")}</p><details><summary>Show answer and explanation</summary><p><strong>${esc(e.answer)}</strong> — ${esc(e.explanation)}</p><p class="arabic" dir="rtl">${esc(e.explanationArabic)}</p></details></div>`).join("")}</details>`).join(""):`<p>No grammar lessons are listed for this level yet.</p>`;panel.querySelectorAll("[data-say]").forEach(b=>b.onclick=()=>speak(b.dataset.say));};$("#toolLevel").onchange=render;render();
  }
  function vocabularyTool(){
    card("Vocabulary library",`${levelSelect()}<input class="tool-input" id="vocabSearch" placeholder="Search English or Arabic…"><div id="vocabResults" class="tool-list"></div>`);
    const render=()=>{const l=$("#toolLevel").value,q=$("#vocabSearch").value.toLowerCase();const list=vocab.filter(w=>w.level===l&&[w.word,w.arabic,w.example].join(" ").toLowerCase().includes(q));$("#vocabResults").innerHTML=list.map(w=>`<div class="tool-verb"><div><strong>${esc(w.word)}</strong><p class="arabic" dir="rtl">${esc(w.arabic)}</p><small>${esc(w.example||"")}</small></div><button class="listen" data-say="${esc(w.word)}">🔊</button></div>`).join("")||"<p>No vocabulary found for this level.</p>";panel.querySelectorAll("[data-say]").forEach(b=>b.onclick=()=>speak(b.dataset.say));};$("#toolLevel").onchange=render;$("#vocabSearch").oninput=render;render();
  }
  function verbsTool(){
    card("Verb library",`${levelSelect()}<input class="tool-input" id="verbSearch" placeholder="Search a verb…"><div id="verbResults" class="tool-list"></div>`);
    const render=()=>{const l=$("#toolLevel").value, q=$("#verbSearch").value.toLowerCase();const list=verbs.filter(v=>v.level===l&&[v.base,v.pastSimple,v.pastParticiple,v.arabic].join(" ").toLowerCase().includes(q));$("#verbResults").innerHTML=list.map(v=>`<div class="tool-verb"><div><strong>${esc(v.base)}</strong><p>${esc(v.pastSimple)} · ${esc(v.pastParticiple)}</p><p class="arabic" dir="rtl">${esc(v.arabic)}</p><small>${esc(v.example||"")}</small></div><button class="listen" data-say="${esc(v.base)}">🔊</button></div>`).join("")||"<p>No verbs found.</p>";panel.querySelectorAll("[data-say]").forEach(b=>b.onclick=()=>speak(b.dataset.say));};$("#toolLevel").onchange=render;$("#verbSearch").oninput=render;render();
  }
  function reviewTool(){
    const p=getProgress(), words=Array.isArray(p.words)?p.words:[];
    if(!words.length){card("Smart Review","<p>Complete lessons to collect words. Then practise them in stages here.</p>");return;}
    const stages=[{name:"Stage 1 · Recognise",mode:"meaning"},{name:"Stage 2 · Remember",mode:"recall"},{name:"Stage 3 · Challenge",mode:"quiz"}];
    let stage=0,idx=0,score=0,queue=words.slice();
    function run(){
      if(idx>=queue.length){card("Stage complete",`<p>${stages[stage].name}</p><div class="result-bubble">${score}/${queue.length}</div><p>Correct answers</p>${stage<2?'<button class="primary" id="nextReviewStage">Start next stage →</button>':'<button class="primary" id="reviewRestart">Review again</button>'}`);$("#nextReviewStage")?.addEventListener("click",()=>{stage++;idx=0;score=0;run();});$("#reviewRestart")?.addEventListener("click",()=>{stage=0;idx=0;score=0;run();});return;}
      const w=queue[idx], opts=[w,...words.filter(x=>x!==w).sort(()=>Math.random()-.5).slice(0,3)];
      const question=stage===0?`Choose the meaning of <strong>${esc(w.word)}</strong>`:stage===1?`What does <strong>${esc(w.arabic)}</strong> mean?`:`Choose the correct word for <strong>${esc(w.arabic)}</strong>`;
      const options=stage===1?["I remember it","I need to practise"]:opts.map(x=>stage===0?x.arabic:x.word);
      card(`${stages[stage].name} · ${idx+1}/${queue.length}`,`<p>${question}</p>${stage===1?'<button class="listen" id="revealMeaning">Show English word</button><div id="reviewReveal"></div>':''}<div class="tool-options">${options.map((o,n)=>`<button class="tool-option" data-review="${n}">${esc(o)}</button>`).join("")}</div><p id="reviewFeedback" aria-live="polite"></p>`);
      $("#revealMeaning")?.addEventListener("click",()=>$("#reviewReveal").textContent=w.word);
      panel.querySelectorAll("[data-review]").forEach(btn=>btn.onclick=()=>{const n=Number(btn.dataset.review);let ok=stage===1?n===0:(stage===0?opts[n]===w:opts[n]===w);if(ok)score++;$("#reviewFeedback").textContent=ok?"Correct! 🌟":`The answer is ${w.word} — ${w.arabic}`;panel.querySelectorAll("[data-review]").forEach(x=>x.disabled=true);const next=document.createElement("button");next.className="primary";next.textContent="Next →";next.onclick=()=>{idx++;run();};panel.querySelector(".studio-activity").append(next);});
    } run();
  }
  function listeningTool(){
    const passages=[
      {level:"A1",text:"Hello. My name is Lina. I live in Toronto. I study English every day.",q:"Where does Lina live?",opts:["Toronto","London","Paris"],a:"Toronto"},
      {level:"A1",text:"Omar gets up at seven. He eats breakfast and walks to school.",q:"What time does Omar get up?",opts:["Six","Seven","Eight"],a:"Seven"},
      {level:"A2",text:"Maya went to the supermarket after work because she needed milk, bread and eggs.",q:"Why did Maya go to the supermarket?",opts:["To buy food","To meet a friend","To buy clothes"],a:"To buy food"},
      {level:"A2",text:"The train is delayed by fifteen minutes. Passengers should wait on platform three.",q:"How long is the delay?",opts:["Ten minutes","Fifteen minutes","Thirty minutes"],a:"Fifteen minutes"},
      {level:"B1",text:"The city is introducing more bike lanes to reduce traffic and encourage healthier travel.",q:"Why is the city adding bike lanes?",opts:["To reduce traffic","To increase parking","To close roads"],a:"To reduce traffic"},
      {level:"B2",text:"Although the proposal may be expensive at first, the long-term savings could outweigh the initial cost.",q:"What is the speaker suggesting?",opts:["The proposal may save money over time","The proposal has no cost","The plan should be cancelled"],a:"The proposal may save money over time"},
      {level:"C1",text:"The report argues that flexible working arrangements can improve retention, provided that teams maintain clear communication.",q:"What condition is important?",opts:["Clear communication","Longer meetings","Daily office attendance"],a:"Clear communication"}
    ];
    let level="A1",idx=0,score=0;
    function render(){
      const list=passages.filter(x=>levels.indexOf(x.level)<=levels.indexOf(level));
      const p=list[idx];
      if(!p){card("Listening level complete",`<div class="result-bubble">${score}/${list.length}</div><p>You completed the ${level} listening practice.</p><button class="primary" id="listenAgain">Try again</button>`);$("#listenAgain").onclick=()=>{idx=0;score=0;render();};return;}
      card("Listening practice",`${levelSelect()}<p>Listen to each short passage, then answer the question. You can replay the audio.</p><div class="tool-muted">Passage ${idx+1} of ${list.length} · ${p.level}</div><button class="primary" id="playPassage">▶ Play audio</button><button class="secondary" id="playSlow">🐢 Play slowly</button><h3 class="tool-question">${p.q}</h3><div class="tool-options">${p.opts.map(o=>`<button class="tool-option" data-answer="${esc(o)}">${esc(o)}</button>`).join("")}</div><p id="listenFeedback" aria-live="polite"></p>`);
      $("#toolLevel").value=level;$("#toolLevel").onchange=()=>{level=$("#toolLevel").value;idx=0;score=0;render();};
      $("#playPassage").onclick=()=>speak(p.text);$("#playSlow").onclick=()=>{const old=$("#voiceSpeed").value;$("#voiceSpeed").value="0.65";speak(p.text);$("#voiceSpeed").value=old;};
      panel.querySelectorAll("[data-answer]").forEach(btn=>btn.onclick=()=>{const ok=btn.dataset.answer===p.a;if(ok)score++;$("#listenFeedback").textContent=ok?"Correct! Well done.":`Good try. The correct answer is ${p.a}.`;panel.querySelectorAll("[data-answer]").forEach(x=>x.disabled=true);const next=document.createElement("button");next.className="primary";next.textContent=idx===list.length-1?"See results":"Next question →";next.onclick=()=>{idx++;render();};panel.querySelector(".studio-activity").append(next);});
    }render();
  }
  function speakingTool(){const sentence="Hello, my name is Rafi. I am learning English.";const supported=!!(window.SpeechRecognition||window.webkitSpeechRecognition);card("Speaking practice",`<p>Read this sentence aloud. Listen first, then use the microphone if your browser supports speech recognition.</p><div class="tool-example"><h3>${sentence}</h3><button class="listen" id="speakModel">🔊 Listen to model</button></div><button class="primary" id="recordSpeech">🎙️ Start speaking</button><p id="speechResult" aria-live="polite">${supported?"Microphone permission may be required.":"Speech recognition is not supported in this browser. You can still listen and practise aloud."}</p>`);$("#speakModel").onclick=()=>speak(sentence);$("#recordSpeech").onclick=()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){$("#speechResult").textContent="Speech recognition is unavailable here. Try a supported browser, or practise by repeating the model.";return;}const r=new SR();r.lang="en-US";r.interimResults=false;r.onresult=e=>{$("#speechResult").textContent=`You said: ${e.results[0][0].transcript}`;};r.onerror=e=>{$("#speechResult").textContent=`Microphone issue: ${e.error}. Check browser microphone permission.`;};r.start();};}
  function writingTool(){const prompt="Write 3–5 sentences introducing yourself. Include your name, where you live, and why you are learning English.";card("Writing practice",`<p>${prompt}</p><textarea class="tool-textarea" id="writingAnswer" rows="6" placeholder="Write your sentences here…"></textarea><div class="writing-actions"><button class="primary" id="checkWriting">Check my writing</button><span id="wordCount">0 words</span></div><div id="writingFeedback" aria-live="polite"></div>`);const area=$("#writingAnswer");area.oninput=()=>$("#wordCount").textContent=`${area.value.trim()?area.value.trim().split(/\s+/).length:0} words`;
    $("#checkWriting").onclick=()=>{const text=area.value.trim(),words=text?text.split(/\s+/):[],sentences=text.split(/[.!?]+/).filter(x=>x.trim()).length;const tips=[];if(words.length<15)tips.push("Try to write at least 15 words.");if(sentences<3)tips.push("Write at least 3 complete sentences.");if(!/[.!?]$/.test(text))tips.push("Add punctuation at the end.");if(!/\b(I|My|am|live|study|learn)\b/i.test(text))tips.push("Try using the prompt details: I, my, live, study or learn.");$("#writingFeedback").innerHTML=`<div class="tool-example"><strong>${tips.length?"Suggestions to improve":"Good effort! Your draft meets the basic practice checklist."}</strong><ul>${(tips.length?tips:["Read your sentences aloud.","Check spelling and capital letters."]).map(t=>`<li>${esc(t)}</li>`).join("")}</ul><p class="tool-muted">This is a basic self-check, not an automatic grammar correction.</p></div>`;};
  }
  function certificateTool(){
    const p=getProgress(),done=Array.isArray(p.done)?p.done:[],courses=window.LEAPLINGO_COURSES||[];
    const complete=courses.filter(c=>c.lessons.length&&c.lessons.every(l=>done.includes(l.id)));
    card("Level certificates",`<p>Enter the learner's name. A certificate becomes available after completing every lesson in a level.</p><label class="tool-label" for="certificateName">Student full name</label><input class="tool-input" id="certificateName" placeholder="Write the name as it should appear"><div id="certificateLevels" class="tool-list">${courses.map(c=>`<div class="tool-verb"><div><strong>${esc(c.level)} · ${esc(c.title)}</strong><p>${c.lessons.filter(l=>done.includes(l.id)).length}/${c.lessons.length} lessons completed</p></div><button class="secondary" data-cert="${esc(c.level)}" ${complete.includes(c)?"":"disabled"}>${complete.includes(c)?"Print":"Locked"}</button></div>`).join("")}</div><p class="tool-muted">Certificates are printable from your browser. They are course-completion certificates, not externally accredited qualifications.</p>`);
    panel.querySelectorAll("[data-cert]").forEach(btn=>btn.onclick=()=>{const name=$("#certificateName").value.trim();if(!name){$("#certificateName").focus();alert("Please enter the student's full name.");return;}const level=btn.dataset.cert;const w=window.open("","_blank","width=900,height=700");if(!w){alert("Allow pop-ups to print your certificate.");return;}w.document.write(`<html><head><title>LeapLingo Certificate</title><style>body{font-family:Arial,sans-serif;text-align:center;padding:65px;color:#32145f;border:14px double #d5a21e;margin:18px}h1{font-size:48px;color:#54208d}h2{font-size:36px} .name{font-size:42px;color:#b88700;border-bottom:2px solid #b88700;display:inline-block;padding:10px 45px}</style></head><body><h1>LeapLingo</h1><h2>CERTIFICATE OF COMPLETION</h2><p>This certificate is proudly presented to</p><div class="name">${esc(name)}</div><p>for successfully completing the ${esc(level)} English learning level.</p><p>Learn a Little. Leap a Lot.</p><p>${new Date().toLocaleDateString()}</p><button onclick="print()">Print certificate</button></body></html>`);w.document.close();});
  }
  $("#voiceGender")?.addEventListener("change",()=>{});
  $("#voiceSpeed")?.addEventListener("change",()=>{});
  document.querySelectorAll("[data-tool]").forEach(b=>b.addEventListener("click",()=>openTool(b.dataset.tool)));
  document.addEventListener("click",e=>{if(e.target.matches("[data-studio-back]"))panel.innerHTML='<div class="studio-welcome"><span>🐸</span><div><h2>Choose a learning tool</h2><p>Pick one of the activities above to begin.</p></div></div>';});
})();
