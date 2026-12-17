/*

---------------------------------------------------------------
> 🪄 prototype functions
---------------------------------------------------------------

*/

// a caixa de título (regras/config-do-template.js: aplicarCaixa)
String.prototype.toTitleCase = function () {
	return PAD_CONFIG_DO_TEMPLATE.aplicarCaixa(this, 'titleCase');
};

// trim...
if (!String.prototype.trim) {
	String.prototype.trim = function () {
		return this.replace(/^\s+|\s+$/gm, '');
	};
}

// tira os acentos e os símbolos (regras/config-do-template.js: limparNome); os _script.js dos templates chamam
String.prototype.replaceSpecialCharacters = function () {
	return PAD_CONFIG_DO_TEMPLATE.limparNome(this);
};

// Array.isArray(obj) definition...
if (typeof Array.isArray == 'undefined') {
	Array.isArray = function (obj) {
		return Object.prototype.toString.call(obj) == '[object Array]';
	};
}

// indexOf() definition...
if (!Array.prototype.indexOf) {
	Array.prototype.indexOf = function (element, startPoint) {
		var k;

		if (this == null) {
			throw new TypeError('"this" é nulo (null) ou não foi definido (undefined)');
		}
		var O = Object(this);
		var aSize = O.length >>> 0;

		if (aSize == 0) {
			return -1;
		}
		var n = +startPoint || 0;

		if (Math.abs(n) == Infinity) {
			n = 0;
		}
		if (n >= aSize) {
			return -1;
		}
		k = Math.max(n >= 0 ? n : aSize - Math.abs(n), 0);

		while (k < aSize) {
			if (k in O && O[k] == element) {
				return k;
			}
			k++;
		}
		return -1;
	};
}

if (!Array.prototype.pop) {
	Array.prototype.pop = function () {
		if (this.length == 0) {
			return undefined;
		}
		var lastElement = this[this.length - 1];
		this.length--; // Reduz o tamanho do array
		return lastElement;
	};
}

// Polyfill para Array.prototype.filter (compatível com ExtendScript)
if (!Array.prototype.filter) {
    Array.prototype.filter = function(callback, thisArg) {
        if (this == null) {
            throw new TypeError('Array.prototype.filter called on null or undefined');
        }
        if (typeof callback !== 'function') {
            throw new TypeError(callback + ' is not a function');
        }
        
        var result = [];
        var obj = Object(this);
        var len = obj.length >>> 0;
        
        for (var i = 0; i < len; i++) {
            if (i in obj) {
                var val = obj[i];
                if (callback.call(thisArg, val, i, obj)) {
                    result.push(val);
                }
            }
        }
        
        return result;
    };
}