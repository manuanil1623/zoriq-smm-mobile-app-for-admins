import React, { useEffect, useMemo, useState } from "react";
import {
  Inbox,
  CheckCircle2,
  Settings,
  Search,
  RefreshCw,
  Lock,
  ArrowLeft,
  Mail,
  Phone,
  Building2,
  Briefcase,
  Wallet,
  Copy,
  Check,
  Send,
  ExternalLink,
  MessageCircle,
  Download,
  Loader2,
  AlertCircle,
  Archive,
} from "lucide-react";
import {
  fetchInquiries,
  fetchReplies,
  isSupabaseConfigured,
  sendReplyViaApi,
  supabase,
  updateInquiryStatus,
} from "./lib/supabase";
import { Inquiry, InquiryReply, InquiryStatus } from "./types";

type TabType = "inbox" | "replied" | "settings";

const EXPECTED_PIN =
  (import.meta.env.VITE_ADMIN_PIN as string | undefined) || "2026";

const DEFAULT_SIGNATURE = "Best regards,\nZORIQ Team\nzoriq556@gmail.com";

export function App() {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    return sessionStorage.getItem("zoriq_inbox_unlocked") === "1";
  });
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");

  const [savedPin, setSavedPin] = useState<string>(() => {
    return localStorage.getItem("zoriq_inbox_custom_pin") || EXPECTED_PIN;
  });
  const [replySignature, setReplySignature] = useState<string>(() => {
    return localStorage.getItem("zoriq_reply_signature") ?? DEFAULT_SIGNATURE;
  });
  const [autoMarkOnMailApp, setAutoMarkOnMailApp] = useState<boolean>(() => {
    return localStorage.getItem("zoriq_auto_mark_mail") !== "0";
  });
  const [defaultFilter, setDefaultFilter] = useState<"all" | InquiryStatus>(
    () => {
      const stored = localStorage.getItem("zoriq_default_filter");
      return stored === "all" || stored === "archived" || stored === "new"
        ? stored
        : "new";
    }
  );

  // Change PIN form state
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [pinChangeMsg, setPinChangeMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [sigSavedMsg, setSigSavedMsg] = useState(false);

  const [activeTab, setActiveTab] = useState<TabType>("inbox");
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | InquiryStatus>(
    defaultFilter
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [selectedInquiry, setSelectedInquiry] = useState<Inquiry | null>(null);
  const [replies, setReplies] = useState<InquiryReply[]>([]);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Reply composer
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // PWA Install Prompt
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const loadData = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await fetchInquiries();
      setInquiries(list);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load inquiries."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!unlocked) return;
    loadData();

    if (supabase) {
      const channel = supabase
        .channel("zoriq-inquiries-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "contact_inquiries" },
          () => {
            loadData();
          }
        )
        .subscribe();

      return () => {
        supabase?.removeChannel(channel);
      };
    }
  }, [unlocked]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === savedPin) {
      sessionStorage.setItem("zoriq_inbox_unlocked", "1");
      setUnlocked(true);
      setPinError("");
    } else {
      setPinError("Incorrect PIN. Please try again.");
    }
  };

  const handleChangePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinChangeMsg(null);
    if (currentPinInput.trim() !== savedPin) {
      setPinChangeMsg({ type: "err", text: "Current PIN is incorrect." });
      return;
    }
    if (newPinInput.trim().length < 4) {
      setPinChangeMsg({
        type: "err",
        text: "New PIN / password must be at least 4 characters.",
      });
      return;
    }
    if (newPinInput.trim() !== confirmPinInput.trim()) {
      setPinChangeMsg({ type: "err", text: "New PINs do not match." });
      return;
    }
    const updated = newPinInput.trim();
    localStorage.setItem("zoriq_inbox_custom_pin", updated);
    setSavedPin(updated);
    setCurrentPinInput("");
    setNewPinInput("");
    setConfirmPinInput("");
    setPinChangeMsg({
      type: "ok",
      text: "Login PIN updated successfully on this device.",
    });
  };

  const handleLock = () => {
    sessionStorage.removeItem("zoriq_inbox_unlocked");
    setUnlocked(false);
    setPinInput("");
    setSelectedInquiry(null);
  };

  const openInquiry = async (inq: Inquiry) => {
    setSelectedInquiry(inq);
    setReplySubject(`Re: Your ZORIQ Inquiry — ${inq.business_name}`);
    const sig = replySignature.trim() ? `\n\n${replySignature.trim()}` : "";
    setReplyBody(
      `Hi ${inq.full_name},\n\nThank you for reaching out to ZORIQ regarding ${inq.service} for ${inq.business_name}.\n\n${sig}`
    );
    setReplyFeedback(null);
    const history = await fetchReplies(inq.id);
    setReplies(history);
  };

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInquiry) return;
    if (!replySubject.trim() || !replyBody.trim()) {
      setReplyFeedback({
        type: "err",
        text: "Please enter both a subject and a reply message.",
      });
      return;
    }

    setSendingReply(true);
    setReplyFeedback(null);
    try {
      const result = await sendReplyViaApi({
        inquiryId: selectedInquiry.id,
        to: selectedInquiry.email,
        recipientName: selectedInquiry.full_name,
        subject: replySubject.trim(),
        message: replyBody.trim(),
        pin: EXPECTED_PIN,
      });

      setReplyFeedback({ type: "ok", text: result.detail });
      setInquiries((prev) =>
        prev.map((item) =>
          item.id === selectedInquiry.id
            ? { ...item, status: "replied", replied_at: new Date().toISOString() }
            : item
        )
      );
      setSelectedInquiry((prev) =>
        prev ? { ...prev, status: "replied" } : null
      );
      const history = await fetchReplies(selectedInquiry.id);
      setReplies(history);
    } catch (err) {
      setReplyFeedback({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Could not send via API. Use 'Open in Mail App' below.",
      });
    } finally {
      setSendingReply(false);
    }
  };

  const handleStatusChange = async (
    inq: Inquiry,
    nextStatus: InquiryStatus,
    closeDetail = false
  ) => {
    try {
      await updateInquiryStatus(inq.id, nextStatus);
      const nowIso = new Date().toISOString();
      setInquiries((prev) =>
        prev.map((item) =>
          item.id === inq.id
            ? {
                ...item,
                status: nextStatus,
                replied_at:
                  nextStatus === "replied" ? nowIso : item.replied_at,
              }
            : item
        )
      );
      if (closeDetail) {
        setSelectedInquiry(null);
      } else if (selectedInquiry?.id === inq.id) {
        setSelectedInquiry({ ...selectedInquiry, status: nextStatus });
      }
      setToastMessage(
        nextStatus === "replied"
          ? `Marked ${inq.full_name} as Replied and moved to Replied tab.`
          : nextStatus === "new"
          ? `Moved ${inq.full_name} back to Inbox.`
          : `Archived ${inq.full_name}.`
      );
      setTimeout(() => setToastMessage(null), 3000);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to update inquiry status.";
      setReplyFeedback({ type: "err", text: msg });
      setLoadError(msg);
    }
  };

  const filteredInquiries = useMemo(() => {
    return inquiries.filter((inq) => {
      if (activeTab === "replied" && inq.status !== "replied") return false;
      if (
        activeTab === "inbox" &&
        statusFilter !== "all" &&
        inq.status !== statusFilter
      ) {
        return false;
      }

      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        inq.full_name.toLowerCase().includes(q) ||
        inq.business_name.toLowerCase().includes(q) ||
        inq.email.toLowerCase().includes(q) ||
        inq.phone.toLowerCase().includes(q) ||
        inq.service.toLowerCase().includes(q)
      );
    });
  }, [inquiries, activeTab, statusFilter, search]);

  const newCount = useMemo(
    () => inquiries.filter((i) => i.status === "new").length,
    [inquiries]
  );

  const repliedCount = useMemo(
    () => inquiries.filter((i) => i.status === "replied").length,
    [inquiries]
  );

  // PIN Lock Screen
  if (!unlocked) {
    return (
      <div className="min-h-[100svh] bg-obsidian text-white flex flex-col items-center justify-center px-6">
        <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-card p-7 text-center shadow-2xl">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-amber/20 to-crimson/20 border border-crimson/30 flex items-center justify-center mb-4">
            <Lock className="w-5 h-5 text-amber" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">ZORIQ Inbox</h1>
          <p className="mt-1.5 text-sm text-white/60">
            Enter your admin PIN to view website inquiries &amp; reply.
          </p>

          <form onSubmit={handleUnlock} className="mt-6 space-y-4">
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter PIN (default: 2026)"
              className="w-full rounded-2xl bg-white/5 border border-white/15 px-4 py-3.5 text-center text-lg tracking-[0.3em] text-white placeholder:text-white/35 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-amber"
            />
            {pinError && <p className="text-xs text-rose-400">{pinError}</p>}
            <button
              type="submit"
              className="w-full rounded-full bg-white text-[#111] font-semibold py-3.5 text-sm hover:opacity-95 transition-opacity"
            >
              Unlock App
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Inquiry Detail & Direct Reply Screen
  if (selectedInquiry) {
    const cleanPhone = selectedInquiry.phone.replace(/[^\d+]/g, "");
    const waPhone = selectedInquiry.phone.replace(/\D/g, "");
    const mailtoHref = `mailto:${encodeURIComponent(
      selectedInquiry.email
    )}?subject=${encodeURIComponent(replySubject)}&body=${encodeURIComponent(
      replyBody
    )}`;

    return (
      <div className="min-h-[100svh] bg-obsidian text-white flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-obsidian/90 backdrop-blur-lg border-b border-white/10 px-4 py-3 safe-top flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedInquiry(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white/85 hover:text-white"
          >
            <ArrowLeft className="w-5 h-5" />
            Back
          </button>

          <div className="flex items-center gap-2">
            {selectedInquiry.status !== "replied" ? (
              <button
                type="button"
                onClick={() =>
                  handleStatusChange(selectedInquiry, "replied", true)
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark as Replied
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleStatusChange(selectedInquiry, "new", true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/85"
              >
                Move to Inbox
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                handleStatusChange(
                  selectedInquiry,
                  selectedInquiry.status === "archived" ? "new" : "archived"
                )
              }
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white/85"
            >
              <Archive className="w-3.5 h-3.5" />
              {selectedInquiry.status === "archived" ? "Unarchive" : "Archive"}
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5 max-w-2xl w-full mx-auto pb-12">
          {/* Sender Header Card */}
          <div className="rounded-2xl border border-white/10 bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-white">
                  {selectedInquiry.full_name}
                </h2>
                <p className="text-sm text-amber flex items-center gap-1.5 mt-0.5">
                  <Building2 className="w-4 h-4 shrink-0" />
                  {selectedInquiry.business_name}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono uppercase ${
                  selectedInquiry.status === "replied"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : selectedInquiry.status === "archived"
                    ? "bg-white/10 text-white/60"
                    : "bg-crimson/20 text-amber border border-crimson/40"
                }`}
              >
                {selectedInquiry.status}
              </span>
            </div>

            <p className="mt-2 text-xs font-mono text-white/45">
              Received:{" "}
              {new Date(selectedInquiry.created_at).toLocaleString()}
            </p>

            {/* Every Sender Address & Contact Channel */}
            <div className="mt-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="min-w-0">
                  <span className="block text-[11px] font-mono uppercase text-white/50">
                    Sender Email Address
                  </span>
                  <span className="block text-sm font-medium text-white truncate">
                    {selectedInquiry.email}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText("email", selectedInquiry.email)}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/15"
                    aria-label="Copy email address"
                  >
                    {copiedField === "email" ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href={`mailto:${selectedInquiry.email}`}
                    className="p-2 rounded-lg bg-crimson/25 text-amber hover:bg-crimson/35"
                    aria-label="Email sender"
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="min-w-0">
                  <span className="block text-[11px] font-mono uppercase text-white/50">
                    Sender Phone / WhatsApp
                  </span>
                  <span className="block text-sm font-medium text-white truncate">
                    {selectedInquiry.phone}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText("phone", selectedInquiry.phone)}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/15"
                    aria-label="Copy phone number"
                  >
                    {copiedField === "phone" ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href={`tel:${cleanPhone}`}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/15"
                    aria-label="Call sender"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                  {waPhone && (
                    <a
                      href={`https://wa.me/${waPhone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-emerald-500/20 text-emerald-300"
                      aria-label="Message on WhatsApp"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <span className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-white/50">
                    <Briefcase className="w-3.5 h-3.5" /> Service
                  </span>
                  <span className="mt-1 block text-sm font-medium text-white">
                    {selectedInquiry.service}
                  </span>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <span className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-white/50">
                    <Wallet className="w-3.5 h-3.5" /> Budget
                  </span>
                  <span className="mt-1 block text-sm font-medium text-white">
                    {selectedInquiry.budget}
                  </span>
                </div>
              </div>
            </div>

            {/* Project Brief */}
            <div className="mt-4 pt-4 border-t border-white/10">
              <span className="block text-[11px] font-mono uppercase text-white/50 mb-1.5">
                Project Description
              </span>
              <p className="text-sm text-white/90 leading-relaxed whitespace-pre-wrap">
                {selectedInquiry.message}
              </p>
            </div>
          </div>

          {/* Direct In-App Reply Composer */}
          <form
            onSubmit={handleSendReply}
            className="rounded-2xl border border-white/10 bg-card p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Reply Directly to {selectedInquiry.full_name}
              </h3>
              <span className="text-[11px] font-mono text-white/50">
                From: zoriq556@gmail.com
              </span>
            </div>

            <div>
              <label className="block text-xs font-mono text-white/60 mb-1.5">
                To
              </label>
              <input
                type="text"
                readOnly
                value={selectedInquiry.email}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white/75"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-white/60 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                value={replySubject}
                onChange={(e) => setReplySubject(e.target.value)}
                className="w-full rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-white/60 mb-1.5">
                Message
              </label>
              <textarea
                rows={5}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                className="w-full rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber resize-y"
              />
            </div>

            {replyFeedback && (
              <div
                className={`flex items-start gap-2.5 rounded-xl p-3 text-xs ${
                  replyFeedback.type === "ok"
                    ? "bg-emerald-500/15 border border-emerald-500/30 text-emerald-200"
                    : "bg-rose-500/15 border border-rose-500/30 text-rose-200"
                }`}
              >
                {replyFeedback.type === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{replyFeedback.text}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={sendingReply}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-white text-[#111] font-semibold py-3 px-5 text-sm disabled:opacity-60"
              >
                {sendingReply ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Send Reply via App
                  </>
                )}
              </button>

              <a
                href={mailtoHref}
                onClick={() => {
                  if (
                    autoMarkOnMailApp &&
                    selectedInquiry.status !== "replied"
                  ) {
                    handleStatusChange(selectedInquiry, "replied");
                  }
                }}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 border border-white/15 text-white font-medium py-3 px-5 text-sm"
              >
                <ExternalLink className="w-4 h-4" />
                Open in Mail App
              </a>
            </div>
          </form>

          {/* Reply History */}
          {replies.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-card p-5 space-y-3">
              <h4 className="text-xs font-mono uppercase tracking-wider text-white/60">
                Sent Replies ({replies.length})
              </h4>
              {replies.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl bg-white/5 border border-white/10 p-3.5 text-sm"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-white/55">
                    <span>{r.subject}</span>
                    <span>{new Date(r.created_at).toLocaleDateString()}</span>
                  </div>
                  <p className="mt-2 text-white/85 whitespace-pre-wrap text-xs leading-relaxed">
                    {r.body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100svh] bg-obsidian text-white flex flex-col pb-24">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-obsidian/90 backdrop-blur-lg border-b border-white/10 px-4 py-3.5 safe-top">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg tracking-tight">
                ZORIQ Inbox
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase ${
                  isSupabaseConfigured
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber/20 text-amber"
                }`}
              >
                {isSupabaseConfigured ? "Live" : "Demo"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={async () => {
                  installPrompt.prompt();
                  await installPrompt.userChoice;
                  setInstallPrompt(null);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white text-[#111] px-3 py-1.5 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Install
              </button>
            )}
            <button
              type="button"
              onClick={loadData}
              aria-label="Refresh inquiries"
              className="w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={handleLock}
              aria-label="Lock app"
              className="w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pt-4 max-w-2xl w-full mx-auto">
        {activeTab !== "settings" ? (
          <>
            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search sender, email, phone, or business..."
                className="w-full rounded-2xl bg-card border border-white/10 pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber"
              />
            </div>

            {/* Filter Chips */}
            {activeTab === "inbox" && (
              <div className="flex items-center gap-2 mt-3 overflow-x-auto pb-1">
                {(["new", "all", "archived"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium capitalize shrink-0 ${
                      statusFilter === st
                        ? "bg-white text-[#111]"
                        : "bg-white/5 text-white/70 border border-white/10"
                    }`}
                  >
                    {st === "new" ? "Unreplied" : st}
                  </button>
                ))}
              </div>
            )}

            {toastMessage && (
              <div className="mt-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{toastMessage}</span>
              </div>
            )}

            {loadError && (
              <div className="mt-4 rounded-2xl bg-rose-500/15 border border-rose-500/30 p-4 text-xs text-rose-200">
                {loadError}
              </div>
            )}

            {/* Inquiry List */}
            <div className="mt-4 space-y-3">
              {filteredInquiries.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-card p-8 text-center text-sm text-white/55">
                  No inquiries match your filter.
                </div>
              ) : (
                filteredInquiries.map((inq) => (
                  <div
                    key={inq.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openInquiry(inq)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openInquiry(inq);
                      }
                    }}
                    className="w-full text-left rounded-2xl border border-white/10 bg-card p-4 hover:border-white/25 transition-colors active:scale-[0.99] cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-bold text-base text-white truncate">
                          {inq.full_name}
                        </h3>
                        <p className="text-xs text-amber truncate">
                          {inq.business_name}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase shrink-0 ${
                          inq.status === "replied"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : inq.status === "archived"
                            ? "bg-white/10 text-white/50"
                            : "bg-crimson/25 text-amber"
                        }`}
                      >
                        {inq.status}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-white/75">
                      <p className="truncate flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-white/45 shrink-0" />
                        {inq.email}
                      </p>
                      <p className="truncate flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-white/45 shrink-0" />
                        {inq.phone}
                      </p>
                    </div>

                    <p className="mt-2.5 text-xs text-white/55 line-clamp-2">
                      {inq.message}
                    </p>

                    <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] font-mono text-white/45">
                      <span className="truncate">{inq.service}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {inq.status !== "replied" ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStatusChange(inq, "replied");
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[10px] font-sans font-semibold text-emerald-300 hover:bg-emerald-500/25"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Mark Replied
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStatusChange(inq, "new");
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-sans font-medium text-white/75 hover:bg-white/15"
                          >
                            Move to Inbox
                          </button>
                        )}
                        <span>
                          {new Date(inq.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          /* Settings Tab */
          <div className="space-y-4">
            {/* Change Login PIN / Password */}
            <form
              onSubmit={handleChangePin}
              className="rounded-2xl border border-white/10 bg-card p-5 space-y-3.5"
            >
              <div>
                <h2 className="text-lg font-bold text-white">
                  Change App Login PIN
                </h2>
                <p className="text-xs text-white/55 mt-0.5">
                  Update the passcode used to unlock ZORIQ Inbox on this device.
                </p>
              </div>

              <input
                type="password"
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value)}
                placeholder="Current PIN"
                className="w-full rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber"
              />
              <input
                type="password"
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value)}
                placeholder="New PIN / Password (min 4 characters)"
                className="w-full rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber"
              />
              <input
                type="password"
                value={confirmPinInput}
                onChange={(e) => setConfirmPinInput(e.target.value)}
                placeholder="Confirm New PIN / Password"
                className="w-full rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber"
              />

              {pinChangeMsg && (
                <p
                  className={`text-xs ${
                    pinChangeMsg.type === "ok"
                      ? "text-emerald-300"
                      : "text-rose-400"
                  }`}
                >
                  {pinChangeMsg.text}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-full bg-white text-[#111] font-semibold py-2.5 text-sm hover:opacity-95 transition-opacity"
              >
                Update Login PIN
              </button>
            </form>

            {/* Reply & Inbox Preferences */}
            <div className="rounded-2xl border border-white/10 bg-card p-5 space-y-4">
              <h2 className="text-lg font-bold text-white">
                Inbox &amp; Reply Preferences
              </h2>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="block text-sm font-medium text-white">
                    Auto-mark Replied via Mail App
                  </span>
                  <span className="block text-xs text-white/55">
                    Move inquiry to Replied when tapping &ldquo;Open in Mail
                    App&rdquo;.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={autoMarkOnMailApp}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setAutoMarkOnMailApp(next);
                    localStorage.setItem(
                      "zoriq_auto_mark_mail",
                      next ? "1" : "0"
                    );
                  }}
                  className="w-5 h-5 accent-amber"
                />
              </label>

              <div>
                <label className="block text-xs font-mono uppercase text-white/60 mb-1.5">
                  Default Inbox View
                </label>
                <select
                  value={defaultFilter}
                  onChange={(e) => {
                    const val = e.target.value as "new" | "all" | "archived";
                    setDefaultFilter(val);
                    setStatusFilter(val);
                    localStorage.setItem("zoriq_default_filter", val);
                  }}
                  className="w-full rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber"
                >
                  <option value="new" className="bg-obsidian">
                    Unreplied Inquiries
                  </option>
                  <option value="all" className="bg-obsidian">
                    All Inquiries
                  </option>
                  <option value="archived" className="bg-obsidian">
                    Archived
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-white/60 mb-1.5">
                  Default Reply Signature
                </label>
                <textarea
                  rows={3}
                  value={replySignature}
                  onChange={(e) => {
                    setReplySignature(e.target.value);
                    setSigSavedMsg(false);
                  }}
                  className="w-full rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber resize-y"
                />
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-emerald-300">
                    {sigSavedMsg ? "Signature saved." : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem(
                        "zoriq_reply_signature",
                        replySignature
                      );
                      setSigSavedMsg(true);
                      setTimeout(() => setSigSavedMsg(false), 2000);
                    }}
                    className="rounded-full bg-white/10 border border-white/15 px-4 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                  >
                    Save Signature
                  </button>
                </div>
              </div>
            </div>

            {/* Install as Mobile App */}
            <div className="rounded-2xl border border-white/10 bg-card p-5">
              <h2 className="text-lg font-bold text-white">
                Install as a Mobile App
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-white/75">
                <li>
                  <strong className="text-white">Android (Chrome):</strong> Tap
                  the <span className="text-amber">⋮ menu</span> →{" "}
                  <strong>Add to Home screen</strong> /{" "}
                  <strong>Install app</strong>.
                </li>
                <li>
                  <strong className="text-white">iPhone (Safari):</strong> Tap{" "}
                  <span className="text-amber">Share</span> →{" "}
                  <strong>Add to Home Screen</strong>.
                </li>
              </ul>
            </div>

            {/* App Actions */}
            <div className="rounded-2xl border border-white/10 bg-card p-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleLock}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-white/10 border border-white/15 py-2.5 px-4 text-xs font-semibold text-white"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock App Now
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem("zoriq_inbox_custom_pin");
                  localStorage.removeItem("zoriq_reply_signature");
                  localStorage.removeItem("zoriq_auto_mark_mail");
                  localStorage.removeItem("zoriq_default_filter");
                  setSavedPin(EXPECTED_PIN);
                  setReplySignature(DEFAULT_SIGNATURE);
                  setAutoMarkOnMailApp(true);
                  setDefaultFilter("new");
                  setStatusFilter("new");
                  setToastMessage("Settings reset to defaults.");
                  setTimeout(() => setToastMessage(null), 2500);
                }}
                className="inline-flex items-center justify-center rounded-full bg-rose-500/15 border border-rose-500/30 py-2.5 px-4 text-xs font-semibold text-rose-200"
              >
                Reset Defaults
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-obsidian/95 backdrop-blur-lg border-t border-white/10 px-6 py-2.5 safe-bottom">
        <div className="max-w-md mx-auto flex items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveTab("inbox")}
            className={`flex flex-col items-center gap-1 text-xs ${
              activeTab === "inbox" ? "text-amber font-semibold" : "text-white/55"
            }`}
          >
            <div className="relative">
              <Inbox className="w-5 h-5" />
              {newCount > 0 && (
                <span className="absolute -top-1.5 -right-2 px-1.5 py-0.2 rounded-full bg-crimson text-[10px] text-white font-bold">
                  {newCount}
                </span>
              )}
            </div>
            Inbox
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("replied")}
            className={`flex flex-col items-center gap-1 text-xs ${
              activeTab === "replied"
                ? "text-amber font-semibold"
                : "text-white/55"
            }`}
          >
            <div className="relative">
              <CheckCircle2 className="w-5 h-5" />
              {repliedCount > 0 && (
                <span className="absolute -top-1.5 -right-2 px-1.5 py-0.2 rounded-full bg-emerald-500/90 text-[10px] text-white font-bold">
                  {repliedCount}
                </span>
              )}
            </div>
            Replied
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`flex flex-col items-center gap-1 text-xs ${
              activeTab === "settings"
                ? "text-amber font-semibold"
                : "text-white/55"
            }`}
          >
            <Settings className="w-5 h-5" />
            Settings
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
