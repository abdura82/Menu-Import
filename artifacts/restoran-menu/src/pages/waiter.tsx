import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell, CheckCircle, AlertCircle, Wifi, RefreshCw, Volume2, VolumeX,
  Globe, LogOut, ClipboardList, ChefHat, Package, Truck
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useInterval } from "@/hooks/use-interval";
import { useLocation } from "wouter";

type WLang = "en" | "am";

const W: Record<string, Record<WLang, string>> = {
  title:         { en: "Waiter Panel",              am: "አስተናጋጅ ፓነል"              },
  pinLabel:      { en: "Enter your PIN",             am: "PIN ያስገቡ"                },
  loginBtn:      { en: "Login →",                   am: "ግባ →"                    },
  wrongPin:      { en: "Wrong PIN. Try again.",      am: "ስህተት PIN። እንደገና ሞክሩ።"  },
  back:          { en: "← Back",                    am: "← ተመለስ"                 },
  calls:         { en: "Calls",                     am: "ጥሪዎች"                   },
  orders:        { en: "Orders",                    am: "ትዕዛዞች"                  },
  active:        { en: "active",                    am: "ንቁ"                      },
  noCalls:       { en: "No pending calls",          am: "ምንም ጥሪ የለም"              },
  noCallsSub:    { en: "Table calls appear here",   am: "የጠረጴዛ ጥሪዎች እዚህ ይታያሉ"  },
  noOrders:      { en: "No active orders",          am: "ምንም ትዕዛዝ የለም"           },
  noOrdersSub:   { en: "New orders appear here",    am: "አዲስ ትዕዛዞች እዚህ ይታያሉ"   },
  table:         { en: "Table",                     am: "ጠረጴዛ"                    },
  calling:       { en: "Calling",                   am: "እየጠሩ"                    },
  calledTimes:   { en: "×",                        am: "ጊዜ"                      },
  arrived:       { en: "Arrived ✓",                am: "ደረስኩ ✓"                  },
  logout:        { en: "Logout",                    am: "ውጣ"                      },
  statusPending:   { en: "Pending",                 am: "ጥበቃ ላይ"                 },
  statusPreparing: { en: "Preparing",               am: "እየተዘጋጀ"                 },
  statusReady:     { en: "Ready",                   am: "ዝግጁ"                    },
  statusDelivered: { en: "Delivered",               am: "ተሰጥቷል"                  },
  markPreparing: { en: "Preparing",                 am: "ዝግጁ ነው"                 },
  markReady:     { en: "Ready",                     am: "ፈጣን"                    },
  markDelivered: { en: "Delivered",                 am: "አስረክቡ"                  },
  note:          { en: "Note",                      am: "ማስታወሻ"                  },
  totalPrice:    { en: "Total",                     am: "ጠቅላላ"                   },
};
const wt = (key: string, lang: WLang) => W[key]?.[lang] ?? key;

type OrderStatus = "pending" | "preparing" | "ready" | "delivered";
interface LangMap { en: string; am: string; }
interface OrderItem { menuItemId: string; name: LangMap; price: number; quantity: number; }
interface Order {
  id: string; tableId: string; tableNumber: number;
  items: OrderItem[]; status: OrderStatus; createdAt: number; note?: string;
}

const STATUS_CONFIG: Record<OrderStatus, { color: string; bg: string; border: string; accent: string; icon: React.ReactNode }> = {
  pending:   { color: "text-amber-700",  bg: "bg-amber-50",   border: "border-amber-200",  accent: "#f59e0b", icon: <Bell className="w-3.5 h-3.5" /> },
  preparing: { color: "text-blue-700",   bg: "bg-blue-50",    border: "border-blue-200",   accent: "#3b82f6", icon: <ChefHat className="w-3.5 h-3.5" /> },
  ready:     { color: "text-green-700",  bg: "bg-green-50",   border: "border-green-200",  accent: "#22c55e", icon: <Package className="w-3.5 h-3.5" /> },
  delivered: { color: "text-slate-500",  bg: "bg-slate-50",   border: "border-slate-200",  accent: "#94a3b8", icon: <Truck className="w-3.5 h-3.5" /> },
};

const STEPS: OrderStatus[] = ["pending", "preparing", "ready", "delivered"];

function timeAgo(ts: number): string {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return "just now";
  if (mins === 1) return "1 min ago";
  return `${mins} min ago`;
}

const API_BASE = "/api";

function useNotificationSound() {
  const ctx = useRef<AudioContext | null>(null);
  const getCtx = useCallback(() => {
    if (!ctx.current || ctx.current.state === "closed") ctx.current = new AudioContext();
    if (ctx.current.state === "suspended") ctx.current.resume();
    return ctx.current;
  }, []);
  const playCall = useCallback(() => {
    try {
      const ac = getCtx();
      const playTone = (freq: number, startTime: number, dur: number) => {
        const osc = ac.createOscillator(); const gain = ac.createGain();
        osc.connect(gain); gain.connect(ac.destination); osc.type = "sine";
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.4, startTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
        osc.start(startTime); osc.stop(startTime + dur);
      };
      const t = ac.currentTime;
      playTone(880, t, 0.25); playTone(1100, t + 0.28, 0.25); playTone(880, t + 0.56, 0.35);
    } catch {}
    try { if ("vibrate" in navigator) navigator.vibrate([300, 100, 300, 100, 500]); } catch {}
  }, [getCtx]);
  return { playCall };
}

export default function WaiterPage() {
  const [pin, setPin]           = useState("");
  const [isLogged, setIsLogged] = useState(false);
  const [error, setError]       = useState("");
  const [shake, setShake]       = useState(false);
  const [loading, setLoading]   = useState(false);
  const [, navigate]            = useLocation();
  const [lang, setLang]         = useState<WLang>(() => {
    try { const s = localStorage.getItem("staff_lang") as WLang; return (s === "en" || s === "am") ? s : "en"; } catch { return "en"; }
  });
  const toggleLang = () => {
    const next: WLang = lang === "en" ? "am" : "en";
    setLang(next); try { localStorage.setItem("staff_lang", next); } catch {}
  };
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "waiter", pin }),
      });
      if (res.ok) { setIsLogged(true); }
      else { setError(W.wrongPin[lang]); setPin(""); setShake(true); setTimeout(() => setShake(false), 500); }
    } catch {
      setError(W.wrongPin[lang]); setPin(""); setShake(true); setTimeout(() => setShake(false), 500);
    } finally { setLoading(false); }
  };

  if (!isLogged) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-[#F8F5F0] to-[#EDE8E2] flex items-center justify-center p-4"
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-32 -right-32 w-[400px] h-[400px] rounded-full bg-[#C1440E]/6" />
          <div className="absolute -bottom-32 -left-32 w-[400px] h-[400px] rounded-full bg-[#1B2A4A]/5" />
        </div>
        <button onClick={toggleLang}
          className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-200 rounded-full text-xs font-bold text-stone-600 shadow-sm touch-manipulation">
          <Globe className="w-3.5 h-3.5" />{lang === "en" ? "🇬🇧 EN" : "🇪🇹 AM"}
        </button>
        <motion.div initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3 }} className="relative w-full max-w-sm">
          <div className="bg-white rounded-3xl shadow-2xl shadow-stone-200/80 overflow-hidden">
            <div className="bg-[#1B2A4A] px-8 py-6 text-center">
              <h1 className="text-white font-bold text-xl tracking-wide">{wt("title", lang)}</h1>
            </div>
            <div className="px-8 py-7 space-y-4">
              <p className="text-center text-stone-400 text-sm">{wt("pinLabel", lang)}</p>
              <form onSubmit={handleLogin} className="space-y-4">
                <motion.input type="password" inputMode="numeric" value={pin}
                  onChange={e => setPin(e.target.value)} placeholder="• • • •"
                  animate={shake ? { x: [-6, 6, -5, 5, -3, 3, 0] } : {}}
                  transition={{ duration: 0.4 }}
                  className="w-full bg-stone-50 border-2 border-stone-200 focus:border-[#1B2A4A] text-center text-4xl tracking-[0.6em] text-[#1B2A4A] rounded-2xl py-5 outline-none transition-colors font-bold placeholder:text-stone-300 placeholder:text-2xl placeholder:tracking-[0.5em]"
                  autoFocus />
                <AnimatePresence>
                  {error && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                      className="flex items-center gap-2 bg-red-50 border border-red-100 text-red-600 px-4 py-3 rounded-xl text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
                    </motion.div>
                  )}
                </AnimatePresence>
                <button type="submit" disabled={!pin || loading}
                  className="w-full bg-[#1B2A4A] hover:bg-[#243760] text-white font-bold py-4 rounded-2xl transition-colors disabled:opacity-30 text-sm touch-manipulation flex items-center justify-center gap-2">
                  {loading
                    ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />{lang === "en" ? "Verifying…" : "እያረጋገጡ…"}</>
                    : wt("loginBtn", lang)}
                </button>
              </form>
              <button onClick={() => navigate("/")}
                className="w-full text-stone-400 hover:text-stone-600 text-sm py-3 transition-colors touch-manipulation">
                {wt("back", lang)}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return <WaiterDashboard lang={lang} toggleLang={toggleLang} onLogout={() => { setIsLogged(false); navigate("/"); }} />;
}

function WaiterDashboard({ lang, toggleLang, onLogout }: { lang: WLang; toggleLang: () => void; onLogout: () => void }) {
  const queryClient = useQueryClient();
  const [muted, setMuted] = useState(false);
  const [activeTab, setActiveTab] = useState<"calls" | "orders">("calls");
  const { playCall } = useNotificationSound();
  const prevTotalCount = useRef<number | null>(null);
  const prevOrderCount = useRef<number | null>(null);

  const { data: calls = [], isFetching } = useQuery({
    queryKey: ["waiter-calls"],
    queryFn: async () => { const r = await fetch(`${API_BASE}/waiter-calls`); return r.ok ? r.json() : []; },
    staleTime: 0,
    refetchInterval: 500,
  });
  const { data: tables = [] } = useQuery({
    queryKey: ["waiter-tables"],
    queryFn: async () => { const r = await fetch(`${API_BASE}/tables`); return r.ok ? r.json() : []; },
    staleTime: 5 * 60_000,
  });
  const { data: orders = [] } = useQuery<Order[]>({
    queryKey: ["waiter-orders"],
    queryFn: async () => { const r = await fetch(`${API_BASE}/orders`); return r.ok ? r.json() : []; },
    staleTime: 0,
    refetchInterval: 500,
  });

  const tableMap = new Map((tables as any[]).map((t: any) => [t.id, t]));
  const callCount = (calls as any[]).length;
  const totalCount = (calls as any[]).reduce((s: number, c: any) => s + (c.count || 1), 0);
  const activeOrders = orders.filter(o => o.status !== "delivered");

  useEffect(() => {
    if (prevTotalCount.current !== null && totalCount > prevTotalCount.current && !muted) playCall();
    prevTotalCount.current = totalCount;
  }, [totalCount, muted, playCall]);

  useEffect(() => {
    if (prevOrderCount.current !== null && orders.length > prevOrderCount.current && !muted) playCall();
    prevOrderCount.current = orders.length;
  }, [orders.length, muted, playCall]);

  useInterval(() => {
    queryClient.invalidateQueries({ queryKey: ["waiter-calls"] });
    queryClient.invalidateQueries({ queryKey: ["waiter-orders"] });
  }, 5000);

  const clearCall = useMutation({
    mutationFn: async (tableId: string) => fetch(`${API_BASE}/waiter-calls/${tableId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["waiter-calls"] })
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrderStatus }) => {
      const r = await fetch(`${API_BASE}/orders/${id}/status`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      return r.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["waiter-orders"] })
  });

  const gl = (map: LangMap | undefined) => map ? (map[lang] || map.en || "") : "";

  const nextStatus: Record<OrderStatus, OrderStatus | null> = {
    pending: "preparing", preparing: "ready", ready: "delivered", delivered: null,
  };
  const nextLabel: Record<OrderStatus, string> = {
    pending: wt("markPreparing", lang), preparing: wt("markReady", lang),
    ready: wt("markDelivered", lang), delivered: "",
  };

  return (
    <div className="h-[100dvh] bg-[#F4F6FA] flex flex-col overflow-hidden">
      {/* Top bar */}
      <header className="bg-[#1B2A4A] sticky top-0 z-20 flex-shrink-0"
        style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="flex items-center px-3 sm:px-5 h-12">
          <div className="flex items-center gap-2 flex-1">
            <Bell className="w-4 h-4 text-white" />
            <span className="text-white font-semibold text-sm">{wt("title", lang)}</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="hidden sm:flex items-center gap-1 text-white/30 px-2">
              <span className={cn("w-1.5 h-1.5 rounded-full", isFetching ? "bg-amber-400 animate-pulse" : "bg-green-400")} />
              <Wifi className="w-3 h-3" />
            </div>
            <button onClick={toggleLang} className="text-white/40 hover:text-white p-2.5 rounded-xl text-xs font-bold touch-manipulation">
              {lang === "en" ? "አማ" : "EN"}
            </button>
            <button onClick={() => setMuted(m => !m)}
              className={cn("p-2.5 rounded-xl touch-manipulation", muted ? "text-red-400" : "text-white/40 hover:text-white")}>
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button onClick={() => { queryClient.invalidateQueries(); }}
              className="text-white/40 hover:text-white p-2.5 rounded-xl touch-manipulation">
              <RefreshCw className={cn("w-4 h-4", isFetching && "animate-spin")} />
            </button>
            <button onClick={onLogout} className="flex items-center gap-1.5 text-white/40 hover:text-white py-3 px-2.5 touch-manipulation">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-t border-white/10">
          {(["calls", "orders"] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-semibold transition-colors",
                activeTab === tab ? "text-white border-b-2 border-[#C1440E]" : "text-white/40 hover:text-white/70"
              )}>
              {tab === "calls" ? <Bell className="w-3.5 h-3.5" /> : <ClipboardList className="w-3.5 h-3.5" />}
              {wt(tab, lang)}
              {tab === "calls" && callCount > 0 && (
                <span className="bg-[#C1440E] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center leading-none">
                  {callCount}
                </span>
              )}
              {tab === "orders" && activeOrders.length > 0 && (
                <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center leading-none">
                  {activeOrders.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto overscroll-contain"
        style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
        <div className="p-3 sm:p-5 max-w-6xl mx-auto space-y-3">

          {/* ── CALLS TAB ── */}
          {activeTab === "calls" && (
            <>
              {callCount === 0 ? (
                <div className="bg-white border border-stone-200 rounded-2xl p-10 sm:p-16 flex flex-col items-center text-center mt-4">
                  <Bell className="w-10 h-10 text-stone-300 mb-4 opacity-50" />
                  <p className="text-stone-600 font-semibold text-sm">{wt("noCalls", lang)}</p>
                  <p className="text-stone-400 text-xs mt-1">{wt("noCallsSub", lang)}</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 pt-1">
                  <AnimatePresence>
                    {(calls as any[]).map((call: any) => {
                      const tbl = tableMap.get(call.tableId);
                      const tableNum = tbl ? tbl.number : "—";
                      const tableLoc = tbl?.location || "";
                      return (
                        <motion.div key={call.tableId} layout
                          initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.85, opacity: 0 }}
                          className="bg-white rounded-2xl border-2 border-amber-300 shadow-sm shadow-amber-100/60 p-4 flex flex-col gap-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-stone-400 text-[9px] font-semibold uppercase tracking-widest">{wt("table", lang)}</p>
                              <p className="text-[#1B2A4A] font-black text-4xl leading-none mt-0.5">{tableNum}</p>
                              {tableLoc && <p className="text-stone-400 text-[10px] mt-0.5 leading-none">{tableLoc}</p>}
                            </div>
                            <div className="flex flex-col items-end gap-1 mt-0.5">
                              <span className="flex items-center gap-1 bg-amber-100 text-amber-700 text-[9px] font-bold px-2 py-1 rounded-full border border-amber-200">
                                <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse" />
                                {wt("calling", lang)}
                              </span>
                              {(call.count || 1) > 1 && (
                                <span className="bg-[#C1440E] text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                                  {call.count}{wt("calledTimes", lang)}
                                </span>
                              )}
                            </div>
                          </div>
                          <button onClick={() => clearCall.mutate(call.tableId)}
                            className="w-full flex items-center justify-center gap-2 bg-[#1B2A4A] hover:bg-[#243760] text-white font-bold py-3 rounded-xl text-sm transition-colors touch-manipulation">
                            <CheckCircle className="w-4 h-4" />{wt("arrived", lang)}
                          </button>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </>
          )}

          {/* ── ORDERS TAB ── */}
          {activeTab === "orders" && (
            <>
              {activeOrders.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-2xl p-10 sm:p-16 flex flex-col items-center text-center mt-4">
                  <ClipboardList className="w-10 h-10 text-stone-300 mb-4 opacity-50" />
                  <p className="text-stone-600 font-semibold text-sm">{wt("noOrders", lang)}</p>
                  <p className="text-stone-400 text-xs mt-1">{wt("noOrdersSub", lang)}</p>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <AnimatePresence initial={false}>
                    {activeOrders
                      .sort((a, b) => {
                        const order = ["pending", "preparing", "ready", "delivered"];
                        const diff = order.indexOf(a.status) - order.indexOf(b.status);
                        if (diff !== 0) return diff;
                        return a.createdAt - b.createdAt;
                      })
                      .map(order => {
                        const cfg = STATUS_CONFIG[order.status];
                        const next = nextStatus[order.status];
                        const total = order.items.reduce((s, i) => s + i.price * i.quantity, 0);
                        const stepIndex = STEPS.indexOf(order.status);
                        const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);
                        return (
                          <motion.div key={order.id} layout
                            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
                            className="bg-white rounded-2xl shadow-sm overflow-hidden"
                            style={{ border: `1.5px solid ${cfg.accent}33` }}>

                            {/* Colored top accent bar */}
                            <div className="h-1 w-full" style={{ background: cfg.accent }} />

                            {/* Header row */}
                            <div className="flex items-center gap-3 px-4 pt-3 pb-2">
                              {/* Big table number */}
                              <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 text-white font-black text-xl"
                                style={{ background: cfg.accent }}>
                                {order.tableNumber || "?"}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-black text-[#1B2A4A] text-base leading-tight">
                                  {wt("table", lang)} {order.tableNumber || "?"}
                                </p>
                                <p className="text-stone-400 text-xs mt-0.5">
                                  {itemCount} {lang === "en" ? "item(s)" : "ምርቶች"}
                                  {" · "}{timeAgo(order.createdAt)}
                                </p>
                              </div>
                              {/* Status badge */}
                              <span className={cn("flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-full border", cfg.color, cfg.bg, cfg.border)}>
                                {cfg.icon}
                                {wt(`status${order.status.charAt(0).toUpperCase() + order.status.slice(1)}`, lang)}
                              </span>
                            </div>

                            {/* Progress steps */}
                            <div className="flex items-center gap-0 px-4 pb-3">
                              {STEPS.filter(s => s !== "delivered").map((step, i) => {
                                const done = stepIndex > i;
                                const current = stepIndex === i;
                                return (
                                  <React.Fragment key={step}>
                                    <div className={cn(
                                      "flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full transition-all",
                                      done    ? "text-white"      : current ? "text-white"        : "text-stone-300",
                                    )} style={{
                                      background: done ? cfg.accent : current ? cfg.accent : "#e2e8f0",
                                    }}>
                                      {step === "pending" ? <Bell className="w-2.5 h-2.5" /> :
                                       step === "preparing" ? <ChefHat className="w-2.5 h-2.5" /> :
                                       <Package className="w-2.5 h-2.5" />}
                                      {lang === "en"
                                        ? step.charAt(0).toUpperCase() + step.slice(1)
                                        : wt(`status${step.charAt(0).toUpperCase() + step.slice(1)}`, lang)}
                                    </div>
                                    {i < 2 && (
                                      <div className="flex-1 h-px mx-0.5" style={{ background: done ? cfg.accent : "#e2e8f0" }} />
                                    )}
                                  </React.Fragment>
                                );
                              })}
                            </div>

                            {/* Divider */}
                            <div className="mx-4 border-t border-stone-100" />

                            {/* Items list */}
                            <div className="px-4 py-3 space-y-2">
                              {order.items.map((item, i) => (
                                <div key={i} className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2 min-w-0">
                                    <span className="w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black text-white flex-shrink-0 mt-0.5"
                                      style={{ background: cfg.accent }}>
                                      {item.quantity}
                                    </span>
                                    <span className="text-sm text-stone-700 leading-snug">{gl(item.name)}</span>
                                  </div>
                                  <span className="text-xs font-semibold text-stone-400 flex-shrink-0 tabular-nums">
                                    {item.price * item.quantity} ETB
                                  </span>
                                </div>
                              ))}
                              {order.note && (
                                <div className="flex items-start gap-2 pt-1.5 border-t border-stone-100 mt-1">
                                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wide flex-shrink-0 mt-0.5">
                                    {wt("note", lang)}:
                                  </span>
                                  <p className="text-xs text-stone-500 italic">{order.note}</p>
                                </div>
                              )}
                            </div>

                            {/* Footer: total + action */}
                            <div className="px-4 pb-4 pt-1 flex items-center gap-3">
                              <div className="flex-1 bg-stone-50 rounded-xl px-3 py-2 border border-stone-100">
                                <p className="text-[10px] text-stone-400 font-medium">{wt("totalPrice", lang)}</p>
                                <p className="text-sm font-black text-[#1B2A4A]">{total.toLocaleString()} ETB</p>
                              </div>
                              {next ? (
                                <button
                                  onClick={() => updateStatus.mutate({ id: order.id, status: next })}
                                  disabled={updateStatus.isPending}
                                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white transition-all touch-manipulation disabled:opacity-50 active:scale-95"
                                  style={{ background: STATUS_CONFIG[next].accent }}
                                >
                                  {STATUS_CONFIG[next].icon}
                                  {nextLabel[order.status]}
                                </button>
                              ) : (
                                <div className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl text-sm font-bold text-slate-400 bg-slate-50">
                                  <CheckCircle className="w-4 h-4" />
                                  {wt("statusDelivered", lang)}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                  </AnimatePresence>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
