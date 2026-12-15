(() => {
  "use strict";
  const config = window.LEAPLINGO_SUPABASE || {};
  const $ = (id) => document.getElementById(id);
  const signedOut = $("accountSignedOut"), signedIn = $("accountSignedIn");
  const message = $("accountMessage"), status = $("syncStatus");
  const configured = Boolean(config.url && config.anonKey && window.supabase?.createClient);
  if (!signedOut || !signedIn) return;

  if (!configured) {
    message.textContent = "Cloud accounts are not connected yet. Add your Supabase project URL and public anon key in supabase-config.js, then run the SQL in supabase/schema.sql.";
    ["accountSignUp","accountSignIn"].forEach(id => { const b=$(id); if(b) b.disabled=true; });
    return;
  }

  const client = window.supabase.createClient(config.url, config.anonKey);
  const STORAGE_KEY = "leaplingo-simple-progress-v2";
  let user = null, syncing = false, pendingTimer = null, applyingCloud = false;

  const say = (text) => { message.textContent = text; };
  const localState = () => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); }
    catch { return {}; }
  };
  const showSession = (session) => {
    user = session?.user || null;
    signedOut.hidden = Boolean(user);
    signedIn.hidden = !user;
    if (user) $("accountUserEmail").textContent = user.email || "Your account";
  };
  const mergeProgress = (local, cloud) => {
    const merged = {...cloud, ...local};
    merged.done = [...new Set([...(cloud.done||[]), ...(local.done||[])])];
    merged.words = [...new Set([...(cloud.words||[]), ...(local.words||[])])];
    merged.xp = Math.max(Number(cloud.xp)||0, Number(local.xp)||0);
    merged.streak = Math.max(Number(cloud.streak)||0, Number(local.streak)||0);
    merged.currentLessonId = local.currentLessonId || cloud.currentLessonId || "";
    merged.lessonSession = local.lessonSession || cloud.lessonSession || null;
    return merged;
  };
  const saveCloud = async () => {
    if (!user || syncing || applyingCloud) return;
    syncing = true;
    try {
      const payload = localState();
      const {error} = await client.from("learner_progress").upsert({
        user_id: user.id, progress: payload, updated_at: new Date().toISOString()
      }, {onConflict:"user_id"});
      if (error) throw error;
      status.textContent = "Synced just now.";
    } catch (err) {
      status.textContent = "Sync paused. Your progress is still saved on this device.";
      say(err.message || "Could not sync progress.");
    } finally { syncing = false; }
  };
  const queueSync = () => {
    if (!user || applyingCloud) return;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(saveCloud, 900);
  };
  const loadCloud = async () => {
    if (!user) return;
    status.textContent = "Checking your cloud progress…";
    try {
      const {data, error} = await client.from("learner_progress")
        .select("progress").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      const local = localState();
      if (data?.progress) {
        applyingCloud = true;
        const merged = mergeProgress(local, data.progress);
        const changed = JSON.stringify(merged) !== JSON.stringify(local);
        if (changed) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          // Reload once so the existing learning UI reads the merged state.
          window.location.reload();
          return;
        }
        status.textContent = "Your progress is up to date.";
      }
      await saveCloud();
      status.textContent = "Cloud account ready. Your progress is synced.";
    } catch (err) {
      status.textContent = "Could not load cloud progress. Local progress is safe.";
      say(err.message || "Cloud sync is unavailable.");
    }
  };
  const credentials = () => ({
    email: $("accountEmail").value.trim(),
    password: $("accountPassword").value
  });
  $("accountSignUp").addEventListener("click", async () => {
    const {email,password}=credentials();
    if (!email || password.length < 8) return say("Enter a valid email and a password with at least 8 characters.");
    say("Creating your account…");
    const {data,error}=await client.auth.signUp({email,password});
    if (error) return say(error.message);
    if (data.session) { showSession(data.session); await loadCloud(); }
    else say("Check your email for the confirmation link, then sign in here.");
  });
  $("accountSignIn").addEventListener("click", async () => {
    const {email,password}=credentials();
    if (!email || !password) return say("Enter your email and password.");
    say("Signing in…");
    const {data,error}=await client.auth.signInWithPassword({email,password});
    if (error) return say(error.message);
    showSession(data.session); await loadCloud();
  });
  $("accountSignOut").addEventListener("click", async () => {
    const {error}=await client.auth.signOut();
    if (error) return say(error.message);
    showSession(null); say("You are signed out. This device's saved progress remains here.");
  });
  window.addEventListener("leaplingo:progress", queueSync);
  client.auth.getSession().then(async ({data,error}) => {
    if (error) return say(error.message);
    showSession(data.session);
    if (data.session) await loadCloud();
  });
  client.auth.onAuthStateChange((_event, session) => {
    if (!session) showSession(null);
  });
})();
