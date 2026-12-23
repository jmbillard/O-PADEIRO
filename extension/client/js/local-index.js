/*

---------------------------------------------------------------
> índice local da busca de caminhos (configuração > buscar, neste computador)
---------------------------------------------------------------

Lê as pastas escolhidas e todas as subpastas pelo Node do painel (sem travar o After Effects) e guarda o
índice neste computador. Usado pelo acessorista (busca), pela janela de projeto (O PROJETISTA) e pela configuração
(indexar agora).

Arquivo (indice_local.json, na pasta de dados do usuário):
  { v: 'local', generated, roots: [caminho, ...], count, n: [[pai, nome, arquivo?], ...] }
  cada item aponta para o pai pela posição na lista (-1 = é uma das pastas escolhidas, com o caminho
  completo no nome): o caminho de cada um é montado subindo pelos pais.

PAD_LOCAL_INDEX.available()                    → o Node está disponível (no navegador de teste, não)
PAD_LOCAL_INDEX.build(file, folders, opts)     → Promise { count, error }   opts: { foldersOnly, onProgress(count, path) }.
                                                 a pasta escolhida que não está lá fica com a parte dela do índice de
                                                 antes, e error diz qual ('' = todas lidas)
PAD_LOCAL_INDEX.load(file)                     → { generated, count, roots, items: [{ name, path, depth, file }] } ou null
PAD_LOCAL_INDEX.info(file)                     → { exists, generated, count, bytes } (sem montar os caminhos)
PAD_LOCAL_INDEX.building(file)                 → já tem uma indexação em andamento (de outra janela)

*/

(function () {
	'use strict';

	var CONCURRENCY = 8; // pastas lidas ao mesmo tempo (servidor de rede: poucas por vez)
	var LOCK_AGE = 10 * 60 * 1000; // um .part mais velho que isso é de uma indexação que não terminou

	function node() {
		return PAD_NODE.fs ? { fs: PAD_NODE.fs, path: PAD_NODE.path } : null;
	}

	// pastas do sistema e escondidas ficam de fora
	function skip(name) {
		return /^[.$~]/.test(name) || /^(#recycle|#snapshot|@eaDir|System Volume Information|RECYCLER|\$RECYCLE\.BIN|lost\+found)$/i.test(name);
	}

	function available() {
		return !!node();
	}

	function building(file) {
		var api = node();

		try {
			var st = api.fs.statSync(file + '.part');

			return Date.now() - st.mtimeMs < LOCK_AGE;
		} catch (err) {
			return false;
		}
	}

	// /Volumes/VFX/... → o volume (VFX, VFX-1 … VFX-5) onde a pasta existe; sem nenhum, o caminho como está
	function mountedDir(api, dir) {
		var m = /^\/Volumes\/([^\/]+)(\/.*)?$/.exec(dir);

		if (!m) return dir;

		for (var i = 0; i <= 5; i++) {
			var candidate = '/Volumes/' + m[1] + (i ? '-' + i : '') + (m[2] || '');

			try {
				if (api.fs.statSync(candidate).isDirectory()) return candidate;
			} catch (err) { }
		}

		return dir;
	}

	function isMissing(err) {
		return err.code === 'ENOENT' || err.code === 'ENOTDIR';
	}

	// a mesma pasta escrita de outro jeito: as barras, a caixa das letras e os acentos (o Mac e o Windows não diferenciam)
	function pathKey(path) {
		return String(path).replace(/\\/g, '/').normalize('NFC').toLowerCase();
	}

	function build(file, folders, opts) {
		var api = node();

		opts = opts || {};

		if (!api) return Promise.reject(new Error('o índice local precisa do painel no After Effects'));

		var nodes = [];
		var owners = []; // a raiz de cada nó
		var queue = [];
		var running = 0;
		var lastReport = 0;
		var roots = [];
		var rootOf = {}; // a raiz de cada caminho escolhido (pathKey)

		(folders || []).forEach(function (root) {
			var clean = String(root || '').trim();

			clean = clean.replace(/[\\/]+$/, '') || clean; // sem a barra do fim (a raiz '/' fica)

			if (!clean) return;

			// gravado sem o sufixo do volume (/Volumes/VFX-1 → VFX); lido no volume onde a pasta existe
			clean = clean.replace(/^(\/Volumes\/[^\/]+?)-[1-5](?=\/|$)/i, '$1');
			if (rootOf[pathKey(clean)]) return; // a mesma pasta duas vezes

			var item = { dir: mountedDir(api, clean), index: nodes.length, name: clean };

			rootOf[pathKey(clean)] = item;
			roots.push(item);
			nodes.push([-1, clean, 0]);
			owners.push(item);
			queue.push({ dir: item.dir, index: item.index, path: clean, root: item });
		});

		return new Promise(function (resolve, reject) {
			var failed = false;
			var before = null; // o índice de antes: { nodes, paths (pathKey), filled (o nó tem algo dentro) }

			// nada a manter da raiz que não respondeu: um índice sem ela não troca o anterior
			function fail(err) {
				failed = true;
				try {
					api.fs.unlinkSync(file + '.part'); // outra janela já pode indexar
				} catch (err2) { }
				reject(err);
			}

			function report(path) {
				if (opts.onProgress && nodes.length - lastReport >= 250) {
					lastReport = nodes.length;
					opts.onProgress(nodes.length, path);
				}
			}

			function loadBefore() {
				before = { nodes: [], paths: [], filled: {} };
				try {
					before.nodes = JSON.parse(api.fs.readFileSync(file, 'utf8')).n || [];
				} catch (err) { } // sem índice de antes não há o que manter
				before.nodes.forEach(function (n, i) {
					before.paths[i] = n[0] < 0 ? pathKey(n[1]) : before.paths[n[0]].replace(/\/$/, '') + '/' + pathKey(n[1]);
					if (n[0] >= 0) before.filled[n[0]] = true;
				});
			}

			// a raiz não está lá (ou não respondeu), e o índice de antes tem o que há nela: o volume saiu, não foi apagada. essa
			// parte fica como estava (keepBefore), e as outras raízes são atualizadas. → false: não havia nada dela
			function rootLeft(root, err) {
				if (!before) loadBefore();

				var key = pathKey(root.name);

				if (!before.nodes.some(function (n, i) {
					return before.paths[i] === key && before.filled[i];
				})) return false;

				root.left = err;
				queue = queue.filter(function (job) {
					return job.root !== root;
				});

				return true;
			}

			// a parte do índice de antes que é das raízes que saíram entra em list. o que está dentro de outra raiz escolhida é
			// dela; a que saiu da configuração, mas está dentro de uma que saiu do ar, continua
			function keepBefore(list) {
				var moved = {}; // o nó de antes → o de agora
				var done = {};

				before.nodes.forEach(function (n, i) {
					var key = before.paths[i];
					var chosen = rootOf[key];

					if (chosen) {
						// o índice antigo repetia a raiz que está dentro de outra: vale uma vez, a que tem algo
						if (!chosen.left || done[key] || !before.filled[i]) return;
						done[key] = true;
						moved[i] = list.push([-1, chosen.name, 0]) - 1;
					} else if (n[0] >= 0) {
						if (moved[n[0]] !== undefined && !done[key]) moved[i] = list.push([moved[n[0]], n[1], n[2]]) - 1;
					} else if (!done[key]) {
						var over = nearestRoot(key);

						if (!over || !over.left) return;
						done[key] = true;
						moved[i] = list.push([-1, n[1], n[2]]) - 1;
					}
				});
			}

			// a raiz escolhida logo acima de um caminho
			function nearestRoot(key) {
				for (var up = key.lastIndexOf('/'); up >= 0; up = key.lastIndexOf('/', up - 1)) {
					var found = rootOf[key.slice(0, up) || '/'];

					if (found) return found;
					if (!up) break;
				}

				return null;
			}

			// uma subpasta sumiu no meio: ela saiu mesmo ou foi o volume dela? a raiz responde
			function checkRoots() {
				var root = roots.filter(function (r) {
					return r.lost && !r.left;
				})[0];

				if (!root) return finish();

				root.lost = false;
				api.fs.readdir(root.dir, { withFileTypes: true }, function (err) {
					if (err && !/^(EACCES|EPERM)$/.test(err.code) && !rootLeft(root, err) && !isMissing(err)) return fail(err);
					checkRoots();
				});
			}

			function finish() {
				var left = roots.filter(function (r) {
					return r.left;
				});

				if (left.length) {
					var fresh = [];
					var moved = [];

					nodes.forEach(function (n, i) {
						if (!owners[i].left) moved[i] = fresh.push([n[0] < 0 ? -1 : moved[n[0]], n[1], n[2]]) - 1;
					});
					keepBefore(fresh);
					nodes = fresh;
				}

				var text = JSON.stringify({ v: 'local', generated: new Date().toISOString(), roots: folders, count: nodes.length, n: nodes });

				try {
					api.fs.writeFileSync(file + '.part', text, 'utf8');
					api.fs.renameSync(file + '.part', file);
				} catch (err) {
					reject(err);
					return;
				}

				if (opts.onProgress) opts.onProgress(nodes.length, '');
				resolve({ count: nodes.length, error: left.map(function (r) {
					return r.left.message;
				}).join(' · ') });
			}

			function next() {
				if (!queue.length && !running) {
					checkRoots();
					return;
				}

				while (running < CONCURRENCY && queue.length) {
					var job = queue.shift();

					running++;
					api.fs.readdir(job.dir, { withFileTypes: true }, (function (job) {
						return function (err, entries) {
							running--;
							if (failed) return;
							if (job.root.left) return next();
							// a pasta que saiu e a sem permissão ficam de fora, como antes
							if (err && !/^(ENOENT|ENOTDIR|EACCES|EPERM)$/.test(err.code) && !rootLeft(job.root, err)) return fail(err);
							if (err && isMissing(err)) {
								if (job.index === job.root.index) rootLeft(job.root, err);
								else job.root.lost = true;
							}

							if (!err) {
								entries.forEach(function (entry) {
									if (skip(entry.name)) return;

									if (entry.isDirectory()) {
										var path = job.path.replace(/[\\/]$/, '') + '/' + entry.name;

										if (rootOf[pathKey(path)]) return; // também escolhida: entra uma vez, pela raiz dela
										nodes.push([job.index, entry.name, 0]);
										owners.push(job.root);
										queue.push({ dir: api.path.join(job.dir, entry.name), index: nodes.length - 1, path: path, root: job.root });
									} else if (!opts.foldersOnly && entry.isFile()) {
										nodes.push([job.index, entry.name, 1]);
										owners.push(job.root);
									}
								});
								report(job.dir);
							}

							next();
						};
					})(job));
				}
			}

			// marca que está indexando (outra janela não começa outra ao mesmo tempo)
			try {
				api.fs.writeFileSync(file + '.part', '', 'utf8');
			} catch (err) { }

			next();
		});
	}

	function read(file) {
		var api = node();

		if (!api) return null;

		try {
			var data = JSON.parse(api.fs.readFileSync(file, 'utf8'));

			return data && data.v === 'local' ? data : null;
		} catch (err) {
			return null;
		}
	}

	function load(file) {
		var data = read(file);

		if (!data) return null;

		var paths = new Array(data.n.length);
		var depths = new Array(data.n.length);
		var items = [];

		data.n.forEach(function (n, i) {
			var parent = n[0];

			paths[i] = parent < 0 ? n[1] : paths[parent] + '/' + n[1];
			depths[i] = parent < 0 ? 0 : depths[parent] + 1;
			items.push({ name: parent < 0 ? n[1].replace(/[\\/]+$/, '').split(/[\\/]/).pop() : n[1], path: paths[i].replace(/\\/g, '/'), depth: depths[i], file: n[2] === 1 });
		});

		return { generated: data.generated, count: data.count, roots: data.roots || [], items: items };
	}

	function info(file) {
		var api = node();

		if (!api) return { exists: false };

		try {
			var st = api.fs.statSync(file);
			var data = read(file);

			return { exists: true, generated: data ? data.generated : st.mtime.toISOString(), count: data ? data.count : 0, bytes: st.size };
		} catch (err) {
			return { exists: false };
		}
	}

	// o navegador de teste (mock-host) pode trazer um índice de mentira
	if (!window.PAD_LOCAL_INDEX) window.PAD_LOCAL_INDEX = { available: available, build: build, load: load, info: info, building: building };
})();
