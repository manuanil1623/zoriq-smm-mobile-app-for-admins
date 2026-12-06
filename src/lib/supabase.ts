import { createClient } from "@supabase/supabase-js";
import { Inquiry, InquiryReply, InquiryStatus } from "../types";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

export const isSupabaseConfigured = Boolean(supabase);

export const DEMO_INQUIRIES: Inquiry[] = [
  {
    id: "demo-1",
    full_name: "Sample Sender (Demo)",
    business_name: "Demo Restaurant & Cafe",
    email: "sender-demo@example.com",
    phone: "+91 98765 00000",
    service: "Website Development",
    budget: "Website Development (₹3,999 – ₹24,999+)",
    message:
      "This is a sample inquiry shown because Supabase environment variables are not connected yet. Once you connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, all live inquiries from your ZORIQ website will appear here automatically.",
    status: "new",
    created_at: new Date().toISOString(),
    isDemo: true,
  },
];

export async function fetchInquiries(): Promise<Inquiry[]> {
  if (!supabase) return DEMO_INQUIRIES;

  const { data, error } = await supabase
    .from("contact_inquiries")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data || []).map((row: any) => ({
    ...row,
    status: (row.status as InquiryStatus) || "new",
  }));
}

export async function fetchReplies(inquiryId: string): Promise<InquiryReply[]> {
  if (!supabase || inquiryId.startsWith("demo-")) return [];

  const { data, error } = await supabase
    .from("inquiry_replies")
    .select("*")
    .eq("inquiry_id", inquiryId)
    .order("created_at", { ascending: false });

  if (error) return [];
  return (data as InquiryReply[]) || [];
}

export async function updateInquiryStatus(
  id: string,
  status: InquiryStatus
): Promise<void> {
  if (!supabase || id.startsWith("demo-")) return;

  const updates: Record<string, any> = { status };
  if (status === "replied") {
    updates.replied_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("contact_inquiries")
    .update(updates)
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function sendReplyViaApi(params: {
  inquiryId: string;
  to: string;
  recipientName: string;
  subject: string;
  message: string;
  pin: string;
}): Promise<{ ok: boolean; mode: "api" | "demo"; detail: string }> {
  const res = await fetch("/api/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-admin-pin": params.pin,
    },
    body: JSON.stringify({
      to: params.to,
      recipientName: params.recipientName,
      subject: params.subject,
      message: params.message,
    }),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || "Failed to send email reply.");
  }

  if (supabase && !params.inquiryId.startsWith("demo-")) {
    await supabase.from("inquiry_replies").insert([
      {
        inquiry_id: params.inquiryId,
        recipient_email: params.to,
        subject: params.subject,
        body: params.message,
        sent_via: data.provider || "api",
      },
    ]);
    await updateInquiryStatus(params.inquiryId, "replied");
  }

  return {
    ok: true,
    mode: "api",
    detail: `Reply sent to ${params.to}`,
  };
}
