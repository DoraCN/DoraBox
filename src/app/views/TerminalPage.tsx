import { TerminalView } from "../../features/terminal/TerminalView";

export function TerminalPage() {
  return (
    <div style={{ width: "100%", height: "100%" }}>
      <TerminalView id="terminal-full-instance" />
    </div>
  );
}
