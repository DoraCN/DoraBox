import { Outlet } from "react-router";
import { Rail } from "./Rail";
import { StatusBar } from "./StatusBar";
import { TerminalDock } from "./TerminalDock";

export function Shell() {
  return (
    <div
      data-testid="shell"
      style={{
        display: "grid",
        gridTemplateColumns: "56px 1fr",
        gridTemplateRows: "40px 1fr auto",
        height: "100vh",
        width: "100vw",
      }}
    >
      <StatusBar />
      <div style={{ gridColumn: 2, gridRow: 1 }} />
      <Rail />
      <main
        data-testid="main-content"
        style={{
          gridColumn: 2,
          gridRow: 2,
          overflow: "auto",
          padding: 24,
        }}
      >
        <Outlet />
      </main>
      <div
        style={{
          gridColumn: "1 / -1",
          gridRow: 3,
        }}
      >
        <TerminalDock />
      </div>
    </div>
  );
}
