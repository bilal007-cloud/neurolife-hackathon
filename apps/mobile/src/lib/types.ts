export type Lang = 'en' | 'ms' | 'ur';

export type Me = {
  id: string;
  display_name: string | null;
  language: Lang;
  consent_processing: boolean;
  is_demo: boolean;
  email: string | null;
  is_guest: boolean;
};

export type Usage = { limit: number | null; used_this_month: number; remaining: number | null };

export type ReportCard = {
  id: string;
  filename: string;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  lab_name: string | null;
  collected_on: string | null;
  created_at: string;
  has_critical: boolean;
  flagged_count: number;
  value_count: number;
  ingest_method: string | null;
  has_file?: boolean;
};

export type LabValue = {
  analyte_key: string;
  name: string;
  raw_name: string;
  value: number;
  unit: string;
  value_as_reported: number;
  unit_as_reported: string;
  ref_low: number | null;
  ref_high: number | null;
  range_source: 'report' | 'default' | 'none';
  status: 'normal' | 'low' | 'high' | 'critical_low' | 'critical_high' | 'unknown' | 'unverified';
  severity: number;
  deviation_pct: number | null;
  factor: string;
  line: string;
  needs_review: boolean;
  review_reason: string | null;
  confirmed_by_user: boolean;
};

export type Sentence = { text: string; cites: string[] };

export type Citation = { title: string; source_name: string; source_url: string; section: string; text: string };

export type Trend = {
  analyte_key: string;
  name: string;
  previous: number;
  previous_date: string;
  current: number;
  change_pct: number;
  direction: 'up' | 'down' | 'same';
  better: boolean | null;
};

export type Summary = {
  lang: Lang;
  mode: 'grounded-template' | 'llm';
  headline: string;
  overview: Sentence[];
  items: { analyte_key: string; explanation: Sentence[]; brain: Sentence[] }[];
  actions: (Sentence & { analyte_key: string | null })[];
  questions: { text: string; analyte_key: string | null }[];
  urgent: { title: string; text: string; analytes: string[]; cites: string[] } | null;
  needs_review: string[];
  factors: { factor: string; label: string; status: 'ok' | 'attention'; analytes: string[] }[];
  trends: Trend[];
  citations: Record<string, Citation>;
  disclaimer: string;
  verification: { kept: number; removed_count: number };
};

export type ReportDetail = ReportCard & { values?: LabValue[]; summary?: Summary };

export type TrendSeries = {
  analyte_key: string;
  name: string;
  unit: string;
  ref_low: number | null;
  ref_high: number | null;
  factor: string;
  factor_label: Record<Lang, string>;
  points: { date: string; value: number; status: string; severity: number; report_id: string }[];
  latest: { date: string; value: number; status: string; severity: number };
  change_pct: number | null;
};

export type Meta = {
  version: string;
  phase: string;
  llm: { enabled: boolean; model: string | null };
  knowledge_base: { documents: number; chunks: number };
  free_reports_per_month?: number | null;
};

export type AskResult = {
  mode: 'llm' | 'retrieval-only';
  answer: Sentence[] | null;
  passages: { id: string; title: string; text: string; source_name: string; source_url: string }[];
};
