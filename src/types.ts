export type InquiryStatus = "new" | "replied" | "archived";

export interface Inquiry {
  id: string;
  full_name: string;
  business_name: string;
  email: string;
  phone: string;
  service: string;
  budget: string;
  message: string;
  status: InquiryStatus;
  replied_at?: string | null;
  created_at: string;
  isDemo?: boolean;
}

export interface InquiryReply {
  id: string;
  inquiry_id: string;
  recipient_email: string;
  subject: string;
  body: string;
  sent_via: string;
  created_at: string;
}
