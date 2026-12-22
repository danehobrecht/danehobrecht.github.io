// The page's side of pfm: the program, the prompt under it, and the menu of symbols.
const $ = (id) => document.getElementById(id);
const program = $("program"), screen = $("screen"), shown = $("shown"), ask = $("ask"), line = $("line");
const menu = $("menu"), note = $("note");

/* The engine */

let engine, next = "", busy = true;

function start() {
	engine = new Worker("assets/pfm/engine.js");
	engine.onmessage = ({ data: [what, text, rows] }) => {
		if (what === "ready") engine.postMessage(["run", next]);
		if (what === "print") print(text);
		if (what === "ask") wait(text);
		if (what === "menu") open(text, rows);
		if (what === "crash") restart("That went too deep for a browser. Names are forgotten: run the program again.\n");
		if (what === "missing") print("pfm did not load. Check the connection, and load the page again.\n");
	};
}

function restart(why) {
	engine.terminate();
	print(why);
	next = "";
	start();
}

// print adds to the screen. pfm clears it as it would a terminal.
function print(text) {
	const parts = text.split("\x1b[H\x1b[2J");
	if (parts.length > 1) shown.textContent = "";
	shown.textContent += parts.at(-1);
	screen.scrollTop = screen.scrollHeight;
}

// wait shows a prompt, such as pfm> or n =, for the next line.
function wait(prompt) {
	setBusy(false);
	ask.textContent = prompt;
	screen.scrollTop = screen.scrollHeight;
	if (prompt !== "pfm> ") line.focus();
}

function setBusy(is) {
	busy = is;
	line.readOnly = is;
	if (is) ask.textContent = "";
	$("run").firstElementChild.textContent = key(is ? "Stop" : "Run ");
	$("run").setAttribute("aria-label", is ? "Stop" : "Run");
}

function run() {
	shut();
	shown.textContent = "";
	setBusy(true);
	engine.postMessage(["run", program.value]);
}

$("run").onclick = () => {
	if (!busy) return run();
	restart("Stopped. Names are forgotten: run the program again.\n");
};

/* The prompt */

const past = [];
let back = 0;

$("prompt").onsubmit = (e) => {
	e.preventDefault();
	if (busy) return;
	const text = line.value;
	print(ask.textContent + text + "\n");
	if (text.trim() && text !== past.at(-1)) past.push(text);
	back = past.length;
	line.value = "";
	setBusy(true);
	engine.postMessage(["line", text]);
};

function recall(step) {
	back = Math.min(Math.max(back + step, 0), past.length);
	line.value = past[back] ?? "";
	line.setSelectionRange(line.value.length, line.value.length);
}

line.addEventListener("keydown", (e) => {
	if (e.defaultPrevented) return;
	if (e.key === "ArrowUp") recall(-1);
	else if (e.key === "ArrowDown") recall(1);
	else return;
	e.preventDefault();
});

screen.onclick = () => {
	if (getSelection().isCollapsed) line.focus();
};

/* The menu of symbols, which a colon opens */

let field = line, before = "", rows = [], pick = 0;

// upTo returns the line in f as far as the cursor.
const upTo = (f) => f.value.slice(0, f.selectionStart).split("\n").at(-1);

function look(f) {
	shut();
	field = f;
	before = upTo(f);
	if (before.includes(":")) engine.postMessage(["menu", before]);
}

// open shows the menu for text, unless the line has changed since pfm was asked.
function open(text, list) {
	if (!list.length || text !== upTo(field) || document.activeElement !== field) return;
	rows = list;
	menu.replaceChildren(...rows.map(([symbol, name, dim], i) => {
		const row = document.createElement("li");
		row.id = "row" + i;
		row.role = "option";
		row.className = dim ? "dim" : "";
		row.textContent = " " + symbol + "  " + name;
		row.onpointerdown = (e) => {
			e.preventDefault(); // so the field keeps the cursor
		};
		row.onclick = () => take(i);
		return row;
	}));
	field.parentElement.append(menu);
	// Marks such as the repeat bar take no column.
	const column = [...text.slice(0, text.lastIndexOf(":")).replace(/[\p{Mn}\p{Cf}]/gu, "")].length;
	const above = field.value.slice(0, field.selectionStart).split("\n").length;
	menu.hidden = false;
	const most = field.parentElement.clientWidth - menu.offsetWidth;
	const wide = $("wide").getBoundingClientRect().width / 10;
	const style = getComputedStyle(field), edge = field.clientLeft + parseFloat(style.paddingLeft);
	const left = field.offsetLeft + edge + column * wide - field.scrollLeft;
	menu.style.left = Math.max(0, Math.min(left, most)) + "px";
	menu.style.top = field.offsetTop + edge + above * parseFloat(style.lineHeight) - field.scrollTop + 4 + "px";
	field.setAttribute("aria-expanded", "true");
	choose(0);
	if (field === line) screen.scrollTop = screen.scrollHeight;
}

function choose(i) {
	menu.children[pick]?.removeAttribute("aria-selected");
	pick = (i + rows.length) % rows.length;
	const row = menu.children[pick];
	row.setAttribute("aria-selected", "true");
	field.setAttribute("aria-activedescendant", row.id);
	row.scrollIntoView({ block: "nearest" });
}

function take(i) {
	const end = field.selectionStart;
	field.setRangeText(rows[i][3], end - before.length, end, "end");
	field.dispatchEvent(new Event("input"));
}

function shut() {
	menu.hidden = true;
	field.setAttribute("aria-expanded", "false");
	field.removeAttribute("aria-activedescendant");
}

function press(e) {
	if (menu.hidden) return;
	if (e.key === "ArrowDown") choose(pick + 1);
	else if (e.key === "ArrowUp") choose(pick - 1);
	else if (e.key === "Enter" || e.key === "Tab") take(pick);
	else if (e.key === "Escape") shut();
	else return;
	e.preventDefault();
}

for (const f of [program, line]) {
	f.addEventListener("keydown", press, true);
	f.addEventListener("input", () => look(f));
	f.addEventListener("blur", shut);
	f.addEventListener("click", shut);
	f.addEventListener("scroll", shut);
}

/* Keeping a program: in this browser, in a file, or in a link */

const pack = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
	.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const unpack = (s) => new TextDecoder().decode(
	Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)));

const first = program.value;
const mine = () => program.value.trim() && program.value !== first && program.value !== example;
let example = "";

function load(text) {
	if (mine() && program.value !== text && !confirm("Replace your program?")) return false;
	program.value = text;
	keep();
	return true;
}

function keep() {
	localStorage.setItem("pfm", program.value);
	if (location.hash) history.replaceState(null, "", location.pathname);
}

function fromLink() {
	try {
		return unpack(location.hash.slice(1));
	} catch {
		note.textContent = "That link is damaged.";
		return "";
	}
}

program.addEventListener("input", keep);
program.addEventListener("keydown", (e) => {
	if (e.defaultPrevented || e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
	e.preventDefault();
	if (!busy) run();
});

$("open").onclick = () => $("file").click();
$("file").onchange = async () => {
	const file = $("file").files[0];
	if (file && load(await file.text())) note.textContent = "Opened " + file.name + ".";
	$("file").value = "";
};

$("save").onclick = () => {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([program.value]));
	a.download = "program.pfm";
	a.click();
	URL.revokeObjectURL(a.href);
	note.textContent = "Saved program.pfm.";
};

$("link").onclick = async () => {
	history.replaceState(null, "", "#" + pack(program.value));
	try {
		await navigator.clipboard.writeText(location.href);
		note.textContent = "Copied a link to this program.";
	} catch {
		note.textContent = "The link to this program is in the address bar.";
	}
};

// An example is lines to type, then answers, which start with $.
for (const b of document.querySelectorAll(".code button")) {
	b.onclick = () => {
		const text = b.textContent.trim().split("\n").filter((l) => !l.startsWith("$")).join("\n") + "\n";
		if (!load(text)) return;
		example = text;
		if (!busy) run();
		$("try").scrollIntoView({ block: "nearest" });
	};
}

// key draws a computer key, like the ones on the rest of the site.
function key(name) {
	const bar = "_".repeat(name.length);
	return ` ${bar}__ \n||${name}||\n||${bar}||\n|/${bar}\\|`;
}

program.value = (location.hash && fromLink()) || localStorage.getItem("pfm") || first;
setBusy(true);
start();
