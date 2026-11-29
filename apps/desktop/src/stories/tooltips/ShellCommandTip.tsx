/** @jsxImportSource @solidjs/web */
import { For } from "solid-js";
import { useTranslationDictionary } from "../../mainview/i18n";
import { shellTip, ToolBlock } from "../../mainview/ToolBlock";
import { TooltipBody, tooltipClass } from "../../mainview/Tooltip";

/** The clipped-command Tooltip of shell headers, pinned under the real header. */
export type ShellPhase = "running" | "done" | "error";
type Sample = {
  shell: "bash" | "powershell";
  command: string;
  timeout?: number;
  seconds: number;
  exitCode: number;
  output: string;
};
const samples: Sample[] = [
  {
    shell: "bash",
    command:
      "pnpm --filter @pig/desktop exec vitest run src/mainview/ToolBlock.test.tsx src/mainview/tooltip-ui.test.ts --reporter=verbose --coverage.enabled=false",
    timeout: 120,
    seconds: 12.4,
    exitCode: 1,
    output:
      " ✓ ToolBlock.test.tsx (12)\n × tooltip-ui.test.ts (3)\n\n Tests  1 failed | 14 passed",
  },
  {
    shell: "powershell",
    command: [
      "Get-ChildItem apps/desktop/src -Recurse -File -Filter *.test.ts |",
      "  Where-Object { $_.Length -gt 4kb } |",
      "  Sort-Object Length -Descending |",
      "  Select-Object -First 20 Name, Length",
    ].join("\n"),
    seconds: 0.8,
    exitCode: 1,
    output:
      "Name             Length\n----             ------\napp.test.ts        1824",
  },
];
function toolData(sample: Sample, phase: ShellPhase) {
  const exitCode = phase === "done" ? 0 : sample.exitCode;
  const text =
    phase === "done"
      ? sample.output
      : `${sample.output}\nCommand exited with code ${exitCode}`;
  return {
    call: {
      id: `${sample.shell}-${phase}`,
      name: sample.shell,
      arguments: {
        command: sample.command,
        timeout: sample.timeout,
      },
    },
    live: phase === "running",
    state:
      phase === "running"
        ? undefined
        : {
            status: phase,
            result: {
              content: [
                {
                  type: "text",
                  text,
                },
              ],
              structuredContent: {
                exit_code: exitCode,
                wall_time_seconds: sample.seconds,
              },
            },
          },
  } as Parameters<typeof ToolBlock>[0];
}
export function ShellCommandTips(_props: { phase: ShellPhase }) {
  const translationDictionary = useTranslationDictionary();
  return (
    <div class="sct-grid">
      {
        <For each={samples} keyed={(sample) => sample.shell}>
          {(_item, _index) => (
            <div class="sct-case">
              <div class="sct-chat">
                <ToolBlock {...toolData(_item(), _props.phase)} />
              </div>
              <div class={`${tooltipClass("detail")} sct-tip`}>
                <TooltipBody
                  content={shellTip(translationDictionary(), {
                    command: _item().command,
                    language: _item().shell,
                    status: _props.phase,
                    exitCode:
                      _props.phase === "error" ? _item().exitCode : undefined,
                    seconds:
                      _props.phase === "running" ? undefined : _item().seconds,
                    timeout: _item().timeout,
                    lines: _item().output.split("\n").length,
                  })}
                />
              </div>
            </div>
          )}
        </For>
      }
    </div>
  );
}
