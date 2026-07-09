// 与后端对齐的共享类型（后端为准，camelCase）。

/// 对应后端 core::error::ErrorPayload。
export interface ErrorPayload {
  code: string;
  message: string;
  hint?: string;
}

/// 对应后端 core::progress::ProgressStatus。
export type ProgressStatus = "running" | "done" | "failed";

/// 对应后端 core::progress::ProgressEvent。
export interface ProgressEvent {
  step: string;
  current: number;
  total: number;
  percent: number;
  status: ProgressStatus;
}

// —— F01 工作目录校验（对应 core::workspace::validate）——

/// 问题严重级别。
export type Severity = "error" | "warning";

/// 问题类别。
export type IssueKind =
  | "empty"
  | "whitespace"
  | "nonAscii"
  | "specialChar"
  | "controlChar"
  | "uppercase";

/// 单条路径校验问题。
export interface PathIssue {
  kind: IssueKind;
  severity: Severity;
  message: string;
  segment?: string;
}

/// 路径校验结果（ok 为 true 表示无 error，可含 warning）。
export interface PathValidation {
  path: string;
  ok: boolean;
  issues: PathIssue[];
}
