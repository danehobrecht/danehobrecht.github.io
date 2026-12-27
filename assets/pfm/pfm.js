// The page's side of pfm: the program, the answers, the symbols, and their menu.
const $ = (id) => document.getElementById(id);
const program = $("program"), screen = $("screen"), ask = $("ask"), line = $("line"), menu = $("menu");

/* The engine */

let engine, next = "", busy = true;

function start() {
	engine = new Worker("assets/pfm/engine.js");
	engine.onmessage = ({ data: [what, text, rows] }) => {
		if (what === "ready") {
			if (!$("symbols").childElementCount) lay(rows);
			engine.postMessage(["run", next, across()]);
		}
		if (what === "print" && text !== "Type ? for help.\n") print(text); // the empty line says so here
		if (what === "ask") wait(text);
		if (what === "menu") open(text, rows);
		if (what === "crash") restart("That went too deep for a browser.");
		if (what === "missing") print("pfm did not load. Check the connection, and load the page again.\n");
	};
}

function restart(why) {
	engine.terminate();
	print(why + " Names are forgotten, so run the program again.\n");
	setBusy(true);
	start();
}

// across returns how many characters a graph may be across: 64, or fewer on a phone.
function across() {
	const inside = screen.clientWidth - 2 * parseFloat(getComputedStyle(screen).paddingLeft);
	return Math.min(64, Math.floor(inside / $("wide").getBoundingClientRect().width * 10));
}

// print adds to the answers. pfm clears them as it would a terminal.
function print(text) {
	const parts = text.split("\x1b[H\x1b[2J");
	if (parts.length > 1) screen.textContent = "";
	screen.textContent += parts.at(-1);
	screen.scrollTop = screen.scrollHeight;
}

// wait shows a prompt, such as pfm>, n =, or ...> when a statement goes on, for the next line.
function wait(prompt) {
	setBusy(false);
	ask.textContent = prompt.slice(0, -1); // all but the last space, so ...> keeps its indent
	line.placeholder = goingOn() ? "Type the next line" :
		prompt === "pfm> " ? "Type math here, like 2 + 2, or ? for help" : "Type a value, then press Enter";
	if (prompt !== "pfm> ") line.focus();
}

const goingOn = () => ask.textContent.startsWith("...>");

function setBusy(is) {
	busy = is;
	$("run").disabled = $("enter").disabled = is;
	$("stop").disabled = !is;
}

function run() {
	if (busy) return;
	shut();
	screen.textContent = "";
	setBusy(true);
	engine.postMessage(["run", program.value, across()]);
}

$("run").onclick = run;
$("stop").onclick = () => restart("Stopped.");

/* The line under the answers */

const past = [];
let back = 0;

$("machine").onsubmit = (e) => {
	e.preventDefault();
	if (busy) return;
	const text = line.value;
	print(ask.textContent + " " + text + "\n");
	if (text.trim() && goingOn()) past.push(past.pop().replace(/\s*#.*/, "") + " " + text); // one statement
	else if (text.trim() && text !== past.at(-1)) past.push(text);
	back = past.length;
	line.value = "";
	setBusy(true);
	engine.postMessage(["line", text, across()]);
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

/* The symbols: a button for each, and a menu, which a colon opens */

let field = program, before = "", rows = [], pick = 0; // field is where the cursor is, or was last

// lay makes the buttons, from pfm's own list of symbols.
function lay(symbols) {
	$("symbols").append(...symbols.map(([shown, types, name]) => {
		const b = document.createElement("button");
		b.type = "button";
		b.title = ":" + name;
		b.ariaLabel = name;
		b.textContent = shown;
		b.onmousedown = (e) => e.preventDefault(); // so the field keeps the cursor
		b.onclick = () => {
			field.focus();
			field.setRangeText(types, field.selectionStart, field.selectionEnd, "end");
			field.dispatchEvent(new Event("input"));
		};
		return b;
	}));
}

// upTo returns the line in f as far as the cursor.
const upTo = (f) => f.value.slice(0, f.selectionStart).split("\n").at(-1);

function look() {
	shut();
	before = upTo(field);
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
		row.onpointerdown = row.onmousedown = (e) => e.preventDefault();
		row.onclick = () => take(i);
		return row;
	}));
	field.parentElement.append(menu);
	menu.hidden = false;
	place(text);
	field.setAttribute("aria-expanded", "true");
	choose(0);
}

// place puts the menu under the colon.
function place(text) {
	// Marks such as the repeat bar take no column.
	const column = [...text.slice(0, text.lastIndexOf(":")).replace(/[\p{Mn}\p{Cf}]/gu, "")].length;
	const above = field.value.slice(0, field.selectionStart).split("\n").length;
	const style = getComputedStyle(field), edge = field.clientLeft + parseFloat(style.paddingLeft);
	const left = edge + column * $("wide").getBoundingClientRect().width / 10 - field.scrollLeft;
	const most = field.parentElement.clientWidth - menu.offsetWidth;
	menu.style.left = Math.max(0, Math.min(left, most)) + "px";
	menu.style.top = field.offsetTop + edge + above * parseFloat(style.lineHeight) - field.scrollTop + 4 + "px";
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
	f.addEventListener("focus", () => {
		field = f;
	});
	f.addEventListener("keydown", press, true);
	f.addEventListener("input", look);
	f.addEventListener("blur", shut);
	f.addEventListener("click", shut);
	f.addEventListener("scroll", shut);
}

/* Keeping a program: in this browser, in a file, or in a link */

const pack = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
	.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const unpack = (s) => new TextDecoder().decode(
	Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)));

// The programs in the examples: what comes after each pfm>.
const examples = [...document.querySelectorAll("#examples pre")].map((shown) =>
	[...shown.textContent.matchAll(/^pfm> (.*)/gm)].map((m) => m[1] + "\n").join(""));

// load replaces the program, after asking if the reader wrote the one that is there.
function load(text) {
	const mine = program.value.trim() && ![...examples, text].includes(program.value);
	if (mine && !confirm("Replace your program?")) return false;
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
		print("That link is damaged, so its program did not load.\n");
		return "";
	}
}

program.addEventListener("input", keep);
program.addEventListener("keydown", (e) => {
	if (e.defaultPrevented || e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
	e.preventDefault();
	run();
});

let name = "program.pfm"; // what the file is called

$("open").onclick = () => $("file").click();
$("file").onchange = async () => {
	const file = $("file").files[0];
	if (file && load(await file.text())) name = file.name;
	$("file").value = "";
};

$("save").onclick = async () => {
	try {
		await (window.showSaveFilePicker ? saveTo() : download());
	} catch (e) {
		if (e.name !== "AbortError") print("The file was not saved. " + e.message + "\n"); // AbortError is Cancel
	}
};

// saveTo lets the reader choose where the file goes. Only some browsers can.
async function saveTo() {
	const types = [{ description: "pfm program", accept: { "text/plain": [".pfm"] } }];
	const file = await showSaveFilePicker({ suggestedName: name, types });
	const out = await file.createWritable();
	await out.write(program.value);
	await out.close();
	name = file.name;
}

// download asks for a name, and puts the file where the browser puts downloads.
function download() {
	const typed = prompt("Save as:", name)?.trim();
	if (!typed) return;
	name = typed.includes(".") ? typed : typed + ".pfm";
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([program.value]));
	a.download = name;
	a.click();
	URL.revokeObjectURL(a.href);
}

// The link goes in the address bar too, for a browser that will not copy it.
$("link").onclick = async () => {
	history.replaceState(null, "", "#" + pack(program.value));
	try {
		await navigator.clipboard.writeText(location.href);
	} catch {
		return;
	}
	$("link").textContent = "Copied";
	setTimeout(() => {
		$("link").textContent = "Copy Link";
	}, 1500);
};

document.querySelectorAll("#examples button").forEach((b, i) => {
	b.onclick = () => {
		if (load(examples[i])) $("machine").scrollIntoView();
	};
});

const kept = localStorage.getItem("pfm") ?? "";
program.value = (location.hash && fromLink()) || (examples.includes(kept) ? "" : kept); // an example is not the reader's own
setBusy(true);
start();
