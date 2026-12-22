// Runs pfm away from the page, so a long sum cannot freeze it.
// pfm is written in Go; "make dist" in its repository builds pfm.wasm.gz and wasm_exec.js.
importScripts("wasm_exec.js");

// Along with what pfm sends, the page gets every symbol at the start.
self.pfmSend = (what, text) => postMessage([what, text, what === "ready" ? pfmSymbols() : []]);

onmessage = ({ data: [what, text, width] }) => {
	if (what === "run") pfmRun(text, width);
	if (what === "line") pfmLine(text, width);
	if (what === "menu") postMessage(["menu", text, pfmMenu(text)]);
};

// Calls inside calls can go too deep for the browser, and that ends pfm.
onerror = onunhandledrejection = () => pfmSend("crash", "");

async function start() {
	const go = new Go();
	const file = await fetch("pfm.wasm.gz");
	const wasm = new Response(file.body.pipeThrough(new DecompressionStream("gzip")));
	const { instance } = await WebAssembly.instantiate(await wasm.arrayBuffer(), go.importObject);
	go.run(instance);
}

start().catch(() => pfmSend("missing", ""));
