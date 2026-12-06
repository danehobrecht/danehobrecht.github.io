// Pressing a key in the name at the top flips it, up or down, until the
// press ends. The name is one block of text, so the pressed key is found by
// its row and column, and the block is redrawn with that key flipped.

const pre = document.querySelector('#name pre');
const art = pre.textContent;
const lines = art.split('\n');

// The keys, row by row, in groups of touching keys. Groups are 9 spaces apart.
const rows = [[['D ', 'A ', 'N ', 'E '], [' Enter ']], [['H ', 'O ', 'B ', 'R ', 'E ', 'C ', 'H ', 'T ']]];
const gap = 9;

// Each key's row, column, and label, and whether the page drew it down
// (no top edge above its label).
const keys = [];
rows.forEach((groups, row) => {
	let col = 0;
	groups.forEach((group, g) => {
		for (const label of group) {
			keys.push({ row, g, col, label, down: lines[row * 4][col + 1] === ' ' });
			col += label.length + 3;
		}
		col += 1 + gap;
	});
});

// face returns a key's four lines, without the edges it shares with its neighbors.
function face(label, down) {
	const bar = '_'.repeat(label.length);
	return down
		? [' '.repeat(label.length + 2), '_' + bar + '_', '|' + label + '|', '|' + bar + '|']
		: ['_' + bar + '_', '|' + label + '|', '|' + bar + '|', '/' + bar + '\\'];
}

// draw returns the whole name, with flipped drawn the other way.
function draw(flipped) {
	const out = [];
	rows.forEach((groups, row) => {
		const text = ['', '', '', ''];
		groups.forEach((_, g) => {
			const ks = keys.filter((k) => k.row === row && k.g === g);
			const down = ks.map((k) => k.down !== (k === flipped));
			for (let l = 0; l < 4; l++) {
				if (text[l]) text[l] += ' '.repeat(gap);
				for (let i = 0; i <= ks.length; i++) {
					const side = (j) => j >= 0 && j < ks.length && l > 0 && !(l === 1 && down[j]);
					text[l] += side(i - 1) || side(i) ? '|' : ' ';
					if (i < ks.length) text[l] += face(ks[i].label, down[i])[l];
				}
			}
		});
		out.push(...text);
	});
	return out.join('\n');
}

// press flips the key under the pointer, if any. Holding the button and
// dragging moves the press from key to key.
let pressing = false;
function press(e) {
	const box = pre.getBoundingClientRect();
	const col = Math.floor(((e.clientX - box.left) / box.width) * lines[0].length);
	const row = Math.floor(((e.clientY - box.top) / box.height) * lines.length / 4);
	const key = keys.find((k) => k.row === row && col >= k.col && col <= k.col + k.label.length + 2);
	pre.textContent = key ? draw(key) : art;
}
pre.addEventListener('pointerdown', (e) => {
	pressing = true;
	press(e);
});
pre.addEventListener('pointermove', (e) => pressing && press(e));
for (const type of ['pointerup', 'pointerleave', 'pointercancel']) {
	pre.addEventListener(type, () => {
		pressing = false;
		pre.textContent = art;
	});
}
