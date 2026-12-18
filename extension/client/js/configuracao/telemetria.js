/*

---------------------------------------------------------------
> a configuração: a telemetria (aba TELEMETRIA)
---------------------------------------------------------------

O registro de uso, o webhook do projeto e os projetos recentes.
O arquivo registra a aba no productions.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var LOG_HINTS = C.LOG_HINTS;
	var $ = C.$;
	var updateDirty = C.updateDirty;

	function logForSave() {
		return { mode: state.log.mode, webhook: state.log.webhook.trim() };
	}

	function webhookDoProjetoForSave() {
		return { url: state.webhookDoProjeto.url.trim() };
	}

	function projetosRecentesForSave() {
		return { ligado: state.projetosRecentes.ligado !== false, leitura: state.projetosRecentes.leitura.trim() };
	}

	/* =========================================================
	   Logs
	   ========================================================= */

	function renderLog() {
		var mode = state.log.mode;
		var webhook = $('log-webhook');

		Array.prototype.forEach.call($('log-modes').querySelectorAll('input[name="log-mode"]'), function (radio) {
			radio.checked = radio.value === mode;
			radio.disabled = !state.available;
		});

		if (webhook.value !== state.log.webhook) webhook.value = state.log.webhook;
		$('log-webhook-field').hidden = mode !== 'webhook';
		webhook.disabled = !state.available;
		$('log-hint').textContent = LOG_HINTS[mode] || '';
	}

	function setLog(log) {
		state.log = { mode: (log && log.mode) || 'webhook', webhook: (log && log.webhook) || '' };
		$('log-webhook').classList.remove('has-error');
		renderLog();
	}

	function bindLog() {
		$('log-modes').addEventListener('change', function (e) {
			if (e.target.name !== 'log-mode') return;

			state.log.mode = e.target.value;
			$('log-webhook').classList.remove('has-error');
			renderLog();
			updateDirty();

			if (state.log.mode === 'webhook' && !state.log.webhook.trim()) $('log-webhook').focus();
		});

		$('log-webhook').addEventListener('input', function () {
			state.log.webhook = $('log-webhook').value;
			$('log-webhook').classList.remove('has-error');
			updateDirty();
		});
	}

	/* =========================================================
	   O webhook do projeto e os projetos recentes (aba TELEMETRIA): o registro de cada .aep da rede criado ou aberto (de
	   onde O PROJETISTA lê a lista dos recentes) e o cadastro da atração nova. o switch desliga só o registro e a lista
	   (o cadastro e o card continuam). a mesma validação da URL do registro de uso (regras/configuracao.js)
	   ========================================================= */

	function renderWebhookDoProjeto() {
		var input = $('projeto-webhook');
		var leitura = $('recentes-leitura');

		if (input.value !== state.webhookDoProjeto.url) input.value = state.webhookDoProjeto.url;
		if (leitura.value !== state.projetosRecentes.leitura) leitura.value = state.projetosRecentes.leitura;
		$('recentes-ligado').checked = state.projetosRecentes.ligado !== false;
		input.disabled = !state.available;
		leitura.disabled = !state.available;
		$('recentes-ligado').disabled = !state.available;
	}

	function setWebhookDoProjeto(w) {
		state.webhookDoProjeto = { url: (w && w.url) || '' };
		$('projeto-webhook').classList.remove('has-error');
		renderWebhookDoProjeto();
	}

	function setProjetosRecentes(r) {
		state.projetosRecentes = { ligado: !(r && r.ligado === false), leitura: (r && r.leitura) || '' };
		$('recentes-leitura').classList.remove('has-error');
		renderWebhookDoProjeto();
	}

	// as duas seções da telemetria pela regra → { message (#PAD_129), input } ou null
	function validateWebhookDoProjeto() {
		var campos = [['webhookDoProjeto', webhookDoProjetoForSave(), 'projeto-webhook'], ['projetosRecentes', projetosRecentesForSave(), 'recentes-leitura']];
		var problem = null;

		campos.forEach(function (c) {
			var message = C.validarSecao(c[0], c[1], c[2]);

			if (message && !problem) problem = { message: message, input: c[2] };
		});

		return problem;
	}

	function bindWebhookDoProjeto() {
		$('projeto-webhook').addEventListener('input', function () {
			state.webhookDoProjeto.url = $('projeto-webhook').value;
			$('projeto-webhook').classList.remove('has-error');
			updateDirty();
		});
		$('recentes-leitura').addEventListener('input', function () {
			state.projetosRecentes.leitura = $('recentes-leitura').value;
			$('recentes-leitura').classList.remove('has-error');
			updateDirty();
		});
		$('recentes-ligado').addEventListener('change', function () {
			state.projetosRecentes.ligado = $('recentes-ligado').checked;
			updateDirty();
		});
	}

	Object.assign(C, {
		renderLog: renderLog,
		renderWebhookDoProjeto: renderWebhookDoProjeto,
		validateWebhookDoProjeto: validateWebhookDoProjeto
	});
	C.registrarAba({
		secoes: { log: { set: setLog, forSave: logForSave }, webhookDoProjeto: { set: setWebhookDoProjeto, forSave: webhookDoProjetoForSave }, projetosRecentes: { set: setProjetosRecentes, forSave: projetosRecentesForSave } },
		bind: function () {
			bindLog();
			bindWebhookDoProjeto();
		}
	});
})();
