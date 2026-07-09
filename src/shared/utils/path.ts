/// 从完整路径中提取最后一段目录名（用于 UI 友好显示）。
/// `/Users/dev/dorabox` → `dorabox`
/// `C:\Users\dev\dorabox` → `dorabox`
export function folderName(path: string): string {
  const normalized = path.trim().replace(/[\\/]+$/, "");
  const sep = normalized.includes("\\") ? "\\" : "/";
  const segments = normalized.split(sep);
  return segments.filter(Boolean).pop() ?? path;
}
