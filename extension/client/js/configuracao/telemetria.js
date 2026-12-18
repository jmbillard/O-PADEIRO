/*

---------------------------------------------------------------
> a configuração: a telemetria (aba TELEMETRIA)
---------------------------------------------------------------

O registro de uso, o webhook do projeto e os projetos recentes.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var REGISTRO_DE_USO_HINTS = C.REGISTRO_DE_USO_HINTS;
	var $ = C.$;
	var updateDirty = C.updateDirty;

	function registroDeUsoForSave() {
		return { mode: state.registroDeUso.mode, webhook: state.registroDeUso.webhook.trim() };
	}

	function webhookDoProjetoForSave() {
		return { url: state.webhookDoProjeto.url.trim() };
	}

	function projetosRecentesForSave() {
		return { ligado: state.projetosRecentes.ligado !== false, leitura: state.projetosRecentes.leitura.trim() };
	}

	/* =========================================================
	   O registro de uso
	   ========================================================= */

	function renderRegistroDeUso() {
		var mode = state.registroDeUso.mode;
		var webhook = $('registro-de-uso-webhook');

		Array.prototype.forEach.call($('registro-de-uso-modos').querySelectorAll('input[name="registro-de-uso-modo"]'), function (radio) {
			radio.checked = radio.value === mode;
			radio.disabled = !state.available;
		});

		if (webhook.value !== state.registroDeUso.webhook) webhook.value = state.registroDeUso.webhook;
		$('registro-de-uso-webhook-field').hidden = mode !== 'webhook';
		webhook.disabled = !state.available;
		$('registro-de-uso-hint').textContent = REGISTRO_DE_USO_HINTS[mode] || '';
	}

	function setRegistroDeUso(registro) {
		state.registroDeUso = { mode: (registro && registro.mode) || 'webhook', webhook: (registro && registro.webhook) || '' };
		$('registro-de-uso-webhook').classList.remove('has-error');
		renderRegistroDeUso();
	}

	function bindRegistroDeUso() {
		$('registro-de-uso-modos').addEventListener('change', function (e) {
			if (e.target.name !== 'registro-de-uso-modo') return;

			state.registroDeUso.mode = e.target.value;
			$('registro-de-uso-webhook').classList.remove('has-error');
			renderRegistroDeUso();
			updateDirty();

			if (state.registroDeUso.mode === 'webhook' && !state.registroDeUso.webhook.trim()) $('registro-de-uso-webhook').focus();
		});

		$('registro-de-uso-webhook').addEventListener('input', function () {
			state.registroDeUso.webhook = $('registro-de-uso-webhook').value;
			$('registro-de-uso-webhook').classList.remove('has-error');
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
		renderRegistroDeUso: renderRegistroDeUso,
		renderWebhookDoProjeto: renderWebhookDoProjeto,
		validateWebhookDoProjeto: validateWebhookDoProjeto
	});
	C.registrarAba({
		secoes: { registroDeUso: { set: setRegistroDeUso, forSave: registroDeUsoForSave }, webhookDoProjeto: { set: setWebhookDoProjeto, forSave: webhookDoProjetoForSave }, projetosRecentes: { set: setProjetosRecentes, forSave: projetosRecentesForSave } },
		bind: function () {
			bindRegistroDeUso();
			bindWebhookDoProjeto();
		}
	});
})();
