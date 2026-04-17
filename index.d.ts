export interface CheckOptions {
  isEcommerce?: boolean;
  isJournalistic?: boolean;
  isReglementiert?: boolean;
  isZulassungspflichtig?: boolean;
}

export interface ImpressumError {
  code: string;
  message: string;
  basis: string;
}

export interface ImpressumInfo {
  code: string;
  message: string;
}

export interface Detected {
  legalForm: string | null;
  emails: string[];
  hasPhone: boolean;
  address: { streets: string[]; plzs: string[] };
  registerNumbers: string[];
  ustid: string | null;
  hasVertretung: boolean;
}

export interface CheckResult {
  compliant: boolean;
  errors: ImpressumError[];
  warnings: ImpressumError[];
  info: ImpressumInfo[];
  detected: Detected;
}

export interface FetchCheckResult extends CheckResult {
  url: string;
  status: number;
}

export function checkImpressum(input: string, options?: CheckOptions): CheckResult;
export function fetchAndCheck(url: string, options?: CheckOptions): Promise<FetchCheckResult>;
export function detectLegalForm(text: string): string | null;
export function htmlToText(html: string): string;

export const PATTERNS: Readonly<Record<string, RegExp>>;

declare const _default: {
  checkImpressum: typeof checkImpressum;
  fetchAndCheck: typeof fetchAndCheck;
  PATTERNS: typeof PATTERNS;
  detectLegalForm: typeof detectLegalForm;
  htmlToText: typeof htmlToText;
};
export default _default;
