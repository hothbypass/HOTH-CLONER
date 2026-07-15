/**
 * Discord Cloner Pro — Home Page
 * Design: Cyber Terminal (dark, neon purple/cyan, monospace)
 * Layout: Two-column asymmetric — config left, progress right
 */
import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, Zap, Copy, Hash, Volume2, Megaphone, Users, Star,
  MessageSquare, Settings2, Smile, Image, Trash2, Eye, EyeOff,
  ChevronRight, CheckCircle2, AlertCircle, Info, Loader2,
  Download, Upload, Server, Layers, Lock, Unlock, RefreshCw,
  Terminal, Activity, Clock, Globe, Cpu, Database, Wifi, Radio
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  captureServerSnapshot,
  cloneServer,
  validateToken,
  type ServerSnapshot,
  type CloneOptions,
  type CloneProgress,
  CHANNEL_TYPE_NAMES,
  CHANNEL_TYPES,
} from "@/lib/discord-api";

// ─── Types ────────────────────────────────────────────────────────────────────
type AppStep = "config" | "preview" | "cloning" | "done";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function colorIntToHex(color: number): string {
  if (!color) return "#99aab5";
  return `#${color.toString(16).padStart(6, "0")}`;
}

function countChannelsByType(channels: ServerSnapshot["channels"]) {
  const counts: Record<string, number> = {};
  for (const ch of channels) {
    const name = CHANNEL_TYPE_NAMES[ch.type] || "Outro";
    counts[name] = (counts[name] || 0) + 1;
  }
  return counts;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

// ─── Terminal Status Panel (shown in empty state) ─────────────────────────────
function TerminalStatusPanel() {
  const [tick, setTick] = useState(0);
  const logs = [
    { t: "info", msg: "Sistema inicializado — aguardando credenciais" },
    { t: "info", msg: "Módulo de clonagem v3.2.1 carregado" },
    { t: "success", msg: "Conexão com API Discord estabelecida" },
    { t: "info", msg: "Pronto para receber token de autenticação" },
    { t: "warning", msg: "Nenhum servidor de origem configurado" },
  ];

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 1200);
    return () => clearInterval(interval);
  }, []);

  const statusItems = [
    { label: "API Discord", value: "v10 · Online", icon: Wifi, color: "text-emerald-400" },
    { label: "Modo", value: "Client-side", icon: Cpu, color: "text-violet-400" },
    { label: "Armazenamento", value: "Local apenas", icon: Database, color: "text-cyan-400" },
    { label: "Protocolo", value: "HTTPS · TLS 1.3", icon: Shield, color: "text-amber-400" },
  ];

  return (
    <div className="bg-[#0a0a14] border border-violet-500/15 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#0d0d1c] border-b border-white/[0.05]">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
            <div className="w-2.5 h-2.5 rounded-full bg-amber-500/60" />
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/60" />
          </div>
          <span className="text-[11px] font-mono text-slate-600 ml-2">discord-cloner — bash</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
          <Radio className="w-3 h-3 animate-pulse" />
          LIVE
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px bg-white/[0.04] border-b border-white/[0.04]">
        {statusItems.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-[#0a0a14] px-4 py-3 flex items-center gap-2.5">
            <Icon className={`w-3.5 h-3.5 ${color} flex-shrink-0`} />
            <div>
              <p className="text-[10px] font-mono text-slate-600 uppercase tracking-wider">{label}</p>
              <p className={`text-xs font-mono font-semibold ${color}`}>{value}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="p-4 space-y-1.5 min-h-[160px]">
        <div className="text-[11px] font-mono text-slate-700 mb-3 flex items-center gap-2">
          <span className="text-violet-500">$</span>
          <span>clone-engine --status --watch</span>
          <span className={`inline-block w-1.5 h-3.5 bg-violet-400 ml-1 ${tick % 2 === 0 ? "opacity-100" : "opacity-0"} transition-opacity`} />
        </div>
        {logs.map((log, i) => {
          const colors: Record<string, string> = { info: "text-slate-500", success: "text-emerald-400", warning: "text-amber-400" };
          const prefixes: Record<string, string> = { info: "›", success: "✓", warning: "⚠" };
          return (
            <div key={i} className={`text-xs font-mono ${colors[log.t]} flex items-start gap-2`}>
              <span className="text-slate-700 flex-shrink-0">{prefixes[log.t]}</span>
              {log.msg}
            </div>
          );
        })}
        <div className="text-xs font-mono text-slate-700 mt-3 pt-3 border-t border-white/[0.04]">
          Aguardando entrada do usuário<span className={`${tick % 2 === 0 ? "opacity-100" : "opacity-0"} transition-opacity`}>_</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 px-4 pb-4">
        {[
          { icon: Hash, label: "Canais & Fóruns" },
          { icon: Users, label: "Cargos & Perms" },
          { icon: Smile, label: "Emojis" },
          { icon: Star, label: "Stickers" },
          { icon: Shield, label: "Permissões" },
          { icon: Globe, label: "Nome & Ícone" },
        ].map(({ icon: Icon, label }) => (
          <div key={label} className="flex items-center gap-1.5 bg-violet-500/8 border border-violet-500/20 rounded-full px-2.5 py-1">
            <Icon className="w-3 h-3 text-violet-400" />
            <span className="text-[11px] font-mono text-slate-400">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function GlowButton({
  children,
  onClick,
  disabled,
  loading,
  variant = "primary",
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  className?: string;
}) {
  const variants = {
    primary: "bg-violet-600 hover:bg-violet-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.4)] hover:shadow-[0_0_30px_rgba(124,58,237,0.6)]",
    secondary: "bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-400 border border-cyan-500/40 hover:border-cyan-400/60",
    danger: "bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/40",
    ghost: "bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10",
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`relative flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm transition-all duration-200 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

function TerminalInput({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1.5 text-xs font-mono font-semibold text-violet-400 uppercase tracking-widest">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        {label}
      </label>
      <div className="relative">
        <input
          type={isPassword && !show ? "password" : "text"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-[#0d0d1a] border border-violet-500/25 focus:border-violet-500/70 rounded-lg px-4 py-3 text-sm font-mono text-slate-200 placeholder:text-slate-600 outline-none transition-all duration-200 focus:shadow-[0_0_0_2px_rgba(124,58,237,0.2)] pr-10"
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow(!show)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {hint && <p className="text-xs text-slate-600 font-mono">{hint}</p>}
    </div>
  );
}

function OptionToggle({
  label,
  description,
  checked,
  onChange,
  icon: Icon,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  icon?: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all duration-200 group ${
      checked
        ? "bg-violet-500/10 border-violet-500/40"
        : "bg-white/[0.02] border-white/[0.06] hover:border-white/[0.12]"
    } ${disabled ? "opacity-40 cursor-not-allowed" : ""}`}>
      <div className={`mt-0.5 w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all ${
        checked ? "bg-violet-600 border-violet-600" : "border-slate-600 group-hover:border-slate-400"
      }`}>
        {checked && <CheckCircle2 className="w-3 h-3 text-white" />}
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => !disabled && onChange(e.target.checked)}
        className="sr-only"
        disabled={disabled}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          {Icon && <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${checked ? "text-violet-400" : "text-slate-500"}`} />}
          <span className={`text-sm font-medium ${checked ? "text-slate-200" : "text-slate-400"}`}>{label}</span>
        </div>
        {description && <p className="text-xs text-slate-600 mt-0.5">{description}</p>}
      </div>
    </label>
  );
}

function LogLine({ log, type }: { log: string; type: CloneProgress["type"] }) {
  const colors = {
    info: "text-slate-400",
    success: "text-emerald-400",
    error: "text-red-400",
    warning: "text-amber-400",
  };
  const prefixes = { info: "›", success: "✓", error: "✗", warning: "⚠" };
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.15 }}
      className={`font-mono text-xs leading-relaxed ${colors[type]}`}
    >
      <span className="text-slate-600 mr-2">{prefixes[type]}</span>
      {log}
    </motion.div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Home() {
  const [step, setStep] = useState<AppStep>("config");
  const [token, setToken] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [snapshot, setSnapshot] = useState<ServerSnapshot | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [snapshotLog, setSnapshotLog] = useState("");
  const [cloneProgress, setCloneProgress] = useState<CloneProgress[]>([]);
  const [currentPercent, setCurrentPercent] = useState(0);
  const [currentStep, setCurrentStep] = useState("");
  const [isCloning, setIsCloning] = useState(false);
  const [cloneDone, setCloneDone] = useState(false);
  const [cloneTemplateLink, setCloneTemplateLink] = useState<string | null>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const logsContainerRef = useRef<HTMLDivElement>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 800);
    return () => clearInterval(interval);
  }, []);

  const [options, setOptions] = useState<CloneOptions>({
    cloneName: true,
    cloneIcon: true,
    cloneRoles: true,
    cloneChannels: true,
    clonePermissions: true,
    cloneEmojis: true,
    cloneStickers: true,
    deleteExistingChannels: true,
    deleteExistingRoles: true,
  });

  const setOption = useCallback((key: keyof CloneOptions, value: boolean) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleFetchSnapshot = async () => {
    if (!token.trim()) { toast.error("Insira seu token do Discord"); return; }
    if (!sourceId.trim()) { toast.error("Insira o ID do servidor de origem"); return; }

    setLoadingSnapshot(true);
    setSnapshotLog("Validando token...");
    try {
      const validation = await validateToken(token.trim());
      if (!validation.valid) {
        toast.error("Token inválido ou expirado");
        setLoadingSnapshot(false);
        return;
      }
      setSnapshotLog(`Token válido: ${validation.username}`);
      const snap = await captureServerSnapshot(token.trim(), sourceId.trim(), (step, detail) => {
        setSnapshotLog(`${step}${detail ? ` — ${detail}` : ""}`);
      });
      setSnapshot(snap);
      setStep("preview");
      toast.success(`Servidor "${snap.guild.name}" carregado com sucesso!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao buscar servidor");
    } finally {
      setLoadingSnapshot(false);
      setSnapshotLog("");
    }
  };

  const handleClone = async () => {
    if (!targetId.trim()) { toast.error("Insira o ID do servidor de destino"); return; }
    if (!snapshot) return;

    setIsCloning(true);
    setCloneDone(false);
    setCloneTemplateLink(null);
    setCloneProgress([]);
    setCurrentPercent(0);
    setStep("cloning");

    try {
      const templateLink = await cloneServer(token.trim(), snapshot, targetId.trim(), options, (progress) => {
        setCloneProgress((prev) => [...prev, progress]);
        setCurrentPercent(progress.percent);
        setCurrentStep(progress.step);

        const container = logsContainerRef.current;
        if (container) {
          // If user is within 100px of the bottom, keep auto-scrolling
          const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
          if (isNearBottom) {
            setTimeout(() => logsEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
          }
        } else {
          setTimeout(() => logsEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
        }
      });
      setCloneTemplateLink(templateLink);
      setCloneDone(true);
      setStep("done");
      toast.success("Clonagem concluída com sucesso!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro durante a clonagem");
      setStep("preview");
    } finally {
      setIsCloning(false);
    }
  };

  const handleExportJson = () => {
    if (!snapshot) return;
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${snapshot.guild.name.replace(/\s+/g, "_")}_backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Backup exportado!");
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string) as ServerSnapshot;
        if (!data.guild || !data.channels || !data.roles) throw new Error("Formato inválido");
        setSnapshot(data);
        setStep("preview");
        toast.success(`Backup importado: ${data.guild.name}`);
      } catch {
        toast.error("Arquivo de backup inválido");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleReset = () => {
    setStep("config");
    setSnapshot(null);
    setCloneProgress([]);
    setCurrentPercent(0);
    setCloneDone(false);
  };

  const channelCounts = snapshot ? countChannelsByType(snapshot.channels) : {};

  return (
    <div className="min-h-screen bg-[#05050f] text-slate-200 font-sans overflow-x-hidden">
      {/* ── Background image ─────────────────────────────────────────────── */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage: "url('/hero-bg_ad45f84f.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      />
      {/* Dark overlay — deixa o background visível mas mantém legibilidade */}
      <div className="pointer-events-none fixed inset-0 z-0 bg-[#05050f]/55" />
      {/* Gradient overlay bottom-to-top para escurecer base */}
      <div className="pointer-events-none fixed inset-0 z-0"
        style={{ background: "linear-gradient(to top, rgba(5,5,15,0.95) 0%, rgba(5,5,15,0.3) 50%, rgba(5,5,15,0.6) 100%)" }}
      />

      {/* Scanlines overlay */}
      <div
        className="pointer-events-none fixed inset-0 z-[1]"
        style={{
          backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.04) 2px, rgba(0,0,0,0.04) 4px)",
        }}
      />

      {/* Cyber grid overlay */}
      <div
        className="pointer-events-none fixed inset-0 z-[1] opacity-[0.03]"
        style={{
          backgroundImage: "linear-gradient(rgba(124,58,237,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(124,58,237,0.8) 1px, transparent 1px)",
          backgroundSize: "60px 60px",
        }}
      />

      <div className="relative z-[2]">
        {/* ── HEADER ──────────────────────────────────────────────────────── */}
        <header className="border-b border-white/[0.08] bg-[#08080f]/70 backdrop-blur-2xl sticky top-0 z-50 shadow-[0_1px_0_rgba(124,58,237,0.15)]">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src="/logo-icon_6b39bc09.webp"
                alt="HOTH CLONER"
                className="w-10 h-10 object-contain drop-shadow-[0_0_12px_rgba(124,58,237,0.9)]"
              />
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg text-white tracking-tight">HOTH CLONER</span>
                <span className="text-[10px] font-mono bg-violet-600/25 text-violet-300 px-2 py-0.5 rounded-full border border-violet-500/40">PRO</span>
              </div>
            </div>
            <div className="flex items-center gap-5">
              <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded-full px-3 py-1">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Sistema Online
              </div>
              <a
                href="https://discord.com/developers/docs/intro"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-slate-500 hover:text-violet-400 transition-colors font-mono border border-white/[0.06] hover:border-violet-500/30 rounded-lg px-3 py-1.5"
              >
                Docs API
              </a>
            </div>
          </div>
        </header>

        {/* ── HERO ────────────────────────────────────────────────────────── */}
        <section className="max-w-7xl mx-auto px-6 pt-16 pb-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-center space-y-4"
          >
            <div className="inline-flex items-center gap-2 bg-violet-500/15 border border-violet-500/35 rounded-full px-5 py-2 text-xs font-mono text-violet-300 shadow-[0_0_20px_rgba(124,58,237,0.2)]">
              <Zap className="w-3.5 h-3.5" />
              Clonagem completa via API oficial do Discord
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-center gap-2 text-xs font-mono text-slate-600">
                <span className="text-violet-400">root@hoth-cloner</span>
                <span>:</span>
                <span className="text-cyan-400">~/clone-engine</span>
                <span>$</span>
                <span className="text-slate-500">./start --full --mode=precision</span>
                <span className={`inline-block w-1.5 h-3.5 bg-violet-400 ml-1 ${tick % 2 === 0 ? "opacity-100" : "opacity-0"} transition-opacity`} />
              </div>
              <h1 className="text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.05]">
                <span className="text-white drop-shadow-[0_0_30px_rgba(255,255,255,0.15)]">Clone Servidores</span>
                <br />
                <span className="bg-gradient-to-r from-violet-400 via-purple-400 to-cyan-400 bg-clip-text text-transparent drop-shadow-[0_0_40px_rgba(124,58,237,0.5)]">
                  Discord com Precisão
                </span>
              </h1>
            </div>
            <p className="text-slate-400 font-mono text-sm max-w-xl mx-auto">
              <span className="text-violet-400">//</span> Cargos · Canais · Fóruns · Permissões · Emojis · Stickers · Nome
            </p>
            <div className="flex items-center justify-center gap-8 pt-2">
              {[
                { label: "CANAIS", color: "text-cyan-300", bg: "bg-cyan-400", glow: "shadow-[0_0_8px_rgba(34,211,238,0.6)]" },
                { label: "CARGOS", color: "text-violet-300", bg: "bg-violet-400", glow: "shadow-[0_0_8px_rgba(167,139,250,0.6)]" },
                { label: "EMOJIS", color: "text-amber-300", bg: "bg-amber-400", glow: "shadow-[0_0_8px_rgba(251,191,36,0.6)]" },
                { label: "STICKERS", color: "text-emerald-300", bg: "bg-emerald-400", glow: "shadow-[0_0_8px_rgba(52,211,153,0.6)]" },
              ].map(({ label, color, bg, glow }) => (
                <div key={label} className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${bg} animate-pulse ${glow}`} />
                  <span className={`text-[11px] font-mono font-bold ${color} tracking-widest`}>{label}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </section>

        {/* ── MAIN LAYOUT ─────────────────────────────────────────────────── */}
        <main className="max-w-7xl mx-auto px-6 pb-20">
          <div className="grid lg:grid-cols-[420px_1fr] gap-6">

            {/* ── LEFT PANEL: Config ─────────────────────────────────────── */}
            <div className="space-y-5">

              {/* Step indicator */}
              <div className="flex items-center gap-2 text-xs font-mono">
                {(["config", "preview", "cloning", "done"] as AppStep[]).map((s, i) => (
                  <div key={s} className="flex items-center gap-2">
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                      step === s ? "bg-violet-600 text-white" :
                      ["preview", "cloning", "done"].indexOf(s) <= ["preview", "cloning", "done"].indexOf(step) && step !== "config"
                        ? "bg-emerald-600/30 text-emerald-400 border border-emerald-500/40"
                        : "bg-white/5 text-slate-600 border border-white/10"
                    }`}>{i + 1}</div>
                    <span className={step === s ? "text-violet-400" : "text-slate-600"}>
                      {["Credenciais", "Revisão", "Clonando", "Pronto"][i]}
                    </span>
                    {i < 3 && <ChevronRight className="w-3 h-3 text-slate-700" />}
                  </div>
                ))}
              </div>

              {/* Config card */}
              <motion.div
                layout
                className="bg-[#0a0a18]/80 backdrop-blur-xl border border-violet-500/20 rounded-2xl p-5 space-y-4 shadow-[0_0_40px_rgba(124,58,237,0.08)]"
              >
                <div className="flex items-center gap-2 pb-2 border-b border-white/[0.06]">
                  <Terminal className="w-4 h-4 text-violet-400" />
                  <span className="text-sm font-semibold text-slate-200">Configuração</span>
                </div>

                <TerminalInput
                  label="Token do Discord"
                  value={token}
                  onChange={setToken}
                  placeholder="Seu token de usuário..."
                  type="password"
                  hint="Armazenado apenas localmente, nunca enviado a servidores externos"
                  icon={Lock}
                />

                <TerminalInput
                  label="ID do Servidor Origem"
                  value={sourceId}
                  onChange={setSourceId}
                  placeholder="123456789012345678"
                  hint="Servidor que será copiado"
                  icon={Server}
                />

                <TerminalInput
                  label="ID do Servidor Destino"
                  value={targetId}
                  onChange={setTargetId}
                  placeholder="123456789012345678"
                  hint="Servidor que receberá a clonagem"
                  icon={Copy}
                />

                {snapshotLog && (
                  <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 bg-cyan-500/5 border border-cyan-500/20 rounded-lg px-3 py-2">
                    <Loader2 className="w-3 h-3 animate-spin flex-shrink-0" />
                    {snapshotLog}
                  </div>
                )}

                <div className="flex gap-2">
                  {step === "config" ? (
                    <GlowButton
                      onClick={handleFetchSnapshot}
                      loading={loadingSnapshot}
                      className="flex-1"
                    >
                      <Activity className="w-4 h-4" />
                      Carregar Servidor
                    </GlowButton>
                  ) : (
                    <GlowButton variant="ghost" onClick={handleReset} className="flex-1">
                      <RefreshCw className="w-3.5 h-3.5" />
                      Recomeçar
                    </GlowButton>
                  )}

                  <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-white/5 hover:bg-white/10 text-slate-400 border border-white/10 cursor-pointer transition-all active:scale-[0.97]">
                    <Upload className="w-4 h-4" />
                    <span className="hidden sm:inline">Importar</span>
                    <input type="file" accept=".json" onChange={handleImportJson} className="sr-only" />
                  </label>
                </div>
              </motion.div>

              {/* Options card */}
              <AnimatePresence>
                {(step === "preview" || step === "done") && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="bg-[#0a0a18]/80 backdrop-blur-xl border border-violet-500/20 rounded-2xl p-5 space-y-3 shadow-[0_0_40px_rgba(124,58,237,0.08)]"
                  >
                    <div className="flex items-center gap-2 pb-2 border-b border-white/[0.06]">
                      <Settings2 className="w-4 h-4 text-violet-400" />
                      <span className="text-sm font-semibold text-slate-200">O que clonar</span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <OptionToggle label="Nome do servidor" icon={Globe} checked={options.cloneName} onChange={(v) => setOption("cloneName", v)} description="Aplica o nome do servidor de origem" />
                      <OptionToggle label="Ícone do servidor" icon={Image} checked={options.cloneIcon} onChange={(v) => setOption("cloneIcon", v)} description="Copia o ícone/avatar do servidor" />
                      <OptionToggle label="Cargos e cores" icon={Users} checked={options.cloneRoles} onChange={(v) => setOption("cloneRoles", v)} description="Todos os cargos com cores e permissões" />
                      <OptionToggle label="Canais e fóruns" icon={Hash} checked={options.cloneChannels} onChange={(v) => setOption("cloneChannels", v)} description="Texto, voz, fórum, palco, mídia, anúncios" />
                      <OptionToggle label="Permissões detalhadas" icon={Shield} checked={options.clonePermissions} onChange={(v) => setOption("clonePermissions", v)} description="Overwrites por cargo em cada canal" disabled={!options.cloneChannels} />
                      <OptionToggle label="Emojis personalizados" icon={Smile} checked={options.cloneEmojis} onChange={(v) => setOption("cloneEmojis", v)} description="Todos os emojis customizados (estáticos e animados)" />
                      <OptionToggle label="Stickers" icon={Star} checked={options.cloneStickers} onChange={(v) => setOption("cloneStickers", v)} description="Stickers personalizados do servidor" />
                    </div>

                    <div className="border-t border-white/[0.06] pt-3 space-y-2">
                      <p className="text-[11px] font-mono text-slate-600 uppercase tracking-wider">Limpeza prévia</p>
                      <OptionToggle label="Remover canais existentes" icon={Trash2} checked={options.deleteExistingChannels} onChange={(v) => setOption("deleteExistingChannels", v)} description="Apaga canais do destino antes de clonar" />
                      <OptionToggle label="Remover cargos existentes" icon={Trash2} checked={options.deleteExistingRoles} onChange={(v) => setOption("deleteExistingRoles", v)} description="Apaga cargos do destino (exceto @everyone)" />
                    </div>

                    <GlowButton onClick={handleClone} loading={isCloning} className="w-full mt-2" disabled={!targetId.trim()}>
                      <Zap className="w-4 h-4" />
                      Iniciar Clonagem
                    </GlowButton>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Security note */}
              <div className="flex items-start gap-3 bg-amber-500/8 border border-amber-500/25 rounded-2xl p-4 backdrop-blur-xl">
                <Shield className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-amber-400">Segurança</p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Esta interface web usa seu token diretamente no navegador para comunicar com a API do Discord. O token nunca é enviado a servidores externos. Para clonagem sem precisar do seu token, use o bot HOTH CLONER no Discord.
                  </p>
                </div>
              </div>
            </div>

            {/* ── RIGHT PANEL: Preview / Progress ────────────────────────── */}
            <div className="space-y-5">

              {/* Empty state */}
              <AnimatePresence mode="wait">
                {step === "config" && (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="space-y-4"
                  >
                    <TerminalStatusPanel />
                  </motion.div>
                )}

                {/* Server preview */}
                {(step === "preview" || step === "done") && snapshot && (
                  <motion.div
                    key="preview"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    {/* Server header */}
                    <div className="bg-[#0a0a18]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-4">
                          {snapshot.guild.icon ? (
                            <img
                              src={`https://cdn.discordapp.com/icons/${snapshot.guild.id}/${snapshot.guild.icon}.png?size=64`}
                              alt="Server icon"
                              className="w-14 h-14 rounded-2xl border border-white/10"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-2xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center">
                              <Server className="w-7 h-7 text-violet-400" />
                            </div>
                          )}
                          <div>
                            <h2 className="text-xl font-bold text-white">{snapshot.guild.name}</h2>
                            <p className="text-xs font-mono text-slate-500 mt-0.5">ID: {snapshot.guild.id}</p>
                            {snapshot.guild.description && (
                              <p className="text-sm text-slate-400 mt-1 max-w-xs">{snapshot.guild.description}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <GlowButton variant="secondary" onClick={handleExportJson}>
                            <Download className="w-3.5 h-3.5" />
                            Backup JSON
                          </GlowButton>
                        </div>
                      </div>

                      {/* Stats */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
                        {[
                          { label: "Cargos", value: snapshot.roles.length, icon: Users, color: "text-violet-400" },
                          { label: "Canais", value: snapshot.channels.length, icon: Hash, color: "text-cyan-400" },
                          { label: "Emojis", value: snapshot.emojis.length, icon: Smile, color: "text-amber-400" },
                          { label: "Stickers", value: snapshot.stickers.length, icon: Star, color: "text-emerald-400" },
                        ].map(({ label, value, icon: Icon, color }) => (
                          <div key={label} className="bg-white/[0.03] border border-white/[0.06] rounded-lg p-3 text-center">
                            <Icon className={`w-4 h-4 ${color} mx-auto mb-1`} />
                            <p className="text-xl font-bold text-white">{value}</p>
                            <p className="text-xs text-slate-500">{label}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Channel breakdown */}
                    <div className="bg-[#0a0a18]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-5">
                      <div className="flex items-center gap-2 mb-4">
                        <Layers className="w-4 h-4 text-violet-400" />
                        <span className="text-sm font-semibold text-slate-200">Estrutura de Canais</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(channelCounts).map(([type, count]) => (
                          <div key={type} className="flex items-center gap-1.5 bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-1.5">
                            <span className="text-xs text-slate-400">{type}</span>
                            <span className="text-xs font-bold text-violet-400">{count}</span>
                          </div>
                        ))}
                      </div>

                      {/* Channel list preview */}
                      <div className="mt-4 max-h-48 overflow-y-auto space-y-0.5 pr-1 custom-scrollbar">
                        {snapshot.channels
                          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
                          .map((ch) => {
                            const icons: Record<number, React.ComponentType<{ className?: string }>> = {
                              0: Hash, 2: Volume2, 4: Layers, 5: Megaphone, 13: Activity, 15: MessageSquare, 16: Image,
                            };
                            const Icon = icons[ch.type] || Hash;
                            const isCategory = ch.type === CHANNEL_TYPES.GUILD_CATEGORY;
                            return (
                              <div
                                key={ch.id}
                                className={`flex items-center gap-2 px-2 py-1 rounded text-xs ${
                                  isCategory ? "text-slate-400 font-semibold uppercase tracking-wider mt-2" : "text-slate-500 pl-5"
                                }`}
                              >
                                <Icon className={`w-3 h-3 flex-shrink-0 ${isCategory ? "text-slate-400" : "text-slate-600"}`} />
                                <span className="truncate">{ch.name}</span>
                                {ch.type === CHANNEL_TYPES.GUILD_FORUM && (
                                  <span className="ml-auto text-[10px] bg-violet-500/20 text-violet-400 px-1.5 py-0.5 rounded font-mono">FÓRUM</span>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    {/* Roles preview */}
                    <div className="bg-[#0a0a18]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-5">
                      <div className="flex items-center gap-2 mb-4">
                        <Users className="w-4 h-4 text-violet-400" />
                        <span className="text-sm font-semibold text-slate-200">Cargos ({snapshot.roles.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                        {snapshot.roles
                          .filter((r) => r.name !== "@everyone")
                          .sort((a, b) => b.position - a.position)
                          .map((role) => (
                            <div
                              key={role.id}
                              className="flex items-center gap-1.5 bg-white/[0.03] border border-white/[0.06] rounded-full px-2.5 py-1"
                            >
                              <div
                                className="w-2 h-2 rounded-full flex-shrink-0"
                                style={{ backgroundColor: colorIntToHex(role.color) }}
                              />
                              <span className="text-xs text-slate-400 max-w-[100px] truncate">{role.name}</span>
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Emojis preview */}
                    {snapshot.emojis.length > 0 && (
                      <div className="bg-[#0a0a18]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-5">
                        <div className="flex items-center gap-2 mb-4">
                          <Smile className="w-4 h-4 text-amber-400" />
                          <span className="text-sm font-semibold text-slate-200">Emojis ({snapshot.emojis.length})</span>
                        </div>
                        <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                          {snapshot.emojis.map((emoji) => (
                            <div key={emoji.id} className="flex flex-col items-center gap-1 group" title={`:${emoji.name}:`}>
                              <img
                                src={`https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? "gif" : "png"}?size=32`}
                                alt={emoji.name || "emoji"}
                                className="w-8 h-8 rounded"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Cloning progress */}
                {(step === "cloning" || (step === "done" && cloneProgress.length > 0)) && (
                  <motion.div
                    key="cloning"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-[#0a0a18]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Activity className={`w-4 h-4 ${isCloning ? "text-violet-400 animate-pulse" : "text-emerald-400"}`} />
                        <span className="text-sm font-semibold text-slate-200">
                          {isCloning ? "Clonando..." : "Clonagem Concluída"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-mono">
                        {isCloning && <span className="text-violet-400">{currentStep}</span>}
                        <span className={`font-bold ${cloneDone ? "text-emerald-400" : "text-violet-400"}`}>
                          {currentPercent}%
                        </span>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-2 bg-white/[0.05] rounded-full overflow-hidden">
                      <motion.div
                        className={`h-full rounded-full ${cloneDone ? "bg-emerald-500" : "bg-gradient-to-r from-violet-600 to-cyan-500"}`}
                        initial={{ width: "0%" }}
                        animate={{ width: `${currentPercent}%` }}
                        transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
                      />
                    </div>

                    {/* Terminal logs */}
                    <div ref={logsContainerRef} className="bg-[#070710] border border-white/[0.05] rounded-lg p-4 h-72 overflow-y-auto space-y-1 font-mono">
                      <div className="text-[11px] text-slate-600 mb-2 border-b border-white/[0.04] pb-2">
                        ── Discord Cloner Pro · Terminal de Operações ──
                      </div>
                      {cloneProgress.map((p, i) => (
                        <LogLine key={i} log={p.log} type={p.type} />
                      ))}
                      {isCloning && (
                        <div className="flex items-center gap-1 text-xs font-mono text-violet-400 mt-1">
                          <span className="animate-pulse">▋</span>
                        </div>
                      )}
                      <div ref={logsEndRef} />
                    </div>

                    {cloneDone && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex flex-col gap-4 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4"
                      >
                        <div className="flex items-center gap-3">
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                          <div>
                            <p className="text-sm font-semibold text-emerald-400">Clonagem finalizada com sucesso!</p>
                            <p className="text-xs text-slate-500 mt-0.5">Verifique seu servidor Discord para confirmar as alterações.</p>
                          </div>
                        </div>
                        {cloneTemplateLink && (
                          <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2">
                            <span className="text-xs text-slate-400 font-semibold">Link do Template do Servidor:</span>
                            <div className="flex items-center gap-2 bg-[#070710] border border-white/[0.05] rounded p-2 text-xs font-mono select-all truncate text-violet-300">
                              {cloneTemplateLink}
                            </div>
                            <div className="flex gap-2 mt-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  navigator.clipboard.writeText(cloneTemplateLink);
                                  toast.success("Link copiado!");
                                }}
                                className="h-8 text-xs border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-400 hover:text-emerald-300"
                              >
                                Copiar Link
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => window.open(cloneTemplateLink, "_blank")}
                                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                              >
                                Usar Template
                              </Button>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* How to get token guide */}
              {step === "config" && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="bg-[#0a0a18]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-5"
                >
                  <div className="flex items-center gap-2 mb-4">
                    <Info className="w-4 h-4 text-cyan-400" />
                    <span className="text-sm font-semibold text-slate-200">Como obter seu token</span>
                  </div>
                  <div className="space-y-3">
                    {[
                      { step: "1", text: "Abra o Discord no navegador (discord.com/app)" },
                      { step: "2", text: 'Pressione F12 para abrir o DevTools e vá em "Network"' },
                      { step: "3", text: 'Recarregue a página e filtre por "api"' },
                      { step: "4", text: 'Clique em qualquer requisição e procure o header "Authorization"' },
                      { step: "5", text: "Copie o valor — esse é seu token de usuário" },
                    ].map(({ step: s, text }) => (
                      <div key={s} className="flex items-start gap-3">
                        <div className="w-5 h-5 rounded-full bg-violet-600/20 border border-violet-500/30 flex items-center justify-center flex-shrink-0 text-[11px] font-bold text-violet-400 mt-0.5">
                          {s}
                        </div>
                        <p className="text-sm text-slate-400">{text}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex items-start gap-2 bg-red-500/5 border border-red-500/20 rounded-lg p-3">
                    <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-500">
                      <strong className="text-red-400">Atenção:</strong> Nunca compartilhe seu token com ninguém. Ele dá acesso total à sua conta Discord.
                    </p>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </main>

        {/* ── FOOTER ──────────────────────────────────────────────────────── */}
        <footer className="border-t border-white/[0.06] py-8 bg-[#05050f]/60 backdrop-blur-xl">
          <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo-icon_6b39bc09.webp"
                alt="HOTH CLONER"
                className="w-6 h-6 object-contain drop-shadow-[0_0_6px_rgba(124,58,237,0.7)]"
              />
              <span className="text-sm text-slate-500 font-mono font-semibold">HOTH CLONER</span>
              <span className="text-[10px] font-mono bg-violet-600/20 text-violet-400 px-1.5 py-0.5 rounded-full border border-violet-500/30">PRO</span>
            </div>
            <div className="flex items-center gap-5 text-xs text-slate-600 font-mono">
              <div className="flex items-center gap-1.5 hover:text-slate-400 transition-colors">
                <Clock className="w-3 h-3" />
                100% Client-side
              </div>
              <div className="flex items-center gap-1.5 hover:text-slate-400 transition-colors">
                <Shield className="w-3 h-3" />
                Token local apenas
              </div>
              <div className="flex items-center gap-1.5 hover:text-slate-400 transition-colors">
                <Unlock className="w-3 h-3" />
                Open Source
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
