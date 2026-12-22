// Runs pfm away from the page, so a long sum cannot freeze it.
// pfm is written in Go; "make dist" in its repository builds pfm.wasm.gz and wasm_exec.js.
importScripts("wasm_exec.js");

// Along with what pfm sends, the page gets every symbol at the start, and at each prompt, what is defined.
self.pfmSend = (what, text) => {
	if (what === "ready") postMessage([what, text, pfmSymbols()]);
	else if (what === "ask") postMessage([what, text, pfmNames()]);
	else postMessage([what, text]);
};

onmessage = ({ data: [what, text] }) => {
	if (what === "run") pfmRun(text);
	if (what === "line") pfmLine(text);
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
