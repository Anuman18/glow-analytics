import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain, Sparkles, LogOut, LayoutDashboard, MessageSquareHeart, History,
  User as UserIcon, Lightbulb, Activity, Heart, AlertTriangle, Loader2,
  Mail, Lock, Eye, EyeOff, Send, Trash2, TrendingUp, Music, Moon, BookOpen,
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, AreaChart, Area, BarChart, Bar,
  PieChart, Pie, Cell, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import type { Session } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

export const Route = createFileRoute("/")({ component: App });

// ---------- Types ----------
type Emotion = "Happy" | "Sad" | "Angry" | "Anxiety" | "Neutral" | "High Risk";
type Entry = {
  id: string;
  text: string;
  emotion: Emotion;
  confidence: number;
  risk: number;
  stress: number;
  summary: string;
  created_at: string;
};

const EMOTION_META: Record<Emotion, { color: string; emoji: string; ring: string }> = {
  Happy:      { color: "#22d3ee", emoji: "😄", ring: "from-cyan-400 to-emerald-400" },
  Sad:        { color: "#60a5fa", emoji: "😔", ring: "from-blue-400 to-indigo-500" },
  Angry:      { color: "#fb7185", emoji: "😠", ring: "from-rose-400 to-orange-500" },
  Anxiety:    { color: "#f59e0b", emoji: "😰", ring: "from-amber-400 to-yellow-500" },
  Neutral:    { color: "#a78bfa", emoji: "😐", ring: "from-violet-400 to-fuchsia-500" },
  "High Risk":{ color: "#ef4444", emoji: "🆘", ring: "from-red-500 to-pink-600" },
};

// ---------- Prediction (keyword scoring) ----------
const LEXICON: Record<Emotion, string[]> = {
  Happy: ["amazing","great","happy","joy","love","wonderful","grateful","excited","awesome","calm","peace","content","blessed","smile"],
  Sad: ["sad","lonely","tired","empty","cry","crying","alone","miss","hurt","down","broken","blue","unloved"],
  Angry: ["angry","frustrated","mad","hate","furious","annoyed","rage","pissed","irritated"],
  Anxiety: ["anxious","worried","overthinking","stress","stressed","nervous","panic","scared","afraid","tense","overwhelmed","pressure","future"],
  Neutral: ["okay","fine","normal","alright","whatever","meh","usual"],
  "High Risk": ["hopeless","worthless","giving up","give up","suicide","kill myself","end it","no point","want to die","cant go on","can't go on","nothing matters","no reason"],
};

function predict(text: string): Omit<Entry, "id" | "created_at"> {
  const t = " " + text.toLowerCase() + " ";
  const scores: Record<Emotion, number> = { Happy:0, Sad:0, Angry:0, Anxiety:0, Neutral:0, "High Risk":0 };
  (Object.keys(LEXICON) as Emotion[]).forEach(em => {
    LEXICON[em].forEach(k => { if (t.includes(k)) scores[em] += em === "High Risk" ? 3 : 1; });
  });
  // tricky / masked
  if (/(smile|laugh).*(broken|cry|inside|alone|empty)/.test(t) || /outside.*inside/.test(t)) {
    scores.Sad += 2; scores.Anxiety += 1;
  }
  let emotion: Emotion = "Neutral";
  let max = 0;
  (Object.keys(scores) as Emotion[]).forEach(em => { if (scores[em] > max) { max = scores[em]; emotion = em; } });
  if (max === 0) emotion = "Neutral";

  const total = Math.max(1, Object.values(scores).reduce((a,b)=>a+b,0));
  const confidence = Math.min(99, Math.round(40 + (max / total) * 60));
  const stressBase = scores.Anxiety * 18 + scores.Sad * 8 + scores.Angry * 10 + scores["High Risk"] * 20;
  const stress = Math.min(99, Math.max(8, stressBase + ((emotion as Emotion) === "Happy" ? -10 : 12)));
  const riskBase = scores["High Risk"] * 30 + scores.Sad * 6 + scores.Anxiety * 5;
  const risk = Math.min(99, Math.max(4, (emotion as Emotion) === "High Risk" ? Math.max(70, riskBase) : riskBase));

  const summaries: Record<Emotion, string> = {
    Happy: "Positive affect detected. Your language signals optimism and emotional balance — keep nurturing the rituals that got you here.",
    Sad: "Signals of low mood and emotional fatigue. Be gentle with yourself; small grounding actions can help shift the wave.",
    Angry: "Heightened irritation patterns. Channel the energy through movement or expressive writing before responding.",
    Anxiety: "Mental loops and future-focused worry are surfacing. A 4-7-8 breath cycle can interrupt the spiral.",
    Neutral: "Emotional state appears regulated. A good moment for reflection, planning, or creative output.",
    "High Risk": "Concerning language detected. You don't have to navigate this alone — please reach out to someone you trust or a crisis line now.",
  };
  return { text, emotion, confidence, risk, stress, summary: summaries[emotion] };
}

function recommendationsFor(em: Emotion): { icon: any; title: string; body: string }[] {
  const base = {
    Happy: [
      { icon: Sparkles, title: "Capture the moment", body: "Journal 3 things sparking joy to anchor this state." },
      { icon: TrendingUp, title: "Compound it", body: "Share your energy — a kind message to someone today." },
      { icon: Music, title: "Upbeat playlist", body: "Lock in the mood with rhythm — 20 min of music + movement." },
    ],
    Sad: [
      { icon: Moon, title: "Restorative sleep", body: "Wind down 60 min before bed; no screens, dim lights." },
      { icon: Heart, title: "Connect", body: "Text one person you trust. Five words is enough." },
      { icon: Music, title: "Soft soundscape", body: "Lo-fi or ambient piano for 15 minutes of decompression." },
    ],
    Angry: [
      { icon: Activity, title: "Move it out", body: "10 min brisk walk or 30 push-ups to discharge cortisol." },
      { icon: BookOpen, title: "Expressive writing", body: "Brain-dump unedited for 5 min, then close the page." },
      { icon: Lightbulb, title: "Reframe", body: "Ask: what need of mine isn't being met right now?" },
    ],
    Anxiety: [
      { icon: Brain, title: "Box breathing", body: "4-4-4-4 cycle for 2 minutes to downshift your nervous system." },
      { icon: BookOpen, title: "Worry parking", body: "Write the worry + earliest moment you can act on it." },
      { icon: Moon, title: "Sleep hygiene", body: "Caffeine cutoff 8h before bed; magnesium can help." },
    ],
    Neutral: [
      { icon: Lightbulb, title: "Deep work", body: "Stable baseline — perfect for 90 min of focused output." },
      { icon: BookOpen, title: "Read & reflect", body: "10 pages of something nourishing today." },
      { icon: Activity, title: "Light cardio", body: "Maintain your baseline with 20 min of zone-2 movement." },
    ],
    "High Risk": [
      { icon: AlertTriangle, title: "Reach out now", body: "Call/text 988 (US) or your local crisis line. You matter." },
      { icon: Heart, title: "Tell one person", body: "Share with someone you trust — you don't have to be alone." },
      { icon: Brain, title: "Ground in the room", body: "Name 5 things you see, 4 you feel, 3 you hear, 2 you smell, 1 you taste." },
    ],
  };
  return base[em];
}

// ---------- Root ----------
function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <div className="min-h-screen text-foreground relative overflow-hidden">
      <BackgroundOrbs />
      <Toaster theme="dark" position="top-right" />
      {loading ? (
        <div className="flex items-center justify-center min-h-screen">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : session ? <Dashboard session={session} /> : <AuthScreen />}
    </div>
  );
}

// ---------- Background ----------
function BackgroundOrbs() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
      <div className="orb absolute top-[-10%] left-[-10%] size-[40rem] rounded-full"
        style={{ background: "radial-gradient(circle, oklch(0.7 0.22 300 / 0.35), transparent 60%)" }} />
      <div className="orb absolute bottom-[-10%] right-[-10%] size-[42rem] rounded-full"
        style={{ background: "radial-gradient(circle, oklch(0.72 0.2 250 / 0.32), transparent 60%)", animationDelay: "-4s" }} />
      <div className="orb absolute top-[30%] right-[20%] size-[24rem] rounded-full"
        style={{ background: "radial-gradient(circle, oklch(0.72 0.24 340 / 0.22), transparent 60%)", animationDelay: "-8s" }} />
    </div>
  );
}

// ---------- Auth Screen ----------
function AuthScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("Account created — you're in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (e: any) {
      toast.error(e.message ?? "Authentication failed");
    } finally { setBusy(false); }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
        className="glass rounded-3xl p-8 md:p-10 w-full max-w-md glow-purple">
        <div className="flex items-center gap-3 mb-2">
          <div className="size-11 rounded-2xl bg-gradient-neon flex items-center justify-center pulse-glow">
            <Brain className="size-6 text-background" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Mindwave</h1>
            <p className="text-xs text-muted-foreground">AI Mental Health Analyzer</p>
          </div>
        </div>
        <h2 className="text-3xl font-semibold mt-6 leading-tight">
          {mode === "login" ? "Welcome back." : <>Map your <span className="text-gradient">inner signal</span>.</>}
        </h2>
        <p className="text-sm text-muted-foreground mt-2">
          {mode === "login" ? "Sign in to continue your emotional analytics." : "Create an account — your data stays yours."}
        </p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <input type="email" required value={email} onChange={(e)=>setEmail(e.target.value)}
              placeholder="you@mindwave.app"
              className="w-full h-12 rounded-xl bg-input border border-border pl-10 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition" />
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <input type={showPw ? "text" : "password"} required minLength={6} value={password} onChange={(e)=>setPassword(e.target.value)}
              placeholder="Password (min 6)"
              className="w-full h-12 rounded-xl bg-input border border-border pl-10 pr-10 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition" />
            <button type="button" onClick={()=>setShowPw(s=>!s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {showPw ? <EyeOff className="size-4"/> : <Eye className="size-4"/>}
            </button>
          </div>
          <button disabled={busy} type="submit"
            className="w-full h-12 rounded-xl bg-gradient-neon font-medium text-background hover:opacity-95 active:scale-[0.99] transition disabled:opacity-60 flex items-center justify-center gap-2">
            {busy ? <Loader2 className="size-4 animate-spin"/> : <Sparkles className="size-4"/>}
            {mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>

        <p className="text-sm text-muted-foreground text-center mt-6">
          {mode === "login" ? "New here?" : "Already onboard?"}{" "}
          <button onClick={()=>setMode(m => m === "login" ? "signup" : "login")} className="text-primary hover:underline">
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </motion.div>
    </main>
  );
}

// ---------- Dashboard ----------
type View = "dashboard" | "analyze" | "history" | "profile";
function Dashboard({ session }: { session: Session }) {
  const [view, setView] = useState<View>("analyze");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const { data, error } = await supabase.from("chat_history")
      .select("*").order("created_at", { ascending: false }).limit(100);
    if (error) toast.error(error.message);
    else setEntries((data ?? []) as Entry[]);
    setLoading(false);
  }
  useEffect(() => { refresh(); }, []);

  const latest = entries[0];

  return (
    <div className="flex min-h-screen">
      <Sidebar view={view} setView={setView} email={session.user.email ?? ""} />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar view={view} email={session.user.email ?? ""} />
        <main className="flex-1 p-6 md:p-8 max-w-7xl w-full mx-auto">
          {loading ? <Loader2 className="size-6 animate-spin text-primary" /> : (
            <AnimatePresence mode="wait">
              <motion.div key={view} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}>
                {view === "dashboard" && <Overview entries={entries} latest={latest} />}
                {view === "analyze" && <Analyzer onDone={refresh} userId={session.user.id} latest={latest} />}
                {view === "history" && <HistoryView entries={entries} refresh={refresh} />}
                {view === "profile" && <Profile email={session.user.email ?? ""} entries={entries} />}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>
    </div>
  );
}

function Sidebar({ view, setView, email }: { view: View; setView: (v: View)=>void; email: string }) {
  const items: { id: View; label: string; icon: any }[] = [
    { id: "analyze", label: "AI Analyzer", icon: MessageSquareHeart },
    { id: "dashboard", label: "Analytics", icon: LayoutDashboard },
    { id: "history", label: "History", icon: History },
    { id: "profile", label: "Profile", icon: UserIcon },
  ];
  return (
    <aside className="hidden md:flex flex-col w-64 p-4 gap-2 border-r border-border/60 glass">
      <div className="flex items-center gap-3 px-2 py-3">
        <div className="size-10 rounded-xl bg-gradient-neon flex items-center justify-center"><Brain className="size-5 text-background"/></div>
        <div>
          <p className="text-sm font-semibold">Mindwave</p>
          <p className="text-[10px] text-muted-foreground uppercase tracking-widest">v1.0 · neural</p>
        </div>
      </div>
      <nav className="mt-4 flex flex-col gap-1">
        {items.map(it => {
          const active = view === it.id;
          const Icon = it.icon;
          return (
            <button key={it.id} onClick={()=>setView(it.id)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition relative ${active ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}>
              {active && <motion.span layoutId="navdot" className="absolute left-0 top-2 bottom-2 w-1 bg-gradient-neon rounded-r" />}
              <Icon className="size-4"/> {it.label}
            </button>
          );
        })}
      </nav>
      <div className="mt-auto glass rounded-xl p-3 text-xs">
        <p className="text-muted-foreground">Signed in as</p>
        <p className="truncate font-medium">{email}</p>
        <button onClick={()=>supabase.auth.signOut()} className="mt-3 w-full flex items-center justify-center gap-2 h-9 rounded-lg bg-white/5 hover:bg-white/10 transition">
          <LogOut className="size-3.5"/> Sign out
        </button>
      </div>
    </aside>
  );
}

function Topbar({ view, email }: { view: View; email: string }) {
  const titles: Record<View,string> = { dashboard: "Analytics overview", analyze: "AI Emotion Analyzer", history: "Chat history", profile: "Profile" };
  return (
    <header className="flex items-center justify-between px-6 md:px-8 py-5 border-b border-border/40">
      <div>
        <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Mindwave</p>
        <h1 className="text-xl md:text-2xl font-semibold tracking-tight">{titles[view]}</h1>
      </div>
      <div className="flex items-center gap-3">
        <div className="hidden sm:flex items-center gap-2 glass rounded-full pl-3 pr-1 py-1 text-xs">
          <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-muted-foreground">Online</span>
          <span className="bg-white/10 rounded-full px-2.5 py-1 ml-2 text-[10px] truncate max-w-[160px]">{email}</span>
        </div>
      </div>
    </header>
  );
}

// ---------- Analyzer ----------
const SAMPLES = [
  "I feel amazing today",
  "I feel lonely and tired",
  "I keep overthinking everything",
  "I feel hopeless and empty",
  "I smile outside but feel broken inside",
  "Today was a normal day",
];

function Analyzer({ onDone, userId, latest }: { onDone: ()=>void; userId: string; latest?: Entry }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Omit<Entry,"id"|"created_at"> | null>(null);
  const [busy, setBusy] = useState(false);

  async function analyze() {
    if (!text.trim()) return;
    setBusy(true);
    await new Promise(r => setTimeout(r, 600)); // simulate AI think time
    const r = predict(text.trim());
    setResult(r);
    const { error } = await supabase.from("chat_history").insert({ ...r, user_id: userId });
    if (error) toast.error(error.message);
    else { toast.success("Analysis saved"); onDone(); }
    setBusy(false);
  }

  const display = result ?? (latest && {
    text: latest.text, emotion: latest.emotion, confidence: Number(latest.confidence),
    risk: Number(latest.risk), stress: Number(latest.stress), summary: latest.summary,
  });

  return (
    <div className="grid lg:grid-cols-5 gap-6">
      <section className="lg:col-span-3 glass rounded-3xl p-6 md:p-8">
        <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-[0.2em]">
          <Sparkles className="size-3.5 text-primary"/> Neural Input
        </div>
        <h2 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
          Tell me what you're <span className="text-gradient">feeling</span> right now.
        </h2>
        <textarea value={text} onChange={(e)=>setText(e.target.value)} rows={6}
          placeholder="e.g. I smile outside but feel broken inside…"
          className="mt-5 w-full rounded-2xl bg-input/60 border border-border p-4 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 resize-none" />
        <div className="flex flex-wrap gap-2 mt-3">
          {SAMPLES.map(s => (
            <button key={s} onClick={()=>setText(s)} className="text-xs px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/5 transition">
              {s}
            </button>
          ))}
        </div>
        <button onClick={analyze} disabled={busy || !text.trim()}
          className="mt-5 inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-gradient-neon text-background font-medium hover:opacity-95 active:scale-[0.99] transition disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin"/> : <Send className="size-4"/>}
          Analyze Emotion
        </button>
      </section>

      <section className="lg:col-span-2 space-y-6">
        {display ? <ResultCard r={display}/> : (
          <div className="glass rounded-3xl p-8 text-center text-muted-foreground text-sm">
            Your emotion result will appear here.
          </div>
        )}
        {display && <RiskStressMeters risk={display.risk} stress={display.stress} />}
        {display && <Recommendations emotion={display.emotion} />}
      </section>
    </div>
  );
}

function ResultCard({ r }: { r: Omit<Entry,"id"|"created_at"> }) {
  const meta = EMOTION_META[r.emotion];
  return (
    <motion.div initial={{ opacity:0, scale:0.96 }} animate={{ opacity:1, scale:1 }}
      className="glass rounded-3xl p-6 relative overflow-hidden">
      <div aria-hidden className="absolute -top-16 -right-16 size-48 rounded-full opacity-30 blur-3xl"
        style={{ background: meta.color }} />
      <div className="flex items-center gap-4">
        <div className={`size-16 rounded-2xl bg-gradient-to-br ${meta.ring} flex items-center justify-center text-3xl pulse-glow`}>
          {meta.emoji}
        </div>
        <div>
          <p className="text-xs text-muted-foreground uppercase tracking-widest">Detected emotion</p>
          <p className="text-2xl font-semibold">{r.emotion}</p>
          <p className="text-xs text-muted-foreground">Confidence {r.confidence}%</p>
        </div>
      </div>
      <div className="mt-4">
        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
          <motion.div initial={{ width:0 }} animate={{ width: `${r.confidence}%` }} transition={{ duration: 0.9, ease: "easeOut" }}
            className="h-full rounded-full" style={{ background: meta.color }} />
        </div>
      </div>
      <p className="text-sm text-muted-foreground mt-4 leading-relaxed">{r.summary}</p>
    </motion.div>
  );
}

function RiskStressMeters({ risk, stress }: { risk: number; stress: number }) {
  const riskLevel = risk > 70 ? "High" : risk > 35 ? "Medium" : "Low";
  const riskColor = risk > 70 ? "#ef4444" : risk > 35 ? "#f59e0b" : "#22d3ee";
  return (
    <div className="glass rounded-3xl p-6 space-y-6">
      <div className="flex items-center gap-5">
        <CircleMeter value={risk} color={riskColor} />
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Mental Risk</p>
          <p className="text-xl font-semibold">{riskLevel}</p>
          <p className="text-xs text-muted-foreground">{risk}% signal intensity</p>
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="uppercase tracking-widest">Stress level</span>
          <span>{stress}%</span>
        </div>
        <div className="h-2 mt-2 bg-white/5 rounded-full overflow-hidden">
          <motion.div initial={{ width:0 }} animate={{ width:`${stress}%` }} transition={{ duration: 0.8 }}
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-500 to-fuchsia-500" />
        </div>
      </div>
    </div>
  );
}

function CircleMeter({ value, color }: { value: number; color: string }) {
  const R = 32; const C = 2 * Math.PI * R;
  const offset = C - (value/100) * C;
  return (
    <div className="relative size-20">
      <svg viewBox="0 0 80 80" className="size-20 -rotate-90">
        <circle cx="40" cy="40" r={R} stroke="oklch(1 0 0 / 0.08)" strokeWidth="8" fill="none" />
        <motion.circle cx="40" cy="40" r={R} stroke={color} strokeWidth="8" fill="none" strokeLinecap="round"
          strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: offset }} transition={{ duration: 0.9, ease: "easeOut" }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-sm font-semibold">{value}%</div>
    </div>
  );
}

function Recommendations({ emotion }: { emotion: Emotion }) {
  const recs = recommendationsFor(emotion);
  return (
    <div className="glass rounded-3xl p-6">
      <div className="flex items-center gap-2 mb-4">
        <Lightbulb className="size-4 text-primary"/>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Smart Recommendations</p>
      </div>
      <div className="space-y-3">
        {recs.map((r,i)=>{
          const Icon = r.icon;
          return (
            <motion.div key={i} initial={{ opacity:0, x:10 }} animate={{ opacity:1, x:0 }} transition={{ delay: i*0.07 }}
              className="flex gap-3 p-3 rounded-2xl bg-white/5 hover:bg-white/10 transition">
              <div className="size-9 rounded-xl bg-gradient-neon grid place-items-center shrink-0">
                <Icon className="size-4 text-background"/>
              </div>
              <div>
                <p className="text-sm font-medium">{r.title}</p>
                <p className="text-xs text-muted-foreground">{r.body}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Overview / Analytics ----------
function Overview({ entries, latest }: { entries: Entry[]; latest?: Entry }) {
  const dist = useMemo(() => {
    const map: Record<string, number> = {};
    entries.forEach(e => { map[e.emotion] = (map[e.emotion] ?? 0) + 1; });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [entries]);

  const trend = useMemo(() => {
    // last 7 days
    const days: { label: string; key: string }[] = [];
    for (let i=6;i>=0;i--){ const d = new Date(); d.setDate(d.getDate()-i);
      days.push({ label: d.toLocaleDateString(undefined,{ weekday:"short" }), key: d.toISOString().slice(0,10) });
    }
    return days.map(d => {
      const day = entries.filter(e => e.created_at.slice(0,10) === d.key);
      const avg = (k: keyof Entry) => day.length ? Math.round(day.reduce((a,b)=>a+Number(b[k] as number),0)/day.length) : 0;
      return { day: d.label, mood: 100 - avg("risk"), stress: avg("stress"), confidence: avg("confidence") };
    });
  }, [entries]);

  const radar = useMemo(() => {
    const map: Record<Emotion, number> = { Happy:0, Sad:0, Angry:0, Anxiety:0, Neutral:0, "High Risk":0 };
    entries.forEach(e => { map[e.emotion] = (map[e.emotion] ?? 0) + 1; });
    return (Object.keys(map) as Emotion[]).map(k => ({ emotion: k, count: map[k] }));
  }, [entries]);

  const avg = (k: keyof Entry) => entries.length ? Math.round(entries.reduce((a,b)=>a+Number(b[k] as number),0)/entries.length) : 0;

  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Sessions" value={entries.length} accent="from-cyan-400 to-blue-500"/>
        <Stat label="Avg confidence" value={`${avg("confidence")}%`} accent="from-violet-400 to-fuchsia-500"/>
        <Stat label="Avg stress" value={`${avg("stress")}%`} accent="from-amber-400 to-pink-500"/>
        <Stat label="Avg risk" value={`${avg("risk")}%`} accent="from-rose-400 to-red-500"/>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <ChartCard title="Weekly mood trend" subtitle="Higher is better" span={2}>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={trend}>
              <defs>
                <linearGradient id="g-mood" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.7}/>
                  <stop offset="100%" stopColor="#a78bfa" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="day" stroke="rgba(255,255,255,0.4)" fontSize={11}/>
              <YAxis stroke="rgba(255,255,255,0.4)" fontSize={11}/>
              <Tooltip contentStyle={{ background:"#1a1a2e", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12 }}/>
              <Area type="monotone" dataKey="mood" stroke="#a78bfa" fill="url(#g-mood)" strokeWidth={2}/>
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Emotion distribution">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={dist.length ? dist : [{name:"No data", value:1}]} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                {(dist.length ? dist : [{name:"No data", value:1}]).map((d,i)=>(
                  <Cell key={i} fill={(EMOTION_META as any)[d.name]?.color ?? "#3f3f5a"} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background:"#1a1a2e", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12 }}/>
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Stress history">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={trend}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="day" stroke="rgba(255,255,255,0.4)" fontSize={11}/>
              <YAxis stroke="rgba(255,255,255,0.4)" fontSize={11}/>
              <Tooltip contentStyle={{ background:"#1a1a2e", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12 }}/>
              <Line type="monotone" dataKey="stress" stroke="#f59e0b" strokeWidth={2} dot={{ r:3 }}/>
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Confidence trend">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={trend}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="day" stroke="rgba(255,255,255,0.4)" fontSize={11}/>
              <YAxis stroke="rgba(255,255,255,0.4)" fontSize={11}/>
              <Tooltip contentStyle={{ background:"#1a1a2e", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12 }}/>
              <Bar dataKey="confidence" fill="#22d3ee" radius={[6,6,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Emotional radar">
          <ResponsiveContainer width="100%" height={240}>
            <RadarChart data={radar}>
              <PolarGrid stroke="rgba(255,255,255,0.1)"/>
              <PolarAngleAxis dataKey="emotion" stroke="rgba(255,255,255,0.5)" fontSize={10}/>
              <PolarRadiusAxis stroke="rgba(255,255,255,0.2)" fontSize={9}/>
              <Radar dataKey="count" stroke="#a78bfa" fill="#a78bfa" fillOpacity={0.45}/>
            </RadarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Insight icon={TrendingUp} title="Stress trend" body={trend.at(-1)!.stress > trend.at(0)!.stress ? "Stress is trending up this week — schedule recovery." : "Stress is trending down — great rhythm."} />
        <Insight icon={Heart} title="Emotional balance" body={latest ? `Most recent state: ${latest.emotion} with ${latest.confidence}% confidence.` : "Run your first analysis to see insights."} />
        <Insight icon={AlertTriangle} title="Risk monitor" body={avg("risk") > 60 ? "Elevated risk detected — consider talking to someone you trust." : "Risk signals stable across recent entries."} />
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: any; accent: string }) {
  return (
    <div className="glass rounded-2xl p-5 relative overflow-hidden">
      <div className={`absolute -top-10 -right-10 size-24 rounded-full bg-gradient-to-br ${accent} opacity-30 blur-2xl`} />
      <p className="text-xs uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="text-3xl font-semibold mt-2">{value}</p>
    </div>
  );
}

function ChartCard({ title, subtitle, children, span }: { title: string; subtitle?: string; children: React.ReactNode; span?: number }) {
  return (
    <div className={`glass rounded-3xl p-5 ${span === 2 ? "lg:col-span-2" : ""}`}>
      <div className="flex items-baseline justify-between mb-3">
        <p className="font-medium">{title}</p>
        {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function Insight({ icon: Icon, title, body }: { icon: any; title: string; body: string }) {
  return (
    <div className="glass rounded-2xl p-5 flex gap-3">
      <div className="size-10 rounded-xl bg-gradient-neon grid place-items-center shrink-0"><Icon className="size-4 text-background"/></div>
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{body}</p>
      </div>
    </div>
  );
}

// ---------- History ----------
function HistoryView({ entries, refresh }: { entries: Entry[]; refresh: ()=>void }) {
  async function del(id: string) {
    const { error } = await supabase.from("chat_history").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); refresh(); }
  }
  if (!entries.length) return <div className="glass rounded-3xl p-10 text-center text-muted-foreground">No entries yet — run your first analysis.</div>;
  return (
    <div className="space-y-3">
      {entries.map(e => {
        const m = EMOTION_META[e.emotion];
        return (
          <motion.div key={e.id} initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }}
            className="glass rounded-2xl p-5 flex gap-4 items-start">
            <div className={`size-12 rounded-xl bg-gradient-to-br ${m.ring} grid place-items-center text-2xl shrink-0`}>{m.emoji}</div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{e.emotion}</span>
                <span>·</span><span>{new Date(e.created_at).toLocaleString()}</span>
                <span>·</span><span>{Math.round(Number(e.confidence))}% conf.</span>
              </div>
              <p className="mt-1 text-sm">{e.text}</p>
              <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{e.summary}</p>
            </div>
            <button onClick={()=>del(e.id)} className="text-muted-foreground hover:text-destructive transition p-2 rounded-lg hover:bg-white/5">
              <Trash2 className="size-4"/>
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}

// ---------- Profile ----------
function Profile({ email, entries }: { email: string; entries: Entry[] }) {
  const total = entries.length;
  const dominant = useMemo(() => {
    const m: Record<string, number> = {};
    entries.forEach(e => m[e.emotion] = (m[e.emotion] ?? 0) + 1);
    return Object.entries(m).sort((a,b)=>b[1]-a[1])[0]?.[0] ?? "—";
  }, [entries]);
  return (
    <div className="grid md:grid-cols-3 gap-6">
      <div className="md:col-span-1 glass rounded-3xl p-6 text-center">
        <div className="size-24 mx-auto rounded-2xl bg-gradient-neon grid place-items-center text-3xl glow-purple">
          {email.charAt(0).toUpperCase()}
        </div>
        <p className="mt-4 font-semibold truncate">{email}</p>
        <p className="text-xs text-muted-foreground">Mindwave member</p>
        <button onClick={()=>supabase.auth.signOut()} className="mt-5 w-full h-10 rounded-xl bg-white/5 hover:bg-white/10 text-sm flex items-center justify-center gap-2">
          <LogOut className="size-4"/> Sign out
        </button>
      </div>
      <div className="md:col-span-2 grid sm:grid-cols-2 gap-4">
        <Stat label="Total sessions" value={total} accent="from-cyan-400 to-violet-500" />
        <Stat label="Dominant emotion" value={dominant} accent="from-fuchsia-400 to-pink-500" />
        <div className="glass rounded-2xl p-5 sm:col-span-2">
          <p className="text-sm font-medium">About Mindwave</p>
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
            Mindwave is your private emotional intelligence companion. All analyses are stored securely against your account
            and only ever visible to you. This tool is for self-reflection — it is not a substitute for professional care.
          </p>
        </div>
      </div>
    </div>
  );
}
