#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste do contraste do texto e das setas (guia de UI)
---------------------------------------------------------------

Em Node, sem navegador:

  - o contraste: lê as variáveis do css/styles.css e do css/theme.css, roda o js/theme.js com alguns temas de cores e
    confere 4,5:1 em cada texto sobre os fundos em que ele aparece, no claro e no escuro. No escuro, também a tinta
    preta sobre o degradê inteiro. No claro, o branco sobre a ponta clara do degradê fica de fora: é uma decisão à parte, da cara da marca;
  - as setas: voltar é a reta e desfazer é a curva, e os dois desenhos moram só no js/setas.js.

uso: node extension/scripts/test-contraste-e-setas.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const CLIENT = path.resolve(__dirname, '../client');
const MINIMO = 4.5;
let failed = 0;

function test(name, fn) {
	try {
		fn();
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err.message).split('\n').join('\n    '));
	}
}

function read(file) {
	return fs.readFileSync(path.join(CLIENT, file), 'utf8');
}

// os arquivos de uma pasta de client/ (e das de dentro), sem as bibliotecas e o retrato dos ícones
function files(dir, ext) {
	return fs.readdirSync(path.join(CLIENT, dir), { withFileTypes: true }).reduce((out, f) => {
		const rel = path.join(dir, f.name);

		if (f.isDirectory()) return /^(lib|icons|fonts)$/.test(f.name) ? out : out.concat(files(rel, ext));

		return f.name.endsWith(ext) ? out.concat(rel) : out;
	}, []);
}

/* ---------- as cores ---------- */

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const over = (top, base, alpha) => top.map((v, i) => v * alpha + base[i] * (1 - alpha));

function luminance(c) {
	const v = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : Math.pow((x / 255 + 0.055) / 1.055, 2.4)));

	return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

function contrast(a, b) {
	const x = luminance(a);
	const y = luminance(b);

	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// as variáveis do primeiro bloco com este seletor
function cssVars(css, selector) {
	const start = css.indexOf(selector + ' {');
	const out = {};

	assert.ok(start >= 0, 'não achei o bloco ' + selector);
	css.slice(start, css.indexOf('\n}', start)).replace(/(--[\w-]+):\s*([^;]+);/g, (all, name, value) => {
		out[name] = value.trim();
	});

	return out;
}

const LIGHT = cssVars(read('css/styles.css'), ':root');
const DARK = Object.assign({}, LIGHT, cssVars(read('css/theme.css'), ':root[data-theme="dark"]'));

const TEMAS = {
	'o padrão': {},
	'laranja → roxo': { accent: '#e8590c', gradientStart: '#ffa94d', gradientEnd: '#7b2cbf' },
	'cores claras': { accent: '#ffd75e', gradientStart: '#fff3b0', gradientEnd: '#ffc94a' },
	'cores escuras': { accent: '#1b3a8a', gradientStart: '#0b7285', gradientEnd: '#2b0a57' },
	'verde → vermelho': { accent: '#0ca678', gradientStart: '#12b886', gradientEnd: '#c92a2a' },
	'sólido': { background: 'solid' },
	'sólido escuro': { background: 'solid', accent: '#1b3a8a' }
};

// as variáveis como a janela as vê: as do CSS com as que o theme.js põe por cima
function themeVars(theme, mode) {
	const set = {};
	const ctx = {
		localStorage: { getItem: () => JSON.stringify(Object.assign({}, theme, { mode: mode })), setItem() { } },
		document: { documentElement: { setAttribute() { }, style: { setProperty: (n, v) => { set[n] = v; } } }, dispatchEvent() { } },
		CustomEvent: function () { }
	};

	ctx.window = ctx;
	vm.runInNewContext(read('js/theme.js'), ctx);

	const vars = Object.assign({}, mode === 'dark' ? DARK : LIGHT, set);

	return function color(name) {
		const value = vars[name];
		const alias = /^var\((--[\w-]+)\)$/.exec(value);

		if (alias) return color(alias[1]);
		assert.ok(/^#[0-9a-f]{6}$|^\d+ \d+ \d+$/.test(value), name + ' não é uma cor simples: ' + value);

		return value[0] === '#' ? hexToRgb(value) : value.split(' ').map(Number);
	};
}

// texto → os fundos em que ele aparece
const FOLHAS = ['--surface', '--surface-soft', '--blue-50'];
const PARES = {
	'--text-primary': FOLHAS.concat('--surface-muted', '--waiting-bg-realce'),
	'--text-secondary': FOLHAS.concat('--surface-muted', '--waiting-bg-realce'),
	'--text-tertiary': FOLHAS.concat('--surface-muted'),
	'--text-label': FOLHAS.concat('--surface-muted'),
	'--text-control': FOLHAS.concat('--surface-muted'),
	'--blue-500': FOLHAS,
	'--blue-ink': FOLHAS,
	'--waiting': ['--surface', '--waiting-bg'],
	'--waiting-no-realce': ['--waiting-bg-realce'],
	'--success': ['--surface', '--success-bg', '--success-surface'],
	'--danger': ['--surface', '--danger-bg', '--danger-surface']
};

Object.keys(TEMAS).forEach((nome) => {
	['light', 'dark'].forEach((mode) => {
		test('contraste, ' + nome + ', ' + (mode === 'dark' ? 'escuro' : 'claro'), () => {
			const color = themeVars(TEMAS[nome], mode);
			const low = [];
			const check = (what, text, base) => {
				const c = contrast(text, base);

				if (c < MINIMO) low.push(what + ': ' + c.toFixed(2) + ':1');
			};

			Object.keys(PARES).forEach((text) => PARES[text].forEach((base) => check(text + ' sobre ' + base, color(text), color(base))));

			if (mode === 'dark') {
				const ink = color('--on-brand');
				const stops = TEMAS[nome].background === 'solid' ? ['--blue-500'] : ['--blue-400', '--blue-mid', '--blue-600'];

				stops.forEach((stop, i) => {
					[0, 0.25, 0.5, 0.75].forEach((t) => {
						const base = i ? over(color(stops[i - 1]), color(stop), t) : color(stop);

						check('a tinta a 88% sobre o degradê, perto de ' + stop, over(ink, base, 0.88), base);
					});
				});
			}
			assert.ok(!low.length, Array.from(new Set(low)).join('\n'));
		});
	});
});

// o balão do tour, no escuro: o véu preto dele em cima do degradê, com a tinta a 88% (o texto) por cima
test('o véu do balão do tour, no escuro, deixa o texto ler', () => {
	const rule = /:root\[data-theme="dark"\] \.tour-card \{([^}]*)\}/.exec(read('css/theme.css'));
	const veils = rule ? (rule[1].match(/--on-brand\) \/ (\d+)%/g) || []).map((v) => +/(\d+)%/.exec(v)[1] / 100) : [];
	const low = [];

	assert.ok(veils.length, 'não achei o véu do .tour-card escuro no css/theme.css');
	Object.keys(TEMAS).forEach((nome) => {
		const color = themeVars(TEMAS[nome], 'dark');
		const ink = color('--on-brand');

		(TEMAS[nome].background === 'solid' ? ['--blue-500'] : ['--blue-400', '--blue-mid', '--blue-600']).forEach((stop) => {
			veils.forEach((veil) => {
				const base = over(ink, color(stop), veil);
				const c = contrast(over(ink, base, 0.88), base);

				if (c < MINIMO) low.push(nome + ', ' + stop + ', véu de ' + Math.round(veil * 100) + '%: ' + c.toFixed(2) + ':1');
			});
		});
	});
	assert.ok(!low.length, low.join('\n'));
});

test('os tons repetidos no js/theme.js são os do CSS', () => {
	const theme = read('js/theme.js');

	['--surface', '--surface-soft'].forEach((n) => assert.ok(theme.indexOf("light: '" + LIGHT[n] + "', dark: '" + DARK[n] + "'") >= 0, n));
	assert.ok(theme.indexOf("DARK_TERTIARY = '" + DARK['--text-tertiary'] + "'") >= 0, '--text-tertiary');
});

// guia de UI: texto sobre o degradê, no mínimo 88% da tinta. menos só no placeholder e no puxador (um ícone: 3:1)
test('texto sobre o degradê com 88% ou mais da tinta', () => {
	const low = [];

	files('css', '.css').forEach((f) => {
		read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (all, selector, body) => {
			const m = /(?:^|[\s;])color:\s*rgb\(var\(--on-brand\) \/ (\d+)%\)/.exec(body);
			const pct = m ? +m[1] : 100;

			if (pct > 0 && pct < 88 && !/::placeholder|drag-handle|mini-button/.test(selector)) low.push(f + ': ' + selector.trim().replace(/\s+/g, ' ') + ' (' + pct + '%)');
		});
	});
	assert.ok(!low.length, low.join('\n'));
});

test('a versão desmarcada d\'O VERSIONADOR não perde contraste por opacidade', () => {
	const rule = /\.vs-row:not\(\.is-on\) \.fw-text > \* \{([^}]*)\}/.exec(read('css/versioner.css'));

	assert.ok(rule && !/opacity/.test(rule[1]) && /--text-tertiary/.test(rule[1]), 'a regra saiu ou voltou a usar opacidade');
});

/* ---------- as setas ---------- */

const PAGES = files('.', '.html');
const SCRIPTS = files('js', '.js').filter((f) => f !== path.join('js', 'setas.js'));

test('os desenhos das setas de voltar e de desfazer moram só no js/setas.js', () => {
	const bad = [];

	// a reta (a linha e a ponta), a ponta sozinha, a curva, e as setas escritas como texto de um botão
	const COPIAS = [/M(19|20) 12H\d(\.\d)?\s*M1\d(\.\d)? \d(\.\d)?l-/, /M1\d(\.\d)? \d(\.\d)?l-([5-7]) \3 \3 \3/, /M9 14 ?(L ?)?4\.5 9\.5/, /['">][←↩↶⟲↺‹]['"<]/];

	PAGES.concat(SCRIPTS).forEach((f) => {
		read(f).split('\n').forEach((line, i) => {
			if (COPIAS.some((re) => re.test(line))) bad.push(f + ':' + (i + 1));
		});
	});
	assert.ok(!bad.length, 'use o data-seta ou o PAD_SETAS: ' + bad.join(', '));
});

test('no HTML, o botão de voltar tem a seta reta e o de desfazer, a curva', () => {
	let seen = 0;

	PAGES.forEach((f) => {
		(read(f).match(/<button\b[\s\S]*?<\/button>/g) || []).forEach((button) => {
			const word = /(?:title|aria-label)="(voltar|desfazer)\b/i.exec(button) || /id="[\w-]*(back|undo)"/.exec(button);

			if (!word || !/<svg/.test(button)) return;
			seen++;

			const seta = /^(voltar|back)$/i.test(word[1]) ? 'voltar' : 'desfazer';

			assert.ok(button.indexOf('data-seta="' + seta + '"') >= 0, f + ': ' + /id="[^"]*"/.exec(button) + ' devia ter data-seta="' + seta + '"');
		});
	});
	assert.ok(seen >= 7, 'só achei ' + seen + ' botões: a leitura do HTML quebrou?');
});

test('a janela que usa uma seta carrega o js/setas.js antes', () => {
	PAGES.forEach((f) => {
		const html = read(f);
		const scripts = (html.match(/src="js\/[^"]+"/g) || []).map((s) => s.slice(5, -1));
		const first = scripts.findIndex((s) => /PAD_SETAS/.test(read(s)) && s !== 'js/setas.js');
		const at = scripts.indexOf('js/setas.js');

		if (first >= 0 || /data-seta=/.test(html)) assert.ok(at >= 0 && (first < 0 || at < first), f + ' não carrega o js/setas.js antes de usar');
	});
});

test('o js/setas.js desenha as setas do HTML', () => {
	const node = { innerHTML: '', getAttribute: () => 'voltar' };
	const ctx = { document: { querySelectorAll: () => [node] } };

	ctx.window = ctx;
	vm.runInNewContext(read('js/setas.js'), ctx);
	assert.ok(node.innerHTML && ctx.PAD_SETAS.voltar.indexOf(node.innerHTML) > 0);
	// o próprio desenho: voltar é a linha reta com a ponta à esquerda; desfazer, a ponta à esquerda com a volta (o arco)
	assert.ok(/M19 12H5M11 6l-6 6 6 6/.test(ctx.PAD_SETAS.voltar) && !/[aAcCqQ]\d/.test(ctx.PAD_SETAS.voltar), 'voltar não é a seta reta para a esquerda');
	assert.ok(/M9 14 4\.5 9\.5 9 5/.test(ctx.PAD_SETAS.desfazer) && /M4\.5 9\.5H14a5\.5/.test(ctx.PAD_SETAS.desfazer), 'desfazer não é a seta curva para a esquerda');
});

console.log('\n' + (failed ? failed + ' caso(s) com problema.' : 'tudo certo.'));
process.exit(failed ? 1 : 0);
