import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { it } from "node:test";
import { requestAsyncInterrupt, requestAsyncStop, requestAsyncTimeout } from "../../src/runs/background/control-channel.ts";
import { runSubagent } from "../../src/runs/background/subagent-runner.ts";
import { createFakeChildSessions } from "../support/fake-child-session.ts";

for (const [outcome, request, terminalState] of [
	["stopped", requestAsyncStop, "stopped"],
	["timed_out", requestAsyncTimeout, "failed"],
] as const) {
	it(`does not announce a pause after the runner is ${outcome}`, async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "pi-runner-disposition-"));
		const asyncDir = path.join(root, "run");
		fs.mkdirSync(asyncDir);
		try {
			request(asyncDir, { source: "test" });
			requestAsyncInterrupt(asyncDir, { source: "test" });
			await runSubagent({
				id: "run", steps: [{ agent: "worker", task: "hold" }], resultPath: path.join(asyncDir, "result.json"), cwd: root,
				placeholder: "{previous}", asyncDir, sessionId: "test", artifactConfig: { enabled: false }, share: false,
			}, createFakeChildSessions(() => root).factory);

			const events = fs.readFileSync(path.join(asyncDir, "events.jsonl"), "utf8").trim().split("\n")
				.map((line) => (JSON.parse(line) as { type: string }).type);
			assert.deepEqual(events.filter((type) => type === `subagent.run.${outcome}` || type === "subagent.run.paused"), [`subagent.run.${outcome}`]);
			const result = JSON.parse(fs.readFileSync(path.join(asyncDir, "result.json"), "utf8")) as { state: string };
			assert.equal(result.state, terminalState);
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	});
}
