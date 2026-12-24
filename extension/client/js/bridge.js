/*

---------------------------------------------------------------
> ponte painel ↔ host (ExtendScript)
---------------------------------------------------------------

Fala com o After Effects pela API nativa do CEP (window.__adobe_cep__), sem depender
da CSInterface.js da Adobe. → window.PAD_BRIDGE

E o Node do painel (o CEP abre o painel com o Node ligado): os módulos, o disco, os
programas e a rede. → window.PAD_NODE

As duas são a fronteira do painel com o mundo de fora: no modo de teste (o navegador,
com ?mock na página: js/modo-de-teste.js), o js/mock-host.js troca o call da ponte
pelo host de mentira e a rede e o disco do PAD_NODE pelos de mentira. O resto do
painel não sabe se está no teste.

*/

(function () {
	'use strict';

	var cep = window.__adobe_cep__;

	function evalScript(code) {
		return new Promise(function (resolve) {
			cep.evalScript(code, resolve);
		});
	}

	// Serializa para um literal de string seguro dentro do evalScript.
	function literal(str) {
		return JSON.stringify(str).split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029');
	}

	// Pasta 'host' ao lado da pasta 'client' desta página (o código vive na rede: a página foi aberta de lá).
	function hostFolder() {
		var path = decodeURIComponent(location.pathname).replace(/\/client\/[^/]*$/, '/host');

		if (location.host) return '//' + location.host + path; // Windows: \\servidor\share (file://servidor/share)
		if (/^\/[A-Za-z]:\//.test(path)) return path.slice(1); // Windows: C:/...

		return path;
	}

	// a assinatura do código do host (host/ e regras/), pelo Node do painel: os arquivos e as datas, lidos em paralelo e sem
	// travar o After. '' sem o Node, ou se algum não pôde ser lido: o host calcula a dele (host/loader.jsx)
	async function codeSignature() {
		var files = await PAD_NODE.codeFiles(hostFolder().replace(/\/host$/, ''), ['host', 'regras']);

		return files ? 'node|' + files.map(function (f) {
			return f.file + ':' + Math.floor(f.mtimeMs / 1000);
		}).join(';') : '';
	}

	// Carrega o host da rede na primeira chamada do painel, e de novo se algum arquivo dele mudou.
	var hostReady = null;
	var HOST_BUSY_MS = 60000; // o código mudou no meio de um fluxo (preencher, migrar, coletar): confere de novo depois disso

	async function loadHost() {
		var host = literal(hostFolder());
		var signature = literal(await codeSignature());
		var state = await evalScript('try{$.evalFile(new File(' + host + '+"/loader.jsx"));PADX_hostState(' + host + ',' + signature + ')}catch(e){"erro: #PAD_067 - "+e}');

		if (state === 'load') state = await evalScript('try{$.evalFile(new File(' + host + '+"/index.jsx"));PADX_hostLoaded()}catch(e){"erro: #PAD_067 - "+e}');

		if (state === 'ocupado') {
			setTimeout(function () {
				hostReady = null;
			}, HOST_BUSY_MS);

			return;
		}

		if (state !== 'ok' && state !== 'loaded') throw new Error(String(state).replace(/^erro: /, '') || '#PAD_067 - o host do After Effects não carregou');
	}

	function ensureHost() {
		if (!hostReady) {
			hostReady = loadHost().then(networkDrives).catch(function (err) {
				hostReady = null; // tenta de novo na próxima chamada (a rede pode voltar)
				throw err;
			});
		}

		return hostReady;
	}

	// no Windows, diz ao PAD_NODE quais letras são de rede (o mapa de drives da equipe). sem esperar a resposta
	function networkDrives() {
		if (!PAD_NODE.fs || PAD_NODE.platform() !== 'win32') return;

		evalScript('try{PADX_networkDrives()}catch(e){"?"}').then(function (letters) {
			if (/^[a-z]*$/i.test(String(letters))) PAD_NODE.setNetworkLetters(letters);
		});
	}

	// as consultas dos relógios ainda sem resposta (poll): 'método + argumentos' → a promessa
	var pending = {};
	var asked = {}; // os métodos já perguntados pelo poll desde que a janela abriu ou ganhou o foco
	var POLL_MS = 60000; // sem resposta até aqui, a consulta é mandada de novo (poll)

	// Chama PADX[method](args) no host. Resolve com os dados ou rejeita com Error. Pode ser uma ação: a consulta pedida
	// depois dela não aproveita uma resposta de antes (poll)
	function call(method, args) {
		pending = {};

		return send(method, args);
	}

	// A consulta que um relógio repete (a aparência, o projeto aberto, a seleção…). Com o After ocupado (um render, um
	// import), a mesma consulta ainda sem resposta é aproveitada: a fila não cresce, e o After não volta com centenas de
	// pedidos iguais para responder. Quem chama declara, uma a uma, que ela só lê: nunca uma ação, nem a leitura que
	// confere o resultado de uma (essas vão pelo call)
	// A primeira pergunta de cada método ao abrir a janela, ou depois do foco nela, é da pessoa; as outras são do relógio, e
	// o host não insiste com o servidor que não responde (padSemInsistir)
	// daPessoa: a leitura inteira que ela pediu (abrir, o foco, depois de uma ação): não aproveita a que já esperava, e o host
	// confere tudo de novo, como no call; mas, por ser só leitura, a resposta que se perde é pedida de novo. o relógio também
	// não aproveita esta: a que se perde não o prende
	function poll(method, args, daPessoa) {
		// no modo de teste, o call é o do host de mentira (mock-host.js): vai por ele, sem aproveitar
		if (window.PAD_BRIDGE.call !== call) return window.PAD_BRIDGE.call(method, args);

		if (daPessoa) {
			pending = {};
			asked[method] = true;

			return askAgain(method, args);
		}

		var key = method + '\n' + JSON.stringify(args || {});

		if (!pending[key]) {
			var p = askAgain(method, args, asked[method] === true);

			asked[method] = true;
			var done = function () {
				if (pending[key] === p) delete pending[key];
			};

			pending[key] = p;
			p.then(done, done);
		}

		return pending[key];
	}

	// A demora não é erro: num render longo, quem chamou o poll só espera (nenhuma janela precisa tratar isso). E uma
	// resposta que se perde não para o relógio: a pergunta vai de novo depois de 1, 2, 4… minutos (cada vez mais espaçada,
	// para não encher a fila do After ocupado), e vale a primeira resposta que chegar
	function askAgain(method, args, doRelogio) {
		return new Promise(function (resolve, reject) {
			var wait = POLL_MS;
			var timer = null;

			function ask() {
				timer = setTimeout(ask, wait);
				wait *= 2;
				send(method, args, doRelogio).then(function (data) {
					clearTimeout(timer);
					resolve(data);
				}, function (err) {
					clearTimeout(timer);
					reject(err);
				});
			}

			ask();
		});
	}

	window.addEventListener('focus', function () {
		asked = {};
	});

	async function send(method, args, doRelogio) {
		var res = await callHost(method, args, doRelogio);

		// o que as libs do host avisariam com alert() (a caixa nativa do After não aparece mais): num evento que a janela
		// mostra (o aviso da barra, a linha do rodapé das outras janelas: util.js)
		if (res.notes && res.notes.length) {
			try {
				window.dispatchEvent(new CustomEvent('pad-notes', { cancelable: true, detail: { method: method, notes: res.notes } }));
			} catch (err) { }
		}

		return res.data;
	}

	// Como o call, mas os avisos da chamada voltam para quem chamou, no lugar do evento: { messages, data }. Para a ação
	// que mostra os avisos no próprio resultado (o renomear, o organizar, o coletar…)
	async function callComAvisos(method, args) {
		pending = {};

		var res = await callHost(method, args);

		return { messages: res.notes || [], data: res.data };
	}

	async function callHost(method, args, doRelogio) {
		await ensureHost();

		var raw = await evalScript('PADX_call(' + literal(method) + ',' + literal(JSON.stringify(args || {})) + (typeof doRelogio === 'boolean' ? ',' + doRelogio : '') + ')');
		var res;

		try {
			res = JSON.parse(raw);
		} catch (err) {
			throw new Error('#PAD_068 - o host do After Effects não respondeu (' + String(raw).slice(0, 80) + ')');
		}

		// os avisos das libs vão junto do erro
		if (!res.ok) throw new Error(res.error + (res.notes && res.notes.length ? '\n' + res.notes.join('\n') : ''));

		return res;
	}

	/* ---------- o vigia periódico ---------- */

	// o vigia periódico (a janela aberta o dia todo conferindo o host ou a rede): a próxima volta só é marcada depois
	// da resposta da anterior, e nunca roda duas ao mesmo tempo. Com a rede lenta, o setInterval empilhava as voltas.
	// → a função para chamar fora do relógio (o foco, o mouse): com uma volta em curso, ela roda uma vez quando
	// a de agora terminar (com os argumentos da última chamada que tiver algum: o "força" não se perde)
	function vigiar(fn, ms) {
		var running = false;
		var queued = null;

		function settle() {
			running = false;
			if (!queued) return;

			var q = queued;

			queued = null;
			start(q.args).then(q.resolve, q.reject);
		}

		function start(args) {
			var p;

			running = true;
			try {
				p = Promise.resolve(fn.apply(null, args));
			} catch (err) {
				p = Promise.reject(err);
			}
			p.then(settle, settle);

			return p;
		}

		function run() {
			var args = Array.prototype.slice.call(arguments);

			if (!running) return start(args);
			if (!queued) {
				queued = { args: args };
				queued.promise = new Promise(function (resolve, reject) {
					queued.resolve = resolve;
					queued.reject = reject;
				});
			} else if (args.length) {
				queued.args = args;
			}

			return queued.promise;
		}

		function tick() {
			var p = running ? Promise.resolve() : start([]);

			p.then(schedule, schedule);
		}

		function schedule() {
			setTimeout(tick, ms);
		}

		schedule();

		return run;
	}

	/* ---------- os pedidos entre as janelas (promeiro-pedido-<para>.json, na pasta de dados) ---------- */

	// a pasta de dados deste computador: o host diz, uma vez por janela ('' se não disse)
	var dataFolder = null;

	function askDataFolder() {
		if (!dataFolder) {
			dataFolder = ensureHost().then(function () {
				return evalScript('try{PADX_dataFolder()}catch(e){""}');
			}).then(function (path) {
				if (!/^(\/|[A-Za-z]:|\\\\)/.test(String(path))) throw new Error('sem a pasta de dados');

				return path;
			}).catch(function () {
				dataFolder = null;

				return '';
			});
		}

		return dataFolder;
	}

	var requests = {}; // para → { mtimeMs, size, text }: o último pedido lido
	var REQUEST_FRESH_MS = 3000; // gravado há menos que isso: lê de novo (a data do disco pode ter só segundos)

	// O último pedido de uma janela para outra (o que PADX.promeiroPedir gravou) → { stamp, dados, atendido, now }; sem
	// pedido, stamp 0. Quem espera confere a cada segundo: pelo Node, sem interromper o After, e sem ler de novo o arquivo
	// que não mudou. Sem o Node (ou sem conseguir ler), pergunta ao host
	async function pedido(para) {
		var fs = cep && PAD_NODE.fs;
		var folder = fs && /^[a-z-]{1,20}$/.test(para) ? await askDataFolder() : '';
		var ask = function () {
			return poll('promeiroPedido', { para: para });
		};

		if (!folder) return ask();

		var file = folder + '/promeiro-pedido-' + para + '.json';
		var known = requests[para];
		var text = '';

		try {
			var st = await fs.promises.stat(file);

			if (known && known.mtimeMs === st.mtimeMs && known.size === st.size && Date.now() - st.mtimeMs > REQUEST_FRESH_MS) text = known.text;
			else {
				text = await fs.promises.readFile(file, 'utf8');
				requests[para] = { mtimeMs: st.mtimeMs, size: st.size, text: text };
			}
		} catch (err) {
			if (!err || err.code !== 'ENOENT') return ask();
		}

		var data = null;

		try {
			data = JSON.parse(text.replace(/^\uFEFF/, ''));
		} catch (err) { } // sem pedido, ou ainda sendo gravado: a próxima volta lê

		if (!data || typeof data !== 'object') data = {};

		return { stamp: data.stamp ? Number(data.stamp) : 0, dados: data.dados && typeof data.dados === 'object' ? data.dados : {}, atendido: data.atendido === true, now: Date.now() };
	}

	/* ---------- antes de montar: o servidor responde? (macOS) ---------- */

	// No Mac, montar um compartilhamento cujo servidor não responde (um que só abre na rede
	// da Globo) abre o diálogo do macOS "There was a problem connecting to the server…" e trava o After até o OK. Antes
	// de uma ação que pode montar (criar, abrir, salvar), o Node do painel testa a porta do compartilhamento (445) dos
	// servidores que a ação vai precisar, sem travar o After, e avisa o host dos que não responderam: o host não monta
	// eles (e não testa de novo; ele mesmo testa só sem o Node, o plano B: lib/acessorista.js). a resposta fica lembrada
	// por uns minutos (a que respondeu, por um minuto)
	var SERVIDOR_TESTE_MS = 1500;
	var SERVIDOR_FORA_MS = 5 * 60 * 1000;
	var SERVIDOR_OK_MS = 60 * 1000;
	var servidores = {};

	function servidorResponde(net, host) {
		return new Promise(function (resolve) {
			var done = false;
			var socket;
			var end = function (ok) {
				if (done) return;
				done = true;
				try {
					socket.destroy();
				} catch (err) { }
				resolve(ok);
			};

			try {
				socket = net.createConnection({ host: host, port: 445 });
			} catch (err) {
				return resolve(false);
			}
			socket.setTimeout(SERVIDOR_TESTE_MS);
			socket.on('connect', function () {
				end(true);
			});
			socket.on('timeout', function () {
				end(false);
			});
			socket.on('error', function () {
				end(false);
			});
		});
	}

	// paths: os caminhos que a ação vai usar. → [{ servidor, share }] os que não responderam ([] sem o Node, no
	// navegador de teste ou se algo falhou: o host testa, plano B)
	async function prepararMontagem(paths) {
		var net = PAD_NODE.net;

		if (!net) return [];

		try {
			var res = await call('servidoresParaMontar', { paths: (paths || []).filter(Boolean) });
			var now = Date.now();
			var fora = [];
			var ok = [];

			await Promise.all((res.servidores || []).map(async function (s) {
				var known = servidores[s.servidor];
				var up = known && now - known.at < (known.ok ? SERVIDOR_OK_MS : SERVIDOR_FORA_MS) ? known.ok : await servidorResponde(net, s.servidor);

				servidores[s.servidor] = known && known.ok === up ? known : { ok: up, at: now };
				if (up) ok.push(s.servidor);
				else fora.push(s);
			}));
			if (fora.length || ok.length) await call('servidorFora', { servidores: fora.map(function (s) { return s.servidor; }), ok: ok });

			return fora;
		} catch (err) {
			return [];
		}
	}

	function inCep() {
		return !!cep;
	}

	// Seletor de arquivo do CEP (sem Node). Retorna o caminho ou null.
	function pickFile(title, extensions) {
		if (!cep || !window.cep || !window.cep.fs) return null;

		var res = window.cep.fs.showOpenDialogEx(false, false, title, '', extensions || []);

		return res && res.err === 0 && res.data && res.data.length ? res.data[0] : null;
	}

	// Seletor de pasta do CEP. Retorna o caminho ou null. o volume vem sem o sufixo que o macOS põe ao montar o
	// mesmo share de novo (/Volumes/VFX-1 → /Volumes/VFX): os caminhos são gravados e mostrados sem ele; o host
	// acha o volume certo na hora de abrir, criar ou montar.
	// A pasta onde a janela de escolher abre: o caminho guardado (sem o sufixo do volume) no volume realmente
	// montado (VFX, VFX-1 … VFX-5) e, se a pasta ainda não existe, a mais perto que existir
	function startFolder(path) {
		var fs = PAD_NODE.fs;

		path = String(path || '').replace(/\\/g, '/').replace(/\/+$/, '');
		if (!path) return '';
		if (!fs) return path;

		var isDir = function (p) {
			try {
				return fs.statSync(p).isDirectory();
			} catch (err) {
				return false;
			}
		};
		// a mais funda que existe
		var nearest = function (p) {
			while (p && p !== '/' && !isDir(p)) p = p.replace(/\/[^\/]*$/, '');

			return p && p !== '/' ? p : '';
		};
		var m = /^\/Volumes\/([^\/]+?)(-[1-5])?(\/.*)?$/.exec(path);

		if (!m) return nearest(path);

		var best = '';

		['', '-1', '-2', '-3', '-4', '-5'].forEach(function (suffix) {
			var found = nearest('/Volumes/' + m[1] + suffix + (m[3] || ''));

			// a que tiver mais do caminho (uma pasta /Volumes/VFX vazia, que sobrou, perde para a VFX-1 montada)
			if (found.length > best.length && found.split('/').length > 3) best = found;
		});

		return best || nearest(path);
	}

	function pickFolder(title, startPath) {
		if (!cep || !window.cep || !window.cep.fs) return null;

		var res = window.cep.fs.showOpenDialogEx(false, true, title, startFolder(startPath));

		return res && res.err === 0 && res.data && res.data.length ? noVolumeSuffix(res.data[0]) : null;
	}

	function noVolumeSuffix(path) {
		return String(path || '').replace(/^(\/Volumes\/[^\/]+?)-[1-5](?=\/|$)/i, '$1');
	}

	// Janela de salvar arquivo. Retorna o caminho escolhido ou null.
	function pickSaveFile(title, defaultName, extensions) {
		if (!cep || !window.cep || !window.cep.fs) return null;

		var res = window.cep.fs.showSaveDialogEx(title, '', extensions || [], defaultName || '', '');

		return res && res.err === 0 && res.data ? res.data : null;
	}

	// Grava um texto (UTF-8) no disco. Retorna true se gravou.
	function writeTextFile(path, text) {
		if (!cep || !window.cep || !window.cep.fs) return false;

		var res = window.cep.fs.writeFile(path, text, window.cep.encoding.UTF8);

		return !!res && res.err === 0;
	}

	// Lê um arquivo do disco como base64 (sem Node). Retorna a string base64 ou null.
	function readFileBase64(path) {
		if (!cep || !window.cep || !window.cep.fs) return null;

		var res = window.cep.fs.readFile(path, window.cep.encoding.Base64);

		return res && res.err === 0 ? res.data : null;
	}

	// Abre (ou traz para a frente) outro painel da extensão pelo Id do manifest.
	function openPanel(extensionId) {
		if (cep && cep.requestOpenExtension) {
			cep.requestOpenExtension(extensionId, '');
		} else {
			console.log('[mock] abrir painel', extensionId);
		}
	}

	// A área livre da tela onde a janela está (sem o menu e o dock / a barra de tarefas) e a moldura da janela
	// (o título do sistema: a diferença entre o tamanho de fora e o de dentro)
	var SCREEN_MARGIN = 24;

	function screenArea() {
		var sc = window.screen || {};

		return {
			left: sc.availLeft || 0,
			top: sc.availTop || 0,
			width: sc.availWidth || window.outerWidth || 1280,
			height: sc.availHeight || window.outerHeight || 800
		};
	}

	function frame() {
		return { w: Math.max(0, window.outerWidth - window.innerWidth), h: Math.max(0, window.outerHeight - window.innerHeight) };
	}

	// Centraliza a janela na tela em que ela está (com o tamanho de dentro w × h). O After Effects pode não deixar
	// mover: aí nada acontece (o resizeWindow encolhe o que passar da tela).
	function centerWindow(w, h) {
		if (!cep || isDocked()) return;

		var a = screenArea();
		var f = frame();
		var x = a.left + Math.max(0, (a.width - (w || window.innerWidth) - f.w) / 2);
		var y = a.top + Math.max(0, (a.height - (h || window.innerHeight) - f.h) / 2);

		try {
			window.moveTo(Math.round(x), Math.round(y));
		} catch (e) { }
	}

	// a barra é o único painel acoplável (Panel no manifest): ela não se move nem centraliza
	function isDocked() {
		return document.body && document.body.classList.contains('bar-page');
	}

	// Redimensiona a própria janela (só janelas Modeless; painéis acoplados ignoram) e a centraliza na tela: abre
	// e cresce sempre no meio, nunca com a parte de baixo fora da tela. O tamanho nunca passa da área livre da
	// tela (menos uma margem). O After Effects pode ignorar um pedido (por exemplo, logo que a janela abre):
	// confere um instante depois e pede de novo, até 4 vezes. Os limites do manifest (tamanho mínimo e máximo)
	// continuam valendo. Se ele não deixar mover a janela, a altura encolhe até a parte de baixo caber na tela.
	var resizeTimer = null;

	function resizeWindow(width, height) {
		var a = screenArea();
		var f = frame();
		var w = Math.round(Math.min(width, a.width - f.w - SCREEN_MARGIN * 2));
		var h = Math.round(Math.min(height, a.height - f.h - SCREEN_MARGIN * 2));
		var tries = 0;

		clearTimeout(resizeTimer);

		if (!cep || !cep.resizeContent) return console.log('[mock] redimensionar janela', w, h);

		(function attempt() {
			// crescendo, centraliza antes (para não passar da tela no meio do caminho); encolhendo, depois
			if (h > window.innerHeight || w > window.innerWidth) centerWindow(w, h);
			cep.resizeContent(w, h);
			centerWindow(w, h);

			resizeTimer = setTimeout(function () {
				// não deu para mover: a parte de baixo não pode ficar fora da tela
				var bottom = a.top + a.height - SCREEN_MARGIN;
				var over = window.screenY + window.outerHeight - bottom;

				if (over > 2 && h - over >= 200) {
					h = Math.round(h - over);
					cep.resizeContent(w, h);
				}

				if (++tries < 4 && (Math.abs(window.innerWidth - w) > 2 || Math.abs(window.innerHeight - h) > 2)) attempt();
			}, 350);
		})();
	}

	// ao abrir, toda janela (menos a barra) aparece no meio da tela
	if (cep) {
		window.addEventListener('load', function () {
			centerWindow();
		});
	}

	// Fecha o próprio painel.
	function closePanel() {
		if (cep && cep.closeExtension) {
			cep.closeExtension();
		} else {
			console.log('[mock] fechar painel');
		}
	}

	function openUrl(url) {
		if (window.cep && window.cep.util) {
			window.cep.util.openURLInDefaultBrowser(url);
		} else {
			window.open(url, '_blank');
		}
	}

	// O coletar em passos (a barra e O CATADOR): cada passo devolve a vez ao After depois de COLETAR_MS, também no meio de
	// uma sequência longa, e o que falta dele (resta) volta no passo seguinte.
	// a: { path, ids (opcional: só esses itens), lote (quantos itens por passo; sem ele, quantos couberem no tempo) }
	// onProgress(item, total): o item que está sendo copiado, de 1 até o total. → { messages, data } do coletarEnd
	var COLETAR_MS = 2000;

	async function coletarEmPassos(a, onProgress) {
		var bridge = window.PAD_BRIDGE; // no modo de teste, o call é o do host de mentira
		var plan = await bridge.call('coletarBegin', { path: a.path || '', ids: a.ids });
		var left = plan.ids.slice();
		var total = left.length;
		var sum = { coleta: plan.coleta, target: plan.target, files: 0, sequences: 0, frames: 0, skipped: [], missing: plan.missing };

		while (left.length) {
			onProgress(total - left.length + 1, total);

			var now = left.splice(0, a.lote || left.length);
			var step = await bridge.call('coletarStep', { coleta: plan.coleta, ids: now, ms: COLETAR_MS });

			sum.files += step.files;
			sum.sequences += step.sequences;
			sum.frames += step.frames;
			sum.skipped = sum.skipped.concat(step.skipped);
			sum.missing = sum.missing.concat(step.missing || []); // o arquivo que saiu do lugar no meio
			left = (step.resta || []).concat(left);
		}

		onProgress(0, total);

		return bridge.callComAvisos('coletarEnd', sum);
	}

	window.PAD_BRIDGE = { coletarEmPassos: coletarEmPassos, mountedPath: startFolder, call: call, callComAvisos: callComAvisos, poll: poll, pedido: pedido, vigiar: vigiar, prepararMontagem: prepararMontagem, inCep: inCep, pickFile: pickFile, pickFolder: pickFolder, pickSaveFile: pickSaveFile, writeTextFile: writeTextFile, readFileBase64: readFileBase64, openPanel: openPanel, closePanel: closePanel, resizeWindow: resizeWindow, centerWindow: centerWindow, openUrl: openUrl };
})();

(function () {
	'use strict';

	/* ---------- o Node do painel: PAD_NODE ---------- */

	// o módulo do Node, ou null (o navegador não tem)
	function nodeModule(name) {
		try {
			return typeof require === 'function' ? require(name) : null;
		} catch (err) {
			return null;
		}
	}

	var nodeFs = nodeModule('fs');

	// o Node tem só 4 vagas para o disco, em todo o processo. quatro leituras presas (a rede que caiu) ocupavam todas, e
	// nem um arquivo deste computador era lido. por isso as operações na rede dividem NETWORK_JOBS vagas, e sobra uma para
	// o disco deste computador (os pedidos entre as janelas). quem espera a vaga por NETWORK_WAIT_MS recebe um erro de
	// leitura, como se a rede tivesse caído. cada servidor (ou volume) usa no máximo SERVER_JOBS: um que caiu não segura
	// os outros (dois caídos ao mesmo tempo, sim: as 4 vagas do Node não chegam para mais)
	var NETWORK_JOBS = 3;
	var SERVER_JOBS = 2;
	var NETWORK_WAIT_MS = 60000;
	var networkFree = NETWORK_JOBS;
	var networkWaiting = [];
	var serverJobs = {}; // operações em andamento por servidor
	var FS_JOBS = ['access', 'appendFile', 'copyFile', 'lstat', 'mkdir', 'open', 'readFile', 'readdir', 'realpath', 'rename', 'rmdir', 'stat', 'unlink', 'utimes', 'writeFile'];

	// na rede: o caminho de servidor (\\servidor), o volume montado no Mac (menos o disco do sistema, que em /Volumes é um
	// atalho) e, no Windows, as letras do mapa de drives e a do código do padeiro. o resto é deste computador
	var systemVolumes = {};
	var codeLetter = (/^\/([a-z]):/i.exec(location.pathname) || ['', ''])[1].toLowerCase();
	var networkLetters = null; // { l: true } do mapa de drives (networkDrives); null: o host ainda não disse

	// → a chave do servidor, do volume ou da letra; '' = deste computador
	function serverOf(path) {
		if (typeof path !== 'string') return '';

		var p = path.replace(/\\/g, '/').toLowerCase().replace(/^\/\/[?.]\/unc\//, '//').replace(/^\/\/[?.]\//, '');
		var volume = /^\/volumes\/([^\/]+)/.exec(p);
		var letter = /^([a-z]):/.exec(p);

		if (/^\/\//.test(p)) return p.split('/').slice(0, 3).join('/');
		if (volume) return systemVolumes[volume[1]] ? '' : volume[0];
		if (!letter || letter[1] === 'c') return '';
		if (letter[1] === codeLetter) return letter[0];

		return (networkLetters ? networkLetters[letter[1]] : letter[1] !== 'd') ? letter[0] : '';
	}

	// os servidores de uma operação (o copyFile e o rename têm dois caminhos); [] = só deste computador
	function serversOf(name, args) {
		var a = serverOf(args[0]);
		var b = /^(copyFile|rename)$/.test(name) ? serverOf(args[1]) : '';

		return [a, b === a ? '' : b].filter(Boolean);
	}

	// as letras do mapa de drives ('LOK'), que a ponte pergunta ao host carregado (networkDrives)
	function setNetworkLetters(letters) {
		networkLetters = {};
		String(letters).toLowerCase().split('').forEach(function (l) {
			networkLetters[l] = true;
		});
	}

	function platform() {
		var os = nodeModule('os');

		return os && os.platform ? os.platform() : '';
	}

	function findSystemVolumes(real) {
		if (platform() !== 'darwin') return;

		try {
			real.readdir('/Volumes', { withFileTypes: true }, function (err, items) {
				(items || []).forEach(function (d) {
					if (d.isSymbolicLink()) systemVolumes[d.name.toLowerCase()] = true;
				});
			});
		} catch (err) { } // sem a lista, o disco do sistema conta como rede: o painel abre do mesmo jeito
	}

	function nextNetwork() {
		for (var i = 0; networkFree > 0 && i < networkWaiting.length;) {
			var free = networkWaiting[i].servers.every(function (s) {
				return (serverJobs[s] || 0) < SERVER_JOBS;
			});

			if (free) networkWaiting.splice(i, 1)[0].run();
			else i++;
		}
	}

	function countJob(servers, n) {
		networkFree -= n;
		servers.forEach(function (s) {
			serverJobs[s] = (serverJobs[s] || 0) + n;
		});
	}

	// a vaga da rede: start(release) começa quando houver uma, e release (uma vez) a devolve; fail(err): não houve
	function onNetwork(servers, start, fail) {
		var place = {
			servers: servers,
			run: function () {
				var released = false;

				clearTimeout(timer);
				countJob(servers, 1);
				start(function () {
					if (released) return;
					released = true;
					countJob(servers, -1);
					nextNetwork();
				});
			}
		};
		var timer = setTimeout(function () {
			var err = new Error('ETIMEDOUT: a rede não respondeu');

			networkWaiting.splice(networkWaiting.indexOf(place), 1);
			err.code = 'ETIMEDOUT';
			fail(err);
		}, NETWORK_WAIT_MS);

		networkWaiting.push(place);
		nextNetwork();
	}

	// o fs do Node com a vaga da rede nas operações por caminho (as com promessa e as com callback). o resto é o mesmo
	function limitedFs(real) {
		var out = Object.create(real);
		var promises = real.promises ? Object.create(real.promises) : real.promises;

		FS_JOBS.forEach(function (name) {
			if (typeof real[name] === 'function') out[name] = function () {
				var args = Array.prototype.slice.call(arguments);
				var last = args.length - 1;
				var cb = args[last];

				var servers = serversOf(name, args);

				if (typeof cb !== 'function' || !servers.length) return real[name].apply(real, args);
				onNetwork(servers, function (release) {
					args[last] = function () {
						release();
						cb.apply(null, arguments);
					};
					try {
						real[name].apply(real, args);
					} catch (err) {
						release();
						cb(err);
					}
				}, cb);
			};
			if (promises && typeof real.promises[name] === 'function') promises[name] = function () {
				var args = arguments;
				var servers = serversOf(name, args);

				if (!servers.length) return real.promises[name].apply(real.promises, args);

				return new Promise(function (resolve, reject) {
					onNetwork(servers, function (release) {
						var job;

						try {
							job = real.promises[name].apply(real.promises, args);
						} catch (err) {
							job = Promise.reject(err);
						}
						// a vaga volta antes de quem pediu continuar
						Promise.resolve(job).then(function (value) {
							release();
							resolve(value);
						}, function (err) {
							release();
							reject(err);
						});
					}, reject);
				});
			};
		});
		if (promises) Object.defineProperty(out, 'promises', { value: promises });

		return out;
	}

	if (nodeFs) {
		findSystemVolumes(nodeFs);
		nodeFs = limitedFs(nodeFs);
	}

	// a resposta de um pedido: o status, os cabeçalhos (em minúsculas) e o corpo, como texto ou base64
	function response(status, headers, bytes) {
		return {
			status: status,
			headers: headers,
			text: function () {
				return bytes.toString('utf8');
			},
			base64: function () {
				return bytes.toString('base64');
			}
		};
	}

	// um pedido HTTP pelo Node (sem travar o After Effects) → { status, headers, text(), base64() }. rejeita sem rede ou
	// sem resposta no tempo. opts: method, headers, body (texto), timeout (ms, 15 s), redirects (os redirecionamentos a
	// seguir, 0) e gzip (pede comprimido e descomprime). no redirecionamento para outro endereço, seguem só o
	// User-Agent, o Accept e o Accept-Encoding (a chave do Padeiro fica). sem o Node (o navegador), pelo fetch
	var SAFE_HEADERS = ['User-Agent', 'Accept', 'Accept-Encoding'];

	function request(url, opts) {
		var o = opts || {};
		var mod = nodeModule(/^https:/i.test(url) ? 'https' : 'http');

		if (!mod) return browserRequest(url, o);

		var body = o.body == null ? null : Buffer.from(String(o.body), 'utf8');
		var headers = Object.assign({ 'User-Agent': 'O PADEIRO' }, o.gzip ? { 'Accept-Encoding': 'gzip' } : {}, o.headers || {});

		if (body) headers['Content-Length'] = body.length;

		return new Promise(function (resolve, reject) {
			var req = mod.request(url, { method: o.method || 'GET', headers: headers, timeout: o.timeout || 15000 }, function (res) {
				var hops = o.redirects || 0;

				if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops > 0) {
					var next = new URL(res.headers.location, url);
					var kept = {};

					res.resume();
					Object.keys(o.headers || {}).forEach(function (h) {
						if (next.origin === new URL(url).origin || SAFE_HEADERS.indexOf(h) >= 0) kept[h] = o.headers[h];
					});
					resolve(request(next.href, Object.assign({}, o, { headers: kept, redirects: hops - 1 })));
					return;
				}

				var stream = o.gzip && /gzip/i.test(res.headers['content-encoding'] || '') ? res.pipe(nodeModule('zlib').createGunzip()) : res;
				var chunks = [];

				stream.on('data', function (c) {
					chunks.push(c);
				});
				stream.on('error', reject);
				stream.on('end', function () {
					resolve(response(res.statusCode, res.headers, Buffer.concat(chunks)));
				});
			});

			req.on('timeout', function () {
				req.destroy(new Error('tempo esgotado'));
			});
			req.on('error', reject);
			req.end(body || undefined);
		});
	}

	// no navegador (sem o Node): o fetch, que segue os redirecionamentos e descomprime sozinho
	function browserRequest(url, o) {
		var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
		var timer = ctrl ? setTimeout(function () {
			ctrl.abort();
		}, o.timeout || 15000) : null;

		return fetch(url, { method: o.method || 'GET', headers: o.headers || {}, body: o.body == null ? undefined : String(o.body), signal: ctrl ? ctrl.signal : undefined }).then(function (res) {
			var headers = {};

			res.headers.forEach(function (v, k) {
				headers[k] = v;
			});

			return res.arrayBuffer().then(function (buf) {
				var bytes = new Uint8Array(buf);

				return {
					status: res.status,
					headers: headers,
					text: function () {
						return new TextDecoder('utf-8').decode(bytes);
					},
					base64: function () {
						var bin = '';

						for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);

						return btoa(bin);
					}
				};
			});
		}).finally(function () {
			clearTimeout(timer);
		});
	}

	function httpError(status) {
		var err = new Error('HTTP ' + status);

		err.status = status;

		return err;
	}

	// o GET de um JSON → o objeto (rejeita fora do 200)
	function fetchJson(url, opts) {
		return PAD_NODE.request(url, Object.assign({ headers: { Accept: 'application/json' } }, opts)).then(function (res) {
			if (res.status !== 200) throw httpError(res.status);

			return JSON.parse(res.text());
		});
	}

	// o POST de um JSON → o texto da resposta (rejeita fora do 2xx)
	function postJson(url, corpo, opts) {
		var o = Object.assign({}, opts, { method: 'POST', body: JSON.stringify(corpo), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });

		return PAD_NODE.request(url, o).then(function (res) {
			if (res.status < 200 || res.status >= 300) throw httpError(res.status);

			return res.text();
		});
	}

	// roda um programa (os argumentos à parte, nunca numa linha de comando montada em texto) → { stdout, stderr };
	// rejeita com o erro (err.stdout e err.stderr junto). opts: timeout (ms)
	function exec(program, args, opts) {
		var cp = nodeModule('child_process');

		if (!cp) return Promise.reject(new Error('sem o Node do painel'));

		return new Promise(function (resolve, reject) {
			cp.execFile(program, args || [], Object.assign({ windowsHide: true }, opts), function (err, stdout, stderr) {
				if (err) {
					err.stdout = String(stdout || '');
					err.stderr = String(stderr || '');
					reject(err);
				} else {
					resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
				}
			});
		});
	}

	// strict (stat e readdir): null só quando não existe; o que não deu para ler (a rede fora) rejeita
	function orNull(err, strict, resolve, reject) {
		if (strict && err.code !== 'ENOENT' && err.code !== 'ENOTDIR') reject(err);
		else resolve(null);
	}

	// o arquivo no disco → { size, birthtimeMs, mtimeMs, isFile } ou null (não existe, não lê, ou sem o Node)
	function stat(path, strict) {
		return new Promise(function (resolve, reject) {
			if (!nodeFs) return resolve(null);
			nodeFs.stat(path, function (err, st) {
				if (err) return orNull(err, strict, resolve, reject);
				resolve({ size: st.size, birthtimeMs: st.birthtimeMs, mtimeMs: st.mtimeMs, isFile: st.isFile() });
			});
		});
	}

	// os nomes na pasta, ou null (não lê, ou sem o Node)
	function readdir(path, strict) {
		return new Promise(function (resolve, reject) {
			if (!nodeFs) return resolve(null);
			nodeFs.readdir(path, function (err, names) {
				if (err) return orNull(err, strict, resolve, reject);
				resolve(names);
			});
		});
	}

	// os .js e .jsx das pastas (dirs) de uma raiz, com as subpastas → [{ file: 'host/env.jsx', mtimeMs }] em ordem, lidos
	// em paralelo; null sem o Node, ou se algum não pôde ser lido até CODE_MS (a rede caiu: a lista pela metade não serve)
	var CODE_MS = 5000;

	function codeFiles(root, dirs) {
		if (!nodeFs) return Promise.resolve(null);

		function read(rel) {
			return nodeFs.promises.readdir(root + '/' + rel, { withFileTypes: true }).then(function (items) {
				return Promise.all(items.map(function (d) {
					var file = rel + '/' + d.name;

					if (d.isDirectory()) return read(file);
					if (!/\.jsx?$/i.test(d.name)) return [];

					return nodeFs.promises.stat(root + '/' + file).then(function (st) {
						return [{ file: file, mtimeMs: st.mtimeMs }];
					});
				}));
			}).then(function (lists) {
				return Array.prototype.concat.apply([], lists);
			});
		}

		return new Promise(function (resolve) {
			var timer = setTimeout(resolve, CODE_MS, null);

			Promise.all(dirs.map(read)).then(function (lists) {
				resolve(Array.prototype.concat.apply([], lists).sort(function (a, b) {
					return a.file < b.file ? -1 : 1;
				}));
			}).catch(function () {
				resolve(null);
			}).then(function () {
				clearTimeout(timer);
			});
		});
	}

	// os módulos (null sem o Node) e as operações. o modo de teste troca o request (a rede: o que não é de mentira passa
	// para este), o stat e o readdir (mock-host.js)
	window.PAD_NODE = {
		fs: nodeFs,
		path: nodeModule('path'),
		os: nodeModule('os'),
		net: nodeModule('net'),
		crypto: nodeModule('crypto'),
		available: function () {
			return !!nodeFs;
		},
		request: request,
		fetchJson: fetchJson,
		postJson: postJson,
		exec: exec,
		stat: stat,
		readdir: readdir,
		codeFiles: codeFiles,
		platform: platform,
		setNetworkLetters: setNetworkLetters
	};
})();
