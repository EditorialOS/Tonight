export type Branch = "all" | "kids" | "adults";
export type Rating = "loved" | "fine" | "not_again";

export interface Reader {
  id: string;
  phone: string;
  timezone: string;
  household: number | null;
  has_kids: boolean;
  opt_in_at: string | null;
  opt_in_source: string | null;
  opted_out_at: string | null;
  created_at: string;
}

export interface Dish {
  id: string;
  title: string;
  dek: string;
  hero_media_url: string | null;
  publish_date: string; // YYYY-MM-DD
  total_minutes: number | null;
}

export interface Step {
  id: string;
  dish_id: string;
  position: number;
  title: string;
  body: string;
  minutes_before_dinner: number | null;
  timer_minutes: number | null;
  media_url: string | null;
  branch: Branch;
}

export interface Ingredient {
  id: string;
  dish_id: string;
  position: number;
  name: string;
  quantity: string;
  pantry: boolean;
}

export interface ReaderDinner {
  id: string;
  reader_id: string;
  dish_id: string;
  token: string;
  dinner_time: string | null;
  status: "awaiting_time" | "scheduled" | "cooked" | "cancelled";
  rating: Rating | null;
  created_at: string;
}

export interface MessageRow {
  id: string;
  direction: "inbound" | "outbound";
  reader_id: string | null;
  phone: string;
  body: string;
  media_url: string | null;
  kind: string;
  status: string;
  twilio_sid: string | null;
  error: string | null;
  dish_id: string | null;
  sent_at: string | null;
  created_at: string;
}
