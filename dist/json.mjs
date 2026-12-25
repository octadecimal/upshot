import { t as __commonJSMin } from "./rolldown-runtime.mjs";
import { i as require_equal, o as require_codegen, r as require_ajv, t as require_standalone$1 } from "./ajv.mjs";
import { t as require_fast_uri } from "./pino-uri.mjs";

// node_modules/rfdc/index.js
var require_rfdc = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	module.exports = rfdc;
	function copyBuffer(cur) {
		if (cur instanceof Buffer) return Buffer.from(cur);
		return new cur.constructor(cur.buffer.slice(), cur.byteOffset, cur.length);
	}
	function rfdc(opts) {
		opts = opts || {};
		if (opts.circles) return rfdcCircles(opts);
		const constructorHandlers = /* @__PURE__ */ new Map();
		constructorHandlers.set(Date, (o) => new Date(o));
		constructorHandlers.set(Map, (o, fn) => new Map(cloneArray(Array.from(o), fn)));
		constructorHandlers.set(Set, (o, fn) => new Set(cloneArray(Array.from(o), fn)));
		if (opts.constructorHandlers) for (const handler of opts.constructorHandlers) constructorHandlers.set(handler[0], handler[1]);
		let handler = null;
		return opts.proto ? cloneProto : clone;
		function cloneArray(a, fn) {
			const keys = Object.keys(a);
			const a2 = new Array(keys.length);
			for (let i = 0; i < keys.length; i++) {
				const k = keys[i];
				const cur = a[k];
				if (typeof cur !== "object" || cur === null) a2[k] = cur;
				else if (cur.constructor !== Object && (handler = constructorHandlers.get(cur.constructor))) a2[k] = handler(cur, fn);
				else if (ArrayBuffer.isView(cur)) a2[k] = copyBuffer(cur);
				else a2[k] = fn(cur);
			}
			return a2;
		}
		function clone(o) {
			if (typeof o !== "object" || o === null) return o;
			if (Array.isArray(o)) return cloneArray(o, clone);
			if (o.constructor !== Object && (handler = constructorHandlers.get(o.constructor))) return handler(o, clone);
			const o2 = {};
			for (const k in o) {
				if (Object.hasOwnProperty.call(o, k) === false) continue;
				const cur = o[k];
				if (typeof cur !== "object" || cur === null) o2[k] = cur;
				else if (cur.constructor !== Object && (handler = constructorHandlers.get(cur.constructor))) o2[k] = handler(cur, clone);
				else if (ArrayBuffer.isView(cur)) o2[k] = copyBuffer(cur);
				else o2[k] = clone(cur);
			}
			return o2;
		}
		function cloneProto(o) {
			if (typeof o !== "object" || o === null) return o;
			if (Array.isArray(o)) return cloneArray(o, cloneProto);
			if (o.constructor !== Object && (handler = constructorHandlers.get(o.constructor))) return handler(o, cloneProto);
			const o2 = {};
			for (const k in o) {
				const cur = o[k];
				if (typeof cur !== "object" || cur === null) o2[k] = cur;
				else if (cur.constructor !== Object && (handler = constructorHandlers.get(cur.constructor))) o2[k] = handler(cur, cloneProto);
				else if (ArrayBuffer.isView(cur)) o2[k] = copyBuffer(cur);
				else o2[k] = cloneProto(cur);
			}
			return o2;
		}
	}
	function rfdcCircles(opts) {
		const refs = [];
		const refsNew = [];
		const constructorHandlers = /* @__PURE__ */ new Map();
		constructorHandlers.set(Date, (o) => new Date(o));
		constructorHandlers.set(Map, (o, fn) => new Map(cloneArray(Array.from(o), fn)));
		constructorHandlers.set(Set, (o, fn) => new Set(cloneArray(Array.from(o), fn)));
		if (opts.constructorHandlers) for (const handler of opts.constructorHandlers) constructorHandlers.set(handler[0], handler[1]);
		let handler = null;
		return opts.proto ? cloneProto : clone;
		function cloneArray(a, fn) {
			const keys = Object.keys(a);
			const a2 = new Array(keys.length);
			for (let i = 0; i < keys.length; i++) {
				const k = keys[i];
				const cur = a[k];
				if (typeof cur !== "object" || cur === null) a2[k] = cur;
				else if (cur.constructor !== Object && (handler = constructorHandlers.get(cur.constructor))) a2[k] = handler(cur, fn);
				else if (ArrayBuffer.isView(cur)) a2[k] = copyBuffer(cur);
				else {
					const index = refs.indexOf(cur);
					if (index !== -1) a2[k] = refsNew[index];
					else a2[k] = fn(cur);
				}
			}
			return a2;
		}
		function clone(o) {
			if (typeof o !== "object" || o === null) return o;
			if (Array.isArray(o)) return cloneArray(o, clone);
			if (o.constructor !== Object && (handler = constructorHandlers.get(o.constructor))) return handler(o, clone);
			const o2 = {};
			refs.push(o);
			refsNew.push(o2);
			for (const k in o) {
				if (Object.hasOwnProperty.call(o, k) === false) continue;
				const cur = o[k];
				if (typeof cur !== "object" || cur === null) o2[k] = cur;
				else if (cur.constructor !== Object && (handler = constructorHandlers.get(cur.constructor))) o2[k] = handler(cur, clone);
				else if (ArrayBuffer.isView(cur)) o2[k] = copyBuffer(cur);
				else {
					const i = refs.indexOf(cur);
					if (i !== -1) o2[k] = refsNew[i];
					else o2[k] = clone(cur);
				}
			}
			refs.pop();
			refsNew.pop();
			return o2;
		}
		function cloneProto(o) {
			if (typeof o !== "object" || o === null) return o;
			if (Array.isArray(o)) return cloneArray(o, cloneProto);
			if (o.constructor !== Object && (handler = constructorHandlers.get(o.constructor))) return handler(o, cloneProto);
			const o2 = {};
			refs.push(o);
			refsNew.push(o2);
			for (const k in o) {
				const cur = o[k];
				if (typeof cur !== "object" || cur === null) o2[k] = cur;
				else if (cur.constructor !== Object && (handler = constructorHandlers.get(cur.constructor))) o2[k] = handler(cur, cloneProto);
				else if (ArrayBuffer.isView(cur)) o2[k] = copyBuffer(cur);
				else {
					const i = refs.indexOf(cur);
					if (i !== -1) o2[k] = refsNew[i];
					else o2[k] = cloneProto(cur);
				}
			}
			refs.pop();
			refsNew.pop();
			return o2;
		}
	}
}));

// node_modules/fast-json-stringify/lib/v8.js
var require_v8 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const [v8Major, v8Minor] = String(process.versions.v8).split(".").map(Number);
	module.exports = { HAS_FAST_JSON_STRINGIFY: v8Major * 100 + v8Minor >= 1308 };
}));

// node_modules/fast-json-stringify/lib/serializer.js
var require_serializer = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const STR_ESCAPE = /[\u0000-\u001f\u0022\u005c\ud800-\udfff]/;
	const { HAS_FAST_JSON_STRINGIFY } = require_v8();
	const NATIVE_STRING_ESCAPE_MIN_LENGTH = 8;
	function escapeStringNative(str) {
		return str.length < NATIVE_STRING_ESCAPE_MIN_LENGTH ? escapeStringLoop(str) : JSON.stringify(str);
	}
	const TWO_DIGITS = new Array(100);
	for (let i = 0; i < 100; i++) TWO_DIGITS[i] = (i < 10 ? "0" : "") + i;
	function asYear(year) {
		if (year >= 1e3) return year <= 9999 ? "" + year : null;
		if (year >= 100) return "0" + year;
		if (year >= 10) return "00" + year;
		if (year >= 0) return "000" + year;
		return null;
	}
	function asDateTimeString(date) {
		const year = asYear(date.getUTCFullYear());
		if (year === null) return "\"" + date.toISOString() + "\"";
		const ms = date.getUTCMilliseconds();
		return "\"" + year + "-" + TWO_DIGITS[date.getUTCMonth() + 1] + "-" + TWO_DIGITS[date.getUTCDate()] + "T" + TWO_DIGITS[date.getUTCHours()] + ":" + TWO_DIGITS[date.getUTCMinutes()] + ":" + TWO_DIGITS[date.getUTCSeconds()] + "." + (ms < 10 ? "00" : ms < 100 ? "0" : "") + ms + "Z\"";
	}
	function escapeStringLoop(str) {
		const len = str.length;
		if (len === 0) return "\"\"";
		else if (len < 42) {
			let result = "";
			let last = -1;
			let point = 255;
			for (let i = 0; i < len; i++) {
				point = str.charCodeAt(i);
				if (point === 34 || point === 92) {
					last === -1 && (last = 0);
					result += str.slice(last, i) + "\\";
					last = i;
				} else if (point < 32 || point >= 55296 && point <= 57343) return JSON.stringify(str);
			}
			return last === -1 && "\"" + str + "\"" || "\"" + result + str.slice(last) + "\"";
		} else if (len < 5e3 && STR_ESCAPE.test(str) === false) return "\"" + str + "\"";
		else return JSON.stringify(str);
	}
	function escapeStringBody(str) {
		const len = str.length;
		if (len < 42) {
			let result = "";
			let last = -1;
			let point = 255;
			for (let i = 0; i < len; i++) {
				point = str.charCodeAt(i);
				if (point === 34 || point === 92) {
					last === -1 && (last = 0);
					result += str.slice(last, i) + "\\";
					last = i;
				} else if (point < 32 || point >= 55296 && point <= 57343) return JSON.stringify(str).slice(1, -1);
			}
			return last === -1 ? str : result + str.slice(last);
		} else if (len < 5e3 && STR_ESCAPE.test(str) === false) return str;
		else return JSON.stringify(str).slice(1, -1);
	}
	const asString = [escapeStringLoop, escapeStringNative][Number(HAS_FAST_JSON_STRINGIFY)];
	module.exports = class Serializer {
		static escapeStringLoop = escapeStringLoop;
		static escapeStringNative = escapeStringNative;
		static escapeStringBody = escapeStringBody;
		constructor(options) {
			switch (options && options.rounding) {
				case "floor":
					this.parseInteger = Math.floor;
					break;
				case "ceil":
					this.parseInteger = Math.ceil;
					break;
				case "round":
					this.parseInteger = Math.round;
					break;
				default: this.parseInteger = Math.trunc;
			}
			this._options = options;
		}
		asInteger(i) {
			if (Number.isInteger(i)) return "" + i;
			else if (typeof i === "bigint") return i.toString();
			if (i == null) return "0";
			const integer = this.parseInteger(i);
			if (integer === 1e400 || integer === -1e400 || integer !== integer) throw new Error(`The value "${i}" cannot be converted to an integer.`);
			return "" + integer;
		}
		asNumber(i) {
			if (i == null) return "0";
			const num = Number(i);
			if (num !== num) throw new Error(`The value "${i}" cannot be converted to a number.`);
			else if (num === 1e400 || num === -1e400) return "null";
			else return "" + num;
		}
		asBoolean(bool) {
			return bool && "true" || "false";
		}
		asDateTime(date) {
			if (date == null) return "\"\"";
			if (date instanceof Date) return asDateTimeString(date);
			if (typeof date === "string") return asString(date);
			throw new Error(`The value "${date}" cannot be converted to a date-time.`);
		}
		asDate(date) {
			if (date == null) return "\"\"";
			if (date instanceof Date) {
				const year = asYear(date.getFullYear());
				if (year === null) return "\"" + (/* @__PURE__ */ new Date(date.getTime() - date.getTimezoneOffset() * 6e4)).toISOString().slice(0, 10) + "\"";
				return "\"" + year + "-" + TWO_DIGITS[date.getMonth() + 1] + "-" + TWO_DIGITS[date.getDate()] + "\"";
			}
			if (typeof date === "string") return asString(date);
			throw new Error(`The value "${date}" cannot be converted to a date.`);
		}
		asTime(date) {
			if (date == null) return "\"\"";
			if (date instanceof Date) {
				const hours = TWO_DIGITS[date.getHours()];
				if (hours === void 0) return "\"" + (/* @__PURE__ */ new Date(date.getTime() - date.getTimezoneOffset() * 6e4)).toISOString().slice(11, 19) + "\"";
				return "\"" + hours + ":" + TWO_DIGITS[date.getMinutes()] + ":" + TWO_DIGITS[date.getSeconds()] + "\"";
			}
			if (typeof date === "string") return asString(date);
			throw new Error(`The value "${date}" cannot be converted to a time.`);
		}
		asDateTimeValue(date) {
			const year = date.getUTCFullYear();
			if (!(year >= 0 && year <= 9999)) return date.toISOString();
			const month = date.getUTCMonth() + 1;
			const day = date.getUTCDate();
			const hours = date.getUTCHours();
			const minutes = date.getUTCMinutes();
			const seconds = date.getUTCSeconds();
			const ms = date.getUTCMilliseconds();
			return String.fromCharCode(48 + (year / 1e3 | 0), 48 + (year / 100 | 0) % 10, 48 + (year / 10 | 0) % 10, 48 + year % 10, 45, 48 + (month / 10 | 0), 48 + month % 10, 45, 48 + (day / 10 | 0), 48 + day % 10, 84, 48 + (hours / 10 | 0), 48 + hours % 10, 58, 48 + (minutes / 10 | 0), 48 + minutes % 10, 58, 48 + (seconds / 10 | 0), 48 + seconds % 10, 46, 48 + (ms / 100 | 0), 48 + (ms / 10 | 0) % 10, 48 + ms % 10, 90);
		}
		asString(str) {
			return asString(str);
		}
		asStringBody(str) {
			return escapeStringBody(str);
		}
		asUnsafeString(str) {
			return "\"" + str + "\"";
		}
		asPlainStringArray(arr, len = arr.length) {
			const copy = new Array(len);
			if (Array.prototype.toJSON !== void 0) Object.setPrototypeOf(copy, null);
			for (let i = 0; i < len; i++) {
				const value = arr[i];
				if (typeof value !== "string") {
					copy.length = i;
					let json = JSON.stringify(copy).slice(0, -1);
					for (let j = i; j < len; j++) {
						const item = j === i ? value : arr[j];
						if (j > 0) json += ",";
						if (typeof item === "string") json += asString(item);
						else if (item == null) json += "\"\"";
						else if (item instanceof Date) json += asDateTimeString(item);
						else if (item instanceof RegExp) json += asString(item.source);
						else json += asString(item.toString());
					}
					return json + "]";
				}
				copy[i] = value;
			}
			return JSON.stringify(copy);
		}
		getState() {
			return this._options;
		}
		static restoreFromState(state) {
			return new Serializer(state);
		}
	};
}));

// node_modules/ajv-formats/dist/formats.js
var require_formats = /* @__PURE__ */ __commonJSMin(((exports) => {
	Object.defineProperty(exports, "__esModule", { value: true });
	exports.formatNames = exports.fastFormats = exports.fullFormats = void 0;
	function fmtDef(validate, compare) {
		return {
			validate,
			compare
		};
	}
	exports.fullFormats = {
		date: fmtDef(date, compareDate),
		time: fmtDef(getTime(true), compareTime),
		"date-time": fmtDef(getDateTime(true), compareDateTime),
		"iso-time": fmtDef(getTime(), compareIsoTime),
		"iso-date-time": fmtDef(getDateTime(), compareIsoDateTime),
		duration: /^P(?!$)((\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?|(\d+W)?)$/,
		uri,
		"uri-reference": /^(?:[a-z][a-z0-9+\-.]*:)?(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'"()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i,
		"uri-template": /^(?:(?:[^\x00-\x20"'<>%\\^`{|}]|%[0-9a-f]{2})|\{[+#./;?&=,!@|]?(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?(?:,(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?)*\})*$/i,
		url: /^(?:https?|ftp):\/\/(?:\S+(?::\S*)?@)?(?:(?!(?:10|127)(?:\.\d{1,3}){3})(?!(?:169\.254|192\.168)(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)(?:\.(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)*(?:\.(?:[a-z\u{00a1}-\u{ffff}]{2,})))(?::\d{2,5})?(?:\/[^\s]*)?$/iu,
		email: /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i,
		hostname: /^(?=.{1,253}\.?$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[-0-9a-z]{0,61}[0-9a-z])?)*\.?$/i,
		ipv4: /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
		ipv6: /^((([0-9a-f]{1,4}:){7}([0-9a-f]{1,4}|:))|(([0-9a-f]{1,4}:){6}(:[0-9a-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){5}(((:[0-9a-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){4}(((:[0-9a-f]{1,4}){1,3})|((:[0-9a-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){3}(((:[0-9a-f]{1,4}){1,4})|((:[0-9a-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){2}(((:[0-9a-f]{1,4}){1,5})|((:[0-9a-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){1}(((:[0-9a-f]{1,4}){1,6})|((:[0-9a-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9a-f]{1,4}){1,7})|((:[0-9a-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))$/i,
		regex,
		uuid: /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
		"json-pointer": /^(?:\/(?:[^~/]|~0|~1)*)*$/,
		"json-pointer-uri-fragment": /^#(?:\/(?:[a-z0-9_\-.!$&'()*+,;:=@]|%[0-9a-f]{2}|~0|~1)*)*$/i,
		"relative-json-pointer": /^(?:0|[1-9][0-9]*)(?:#|(?:\/(?:[^~/]|~0|~1)*)*)$/,
		byte,
		int32: {
			type: "number",
			validate: validateInt32
		},
		int64: {
			type: "number",
			validate: validateInt64
		},
		float: {
			type: "number",
			validate: validateNumber
		},
		double: {
			type: "number",
			validate: validateNumber
		},
		password: true,
		binary: true
	};
	exports.fastFormats = {
		...exports.fullFormats,
		date: fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d$/, compareDate),
		time: fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareTime),
		"date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\dt(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareDateTime),
		"iso-time": fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoTime),
		"iso-date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d[t\s](?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoDateTime),
		uri: /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/)?[^\s]*$/i,
		"uri-reference": /^(?:(?:[a-z][a-z0-9+\-.]*:)?\/?\/)?(?:[^\\\s#][^\s#]*)?(?:#[^\\\s]*)?$/i,
		email: /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i
	};
	exports.formatNames = Object.keys(exports.fullFormats);
	function isLeapYear(year) {
		return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
	}
	const DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
	const DAYS = [
		0,
		31,
		28,
		31,
		30,
		31,
		30,
		31,
		31,
		30,
		31,
		30,
		31
	];
	function date(str) {
		const matches = DATE.exec(str);
		if (!matches) return false;
		const year = +matches[1];
		const month = +matches[2];
		const day = +matches[3];
		return month >= 1 && month <= 12 && day >= 1 && day <= (month === 2 && isLeapYear(year) ? 29 : DAYS[month]);
	}
	function compareDate(d1, d2) {
		if (!(d1 && d2)) return void 0;
		if (d1 > d2) return 1;
		if (d1 < d2) return -1;
		return 0;
	}
	const TIME = /^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$/i;
	function getTime(strictTimeZone) {
		return function time(str) {
			const matches = TIME.exec(str);
			if (!matches) return false;
			const hr = +matches[1];
			const min = +matches[2];
			const sec = +matches[3];
			const tz = matches[4];
			const tzSign = matches[5] === "-" ? -1 : 1;
			const tzH = +(matches[6] || 0);
			const tzM = +(matches[7] || 0);
			if (tzH > 23 || tzM > 59 || strictTimeZone && !tz) return false;
			if (hr <= 23 && min <= 59 && sec < 60) return true;
			const utcMin = min - tzM * tzSign;
			const utcHr = hr - tzH * tzSign - (utcMin < 0 ? 1 : 0);
			return (utcHr === 23 || utcHr === -1) && (utcMin === 59 || utcMin === -1) && sec < 61;
		};
	}
	function compareTime(s1, s2) {
		if (!(s1 && s2)) return void 0;
		const t1 = (/* @__PURE__ */ new Date("2020-01-01T" + s1)).valueOf();
		const t2 = (/* @__PURE__ */ new Date("2020-01-01T" + s2)).valueOf();
		if (!(t1 && t2)) return void 0;
		return t1 - t2;
	}
	function compareIsoTime(t1, t2) {
		if (!(t1 && t2)) return void 0;
		const a1 = TIME.exec(t1);
		const a2 = TIME.exec(t2);
		if (!(a1 && a2)) return void 0;
		t1 = a1[1] + a1[2] + a1[3];
		t2 = a2[1] + a2[2] + a2[3];
		if (t1 > t2) return 1;
		if (t1 < t2) return -1;
		return 0;
	}
	const DATE_TIME_SEPARATOR = /t|\s/i;
	function getDateTime(strictTimeZone) {
		const time = getTime(strictTimeZone);
		return function date_time(str) {
			const dateTime = str.split(DATE_TIME_SEPARATOR);
			return dateTime.length === 2 && date(dateTime[0]) && time(dateTime[1]);
		};
	}
	function compareDateTime(dt1, dt2) {
		if (!(dt1 && dt2)) return void 0;
		const d1 = new Date(dt1).valueOf();
		const d2 = new Date(dt2).valueOf();
		if (!(d1 && d2)) return void 0;
		return d1 - d2;
	}
	function compareIsoDateTime(dt1, dt2) {
		if (!(dt1 && dt2)) return void 0;
		const [d1, t1] = dt1.split(DATE_TIME_SEPARATOR);
		const [d2, t2] = dt2.split(DATE_TIME_SEPARATOR);
		const res = compareDate(d1, d2);
		if (res === void 0) return void 0;
		return res || compareTime(t1, t2);
	}
	const NOT_URI_FRAGMENT = /\/|:/;
	const URI = /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
	function uri(str) {
		return NOT_URI_FRAGMENT.test(str) && URI.test(str);
	}
	const BYTE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/gm;
	function byte(str) {
		BYTE.lastIndex = 0;
		return BYTE.test(str);
	}
	const MIN_INT32 = -(2 ** 31);
	const MAX_INT32 = 2 ** 31 - 1;
	function validateInt32(value) {
		return Number.isInteger(value) && value <= MAX_INT32 && value >= MIN_INT32;
	}
	function validateInt64(value) {
		return Number.isInteger(value);
	}
	function validateNumber() {
		return true;
	}
	const Z_ANCHOR = /[^\\]\\Z/;
	function regex(str) {
		if (Z_ANCHOR.test(str)) return false;
		try {
			new RegExp(str);
			return true;
		} catch (e) {
			return false;
		}
	}
}));

// node_modules/ajv-formats/dist/limit.js
var require_limit = /* @__PURE__ */ __commonJSMin(((exports) => {
	Object.defineProperty(exports, "__esModule", { value: true });
	exports.formatLimitDefinition = void 0;
	const ajv_1 = require_ajv();
	const codegen_1 = require_codegen();
	const ops = codegen_1.operators;
	const KWDs = {
		formatMaximum: {
			okStr: "<=",
			ok: ops.LTE,
			fail: ops.GT
		},
		formatMinimum: {
			okStr: ">=",
			ok: ops.GTE,
			fail: ops.LT
		},
		formatExclusiveMaximum: {
			okStr: "<",
			ok: ops.LT,
			fail: ops.GTE
		},
		formatExclusiveMinimum: {
			okStr: ">",
			ok: ops.GT,
			fail: ops.LTE
		}
	};
	const error = {
		message: ({ keyword, schemaCode }) => (0, codegen_1.str)`should be ${KWDs[keyword].okStr} ${schemaCode}`,
		params: ({ keyword, schemaCode }) => (0, codegen_1._)`{comparison: ${KWDs[keyword].okStr}, limit: ${schemaCode}}`
	};
	exports.formatLimitDefinition = {
		keyword: Object.keys(KWDs),
		type: "string",
		schemaType: "string",
		$data: true,
		error,
		code(cxt) {
			const { gen, data, schemaCode, keyword, it } = cxt;
			const { opts, self } = it;
			if (!opts.validateFormats) return;
			const fCxt = new ajv_1.KeywordCxt(it, self.RULES.all.format.definition, "format");
			if (fCxt.$data) validate$DataFormat();
			else validateFormat();
			function validate$DataFormat() {
				const fmts = gen.scopeValue("formats", {
					ref: self.formats,
					code: opts.code.formats
				});
				const fmt = gen.const("fmt", (0, codegen_1._)`${fmts}[${fCxt.schemaCode}]`);
				cxt.fail$data((0, codegen_1.or)((0, codegen_1._)`typeof ${fmt} != "object"`, (0, codegen_1._)`${fmt} instanceof RegExp`, (0, codegen_1._)`typeof ${fmt}.compare != "function"`, compareCode(fmt)));
			}
			function validateFormat() {
				const format = fCxt.schema;
				const fmtDef = self.formats[format];
				if (!fmtDef || fmtDef === true) return;
				if (typeof fmtDef != "object" || fmtDef instanceof RegExp || typeof fmtDef.compare != "function") throw new Error(`"${keyword}": format "${format}" does not define "compare" function`);
				const fmt = gen.scopeValue("formats", {
					key: format,
					ref: fmtDef,
					code: opts.code.formats ? (0, codegen_1._)`${opts.code.formats}${(0, codegen_1.getProperty)(format)}` : void 0
				});
				cxt.fail$data(compareCode(fmt));
			}
			function compareCode(fmt) {
				return (0, codegen_1._)`${fmt}.compare(${data}, ${schemaCode}) ${KWDs[keyword].fail} 0`;
			}
		},
		dependencies: ["format"]
	};
	const formatLimitPlugin = (ajv) => {
		ajv.addKeyword(exports.formatLimitDefinition);
		return ajv;
	};
	exports.default = formatLimitPlugin;
}));

// node_modules/ajv-formats/dist/index.js
var require_dist$1 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	Object.defineProperty(exports, "__esModule", { value: true });
	const formats_1 = require_formats();
	const limit_1 = require_limit();
	const codegen_1 = require_codegen();
	const fullName = new codegen_1.Name("fullFormats");
	const fastName = new codegen_1.Name("fastFormats");
	const formatsPlugin = (ajv, opts = { keywords: true }) => {
		if (Array.isArray(opts)) {
			addFormats(ajv, opts, formats_1.fullFormats, fullName);
			return ajv;
		}
		const [formats, exportName] = opts.mode === "fast" ? [formats_1.fastFormats, fastName] : [formats_1.fullFormats, fullName];
		addFormats(ajv, opts.formats || formats_1.formatNames, formats, exportName);
		if (opts.keywords) (0, limit_1.default)(ajv);
		return ajv;
	};
	formatsPlugin.get = (name, mode = "full") => {
		const f = (mode === "fast" ? formats_1.fastFormats : formats_1.fullFormats)[name];
		if (!f) throw new Error(`Unknown format "${name}"`);
		return f;
	};
	function addFormats(ajv, list, fs, exportName) {
		var _a;
		var _b;
		(_a = (_b = ajv.opts.code).formats) !== null && _a !== void 0 || (_b.formats = (0, codegen_1._)`require("ajv-formats/dist/formats").${exportName}`);
		for (const f of list) ajv.addFormat(f, fs[f]);
	}
	module.exports = exports = formatsPlugin;
	Object.defineProperty(exports, "__esModule", { value: true });
	exports.default = formatsPlugin;
}));

// node_modules/dequal/dist/index.js
var require_dist = /* @__PURE__ */ __commonJSMin(((exports) => {
	var has = Object.prototype.hasOwnProperty;
	function find(iter, tar, key) {
		for (key of iter.keys()) if (dequal(key, tar)) return key;
	}
	function dequal(foo, bar) {
		var ctor, len, tmp;
		if (foo === bar) return true;
		if (foo && bar && (ctor = foo.constructor) === bar.constructor) {
			if (ctor === Date) return foo.getTime() === bar.getTime();
			if (ctor === RegExp) return foo.toString() === bar.toString();
			if (ctor === Array) {
				if ((len = foo.length) === bar.length) while (len-- && dequal(foo[len], bar[len]));
				return len === -1;
			}
			if (ctor === Set) {
				if (foo.size !== bar.size) return false;
				for (len of foo) {
					tmp = len;
					if (tmp && typeof tmp === "object") {
						tmp = find(bar, tmp);
						if (!tmp) return false;
					}
					if (!bar.has(tmp)) return false;
				}
				return true;
			}
			if (ctor === Map) {
				if (foo.size !== bar.size) return false;
				for (len of foo) {
					tmp = len[0];
					if (tmp && typeof tmp === "object") {
						tmp = find(bar, tmp);
						if (!tmp) return false;
					}
					if (!dequal(len[1], bar.get(tmp))) return false;
				}
				return true;
			}
			if (ctor === ArrayBuffer) {
				foo = new Uint8Array(foo);
				bar = new Uint8Array(bar);
			} else if (ctor === DataView) {
				if ((len = foo.byteLength) === bar.byteLength) while (len-- && foo.getInt8(len) === bar.getInt8(len));
				return len === -1;
			}
			if (ArrayBuffer.isView(foo)) {
				if ((len = foo.byteLength) === bar.byteLength) while (len-- && foo[len] === bar[len]);
				return len === -1;
			}
			if (!ctor || typeof foo === "object") {
				len = 0;
				for (ctor in foo) {
					if (has.call(foo, ctor) && ++len && !has.call(bar, ctor)) return false;
					if (!(ctor in bar) || !dequal(foo[ctor], bar[ctor])) return false;
				}
				return Object.keys(bar).length === len;
			}
		}
		return foo !== foo && bar !== bar;
	}
	exports.dequal = dequal;
}));

// node_modules/json-schema-ref-resolver/index.js
var require_json_schema_ref_resolver = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { dequal: deepEqual } = require_dist();
	const jsonSchemaRefSymbol = Symbol.for("json-schema-ref");
	var RefResolver = class {
		#schemas;
		#derefSchemas;
		#insertRefSymbol;
		#allowEqualDuplicates;
		#cloneSchemaWithoutRefs;
		constructor(opts = {}) {
			this.#schemas = {};
			this.#derefSchemas = {};
			this.#insertRefSymbol = opts.insertRefSymbol ?? false;
			this.#allowEqualDuplicates = opts.allowEqualDuplicates ?? true;
			this.#cloneSchemaWithoutRefs = opts.cloneSchemaWithoutRefs ?? false;
		}
		addSchema(schema, rootSchemaId, isRootSchema = true) {
			if (isRootSchema) {
				if (schema.$id !== void 0 && schema.$id.charAt(0) !== "#") rootSchemaId = schema.$id;
				else this.#insertSchemaBySchemaId(schema, rootSchemaId);
			}
			const schemaId = schema.$id;
			if (schemaId !== void 0 && typeof schemaId === "string") {
				if (schemaId.charAt(0) === "#") this.#insertSchemaByAnchor(schema, rootSchemaId, schemaId);
				else {
					this.#insertSchemaBySchemaId(schema, schemaId);
					rootSchemaId = schemaId;
				}
			}
			const ref = schema.$ref;
			if (ref !== void 0 && typeof ref === "string") {
				const { refSchemaId, refJsonPointer } = this.#parseSchemaRef(ref, rootSchemaId);
				this.#schemas[rootSchemaId].refs.push({
					schemaId: refSchemaId,
					jsonPointer: refJsonPointer
				});
			}
			for (const key in schema) if (typeof schema[key] === "object" && schema[key] !== null) this.addSchema(schema[key], rootSchemaId, false);
		}
		getSchema(schemaId, jsonPointer = "#") {
			const schema = this.#schemas[schemaId];
			if (schema === void 0) throw new Error(`Cannot resolve ref "${schemaId}${jsonPointer}". Schema with id "${schemaId}" is not found.`);
			if (schema.anchors[jsonPointer] !== void 0) return schema.anchors[jsonPointer];
			return getDataByJSONPointer(schema.schema, jsonPointer);
		}
		hasSchema(schemaId) {
			return this.#schemas[schemaId] !== void 0;
		}
		getSchemaRefs(schemaId) {
			const schema = this.#schemas[schemaId];
			if (schema === void 0) throw new Error(`Schema with id "${schemaId}" is not found.`);
			return schema.refs;
		}
		getSchemaDependencies(schemaId, dependencies = {}) {
			const schema = this.#schemas[schemaId];
			for (const ref of schema.refs) {
				const dependencySchemaId = ref.schemaId;
				if (dependencySchemaId === schemaId || dependencies[dependencySchemaId] !== void 0) continue;
				dependencies[dependencySchemaId] = this.getSchema(dependencySchemaId);
				this.getSchemaDependencies(dependencySchemaId, dependencies);
			}
			return dependencies;
		}
		derefSchema(schemaId) {
			if (this.#derefSchemas[schemaId] !== void 0) return;
			const schema = this.#schemas[schemaId];
			if (schema === void 0) throw new Error(`Schema with id "${schemaId}" is not found.`);
			if (!this.#cloneSchemaWithoutRefs && schema.refs.length === 0) this.#derefSchemas[schemaId] = {
				schema: schema.schema,
				anchors: schema.anchors
			};
			const refs = [];
			this.#addDerefSchema(schema.schema, schemaId, true, refs);
			const dependencies = this.getSchemaDependencies(schemaId);
			for (const schemaId in dependencies) {
				const schema = dependencies[schemaId];
				this.#addDerefSchema(schema, schemaId, true, refs);
			}
			for (const ref of refs) {
				const { refSchemaId, refJsonPointer } = this.#parseSchemaRef(ref.ref, ref.sourceSchemaId);
				const targetSchema = this.getDerefSchema(refSchemaId, refJsonPointer);
				if (targetSchema === null) throw new Error(`Cannot resolve ref "${ref.ref}". Ref "${refJsonPointer}" is not found in schema "${refSchemaId}".`);
				ref.targetSchema = targetSchema;
				ref.targetSchemaId = refSchemaId;
			}
			for (const ref of refs) this.#resolveRef(ref, refs);
		}
		getDerefSchema(schemaId, jsonPointer = "#") {
			let derefSchema = this.#derefSchemas[schemaId];
			if (derefSchema === void 0) {
				this.derefSchema(schemaId);
				derefSchema = this.#derefSchemas[schemaId];
			}
			if (derefSchema.anchors[jsonPointer] !== void 0) return derefSchema.anchors[jsonPointer];
			return getDataByJSONPointer(derefSchema.schema, jsonPointer);
		}
		#parseSchemaRef(ref, schemaId) {
			const sharpIndex = ref.indexOf("#");
			if (sharpIndex === -1) return {
				refSchemaId: ref,
				refJsonPointer: "#"
			};
			if (sharpIndex === 0) return {
				refSchemaId: schemaId,
				refJsonPointer: ref
			};
			return {
				refSchemaId: ref.slice(0, sharpIndex),
				refJsonPointer: ref.slice(sharpIndex)
			};
		}
		#addDerefSchema(schema, rootSchemaId, isRootSchema, refs = []) {
			const derefSchema = Array.isArray(schema) ? [...schema] : { ...schema };
			if (isRootSchema) {
				if (schema.$id !== void 0 && schema.$id.charAt(0) !== "#") rootSchemaId = schema.$id;
				else this.#insertDerefSchemaBySchemaId(derefSchema, rootSchemaId);
			}
			const schemaId = derefSchema.$id;
			if (schemaId !== void 0 && typeof schemaId === "string") {
				if (schemaId.charAt(0) === "#") this.#insertDerefSchemaByAnchor(derefSchema, rootSchemaId, schemaId);
				else {
					this.#insertDerefSchemaBySchemaId(derefSchema, schemaId);
					rootSchemaId = schemaId;
				}
			}
			if (derefSchema.$ref !== void 0) refs.push({
				ref: derefSchema.$ref,
				sourceSchemaId: rootSchemaId,
				sourceSchema: derefSchema
			});
			for (const key in derefSchema) {
				const value = derefSchema[key];
				if (typeof value === "object" && value !== null) derefSchema[key] = this.#addDerefSchema(value, rootSchemaId, false, refs);
			}
			return derefSchema;
		}
		#resolveRef(ref, refs) {
			const { sourceSchema, targetSchema } = ref;
			if (!sourceSchema.$ref) return;
			if (this.#insertRefSymbol) sourceSchema[jsonSchemaRefSymbol] = sourceSchema.$ref;
			delete sourceSchema.$ref;
			if (targetSchema.$ref) {
				const targetSchemaRef = refs.find((ref) => ref.sourceSchema === targetSchema);
				this.#resolveRef(targetSchemaRef, refs);
			}
			for (const key in targetSchema) {
				if (key === "$id") continue;
				if (sourceSchema[key] !== void 0) {
					if (deepEqual(sourceSchema[key], targetSchema[key])) continue;
					throw new Error(`Cannot resolve ref "${ref.ref}". Property "${key}" already exists in schema "${ref.sourceSchemaId}".`);
				}
				sourceSchema[key] = targetSchema[key];
			}
			ref.isResolved = true;
		}
		#insertSchemaBySchemaId(schema, schemaId) {
			const foundSchema = this.#schemas[schemaId];
			if (foundSchema !== void 0) {
				if (this.#allowEqualDuplicates && deepEqual(schema, foundSchema.schema)) return;
				throw new Error(`There is already another schema with id "${schemaId}".`);
			}
			this.#schemas[schemaId] = {
				schema,
				anchors: {},
				refs: []
			};
		}
		#insertSchemaByAnchor(schema, schemaId, anchor) {
			const { anchors } = this.#schemas[schemaId];
			if (anchors[anchor] !== void 0) throw new Error(`There is already another anchor "${anchor}" in schema "${schemaId}".`);
			anchors[anchor] = schema;
		}
		#insertDerefSchemaBySchemaId(schema, schemaId) {
			if (this.#derefSchemas[schemaId] !== void 0) return;
			this.#derefSchemas[schemaId] = {
				schema,
				anchors: {}
			};
		}
		#insertDerefSchemaByAnchor(schema, schemaId, anchor) {
			const { anchors } = this.#derefSchemas[schemaId];
			anchors[anchor] = schema;
		}
	};
	function getDataByJSONPointer(data, jsonPointer) {
		const parts = jsonPointer.split("/");
		let current = data;
		for (const part of parts) {
			if (part === "" || part === "#") continue;
			if (typeof current !== "object" || current === null) return null;
			current = current[part];
		}
		return current ?? null;
	}
	module.exports = { RefResolver };
}));

// node_modules/@fastify/merge-json-schemas/lib/errors.js
var require_errors = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var MergeError = class extends Error {
		constructor(keyword, schemas) {
			super();
			this.name = "JsonSchemaMergeError";
			this.code = "JSON_SCHEMA_MERGE_ERROR";
			this.message = `Failed to merge "${keyword}" keyword schemas.`;
			this.schemas = schemas;
		}
	};
	var ResolverNotFoundError = class extends Error {
		constructor(keyword, schemas) {
			super();
			this.name = "JsonSchemaMergeError";
			this.code = "JSON_SCHEMA_MERGE_ERROR";
			this.message = `Resolver for "${keyword}" keyword not found.`;
			this.schemas = schemas;
		}
	};
	var InvalidOnConflictOptionError = class extends Error {
		constructor(onConflict) {
			super();
			this.name = "JsonSchemaMergeError";
			this.code = "JSON_SCHEMA_MERGE_ERROR";
			this.message = `Invalid "onConflict" option: "${onConflict}".`;
		}
	};
	module.exports = {
		MergeError,
		ResolverNotFoundError,
		InvalidOnConflictOptionError
	};
}));

// node_modules/@fastify/merge-json-schemas/lib/resolvers.js
var require_resolvers = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { dequal: deepEqual } = require_dist();
	const { MergeError } = require_errors();
	function _arraysIntersection(arrays) {
		let intersection = arrays[0];
		for (let i = 1; i < arrays.length; i++) intersection = intersection.filter((value) => arrays[i].includes(value));
		return intersection;
	}
	function arraysIntersection(keyword, values, mergedSchema) {
		const intersection = _arraysIntersection(values);
		if (intersection.length === 0) throw new MergeError(keyword, values);
		mergedSchema[keyword] = intersection;
	}
	function hybridArraysIntersection(keyword, values, mergedSchema) {
		for (let i = 0; i < values.length; i++) if (!Array.isArray(values[i])) values[i] = [values[i]];
		const intersection = _arraysIntersection(values);
		if (intersection.length === 0) throw new MergeError(keyword, values);
		if (intersection.length === 1) mergedSchema[keyword] = intersection[0];
		else mergedSchema[keyword] = intersection;
	}
	function arraysUnion(keyword, values, mergedSchema) {
		const union = [];
		for (const array of values) for (const value of array) if (!union.includes(value)) union.push(value);
		mergedSchema[keyword] = union;
	}
	function minNumber(keyword, values, mergedSchema) {
		mergedSchema[keyword] = Math.min(...values);
	}
	function maxNumber(keyword, values, mergedSchema) {
		mergedSchema[keyword] = Math.max(...values);
	}
	function commonMultiple(keyword, values, mergedSchema) {
		const gcd = (a, b) => !b ? a : gcd(b, a % b);
		const lcm = (a, b) => a * b / gcd(a, b);
		let scale = 1;
		for (const value of values) while (value * scale % 1 !== 0) scale *= 10;
		let multiple = values[0] * scale;
		for (const value of values) multiple = lcm(multiple, value * scale);
		mergedSchema[keyword] = multiple / scale;
	}
	function allEqual(keyword, values, mergedSchema) {
		const firstValue = values[0];
		for (let i = 1; i < values.length; i++) if (!deepEqual(values[i], firstValue)) throw new MergeError(keyword, values);
		mergedSchema[keyword] = firstValue;
	}
	function skip() {}
	function booleanAnd(keyword, values, mergedSchema) {
		for (const value of values) if (value === false) {
			mergedSchema[keyword] = false;
			return;
		}
		mergedSchema[keyword] = true;
	}
	function booleanOr(keyword, values, mergedSchema) {
		for (const value of values) if (value === true) {
			mergedSchema[keyword] = true;
			return;
		}
		mergedSchema[keyword] = false;
	}
	module.exports = {
		arraysIntersection,
		hybridArraysIntersection,
		arraysUnion,
		minNumber,
		maxNumber,
		commonMultiple,
		allEqual,
		booleanAnd,
		booleanOr,
		skip
	};
}));

// node_modules/@fastify/merge-json-schemas/index.js
var require_merge_json_schemas = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { dequal: deepEqual } = require_dist();
	const resolvers = require_resolvers();
	const errors = require_errors();
	const keywordsResolvers = {
		$id: resolvers.skip,
		type: resolvers.hybridArraysIntersection,
		enum: resolvers.arraysIntersection,
		minLength: resolvers.maxNumber,
		maxLength: resolvers.minNumber,
		minimum: resolvers.maxNumber,
		maximum: resolvers.minNumber,
		multipleOf: resolvers.commonMultiple,
		exclusiveMinimum: resolvers.maxNumber,
		exclusiveMaximum: resolvers.minNumber,
		minItems: resolvers.maxNumber,
		maxItems: resolvers.minNumber,
		maxProperties: resolvers.minNumber,
		minProperties: resolvers.maxNumber,
		const: resolvers.allEqual,
		default: resolvers.allEqual,
		format: resolvers.allEqual,
		required: resolvers.arraysUnion,
		properties: mergeProperties,
		patternProperties: mergeObjects,
		additionalProperties: mergeSchemasResolver,
		items: mergeItems,
		additionalItems: mergeAdditionalItems,
		definitions: mergeObjects,
		$defs: mergeObjects,
		nullable: resolvers.booleanAnd,
		oneOf: mergeOneOf,
		anyOf: mergeOneOf,
		allOf: resolvers.arraysUnion,
		not: mergeSchemasResolver,
		if: mergeIfThenElseSchemas,
		then: resolvers.skip,
		else: resolvers.skip,
		dependencies: mergeDependencies,
		dependentRequired: mergeDependencies,
		dependentSchemas: mergeObjects,
		propertyNames: mergeSchemasResolver,
		uniqueItems: resolvers.booleanOr,
		contains: mergeSchemasResolver
	};
	function mergeSchemasResolver(keyword, values, mergedSchema, _schemas, options) {
		mergedSchema[keyword] = _mergeSchemas(values, options);
	}
	function cartesianProduct(arrays) {
		let result = [[]];
		for (const array of arrays) {
			const temp = [];
			for (const x of result) for (const y of array) temp.push([...x, y]);
			result = temp;
		}
		return result;
	}
	function mergeOneOf(keyword, values, mergedSchema, _schemas, options) {
		if (values.length === 1) {
			mergedSchema[keyword] = values[0];
			return;
		}
		const product = cartesianProduct(values);
		const mergedOneOf = [];
		for (const combination of product) try {
			const mergedSchema = _mergeSchemas(combination, options);
			if (mergedSchema !== void 0) mergedOneOf.push(mergedSchema);
		} catch (error) {
			if (error instanceof errors.MergeError) continue;
			throw error;
		}
		mergedSchema[keyword] = mergedOneOf;
	}
	function getSchemaForItem(schema, index) {
		const { items, additionalItems } = schema;
		if (Array.isArray(items)) {
			if (index < items.length) return items[index];
			return additionalItems;
		}
		if (items !== void 0) return items;
		return additionalItems;
	}
	function mergeItems(keyword, values, mergedSchema, schemas, options) {
		let maxArrayItemsLength = 0;
		for (const itemsSchema of values) if (Array.isArray(itemsSchema)) maxArrayItemsLength = Math.max(maxArrayItemsLength, itemsSchema.length);
		if (maxArrayItemsLength === 0) {
			mergedSchema[keyword] = _mergeSchemas(values, options);
			return;
		}
		const mergedItemsSchemas = [];
		for (let i = 0; i < maxArrayItemsLength; i++) {
			const indexItemSchemas = [];
			for (const schema of schemas) {
				const itemSchema = getSchemaForItem(schema, i);
				if (itemSchema !== void 0) indexItemSchemas.push(itemSchema);
			}
			mergedItemsSchemas[i] = _mergeSchemas(indexItemSchemas, options);
		}
		mergedSchema[keyword] = mergedItemsSchemas;
	}
	function mergeAdditionalItems(keyword, values, mergedSchema, schemas, options) {
		let hasArrayItems = false;
		for (const schema of schemas) if (Array.isArray(schema.items)) {
			hasArrayItems = true;
			break;
		}
		if (!hasArrayItems) {
			mergedSchema[keyword] = _mergeSchemas(values, options);
			return;
		}
		const mergedAdditionalItemsSchemas = [];
		for (const schema of schemas) {
			let additionalItemsSchema = schema.additionalItems;
			if (additionalItemsSchema === void 0 && !Array.isArray(schema.items)) additionalItemsSchema = schema.items;
			if (additionalItemsSchema !== void 0) mergedAdditionalItemsSchemas.push(additionalItemsSchema);
		}
		mergedSchema[keyword] = _mergeSchemas(mergedAdditionalItemsSchemas, options);
	}
	function getSchemaForProperty(schema, propertyName) {
		const { properties, patternProperties, additionalProperties } = schema;
		if (properties?.[propertyName] !== void 0) return properties[propertyName];
		for (const pattern of Object.keys(patternProperties ?? {})) if (new RegExp(pattern).test(propertyName)) return patternProperties[pattern];
		return additionalProperties;
	}
	function mergeProperties(keyword, _values, mergedSchema, schemas, options) {
		const foundProperties = {};
		for (const currentSchema of schemas) {
			const properties = currentSchema.properties ?? {};
			for (const propertyName of Object.keys(properties)) {
				if (foundProperties[propertyName] !== void 0) continue;
				foundProperties[propertyName] = [properties[propertyName]];
				for (const anotherSchema of schemas) {
					if (currentSchema === anotherSchema) continue;
					const propertySchema = getSchemaForProperty(anotherSchema, propertyName);
					if (propertySchema !== void 0) foundProperties[propertyName].push(propertySchema);
				}
			}
		}
		const mergedProperties = {};
		for (const property of Object.keys(foundProperties)) mergedProperties[property] = _mergeSchemas(foundProperties[property], options);
		mergedSchema[keyword] = mergedProperties;
	}
	function mergeObjects(keyword, values, mergedSchema, _schemas, options) {
		const objectsProperties = {};
		for (const properties of values) for (const propertyName of Object.keys(properties)) {
			if (objectsProperties[propertyName] === void 0) objectsProperties[propertyName] = [];
			objectsProperties[propertyName].push(properties[propertyName]);
		}
		const mergedProperties = {};
		for (const propertyName of Object.keys(objectsProperties)) mergedProperties[propertyName] = _mergeSchemas(objectsProperties[propertyName], options);
		mergedSchema[keyword] = mergedProperties;
	}
	function mergeIfThenElseSchemas(_keyword, _values, mergedSchema, schemas, options) {
		for (let i = 0; i < schemas.length; i++) {
			const subSchema = {
				if: schemas[i].if,
				then: schemas[i].then,
				else: schemas[i].else
			};
			if (subSchema.if === void 0) continue;
			if (mergedSchema.if === void 0) {
				mergedSchema.if = subSchema.if;
				if (subSchema.then !== void 0) mergedSchema.then = subSchema.then;
				if (subSchema.else !== void 0) mergedSchema.else = subSchema.else;
				continue;
			}
			if (mergedSchema.then !== void 0) mergedSchema.then = _mergeSchemas([mergedSchema.then, subSchema], options);
			if (mergedSchema.else !== void 0) mergedSchema.else = _mergeSchemas([mergedSchema.else, subSchema], options);
		}
	}
	function mergeDependencies(keyword, values, mergedSchema) {
		const mergedDependencies = {};
		for (const dependencies of values) for (const propertyName of Object.keys(dependencies)) {
			if (mergedDependencies[propertyName] === void 0) mergedDependencies[propertyName] = [];
			const mergedPropertyDependencies = mergedDependencies[propertyName];
			for (const propertyDependency of dependencies[propertyName]) if (!mergedPropertyDependencies.includes(propertyDependency)) mergedPropertyDependencies.push(propertyDependency);
		}
		mergedSchema[keyword] = mergedDependencies;
	}
	function _mergeSchemas(schemas, options) {
		if (schemas.length === 0) return {};
		if (schemas.length === 1) return schemas[0];
		const mergedSchema = {};
		const keywords = {};
		let allSchemasAreTrue = true;
		for (const schema of schemas) {
			if (schema === false) return false;
			if (schema === true) continue;
			allSchemasAreTrue = false;
			for (const keyword of Object.keys(schema)) {
				if (keywords[keyword] === void 0) keywords[keyword] = [];
				keywords[keyword].push(schema[keyword]);
			}
		}
		if (allSchemasAreTrue) return true;
		for (const keyword of Object.keys(keywords)) {
			const keywordValues = keywords[keyword];
			(options.resolvers[keyword] ?? options.defaultResolver)(keyword, keywordValues, mergedSchema, schemas, options);
		}
		return mergedSchema;
	}
	function defaultResolver(keyword, values, mergedSchema, _schemas, options) {
		const onConflict = options.onConflict ?? "throw";
		if (values.length === 1 || onConflict === "first") {
			mergedSchema[keyword] = values[0];
			return;
		}
		let allValuesEqual = true;
		for (let i = 1; i < values.length; i++) if (!deepEqual(values[i], values[0])) {
			allValuesEqual = false;
			break;
		}
		if (allValuesEqual) {
			mergedSchema[keyword] = values[0];
			return;
		}
		if (onConflict === "throw") throw new errors.ResolverNotFoundError(keyword, values);
		if (onConflict === "skip") return;
		throw new errors.InvalidOnConflictOptionError(onConflict);
	}
	function mergeSchemas(schemas, options = {}) {
		if (options.defaultResolver === void 0) options.defaultResolver = defaultResolver;
		options.resolvers = {
			...keywordsResolvers,
			...options.resolvers
		};
		return _mergeSchemas(schemas, options);
	}
	module.exports = {
		mergeSchemas,
		keywordsResolvers,
		defaultResolver,
		...errors
	};
}));

// node_modules/fast-json-stringify/lib/validator.js
var require_validator = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const Ajv = require_ajv();
	const { _ } = Ajv;
	const fastUri = require_fast_uri();
	const ajvFormats = require_dist$1();
	const clone = require_rfdc()({ proto: true });
	function escapeRefForAjv(ref) {
		const hashIndex = ref.indexOf("#");
		if (hashIndex === -1) return ref;
		return ref.slice(0, hashIndex) + ref.slice(hashIndex).replace(/%/g, "%25");
	}
	function hasLiteralRefTarget(ref, schemaId, refResolver) {
		const hashIndex = ref.indexOf("#");
		if (hashIndex === -1) return false;
		const targetSchemaId = ref.slice(0, hashIndex) || schemaId;
		return refResolver.getSchema(targetSchemaId, ref.slice(hashIndex)) !== null;
	}
	const SCHEMA_MAP_KEYWORDS = /* @__PURE__ */ new Set([
		"properties",
		"patternProperties",
		"definitions",
		"$defs",
		"dependentSchemas",
		"dependencies"
	]);
	var Validator = class Validator {
		constructor(ajvOptions, inlineValidators) {
			const codeOptions = inlineValidators ? { code: {
				...ajvOptions?.code,
				source: true,
				esm: false
			} } : {};
			this.ajv = new Ajv({
				...ajvOptions,
				...codeOptions,
				strictSchema: ajvOptions?.strictSchema ?? false,
				validateSchema: false,
				allowUnionTypes: true,
				uriResolver: fastUri
			});
			ajvFormats(this.ajv);
			this.ajv.addKeyword({
				keyword: "fjs_type",
				type: "object",
				errors: false,
				code(context) {
					const { data } = context;
					context.fail(_`!${data} || typeof ${data}.toJSON !== "function"`);
				}
			});
			this._ajvSchemas = {};
			this._ajvOptions = ajvOptions || {};
		}
		addSchema(schema, schemaName, refResolver) {
			let schemaKey = schema.$id || schemaName;
			if (schema.$id !== void 0 && schema.$id[0] === "#") schemaKey = schemaName + schema.$id;
			if (this.ajv.refs[schemaKey] === void 0 && this.ajv.schemas[schemaKey] === void 0) {
				const ajvSchema = clone(schema);
				const shouldEscapeRef = refResolver && ((ref) => hasLiteralRefTarget(ref, schemaName, refResolver));
				this.convertSchemaToAjvFormat(ajvSchema, shouldEscapeRef);
				this.ajv.addSchema(ajvSchema, schemaKey);
				this._ajvSchemas[schemaKey] = ajvSchema;
			}
		}
		compileSchemas(schemaRefs) {
			for (const schemaRef of schemaRefs) this.ajv.getSchema(schemaRef);
		}
		validate(schemaRef, data) {
			return this.ajv.validate(schemaRef, data);
		}
		getSchemaValidator(schemaRef) {
			const validate = this.ajv.getSchema(schemaRef);
			if (validate === void 0) throw new Error(`no schema with key or ref "${schemaRef}"`);
			return validate;
		}
		convertSchemaToAjvFormat(schema, shouldEscapeRef) {
			if (schema === null) return;
			if (typeof schema.$ref === "string" && (shouldEscapeRef === void 0 || shouldEscapeRef(schema.$ref))) schema.$ref = escapeRefForAjv(schema.$ref);
			if (schema.type === "string") {
				schema.fjs_type = "string";
				schema.type = ["string", "object"];
			} else if (Array.isArray(schema.type) && schema.type.includes("string") && !schema.type.includes("object")) {
				schema.fjs_type = "string";
				schema.type.push("object");
			}
			for (const property in schema) {
				if (typeof schema[property] !== "object") continue;
				if (property === "propertyNames") continue;
				if (SCHEMA_MAP_KEYWORDS.has(property)) for (const key in schema[property]) this.convertSchemaToAjvFormat(schema[property][key], shouldEscapeRef);
				else this.convertSchemaToAjvFormat(schema[property], shouldEscapeRef);
			}
		}
		getState() {
			return {
				ajvOptions: this._ajvOptions,
				ajvSchemas: this._ajvSchemas
			};
		}
		static restoreFromState(state) {
			const validator = new Validator(state.ajvOptions);
			for (const [id, ajvSchema] of Object.entries(state.ajvSchemas)) validator.ajv.addSchema(ajvSchema, id);
			return validator;
		}
	};
	module.exports = Validator;
	module.exports.escapeRefForAjv = escapeRefForAjv;
}));

// node_modules/fast-json-stringify/lib/projection.js
var require_projection = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const PRIMITIVES = /* @__PURE__ */ new Set([
		"string",
		"number",
		"integer",
		"boolean"
	]);
	function nullableMultiType(schema) {
		const t = schema.type;
		if (!Array.isArray(t) || t.length !== 2 || !t.includes("null")) return null;
		const base = t[0] === "null" ? t[1] : t[0];
		if (base !== "string" && base !== "number" && base !== "boolean") return null;
		if (base === "string" && schema.format === "unsafe") return null;
		return base;
	}
	function hasDispatchKeyword(s) {
		return s.const !== void 0 || s.allOf !== void 0 || s.anyOf !== void 0 || s.oneOf !== void 0 || s.if !== void 0;
	}
	const MAX_PROPERTIES = 127;
	const POINTER = Symbol("pointer");
	const NULLABLE_ANY_OF = Symbol("nullableAnyOf");
	const MAX_REF_NODES = 1e3;
	function resolveProjectable(location, refs, state, depth) {
		const schema = location.schema;
		if (typeof schema !== "object" || schema === null || depth > 32) return null;
		if (!schema.$ref) return resolveNode(location, refs, state, depth);
		for (const key in schema) if (!refs.ignoredSiblings.has(key)) return null;
		location = refs.resolve(location);
		const target = location.getSchemaRef();
		if (state.open.has(target)) return null;
		state.open.add(target);
		const node = resolveNode(location, refs, state, depth);
		state.open.delete(target);
		return node;
	}
	function resolveNullableAnyOf(location, node) {
		const schema = location.schema;
		if (!Array.isArray(schema.anyOf) || schema.anyOf.length !== 2) return null;
		if (Object.keys(schema).some((key) => key !== "anyOf" && key !== "default")) return null;
		const anyOf = location.getPropertyLocation("anyOf");
		const branches = [anyOf.getPropertyLocation(0), anyOf.getPropertyLocation(1)];
		for (const { schema: branch } of branches) {
			if (typeof branch !== "object" || branch === null || branch.$ref !== void 0 || hasDispatchKeyword(branch)) return null;
			if (branch.type === "string" && branch.format === "unsafe") return null;
			if (schema.default !== void 0 && branch.default !== void 0) return null;
		}
		const types = branches.map((branch) => branch.schema.type);
		if (!types.includes("null") || !types.some((type) => PRIMITIVES.has(type))) return null;
		node[NULLABLE_ANY_OF] = branches;
		return node;
	}
	function resolveNode(location, refs, state, depth) {
		const schema = location.schema;
		if (state.open.size !== 0 && ++state.refNodes > MAX_REF_NODES) return null;
		const node = {
			...schema,
			[POINTER]: refs.pointer(location)
		};
		if (schema.anyOf !== void 0) return resolveNullableAnyOf(location, node);
		if (hasDispatchKeyword(schema)) return null;
		if (Array.isArray(schema.type)) return nullableMultiType(schema) !== null ? node : null;
		if (schema.type === "object") {
			if (schema.additionalProperties !== void 0 && schema.additionalProperties !== false || schema.patternProperties !== void 0 || schema.dependencies !== void 0 || typeof schema.properties !== "object" || schema.properties === null) return null;
			const keys = Object.keys(schema.properties);
			if (keys.length === 0 || keys.length > MAX_PROPERTIES) return null;
			const ordered = orderedKeys(schema);
			const objectOrder = Object.keys(Object.fromEntries(ordered.map((key) => [key, null])));
			if (ordered.some((key, i) => key !== objectOrder[i])) return null;
			const propertiesLocation = location.getPropertyLocation("properties");
			node.properties = Object.create(null);
			for (const key of keys) {
				const property = resolveProjectable(propertiesLocation.getPropertyLocation(key), refs, state, depth + 1);
				if (property === null) return null;
				node.properties[key] = property;
			}
			return node;
		}
		if (schema.type === "array") {
			if (!refs.projectArrays || schema.items === void 0 || Array.isArray(schema.items) || schema.additionalItems !== void 0) return null;
			node.items = resolveProjectable(location.getPropertyLocation("items"), refs, state, depth + 1);
			return node.items !== null ? node : null;
		}
		if (!PRIMITIVES.has(schema.type)) return null;
		return schema.type !== "string" || schema.format !== "unsafe" ? node : null;
	}
	function primitiveExpr(schema, src, pointerIdx) {
		const base = nullableMultiType(schema);
		if (base !== null) {
			const err = `typeMismatch(${pointerIdx})`;
			const single = primitiveExpr({
				...schema,
				type: base,
				nullable: false
			}, src, pointerIdx);
			if (base === "string") return `(${src} == null ? null : (typeof ${src} === 'string' || ${src} instanceof Date || ${src} instanceof RegExp || (typeof ${src} === 'object' && typeof ${src}.toString === 'function' && ${src}.toString !== Object.prototype.toString)) ? ${single} : ${err})`;
			if (base === "number") return `(${src} == null ? null : typeof ${src} === 'number' ? ${single} : ${err})`;
			return `(${src} == null ? null : typeof ${src} === 'boolean' ? ${src} : ${err})`;
		}
		if (schema.nullable === true) return `(${src} == null ? null : ${primitiveExpr({
			...schema,
			nullable: false
		}, src, pointerIdx)})`;
		switch (schema.type) {
			case "string":
				if (schema.format === "date-time") return `asDateTimeValue(${src})`;
				if (schema.format === "date") return `asDateValue(${src})`;
				if (schema.format === "time") return `asTimeValue(${src})`;
				return `asStringValue(${src})`;
			case "number": return `asNumberValue(${src})`;
			case "integer": return `asIntegerValue(${src})`;
			case "boolean": return `(${src} ? true : false)`;
		}
	}
	const MIN_COPY_LENGTH = 8;
	function readyItem(items) {
		if (items.type !== "number" || items.nullable === true) return null;
		return (v) => `(typeof ${v} === 'number' && ${v} - ${v} === 0)`;
	}
	function orderedKeys(schema) {
		const required = schema.required || [];
		return Object.keys(schema.properties).sort((a, b) => {
			const ra = required.includes(a);
			return ra === required.includes(b) ? 0 : ra ? -1 : 1;
		});
	}
	var Emitter = class {
		constructor(validate) {
			this.validate = validate;
			this.uid = 0;
			this.pointers = [];
			this.keys = [];
		}
		id(prefix) {
			return `${prefix}_${this.uid++}`;
		}
		pointerIndex(pointer) {
			let i = this.pointers.indexOf(pointer);
			if (i === -1) {
				i = this.pointers.length;
				this.pointers.push(pointer);
			}
			return i;
		}
		keyIndex(key) {
			let i = this.keys.indexOf(key);
			if (i === -1) {
				i = this.keys.length;
				this.keys.push(key);
			}
			return i;
		}
		projectObject(schema, src, out, indent) {
			const props = schema.properties;
			const requiredList = schema.required || [];
			const required = new Set(requiredList);
			const keys = orderedKeys(schema);
			const o = this.id("o");
			const result = this.id("r");
			out.push(`${indent}const ${o} = (${src} !== null && typeof ${src} === 'object' && typeof ${src}.toJSON === 'function') ? ${src}.toJSON() : ${src}`);
			out.push(`${indent}let ${result}`);
			out.push(`${indent}if (${o} == null) {`);
			out.push(`${indent}  ${result} = ${schema.nullable === true ? "null" : "{}"}`);
			out.push(`${indent}} else {`);
			for (const k of requiredList) if (props[k] === void 0) out.push(`${indent}  if (${o}[${JSON.stringify(k)}] === undefined) requiredMissing(${this.keyIndex(k)})`);
			const entries = [];
			for (const k of keys) {
				const p = props[k];
				const ks = JSON.stringify(k);
				const v = this.id("v");
				const value = this.id("p");
				const missing = p.default !== void 0 ? JSON.stringify(p.default) : required.has(k) ? `requiredMissing(${this.keyIndex(k)})` : "undefined";
				out.push(`${indent}  const ${v} = ${o}[${ks}]`);
				if (p.type === "object" || p.type === "array") {
					out.push(`${indent}  let ${value}`);
					out.push(`${indent}  if (${v} === undefined) {`);
					out.push(`${indent}    ${value} = ${missing}`);
					out.push(`${indent}  } else {`);
					out.push(`${indent}    ${value} = ${this.valueExpr(p, v, out, indent + "    ")}`);
					out.push(`${indent}  }`);
				} else out.push(`${indent}  const ${value} = ${v} === undefined ? ${missing} : ${this.valueExpr(p, v, out, indent + "  ")}`);
				entries.push(k === "__proto__" ? `[${ks}]: ${value}` : `${ks}: ${value}`);
			}
			out.push(`${indent}  ${result} = { ${entries.join(", ")} }`);
			out.push(`${indent}}`);
			return result;
		}
		valueExpr(schema, src, out, indent) {
			if (schema.type === "object") return this.projectObject(schema, src, out, indent);
			if (schema.type === "array") return this.projectArray(schema, src, out, indent);
			const pointerIdx = this.pointerIndex(schema[POINTER]);
			const branches = schema[NULLABLE_ANY_OF];
			if (branches === void 0) return primitiveExpr(schema, src, pointerIdx);
			const [first, second] = branches.map((branch) => {
				const value = branch.schema.type === "null" ? "null" : primitiveExpr(branch.schema, src, pointerIdx);
				return `${this.validate(branch, src)} ? ${value}`;
			});
			return `(${first} : ${second} : typeMismatch(${pointerIdx}))`;
		}
		projectArray(schema, src, out, indent) {
			const items = schema.items;
			const n = this.id("n");
			const i = this.id("i");
			const result = this.id("r");
			out.push(`${indent}let ${result}`);
			out.push(`${indent}if (${src} == null) {`);
			out.push(`${indent}  ${result} = ${schema.nullable === true ? "null" : "[]"}`);
			out.push(`${indent}} else {`);
			out.push(`${indent}  if (!Array.isArray(${src})) typeMismatch(${this.pointerIndex(schema[POINTER])})`);
			const isReady = readyItem(items);
			if (isReady !== null) {
				const c = this.id("c");
				const v = this.id("v");
				const pointerIdx = this.pointerIndex(items[POINTER]);
				out.push(`${indent}  const ${n} = ${src}.length`);
				out.push(`${indent}  const ${c} = (${n} >= ${MIN_COPY_LENGTH} && ${src}.constructor === Array) ? ${src}.slice() : ${src}`);
				out.push(`${indent}  if (${c} !== ${src} && ${isReady(`${c}[0]`)}) {`);
				out.push(`${indent}    ${result} = ${c}`);
				out.push(`${indent}    for (let ${i} = 1; ${i} < ${n}; ${i}++) {`);
				out.push(`${indent}      const ${v} = ${c}[${i}]`);
				out.push(`${indent}      if (!(${isReady(v)})) ${c}[${i}] = ${primitiveExpr(items, v, pointerIdx)}`);
				out.push(`${indent}    }`);
				out.push(`${indent}  } else {`);
				out.push(`${indent}    ${result} = new Array(${n})`);
				out.push(`${indent}    for (let ${i} = 0; ${i} < ${n}; ${i}++) {`);
				out.push(`${indent}      ${result}[${i}] = ${primitiveExpr(items, `${c}[${i}]`, pointerIdx)}`);
				out.push(`${indent}    }`);
				out.push(`${indent}  }`);
				out.push(`${indent}}`);
				return result;
			}
			out.push(`${indent}  const ${n} = ${src}.length`);
			out.push(`${indent}  ${result} = new Array(${n})`);
			out.push(`${indent}  for (let ${i} = 0; ${i} < ${n}; ${i}++) {`);
			if (items.type === "object" || items.type === "array" || items[NULLABLE_ANY_OF] !== void 0) {
				const el = this.id("el");
				out.push(`${indent}    const ${el} = ${src}[${i}]`);
				out.push(`${indent}    ${result}[${i}] = ${this.valueExpr(items, el, out, indent + "    ")}`);
			} else out.push(`${indent}    ${result}[${i}] = ${primitiveExpr(items, `${src}[${i}]`, this.pointerIndex(items[POINTER]))}`);
			out.push(`${indent}  }`);
			out.push(`${indent}}`);
			return result;
		}
	};
	function countValues(schema, count = {
		values: 0,
		strings: 0
	}) {
		if (schema.type === "object") for (const key of Object.keys(schema.properties)) countValues(schema.properties[key], count);
		else if (schema.type === "array") countValues(schema.items, count);
		else {
			count.values++;
			if (schema.type === "string" || nullableMultiType(schema) === "string") count.strings++;
		}
		return count;
	}
	function isStringHeavy(schema) {
		const { values, strings } = countValues(schema);
		return strings * 2 >= values;
	}
	function stringArrayLiteral(strings) {
		let source = "[";
		for (let i = 0; i < strings.length; i++) {
			if (i !== 0) source += ",";
			source += JSON.stringify(strings[i]);
		}
		return source + "]";
	}
	function buildProjection(location, refs, onlyStringHeavy = false) {
		const schema = resolveProjectable(location, refs, {
			open: /* @__PURE__ */ new Set(),
			refNodes: 0
		}, 0);
		if (schema === null) return null;
		if (schema.type !== "object" && schema.type !== "array") return null;
		if (onlyStringHeavy && !isStringHeavy(schema)) return null;
		const em = new Emitter(refs.validate);
		const body = [];
		const rootExpr = em.valueExpr(schema, "input", body, "      ");
		return `
    ${projectionHelpers}
    const POINTERS = ${stringArrayLiteral(em.pointers)}
    const KEYS = ${stringArrayLiteral(em.keys)}
    function typeMismatch (i) {
      throw new TypeError("The value of '" + POINTERS[i] + "' does not match schema definition.")
    }
    function requiredMissing (i) {
      throw new Error('"' + KEYS[i] + '" is required!')
    }
    let hasBigInt = false
    const asIntegerValue = (v) => {
      if (Number.isInteger(v)) return v
      if (typeof v !== 'bigint') return Number(serializer.asInteger(v))
      if (v >= MIN_SAFE_BIGINT && v <= MAX_SAFE_BIGINT) return Number(v)
      hasBigInt = true
      return v
    }
    function main (input) {
${body.join("\n")}
      if (hasBigInt || Array.prototype.toJSON !== undefined || Object.prototype.toJSON !== undefined) {
        hasBigInt = false
        return stringifyProjectedFallback(${rootExpr})
      }
      try {
        return JSON.stringify(${rootExpr})
      } catch {
        return stringifyProjectedFallback(${rootExpr})
      }
    }
    return main
  `;
	}
	const projectionHelpers = `
  // Preserve the codegen's exact output when a custom toString() returns
  // something other than a string. Only these values need the fallback walker.
  class SerializedValue {
    constructor (json) { this.json = json }
    toJSON () { throw new TypeError('Serialized value requires the projection fallback') }
  }
  const asStringValue = (v) => {
    if (typeof v === 'string') return v
    if (v == null) return ''
    if (v instanceof Date) return serializer.asDateTimeValue(v)
    if (v instanceof RegExp) return v.source
    const str = v.toString()
    return typeof str === 'string' ? str : new SerializedValue(serializer.asString(str))
  }
  const asDateTimeValue = (v) => {
    if (v == null) return ''
    if (v instanceof Date) return serializer.asDateTimeValue(v)
    if (typeof v === 'string') return v
    throw new Error('The value "' + v + '" cannot be converted to a date-time.')
  }
  // serializer.asDate/asTime return JSON text: for a string input that text is
  // already escaped, so the string itself is projected and is escaped
  // once, by JSON.stringify.
  const asDateValue = (v) => typeof v === 'string' ? v : serializer.asDate(v).slice(1, -1)
  const asTimeValue = (v) => typeof v === 'string' ? v : serializer.asTime(v).slice(1, -1)
  const asNumberValue = (v) => {
    const num = typeof v === 'number' ? v : v == null ? 0 : Number(v)
    if (num !== num) throw new Error('The value "' + v + '" cannot be converted to a number.')
    return (num === Infinity || num === -Infinity) ? null : num
  }
  const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER)
  const MIN_SAFE_BIGINT = -MAX_SAFE_BIGINT
  // Writes values that cannot be handed directly to JSON.stringify.
  const stringifyProjectedFallback = (v) => {
    if (typeof v === 'bigint') return v.toString()
    if (v === null || typeof v !== 'object') return JSON.stringify(v)
    if (v instanceof SerializedValue) return v.json
    let json = ''
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        json += (i === 0 ? '[' : ',') + stringifyProjectedFallback(v[i])
      }
      return json === '' ? '[]' : json + ']'
    }
    for (const key of Object.keys(v)) {
      const value = v[key]
      if (value !== undefined) {
        json += (json === '' ? '{' : ',') + JSON.stringify(key) + ':' + stringifyProjectedFallback(value)
      }
    }
    return json === '' ? '{}' : json + '}'
  }
`;
	module.exports = { buildProjection };
}));

// node_modules/fast-json-stringify/lib/location.js
var require_location = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var Location = class Location {
		constructor(schema, schemaId, jsonPointer = "#") {
			this.schema = schema;
			this.schemaId = schemaId;
			this.jsonPointer = jsonPointer;
		}
		getPropertyLocation(propertyName) {
			const name = String(propertyName);
			const segment = /[~/]/.test(name) ? name.replace(/~/g, "~0").replace(/\//g, "~1") : name;
			return new Location(this.schema[propertyName], this.schemaId, this.jsonPointer + "/" + segment);
		}
		getSchemaRef() {
			return this.schemaId + this.jsonPointer;
		}
	};
	module.exports = Location;
}));

// node_modules/fast-json-stringify/lib/schema-validator.js
var require_schema_validator = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	module.exports = validate10;
	module.exports.default = validate10;
	const schema11 = {
		"$schema": "http://json-schema.org/draft-07/schema#",
		"$id": "http://json-schema.org/draft-07/schema#",
		"title": "Core schema meta-schema",
		"definitions": {
			"schemaArray": {
				"type": "array",
				"minItems": 1,
				"items": { "$ref": "#" }
			},
			"nonNegativeInteger": {
				"type": "integer",
				"minimum": 0
			},
			"nonNegativeIntegerDefault0": { "allOf": [{ "$ref": "#/definitions/nonNegativeInteger" }, { "default": 0 }] },
			"simpleTypes": { "enum": [
				"array",
				"boolean",
				"integer",
				"null",
				"number",
				"object",
				"string"
			] },
			"stringArray": {
				"type": "array",
				"items": { "type": "string" },
				"uniqueItems": true,
				"default": []
			}
		},
		"type": ["object", "boolean"],
		"properties": {
			"$id": {
				"type": "string",
				"format": "uri-reference"
			},
			"$schema": {
				"type": "string",
				"format": "uri"
			},
			"$ref": {
				"type": "string",
				"format": "uri-reference"
			},
			"$comment": { "type": "string" },
			"title": { "type": "string" },
			"description": { "type": "string" },
			"default": true,
			"readOnly": {
				"type": "boolean",
				"default": false
			},
			"examples": {
				"type": "array",
				"items": true
			},
			"multipleOf": {
				"type": "number",
				"exclusiveMinimum": 0
			},
			"maximum": { "type": "number" },
			"exclusiveMaximum": { "type": "number" },
			"minimum": { "type": "number" },
			"exclusiveMinimum": { "type": "number" },
			"maxLength": { "$ref": "#/definitions/nonNegativeInteger" },
			"minLength": { "$ref": "#/definitions/nonNegativeIntegerDefault0" },
			"pattern": {
				"type": "string",
				"format": "regex"
			},
			"additionalItems": { "$ref": "#" },
			"items": {
				"anyOf": [{ "$ref": "#" }, { "$ref": "#/definitions/schemaArray" }],
				"default": true
			},
			"maxItems": { "$ref": "#/definitions/nonNegativeInteger" },
			"minItems": { "$ref": "#/definitions/nonNegativeIntegerDefault0" },
			"uniqueItems": {
				"type": "boolean",
				"default": false
			},
			"contains": { "$ref": "#" },
			"maxProperties": { "$ref": "#/definitions/nonNegativeInteger" },
			"minProperties": { "$ref": "#/definitions/nonNegativeIntegerDefault0" },
			"required": { "$ref": "#/definitions/stringArray" },
			"additionalProperties": { "$ref": "#" },
			"definitions": {
				"type": "object",
				"additionalProperties": { "$ref": "#" },
				"default": {}
			},
			"properties": {
				"type": "object",
				"additionalProperties": { "$ref": "#" },
				"default": {}
			},
			"patternProperties": {
				"type": "object",
				"additionalProperties": { "$ref": "#" },
				"propertyNames": { "format": "regex" },
				"default": {}
			},
			"dependencies": {
				"type": "object",
				"additionalProperties": { "anyOf": [{ "$ref": "#" }, { "$ref": "#/definitions/stringArray" }] }
			},
			"propertyNames": { "$ref": "#" },
			"const": true,
			"enum": {
				"type": "array",
				"items": true,
				"minItems": 1,
				"uniqueItems": true
			},
			"type": { "anyOf": [{ "$ref": "#/definitions/simpleTypes" }, {
				"type": "array",
				"items": { "$ref": "#/definitions/simpleTypes" },
				"minItems": 1,
				"uniqueItems": true
			}] },
			"format": { "type": "string" },
			"contentMediaType": { "type": "string" },
			"contentEncoding": { "type": "string" },
			"if": { "$ref": "#" },
			"then": { "$ref": "#" },
			"else": { "$ref": "#" },
			"allOf": { "$ref": "#/definitions/schemaArray" },
			"anyOf": { "$ref": "#/definitions/schemaArray" },
			"oneOf": { "$ref": "#/definitions/schemaArray" },
			"not": { "$ref": "#" }
		},
		"default": true
	};
	const schema20 = { "enum": [
		"array",
		"boolean",
		"integer",
		"null",
		"number",
		"object",
		"string"
	] };
	const formats0 = /^(?:[a-z][a-z0-9+\-.]*:)?(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'"()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
	const formats2 = require_formats().fullFormats.uri;
	const formats6 = require_formats().fullFormats.regex;
	function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
		let vErrors = null;
		if (!(typeof data == "number" && !(data % 1) && !isNaN(data) && isFinite(data))) {
			validate11.errors = [{
				instancePath,
				schemaPath: "#/definitions/nonNegativeInteger/type",
				keyword: "type",
				params: { type: "integer" },
				message: "must be integer"
			}];
			return false;
		}
		if (typeof data == "number" && isFinite(data)) {
			if (data < 0 || isNaN(data)) {
				validate11.errors = [{
					instancePath,
					schemaPath: "#/definitions/nonNegativeInteger/minimum",
					keyword: "minimum",
					params: {
						comparison: ">=",
						limit: 0
					},
					message: "must be >= 0"
				}];
				return false;
			}
		}
		validate11.errors = vErrors;
		return true;
	}
	const root1 = { validate: validate10 };
	function validate13(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
		let vErrors = null;
		let errors = 0;
		if (errors === 0) {
			if (Array.isArray(data)) {
				if (data.length < 1) {
					validate13.errors = [{
						instancePath,
						schemaPath: "#/minItems",
						keyword: "minItems",
						params: { limit: 1 },
						message: "must NOT have fewer than 1 items"
					}];
					return false;
				} else {
					const len0 = data.length;
					for (let i0 = 0; i0 < len0; i0++) {
						const _errs1 = errors;
						if (!root1.validate(data[i0], {
							instancePath: instancePath + "/" + i0,
							parentData: data,
							parentDataProperty: i0,
							rootData
						})) {
							vErrors = vErrors === null ? root1.validate.errors : vErrors.concat(root1.validate.errors);
							errors = vErrors.length;
						}
						if (!(_errs1 === errors)) break;
					}
				}
			} else {
				validate13.errors = [{
					instancePath,
					schemaPath: "#/type",
					keyword: "type",
					params: { type: "array" },
					message: "must be array"
				}];
				return false;
			}
		}
		validate13.errors = vErrors;
		return errors === 0;
	}
	const func0 = require_equal().default;
	function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
		let vErrors = null;
		let errors = 0;
		if (!(data && typeof data == "object" && !Array.isArray(data)) && typeof data !== "boolean") {
			validate10.errors = [{
				instancePath,
				schemaPath: "#/type",
				keyword: "type",
				params: { type: schema11.type },
				message: "must be object,boolean"
			}];
			return false;
		}
		if (errors === 0) {
			if (data && typeof data == "object" && !Array.isArray(data)) {
				if (data.$id !== void 0) {
					let data0 = data.$id;
					const _errs1 = errors;
					if (errors === _errs1) {
						if (errors === _errs1) {
							if (typeof data0 === "string") {
								if (!formats0.test(data0)) {
									validate10.errors = [{
										instancePath: instancePath + "/$id",
										schemaPath: "#/properties/%24id/format",
										keyword: "format",
										params: { format: "uri-reference" },
										message: "must match format \"uri-reference\""
									}];
									return false;
								}
							} else {
								validate10.errors = [{
									instancePath: instancePath + "/$id",
									schemaPath: "#/properties/%24id/type",
									keyword: "type",
									params: { type: "string" },
									message: "must be string"
								}];
								return false;
							}
						}
					}
					var valid0 = _errs1 === errors;
				} else var valid0 = true;
				if (valid0) {
					if (data.$schema !== void 0) {
						let data1 = data.$schema;
						const _errs3 = errors;
						if (errors === _errs3) {
							if (errors === _errs3) {
								if (typeof data1 === "string") {
									if (!formats2(data1)) {
										validate10.errors = [{
											instancePath: instancePath + "/$schema",
											schemaPath: "#/properties/%24schema/format",
											keyword: "format",
											params: { format: "uri" },
											message: "must match format \"uri\""
										}];
										return false;
									}
								} else {
									validate10.errors = [{
										instancePath: instancePath + "/$schema",
										schemaPath: "#/properties/%24schema/type",
										keyword: "type",
										params: { type: "string" },
										message: "must be string"
									}];
									return false;
								}
							}
						}
						var valid0 = _errs3 === errors;
					} else var valid0 = true;
					if (valid0) {
						if (data.$ref !== void 0) {
							let data2 = data.$ref;
							const _errs5 = errors;
							if (errors === _errs5) {
								if (errors === _errs5) {
									if (typeof data2 === "string") {
										if (!formats0.test(data2)) {
											validate10.errors = [{
												instancePath: instancePath + "/$ref",
												schemaPath: "#/properties/%24ref/format",
												keyword: "format",
												params: { format: "uri-reference" },
												message: "must match format \"uri-reference\""
											}];
											return false;
										}
									} else {
										validate10.errors = [{
											instancePath: instancePath + "/$ref",
											schemaPath: "#/properties/%24ref/type",
											keyword: "type",
											params: { type: "string" },
											message: "must be string"
										}];
										return false;
									}
								}
							}
							var valid0 = _errs5 === errors;
						} else var valid0 = true;
						if (valid0) {
							if (data.$comment !== void 0) {
								const _errs7 = errors;
								if (typeof data.$comment !== "string") {
									validate10.errors = [{
										instancePath: instancePath + "/$comment",
										schemaPath: "#/properties/%24comment/type",
										keyword: "type",
										params: { type: "string" },
										message: "must be string"
									}];
									return false;
								}
								var valid0 = _errs7 === errors;
							} else var valid0 = true;
							if (valid0) {
								if (data.title !== void 0) {
									const _errs9 = errors;
									if (typeof data.title !== "string") {
										validate10.errors = [{
											instancePath: instancePath + "/title",
											schemaPath: "#/properties/title/type",
											keyword: "type",
											params: { type: "string" },
											message: "must be string"
										}];
										return false;
									}
									var valid0 = _errs9 === errors;
								} else var valid0 = true;
								if (valid0) {
									if (data.description !== void 0) {
										const _errs11 = errors;
										if (typeof data.description !== "string") {
											validate10.errors = [{
												instancePath: instancePath + "/description",
												schemaPath: "#/properties/description/type",
												keyword: "type",
												params: { type: "string" },
												message: "must be string"
											}];
											return false;
										}
										var valid0 = _errs11 === errors;
									} else var valid0 = true;
									if (valid0) {
										if (data.readOnly !== void 0) {
											const _errs13 = errors;
											if (typeof data.readOnly !== "boolean") {
												validate10.errors = [{
													instancePath: instancePath + "/readOnly",
													schemaPath: "#/properties/readOnly/type",
													keyword: "type",
													params: { type: "boolean" },
													message: "must be boolean"
												}];
												return false;
											}
											var valid0 = _errs13 === errors;
										} else var valid0 = true;
										if (valid0) {
											if (data.examples !== void 0) {
												const _errs15 = errors;
												if (errors === _errs15) {
													if (!Array.isArray(data.examples)) {
														validate10.errors = [{
															instancePath: instancePath + "/examples",
															schemaPath: "#/properties/examples/type",
															keyword: "type",
															params: { type: "array" },
															message: "must be array"
														}];
														return false;
													}
												}
												var valid0 = _errs15 === errors;
											} else var valid0 = true;
											if (valid0) {
												if (data.multipleOf !== void 0) {
													let data8 = data.multipleOf;
													const _errs17 = errors;
													if (errors === _errs17) {
														if (typeof data8 == "number" && isFinite(data8)) {
															if (data8 <= 0 || isNaN(data8)) {
																validate10.errors = [{
																	instancePath: instancePath + "/multipleOf",
																	schemaPath: "#/properties/multipleOf/exclusiveMinimum",
																	keyword: "exclusiveMinimum",
																	params: {
																		comparison: ">",
																		limit: 0
																	},
																	message: "must be > 0"
																}];
																return false;
															}
														} else {
															validate10.errors = [{
																instancePath: instancePath + "/multipleOf",
																schemaPath: "#/properties/multipleOf/type",
																keyword: "type",
																params: { type: "number" },
																message: "must be number"
															}];
															return false;
														}
													}
													var valid0 = _errs17 === errors;
												} else var valid0 = true;
												if (valid0) {
													if (data.maximum !== void 0) {
														let data9 = data.maximum;
														const _errs19 = errors;
														if (!(typeof data9 == "number" && isFinite(data9))) {
															validate10.errors = [{
																instancePath: instancePath + "/maximum",
																schemaPath: "#/properties/maximum/type",
																keyword: "type",
																params: { type: "number" },
																message: "must be number"
															}];
															return false;
														}
														var valid0 = _errs19 === errors;
													} else var valid0 = true;
													if (valid0) {
														if (data.exclusiveMaximum !== void 0) {
															let data10 = data.exclusiveMaximum;
															const _errs21 = errors;
															if (!(typeof data10 == "number" && isFinite(data10))) {
																validate10.errors = [{
																	instancePath: instancePath + "/exclusiveMaximum",
																	schemaPath: "#/properties/exclusiveMaximum/type",
																	keyword: "type",
																	params: { type: "number" },
																	message: "must be number"
																}];
																return false;
															}
															var valid0 = _errs21 === errors;
														} else var valid0 = true;
														if (valid0) {
															if (data.minimum !== void 0) {
																let data11 = data.minimum;
																const _errs23 = errors;
																if (!(typeof data11 == "number" && isFinite(data11))) {
																	validate10.errors = [{
																		instancePath: instancePath + "/minimum",
																		schemaPath: "#/properties/minimum/type",
																		keyword: "type",
																		params: { type: "number" },
																		message: "must be number"
																	}];
																	return false;
																}
																var valid0 = _errs23 === errors;
															} else var valid0 = true;
															if (valid0) {
																if (data.exclusiveMinimum !== void 0) {
																	let data12 = data.exclusiveMinimum;
																	const _errs25 = errors;
																	if (!(typeof data12 == "number" && isFinite(data12))) {
																		validate10.errors = [{
																			instancePath: instancePath + "/exclusiveMinimum",
																			schemaPath: "#/properties/exclusiveMinimum/type",
																			keyword: "type",
																			params: { type: "number" },
																			message: "must be number"
																		}];
																		return false;
																	}
																	var valid0 = _errs25 === errors;
																} else var valid0 = true;
																if (valid0) {
																	if (data.maxLength !== void 0) {
																		let data13 = data.maxLength;
																		const _errs27 = errors;
																		const _errs28 = errors;
																		if (!(typeof data13 == "number" && !(data13 % 1) && !isNaN(data13) && isFinite(data13))) {
																			validate10.errors = [{
																				instancePath: instancePath + "/maxLength",
																				schemaPath: "#/definitions/nonNegativeInteger/type",
																				keyword: "type",
																				params: { type: "integer" },
																				message: "must be integer"
																			}];
																			return false;
																		}
																		if (errors === _errs28) {
																			if (typeof data13 == "number" && isFinite(data13)) {
																				if (data13 < 0 || isNaN(data13)) {
																					validate10.errors = [{
																						instancePath: instancePath + "/maxLength",
																						schemaPath: "#/definitions/nonNegativeInteger/minimum",
																						keyword: "minimum",
																						params: {
																							comparison: ">=",
																							limit: 0
																						},
																						message: "must be >= 0"
																					}];
																					return false;
																				}
																			}
																		}
																		var valid0 = _errs27 === errors;
																	} else var valid0 = true;
																	if (valid0) {
																		if (data.minLength !== void 0) {
																			const _errs30 = errors;
																			if (!validate11(data.minLength, {
																				instancePath: instancePath + "/minLength",
																				parentData: data,
																				parentDataProperty: "minLength",
																				rootData
																			})) {
																				vErrors = vErrors === null ? validate11.errors : vErrors.concat(validate11.errors);
																				errors = vErrors.length;
																			}
																			var valid0 = _errs30 === errors;
																		} else var valid0 = true;
																		if (valid0) {
																			if (data.pattern !== void 0) {
																				let data15 = data.pattern;
																				const _errs31 = errors;
																				if (errors === _errs31) {
																					if (errors === _errs31) {
																						if (typeof data15 === "string") {
																							if (!formats6(data15)) {
																								validate10.errors = [{
																									instancePath: instancePath + "/pattern",
																									schemaPath: "#/properties/pattern/format",
																									keyword: "format",
																									params: { format: "regex" },
																									message: "must match format \"regex\""
																								}];
																								return false;
																							}
																						} else {
																							validate10.errors = [{
																								instancePath: instancePath + "/pattern",
																								schemaPath: "#/properties/pattern/type",
																								keyword: "type",
																								params: { type: "string" },
																								message: "must be string"
																							}];
																							return false;
																						}
																					}
																				}
																				var valid0 = _errs31 === errors;
																			} else var valid0 = true;
																			if (valid0) {
																				if (data.additionalItems !== void 0) {
																					const _errs33 = errors;
																					if (!validate10(data.additionalItems, {
																						instancePath: instancePath + "/additionalItems",
																						parentData: data,
																						parentDataProperty: "additionalItems",
																						rootData
																					})) {
																						vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																						errors = vErrors.length;
																					}
																					var valid0 = _errs33 === errors;
																				} else var valid0 = true;
																				if (valid0) {
																					if (data.items !== void 0) {
																						let data17 = data.items;
																						const _errs34 = errors;
																						const _errs35 = errors;
																						let valid2 = false;
																						const _errs36 = errors;
																						if (!validate10(data17, {
																							instancePath: instancePath + "/items",
																							parentData: data,
																							parentDataProperty: "items",
																							rootData
																						})) {
																							vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																							errors = vErrors.length;
																						}
																						var _valid0 = _errs36 === errors;
																						valid2 = valid2 || _valid0;
																						if (!valid2) {
																							const _errs37 = errors;
																							if (!validate13(data17, {
																								instancePath: instancePath + "/items",
																								parentData: data,
																								parentDataProperty: "items",
																								rootData
																							})) {
																								vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
																								errors = vErrors.length;
																							}
																							var _valid0 = _errs37 === errors;
																							valid2 = valid2 || _valid0;
																						}
																						if (!valid2) {
																							const err0 = {
																								instancePath: instancePath + "/items",
																								schemaPath: "#/properties/items/anyOf",
																								keyword: "anyOf",
																								params: {},
																								message: "must match a schema in anyOf"
																							};
																							if (vErrors === null) vErrors = [err0];
																							else vErrors.push(err0);
																							errors++;
																							validate10.errors = vErrors;
																							return false;
																						} else {
																							errors = _errs35;
																							if (vErrors !== null) {
																								if (_errs35) vErrors.length = _errs35;
																								else vErrors = null;
																							}
																						}
																						var valid0 = _errs34 === errors;
																					} else var valid0 = true;
																					if (valid0) {
																						if (data.maxItems !== void 0) {
																							let data18 = data.maxItems;
																							const _errs38 = errors;
																							const _errs39 = errors;
																							if (!(typeof data18 == "number" && !(data18 % 1) && !isNaN(data18) && isFinite(data18))) {
																								validate10.errors = [{
																									instancePath: instancePath + "/maxItems",
																									schemaPath: "#/definitions/nonNegativeInteger/type",
																									keyword: "type",
																									params: { type: "integer" },
																									message: "must be integer"
																								}];
																								return false;
																							}
																							if (errors === _errs39) {
																								if (typeof data18 == "number" && isFinite(data18)) {
																									if (data18 < 0 || isNaN(data18)) {
																										validate10.errors = [{
																											instancePath: instancePath + "/maxItems",
																											schemaPath: "#/definitions/nonNegativeInteger/minimum",
																											keyword: "minimum",
																											params: {
																												comparison: ">=",
																												limit: 0
																											},
																											message: "must be >= 0"
																										}];
																										return false;
																									}
																								}
																							}
																							var valid0 = _errs38 === errors;
																						} else var valid0 = true;
																						if (valid0) {
																							if (data.minItems !== void 0) {
																								const _errs41 = errors;
																								if (!validate11(data.minItems, {
																									instancePath: instancePath + "/minItems",
																									parentData: data,
																									parentDataProperty: "minItems",
																									rootData
																								})) {
																									vErrors = vErrors === null ? validate11.errors : vErrors.concat(validate11.errors);
																									errors = vErrors.length;
																								}
																								var valid0 = _errs41 === errors;
																							} else var valid0 = true;
																							if (valid0) {
																								if (data.uniqueItems !== void 0) {
																									const _errs42 = errors;
																									if (typeof data.uniqueItems !== "boolean") {
																										validate10.errors = [{
																											instancePath: instancePath + "/uniqueItems",
																											schemaPath: "#/properties/uniqueItems/type",
																											keyword: "type",
																											params: { type: "boolean" },
																											message: "must be boolean"
																										}];
																										return false;
																									}
																									var valid0 = _errs42 === errors;
																								} else var valid0 = true;
																								if (valid0) {
																									if (data.contains !== void 0) {
																										const _errs44 = errors;
																										if (!validate10(data.contains, {
																											instancePath: instancePath + "/contains",
																											parentData: data,
																											parentDataProperty: "contains",
																											rootData
																										})) {
																											vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																											errors = vErrors.length;
																										}
																										var valid0 = _errs44 === errors;
																									} else var valid0 = true;
																									if (valid0) {
																										if (data.maxProperties !== void 0) {
																											let data22 = data.maxProperties;
																											const _errs45 = errors;
																											const _errs46 = errors;
																											if (!(typeof data22 == "number" && !(data22 % 1) && !isNaN(data22) && isFinite(data22))) {
																												validate10.errors = [{
																													instancePath: instancePath + "/maxProperties",
																													schemaPath: "#/definitions/nonNegativeInteger/type",
																													keyword: "type",
																													params: { type: "integer" },
																													message: "must be integer"
																												}];
																												return false;
																											}
																											if (errors === _errs46) {
																												if (typeof data22 == "number" && isFinite(data22)) {
																													if (data22 < 0 || isNaN(data22)) {
																														validate10.errors = [{
																															instancePath: instancePath + "/maxProperties",
																															schemaPath: "#/definitions/nonNegativeInteger/minimum",
																															keyword: "minimum",
																															params: {
																																comparison: ">=",
																																limit: 0
																															},
																															message: "must be >= 0"
																														}];
																														return false;
																													}
																												}
																											}
																											var valid0 = _errs45 === errors;
																										} else var valid0 = true;
																										if (valid0) {
																											if (data.minProperties !== void 0) {
																												const _errs48 = errors;
																												if (!validate11(data.minProperties, {
																													instancePath: instancePath + "/minProperties",
																													parentData: data,
																													parentDataProperty: "minProperties",
																													rootData
																												})) {
																													vErrors = vErrors === null ? validate11.errors : vErrors.concat(validate11.errors);
																													errors = vErrors.length;
																												}
																												var valid0 = _errs48 === errors;
																											} else var valid0 = true;
																											if (valid0) {
																												if (data.required !== void 0) {
																													let data24 = data.required;
																													const _errs49 = errors;
																													if (errors === errors) {
																														if (Array.isArray(data24)) {
																															var valid6 = true;
																															const len0 = data24.length;
																															for (let i0 = 0; i0 < len0; i0++) {
																																const _errs52 = errors;
																																if (typeof data24[i0] !== "string") {
																																	validate10.errors = [{
																																		instancePath: instancePath + "/required/" + i0,
																																		schemaPath: "#/definitions/stringArray/items/type",
																																		keyword: "type",
																																		params: { type: "string" },
																																		message: "must be string"
																																	}];
																																	return false;
																																}
																																var valid6 = _errs52 === errors;
																																if (!valid6) break;
																															}
																															if (valid6) {
																																let i1 = data24.length;
																																let j0;
																																if (i1 > 1) {
																																	const indices0 = {};
																																	for (; i1--;) {
																																		let item0 = data24[i1];
																																		if (typeof item0 !== "string") continue;
																																		if (typeof indices0[item0] == "number") {
																																			j0 = indices0[item0];
																																			validate10.errors = [{
																																				instancePath: instancePath + "/required",
																																				schemaPath: "#/definitions/stringArray/uniqueItems",
																																				keyword: "uniqueItems",
																																				params: {
																																					i: i1,
																																					j: j0
																																				},
																																				message: "must NOT have duplicate items (items ## " + j0 + " and " + i1 + " are identical)"
																																			}];
																																			return false;
																																		}
																																		indices0[item0] = i1;
																																	}
																																}
																															}
																														} else {
																															validate10.errors = [{
																																instancePath: instancePath + "/required",
																																schemaPath: "#/definitions/stringArray/type",
																																keyword: "type",
																																params: { type: "array" },
																																message: "must be array"
																															}];
																															return false;
																														}
																													}
																													var valid0 = _errs49 === errors;
																												} else var valid0 = true;
																												if (valid0) {
																													if (data.additionalProperties !== void 0) {
																														const _errs54 = errors;
																														if (!validate10(data.additionalProperties, {
																															instancePath: instancePath + "/additionalProperties",
																															parentData: data,
																															parentDataProperty: "additionalProperties",
																															rootData
																														})) {
																															vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																															errors = vErrors.length;
																														}
																														var valid0 = _errs54 === errors;
																													} else var valid0 = true;
																													if (valid0) {
																														if (data.definitions !== void 0) {
																															let data27 = data.definitions;
																															const _errs55 = errors;
																															if (errors === _errs55) {
																																if (data27 && typeof data27 == "object" && !Array.isArray(data27)) for (const key0 in data27) {
																																	const _errs58 = errors;
																																	if (!validate10(data27[key0], {
																																		instancePath: instancePath + "/definitions/" + key0.replace(/~/g, "~0").replace(/\//g, "~1"),
																																		parentData: data27,
																																		parentDataProperty: key0,
																																		rootData
																																	})) {
																																		vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																		errors = vErrors.length;
																																	}
																																	if (!(_errs58 === errors)) break;
																																}
																																else {
																																	validate10.errors = [{
																																		instancePath: instancePath + "/definitions",
																																		schemaPath: "#/properties/definitions/type",
																																		keyword: "type",
																																		params: { type: "object" },
																																		message: "must be object"
																																	}];
																																	return false;
																																}
																															}
																															var valid0 = _errs55 === errors;
																														} else var valid0 = true;
																														if (valid0) {
																															if (data.properties !== void 0) {
																																let data29 = data.properties;
																																const _errs59 = errors;
																																if (errors === _errs59) {
																																	if (data29 && typeof data29 == "object" && !Array.isArray(data29)) for (const key1 in data29) {
																																		const _errs62 = errors;
																																		if (!validate10(data29[key1], {
																																			instancePath: instancePath + "/properties/" + key1.replace(/~/g, "~0").replace(/\//g, "~1"),
																																			parentData: data29,
																																			parentDataProperty: key1,
																																			rootData
																																		})) {
																																			vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																			errors = vErrors.length;
																																		}
																																		if (!(_errs62 === errors)) break;
																																	}
																																	else {
																																		validate10.errors = [{
																																			instancePath: instancePath + "/properties",
																																			schemaPath: "#/properties/properties/type",
																																			keyword: "type",
																																			params: { type: "object" },
																																			message: "must be object"
																																		}];
																																		return false;
																																	}
																																}
																																var valid0 = _errs59 === errors;
																															} else var valid0 = true;
																															if (valid0) {
																																if (data.patternProperties !== void 0) {
																																	let data31 = data.patternProperties;
																																	const _errs63 = errors;
																																	if (errors === _errs63) {
																																		if (data31 && typeof data31 == "object" && !Array.isArray(data31)) {
																																			for (const key2 in data31) {
																																				const _errs65 = errors;
																																				if (errors === _errs65) {
																																					if (typeof key2 === "string") {
																																						if (!formats6(key2)) {
																																							const err1 = {
																																								instancePath: instancePath + "/patternProperties",
																																								schemaPath: "#/properties/patternProperties/propertyNames/format",
																																								keyword: "format",
																																								params: { format: "regex" },
																																								message: "must match format \"regex\"",
																																								propertyName: key2
																																							};
																																							if (vErrors === null) vErrors = [err1];
																																							else vErrors.push(err1);
																																							errors++;
																																						}
																																					}
																																				}
																																				var valid10 = _errs65 === errors;
																																				if (!valid10) {
																																					const err2 = {
																																						instancePath: instancePath + "/patternProperties",
																																						schemaPath: "#/properties/patternProperties/propertyNames",
																																						keyword: "propertyNames",
																																						params: { propertyName: key2 },
																																						message: "property name must be valid"
																																					};
																																					if (vErrors === null) vErrors = [err2];
																																					else vErrors.push(err2);
																																					errors++;
																																					validate10.errors = vErrors;
																																					return false;
																																				}
																																			}
																																			if (valid10) for (const key3 in data31) {
																																				const _errs67 = errors;
																																				if (!validate10(data31[key3], {
																																					instancePath: instancePath + "/patternProperties/" + key3.replace(/~/g, "~0").replace(/\//g, "~1"),
																																					parentData: data31,
																																					parentDataProperty: key3,
																																					rootData
																																				})) {
																																					vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																					errors = vErrors.length;
																																				}
																																				if (!(_errs67 === errors)) break;
																																			}
																																		} else {
																																			validate10.errors = [{
																																				instancePath: instancePath + "/patternProperties",
																																				schemaPath: "#/properties/patternProperties/type",
																																				keyword: "type",
																																				params: { type: "object" },
																																				message: "must be object"
																																			}];
																																			return false;
																																		}
																																	}
																																	var valid0 = _errs63 === errors;
																																} else var valid0 = true;
																																if (valid0) {
																																	if (data.dependencies !== void 0) {
																																		let data33 = data.dependencies;
																																		const _errs68 = errors;
																																		if (errors === _errs68) {
																																			if (data33 && typeof data33 == "object" && !Array.isArray(data33)) for (const key4 in data33) {
																																				let data34 = data33[key4];
																																				const _errs71 = errors;
																																				const _errs72 = errors;
																																				let valid13 = false;
																																				const _errs73 = errors;
																																				if (!validate10(data34, {
																																					instancePath: instancePath + "/dependencies/" + key4.replace(/~/g, "~0").replace(/\//g, "~1"),
																																					parentData: data33,
																																					parentDataProperty: key4,
																																					rootData
																																				})) {
																																					vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																					errors = vErrors.length;
																																				}
																																				var _valid1 = _errs73 === errors;
																																				valid13 = valid13 || _valid1;
																																				if (!valid13) {
																																					const _errs74 = errors;
																																					if (errors === errors) {
																																						if (Array.isArray(data34)) {
																																							var valid15 = true;
																																							const len1 = data34.length;
																																							for (let i2 = 0; i2 < len1; i2++) {
																																								const _errs77 = errors;
																																								if (typeof data34[i2] !== "string") {
																																									const err3 = {
																																										instancePath: instancePath + "/dependencies/" + key4.replace(/~/g, "~0").replace(/\//g, "~1") + "/" + i2,
																																										schemaPath: "#/definitions/stringArray/items/type",
																																										keyword: "type",
																																										params: { type: "string" },
																																										message: "must be string"
																																									};
																																									if (vErrors === null) vErrors = [err3];
																																									else vErrors.push(err3);
																																									errors++;
																																								}
																																								var valid15 = _errs77 === errors;
																																								if (!valid15) break;
																																							}
																																							if (valid15) {
																																								let i3 = data34.length;
																																								let j1;
																																								if (i3 > 1) {
																																									const indices1 = {};
																																									for (; i3--;) {
																																										let item1 = data34[i3];
																																										if (typeof item1 !== "string") continue;
																																										if (typeof indices1[item1] == "number") {
																																											j1 = indices1[item1];
																																											const err4 = {
																																												instancePath: instancePath + "/dependencies/" + key4.replace(/~/g, "~0").replace(/\//g, "~1"),
																																												schemaPath: "#/definitions/stringArray/uniqueItems",
																																												keyword: "uniqueItems",
																																												params: {
																																													i: i3,
																																													j: j1
																																												},
																																												message: "must NOT have duplicate items (items ## " + j1 + " and " + i3 + " are identical)"
																																											};
																																											if (vErrors === null) vErrors = [err4];
																																											else vErrors.push(err4);
																																											errors++;
																																											break;
																																										}
																																										indices1[item1] = i3;
																																									}
																																								}
																																							}
																																						} else {
																																							const err5 = {
																																								instancePath: instancePath + "/dependencies/" + key4.replace(/~/g, "~0").replace(/\//g, "~1"),
																																								schemaPath: "#/definitions/stringArray/type",
																																								keyword: "type",
																																								params: { type: "array" },
																																								message: "must be array"
																																							};
																																							if (vErrors === null) vErrors = [err5];
																																							else vErrors.push(err5);
																																							errors++;
																																						}
																																					}
																																					var _valid1 = _errs74 === errors;
																																					valid13 = valid13 || _valid1;
																																				}
																																				if (!valid13) {
																																					const err6 = {
																																						instancePath: instancePath + "/dependencies/" + key4.replace(/~/g, "~0").replace(/\//g, "~1"),
																																						schemaPath: "#/properties/dependencies/additionalProperties/anyOf",
																																						keyword: "anyOf",
																																						params: {},
																																						message: "must match a schema in anyOf"
																																					};
																																					if (vErrors === null) vErrors = [err6];
																																					else vErrors.push(err6);
																																					errors++;
																																					validate10.errors = vErrors;
																																					return false;
																																				} else {
																																					errors = _errs72;
																																					if (vErrors !== null) {
																																						if (_errs72) vErrors.length = _errs72;
																																						else vErrors = null;
																																					}
																																				}
																																				if (!(_errs71 === errors)) break;
																																			}
																																			else {
																																				validate10.errors = [{
																																					instancePath: instancePath + "/dependencies",
																																					schemaPath: "#/properties/dependencies/type",
																																					keyword: "type",
																																					params: { type: "object" },
																																					message: "must be object"
																																				}];
																																				return false;
																																			}
																																		}
																																		var valid0 = _errs68 === errors;
																																	} else var valid0 = true;
																																	if (valid0) {
																																		if (data.propertyNames !== void 0) {
																																			const _errs79 = errors;
																																			if (!validate10(data.propertyNames, {
																																				instancePath: instancePath + "/propertyNames",
																																				parentData: data,
																																				parentDataProperty: "propertyNames",
																																				rootData
																																			})) {
																																				vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																				errors = vErrors.length;
																																			}
																																			var valid0 = _errs79 === errors;
																																		} else var valid0 = true;
																																		if (valid0) {
																																			if (data.enum !== void 0) {
																																				let data37 = data.enum;
																																				const _errs80 = errors;
																																				if (errors === _errs80) {
																																					if (Array.isArray(data37)) {
																																						if (data37.length < 1) {
																																							validate10.errors = [{
																																								instancePath: instancePath + "/enum",
																																								schemaPath: "#/properties/enum/minItems",
																																								keyword: "minItems",
																																								params: { limit: 1 },
																																								message: "must NOT have fewer than 1 items"
																																							}];
																																							return false;
																																						} else {
																																							let i4 = data37.length;
																																							let j2;
																																							if (i4 > 1) {
																																								outer0: for (; i4--;) for (j2 = i4; j2--;) if (func0(data37[i4], data37[j2])) {
																																									validate10.errors = [{
																																										instancePath: instancePath + "/enum",
																																										schemaPath: "#/properties/enum/uniqueItems",
																																										keyword: "uniqueItems",
																																										params: {
																																											i: i4,
																																											j: j2
																																										},
																																										message: "must NOT have duplicate items (items ## " + j2 + " and " + i4 + " are identical)"
																																									}];
																																									return false;
																																								}
																																							}
																																						}
																																					} else {
																																						validate10.errors = [{
																																							instancePath: instancePath + "/enum",
																																							schemaPath: "#/properties/enum/type",
																																							keyword: "type",
																																							params: { type: "array" },
																																							message: "must be array"
																																						}];
																																						return false;
																																					}
																																				}
																																				var valid0 = _errs80 === errors;
																																			} else var valid0 = true;
																																			if (valid0) {
																																				if (data.type !== void 0) {
																																					let data38 = data.type;
																																					const _errs82 = errors;
																																					const _errs83 = errors;
																																					let valid18 = false;
																																					const _errs84 = errors;
																																					if (!(data38 === "array" || data38 === "boolean" || data38 === "integer" || data38 === "null" || data38 === "number" || data38 === "object" || data38 === "string")) {
																																						const err7 = {
																																							instancePath: instancePath + "/type",
																																							schemaPath: "#/definitions/simpleTypes/enum",
																																							keyword: "enum",
																																							params: { allowedValues: schema20.enum },
																																							message: "must be equal to one of the allowed values"
																																						};
																																						if (vErrors === null) vErrors = [err7];
																																						else vErrors.push(err7);
																																						errors++;
																																					}
																																					var _valid2 = _errs84 === errors;
																																					valid18 = valid18 || _valid2;
																																					if (!valid18) {
																																						const _errs86 = errors;
																																						if (errors === _errs86) {
																																							if (Array.isArray(data38)) {
																																								if (data38.length < 1) {
																																									const err8 = {
																																										instancePath: instancePath + "/type",
																																										schemaPath: "#/properties/type/anyOf/1/minItems",
																																										keyword: "minItems",
																																										params: { limit: 1 },
																																										message: "must NOT have fewer than 1 items"
																																									};
																																									if (vErrors === null) vErrors = [err8];
																																									else vErrors.push(err8);
																																									errors++;
																																								} else {
																																									var valid20 = true;
																																									const len2 = data38.length;
																																									for (let i5 = 0; i5 < len2; i5++) {
																																										let data39 = data38[i5];
																																										const _errs88 = errors;
																																										if (!(data39 === "array" || data39 === "boolean" || data39 === "integer" || data39 === "null" || data39 === "number" || data39 === "object" || data39 === "string")) {
																																											const err9 = {
																																												instancePath: instancePath + "/type/" + i5,
																																												schemaPath: "#/definitions/simpleTypes/enum",
																																												keyword: "enum",
																																												params: { allowedValues: schema20.enum },
																																												message: "must be equal to one of the allowed values"
																																											};
																																											if (vErrors === null) vErrors = [err9];
																																											else vErrors.push(err9);
																																											errors++;
																																										}
																																										var valid20 = _errs88 === errors;
																																										if (!valid20) break;
																																									}
																																									if (valid20) {
																																										let i6 = data38.length;
																																										let j3;
																																										if (i6 > 1) {
																																											outer1: for (; i6--;) for (j3 = i6; j3--;) if (func0(data38[i6], data38[j3])) {
																																												const err10 = {
																																													instancePath: instancePath + "/type",
																																													schemaPath: "#/properties/type/anyOf/1/uniqueItems",
																																													keyword: "uniqueItems",
																																													params: {
																																														i: i6,
																																														j: j3
																																													},
																																													message: "must NOT have duplicate items (items ## " + j3 + " and " + i6 + " are identical)"
																																												};
																																												if (vErrors === null) vErrors = [err10];
																																												else vErrors.push(err10);
																																												errors++;
																																												break outer1;
																																											}
																																										}
																																									}
																																								}
																																							} else {
																																								const err11 = {
																																									instancePath: instancePath + "/type",
																																									schemaPath: "#/properties/type/anyOf/1/type",
																																									keyword: "type",
																																									params: { type: "array" },
																																									message: "must be array"
																																								};
																																								if (vErrors === null) vErrors = [err11];
																																								else vErrors.push(err11);
																																								errors++;
																																							}
																																						}
																																						var _valid2 = _errs86 === errors;
																																						valid18 = valid18 || _valid2;
																																					}
																																					if (!valid18) {
																																						const err12 = {
																																							instancePath: instancePath + "/type",
																																							schemaPath: "#/properties/type/anyOf",
																																							keyword: "anyOf",
																																							params: {},
																																							message: "must match a schema in anyOf"
																																						};
																																						if (vErrors === null) vErrors = [err12];
																																						else vErrors.push(err12);
																																						errors++;
																																						validate10.errors = vErrors;
																																						return false;
																																					} else {
																																						errors = _errs83;
																																						if (vErrors !== null) {
																																							if (_errs83) vErrors.length = _errs83;
																																							else vErrors = null;
																																						}
																																					}
																																					var valid0 = _errs82 === errors;
																																				} else var valid0 = true;
																																				if (valid0) {
																																					if (data.format !== void 0) {
																																						const _errs90 = errors;
																																						if (typeof data.format !== "string") {
																																							validate10.errors = [{
																																								instancePath: instancePath + "/format",
																																								schemaPath: "#/properties/format/type",
																																								keyword: "type",
																																								params: { type: "string" },
																																								message: "must be string"
																																							}];
																																							return false;
																																						}
																																						var valid0 = _errs90 === errors;
																																					} else var valid0 = true;
																																					if (valid0) {
																																						if (data.contentMediaType !== void 0) {
																																							const _errs92 = errors;
																																							if (typeof data.contentMediaType !== "string") {
																																								validate10.errors = [{
																																									instancePath: instancePath + "/contentMediaType",
																																									schemaPath: "#/properties/contentMediaType/type",
																																									keyword: "type",
																																									params: { type: "string" },
																																									message: "must be string"
																																								}];
																																								return false;
																																							}
																																							var valid0 = _errs92 === errors;
																																						} else var valid0 = true;
																																						if (valid0) {
																																							if (data.contentEncoding !== void 0) {
																																								const _errs94 = errors;
																																								if (typeof data.contentEncoding !== "string") {
																																									validate10.errors = [{
																																										instancePath: instancePath + "/contentEncoding",
																																										schemaPath: "#/properties/contentEncoding/type",
																																										keyword: "type",
																																										params: { type: "string" },
																																										message: "must be string"
																																									}];
																																									return false;
																																								}
																																								var valid0 = _errs94 === errors;
																																							} else var valid0 = true;
																																							if (valid0) {
																																								if (data.if !== void 0) {
																																									const _errs96 = errors;
																																									if (!validate10(data.if, {
																																										instancePath: instancePath + "/if",
																																										parentData: data,
																																										parentDataProperty: "if",
																																										rootData
																																									})) {
																																										vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																										errors = vErrors.length;
																																									}
																																									var valid0 = _errs96 === errors;
																																								} else var valid0 = true;
																																								if (valid0) {
																																									if (data.then !== void 0) {
																																										const _errs97 = errors;
																																										if (!validate10(data.then, {
																																											instancePath: instancePath + "/then",
																																											parentData: data,
																																											parentDataProperty: "then",
																																											rootData
																																										})) {
																																											vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																											errors = vErrors.length;
																																										}
																																										var valid0 = _errs97 === errors;
																																									} else var valid0 = true;
																																									if (valid0) {
																																										if (data.else !== void 0) {
																																											const _errs98 = errors;
																																											if (!validate10(data.else, {
																																												instancePath: instancePath + "/else",
																																												parentData: data,
																																												parentDataProperty: "else",
																																												rootData
																																											})) {
																																												vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																												errors = vErrors.length;
																																											}
																																											var valid0 = _errs98 === errors;
																																										} else var valid0 = true;
																																										if (valid0) {
																																											if (data.allOf !== void 0) {
																																												const _errs99 = errors;
																																												if (!validate13(data.allOf, {
																																													instancePath: instancePath + "/allOf",
																																													parentData: data,
																																													parentDataProperty: "allOf",
																																													rootData
																																												})) {
																																													vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
																																													errors = vErrors.length;
																																												}
																																												var valid0 = _errs99 === errors;
																																											} else var valid0 = true;
																																											if (valid0) {
																																												if (data.anyOf !== void 0) {
																																													const _errs100 = errors;
																																													if (!validate13(data.anyOf, {
																																														instancePath: instancePath + "/anyOf",
																																														parentData: data,
																																														parentDataProperty: "anyOf",
																																														rootData
																																													})) {
																																														vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
																																														errors = vErrors.length;
																																													}
																																													var valid0 = _errs100 === errors;
																																												} else var valid0 = true;
																																												if (valid0) {
																																													if (data.oneOf !== void 0) {
																																														const _errs101 = errors;
																																														if (!validate13(data.oneOf, {
																																															instancePath: instancePath + "/oneOf",
																																															parentData: data,
																																															parentDataProperty: "oneOf",
																																															rootData
																																														})) {
																																															vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
																																															errors = vErrors.length;
																																														}
																																														var valid0 = _errs101 === errors;
																																													} else var valid0 = true;
																																													if (valid0) {
																																														if (data.not !== void 0) {
																																															const _errs102 = errors;
																																															if (!validate10(data.not, {
																																																instancePath: instancePath + "/not",
																																																parentData: data,
																																																parentDataProperty: "not",
																																																rootData
																																															})) {
																																																vErrors = vErrors === null ? validate10.errors : vErrors.concat(validate10.errors);
																																																errors = vErrors.length;
																																															}
																																															var valid0 = _errs102 === errors;
																																														} else var valid0 = true;
																																													}
																																												}
																																											}
																																										}
																																									}
																																								}
																																							}
																																						}
																																					}
																																				}
																																			}
																																		}
																																	}
																																}
																															}
																														}
																													}
																												}
																											}
																										}
																									}
																								}
																							}
																						}
																					}
																				}
																			}
																		}
																	}
																}
															}
														}
													}
												}
											}
										}
									}
								}
							}
						}
					}
				}
			}
		}
		validate10.errors = vErrors;
		return errors === 0;
	}
}));

// node_modules/fast-json-stringify/lib/merge-schemas.js
var require_merge_schemas = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { mergeSchemas: _mergeSchemas } = require_merge_json_schemas();
	function mergeSchemas(schemas) {
		return _mergeSchemas(schemas, { onConflict: "skip" });
	}
	module.exports = mergeSchemas;
}));

// node_modules/fast-json-stringify/lib/standalone.js
var require_standalone = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	function hoistEsmRequires(code) {
		const imports = [];
		let n = 0;
		return {
			imports,
			code: code.replace(/require\((["'])(ajv(?:-formats)?\/[^"']+)\1\)/g, (_match, _quote, spec) => {
				const local = `__ajvImport${n++}`;
				imports.push(`import ${local} from '${spec}.js'`);
				return local;
			})
		};
	}
	function buildStandaloneCode(contextFunc, context, serializer, validator) {
		const esm = context.options?.ajv?.code?.esm === true;
		let hoistedImports = "";
		const requireOrImport = (name, path) => esm ? `import ${name} from '${path}.js'\n` : `const ${name} = require('${path}')\n`;
		let ajvDependencyCode = "";
		if (context.validatorSchemasIds.size > 0) {
			if (context.options.inlineValidators) {
				const standaloneCode = require_standalone$1().default;
				const schemaRefs = Object.fromEntries([...context.validatorSchemaRefs].map((schemaRef) => [schemaRef, schemaRef]));
				let snippet = standaloneCode(validator.ajv, schemaRefs);
				if (esm) {
					const hoisted = hoistEsmRequires(snippet);
					snippet = hoisted.code;
					hoistedImports = hoisted.imports.join("\n");
				}
				ajvDependencyCode += `const validator = (() => {
        const validators = {}
        const exports = validators
        ${snippet}
        return {
          validate (schemaRef, data) {
            const validate = validators[schemaRef]
            return validate(data)
          },
          getSchemaValidator (schemaRef) {
            return validators[schemaRef]
          }
        }
      })()\n`;
			} else {
				ajvDependencyCode += requireOrImport("Validator", "fast-json-stringify/lib/validator");
				ajvDependencyCode += `const validatorState = ${JSON.stringify(validator.getState())}\n`;
				ajvDependencyCode += "const validator = Validator.restoreFromState(validatorState)\n";
			}
		} else ajvDependencyCode += "const validator = null\n";
		const { schema, ...serializerState } = serializer.getState();
		const exportStatement = esm ? `export default (${contextFunc.toString()})(validator, serializer)` : `module.exports = ${contextFunc.toString()}(validator, serializer)`;
		return `
  'use strict'
${hoistedImports === "" ? "" : `\n${hoistedImports}`}

  ${requireOrImport("Serializer", "fast-json-stringify/lib/serializer")}
  const serializerState = ${JSON.stringify(serializerState)}
  const serializer = Serializer.restoreFromState(serializerState)

  ${ajvDependencyCode}

  ${exportStatement}`;
	}
	module.exports = buildStandaloneCode;
	module.exports.dependencies = {
		Serializer: require_serializer(),
		Validator: require_validator()
	};
}));

// node_modules/fast-json-stringify/index.js
var require_fast_json_stringify = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { RefResolver } = require_json_schema_ref_resolver();
	const { MergeError } = require_merge_json_schemas();
	const Serializer = require_serializer();
	const Validator = require_validator();
	const { escapeRefForAjv } = Validator;
	const { buildProjection } = require_projection();
	const Location = require_location();
	const validate = require_schema_validator();
	const mergeSchemas = require_merge_schemas();
	const DEFAULT_MAX_DEPTH = 100;
	const NAMED_FRAGMENT_REF = /^#[a-z_][-\w._]*$/i;
	const nodeMajor = Number.parseInt(process.versions.node, 10);
	const PROJECTION_TIER = Number(require_v8().HAS_FAST_JSON_STRINGIFY) + Number(nodeMajor >= 22);
	const PRIMITIVE_FAST_PATH_MIN_LENGTH = [{
		integer: 3e5,
		number: 3e5,
		string: 128
	}, {
		integer: 512,
		number: 128,
		string: 8
	}][+(nodeMajor >= 22)];
	const STRING_ARRAY_FAST_PATH_MIN_LENGTH = PRIMITIVE_FAST_PATH_MIN_LENGTH.string;
	const INTEGER_ARRAY_FAST_PATH = {
		condition: "Number.isInteger(v)",
		minLength: PRIMITIVE_FAST_PATH_MIN_LENGTH.integer
	};
	const NUMBER_ARRAY_FAST_PATH = {
		condition: "typeof v === 'number' && v === v",
		minLength: PRIMITIVE_FAST_PATH_MIN_LENGTH.number
	};
	const singleSchemaKeywords = [
		"additionalItems",
		"additionalProperties",
		"contains",
		"else",
		"if",
		"not",
		"propertyNames",
		"then"
	];
	const arraySchemaKeywords = [
		"allOf",
		"anyOf",
		"oneOf"
	];
	const objectSchemaKeywords = [
		"definitions",
		"patternProperties",
		"properties"
	];
	const serializerFns = `
const {
  asString,
  asStringBody,
  asNumber,
  asBoolean,
  asDateTime,
  asDate,
  asTime,
  asUnsafeString,
  asPlainStringArray
} = serializer

const asInteger = serializer.asInteger.bind(serializer)

`;
	const validRoundingMethods = /* @__PURE__ */ new Set([
		"floor",
		"ceil",
		"round",
		"trunc"
	]);
	const validLargeArrayMechanisms = /* @__PURE__ */ new Set(["default", "json-stringify"]);
	const validObjectMechanisms = /* @__PURE__ */ new Set(["default", "native"]);
	const IGNORED_REF_SIBLING_KEYWORDS = /* @__PURE__ */ new Set([
		"$ref",
		"$comment",
		"title",
		"description",
		"examples",
		"deprecated",
		"readOnly",
		"writeOnly"
	]);
	let schemaIdCounter = 0;
	function getMaxDepth(options) {
		const maxDepth = options.maxDepth === void 0 ? DEFAULT_MAX_DEPTH : options.maxDepth;
		if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > DEFAULT_MAX_DEPTH) throw new Error(`Unsupported max schema depth ${maxDepth}. Expected an integer between 0 and ${DEFAULT_MAX_DEPTH}.`);
		return maxDepth;
	}
	function schemaDepthError(maxDepth, name) {
		const prefix = name ? `"${name}" ` : "";
		return /* @__PURE__ */ new Error(`${prefix}schema exceeds maximum depth of ${maxDepth}`);
	}
	function assertObjectDepth(schema, maxDepth, name) {
		if (typeof schema !== "object" || schema === null) return false;
		const values = [schema];
		const depths = [0];
		const path = [];
		let hasRef = false;
		while (values.length > 0) {
			const value = values.pop();
			const depth = depths.pop();
			if (depth > maxDepth * 2) throw schemaDepthError(maxDepth, name);
			path.length = depth;
			if (path.includes(value)) throw new Error("schema contains a circular object reference; use $ref instead");
			path.push(value);
			for (const key in value) {
				const child = value[key];
				if (key === "$ref" && typeof child === "string") hasRef = true;
				if (typeof child === "object" && child !== null) {
					values.push(child);
					depths.push(depth + 1);
				}
			}
		}
		return hasRef;
	}
	function assertSchemaDepth(schema, maxDepth, name) {
		const stack = [{
			schema,
			depth: 0
		}];
		while (stack.length > 0) {
			const entry = stack.pop();
			const currentSchema = entry.schema;
			if (entry.depth > maxDepth) throw schemaDepthError(maxDepth, name);
			if (typeof currentSchema !== "object" || currentSchema === null) continue;
			const nestedDepth = entry.depth + 1;
			for (const keyword of singleSchemaKeywords) if (typeof currentSchema[keyword] === "object" && currentSchema[keyword] !== null) stack.push({
				schema: currentSchema[keyword],
				depth: nestedDepth
			});
			for (const keyword of arraySchemaKeywords) {
				const schemas = currentSchema[keyword];
				if (Array.isArray(schemas)) for (const nestedSchema of schemas) stack.push({
					schema: nestedSchema,
					depth: nestedDepth
				});
			}
			const items = currentSchema.items;
			if (Array.isArray(items)) for (const nestedSchema of items) stack.push({
				schema: nestedSchema,
				depth: nestedDepth
			});
			else if (typeof items === "object" && items !== null) stack.push({
				schema: items,
				depth: nestedDepth
			});
			for (const keyword of objectSchemaKeywords) {
				const schemas = currentSchema[keyword];
				if (typeof schemas === "object" && schemas !== null) for (const key of Object.keys(schemas)) stack.push({
					schema: schemas[key],
					depth: nestedDepth
				});
			}
			const dependencies = currentSchema.dependencies;
			if (typeof dependencies === "object" && dependencies !== null) for (const key of Object.keys(dependencies)) {
				const dependency = dependencies[key];
				if (!Array.isArray(dependency)) stack.push({
					schema: dependency,
					depth: nestedDepth
				});
			}
		}
	}
	function isValidSchema(schema, name) {
		if (!validate(schema)) {
			if (name) name = `"${name}" `;
			else name = "";
			const first = validate.errors[0];
			const err = /* @__PURE__ */ new Error(`${name}schema is invalid: data${first.instancePath} ${first.message}`);
			err.errors = isValidSchema.errors;
			throw err;
		}
	}
	function resolveRef(context, location) {
		const seen = /* @__PURE__ */ new Set();
		const siblingLocations = [];
		let depth = 0;
		while (location.schema.$ref !== void 0) {
			const refSchema = location.schema;
			const ref = refSchema.$ref;
			const locationRef = location.getSchemaRef();
			if (seen.has(locationRef)) throw new Error(`Cannot resolve circular reference "${ref}"`);
			seen.add(locationRef);
			if (depth++ > context.maxDepth) throw schemaDepthError(context.maxDepth);
			let hashIndex = ref.indexOf("#");
			if (hashIndex === -1) hashIndex = ref.length;
			const schemaId = ref.slice(0, hashIndex) || location.schemaId;
			const jsonPointer = ref.slice(hashIndex) || "#";
			const schema = context.refResolver.getSchema(schemaId, jsonPointer);
			if (schema === null) throw new Error(`Cannot find reference "${ref}"`);
			const siblingSchema = {};
			for (const key in refSchema) if (!IGNORED_REF_SIBLING_KEYWORDS.has(key)) siblingSchema[key] = refSchema[key];
			if (Object.keys(siblingSchema).length !== 0) siblingLocations.unshift(new Location(cloneOriginSchema(context, siblingSchema, location.schemaId), location.schemaId, location.jsonPointer));
			location = new Location(schema, schemaId, jsonPointer);
		}
		if (siblingLocations.length === 0) return location;
		const mergedSchemaKey = location.getSchemaRef() + JSON.stringify(siblingLocations.map((l) => l.schema));
		let mergedSchemaId = context.mergedRefsIds.get(mergedSchemaKey);
		if (mergedSchemaId === void 0) {
			mergedSchemaId = `__fjs_merged_${schemaIdCounter++}`;
			try {
				mergeLocations(context, mergedSchemaId, [location, ...siblingLocations]);
			} catch (err) {
				if (!(err instanceof MergeError)) throw err;
				return location;
			}
			context.mergedRefsIds.set(mergedSchemaKey, mergedSchemaId);
		}
		return getMergedLocation(context, mergedSchemaId);
	}
	function getSchemaDependencies(refResolver, schemaId) {
		const dependencies = {};
		const processed = /* @__PURE__ */ new Set();
		const pending = [schemaId];
		while (pending.length > 0) {
			const currentSchemaId = pending.pop();
			if (processed.has(currentSchemaId)) continue;
			processed.add(currentSchemaId);
			for (const ref of refResolver.getSchemaRefs(currentSchemaId)) {
				const dependencySchemaId = ref.schemaId;
				if (dependencySchemaId === currentSchemaId || dependencies[dependencySchemaId] !== void 0) continue;
				dependencies[dependencySchemaId] = refResolver.getSchema(dependencySchemaId);
				pending.push(dependencySchemaId);
			}
		}
		return dependencies;
	}
	function getMergedLocation(context, mergedSchemaId) {
		const mergedSchema = context.refResolver.getSchema(mergedSchemaId, "#");
		return new Location(mergedSchema, mergedSchemaId, "#");
	}
	function getSchemaId(schema, rootSchemaId) {
		if (typeof schema.$id === "string" && schema.$id.charAt(0) !== "#") return schema.$id;
		return rootSchemaId;
	}
	const LINE_SEPARATORS = /[\u2028\u2029]/g;
	function asComment(schemaRef) {
		return JSON.stringify(schemaRef).replace(LINE_SEPARATORS, (c) => "\\u" + c.charCodeAt(0).toString(16));
	}
	function getSafeSchemaRef(context, location) {
		let schemaRef = location.getSchemaRef() || "";
		if (schemaRef.startsWith(context.rootSchemaId)) schemaRef = schemaRef.replace(context.rootSchemaId, "") || "#";
		return schemaRef;
	}
	function getValidatorSchemaRef(context, location) {
		return escapeRefForAjv(resolveValidatorSchemaRef(context, location));
	}
	function buildValidation(context, schemaRef, input) {
		let name = context.validatorFunctions.get(schemaRef);
		if (name === void 0) {
			name = `validate_${context.validatorFunctions.size}`;
			context.validatorFunctions.set(schemaRef, name);
		}
		return `(${name} || (${name} = validator.getSchemaValidator(${JSON.stringify(schemaRef)})))(${input})`;
	}
	function buildBranchValidation(context, location, input) {
		const schemaRef = getValidatorSchemaRef(context, location);
		context.validatorSchemaRefs.add(schemaRef);
		return buildValidation(context, schemaRef, input);
	}
	function resolveValidatorSchemaRef(context, location) {
		let schemaRef = location.getSchemaRef();
		const schema = location.schema;
		if (typeof schema.$ref !== "string" || Object.keys(schema).length !== 1) return schemaRef;
		const ref = schema.$ref;
		const hashIndex = ref.indexOf("#");
		const refSchemaId = hashIndex === -1 ? ref : ref.slice(0, hashIndex);
		const refJsonPointer = hashIndex === -1 ? "" : ref.slice(hashIndex);
		const isBareRef = refJsonPointer === "" || refJsonPointer === "#";
		const isNamedFragmentRef = NAMED_FRAGMENT_REF.test(refJsonPointer);
		const isJsonPointerRef = refJsonPointer.startsWith("#/");
		if ((isBareRef || isNamedFragmentRef || isJsonPointerRef) && refSchemaId && context.refResolver.hasSchema(refSchemaId)) {
			const refSchema = context.refResolver.getSchema(refSchemaId);
			const refSubSchema = isBareRef ? refSchema : context.refResolver.getSchema(refSchemaId, refJsonPointer);
			const hasRelativeSchemaId = typeof refSchema.$id === "string" && refSchema.$id.charAt(0) === "#";
			if (refSubSchema !== null && (!hasRelativeSchemaId || refSchema.$id === refJsonPointer)) schemaRef = refSchemaId + (isBareRef ? "#" : refJsonPointer);
		}
		return schemaRef;
	}
	function build(schema, options) {
		options = options || {};
		const maxDepth = getMaxDepth(options);
		let hasRef = assertObjectDepth(schema, maxDepth);
		assertSchemaDepth(schema, maxDepth);
		isValidSchema(schema);
		const context = {
			functions: [],
			functionsCounter: 0,
			functionsNamesBySchema: /* @__PURE__ */ new Map(),
			options,
			refResolver: new RefResolver(),
			rootSchemaId: schema.$id || `__fjs_root_${schemaIdCounter++}`,
			validatorSchemasIds: /* @__PURE__ */ new Set(),
			validatorSchemaRefs: /* @__PURE__ */ new Set(),
			validatorFunctions: /* @__PURE__ */ new Map(),
			mergedSchemasIds: /* @__PURE__ */ new Map(),
			mergedRefsIds: /* @__PURE__ */ new Map(),
			maxDepth,
			recursiveSchemas: /* @__PURE__ */ new Set(),
			recursivePaths: /* @__PURE__ */ new Set(),
			buildingSet: /* @__PURE__ */ new Set(),
			largeArraySize: 2e4,
			largeArrayMechanism: "default",
			objectMechanism: "default",
			uid: 0
		};
		const schemaId = getSchemaId(schema, context.rootSchemaId);
		if (!context.refResolver.hasSchema(schemaId)) context.refResolver.addSchema(schema, context.rootSchemaId);
		if (options.schema) for (const key in options.schema) {
			const schema = options.schema[key];
			const schemaId = getSchemaId(schema, key);
			if (!context.refResolver.hasSchema(schemaId)) {
				if (assertObjectDepth(schema, maxDepth, key)) hasRef = true;
				assertSchemaDepth(schema, maxDepth, key);
				isValidSchema(schema, key);
				context.refResolver.addSchema(schema, key);
			}
		}
		if (options.rounding) {
			if (!validRoundingMethods.has(options.rounding)) throw new Error(`Unsupported integer rounding method ${options.rounding}`);
		}
		if (options.largeArrayMechanism) {
			if (validLargeArrayMechanisms.has(options.largeArrayMechanism)) context.largeArrayMechanism = options.largeArrayMechanism;
			else throw new Error(`Unsupported large array mechanism ${options.largeArrayMechanism}`);
		}
		if (options.objectMechanism) {
			if (validObjectMechanisms.has(options.objectMechanism)) context.objectMechanism = options.objectMechanism;
			else throw new Error(`Unsupported object mechanism ${options.objectMechanism}`);
		}
		if (options.largeArraySize) {
			const largeArraySizeType = typeof options.largeArraySize;
			let parsedNumber;
			if (largeArraySizeType === "string" && Number.isFinite(parsedNumber = Number.parseInt(options.largeArraySize, 10))) context.largeArraySize = parsedNumber;
			else if (largeArraySizeType === "number" && Number.isInteger(options.largeArraySize)) context.largeArraySize = options.largeArraySize;
			else if (largeArraySizeType === "bigint") context.largeArraySize = Number(options.largeArraySize);
			else throw new Error(`Unsupported large array size. Expected integer-like, got ${typeof options.largeArraySize} with value ${options.largeArraySize}`);
		}
		const location = new Location(schema, context.rootSchemaId);
		if (hasRef) detectRecursiveSchemas(context, location);
		let code = null;
		let projection = null;
		const projectionTier = options.forceProjection === true ? 2 : options.forceProjection === "string-heavy" ? 1 : PROJECTION_TIER;
		if (context.objectMechanism === "native" && projectionTier !== 0) projection = buildProjection(location, {
			resolve: (location) => resolveRef(context, location),
			pointer: (location) => getSafeSchemaRef(context, location),
			validate: (location, input) => {
				context.validatorSchemasIds.add(location.schemaId);
				return buildBranchValidation(context, location, input);
			},
			projectArrays: context.largeArrayMechanism !== "json-stringify",
			ignoredSiblings: IGNORED_REF_SIBLING_KEYWORDS
		}, projectionTier === 1);
		if (projection === null) code = buildValue(context, location, "input");
		let contextFunctionCode = `
    ${serializerFns}
    const JSON_STR_BEGIN_OBJECT = '{'
    const JSON_STR_END_OBJECT = '}'
    const JSON_STR_BEGIN_ARRAY = '['
    const JSON_STR_END_ARRAY = ']'
    const JSON_STR_COMMA = ','
    const JSON_STR_COLONS = ':'
    const JSON_STR_QUOTE = '"'
    const JSON_STR_EMPTY_OBJECT = JSON_STR_BEGIN_OBJECT + JSON_STR_END_OBJECT
    const JSON_STR_EMPTY_ARRAY = JSON_STR_BEGIN_ARRAY + JSON_STR_END_ARRAY
    const JSON_STR_EMPTY_STRING = JSON_STR_QUOTE + JSON_STR_QUOTE
    const JSON_STR_NULL = 'null'
    ${[...context.validatorFunctions.values()].map((name) => `let ${name}`).join("\n    ")}
  `;
		if (projection !== null) contextFunctionCode += projection;
		else if (code === "json += anonymous0(input)") contextFunctionCode += `
    ${context.functions.join("\n")}
    const main = anonymous0
    return main
    `;
		else contextFunctionCode += `
    function main (input) {
      let json = ''
      ${code}
      return json
    }
    ${context.functions.join("\n")}
    return main
    `;
		const serializer = new Serializer(options);
		const validator = context.validatorSchemasIds.size > 0 || options.mode === "debug" ? new Validator(options.ajv, options.mode === "standalone" && options.inlineValidators) : null;
		if (validator !== null) {
			for (const schemaId of context.validatorSchemasIds) {
				const schema = context.refResolver.getSchema(schemaId);
				validator.addSchema(schema, schemaId, context.refResolver);
				const dependencies = getSchemaDependencies(context.refResolver, schemaId);
				for (const [schemaId, schema] of Object.entries(dependencies)) validator.addSchema(schema, schemaId, context.refResolver);
			}
			if (options.compileValidators) validator.compileSchemas(context.validatorSchemaRefs);
		}
		if (options.mode === "debug") return {
			validator,
			serializer,
			code: `validator\nserializer\n${contextFunctionCode}`,
			ajv: validator.ajv
		};
		const contextFunc = new Function("validator", "serializer", contextFunctionCode);
		if (options.mode === "standalone") return require_standalone()(contextFunc, context, serializer, validator);
		return contextFunc(validator, serializer);
	}
	const objectKeywords = [
		"properties",
		"required",
		"additionalProperties",
		"patternProperties",
		"maxProperties",
		"minProperties",
		"dependencies"
	];
	const arrayKeywords = [
		"items",
		"additionalItems",
		"maxItems",
		"minItems",
		"uniqueItems",
		"contains"
	];
	const stringKeywords = [
		"maxLength",
		"minLength",
		"pattern"
	];
	const numberKeywords = [
		"multipleOf",
		"maximum",
		"exclusiveMaximum",
		"minimum",
		"exclusiveMinimum"
	];
	function inferTypeByKeyword(schema) {
		for (const keyword of objectKeywords) if (keyword in schema) return "object";
		for (const keyword of arrayKeywords) if (keyword in schema) return "array";
		for (const keyword of stringKeywords) if (keyword in schema) return "string";
		for (const keyword of numberKeywords) if (keyword in schema) return "number";
		return schema.type;
	}
	const LITERAL_PATTERN = /^\^?[A-Za-z0-9_-]+$/;
	function buildPatternTest(pattern, keyVar) {
		if (LITERAL_PATTERN.test(pattern)) return pattern[0] === "^" ? `${keyVar}.startsWith(${JSON.stringify(pattern.slice(1))})` : `${keyVar}.includes(${JSON.stringify(pattern)})`;
		return `/${pattern.replace(/\\*\//g, "\\/")}/.test(${keyVar})`;
	}
	function buildExtraObjectPropertiesSerializer(context, location, addComma, objVar) {
		const schema = location.schema;
		const propertiesKeys = Object.keys(schema.properties || {});
		let code = `
    for (const key of Object.keys(${objVar})) {
      ${propertiesKeys.length > 0 ? `if (${propertiesKeys.map((k) => `key === ${JSON.stringify(k)}`).join(" || ")}) continue` : ""}
      const value = ${objVar}[key]
      if (
        value === undefined ||
        typeof value === 'function' ||
        typeof value === 'symbol'
      ) continue
  `;
		const patternPropertiesLocation = location.getPropertyLocation("patternProperties");
		const patternPropertiesSchema = patternPropertiesLocation.schema;
		if (patternPropertiesSchema !== void 0) for (const propertyKey in patternPropertiesSchema) {
			const propertyLocation = patternPropertiesLocation.getPropertyLocation(propertyKey);
			code += `
        if (${buildPatternTest(propertyKey, "key")}) {
          ${addComma}
          json += asString(key) + JSON_STR_COLONS
          ${buildValue(context, propertyLocation, "value")}
          continue
        }
      `;
		}
		const additionalPropertiesSchema = location.getPropertyLocation("additionalProperties").schema;
		if (additionalPropertiesSchema !== void 0 && additionalPropertiesSchema !== false) {
			const { quote, write, close } = STRING_WRITER;
			const addCommaAndKey = `
        ${addComma.replace("JSON_STR_COMMA", JSON.stringify("," + quote)).replace("JSON_STR_BEGIN_OBJECT", JSON.stringify("{" + quote))}
        json += ${write}(key)`;
			const colon = quote + ":";
			if (additionalPropertiesSchema === true) code += `
        ${addCommaAndKey}
        if (typeof value === 'string') {
          json += ${JSON.stringify(colon + quote)}
          json += ${write}(value)
          ${close}
        } else if (typeof value === 'number') {
          json += ${JSON.stringify(colon)}
          json += value - value === 0 ? '' + value : JSON_STR_NULL
        } else if (typeof value === 'boolean') {
          json += value ? ${JSON.stringify(colon + "true")} : ${JSON.stringify(colon + "false")}
        } else {
          json += ${JSON.stringify(colon)}
          json += JSON.stringify(value)
        }
      `;
			else {
				const propertyLocation = location.getPropertyLocation("additionalProperties");
				let resolvedLocation = propertyLocation;
				if (propertyLocation.schema.$ref) resolvedLocation = resolveRef(context, propertyLocation);
				code += isPlainStringSchema(resolvedLocation.schema) ? `
        ${addCommaAndKey}
        ${buildStringValue(resolvedLocation.schema, "value", (text) => JSON.stringify(colon + text))}
      ` : `
        ${addCommaAndKey}
        json += ${JSON.stringify(colon)}
        ${buildValue(context, propertyLocation, "value")}
      `;
			}
		}
		code += `
    }
  `;
		return code;
	}
	const STRING_WRITER = [{
		quote: "\"",
		write: "asStringBody",
		close: "json += '\"'"
	}, {
		quote: "",
		write: "asString",
		close: ""
	}][Number(require_v8().HAS_FAST_JSON_STRINGIFY)];
	const STRING_DATE_FORMATS = {
		"date-time": "asDateTime",
		date: "asDate",
		time: "asTime"
	};
	function isPlainStringSchema(schema) {
		return typeof schema === "object" && schema !== null && schema.type === "string" && schema.format !== "unsafe" && schema.const === void 0 && schema.allOf === void 0 && schema.anyOf === void 0 && schema.oneOf === void 0 && schema.if === void 0;
	}
	function buildStringValue(schema, input, prefix) {
		const dateSerializer = STRING_DATE_FORMATS[schema.format];
		const nullBranch = schema.nullable === true ? `else if (${input} === null) {
          json += ${prefix("null")}
        } ` : "";
		const otherValues = dateSerializer !== void 0 ? `json += ${dateSerializer}(${input})` : `if (${input} === null) {
            json += JSON_STR_EMPTY_STRING
          } else if (${input} instanceof Date) {
            json += asDateTime(${input})
          } else if (${input} instanceof RegExp) {
            json += asString(${input}.source)
          } else {
            json += asString(${input}.toString())
          }`;
		return `
        if (typeof ${input} === 'string') {
          json += ${prefix(STRING_WRITER.quote)}
          json += ${STRING_WRITER.write}(${input})
          ${STRING_WRITER.close}
        } ${nullBranch}else {
          json += ${prefix("")}
          ${otherValues}
        }
  `;
	}
	function buildInnerObject(context, location, objVar, isReturnForm) {
		const schema = location.schema;
		const propertiesLocation = location.getPropertyLocation("properties");
		const requiredProperties = schema.required || [];
		const propertiesKeys = Object.keys(schema.properties || {}).sort((key1, key2) => {
			const required1 = requiredProperties.includes(key1);
			return required1 === requiredProperties.includes(key2) ? 0 : required1 ? -1 : 1;
		});
		let code = "";
		for (const key of requiredProperties) if (!propertiesKeys.includes(key)) {
			const sanitizedKey = JSON.stringify(key);
			code += `if (${objVar}[${sanitizedKey}] === undefined) throw new Error('${sanitizedKey.replace(/'/g, "\\'")} is required!')\n`;
		}
		const localUid = context.uid++;
		let addComma = "";
		let emptyObjectGuard = null;
		if (propertiesKeys.length > 0 && requiredProperties.includes(propertiesKeys[0])) {
			for (let i = 0; i < propertiesKeys.length; i++) {
				const key = propertiesKeys[i];
				const propertyLocation = propertiesLocation.getPropertyLocation(key);
				let resolvedLocation = propertyLocation;
				if (propertyLocation.schema.$ref) resolvedLocation = resolveRef(context, propertyLocation);
				const sanitizedKey = JSON.stringify(key);
				const value = `value_${key.replace(/[^a-zA-Z0-9]/g, "_")}_${context.uid++}`;
				const defaultValue = resolvedLocation.schema.default;
				const isRequired = requiredProperties.includes(key);
				const keyPrefix = (i === 0 ? "{" : ",") + sanitizedKey + ":";
				code += isPlainStringSchema(resolvedLocation.schema) ? `
      const ${value} = ${objVar}[${sanitizedKey}]
      if (${value} !== undefined) {
        ${buildStringValue(resolvedLocation.schema, value, (text) => JSON.stringify(keyPrefix + text))}
      }` : `
      const ${value} = ${objVar}[${sanitizedKey}]
      if (${value} !== undefined) {
        json += ${JSON.stringify(keyPrefix)}
        ${buildValue(context, resolvedLocation, `${value}`)}
      }`;
				if (defaultValue !== void 0) code += ` else {
        json += ${JSON.stringify(keyPrefix + JSON.stringify(defaultValue))}
      }
      `;
				else if (isRequired) code += ` else {
        throw new Error('${sanitizedKey.replace(/'/g, "\\'")} is required!')
      }
      `;
				else code += "\n";
			}
			addComma = "json += JSON_STR_COMMA";
		} else {
			const needsRuntimeComma = propertiesKeys.length > 1 || schema.patternProperties || schema.additionalProperties !== void 0 && schema.additionalProperties !== false;
			if (needsRuntimeComma) {
				code += `let addComma_${localUid} = false\n`;
				addComma = `json += addComma_${localUid} ? JSON_STR_COMMA : ((addComma_${localUid} = true), JSON_STR_BEGIN_OBJECT)`;
				emptyObjectGuard = `if (!addComma_${localUid}) json += JSON_STR_BEGIN_OBJECT\n`;
			} else if (propertiesKeys.length === 0) code += "json += JSON_STR_BEGIN_OBJECT\n";
			for (const key of propertiesKeys) {
				let propertyLocation = propertiesLocation.getPropertyLocation(key);
				if (propertyLocation.schema.$ref) propertyLocation = resolveRef(context, propertyLocation);
				const sanitizedKey = JSON.stringify(key);
				const value = `value_${key.replace(/[^a-zA-Z0-9]/g, "_")}_${context.uid++}`;
				const defaultValue = propertyLocation.schema.default;
				const isRequired = requiredProperties.includes(key);
				const keyColon = sanitizedKey + ":";
				const prefixExpr = (text) => needsRuntimeComma ? `(addComma_${localUid} ? ${JSON.stringify("," + text)} : ((addComma_${localUid} = true), ${JSON.stringify("{" + text)}))` : JSON.stringify("{" + text);
				const addProperty = needsRuntimeComma ? `json += addComma_${localUid} ? ${JSON.stringify("," + keyColon)} : ((addComma_${localUid} = true), ${JSON.stringify("{" + keyColon)})` : `json += ${JSON.stringify("{" + keyColon)}`;
				code += isPlainStringSchema(propertyLocation.schema) ? `
          const ${value} = ${objVar}[${sanitizedKey}]
          if (${value} !== undefined) {
            ${buildStringValue(propertyLocation.schema, value, (text) => prefixExpr(keyColon + text))}
          }` : `
          const ${value} = ${objVar}[${sanitizedKey}]
          if (${value} !== undefined) {
            ${addProperty}
            ${buildValue(context, propertyLocation, `${value}`)}
          }`;
				if (defaultValue !== void 0) {
					const defaultValueLiteral = JSON.stringify(sanitizedKey + ":" + JSON.stringify(defaultValue));
					if (needsRuntimeComma) code += ` else {
            ${addComma}
            json += ${defaultValueLiteral}
          }
          `;
					else code += ` else {
            json += ${JSON.stringify("{" + sanitizedKey + ":" + JSON.stringify(defaultValue))}
          }
          `;
				} else if (isRequired) code += ` else {
            throw new Error('${sanitizedKey.replace(/'/g, "\\'")} is required!')
          }
          `;
				else if (!needsRuntimeComma) code += ` else {
            json += JSON_STR_BEGIN_OBJECT
          }
          `;
				else code += "\n";
			}
		}
		if (schema.patternProperties || schema.additionalProperties) code += buildExtraObjectPropertiesSerializer(context, location, addComma, objVar);
		if (emptyObjectGuard !== null) code += emptyObjectGuard;
		code += isReturnForm ? "\nreturn json + JSON_STR_END_OBJECT\n" : "\njson += JSON_STR_END_OBJECT\n";
		return code;
	}
	function mergeLocations(context, mergedSchemaId, mergedLocations) {
		for (let i = 0, mergedLocationsLength = mergedLocations.length; i < mergedLocationsLength; i++) {
			const location = mergedLocations[i];
			if (location.schema.$ref) mergedLocations[i] = resolveRef(context, location);
		}
		const mergedSchemas = [];
		for (const location of mergedLocations) {
			const schema = cloneOriginSchema(context, location.schema, location.schemaId);
			delete schema.$id;
			mergedSchemas.push(schema);
		}
		const mergedSchema = mergeSchemas(mergedSchemas);
		const mergedLocation = new Location(mergedSchema, mergedSchemaId);
		context.refResolver.addSchema(mergedSchema, mergedSchemaId);
		return mergedLocation;
	}
	function cloneOriginSchema(context, schema, schemaId) {
		const clonedSchema = Array.isArray(schema) ? [] : {};
		if (typeof schema.$id === "string" && schema.$id.charAt(0) !== "#") schemaId = schema.$id;
		const mergedSchemaRef = context.mergedSchemasIds.get(schema);
		if (mergedSchemaRef) context.mergedSchemasIds.set(clonedSchema, mergedSchemaRef);
		for (const key in schema) {
			let value = schema[key];
			if (key === "$ref" && typeof value === "string" && value.charAt(0) === "#") value = schemaId + value;
			if (typeof value === "object" && value !== null) value = cloneOriginSchema(context, value, schemaId);
			clonedSchema[key] = value;
		}
		return clonedSchema;
	}
	function toJSON(variableName) {
		return `(${variableName} && typeof ${variableName}.toJSON === 'function')
    ? ${variableName}.toJSON()
    : ${variableName}
  `;
	}
	function buildObject(context, location, input) {
		const schema = location.schema;
		if (context.functionsNamesBySchema.has(schema)) return `json += ${context.functionsNamesBySchema.get(schema)}(${input})`;
		const nullable = schema.nullable === true;
		const schemaId = location.schemaId || "";
		const fullPath = `${schemaId}#${location.jsonPointer || ""}`;
		if (context.recursivePaths.has(fullPath) || context.buildingSet.has(schema) || schemaId !== "") {
			const functionName = generateFuncName(context);
			context.functionsNamesBySchema.set(schema, functionName);
			const functionCode = `
      // ${asComment(getSafeSchemaRef(context, location))}
      function ${functionName} (input) {
        const obj = ${toJSON("input")}
        if (obj == null) return ${nullable ? "JSON_STR_NULL" : "JSON_STR_EMPTY_OBJECT"}
        let json = ''

        ${buildInnerObject(context, location, "obj", true)}
      }
    `;
			context.functions.push(functionCode);
			return `json += ${functionName}(${input})`;
		}
		context.buildingSet.add(schema);
		const objVar = `obj_${context.uid++}`;
		const code = `
    const ${objVar} = ${toJSON(input)}
    if (${objVar} == null) {
      json += ${nullable ? "JSON_STR_NULL" : "JSON_STR_EMPTY_OBJECT"}
    } else {
      ${buildInnerObject(context, location, objVar)}
    }
  `;
		context.buildingSet.delete(schema);
		return code;
	}
	function getPrimitiveArrayFastPathCondition(itemsSchema) {
		if (Array.isArray(itemsSchema) || itemsSchema.$ref !== void 0 || typeof itemsSchema.type !== "string" || itemsSchema.const !== void 0 || itemsSchema.nullable === true || itemsSchema.allOf !== void 0 || itemsSchema.anyOf !== void 0 || itemsSchema.oneOf !== void 0 || itemsSchema.if !== void 0) return null;
		switch (itemsSchema.type) {
			case "number": return NUMBER_ARRAY_FAST_PATH;
			case "integer": return INTEGER_ARRAY_FAST_PATH;
			default: return null;
		}
	}
	function isPlainStringItemsSchema(schema) {
		if (schema.type !== "string") return false;
		if (schema.format !== void 0) return false;
		if (schema.nullable === true) return false;
		if (schema.const !== void 0) return false;
		if (schema.allOf !== void 0) return false;
		if (schema.anyOf !== void 0) return false;
		if (schema.oneOf !== void 0) return false;
		if (schema.if !== void 0) return false;
		return true;
	}
	function buildArray(context, location, input) {
		const schema = location.schema;
		let itemsLocation = location.getPropertyLocation("items");
		itemsLocation.schema = itemsLocation.schema || {};
		if (itemsLocation.schema.$ref) itemsLocation = resolveRef(context, itemsLocation);
		const itemsSchema = itemsLocation.schema;
		const plainStringFastPath = context.largeArrayMechanism !== "json-stringify" && !Array.isArray(itemsSchema) && isPlainStringItemsSchema(itemsSchema);
		if (context.functionsNamesBySchema.has(schema)) return `json += ${context.functionsNamesBySchema.get(schema)}(${input})`;
		const nullable = schema.nullable === true;
		const schemaId = location.schemaId || "";
		const fullPath = `${schemaId}#${location.jsonPointer || ""}`;
		if (context.recursivePaths.has(fullPath) || context.buildingSet.has(schema) || schemaId !== "") {
			const functionName = generateFuncName(context);
			context.functionsNamesBySchema.set(schema, functionName);
			const schemaRef = getSafeSchemaRef(context, location);
			let functionCode = `
    function ${functionName} (obj) {
      // ${asComment(schemaRef)}
      let json = ''
  `;
			functionCode += `
    if (obj == null) return ${nullable ? "JSON_STR_NULL" : "JSON_STR_EMPTY_ARRAY"}
    if (!Array.isArray(obj)) {
      throw new TypeError(${JSON.stringify(`The value of '${schemaRef}' does not match schema definition.`)})
    }
    const arrayLength = obj.length
  `;
			if (!schema.additionalItems && Array.isArray(itemsSchema)) functionCode += `
      if (arrayLength > ${itemsSchema.length}) {
        throw new Error(\`Item at ${itemsSchema.length} does not match schema definition.\`)
      }
    `;
			if (context.largeArrayMechanism === "json-stringify") functionCode += `if (arrayLength >= ${context.largeArraySize}) return JSON.stringify(obj)\n`;
			else if (plainStringFastPath) functionCode += `
      if (typeof arrayLength === 'number' && arrayLength >= ${STRING_ARRAY_FAST_PATH_MIN_LENGTH} && Number.isInteger(arrayLength) && arrayLength <= 0xffffffff) {
        return asPlainStringArray(obj, arrayLength)
      }
      `;
			else {
				const fastPath = getPrimitiveArrayFastPathCondition(itemsSchema);
				if (fastPath) {
					const valueCode = buildValue(context, itemsLocation, "v");
					functionCode += `
        // Copying small arrays costs more than the existing loop.
        if (typeof arrayLength === 'number' && arrayLength >= ${fastPath.minLength} && Number.isInteger(arrayLength) && arrayLength <= 0xffffffff) {
          const copy = new Array(arrayLength)
          // V8's side-effect-free JSON.stringify fast path (V8 >= 13.8) requires
          // the standard Array.prototype; a null prototype halves its throughput.
          // Only detach the prototype when a toJSON hook would otherwise be called.
          if (Array.prototype.toJSON !== undefined) Object.setPrototypeOf(copy, null)
          for (let i = 0; i < arrayLength; i++) {
            const v = obj[i]
            if (!(${fastPath.condition})) {
              // Serialize the captured prefix, then resume at the first miss.
              // Never reread getters or read ahead of an item's coercion.
              copy.length = i
              json = JSON.stringify(copy).slice(0, -1)
              if (i > 0) json += JSON_STR_COMMA
              ${valueCode}
              for (i++; i < arrayLength; i++) {
                json += JSON_STR_COMMA
                const v = obj[i]
                ${valueCode}
              }
              return json + JSON_STR_END_ARRAY
            }
            copy[i] = v
          }
          return JSON.stringify(copy)
        }
      `;
				}
			}
			functionCode += `
    json += JSON_STR_BEGIN_ARRAY
  `;
			if (Array.isArray(itemsSchema)) {
				for (let i = 0, itemsSchemaLength = itemsSchema.length; i < itemsSchemaLength; i++) {
					let item = itemsSchema[i];
					let itemLocation = itemsLocation.getPropertyLocation(i);
					if (itemLocation.schema.$ref) {
						itemLocation = resolveRef(context, itemLocation);
						item = itemLocation.schema;
					}
					const value = `value_${i}`;
					functionCode += `const ${value} = obj[${i}]`;
					const tmpRes = buildValue(context, itemLocation, value);
					functionCode += `
        if (${i} < arrayLength) {
          if (${buildTupleItemCondition(item, value)}) {
            if (${i}) {
              json += JSON_STR_COMMA
            }
            ${tmpRes}
          } else {
            throw new Error(\`Item at ${i} does not match schema definition.\`)
          }
        }
        `;
				}
				if (schema.additionalItems) functionCode += `
        for (let i = ${itemsSchema.length}; i < arrayLength; i++) {
          if (i) {
            json += JSON_STR_COMMA
          }
          json += JSON.stringify(obj[i])
        }`;
			} else {
				const code = buildValue(context, itemsLocation, "value");
				functionCode += `
      if (arrayLength > 0) {
        const value = obj[0]
        ${code}
        for (let i = 1; i < arrayLength; i++) {
          json += JSON_STR_COMMA
          const value = obj[i]
          ${code}
        }
      }`;
			}
			functionCode += `
      return json + JSON_STR_END_ARRAY
    }`;
			context.functions.push(functionCode);
			return `json += ${functionName}(${input})`;
		}
		context.buildingSet.add(schema);
		const safeSchemaRef = getSafeSchemaRef(context, location);
		const objVar = `obj_${context.uid++}`;
		let inlinedCode = `
    const ${objVar} = ${input}
    if (${objVar} == null) {
      json += ${nullable ? "JSON_STR_NULL" : "JSON_STR_EMPTY_ARRAY"}
    } else if (!Array.isArray(${objVar})) {
      throw new TypeError(${JSON.stringify(`The value of '${safeSchemaRef}' does not match schema definition.`)})
    } else {
      const arrayLength_${objVar} = ${objVar}.length
  `;
		if (!schema.additionalItems && Array.isArray(itemsSchema)) inlinedCode += `
      if (arrayLength_${objVar} > ${itemsSchema.length}) {
        throw new Error(\`Item at ${itemsSchema.length} does not match schema definition.\`)
      }
    `;
		if (context.largeArrayMechanism === "json-stringify") inlinedCode += `if (arrayLength_${objVar} >= ${context.largeArraySize}) json += JSON.stringify(${objVar})\n else {`;
		else if (plainStringFastPath) inlinedCode += `
      let fjsPlain_${objVar}
      if (typeof arrayLength_${objVar} === 'number' && arrayLength_${objVar} >= ${STRING_ARRAY_FAST_PATH_MIN_LENGTH} && Number.isInteger(arrayLength_${objVar}) && arrayLength_${objVar} <= 0xffffffff) fjsPlain_${objVar} = asPlainStringArray(${objVar}, arrayLength_${objVar})
      if (fjsPlain_${objVar} !== undefined) json += fjsPlain_${objVar}
      else {
    `;
		inlinedCode += `
    json += JSON_STR_BEGIN_ARRAY
  `;
		if (Array.isArray(itemsSchema)) {
			const localUid = context.uid++;
			inlinedCode += `let addComma_${localUid} = false\n`;
			for (let i = 0, itemsSchemaLength = itemsSchema.length; i < itemsSchemaLength; i++) {
				let item = itemsSchema[i];
				let itemLocation = itemsLocation.getPropertyLocation(i);
				if (itemLocation.schema.$ref) {
					itemLocation = resolveRef(context, itemLocation);
					item = itemLocation.schema;
				}
				const value = `value_${i}_${context.uid++}`;
				inlinedCode += `const ${value} = ${objVar}[${i}]`;
				const tmpRes = buildValue(context, itemLocation, value);
				inlinedCode += `
        if (${i} < arrayLength_${objVar}) {
          if (${buildTupleItemCondition(item, value)}) {
            !addComma_${localUid} && (addComma_${localUid} = true) || (json += JSON_STR_COMMA)
            ${tmpRes}
          } else {
            throw new Error(\`Item at ${i} does not match schema definition.\`)
          }
        }
        `;
			}
			if (schema.additionalItems) inlinedCode += `
        for (let i = ${itemsSchema.length}; i < arrayLength_${objVar}; i++) {
          !addComma_${localUid} && (addComma_${localUid} = true) || (json += JSON_STR_COMMA)
          json += JSON.stringify(${objVar}[i])
        }`;
		} else {
			const code = buildValue(context, itemsLocation, "value");
			inlinedCode += `
      if (arrayLength_${objVar} > 0) {
        const value = ${objVar}[0]
        ${code}
        for (let i = 1; i < arrayLength_${objVar}; i++) {
          json += JSON_STR_COMMA
          const value = ${objVar}[i]
          ${code}
        }
      }`;
		}
		inlinedCode += `
    json += JSON_STR_END_ARRAY
  `;
		if (context.largeArrayMechanism === "json-stringify" || plainStringFastPath) inlinedCode += "}";
		inlinedCode += "}";
		context.buildingSet.delete(schema);
		return inlinedCode;
	}
	function buildArrayTypeCondition(type, accessor) {
		let condition;
		switch (type) {
			case "null":
				condition = `${accessor} == null`;
				break;
			case "string":
				condition = `typeof ${accessor} === 'string' ||
      ${accessor} == null ||
      ${accessor} instanceof Date ||
      ${accessor} instanceof RegExp ||
      (
        typeof ${accessor} === "object" &&
        typeof ${accessor}.toString === "function" &&
        ${accessor}.toString !== Object.prototype.toString
      )`;
				break;
			case "integer":
				condition = `Number.isInteger(${accessor})`;
				break;
			case "number":
				condition = `Number.isFinite(${accessor})`;
				break;
			case "boolean":
				condition = `typeof ${accessor} === 'boolean'`;
				break;
			case "object":
				condition = `${accessor} && typeof ${accessor} === 'object' && ${accessor}.constructor === Object`;
				break;
			case "array":
				condition = `Array.isArray(${accessor})`;
				break;
			default: if (Array.isArray(type)) condition = `(${type.map((subType) => {
				return buildArrayTypeCondition(subType, accessor);
			}).join(" || ")})`;
		}
		return condition;
	}
	function buildTupleItemCondition(item, accessor) {
		const condition = buildArrayTypeCondition(item.type, accessor);
		if (condition === void 0) return "true";
		return item.nullable === true ? `${accessor} === null || ${condition}` : condition;
	}
	function generateFuncName(context) {
		return "anonymous" + context.functionsCounter++;
	}
	function buildMultiTypeSerializer(context, location, input) {
		const types = [...location.schema.type].sort((t1) => t1 === "null" ? -1 : 1);
		let code = "";
		types.forEach((type, index) => {
			location.schema = {
				...location.schema,
				type
			};
			const nestedResult = buildSingleTypeSerializer(context, location, input);
			const statement = index === 0 ? "if" : "else if";
			switch (type) {
				case "null":
					code += `
          ${statement} (${input} == null) {
            ${nestedResult}
          }
          `;
					break;
				case "string":
					code += `
          ${statement}(
            typeof ${input} === "string" ||
            ${input} == null ||
            ${input} instanceof Date ||
            ${input} instanceof RegExp ||
            (
              typeof ${input} === "object" &&
              typeof ${input}.toString === "function" &&
              ${input}.toString !== Object.prototype.toString
            )
          ) {
            ${nestedResult}
          }
        `;
					break;
				case "array":
					code += `
          ${statement}(Array.isArray(${input})) {
            ${nestedResult}
          }
        `;
					break;
				case "integer":
					code += `
          ${statement}(Number.isInteger(${input}) || ${input} == null) {
            ${nestedResult}
          }
        `;
					break;
				case "object":
					code += `
          ${statement}((typeof ${input} === "object" && !Array.isArray(${input})) || ${input} == null) {
            ${nestedResult}
          }
        `;
					break;
				default: code += `
          ${statement}(typeof ${input} === "${type}" || ${input} == null) {
            ${nestedResult}
          }
        `;
			}
		});
		code += `
    else throw new TypeError(${JSON.stringify(`The value of '${getSafeSchemaRef(context, location)}' does not match schema definition.`)})
  `;
		return code;
	}
	function buildSingleTypeSerializer(context, location, input) {
		const schema = location.schema;
		switch (schema.type) {
			case "null": return "json += JSON_STR_NULL";
			case "string": if (schema.format === "date-time") return `json += asDateTime(${input})`;
			else if (schema.format === "date") return `json += asDate(${input})`;
			else if (schema.format === "time") return `json += asTime(${input})`;
			else if (schema.format === "unsafe") return `json += asUnsafeString(${input})`;
			else return `
        if (typeof ${input} !== 'string') {
          if (${input} == null) {
            json += JSON_STR_EMPTY_STRING
          } else if (${input} instanceof Date) {
            json += asDateTime(${input})
          } else if (${input} instanceof RegExp) {
            json += asString(${input}.source)
          } else {
            json += asString(${input}.toString())
          }
        } else {
          json += asString(${input})
        }
        `;
			case "integer": return `json += asInteger(${input})`;
			case "number": return `json += asNumber(${input})`;
			case "boolean": return `json += asBoolean(${input})`;
			case "object": return buildObject(context, location, input);
			case "array": return buildArray(context, location, input);
			case void 0: return `json += JSON.stringify(${input})`;
			default: throw new Error(`${schema.type} unsupported`);
		}
	}
	function detectRecursiveSchemas(context, location) {
		const pathStack = /* @__PURE__ */ new Set();
		function traverse(location, depth) {
			const schema = location.schema;
			if (!schema || typeof schema !== "object") return;
			if (depth > context.maxDepth) throw schemaDepthError(context.maxDepth);
			const fullPath = `${location.schemaId}#${location.jsonPointer}`;
			if (pathStack.has(fullPath)) {
				let inCycle = false;
				for (const p of pathStack) {
					if (p === fullPath) inCycle = true;
					if (inCycle) context.recursivePaths.add(p);
				}
				context.recursivePaths.add(fullPath);
				return;
			}
			pathStack.add(fullPath);
			if (schema.$ref) try {
				traverse(resolveRef(context, location), depth);
			} catch (err) {
				if (!err.message.startsWith("Cannot find reference")) throw err;
			}
			const nestedDepth = depth + 1;
			for (const keyword of singleSchemaKeywords) if (typeof schema[keyword] === "object" && schema[keyword] !== null) traverse(location.getPropertyLocation(keyword), nestedDepth);
			for (const keyword of arraySchemaKeywords) {
				const schemas = schema[keyword];
				if (Array.isArray(schemas)) {
					const schemasLocation = location.getPropertyLocation(keyword);
					const schemasLength = schemas.length;
					for (let i = 0; i < schemasLength; i++) traverse(schemasLocation.getPropertyLocation(i), nestedDepth);
				}
			}
			const items = schema.items;
			if (Array.isArray(items)) {
				const itemsLocation = location.getPropertyLocation("items");
				const itemsLength = items.length;
				for (let i = 0; i < itemsLength; i++) traverse(itemsLocation.getPropertyLocation(i), nestedDepth);
			} else if (typeof items === "object" && items !== null) traverse(location.getPropertyLocation("items"), nestedDepth);
			for (const keyword of objectSchemaKeywords) {
				const schemas = schema[keyword];
				if (typeof schemas === "object" && schemas !== null) {
					const schemasLocation = location.getPropertyLocation(keyword);
					for (const key in schemas) traverse(schemasLocation.getPropertyLocation(key), nestedDepth);
				}
			}
			const dependencies = schema.dependencies;
			if (typeof dependencies === "object" && dependencies !== null) {
				const dependenciesLocation = location.getPropertyLocation("dependencies");
				for (const key in dependencies) if (!Array.isArray(dependencies[key])) traverse(dependenciesLocation.getPropertyLocation(key), nestedDepth);
			}
			pathStack.delete(fullPath);
		}
		traverse(location, 0);
	}
	function buildConstSerializer(location, input) {
		const schema = location.schema;
		const type = schema.type;
		const hasNullType = Array.isArray(type) && type.includes("null");
		let code = "";
		if (hasNullType) code += `
      if (${input} == null) {
        json += JSON_STR_NULL
      } else {
    `;
		code += `json += ${JSON.stringify(JSON.stringify(schema.const))}`;
		if (hasNullType) code += `
      }
    `;
		return code;
	}
	function buildAllOf(context, location, input) {
		const schema = location.schema;
		let mergedSchemaId = context.mergedSchemasIds.get(schema);
		if (mergedSchemaId) return buildValue(context, getMergedLocation(context, mergedSchemaId), input);
		mergedSchemaId = `__fjs_merged_${schemaIdCounter++}`;
		context.mergedSchemasIds.set(schema, mergedSchemaId);
		const { allOf, ...schemaWithoutAllOf } = location.schema;
		const dropAdditionalProperties = schemaWithoutAllOf.additionalProperties === false;
		if (dropAdditionalProperties) delete schemaWithoutAllOf.additionalProperties;
		const locations = [new Location(schemaWithoutAllOf, location.schemaId, location.jsonPointer)];
		const allOfsLocation = location.getPropertyLocation("allOf");
		for (let i = 0, allOfLength = allOf.length; i < allOfLength; i++) locations.push(allOfsLocation.getPropertyLocation(i));
		const mergedLocation = mergeLocations(context, mergedSchemaId, locations);
		if (dropAdditionalProperties) mergedLocation.schema.additionalProperties = false;
		return buildValue(context, mergedLocation, input);
	}
	function isEmptyObjectSchema(schema) {
		return Object.keys(schema).length === 0;
	}
	function buildOneOf(context, location, input) {
		context.validatorSchemasIds.add(location.schemaId);
		const type = location.schema.anyOf ? "anyOf" : "oneOf";
		const { [type]: oneOfs, ...schemaWithoutAnyOf } = location.schema;
		const locationWithoutOneOf = new Location(schemaWithoutAnyOf, location.schemaId, location.jsonPointer);
		const oneOfsLocation = location.getPropertyLocation(type);
		const withoutIsEmpty = isEmptyObjectSchema(schemaWithoutAnyOf);
		let code = "";
		for (let index = 0, oneOfsLength = oneOfs.length; index < oneOfsLength; index++) {
			const optionLocation = oneOfsLocation.getPropertyLocation(index);
			const optionSchema = optionLocation.schema;
			let nestedResult;
			if (typeof optionSchema.$ref === "string") {
				const resolvedLocation = resolveRef(context, optionLocation);
				let mergedLocation = resolvedLocation;
				if (!withoutIsEmpty) {
					const siblingLocation = new Location(cloneOriginSchema(context, schemaWithoutAnyOf, location.schemaId), location.schemaId, location.jsonPointer);
					const mergedSchemaKey = resolvedLocation.getSchemaRef() + JSON.stringify(siblingLocation.schema);
					let mergedSchemaId = context.mergedRefsIds.get(mergedSchemaKey);
					if (mergedSchemaId === void 0) {
						mergedSchemaId = `__fjs_merged_${schemaIdCounter++}`;
						mergeLocations(context, mergedSchemaId, [siblingLocation, resolvedLocation]);
						context.mergedRefsIds.set(mergedSchemaKey, mergedSchemaId);
					}
					mergedLocation = getMergedLocation(context, mergedSchemaId);
				}
				nestedResult = buildValue(context, mergedLocation, input);
			} else {
				let mergedSchemaId = context.mergedSchemasIds.get(optionSchema);
				let mergedLocation = null;
				if (mergedSchemaId) mergedLocation = getMergedLocation(context, mergedSchemaId);
				else {
					mergedSchemaId = `__fjs_merged_${schemaIdCounter++}`;
					context.mergedSchemasIds.set(optionSchema, mergedSchemaId);
					mergedLocation = mergeLocations(context, mergedSchemaId, [locationWithoutOneOf, optionLocation]);
				}
				nestedResult = buildValue(context, mergedLocation, input);
			}
			code += `
      ${index === 0 ? "if" : "else if"}(${buildBranchValidation(context, optionLocation, input)}) {
        ${nestedResult}
      }
    `;
		}
		code += `
    else throw new TypeError(${JSON.stringify(`The value of '${getSafeSchemaRef(context, location)}' does not match schema definition.`)})
  `;
		return code;
	}
	function buildIfThenElse(context, location, input) {
		context.validatorSchemasIds.add(location.schemaId);
		const { if: ifSchema, then: thenSchema, else: elseSchema, ...schemaWithoutIfThenElse } = location.schema;
		const rootLocation = new Location(schemaWithoutIfThenElse, location.schemaId, location.jsonPointer);
		const ifSchemaRef = getValidatorSchemaRef(context, location.getPropertyLocation("if"));
		context.validatorSchemaRefs.add(ifSchemaRef);
		let thenMergedLocation = rootLocation;
		if (thenSchema !== void 0) {
			const thenLocation = location.getPropertyLocation("then");
			let thenMergedSchemaId = context.mergedSchemasIds.get(thenSchema);
			if (thenMergedSchemaId) thenMergedLocation = getMergedLocation(context, thenMergedSchemaId);
			else {
				thenMergedSchemaId = `__fjs_merged_${schemaIdCounter++}`;
				context.mergedSchemasIds.set(thenSchema, thenMergedSchemaId);
				thenMergedLocation = mergeLocations(context, thenMergedSchemaId, [rootLocation, thenLocation]);
			}
		}
		if (!elseSchema) return `
      if (${buildValidation(context, ifSchemaRef, input)}) {
        ${buildValue(context, thenMergedLocation, input)}
      } else {
        ${buildValue(context, rootLocation, input)}
      }
    `;
		const elseLocation = location.getPropertyLocation("else");
		let elseMergedSchemaId = context.mergedSchemasIds.get(elseSchema);
		let elseMergedLocation = null;
		if (elseMergedSchemaId) elseMergedLocation = getMergedLocation(context, elseMergedSchemaId);
		else {
			elseMergedSchemaId = `__fjs_merged_${schemaIdCounter++}`;
			context.mergedSchemasIds.set(elseSchema, elseMergedSchemaId);
			elseMergedLocation = mergeLocations(context, elseMergedSchemaId, [rootLocation, elseLocation]);
		}
		return `
    if (${buildValidation(context, ifSchemaRef, input)}) {
      ${buildValue(context, thenMergedLocation, input)}
    } else {
      ${buildValue(context, elseMergedLocation, input)}
    }
  `;
	}
	function buildValue(context, location, input) {
		let schema = location.schema;
		if (typeof schema === "boolean") return `json += JSON.stringify(${input})`;
		if (schema.$ref) {
			location = resolveRef(context, location);
			schema = location.schema;
		}
		if (schema.allOf) return buildAllOf(context, location, input);
		if (schema.anyOf || schema.oneOf) return buildOneOf(context, location, input);
		if (schema.if && (schema.then || schema.else)) return buildIfThenElse(context, location, input);
		if (schema.type === void 0) {
			const inferredType = inferTypeByKeyword(schema);
			if (inferredType) schema.type = inferredType;
		}
		let code = "";
		const type = schema.type;
		const nullable = schema.nullable === true;
		if (nullable) code += `
      if (${input} == null) {
        json += JSON_STR_NULL
      } else {
    `;
		if (schema.const !== void 0) code += buildConstSerializer(location, input);
		else if (Array.isArray(type)) code += buildMultiTypeSerializer(context, location, input);
		else code += buildSingleTypeSerializer(context, location, input);
		if (nullable) code += `
      }
    `;
		return code;
	}
	module.exports = build;
	module.exports.default = build;
	module.exports.build = build;
	module.exports.validLargeArrayMechanisms = validLargeArrayMechanisms;
	module.exports.restore = function({ code, validator, serializer }) {
		return Function.apply(null, [
			"validator",
			"serializer",
			code
		]).apply(null, [validator, serializer]);
	};
}));

export { require_rfdc as i, require_dist$1 as n, require_serializer as r, require_fast_json_stringify as t };