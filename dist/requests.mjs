import { a as __requireESM, n as __esmMin, r as __exportAll, t as __commonJSMin } from "./rolldown-runtime.mjs";
import { createRequire as __createRequire } from "node:module";

function __require() {
	const require = __createRequire(import.meta.url);
	__require = () => require;
	return require;
}

// node_modules/reusify/reusify.js
var require_reusify = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	function reusify(Constructor) {
		var head = new Constructor();
		var tail = head;
		function get() {
			var current = head;
			if (current.next) head = current.next;
			else {
				head = new Constructor();
				tail = head;
			}
			current.next = null;
			return current;
		}
		function release(obj) {
			tail.next = obj;
			tail = obj;
		}
		return {
			get,
			release
		};
	}
	module.exports = reusify;
}));

// node_modules/fastq/queue.js
var require_queue = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var reusify = require_reusify();
	/* istanbul ignore next */
	var defer = typeof process === "object" && typeof process.nextTick === "function" ? process.nextTick : queueMicrotask;
	function fastqueue(context, worker, _concurrency) {
		if (typeof context === "function") {
			_concurrency = worker;
			worker = context;
			context = null;
		}
		if (!(_concurrency >= 1)) throw new Error("fastqueue concurrency must be equal to or greater than 1");
		var cache = reusify(Task);
		var queueHead = null;
		var queueTail = null;
		var _length = 0;
		var _running = 0;
		var errorHandler = null;
		var self = {
			push,
			drain: noop,
			saturated: noop,
			pause,
			paused: false,
			get concurrency() {
				return _concurrency;
			},
			set concurrency(value) {
				if (!(value >= 1)) throw new Error("fastqueue concurrency must be equal to or greater than 1");
				_concurrency = value;
				if (self.paused) return;
				for (; !self.paused && queueHead && _running < _concurrency;) {
					_running++;
					release();
				}
			},
			running,
			resume,
			idle,
			length,
			getQueue,
			unshift,
			empty: noop,
			kill,
			killAndDrain,
			error,
			abort
		};
		return self;
		function running() {
			return _running;
		}
		function pause() {
			self.paused = true;
		}
		function length() {
			return _length;
		}
		function getQueue() {
			var current = queueHead;
			var tasks = [];
			while (current) {
				tasks.push(current.value);
				current = current.next;
			}
			return tasks;
		}
		function resume() {
			if (!self.paused) return;
			self.paused = false;
			if (queueHead === null) {
				_running++;
				release();
				return;
			}
			for (; !self.paused && queueHead && _running < _concurrency;) {
				_running++;
				release();
			}
		}
		function idle() {
			return _running === 0 && queueHead === null;
		}
		function push(value, done) {
			var current = cache.get();
			current.context = context;
			current.release = release;
			current.value = value;
			current.callback = done || noop;
			current.errorHandler = errorHandler;
			if (_running >= _concurrency || self.paused) {
				_length++;
				if (queueTail) {
					queueTail.next = current;
					queueTail = current;
				} else {
					queueHead = current;
					queueTail = current;
					self.saturated();
				}
			} else {
				_running++;
				worker.call(context, current.value, current.worked);
			}
		}
		function unshift(value, done) {
			var current = cache.get();
			current.context = context;
			current.release = release;
			current.value = value;
			current.callback = done || noop;
			current.errorHandler = errorHandler;
			if (_running >= _concurrency || self.paused) {
				_length++;
				if (queueHead) {
					current.next = queueHead;
					queueHead = current;
				} else {
					queueHead = current;
					queueTail = current;
					self.saturated();
				}
			} else {
				_running++;
				worker.call(context, current.value, current.worked);
			}
		}
		function release(holder) {
			if (holder) cache.release(holder);
			var next = queueHead;
			if (next && _running <= _concurrency) {
				if (!self.paused) {
					if (queueTail === queueHead) queueTail = null;
					queueHead = next.next;
					_length--;
					next.next = null;
					worker.call(context, next.value, next.worked);
					if (queueTail === null) self.empty();
				} else _running--;
			} else if (--_running === 0) self.drain();
		}
		function kill() {
			queueHead = null;
			queueTail = null;
			_length = 0;
			self.drain = noop;
		}
		function killAndDrain() {
			queueHead = null;
			queueTail = null;
			_length = 0;
			self.drain();
			self.drain = noop;
		}
		function abort() {
			var current = queueHead;
			queueHead = null;
			queueTail = null;
			_length = 0;
			while (current) {
				var next = current.next;
				var callback = current.callback;
				var errorHandler = current.errorHandler;
				var val = current.value;
				var context = current.context;
				current.value = null;
				current.callback = noop;
				current.errorHandler = null;
				current.next = null;
				if (errorHandler) errorHandler(/* @__PURE__ */ new Error("abort"), val);
				callback.call(context, /* @__PURE__ */ new Error("abort"));
				cache.release(current);
				current = next;
			}
			self.drain = noop;
		}
		function error(handler) {
			errorHandler = handler;
		}
	}
	function noop() {}
	function Task() {
		this.value = null;
		this.callback = noop;
		this.next = null;
		this.release = noop;
		this.context = null;
		this.errorHandler = null;
		var self = this;
		this.worked = function worked(err, result, failed) {
			var callback = self.callback;
			var errorHandler = self.errorHandler;
			var val = self.value;
			self.value = null;
			self.callback = noop;
			if (self.errorHandler) errorHandler(err, val);
			callback.call(self.context, err, result, failed);
			self.release(self);
		};
	}
	function queueAsPromised(context, worker, _concurrency) {
		if (typeof context === "function") {
			_concurrency = worker;
			worker = context;
			context = null;
		}
		function asyncWrapper(arg, cb) {
			worker.call(this, arg).then(function(res) {
				cb(null, res);
			}, function(err) {
				cb(err, void 0, true);
			});
		}
		var queue = fastqueue(context, asyncWrapper, _concurrency);
		var pushCb = queue.push;
		var unshiftCb = queue.unshift;
		queue.push = push;
		queue.unshift = unshift;
		queue.drained = drained;
		return queue;
		function push(value) {
			var p = new Promise(function(resolve, reject) {
				pushCb(value, function(err, result, failed) {
					if (err || failed) {
						reject(err);
						return;
					}
					resolve(result);
				});
			});
			p.catch(noop);
			return p;
		}
		function unshift(value) {
			var p = new Promise(function(resolve, reject) {
				unshiftCb(value, function(err, result, failed) {
					if (err || failed) {
						reject(err);
						return;
					}
					resolve(result);
				});
			});
			p.catch(noop);
			return p;
		}
		function drained() {
			return new Promise(function(resolve) {
				defer(function() {
					if (queue.idle()) resolve();
					else {
						var previousDrain = queue.drain;
						queue.drain = function() {
							if (typeof previousDrain === "function") previousDrain();
							resolve();
							queue.drain = previousDrain;
						};
					}
				});
			});
		}
	}
	module.exports = fastqueue;
	module.exports.promise = queueAsPromised;
}));

// node_modules/@fastify/error/index.js
var require_error = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { STATUS_CODES } = (/* @__PURE__ */ __require())("node:http");
	const { format } = (/* @__PURE__ */ __require())("node:util");
	function toString() {
		return `${this.name} [${this.code}]: ${this.message}`;
	}
	const FastifyGenericErrorSymbol = Symbol.for("fastify-error-generic");
	function createError(code, message, statusCode = 500, Base = Error, captureStackTrace = createError.captureStackTrace) {
		const shouldCreateFastifyGenericError = code === FastifyGenericErrorSymbol;
		if (shouldCreateFastifyGenericError) code = "FST_ERR";
		if (!code) throw new Error("Fastify error code must not be empty");
		if (!message) throw new Error("Fastify error message must not be empty");
		code = code.toUpperCase();
		!statusCode && (statusCode = void 0);
		const FastifySpecificErrorSymbol = Symbol.for(`fastify-error ${code}`);
		function FastifyError(...args) {
			if (!new.target) return new FastifyError(...args);
			this.code = code;
			this.name = "FastifyError";
			this.statusCode = statusCode;
			const lastElement = args.length - 1;
			if (lastElement !== -1 && args[lastElement] && typeof args[lastElement] === "object" && "cause" in args[lastElement]) this.cause = args.pop().cause;
			this.message = format(message, ...args);
			Error.stackTraceLimit && captureStackTrace && Error.captureStackTrace(this, FastifyError);
		}
		FastifyError.prototype = Object.create(Base.prototype, {
			constructor: {
				value: FastifyError,
				enumerable: false,
				writable: true,
				configurable: true
			},
			[FastifyGenericErrorSymbol]: {
				value: true,
				enumerable: false,
				writable: false,
				configurable: false
			},
			[FastifySpecificErrorSymbol]: {
				value: true,
				enumerable: false,
				writable: false,
				configurable: false
			}
		});
		if (shouldCreateFastifyGenericError) Object.defineProperty(FastifyError, Symbol.hasInstance, {
			value(instance) {
				return instance && instance[FastifyGenericErrorSymbol];
			},
			configurable: false,
			writable: false,
			enumerable: false
		});
		else Object.defineProperty(FastifyError, Symbol.hasInstance, {
			value(instance) {
				return instance && instance[FastifySpecificErrorSymbol];
			},
			configurable: false,
			writable: false,
			enumerable: false
		});
		FastifyError.prototype[Symbol.toStringTag] = "Error";
		FastifyError.prototype.toString = toString;
		return FastifyError;
	}
	function createRFC9457Error(code, message, statusCode = 500, opts = {}, Base = Error, captureStackTrace = createError.captureStackTrace) {
		const RFC9457Error = createError(code, message, statusCode, Base, captureStackTrace);
		const type = opts.type || "about:blank";
		const title = opts.title;
		RFC9457Error.prototype.toProblemDetails = function(instance = "", details = {}) {
			const status = this.statusCode ?? statusCode;
			return {
				type,
				title: title || STATUS_CODES[status] || "Unknown Error",
				status,
				detail: this.message,
				instance,
				code: this.code,
				details
			};
		};
		return RFC9457Error;
	}
	createError.captureStackTrace = true;
	const FastifyErrorConstructor = createError(FastifyGenericErrorSymbol, "Fastify Error", 500, Error);
	module.exports = createError;
	module.exports.FastifyError = FastifyErrorConstructor;
	module.exports.default = createError;
	module.exports.createError = createError;
	module.exports.createRFC9457Error = createRFC9457Error;
}));

// node_modules/avvio/lib/errors.js
var require_errors = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { createError } = require_error();
	module.exports = {
		AVV_ERR_EXPOSE_ALREADY_DEFINED: createError("AVV_ERR_EXPOSE_ALREADY_DEFINED", "'%s' is already defined, specify an expose option for '%s'"),
		AVV_ERR_ATTRIBUTE_ALREADY_DEFINED: createError("AVV_ERR_ATTRIBUTE_ALREADY_DEFINED", "'%s' is already defined"),
		AVV_ERR_CALLBACK_NOT_FN: createError("AVV_ERR_CALLBACK_NOT_FN", "Callback for '%s' hook is not a function. Received: '%s'"),
		AVV_ERR_PLUGIN_NOT_VALID: createError("AVV_ERR_PLUGIN_NOT_VALID", "Plugin must be a function or a promise. Received: '%s'"),
		AVV_ERR_ROOT_PLG_BOOTED: createError("AVV_ERR_ROOT_PLG_BOOTED", "Root plugin has already booted"),
		AVV_ERR_PARENT_PLG_LOADED: createError("AVV_ERR_PARENT_PLG_LOADED", "Impossible to load '%s' plugin because the parent '%s' was already loaded"),
		AVV_ERR_READY_TIMEOUT: createError("AVV_ERR_READY_TIMEOUT", "Plugin did not start in time: '%s'. You may have forgotten to call 'done' function or to resolve a Promise"),
		AVV_ERR_PLUGIN_EXEC_TIMEOUT: createError("AVV_ERR_PLUGIN_EXEC_TIMEOUT", "Plugin did not start in time: '%s'. You may have forgotten to call 'done' function or to resolve a Promise")
	};
}));

// node_modules/avvio/lib/symbols.js
var require_symbols = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const kAvvio = Symbol("avvio.Boot");
	const kIsOnCloseHandler = Symbol("isOnCloseHandler");
	const kThenifyDoNotWrap = Symbol("avvio.ThenifyDoNotWrap");
	const kUntrackNode = Symbol("avvio.TimeTree.untrackNode");
	const kTrackNode = Symbol("avvio.TimeTree.trackNode");
	const kGetParent = Symbol("avvio.TimeTree.getParent");
	const kGetNode = Symbol("avvio.TimeTree.getNode");
	const kAddNode = Symbol("avvio.TimeTree.addNode");
	const kPluginMeta = Symbol.for("plugin-meta");
	module.exports = {
		kAvvio,
		kIsOnCloseHandler,
		kThenifyDoNotWrap,
		kUntrackNode,
		kTrackNode,
		kGetParent,
		kGetNode,
		kAddNode,
		kPluginMeta
	};
}));

// node_modules/avvio/lib/time-tree.js
var require_time_tree = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { kUntrackNode, kTrackNode, kGetParent, kGetNode, kAddNode } = require_symbols();
	var TimeTree = class {
		constructor() {
			this.root = null;
			this.tableId = /* @__PURE__ */ new Map();
			this.tableLabel = /* @__PURE__ */ new Map();
		}
		[kTrackNode](node) {
			this.tableId.set(node.id, node);
			if (this.tableLabel.has(node.label)) this.tableLabel.get(node.label).push(node);
			else this.tableLabel.set(node.label, [node]);
		}
		[kUntrackNode](node) {
			this.tableId.delete(node.id);
			const labelNode = this.tableLabel.get(node.label);
			labelNode.pop();
			if (labelNode.length === 0) this.tableLabel.delete(node.label);
		}
		[kGetParent](parent) {
			if (parent === null) return null;
			else if (this.tableLabel.has(parent)) {
				const parentNode = this.tableLabel.get(parent);
				return parentNode[parentNode.length - 1];
			} else return null;
		}
		[kGetNode](nodeId) {
			return this.tableId.get(nodeId);
		}
		[kAddNode](parent, label, start) {
			const parentNode = this[kGetParent](parent);
			if (parentNode === null) {
				this.root = {
					parent: null,
					id: "root",
					label,
					nodes: [],
					start,
					stop: null,
					diff: -1
				};
				this[kTrackNode](this.root);
				return this.root.id;
			}
			const nodeId = `${label}-${Math.random()}`;
			const childNode = {
				parent,
				id: nodeId,
				label,
				nodes: [],
				start,
				stop: null,
				diff: -1
			};
			parentNode.nodes.push(childNode);
			this[kTrackNode](childNode);
			return nodeId;
		}
		start(parent, label, start = Date.now()) {
			return this[kAddNode](parent, label, start);
		}
		stop(nodeId, stop = Date.now()) {
			const node = this[kGetNode](nodeId);
			if (node) {
				node.stop = stop;
				node.diff = node.stop - node.start || 0;
				this[kUntrackNode](node);
			}
		}
		toJSON() {
			return Object.assign({}, this.root);
		}
		prettyPrint() {
			return prettyPrintTimeTree(this.toJSON());
		}
	};
	function prettyPrintTimeTree(obj, prefix = "") {
		let result = prefix;
		const nodesCount = obj.nodes.length;
		const lastIndex = nodesCount - 1;
		result += `${obj.label} ${obj.diff} ms\n`;
		for (let i = 0; i < nodesCount; ++i) {
			const node = obj.nodes[i];
			const prefix_ = prefix + (i === lastIndex ? "  " : "│ ");
			result += prefix;
			result += i === lastIndex ? "└─" : "├─";
			result += node.nodes.length === 0 ? "─ " : "┬ ";
			result += prettyPrintTimeTree(node, prefix_).slice(prefix.length + 2);
		}
		return result;
	}
	module.exports = { TimeTree };
}));

// node_modules/avvio/lib/debug.js
var require_debug = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { debuglog } = (/* @__PURE__ */ __require())("node:util");
	const debug = debuglog("avvio");
	module.exports = { debug };
}));

// node_modules/avvio/lib/create-promise.js
var require_create_promise = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	function createPromise() {
		const obj = {
			resolve: null,
			reject: null,
			promise: null
		};
		obj.promise = new Promise((resolve, reject) => {
			obj.resolve = resolve;
			obj.reject = reject;
		});
		return obj;
	}
	module.exports = { createPromise };
}));

// node_modules/avvio/lib/get-plugin-name.js
var require_get_plugin_name = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { kPluginMeta } = require_symbols();
	function getPluginName(plugin, options) {
		if (plugin[kPluginMeta]?.name) return plugin[kPluginMeta].name;
		if (options?.name) return options.name;
		if (plugin.name) return plugin.name;
		else return plugin.toString().split("\n").slice(0, 2).map((s) => s.trim()).join(" -- ");
	}
	module.exports = { getPluginName };
}));

// node_modules/avvio/lib/is-promise-like.js
var require_is_promise_like = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	function isPromiseLike(maybePromiseLike) {
		return maybePromiseLike !== null && typeof maybePromiseLike === "object" && typeof maybePromiseLike.then === "function";
	}
	module.exports = { isPromiseLike };
}));

// node_modules/avvio/lib/plugin.js
var require_plugin = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { EventEmitter } = (/* @__PURE__ */ __require())("node:events");
	const { inherits } = (/* @__PURE__ */ __require())("node:util");
	const { debug } = require_debug();
	const { createPromise } = require_create_promise();
	const { AVV_ERR_PLUGIN_EXEC_TIMEOUT } = require_errors();
	const { getPluginName } = require_get_plugin_name();
	const { isPromiseLike } = require_is_promise_like();
	function Plugin(queue, func, options, isAfter, timeout) {
		this.queue = queue;
		this.func = func;
		this.options = options;
		this.isAfter = isAfter;
		this.timeout = timeout;
		this.started = false;
		this.name = getPluginName(func, options);
		this.queue.pause();
		this._error = null;
		this.loaded = false;
		this._promise = null;
		this.startTime = null;
	}
	inherits(Plugin, EventEmitter);
	Plugin.prototype.setFunc = function(func) {
		this.func = func;
		this.name = getPluginName(func, this.options);
	};
	Plugin.prototype.exec = function(server, callback) {
		debug("exec", this.name);
		this.server = server;
		const func = this.func;
		const name = this.name;
		let completed = false;
		this.options = typeof this.options === "function" ? this.options(this.server) : this.options;
		let timer = null;
		const done = (execErr) => {
			if (completed) {
				debug("loading complete", name);
				return;
			}
			this._error = execErr;
			if (execErr) debug("exec errored", name);
			else debug("exec completed", name);
			completed = true;
			if (timer) clearTimeout(timer);
			callback(execErr);
		};
		if (this.timeout > 0) {
			debug("setting up timeout", name, this.timeout);
			timer = setTimeout(function() {
				debug("timed out", name);
				timer = null;
				const readyTimeoutErr = new AVV_ERR_PLUGIN_EXEC_TIMEOUT(name);
				readyTimeoutErr.fn = func;
				done(readyTimeoutErr);
			}, this.timeout);
		}
		this.started = true;
		this.startTime = Date.now();
		this.emit("start", this.server ? this.server.name : null, this.name, Date.now());
		const maybePromiseLike = func(this.server, this.options, done);
		if (isPromiseLike(maybePromiseLike)) {
			debug("exec: resolving promise", name);
			maybePromiseLike.then(() => process.nextTick(done), (e) => process.nextTick(done, e));
		} else if (func.length < 3) done();
	};
	Plugin.prototype.loadedSoFar = function() {
		debug("loadedSoFar", this.name);
		if (this.loaded) return Promise.resolve();
		const setup = () => {
			this.server.after((afterErr, callback) => {
				this._error = afterErr;
				this.queue.pause();
				if (this._promise) {
					if (afterErr) {
						debug("rejecting promise", this.name, afterErr);
						this._promise.reject(afterErr);
					} else {
						debug("resolving promise", this.name);
						this._promise.resolve();
					}
					this._promise = null;
				}
				process.nextTick(callback, afterErr);
			});
			this.queue.resume();
		};
		let res;
		if (!this._promise) {
			this._promise = createPromise();
			res = this._promise.promise;
			if (!this.server) this.on("start", setup);
			else setup();
		} else res = Promise.resolve();
		return res;
	};
	Plugin.prototype.enqueue = function(plugin, callback) {
		debug("enqueue", this.name, plugin.name);
		this.emit("enqueue", this.server ? this.server.name : null, this.name, Date.now());
		this.queue.push(plugin, callback);
	};
	Plugin.prototype.finish = function(err, callback) {
		debug("finish", this.name, err);
		const done = () => {
			if (this.loaded) return;
			debug("loaded", this.name);
			this.emit("loaded", this.server ? this.server.name : null, this.name, Date.now());
			this.loaded = true;
			callback(err);
		};
		if (err) {
			if (this._promise) {
				this._promise.reject(err);
				this._promise = null;
			}
			done();
			return;
		}
		const check = () => {
			debug("check", this.name, this.queue.length(), this.queue.running(), this._promise);
			if (this.queue.length() === 0 && this.queue.running() === 0) {
				if (this._promise) {
					const wrap = () => {
						debug("wrap");
						queueMicrotask(check);
					};
					this._promise.resolve();
					this._promise.promise.then(wrap, wrap);
					this._promise = null;
				} else done();
			} else {
				debug("delayed", this.name);
				this.queue.drain = () => {
					debug("drain", this.name);
					this.queue.drain = noop;
					queueMicrotask(check);
				};
			}
		};
		queueMicrotask(check);
		this.queue.resume();
	};
	function noop() {}
	module.exports = { Plugin };
}));

// node_modules/avvio/lib/validate-plugin.js
var require_validate_plugin = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { AVV_ERR_PLUGIN_NOT_VALID } = require_errors();
	function validatePlugin(maybePlugin) {
		if (!(maybePlugin && (typeof maybePlugin === "function" || typeof maybePlugin.then === "function"))) {
			if (Array.isArray(maybePlugin)) throw new AVV_ERR_PLUGIN_NOT_VALID("array");
			else if (maybePlugin === null) throw new AVV_ERR_PLUGIN_NOT_VALID("null");
			else throw new AVV_ERR_PLUGIN_NOT_VALID(typeof maybePlugin);
		}
	}
	module.exports = { validatePlugin };
}));

// node_modules/avvio/lib/is-bundled-or-typescript-plugin.js
var require_is_bundled_or_typescript_plugin = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	function isBundledOrTypescriptPlugin(maybeBundledOrTypescriptPlugin) {
		return maybeBundledOrTypescriptPlugin !== null && typeof maybeBundledOrTypescriptPlugin === "object" && typeof maybeBundledOrTypescriptPlugin.default === "function";
	}
	module.exports = { isBundledOrTypescriptPlugin };
}));

// node_modules/avvio/lib/thenify.js
var require_thenify = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { debug } = require_debug();
	const { kThenifyDoNotWrap } = require_symbols();
	function thenify() {
		if (this.booted) {
			debug("thenify returning undefined because we are already booted");
			return;
		}
		if (this[kThenifyDoNotWrap]) {
			this[kThenifyDoNotWrap] = false;
			return;
		}
		debug("thenify");
		return (resolve, reject) => {
			return this._loadRegistered().then(() => {
				this[kThenifyDoNotWrap] = true;
				return resolve(this._server);
			}, reject);
		};
	}
	module.exports = { thenify };
}));

// node_modules/avvio/lib/execute-with-thenable.js
var require_execute_with_thenable = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { isPromiseLike } = require_is_promise_like();
	const { kAvvio } = require_symbols();
	function executeWithThenable(func, args, callback) {
		let result;
		try {
			result = func.apply(func, args);
		} catch (error) {
			if (callback) process.nextTick(callback, error);
			return;
		}
		if (isPromiseLike(result) && !result[kAvvio]) result.then(() => process.nextTick(callback), (error) => process.nextTick(callback, error));
		else if (callback) process.nextTick(callback);
	}
	module.exports = { executeWithThenable };
}));

// node_modules/avvio/index.js
var require_avvio = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const fastq = require_queue();
	const EE = (/* @__PURE__ */ __require())("node:events").EventEmitter;
	const inherits = (/* @__PURE__ */ __require())("node:util").inherits;
	const { AVV_ERR_EXPOSE_ALREADY_DEFINED, AVV_ERR_CALLBACK_NOT_FN, AVV_ERR_ROOT_PLG_BOOTED, AVV_ERR_READY_TIMEOUT, AVV_ERR_ATTRIBUTE_ALREADY_DEFINED, AVV_ERR_PARENT_PLG_LOADED } = require_errors();
	const { kAvvio, kIsOnCloseHandler } = require_symbols();
	const { TimeTree } = require_time_tree();
	const { Plugin } = require_plugin();
	const { debug } = require_debug();
	const { validatePlugin } = require_validate_plugin();
	const { isBundledOrTypescriptPlugin } = require_is_bundled_or_typescript_plugin();
	const { isPromiseLike } = require_is_promise_like();
	const { thenify } = require_thenify();
	const { executeWithThenable } = require_execute_with_thenable();
	function Boot(server, opts, done) {
		if (typeof server === "function" && arguments.length === 1) {
			done = server;
			opts = {};
			server = null;
		}
		if (typeof opts === "function") {
			done = opts;
			opts = {};
		}
		opts = opts || {};
		opts.autostart = opts.autostart !== false;
		opts.timeout = Number(opts.timeout) || 0;
		opts.expose = opts.expose || {};
		if (!new.target) return new Boot(server, opts, done);
		this._server = server || this;
		this._opts = opts;
		if (server) this._expose();
		this._current = [];
		this._error = null;
		this._lastUsed = null;
		this.setMaxListeners(0);
		if (done) this.once("start", done);
		this.started = false;
		this.booted = false;
		this.pluginTree = new TimeTree();
		this._readyQ = fastq(this, callWithCbOrNextTick, 1);
		this._readyQ.pause();
		this._readyQ.drain = () => {
			this.emit("start");
			this._readyQ.drain = noop;
		};
		this._closeQ = fastq(this, closeWithCbOrNextTick, 1);
		this._closeQ.pause();
		this._closeQ.drain = () => {
			this.emit("close");
			this._closeQ.drain = noop;
		};
		this._doStart = null;
		const instance = this;
		this._root = new Plugin(fastq(this, this._loadPluginNextTick, 1), function root(server, opts, done) {
			instance._doStart = done;
			opts.autostart && instance.start();
		}, opts, false, 0);
		this._trackPluginLoading(this._root);
		this._loadPlugin(this._root, (err) => {
			debug("root plugin ready");
			try {
				this.emit("preReady");
				this._root = null;
			} catch (preReadyError) {
				err = err || this._error || preReadyError;
			}
			if (err) {
				this._error = err;
				if (this._readyQ.length() === 0) throw err;
			} else this.booted = true;
			this._readyQ.resume();
		});
	}
	inherits(Boot, EE);
	if ("asyncDispose" in Symbol) Boot.prototype[Symbol.asyncDispose] = function() {
		return new Promise((resolve, reject) => {
			this.close((err) => {
				if (err) return reject(err);
				resolve();
			});
		});
	};
	Boot.prototype.start = function() {
		this.started = true;
		process.nextTick(this._doStart);
		return this;
	};
	Boot.prototype.override = function(server, func, opts) {
		return server;
	};
	Boot.prototype[kAvvio] = true;
	Boot.prototype.use = function(plugin, opts) {
		this._lastUsed = this._addPlugin(plugin, opts, false);
		return this;
	};
	Boot.prototype._loadRegistered = function() {
		const plugin = this._current[0];
		if (!this.started && !this.booted) process.nextTick(() => this._root.queue.resume());
		if (!plugin) return Promise.resolve();
		return plugin.loadedSoFar();
	};
	Object.defineProperty(Boot.prototype, "then", { get: thenify });
	Boot.prototype._addPlugin = function(pluginFn, opts, isAfter) {
		if (isBundledOrTypescriptPlugin(pluginFn)) pluginFn = pluginFn.default;
		validatePlugin(pluginFn);
		opts = opts || {};
		if (this.booted) throw new AVV_ERR_ROOT_PLG_BOOTED();
		const current = this._current[0];
		let timeout = this._opts.timeout;
		if (!current.loaded && current.timeout > 0) {
			const delta = Date.now() - current.startTime;
			timeout = current.timeout - (delta + 3);
		}
		const plugin = new Plugin(fastq(this, this._loadPluginNextTick, 1), pluginFn, opts, isAfter, timeout);
		this._trackPluginLoading(plugin);
		if (current.loaded) throw new AVV_ERR_PARENT_PLG_LOADED(plugin.name, current.name);
		current.enqueue(plugin, (err) => {
			err && (this._error = err);
		});
		return plugin;
	};
	Boot.prototype._expose = function _expose() {
		const instance = this;
		const server = instance._server;
		const { use: useKey = "use", after: afterKey = "after", ready: readyKey = "ready", onClose: onCloseKey = "onClose", close: closeKey = "close" } = this._opts.expose;
		if (server[useKey]) throw new AVV_ERR_EXPOSE_ALREADY_DEFINED(useKey, "use");
		server[useKey] = function(fn, opts) {
			instance.use(fn, opts);
			return this;
		};
		if (server[afterKey]) throw new AVV_ERR_EXPOSE_ALREADY_DEFINED(afterKey, "after");
		server[afterKey] = function(func) {
			if (typeof func !== "function") return instance._loadRegistered();
			instance.after(encapsulateThreeParam(func, this));
			return this;
		};
		if (server[readyKey]) throw new AVV_ERR_EXPOSE_ALREADY_DEFINED(readyKey, "ready");
		server[readyKey] = function(func) {
			if (func && typeof func !== "function") throw new AVV_ERR_CALLBACK_NOT_FN(readyKey, typeof func);
			return instance.ready(func ? encapsulateThreeParam(func, this) : void 0);
		};
		if (server[onCloseKey]) throw new AVV_ERR_EXPOSE_ALREADY_DEFINED(onCloseKey, "onClose");
		server[onCloseKey] = function(func) {
			if (typeof func !== "function") throw new AVV_ERR_CALLBACK_NOT_FN(onCloseKey, typeof func);
			instance.onClose(encapsulateTwoParam(func, this));
			return this;
		};
		if (server[closeKey]) throw new AVV_ERR_EXPOSE_ALREADY_DEFINED(closeKey, "close");
		server[closeKey] = function(func) {
			if (func && typeof func !== "function") throw new AVV_ERR_CALLBACK_NOT_FN(closeKey, typeof func);
			if (func) {
				instance.close(encapsulateThreeParam(func, this));
				return this;
			}
			return instance.close();
		};
		if (server.then) throw new AVV_ERR_ATTRIBUTE_ALREADY_DEFINED("then");
		Object.defineProperty(server, "then", { get: thenify.bind(instance) });
		server[kAvvio] = true;
	};
	Boot.prototype.after = function(func) {
		if (!func) return this._loadRegistered();
		this._addPlugin(_after.bind(this), {}, true);
		function _after(s, opts, done) {
			callWithCbOrNextTick.call(this, func, done);
		}
		return this;
	};
	Boot.prototype.onClose = function(func) {
		if (typeof func !== "function") throw new AVV_ERR_CALLBACK_NOT_FN("onClose", typeof func);
		func[kIsOnCloseHandler] = true;
		this._closeQ.unshift(func, (err) => {
			err && (this._error = err);
		});
		return this;
	};
	Boot.prototype.close = function(func) {
		let promise;
		if (func) {
			if (typeof func !== "function") throw new AVV_ERR_CALLBACK_NOT_FN("close", typeof func);
		} else promise = new Promise(function(resolve, reject) {
			func = function(err) {
				if (err) return reject(err);
				resolve();
			};
		});
		this.ready(() => {
			this._error = null;
			this._closeQ.push(func);
			process.nextTick(this._closeQ.resume.bind(this._closeQ));
		});
		return promise;
	};
	Boot.prototype.ready = function(func) {
		if (func) {
			if (typeof func !== "function") throw new AVV_ERR_CALLBACK_NOT_FN("ready", typeof func);
			this._readyQ.push(func);
			queueMicrotask(this.start.bind(this));
			return;
		}
		return new Promise((resolve, reject) => {
			this._readyQ.push(readyPromiseCB);
			this.start();
			const relativeContext = this._current[0].server;
			function readyPromiseCB(err, context, done) {
				if (err) reject(err);
				else resolve(relativeContext);
				process.nextTick(done);
			}
		});
	};
	Boot.prototype._trackPluginLoading = function(plugin) {
		const parentName = this._current[0]?.name || null;
		plugin.once("start", (serverName, funcName, time) => {
			const nodeId = this.pluginTree.start(parentName || null, funcName, time);
			plugin.once("loaded", (serverName, funcName, time) => {
				this.pluginTree.stop(nodeId, time);
			});
		});
	};
	Boot.prototype.prettyPrint = function() {
		return this.pluginTree.prettyPrint();
	};
	Boot.prototype.toJSON = function() {
		return this.pluginTree.toJSON();
	};
	Boot.prototype._loadPlugin = function(plugin, callback) {
		const instance = this;
		if (isPromiseLike(plugin.func)) {
			plugin.func.then((fn) => {
				if (typeof fn.default === "function") fn = fn.default;
				plugin.setFunc(fn);
				this._loadPlugin(plugin, callback);
			}, callback);
			return;
		}
		const last = instance._current[0];
		instance._current.unshift(plugin);
		if (instance._error && !plugin.isAfter) {
			debug("skipping loading of plugin as instance errored and it is not an after", plugin.name);
			process.nextTick(execCallback);
			return;
		}
		let server = last?.server || instance._server;
		if (!plugin.isAfter) try {
			server = instance.override(server, plugin.func, plugin.options);
		} catch (overrideErr) {
			debug("override errored", plugin.name);
			return execCallback(overrideErr);
		}
		plugin.exec(server, execCallback);
		function execCallback(err) {
			plugin.finish(err, (err) => {
				instance._current.shift();
				callback(err);
			});
		}
	};
	Boot.prototype._loadPluginNextTick = function(plugin, callback) {
		process.nextTick(this._loadPlugin.bind(this), plugin, callback);
	};
	function noop() {}
	function callWithCbOrNextTick(func, cb) {
		const context = this._server;
		const err = this._error;
		this._error = null;
		if (func.length === 0) {
			this._error = err;
			executeWithThenable(func, [], cb);
		} else if (func.length === 1) executeWithThenable(func, [err], cb);
		else if (this._opts.timeout === 0) {
			let completed = false;
			const wrapCb = (err) => {
				if (completed) return;
				completed = true;
				this._error = err;
				process.nextTick(cb, this._error);
			};
			if (func.length === 2) func(err, wrapCb);
			else func(err, context, wrapCb);
		} else timeoutCall.call(this, func, err, context, cb);
	}
	function timeoutCall(func, rootErr, context, cb) {
		const name = func.unwrappedName ?? func.name;
		debug("setting up ready timeout", name, this._opts.timeout);
		let timer = setTimeout(() => {
			debug("timed out", name);
			timer = null;
			const toutErr = new AVV_ERR_READY_TIMEOUT(name);
			toutErr.fn = func;
			this._error = toutErr;
			cb(toutErr);
		}, this._opts.timeout);
		if (func.length === 2) func(rootErr, timeoutCb.bind(this));
		else func(rootErr, context, timeoutCb.bind(this));
		function timeoutCb(err) {
			if (timer) {
				clearTimeout(timer);
				timer = null;
				this._error = err;
				process.nextTick(cb, this._error);
			}
		}
	}
	function closeWithCbOrNextTick(func, cb) {
		const context = this._server;
		const isOnCloseHandler = func[kIsOnCloseHandler];
		if (func.length === 0 || func.length === 1) {
			let promise;
			if (isOnCloseHandler) promise = func(context);
			else promise = func(this._error);
			if (promise && typeof promise.then === "function") {
				debug("resolving close/onClose promise");
				promise.then(() => process.nextTick(cb), (e) => process.nextTick(cb, e));
			} else process.nextTick(cb);
		} else if (func.length === 2) {
			if (isOnCloseHandler) func(context, cb);
			else func(this._error, cb);
		} else if (isOnCloseHandler) func(context, cb);
		else func(this._error, context, cb);
	}
	function encapsulateTwoParam(func, that) {
		return _encapsulateTwoParam.bind(that);
		function _encapsulateTwoParam(context, cb) {
			let res;
			if (func.length === 0) {
				res = func();
				if (res?.then) res.then(function() {
					process.nextTick(cb);
				}, cb);
				else process.nextTick(cb);
			} else if (func.length === 1) {
				res = func(this);
				if (res?.then) res.then(function() {
					process.nextTick(cb);
				}, cb);
				else process.nextTick(cb);
			} else func(this, cb);
		}
	}
	function encapsulateThreeParam(func, that) {
		const wrapped = _encapsulateThreeParam.bind(that);
		wrapped.unwrappedName = func.name;
		return wrapped;
		function _encapsulateThreeParam(err, cb) {
			let res;
			/* c8 ignore next */
			if (!func)
 /* c8 ignore next */
			process.nextTick(cb);
			else if (func.length === 0) {
				res = func();
				if (res?.then) res.then(function() {
					process.nextTick(cb, err);
				}, cb);
				else process.nextTick(cb, err);
			} else if (func.length === 1) {
				res = func(err);
				if (res?.then) res.then(function() {
					process.nextTick(cb);
				}, cb);
				else process.nextTick(cb);
			} else if (func.length === 2) func(err, cb);
			else func(err, this, cb);
		}
	}
	module.exports = Boot;
}));

// node_modules/process-warning/index.js
var require_process_warning = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { format } = (/* @__PURE__ */ __require())("node:util");
	const kWarningFn = Symbol("process-warning.fn");
	const kWarningSpyData = Symbol("process-warning.spyData");
	function spyWarning(warning) {
		if (warning[kWarningSpyData] === null) {
			const warningFn = warning[kWarningFn];
			warning[kWarningFn] = function(a, b, c) {
				const args = [];
				if (c) args.push(a, b, c);
				else if (b) args.push(a, b);
				else if (a) args.push(a);
				warning[kWarningSpyData].calls.push({
					arguments: args,
					result: warningFn(a, b, c)
				});
			};
			const spyData = {
				calls: [],
				callCount() {
					return spyData.calls.length;
				},
				reset() {
					warning.emitted = false;
					spyData.calls.length = 0;
				},
				restore() {
					spyData.reset();
					warning[kWarningFn] = warningFn;
					warning[kWarningSpyData] = null;
				}
			};
			warning[kWarningSpyData] = spyData;
		}
		return warning[kWarningSpyData];
	}
	function createDeprecation(params) {
		return createWarning({
			...params,
			name: "DeprecationWarning"
		});
	}
	function createWarning({ name, code, message, unlimited = false } = {}) {
		if (!name) throw new Error("Warning name must not be empty");
		if (!code) throw new Error("Warning code must not be empty");
		if (!message) throw new Error("Warning message must not be empty");
		if (typeof unlimited !== "boolean") throw new Error("Warning opts.unlimited must be a boolean");
		code = code.toUpperCase();
		const warningFn = unlimited === true ? function(a, b, c) {
			warning.emitted = true;
			process.emitWarning(warning.format(a, b, c), warning.name, warning.code);
			return true;
		} : function(a, b, c) {
			if (warning.emitted === true && warning.unlimited !== true) return false;
			warning.emitted = true;
			process.emitWarning(warning.format(a, b, c), warning.name, warning.code);
			return true;
		};
		const warning = { [name]: function(a, b, c) {
			return warning[kWarningFn](a, b, c);
		} }[name];
		warning.emitted = false;
		warning.message = message;
		warning.unlimited = unlimited;
		warning.code = code;
		warning[kWarningFn] = warningFn;
		warning[kWarningSpyData] = null;
		warning.format = function(a, b, c) {
			let formatted;
			if (a && b && c) formatted = format(message, a, b, c);
			else if (a && b) formatted = format(message, a, b);
			else if (a) formatted = format(message, a);
			else formatted = message;
			return formatted;
		};
		return warning;
	}
	const out = {
		createWarning,
		createDeprecation,
		spyWarning
	};
	module.exports = out;
	module.exports.default = out;
	module.exports.processWarning = out;
}));

// node_modules/toad-cache/dist/toad-cache.cjs
var require_toad_cache = /* @__PURE__ */ __commonJSMin(((exports) => {
	function validateCacheParams(max, ttlInMsecs) {
		if (typeof max !== "number" || !Number.isInteger(max) || max < 0) throw new Error("Invalid max value");
		if (typeof ttlInMsecs !== "number" || !Number.isInteger(ttlInMsecs) || ttlInMsecs < 0) throw new Error("Invalid ttl value");
	}
	var FifoMap = class {
		constructor(max = 1e3, ttlInMsecs = 0) {
			validateCacheParams(max, ttlInMsecs);
			this.first = null;
			this.items = /* @__PURE__ */ new Map();
			this.last = null;
			this.max = max;
			this.ttl = ttlInMsecs;
		}
		get size() {
			return this.items.size;
		}
		clear() {
			this.items.clear();
			this.first = null;
			this.last = null;
		}
		delete(key) {
			const deletedItem = this.items.get(key);
			if (deletedItem !== void 0) {
				this.items.delete(key);
				if (deletedItem.prev !== null) deletedItem.prev.next = deletedItem.next;
				if (deletedItem.next !== null) deletedItem.next.prev = deletedItem.prev;
				if (this.first === deletedItem) this.first = deletedItem.next;
				if (this.last === deletedItem) this.last = deletedItem.prev;
			}
		}
		deleteMany(keys) {
			for (var i = 0; i < keys.length; i++) this.delete(keys[i]);
		}
		evict() {
			if (this.size > 0) {
				const item = this.first;
				this.items.delete(item.key);
				if (this.size === 0) {
					this.first = null;
					this.last = null;
				} else {
					this.first = item.next;
					this.first.prev = null;
				}
			}
		}
		expiresAt(key) {
			const item = this.items.get(key);
			if (item !== void 0) return item.expiry;
		}
		get(key) {
			const item = this.items.get(key);
			if (item !== void 0) {
				if (this.ttl > 0 && item.expiry <= Date.now()) {
					this.delete(key);
					return;
				}
				return item.value;
			}
		}
		getMany(keys) {
			const result = new Array(keys.length);
			for (var i = 0; i < keys.length; i++) result[i] = this.get(keys[i]);
			return result;
		}
		keys() {
			return this.items.keys();
		}
		set(key, value) {
			const existing = this.items.get(key);
			if (existing !== void 0) {
				existing.value = value;
				existing.expiry = this.ttl > 0 ? Date.now() + this.ttl : this.ttl;
				return;
			}
			if (this.max > 0 && this.size >= this.max) this.evict();
			const item = {
				expiry: this.ttl > 0 ? Date.now() + this.ttl : this.ttl,
				key,
				prev: this.last,
				next: null,
				value
			};
			this.items.set(key, item);
			if (this.size === 1) this.first = item;
			else this.last.next = item;
			this.last = item;
		}
	};
	var FifoObject = class {
		constructor(max = 1e3, ttlInMsecs = 0) {
			validateCacheParams(max, ttlInMsecs);
			this.first = null;
			this.items = Object.create(null);
			this.last = null;
			this.size = 0;
			this.max = max;
			this.ttl = ttlInMsecs;
		}
		clear() {
			this.items = Object.create(null);
			this.first = null;
			this.last = null;
			this.size = 0;
		}
		delete(key) {
			const deletedItem = this.items[key];
			if (deletedItem !== void 0) {
				delete this.items[key];
				this.size--;
				if (deletedItem.prev !== null) deletedItem.prev.next = deletedItem.next;
				if (deletedItem.next !== null) deletedItem.next.prev = deletedItem.prev;
				if (this.first === deletedItem) this.first = deletedItem.next;
				if (this.last === deletedItem) this.last = deletedItem.prev;
			}
		}
		deleteMany(keys) {
			for (var i = 0; i < keys.length; i++) this.delete(keys[i]);
		}
		evict() {
			if (this.size > 0) {
				const item = this.first;
				delete this.items[item.key];
				if (--this.size === 0) {
					this.first = null;
					this.last = null;
				} else {
					this.first = item.next;
					this.first.prev = null;
				}
			}
		}
		expiresAt(key) {
			const item = this.items[key];
			if (item !== void 0) return item.expiry;
		}
		get(key) {
			const item = this.items[key];
			if (item !== void 0) {
				if (this.ttl > 0 && item.expiry <= Date.now()) {
					this.delete(key);
					return;
				}
				return item.value;
			}
		}
		getMany(keys) {
			const result = new Array(keys.length);
			for (var i = 0; i < keys.length; i++) result[i] = this.get(keys[i]);
			return result;
		}
		keys() {
			return Object.keys(this.items);
		}
		set(key, value) {
			const existing = this.items[key];
			if (existing !== void 0) {
				existing.value = value;
				existing.expiry = this.ttl > 0 ? Date.now() + this.ttl : this.ttl;
				return;
			}
			if (this.max > 0 && this.size >= this.max) this.evict();
			const item = {
				expiry: this.ttl > 0 ? Date.now() + this.ttl : this.ttl,
				key,
				prev: this.last,
				next: null,
				value
			};
			this.items[key] = item;
			if (++this.size === 1) this.first = item;
			else this.last.next = item;
			this.last = item;
		}
	};
	function createEmptyStatisticsRecord() {
		return {
			cacheSize: 0,
			hits: 0,
			falsyHits: 0,
			emptyHits: 0,
			misses: 0,
			expirations: 0,
			evictions: 0,
			invalidateOne: 0,
			invalidateAll: 0,
			sets: 0
		};
	}
	var HitStatisticsRecord = class {
		constructor() {
			this.records = {};
		}
		initForCache(cacheId, currentTimeStamp) {
			this.records[cacheId] = { [currentTimeStamp]: createEmptyStatisticsRecord() };
		}
		resetForCache(cacheId) {
			if (!this.records[cacheId]) return;
			for (let key of Object.keys(this.records[cacheId])) this.records[cacheId][key] = createEmptyStatisticsRecord();
		}
		getStatistics() {
			return this.records;
		}
	};
	var LruMap = class {
		constructor(max = 1e3, ttlInMsecs = 0) {
			validateCacheParams(max, ttlInMsecs);
			this.first = null;
			this.items = /* @__PURE__ */ new Map();
			this.last = null;
			this.max = max;
			this.ttl = ttlInMsecs;
		}
		get size() {
			return this.items.size;
		}
		bumpLru(item) {
			if (this.last === item) return;
			const last = this.last;
			const next = item.next;
			const prev = item.prev;
			if (this.first === item) this.first = next;
			item.next = null;
			item.prev = last;
			last.next = item;
			if (prev !== null) prev.next = next;
			/* v8 ignore next 3 -- next is always non-null here: the early return above guarantees item !== this.last in a well-formed list */
			if (next !== null) next.prev = prev;
			this.last = item;
		}
		clear() {
			this.items.clear();
			this.first = null;
			this.last = null;
		}
		delete(key) {
			const item = this.items.get(key);
			if (item !== void 0) {
				this.items.delete(key);
				if (item.prev !== null) item.prev.next = item.next;
				if (item.next !== null) item.next.prev = item.prev;
				if (this.first === item) this.first = item.next;
				if (this.last === item) this.last = item.prev;
			}
		}
		deleteMany(keys) {
			for (var i = 0; i < keys.length; i++) this.delete(keys[i]);
		}
		evict() {
			if (this.size > 0) {
				const item = this.first;
				this.items.delete(item.key);
				if (this.size === 0) {
					this.first = null;
					this.last = null;
				} else {
					this.first = item.next;
					this.first.prev = null;
				}
			}
		}
		expiresAt(key) {
			const item = this.items.get(key);
			if (item !== void 0) return item.expiry;
		}
		get(key) {
			const item = this.items.get(key);
			if (item !== void 0) {
				if (this.ttl > 0 && item.expiry <= Date.now()) {
					this.delete(key);
					return;
				}
				this.bumpLru(item);
				return item.value;
			}
		}
		getMany(keys) {
			const result = new Array(keys.length);
			for (var i = 0; i < keys.length; i++) result[i] = this.get(keys[i]);
			return result;
		}
		keys() {
			return this.items.keys();
		}
		set(key, value) {
			const existing = this.items.get(key);
			if (existing !== void 0) {
				existing.value = value;
				existing.expiry = this.ttl > 0 ? Date.now() + this.ttl : this.ttl;
				this.bumpLru(existing);
				return;
			}
			if (this.max > 0 && this.size >= this.max) this.evict();
			const item = {
				expiry: this.ttl > 0 ? Date.now() + this.ttl : this.ttl,
				key,
				prev: this.last,
				next: null,
				value
			};
			this.items.set(key, item);
			if (this.size === 1) this.first = item;
			else this.last.next = item;
			this.last = item;
		}
	};
	var LruObject = class {
		constructor(max = 1e3, ttlInMsecs = 0) {
			validateCacheParams(max, ttlInMsecs);
			this.first = null;
			this.items = Object.create(null);
			this.last = null;
			this.size = 0;
			this.max = max;
			this.ttl = ttlInMsecs;
		}
		bumpLru(item) {
			if (this.last === item) return;
			const last = this.last;
			const next = item.next;
			const prev = item.prev;
			if (this.first === item) this.first = next;
			item.next = null;
			item.prev = last;
			last.next = item;
			if (prev !== null) prev.next = next;
			/* v8 ignore next 3 -- next is always non-null here: the early return above guarantees item !== this.last in a well-formed list */
			if (next !== null) next.prev = prev;
			this.last = item;
		}
		clear() {
			this.items = Object.create(null);
			this.first = null;
			this.last = null;
			this.size = 0;
		}
		delete(key) {
			const item = this.items[key];
			if (item !== void 0) {
				delete this.items[key];
				this.size--;
				if (item.prev !== null) item.prev.next = item.next;
				if (item.next !== null) item.next.prev = item.prev;
				if (this.first === item) this.first = item.next;
				if (this.last === item) this.last = item.prev;
			}
		}
		deleteMany(keys) {
			for (var i = 0; i < keys.length; i++) this.delete(keys[i]);
		}
		evict() {
			if (this.size > 0) {
				const item = this.first;
				delete this.items[item.key];
				if (--this.size === 0) {
					this.first = null;
					this.last = null;
				} else {
					this.first = item.next;
					this.first.prev = null;
				}
			}
		}
		expiresAt(key) {
			const item = this.items[key];
			if (item !== void 0) return item.expiry;
		}
		get(key) {
			const item = this.items[key];
			if (item !== void 0) {
				if (this.ttl > 0 && item.expiry <= Date.now()) {
					this.delete(key);
					return;
				}
				this.bumpLru(item);
				return item.value;
			}
		}
		getMany(keys) {
			const result = new Array(keys.length);
			for (var i = 0; i < keys.length; i++) result[i] = this.get(keys[i]);
			return result;
		}
		keys() {
			return Object.keys(this.items);
		}
		set(key, value) {
			const existing = this.items[key];
			if (existing !== void 0) {
				existing.value = value;
				existing.expiry = this.ttl > 0 ? Date.now() + this.ttl : this.ttl;
				this.bumpLru(existing);
				return;
			}
			if (this.max > 0 && this.size >= this.max) this.evict();
			const item = {
				expiry: this.ttl > 0 ? Date.now() + this.ttl : this.ttl,
				key,
				prev: this.last,
				next: null,
				value
			};
			this.items[key] = item;
			if (++this.size === 1) this.first = item;
			else this.last.next = item;
			this.last = item;
		}
	};
	function getTimestamp(date) {
		return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, "0")}-${date.getDate().toString().padStart(2, "0")}`;
	}
	var HitStatistics = class {
		constructor(cacheId, statisticTtlInHours, globalStatisticsRecord) {
			this.cacheId = cacheId;
			this.statisticTtlInHours = statisticTtlInHours;
			this.collectionStart = /* @__PURE__ */ new Date();
			this.currentTimeStamp = getTimestamp(this.collectionStart);
			this.archiveAfter = this.collectionStart.getTime() + this.statisticTtlInHours * 36e5;
			this.records = globalStatisticsRecord || new HitStatisticsRecord();
			this.records.initForCache(this.cacheId, this.currentTimeStamp);
		}
		get currentRecord() {
			const cacheRecords = this.records.records[this.cacheId];
			/* c8 ignore next 3 */
			if (!cacheRecords[this.currentTimeStamp]) cacheRecords[this.currentTimeStamp] = createEmptyStatisticsRecord();
			return cacheRecords[this.currentTimeStamp];
		}
		/* v8 ignore next 3 -- kept for compatibility, no longer used internally */
		hoursPassed() {
			return (Date.now() - this.collectionStart) / 1e3 / 60 / 60;
		}
		addHit() {
			this.archiveIfNeeded();
			this.currentRecord.hits++;
		}
		addFalsyHit() {
			this.archiveIfNeeded();
			this.currentRecord.falsyHits++;
		}
		addEmptyHit() {
			this.archiveIfNeeded();
			this.currentRecord.emptyHits++;
		}
		addMiss() {
			this.archiveIfNeeded();
			this.currentRecord.misses++;
		}
		addEviction() {
			this.archiveIfNeeded();
			this.currentRecord.evictions++;
		}
		setCacheSize(currentSize) {
			this.archiveIfNeeded();
			this.currentRecord.cacheSize = currentSize;
		}
		addExpiration() {
			this.archiveIfNeeded();
			this.currentRecord.expirations++;
		}
		addSet() {
			this.archiveIfNeeded();
			this.currentRecord.sets++;
		}
		addInvalidateOne() {
			this.archiveIfNeeded();
			this.currentRecord.invalidateOne++;
		}
		addInvalidateAll() {
			this.archiveIfNeeded();
			this.currentRecord.invalidateAll++;
		}
		getStatistics() {
			return this.records.getStatistics();
		}
		archiveIfNeeded() {
			if (Date.now() >= this.archiveAfter) {
				this.collectionStart = /* @__PURE__ */ new Date();
				this.currentTimeStamp = getTimestamp(this.collectionStart);
				this.archiveAfter = this.collectionStart.getTime() + this.statisticTtlInHours * 36e5;
				this.records.initForCache(this.cacheId, this.currentTimeStamp);
			}
		}
	};
	var LruObjectHitStatistics = class extends LruObject {
		constructor(max, ttlInMsecs, cacheId, globalStatisticsRecord, statisticTtlInHours) {
			super(max, ttlInMsecs);
			if (!cacheId) throw new Error("Cache id is mandatory");
			this.hitStatistics = new HitStatistics(cacheId, statisticTtlInHours !== void 0 ? statisticTtlInHours : 24, globalStatisticsRecord);
		}
		getStatistics() {
			return this.hitStatistics.getStatistics();
		}
		set(key, value) {
			super.set(key, value);
			this.hitStatistics.addSet();
			this.hitStatistics.setCacheSize(this.size);
		}
		evict() {
			const hadItems = this.size > 0;
			super.evict();
			if (hadItems) this.hitStatistics.addEviction();
			this.hitStatistics.setCacheSize(this.size);
		}
		delete(key, isExpiration = false) {
			const existed = this.items[key] !== void 0;
			super.delete(key);
			if (existed && !isExpiration) this.hitStatistics.addInvalidateOne();
			this.hitStatistics.setCacheSize(this.size);
		}
		clear() {
			super.clear();
			this.hitStatistics.addInvalidateAll();
			this.hitStatistics.setCacheSize(this.size);
		}
		get(key) {
			const item = this.items[key];
			if (item !== void 0) {
				if (this.ttl > 0 && item.expiry <= Date.now()) {
					this.delete(key, true);
					this.hitStatistics.addExpiration();
					return;
				}
				this.bumpLru(item);
				if (!item.value) {
					this.hitStatistics.addFalsyHit();
					if (item.value === void 0 || item.value === null || item.value === "") this.hitStatistics.addEmptyHit();
				}
				this.hitStatistics.addHit();
				return item.value;
			}
			this.hitStatistics.addMiss();
		}
	};
	exports.Fifo = FifoObject;
	exports.FifoMap = FifoMap;
	exports.FifoObject = FifoObject;
	exports.HitStatisticsRecord = HitStatisticsRecord;
	exports.Lru = LruObject;
	exports.LruHitStatistics = LruObjectHitStatistics;
	exports.LruMap = LruMap;
	exports.LruObject = LruObject;
	exports.LruObjectHitStatistics = LruObjectHitStatistics;
}));

// node_modules/fastify/lib/config-validator.js
/* c8 ignore start */
var require_config_validator$1 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	module.exports = validate10;
	module.exports.default = validate10;
	const schema11 = {
		"type": "object",
		"additionalProperties": false,
		"properties": {
			"connectionTimeout": {
				"type": "integer",
				"default": 0
			},
			"keepAliveTimeout": {
				"type": "integer",
				"default": 72e3
			},
			"forceCloseConnections": { "oneOf": [{
				"type": "string",
				"pattern": "idle"
			}, { "type": "boolean" }] },
			"maxRequestsPerSocket": {
				"type": "integer",
				"default": 0,
				"nullable": true
			},
			"requestTimeout": {
				"type": "integer",
				"default": 0
			},
			"handlerTimeout": {
				"type": "integer",
				"maximum": 0x7fffffff,
				"default": 0
			},
			"bodyLimit": {
				"type": "integer",
				"default": 1048576
			},
			"caseSensitive": {
				"type": "boolean",
				"default": true
			},
			"allowUnsafeRegex": {
				"type": "boolean",
				"default": false
			},
			"http2": { "type": "boolean" },
			"https": {
				"if": { "not": { "oneOf": [
					{ "type": "boolean" },
					{ "type": "null" },
					{
						"type": "object",
						"additionalProperties": false,
						"required": ["allowHTTP1"],
						"properties": { "allowHTTP1": { "type": "boolean" } }
					}
				] } },
				"then": { "setDefaultValue": true }
			},
			"ignoreTrailingSlash": {
				"type": "boolean",
				"default": false
			},
			"ignoreDuplicateSlashes": {
				"type": "boolean",
				"default": false
			},
			"disableRequestLogging": { "default": false },
			"maxParamLength": {
				"type": "integer",
				"default": 100
			},
			"onProtoPoisoning": {
				"type": "string",
				"default": "error"
			},
			"onConstructorPoisoning": {
				"type": "string",
				"default": "error"
			},
			"pluginTimeout": {
				"type": "integer",
				"default": 1e4
			},
			"requestIdHeader": {
				"anyOf": [{ "type": "boolean" }, { "type": "string" }],
				"default": false
			},
			"requestIdLogLabel": {
				"type": "string",
				"default": "reqId"
			},
			"http2SessionTimeout": {
				"type": "integer",
				"default": 72e3
			},
			"exposeHeadRoutes": {
				"type": "boolean",
				"default": true
			},
			"useSemicolonDelimiter": {
				"type": "boolean",
				"default": false
			},
			"routerOptions": {
				"type": "object",
				"additionalProperties": true,
				"properties": {
					"caseSensitive": { "type": "boolean" },
					"compile": {
						"type": "boolean",
						"default": false
					},
					"ignoreTrailingSlash": {
						"type": "boolean",
						"default": false
					},
					"ignoreDuplicateSlashes": {
						"type": "boolean",
						"default": false
					},
					"maxParamLength": {
						"type": "integer",
						"default": 100
					},
					"allowUnsafeRegex": {
						"type": "boolean",
						"default": false
					},
					"useSemicolonDelimiter": {
						"type": "boolean",
						"default": false
					}
				}
			},
			"constraints": {
				"type": "object",
				"additionalProperties": {
					"type": "object",
					"required": [
						"name",
						"storage",
						"validate",
						"deriveConstraint"
					],
					"additionalProperties": true,
					"properties": {
						"name": { "type": "string" },
						"storage": {},
						"validate": {},
						"deriveConstraint": {}
					}
				}
			}
		}
	};
	const func2 = Object.prototype.hasOwnProperty;
	const pattern0 = new RegExp("idle", "u");
	function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
		let vErrors = null;
		let errors = 0;
		if (errors === 0) {
			if (data && typeof data == "object" && !Array.isArray(data)) {
				if (data.connectionTimeout === void 0) data.connectionTimeout = 0;
				if (data.keepAliveTimeout === void 0) data.keepAliveTimeout = 72e3;
				if (data.maxRequestsPerSocket === void 0) data.maxRequestsPerSocket = 0;
				if (data.requestTimeout === void 0) data.requestTimeout = 0;
				if (data.handlerTimeout === void 0) data.handlerTimeout = 0;
				if (data.bodyLimit === void 0) data.bodyLimit = 1048576;
				if (data.caseSensitive === void 0) data.caseSensitive = true;
				if (data.allowUnsafeRegex === void 0) data.allowUnsafeRegex = false;
				if (data.ignoreTrailingSlash === void 0) data.ignoreTrailingSlash = false;
				if (data.ignoreDuplicateSlashes === void 0) data.ignoreDuplicateSlashes = false;
				if (data.disableRequestLogging === void 0) data.disableRequestLogging = false;
				if (data.maxParamLength === void 0) data.maxParamLength = 100;
				if (data.onProtoPoisoning === void 0) data.onProtoPoisoning = "error";
				if (data.onConstructorPoisoning === void 0) data.onConstructorPoisoning = "error";
				if (data.pluginTimeout === void 0) data.pluginTimeout = 1e4;
				if (data.requestIdHeader === void 0) data.requestIdHeader = false;
				if (data.requestIdLogLabel === void 0) data.requestIdLogLabel = "reqId";
				if (data.http2SessionTimeout === void 0) data.http2SessionTimeout = 72e3;
				if (data.exposeHeadRoutes === void 0) data.exposeHeadRoutes = true;
				if (data.useSemicolonDelimiter === void 0) data.useSemicolonDelimiter = false;
				const _errs1 = errors;
				for (const key0 in data) if (!func2.call(schema11.properties, key0)) delete data[key0];
				if (_errs1 === errors) {
					let data0 = data.connectionTimeout;
					const _errs2 = errors;
					if (!(typeof data0 == "number" && !(data0 % 1) && !isNaN(data0) && isFinite(data0))) {
						let dataType0 = typeof data0;
						let coerced0 = void 0;
						if (!(coerced0 !== void 0)) {
							if (dataType0 === "boolean" || data0 === null || dataType0 === "string" && data0 && data0 == +data0 && !(data0 % 1)) coerced0 = +data0;
							else {
								validate10.errors = [{
									instancePath: instancePath + "/connectionTimeout",
									schemaPath: "#/properties/connectionTimeout/type",
									keyword: "type",
									params: { type: "integer" },
									message: "must be integer"
								}];
								return false;
							}
						}
						if (coerced0 !== void 0) {
							data0 = coerced0;
							if (data !== void 0) data["connectionTimeout"] = coerced0;
						}
					}
					var valid0 = _errs2 === errors;
					if (valid0) {
						let data1 = data.keepAliveTimeout;
						const _errs4 = errors;
						if (!(typeof data1 == "number" && !(data1 % 1) && !isNaN(data1) && isFinite(data1))) {
							let dataType1 = typeof data1;
							let coerced1 = void 0;
							if (!(coerced1 !== void 0)) {
								if (dataType1 === "boolean" || data1 === null || dataType1 === "string" && data1 && data1 == +data1 && !(data1 % 1)) coerced1 = +data1;
								else {
									validate10.errors = [{
										instancePath: instancePath + "/keepAliveTimeout",
										schemaPath: "#/properties/keepAliveTimeout/type",
										keyword: "type",
										params: { type: "integer" },
										message: "must be integer"
									}];
									return false;
								}
							}
							if (coerced1 !== void 0) {
								data1 = coerced1;
								if (data !== void 0) data["keepAliveTimeout"] = coerced1;
							}
						}
						var valid0 = _errs4 === errors;
						if (valid0) {
							if (data.forceCloseConnections !== void 0) {
								let data2 = data.forceCloseConnections;
								const _errs6 = errors;
								const _errs7 = errors;
								let valid1 = false;
								let passing0 = null;
								const _errs8 = errors;
								if (typeof data2 !== "string") {
									let dataType2 = typeof data2;
									let coerced2 = void 0;
									if (!(coerced2 !== void 0)) {
										if (dataType2 == "number" || dataType2 == "boolean") coerced2 = "" + data2;
										else if (data2 === null) coerced2 = "";
										else {
											const err0 = {
												instancePath: instancePath + "/forceCloseConnections",
												schemaPath: "#/properties/forceCloseConnections/oneOf/0/type",
												keyword: "type",
												params: { type: "string" },
												message: "must be string"
											};
											if (vErrors === null) vErrors = [err0];
											else vErrors.push(err0);
											errors++;
										}
									}
									if (coerced2 !== void 0) {
										data2 = coerced2;
										if (data !== void 0) data["forceCloseConnections"] = coerced2;
									}
								}
								if (errors === _errs8) {
									if (typeof data2 === "string") {
										if (!pattern0.test(data2)) {
											const err1 = {
												instancePath: instancePath + "/forceCloseConnections",
												schemaPath: "#/properties/forceCloseConnections/oneOf/0/pattern",
												keyword: "pattern",
												params: { pattern: "idle" },
												message: "must match pattern \"idle\""
											};
											if (vErrors === null) vErrors = [err1];
											else vErrors.push(err1);
											errors++;
										}
									}
								}
								var _valid0 = _errs8 === errors;
								if (_valid0) {
									valid1 = true;
									passing0 = 0;
								}
								const _errs10 = errors;
								if (typeof data2 !== "boolean") {
									let coerced3 = void 0;
									if (!(coerced3 !== void 0)) {
										if (data2 === "false" || data2 === 0 || data2 === null) coerced3 = false;
										else if (data2 === "true" || data2 === 1) coerced3 = true;
										else {
											const err2 = {
												instancePath: instancePath + "/forceCloseConnections",
												schemaPath: "#/properties/forceCloseConnections/oneOf/1/type",
												keyword: "type",
												params: { type: "boolean" },
												message: "must be boolean"
											};
											if (vErrors === null) vErrors = [err2];
											else vErrors.push(err2);
											errors++;
										}
									}
									if (coerced3 !== void 0) {
										data2 = coerced3;
										if (data !== void 0) data["forceCloseConnections"] = coerced3;
									}
								}
								var _valid0 = _errs10 === errors;
								if (_valid0 && valid1) {
									valid1 = false;
									passing0 = [passing0, 1];
								} else if (_valid0) {
									valid1 = true;
									passing0 = 1;
								}
								if (!valid1) {
									const err3 = {
										instancePath: instancePath + "/forceCloseConnections",
										schemaPath: "#/properties/forceCloseConnections/oneOf",
										keyword: "oneOf",
										params: { passingSchemas: passing0 },
										message: "must match exactly one schema in oneOf"
									};
									if (vErrors === null) vErrors = [err3];
									else vErrors.push(err3);
									errors++;
									validate10.errors = vErrors;
									return false;
								} else {
									errors = _errs7;
									if (vErrors !== null) {
										if (_errs7) vErrors.length = _errs7;
										else vErrors = null;
									}
								}
								var valid0 = _errs6 === errors;
							} else var valid0 = true;
							if (valid0) {
								let data3 = data.maxRequestsPerSocket;
								const _errs12 = errors;
								if (!(typeof data3 == "number" && !(data3 % 1) && !isNaN(data3) && isFinite(data3)) && data3 !== null) {
									let dataType4 = typeof data3;
									let coerced4 = void 0;
									if (!(coerced4 !== void 0)) {
										if (dataType4 === "boolean" || data3 === null || dataType4 === "string" && data3 && data3 == +data3 && !(data3 % 1)) coerced4 = +data3;
										else if (data3 === "" || data3 === 0 || data3 === false) coerced4 = null;
										else {
											validate10.errors = [{
												instancePath: instancePath + "/maxRequestsPerSocket",
												schemaPath: "#/properties/maxRequestsPerSocket/type",
												keyword: "type",
												params: { type: "integer" },
												message: "must be integer"
											}];
											return false;
										}
									}
									if (coerced4 !== void 0) {
										data3 = coerced4;
										if (data !== void 0) data["maxRequestsPerSocket"] = coerced4;
									}
								}
								var valid0 = _errs12 === errors;
								if (valid0) {
									let data4 = data.requestTimeout;
									const _errs15 = errors;
									if (!(typeof data4 == "number" && !(data4 % 1) && !isNaN(data4) && isFinite(data4))) {
										let dataType5 = typeof data4;
										let coerced5 = void 0;
										if (!(coerced5 !== void 0)) {
											if (dataType5 === "boolean" || data4 === null || dataType5 === "string" && data4 && data4 == +data4 && !(data4 % 1)) coerced5 = +data4;
											else {
												validate10.errors = [{
													instancePath: instancePath + "/requestTimeout",
													schemaPath: "#/properties/requestTimeout/type",
													keyword: "type",
													params: { type: "integer" },
													message: "must be integer"
												}];
												return false;
											}
										}
										if (coerced5 !== void 0) {
											data4 = coerced5;
											if (data !== void 0) data["requestTimeout"] = coerced5;
										}
									}
									var valid0 = _errs15 === errors;
									if (valid0) {
										let data5 = data.handlerTimeout;
										const _errs17 = errors;
										if (!(typeof data5 == "number" && !(data5 % 1) && !isNaN(data5) && isFinite(data5))) {
											let dataType6 = typeof data5;
											let coerced6 = void 0;
											if (!(coerced6 !== void 0)) {
												if (dataType6 === "boolean" || data5 === null || dataType6 === "string" && data5 && data5 == +data5 && !(data5 % 1)) coerced6 = +data5;
												else {
													validate10.errors = [{
														instancePath: instancePath + "/handlerTimeout",
														schemaPath: "#/properties/handlerTimeout/type",
														keyword: "type",
														params: { type: "integer" },
														message: "must be integer"
													}];
													return false;
												}
											}
											if (coerced6 !== void 0) {
												data5 = coerced6;
												if (data !== void 0) data["handlerTimeout"] = coerced6;
											}
										}
										if (errors === _errs17) {
											if (typeof data5 == "number" && isFinite(data5)) {
												if (data5 > 0x7fffffff || isNaN(data5)) {
													validate10.errors = [{
														instancePath: instancePath + "/handlerTimeout",
														schemaPath: "#/properties/handlerTimeout/maximum",
														keyword: "maximum",
														params: {
															comparison: "<=",
															limit: 0x7fffffff
														},
														message: "must be <= 2147483647"
													}];
													return false;
												}
											}
										}
										var valid0 = _errs17 === errors;
										if (valid0) {
											let data6 = data.bodyLimit;
											const _errs19 = errors;
											if (!(typeof data6 == "number" && !(data6 % 1) && !isNaN(data6) && isFinite(data6))) {
												let dataType7 = typeof data6;
												let coerced7 = void 0;
												if (!(coerced7 !== void 0)) {
													if (dataType7 === "boolean" || data6 === null || dataType7 === "string" && data6 && data6 == +data6 && !(data6 % 1)) coerced7 = +data6;
													else {
														validate10.errors = [{
															instancePath: instancePath + "/bodyLimit",
															schemaPath: "#/properties/bodyLimit/type",
															keyword: "type",
															params: { type: "integer" },
															message: "must be integer"
														}];
														return false;
													}
												}
												if (coerced7 !== void 0) {
													data6 = coerced7;
													if (data !== void 0) data["bodyLimit"] = coerced7;
												}
											}
											var valid0 = _errs19 === errors;
											if (valid0) {
												let data7 = data.caseSensitive;
												const _errs21 = errors;
												if (typeof data7 !== "boolean") {
													let coerced8 = void 0;
													if (!(coerced8 !== void 0)) {
														if (data7 === "false" || data7 === 0 || data7 === null) coerced8 = false;
														else if (data7 === "true" || data7 === 1) coerced8 = true;
														else {
															validate10.errors = [{
																instancePath: instancePath + "/caseSensitive",
																schemaPath: "#/properties/caseSensitive/type",
																keyword: "type",
																params: { type: "boolean" },
																message: "must be boolean"
															}];
															return false;
														}
													}
													if (coerced8 !== void 0) {
														data7 = coerced8;
														if (data !== void 0) data["caseSensitive"] = coerced8;
													}
												}
												var valid0 = _errs21 === errors;
												if (valid0) {
													let data8 = data.allowUnsafeRegex;
													const _errs23 = errors;
													if (typeof data8 !== "boolean") {
														let coerced9 = void 0;
														if (!(coerced9 !== void 0)) {
															if (data8 === "false" || data8 === 0 || data8 === null) coerced9 = false;
															else if (data8 === "true" || data8 === 1) coerced9 = true;
															else {
																validate10.errors = [{
																	instancePath: instancePath + "/allowUnsafeRegex",
																	schemaPath: "#/properties/allowUnsafeRegex/type",
																	keyword: "type",
																	params: { type: "boolean" },
																	message: "must be boolean"
																}];
																return false;
															}
														}
														if (coerced9 !== void 0) {
															data8 = coerced9;
															if (data !== void 0) data["allowUnsafeRegex"] = coerced9;
														}
													}
													var valid0 = _errs23 === errors;
													if (valid0) {
														if (data.http2 !== void 0) {
															let data9 = data.http2;
															const _errs25 = errors;
															if (typeof data9 !== "boolean") {
																let coerced10 = void 0;
																if (!(coerced10 !== void 0)) {
																	if (data9 === "false" || data9 === 0 || data9 === null) coerced10 = false;
																	else if (data9 === "true" || data9 === 1) coerced10 = true;
																	else {
																		validate10.errors = [{
																			instancePath: instancePath + "/http2",
																			schemaPath: "#/properties/http2/type",
																			keyword: "type",
																			params: { type: "boolean" },
																			message: "must be boolean"
																		}];
																		return false;
																	}
																}
																if (coerced10 !== void 0) {
																	data9 = coerced10;
																	if (data !== void 0) data["http2"] = coerced10;
																}
															}
															var valid0 = _errs25 === errors;
														} else var valid0 = true;
														if (valid0) {
															if (data.https !== void 0) {
																let data10 = data.https;
																const _errs27 = errors;
																const _errs28 = errors;
																let valid2 = true;
																const _errs29 = errors;
																const _errs30 = errors;
																const _errs31 = errors;
																const _errs32 = errors;
																let valid4 = false;
																let passing1 = null;
																const _errs33 = errors;
																if (typeof data10 !== "boolean") {
																	let coerced11 = void 0;
																	if (!(coerced11 !== void 0)) {
																		if (data10 === "false" || data10 === 0 || data10 === null) coerced11 = false;
																		else if (data10 === "true" || data10 === 1) coerced11 = true;
																		else {
																			const err4 = {};
																			if (vErrors === null) vErrors = [err4];
																			else vErrors.push(err4);
																			errors++;
																		}
																	}
																	if (coerced11 !== void 0) {
																		data10 = coerced11;
																		if (data !== void 0) data["https"] = coerced11;
																	}
																}
																var _valid2 = _errs33 === errors;
																if (_valid2) {
																	valid4 = true;
																	passing1 = 0;
																}
																const _errs35 = errors;
																if (data10 !== null) {
																	let coerced12 = void 0;
																	if (!(coerced12 !== void 0)) {
																		if (data10 === "" || data10 === 0 || data10 === false) coerced12 = null;
																		else {
																			const err5 = {};
																			if (vErrors === null) vErrors = [err5];
																			else vErrors.push(err5);
																			errors++;
																		}
																	}
																	if (coerced12 !== void 0) {
																		data10 = coerced12;
																		if (data !== void 0) data["https"] = coerced12;
																	}
																}
																var _valid2 = _errs35 === errors;
																if (_valid2 && valid4) {
																	valid4 = false;
																	passing1 = [passing1, 1];
																} else {
																	if (_valid2) {
																		valid4 = true;
																		passing1 = 1;
																	}
																	const _errs37 = errors;
																	if (errors === _errs37) {
																		if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
																			if (data10.allowHTTP1 === void 0 && "allowHTTP1") {
																				const err6 = {};
																				if (vErrors === null) vErrors = [err6];
																				else vErrors.push(err6);
																				errors++;
																			} else {
																				const _errs39 = errors;
																				for (const key1 in data10) if (!(key1 === "allowHTTP1")) delete data10[key1];
																				if (_errs39 === errors) {
																					if (data10.allowHTTP1 !== void 0) {
																						let data11 = data10.allowHTTP1;
																						if (typeof data11 !== "boolean") {
																							let coerced13 = void 0;
																							if (!(coerced13 !== void 0)) {
																								if (data11 === "false" || data11 === 0 || data11 === null) coerced13 = false;
																								else if (data11 === "true" || data11 === 1) coerced13 = true;
																								else {
																									const err7 = {};
																									if (vErrors === null) vErrors = [err7];
																									else vErrors.push(err7);
																									errors++;
																								}
																							}
																							if (coerced13 !== void 0) {
																								data11 = coerced13;
																								if (data10 !== void 0) data10["allowHTTP1"] = coerced13;
																							}
																						}
																					}
																				}
																			}
																		} else {
																			const err8 = {};
																			if (vErrors === null) vErrors = [err8];
																			else vErrors.push(err8);
																			errors++;
																		}
																	}
																	var _valid2 = _errs37 === errors;
																	if (_valid2 && valid4) {
																		valid4 = false;
																		passing1 = [passing1, 2];
																	} else if (_valid2) {
																		valid4 = true;
																		passing1 = 2;
																	}
																}
																if (!valid4) {
																	const err9 = {};
																	if (vErrors === null) vErrors = [err9];
																	else vErrors.push(err9);
																	errors++;
																} else {
																	errors = _errs32;
																	if (vErrors !== null) {
																		if (_errs32) vErrors.length = _errs32;
																		else vErrors = null;
																	}
																}
																if (_errs31 === errors) {
																	const err10 = {};
																	if (vErrors === null) vErrors = [err10];
																	else vErrors.push(err10);
																	errors++;
																} else {
																	errors = _errs30;
																	if (vErrors !== null) {
																		if (_errs30) vErrors.length = _errs30;
																		else vErrors = null;
																	}
																}
																var _valid1 = _errs29 === errors;
																errors = _errs28;
																if (vErrors !== null) {
																	if (_errs28) vErrors.length = _errs28;
																	else vErrors = null;
																}
																if (_valid1) {
																	const _errs42 = errors;
																	data["https"] = true;
																	var _valid1 = _errs42 === errors;
																	valid2 = _valid1;
																}
																if (!valid2) {
																	const err11 = {
																		instancePath: instancePath + "/https",
																		schemaPath: "#/properties/https/if",
																		keyword: "if",
																		params: { failingKeyword: "then" },
																		message: "must match \"then\" schema"
																	};
																	if (vErrors === null) vErrors = [err11];
																	else vErrors.push(err11);
																	errors++;
																	validate10.errors = vErrors;
																	return false;
																}
																var valid0 = _errs27 === errors;
															} else var valid0 = true;
															if (valid0) {
																let data12 = data.ignoreTrailingSlash;
																const _errs43 = errors;
																if (typeof data12 !== "boolean") {
																	let coerced14 = void 0;
																	if (!(coerced14 !== void 0)) {
																		if (data12 === "false" || data12 === 0 || data12 === null) coerced14 = false;
																		else if (data12 === "true" || data12 === 1) coerced14 = true;
																		else {
																			validate10.errors = [{
																				instancePath: instancePath + "/ignoreTrailingSlash",
																				schemaPath: "#/properties/ignoreTrailingSlash/type",
																				keyword: "type",
																				params: { type: "boolean" },
																				message: "must be boolean"
																			}];
																			return false;
																		}
																	}
																	if (coerced14 !== void 0) {
																		data12 = coerced14;
																		if (data !== void 0) data["ignoreTrailingSlash"] = coerced14;
																	}
																}
																var valid0 = _errs43 === errors;
																if (valid0) {
																	let data13 = data.ignoreDuplicateSlashes;
																	const _errs45 = errors;
																	if (typeof data13 !== "boolean") {
																		let coerced15 = void 0;
																		if (!(coerced15 !== void 0)) {
																			if (data13 === "false" || data13 === 0 || data13 === null) coerced15 = false;
																			else if (data13 === "true" || data13 === 1) coerced15 = true;
																			else {
																				validate10.errors = [{
																					instancePath: instancePath + "/ignoreDuplicateSlashes",
																					schemaPath: "#/properties/ignoreDuplicateSlashes/type",
																					keyword: "type",
																					params: { type: "boolean" },
																					message: "must be boolean"
																				}];
																				return false;
																			}
																		}
																		if (coerced15 !== void 0) {
																			data13 = coerced15;
																			if (data !== void 0) data["ignoreDuplicateSlashes"] = coerced15;
																		}
																	}
																	var valid0 = _errs45 === errors;
																	if (valid0) {
																		let data14 = data.maxParamLength;
																		const _errs47 = errors;
																		if (!(typeof data14 == "number" && !(data14 % 1) && !isNaN(data14) && isFinite(data14))) {
																			let dataType16 = typeof data14;
																			let coerced16 = void 0;
																			if (!(coerced16 !== void 0)) {
																				if (dataType16 === "boolean" || data14 === null || dataType16 === "string" && data14 && data14 == +data14 && !(data14 % 1)) coerced16 = +data14;
																				else {
																					validate10.errors = [{
																						instancePath: instancePath + "/maxParamLength",
																						schemaPath: "#/properties/maxParamLength/type",
																						keyword: "type",
																						params: { type: "integer" },
																						message: "must be integer"
																					}];
																					return false;
																				}
																			}
																			if (coerced16 !== void 0) {
																				data14 = coerced16;
																				if (data !== void 0) data["maxParamLength"] = coerced16;
																			}
																		}
																		var valid0 = _errs47 === errors;
																		if (valid0) {
																			let data15 = data.onProtoPoisoning;
																			const _errs49 = errors;
																			if (typeof data15 !== "string") {
																				let dataType17 = typeof data15;
																				let coerced17 = void 0;
																				if (!(coerced17 !== void 0)) {
																					if (dataType17 == "number" || dataType17 == "boolean") coerced17 = "" + data15;
																					else if (data15 === null) coerced17 = "";
																					else {
																						validate10.errors = [{
																							instancePath: instancePath + "/onProtoPoisoning",
																							schemaPath: "#/properties/onProtoPoisoning/type",
																							keyword: "type",
																							params: { type: "string" },
																							message: "must be string"
																						}];
																						return false;
																					}
																				}
																				if (coerced17 !== void 0) {
																					data15 = coerced17;
																					if (data !== void 0) data["onProtoPoisoning"] = coerced17;
																				}
																			}
																			var valid0 = _errs49 === errors;
																			if (valid0) {
																				let data16 = data.onConstructorPoisoning;
																				const _errs51 = errors;
																				if (typeof data16 !== "string") {
																					let dataType18 = typeof data16;
																					let coerced18 = void 0;
																					if (!(coerced18 !== void 0)) {
																						if (dataType18 == "number" || dataType18 == "boolean") coerced18 = "" + data16;
																						else if (data16 === null) coerced18 = "";
																						else {
																							validate10.errors = [{
																								instancePath: instancePath + "/onConstructorPoisoning",
																								schemaPath: "#/properties/onConstructorPoisoning/type",
																								keyword: "type",
																								params: { type: "string" },
																								message: "must be string"
																							}];
																							return false;
																						}
																					}
																					if (coerced18 !== void 0) {
																						data16 = coerced18;
																						if (data !== void 0) data["onConstructorPoisoning"] = coerced18;
																					}
																				}
																				var valid0 = _errs51 === errors;
																				if (valid0) {
																					let data17 = data.pluginTimeout;
																					const _errs53 = errors;
																					if (!(typeof data17 == "number" && !(data17 % 1) && !isNaN(data17) && isFinite(data17))) {
																						let dataType19 = typeof data17;
																						let coerced19 = void 0;
																						if (!(coerced19 !== void 0)) {
																							if (dataType19 === "boolean" || data17 === null || dataType19 === "string" && data17 && data17 == +data17 && !(data17 % 1)) coerced19 = +data17;
																							else {
																								validate10.errors = [{
																									instancePath: instancePath + "/pluginTimeout",
																									schemaPath: "#/properties/pluginTimeout/type",
																									keyword: "type",
																									params: { type: "integer" },
																									message: "must be integer"
																								}];
																								return false;
																							}
																						}
																						if (coerced19 !== void 0) {
																							data17 = coerced19;
																							if (data !== void 0) data["pluginTimeout"] = coerced19;
																						}
																					}
																					var valid0 = _errs53 === errors;
																					if (valid0) {
																						let data18 = data.requestIdHeader;
																						const _errs55 = errors;
																						const _errs56 = errors;
																						let valid6 = false;
																						const _errs57 = errors;
																						if (typeof data18 !== "boolean") {
																							let coerced20 = void 0;
																							if (!(coerced20 !== void 0)) {
																								if (data18 === "false" || data18 === 0 || data18 === null) coerced20 = false;
																								else if (data18 === "true" || data18 === 1) coerced20 = true;
																								else {
																									const err12 = {
																										instancePath: instancePath + "/requestIdHeader",
																										schemaPath: "#/properties/requestIdHeader/anyOf/0/type",
																										keyword: "type",
																										params: { type: "boolean" },
																										message: "must be boolean"
																									};
																									if (vErrors === null) vErrors = [err12];
																									else vErrors.push(err12);
																									errors++;
																								}
																							}
																							if (coerced20 !== void 0) {
																								data18 = coerced20;
																								if (data !== void 0) data["requestIdHeader"] = coerced20;
																							}
																						}
																						var _valid3 = _errs57 === errors;
																						valid6 = valid6 || _valid3;
																						if (!valid6) {
																							const _errs59 = errors;
																							if (typeof data18 !== "string") {
																								let dataType21 = typeof data18;
																								let coerced21 = void 0;
																								if (!(coerced21 !== void 0)) {
																									if (dataType21 == "number" || dataType21 == "boolean") coerced21 = "" + data18;
																									else if (data18 === null) coerced21 = "";
																									else {
																										const err13 = {
																											instancePath: instancePath + "/requestIdHeader",
																											schemaPath: "#/properties/requestIdHeader/anyOf/1/type",
																											keyword: "type",
																											params: { type: "string" },
																											message: "must be string"
																										};
																										if (vErrors === null) vErrors = [err13];
																										else vErrors.push(err13);
																										errors++;
																									}
																								}
																								if (coerced21 !== void 0) {
																									data18 = coerced21;
																									if (data !== void 0) data["requestIdHeader"] = coerced21;
																								}
																							}
																							var _valid3 = _errs59 === errors;
																							valid6 = valid6 || _valid3;
																						}
																						if (!valid6) {
																							const err14 = {
																								instancePath: instancePath + "/requestIdHeader",
																								schemaPath: "#/properties/requestIdHeader/anyOf",
																								keyword: "anyOf",
																								params: {},
																								message: "must match a schema in anyOf"
																							};
																							if (vErrors === null) vErrors = [err14];
																							else vErrors.push(err14);
																							errors++;
																							validate10.errors = vErrors;
																							return false;
																						} else {
																							errors = _errs56;
																							if (vErrors !== null) {
																								if (_errs56) vErrors.length = _errs56;
																								else vErrors = null;
																							}
																						}
																						var valid0 = _errs55 === errors;
																						if (valid0) {
																							let data19 = data.requestIdLogLabel;
																							const _errs61 = errors;
																							if (typeof data19 !== "string") {
																								let dataType22 = typeof data19;
																								let coerced22 = void 0;
																								if (!(coerced22 !== void 0)) {
																									if (dataType22 == "number" || dataType22 == "boolean") coerced22 = "" + data19;
																									else if (data19 === null) coerced22 = "";
																									else {
																										validate10.errors = [{
																											instancePath: instancePath + "/requestIdLogLabel",
																											schemaPath: "#/properties/requestIdLogLabel/type",
																											keyword: "type",
																											params: { type: "string" },
																											message: "must be string"
																										}];
																										return false;
																									}
																								}
																								if (coerced22 !== void 0) {
																									data19 = coerced22;
																									if (data !== void 0) data["requestIdLogLabel"] = coerced22;
																								}
																							}
																							var valid0 = _errs61 === errors;
																							if (valid0) {
																								let data20 = data.http2SessionTimeout;
																								const _errs63 = errors;
																								if (!(typeof data20 == "number" && !(data20 % 1) && !isNaN(data20) && isFinite(data20))) {
																									let dataType23 = typeof data20;
																									let coerced23 = void 0;
																									if (!(coerced23 !== void 0)) {
																										if (dataType23 === "boolean" || data20 === null || dataType23 === "string" && data20 && data20 == +data20 && !(data20 % 1)) coerced23 = +data20;
																										else {
																											validate10.errors = [{
																												instancePath: instancePath + "/http2SessionTimeout",
																												schemaPath: "#/properties/http2SessionTimeout/type",
																												keyword: "type",
																												params: { type: "integer" },
																												message: "must be integer"
																											}];
																											return false;
																										}
																									}
																									if (coerced23 !== void 0) {
																										data20 = coerced23;
																										if (data !== void 0) data["http2SessionTimeout"] = coerced23;
																									}
																								}
																								var valid0 = _errs63 === errors;
																								if (valid0) {
																									let data21 = data.exposeHeadRoutes;
																									const _errs65 = errors;
																									if (typeof data21 !== "boolean") {
																										let coerced24 = void 0;
																										if (!(coerced24 !== void 0)) {
																											if (data21 === "false" || data21 === 0 || data21 === null) coerced24 = false;
																											else if (data21 === "true" || data21 === 1) coerced24 = true;
																											else {
																												validate10.errors = [{
																													instancePath: instancePath + "/exposeHeadRoutes",
																													schemaPath: "#/properties/exposeHeadRoutes/type",
																													keyword: "type",
																													params: { type: "boolean" },
																													message: "must be boolean"
																												}];
																												return false;
																											}
																										}
																										if (coerced24 !== void 0) {
																											data21 = coerced24;
																											if (data !== void 0) data["exposeHeadRoutes"] = coerced24;
																										}
																									}
																									var valid0 = _errs65 === errors;
																									if (valid0) {
																										let data22 = data.useSemicolonDelimiter;
																										const _errs67 = errors;
																										if (typeof data22 !== "boolean") {
																											let coerced25 = void 0;
																											if (!(coerced25 !== void 0)) {
																												if (data22 === "false" || data22 === 0 || data22 === null) coerced25 = false;
																												else if (data22 === "true" || data22 === 1) coerced25 = true;
																												else {
																													validate10.errors = [{
																														instancePath: instancePath + "/useSemicolonDelimiter",
																														schemaPath: "#/properties/useSemicolonDelimiter/type",
																														keyword: "type",
																														params: { type: "boolean" },
																														message: "must be boolean"
																													}];
																													return false;
																												}
																											}
																											if (coerced25 !== void 0) {
																												data22 = coerced25;
																												if (data !== void 0) data["useSemicolonDelimiter"] = coerced25;
																											}
																										}
																										var valid0 = _errs67 === errors;
																										if (valid0) {
																											if (data.routerOptions !== void 0) {
																												let data23 = data.routerOptions;
																												const _errs69 = errors;
																												if (errors === _errs69) {
																													if (data23 && typeof data23 == "object" && !Array.isArray(data23)) {
																														if (data23.compile === void 0) data23.compile = false;
																														if (data23.ignoreTrailingSlash === void 0) data23.ignoreTrailingSlash = false;
																														if (data23.ignoreDuplicateSlashes === void 0) data23.ignoreDuplicateSlashes = false;
																														if (data23.maxParamLength === void 0) data23.maxParamLength = 100;
																														if (data23.allowUnsafeRegex === void 0) data23.allowUnsafeRegex = false;
																														if (data23.useSemicolonDelimiter === void 0) data23.useSemicolonDelimiter = false;
																														if (data23.caseSensitive !== void 0) {
																															let data24 = data23.caseSensitive;
																															const _errs72 = errors;
																															if (typeof data24 !== "boolean") {
																																let coerced26 = void 0;
																																if (!(coerced26 !== void 0)) {
																																	if (data24 === "false" || data24 === 0 || data24 === null) coerced26 = false;
																																	else if (data24 === "true" || data24 === 1) coerced26 = true;
																																	else {
																																		validate10.errors = [{
																																			instancePath: instancePath + "/routerOptions/caseSensitive",
																																			schemaPath: "#/properties/routerOptions/properties/caseSensitive/type",
																																			keyword: "type",
																																			params: { type: "boolean" },
																																			message: "must be boolean"
																																		}];
																																		return false;
																																	}
																																}
																																if (coerced26 !== void 0) {
																																	data24 = coerced26;
																																	if (data23 !== void 0) data23["caseSensitive"] = coerced26;
																																}
																															}
																															var valid7 = _errs72 === errors;
																														} else var valid7 = true;
																														if (valid7) {
																															let data25 = data23.compile;
																															const _errs74 = errors;
																															if (typeof data25 !== "boolean") {
																																let coerced27 = void 0;
																																if (!(coerced27 !== void 0)) {
																																	if (data25 === "false" || data25 === 0 || data25 === null) coerced27 = false;
																																	else if (data25 === "true" || data25 === 1) coerced27 = true;
																																	else {
																																		validate10.errors = [{
																																			instancePath: instancePath + "/routerOptions/compile",
																																			schemaPath: "#/properties/routerOptions/properties/compile/type",
																																			keyword: "type",
																																			params: { type: "boolean" },
																																			message: "must be boolean"
																																		}];
																																		return false;
																																	}
																																}
																																if (coerced27 !== void 0) {
																																	data25 = coerced27;
																																	if (data23 !== void 0) data23["compile"] = coerced27;
																																}
																															}
																															var valid7 = _errs74 === errors;
																															if (valid7) {
																																let data26 = data23.ignoreTrailingSlash;
																																const _errs76 = errors;
																																if (typeof data26 !== "boolean") {
																																	let coerced28 = void 0;
																																	if (!(coerced28 !== void 0)) {
																																		if (data26 === "false" || data26 === 0 || data26 === null) coerced28 = false;
																																		else if (data26 === "true" || data26 === 1) coerced28 = true;
																																		else {
																																			validate10.errors = [{
																																				instancePath: instancePath + "/routerOptions/ignoreTrailingSlash",
																																				schemaPath: "#/properties/routerOptions/properties/ignoreTrailingSlash/type",
																																				keyword: "type",
																																				params: { type: "boolean" },
																																				message: "must be boolean"
																																			}];
																																			return false;
																																		}
																																	}
																																	if (coerced28 !== void 0) {
																																		data26 = coerced28;
																																		if (data23 !== void 0) data23["ignoreTrailingSlash"] = coerced28;
																																	}
																																}
																																var valid7 = _errs76 === errors;
																																if (valid7) {
																																	let data27 = data23.ignoreDuplicateSlashes;
																																	const _errs78 = errors;
																																	if (typeof data27 !== "boolean") {
																																		let coerced29 = void 0;
																																		if (!(coerced29 !== void 0)) {
																																			if (data27 === "false" || data27 === 0 || data27 === null) coerced29 = false;
																																			else if (data27 === "true" || data27 === 1) coerced29 = true;
																																			else {
																																				validate10.errors = [{
																																					instancePath: instancePath + "/routerOptions/ignoreDuplicateSlashes",
																																					schemaPath: "#/properties/routerOptions/properties/ignoreDuplicateSlashes/type",
																																					keyword: "type",
																																					params: { type: "boolean" },
																																					message: "must be boolean"
																																				}];
																																				return false;
																																			}
																																		}
																																		if (coerced29 !== void 0) {
																																			data27 = coerced29;
																																			if (data23 !== void 0) data23["ignoreDuplicateSlashes"] = coerced29;
																																		}
																																	}
																																	var valid7 = _errs78 === errors;
																																	if (valid7) {
																																		let data28 = data23.maxParamLength;
																																		const _errs80 = errors;
																																		if (!(typeof data28 == "number" && !(data28 % 1) && !isNaN(data28) && isFinite(data28))) {
																																			let dataType30 = typeof data28;
																																			let coerced30 = void 0;
																																			if (!(coerced30 !== void 0)) {
																																				if (dataType30 === "boolean" || data28 === null || dataType30 === "string" && data28 && data28 == +data28 && !(data28 % 1)) coerced30 = +data28;
																																				else {
																																					validate10.errors = [{
																																						instancePath: instancePath + "/routerOptions/maxParamLength",
																																						schemaPath: "#/properties/routerOptions/properties/maxParamLength/type",
																																						keyword: "type",
																																						params: { type: "integer" },
																																						message: "must be integer"
																																					}];
																																					return false;
																																				}
																																			}
																																			if (coerced30 !== void 0) {
																																				data28 = coerced30;
																																				if (data23 !== void 0) data23["maxParamLength"] = coerced30;
																																			}
																																		}
																																		var valid7 = _errs80 === errors;
																																		if (valid7) {
																																			let data29 = data23.allowUnsafeRegex;
																																			const _errs82 = errors;
																																			if (typeof data29 !== "boolean") {
																																				let coerced31 = void 0;
																																				if (!(coerced31 !== void 0)) {
																																					if (data29 === "false" || data29 === 0 || data29 === null) coerced31 = false;
																																					else if (data29 === "true" || data29 === 1) coerced31 = true;
																																					else {
																																						validate10.errors = [{
																																							instancePath: instancePath + "/routerOptions/allowUnsafeRegex",
																																							schemaPath: "#/properties/routerOptions/properties/allowUnsafeRegex/type",
																																							keyword: "type",
																																							params: { type: "boolean" },
																																							message: "must be boolean"
																																						}];
																																						return false;
																																					}
																																				}
																																				if (coerced31 !== void 0) {
																																					data29 = coerced31;
																																					if (data23 !== void 0) data23["allowUnsafeRegex"] = coerced31;
																																				}
																																			}
																																			var valid7 = _errs82 === errors;
																																			if (valid7) {
																																				let data30 = data23.useSemicolonDelimiter;
																																				const _errs84 = errors;
																																				if (typeof data30 !== "boolean") {
																																					let coerced32 = void 0;
																																					if (!(coerced32 !== void 0)) {
																																						if (data30 === "false" || data30 === 0 || data30 === null) coerced32 = false;
																																						else if (data30 === "true" || data30 === 1) coerced32 = true;
																																						else {
																																							validate10.errors = [{
																																								instancePath: instancePath + "/routerOptions/useSemicolonDelimiter",
																																								schemaPath: "#/properties/routerOptions/properties/useSemicolonDelimiter/type",
																																								keyword: "type",
																																								params: { type: "boolean" },
																																								message: "must be boolean"
																																							}];
																																							return false;
																																						}
																																					}
																																					if (coerced32 !== void 0) {
																																						data30 = coerced32;
																																						if (data23 !== void 0) data23["useSemicolonDelimiter"] = coerced32;
																																					}
																																				}
																																				var valid7 = _errs84 === errors;
																																			}
																																		}
																																	}
																																}
																															}
																														}
																													} else {
																														validate10.errors = [{
																															instancePath: instancePath + "/routerOptions",
																															schemaPath: "#/properties/routerOptions/type",
																															keyword: "type",
																															params: { type: "object" },
																															message: "must be object"
																														}];
																														return false;
																													}
																												}
																												var valid0 = _errs69 === errors;
																											} else var valid0 = true;
																											if (valid0) {
																												if (data.constraints !== void 0) {
																													let data31 = data.constraints;
																													const _errs86 = errors;
																													if (errors === _errs86) {
																														if (data31 && typeof data31 == "object" && !Array.isArray(data31)) for (const key2 in data31) {
																															let data32 = data31[key2];
																															const _errs89 = errors;
																															if (errors === _errs89) {
																																if (data32 && typeof data32 == "object" && !Array.isArray(data32)) {
																																	let missing1;
																																	if (data32.name === void 0 && (missing1 = "name") || data32.storage === void 0 && (missing1 = "storage") || data32.validate === void 0 && (missing1 = "validate") || data32.deriveConstraint === void 0 && (missing1 = "deriveConstraint")) {
																																		validate10.errors = [{
																																			instancePath: instancePath + "/constraints/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
																																			schemaPath: "#/properties/constraints/additionalProperties/required",
																																			keyword: "required",
																																			params: { missingProperty: missing1 },
																																			message: "must have required property '" + missing1 + "'"
																																		}];
																																		return false;
																																	} else if (data32.name !== void 0) {
																																		let data33 = data32.name;
																																		if (typeof data33 !== "string") {
																																			let dataType33 = typeof data33;
																																			let coerced33 = void 0;
																																			if (!(coerced33 !== void 0)) {
																																				if (dataType33 == "number" || dataType33 == "boolean") coerced33 = "" + data33;
																																				else if (data33 === null) coerced33 = "";
																																				else {
																																					validate10.errors = [{
																																						instancePath: instancePath + "/constraints/" + key2.replace(/~/g, "~0").replace(/\//g, "~1") + "/name",
																																						schemaPath: "#/properties/constraints/additionalProperties/properties/name/type",
																																						keyword: "type",
																																						params: { type: "string" },
																																						message: "must be string"
																																					}];
																																					return false;
																																				}
																																			}
																																			if (coerced33 !== void 0) {
																																				data33 = coerced33;
																																				if (data32 !== void 0) data32["name"] = coerced33;
																																			}
																																		}
																																	}
																																} else {
																																	validate10.errors = [{
																																		instancePath: instancePath + "/constraints/" + key2.replace(/~/g, "~0").replace(/\//g, "~1"),
																																		schemaPath: "#/properties/constraints/additionalProperties/type",
																																		keyword: "type",
																																		params: { type: "object" },
																																		message: "must be object"
																																	}];
																																	return false;
																																}
																															}
																															if (!(_errs89 === errors)) break;
																														}
																														else {
																															validate10.errors = [{
																																instancePath: instancePath + "/constraints",
																																schemaPath: "#/properties/constraints/type",
																																keyword: "type",
																																params: { type: "object" },
																																message: "must be object"
																															}];
																															return false;
																														}
																													}
																													var valid0 = _errs86 === errors;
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
			} else {
				validate10.errors = [{
					instancePath,
					schemaPath: "#/type",
					keyword: "type",
					params: { type: "object" },
					message: "must be object"
				}];
				return false;
			}
		}
		validate10.errors = vErrors;
		return errors === 0;
	}
	module.exports.defaultInitOptions = {
		"connectionTimeout": 0,
		"keepAliveTimeout": 72e3,
		"maxRequestsPerSocket": 0,
		"requestTimeout": 0,
		"handlerTimeout": 0,
		"bodyLimit": 1048576,
		"caseSensitive": true,
		"allowUnsafeRegex": false,
		"disableRequestLogging": false,
		"ignoreTrailingSlash": false,
		"ignoreDuplicateSlashes": false,
		"maxParamLength": 100,
		"onProtoPoisoning": "error",
		"onConstructorPoisoning": "error",
		"pluginTimeout": 1e4,
		"requestIdHeader": false,
		"requestIdLogLabel": "reqId",
		"http2SessionTimeout": 72e3,
		"exposeHeadRoutes": true,
		"useSemicolonDelimiter": false,
		"allowErrorHandlerOverride": true,
		"routerOptions": {
			"compile": false,
			"ignoreTrailingSlash": false,
			"ignoreDuplicateSlashes": false,
			"maxParamLength": 100,
			"allowUnsafeRegex": false,
			"useSemicolonDelimiter": false
		}
	};
}));
/* c8 ignore stop */

// node_modules/ipaddr.js/lib/ipaddr.js
var require_ipaddr = /* @__PURE__ */ __commonJSMin(((exports, module, this$1) => {
	(function(root) {
		"use strict";
		const ipv4Part = "(0?\\d+|0x[a-f0-9]+)";
		const ipv4Regexes = {
			fourOctet: new RegExp(`^${ipv4Part}\\.${ipv4Part}\\.${ipv4Part}\\.${ipv4Part}$`, "i"),
			threeOctet: new RegExp(`^${ipv4Part}\\.${ipv4Part}\\.${ipv4Part}$`, "i"),
			twoOctet: new RegExp(`^${ipv4Part}\\.${ipv4Part}$`, "i"),
			longValue: new RegExp(`^${ipv4Part}$`, "i")
		};
		const octalRegex = new RegExp(`^0[0-7]+$`, "i");
		const hexRegex = new RegExp(`^0x[a-f0-9]+$`, "i");
		const zoneIndex = "%[0-9a-z]{1,}";
		const ipv6Part = "(?:[0-9a-f]+::?)+";
		const ipv6Regexes = {
			zoneIndex: new RegExp(zoneIndex, "i"),
			"native": new RegExp(`^(::)?(${ipv6Part})?([0-9a-f]+)?(::)?(${zoneIndex})?$`, "i"),
			deprecatedTransitional: new RegExp(`^(?:::)(${ipv4Part}\\.${ipv4Part}\\.${ipv4Part}\\.${ipv4Part}(${zoneIndex})?)$`, "i"),
			transitional: new RegExp(`^((?:${ipv6Part})|(?:::)(?:${ipv6Part})?)${ipv4Part}\\.${ipv4Part}\\.${ipv4Part}\\.${ipv4Part}(${zoneIndex})?$`, "i")
		};
		function expandIPv6(string, parts) {
			if (string.indexOf("::") !== string.lastIndexOf("::")) return null;
			let colonCount = 0;
			let lastColon = -1;
			let zoneId = (string.match(ipv6Regexes.zoneIndex) || [])[0];
			let replacement, replacementCount;
			if (zoneId) {
				zoneId = zoneId.substring(1);
				string = string.replace(/%.+$/, "");
			}
			while ((lastColon = string.indexOf(":", lastColon + 1)) >= 0) colonCount++;
			if (string.substr(0, 2) === "::") colonCount--;
			if (string.substr(-2, 2) === "::") colonCount--;
			if (colonCount >= parts) return null;
			replacementCount = parts - colonCount;
			replacement = ":";
			while (replacementCount--) replacement += "0:";
			string = string.replace("::", replacement);
			if (string[0] === ":") string = string.slice(1);
			if (string[string.length - 1] === ":") string = string.slice(0, -1);
			parts = (function() {
				const ref = string.split(":");
				const results = [];
				for (let i = 0; i < ref.length; i++) results.push(ref[i].length > 4 ? NaN : parseInt(ref[i], 16));
				return results;
			})();
			return {
				parts,
				zoneId
			};
		}
		function matchCIDR(first, second, partSize, cidrBits) {
			if (first.length !== second.length) throw new Error("ipaddr: cannot match CIDR for objects with different lengths");
			let part = 0;
			let shift;
			while (cidrBits > 0) {
				shift = partSize - cidrBits;
				if (shift < 0) shift = 0;
				if (first[part] >> shift !== second[part] >> shift) return false;
				cidrBits -= partSize;
				part += 1;
			}
			return true;
		}
		function parseIntAuto(string) {
			if (hexRegex.test(string)) return parseInt(string, 16);
			if (string[0] === "0" && !isNaN(parseInt(string[1], 10))) {
				if (octalRegex.test(string)) return parseInt(string, 8);
				throw new Error(`ipaddr: cannot parse ${string} as octal`);
			}
			return parseInt(string, 10);
		}
		function padPart(part, length) {
			while (part.length < length) part = `0${part}`;
			return part;
		}
		const ipaddr = {};
		ipaddr.IPv4 = (function() {
			function IPv4(octets) {
				if (octets.length !== 4) throw new Error("ipaddr: ipv4 octet count should be 4");
				let i, octet;
				for (i = 0; i < octets.length; i++) {
					octet = octets[i];
					if (!(0 <= octet && octet <= 255)) throw new Error("ipaddr: ipv4 octet should fit in 8 bits");
				}
				this.octets = octets;
			}
			IPv4.prototype.SpecialRanges = {
				unspecified: [[new IPv4([
					0,
					0,
					0,
					0
				]), 8]],
				broadcast: [[new IPv4([
					255,
					255,
					255,
					255
				]), 32]],
				multicast: [[new IPv4([
					224,
					0,
					0,
					0
				]), 4]],
				linkLocal: [[new IPv4([
					169,
					254,
					0,
					0
				]), 16]],
				loopback: [[new IPv4([
					127,
					0,
					0,
					0
				]), 8]],
				carrierGradeNat: [[new IPv4([
					100,
					64,
					0,
					0
				]), 10]],
				"private": [
					[new IPv4([
						10,
						0,
						0,
						0
					]), 8],
					[new IPv4([
						172,
						16,
						0,
						0
					]), 12],
					[new IPv4([
						192,
						168,
						0,
						0
					]), 16]
				],
				reserved: [
					[new IPv4([
						192,
						0,
						0,
						0
					]), 24],
					[new IPv4([
						192,
						0,
						2,
						0
					]), 24],
					[new IPv4([
						192,
						88,
						99,
						0
					]), 24],
					[new IPv4([
						198,
						18,
						0,
						0
					]), 15],
					[new IPv4([
						198,
						51,
						100,
						0
					]), 24],
					[new IPv4([
						203,
						0,
						113,
						0
					]), 24],
					[new IPv4([
						240,
						0,
						0,
						0
					]), 4]
				],
				as112: [[new IPv4([
					192,
					175,
					48,
					0
				]), 24], [new IPv4([
					192,
					31,
					196,
					0
				]), 24]],
				amt: [[new IPv4([
					192,
					52,
					193,
					0
				]), 24]]
			};
			IPv4.prototype.kind = function() {
				return "ipv4";
			};
			IPv4.prototype.match = function(other, cidrRange) {
				let ref;
				if (cidrRange === void 0) {
					ref = other;
					other = ref[0];
					cidrRange = ref[1];
				}
				if (other.kind() !== "ipv4") throw new Error("ipaddr: cannot match ipv4 address with non-ipv4 one");
				return matchCIDR(this.octets, other.octets, 8, cidrRange);
			};
			IPv4.prototype.prefixLengthFromSubnetMask = function() {
				let cidr = 0;
				let stop = false;
				const zerotable = {
					0: 8,
					128: 7,
					192: 6,
					224: 5,
					240: 4,
					248: 3,
					252: 2,
					254: 1,
					255: 0
				};
				let i, octet, zeros;
				for (i = 3; i >= 0; i -= 1) {
					octet = this.octets[i];
					if (octet in zerotable) {
						zeros = zerotable[octet];
						if (stop && zeros !== 0) return null;
						if (zeros !== 8) stop = true;
						cidr += zeros;
					} else return null;
				}
				return 32 - cidr;
			};
			IPv4.prototype.range = function() {
				return ipaddr.subnetMatch(this, this.SpecialRanges);
			};
			IPv4.prototype.toByteArray = function() {
				return this.octets.slice(0);
			};
			IPv4.prototype.toIPv4MappedAddress = function() {
				return ipaddr.IPv6.parse(`::ffff:${this.toString()}`);
			};
			IPv4.prototype.toNormalizedString = function() {
				return this.toString();
			};
			IPv4.prototype.toString = function() {
				return this.octets.join(".");
			};
			return IPv4;
		})();
		ipaddr.IPv4.broadcastAddressFromCIDR = function(string) {
			try {
				const cidr = this.parseCIDR(string);
				const ipInterfaceOctets = cidr[0].toByteArray();
				const subnetMaskOctets = this.subnetMaskFromPrefixLength(cidr[1]).toByteArray();
				const octets = [];
				let i = 0;
				while (i < 4) {
					octets.push(parseInt(ipInterfaceOctets[i], 10) | parseInt(subnetMaskOctets[i], 10) ^ 255);
					i++;
				}
				return new this(octets);
			} catch (e) {
				throw new Error("ipaddr: the address does not have IPv4 CIDR format", { cause: e });
			}
		};
		ipaddr.IPv4.isIPv4 = function(string) {
			return this.parser(string) !== null;
		};
		ipaddr.IPv4.isValid = function(string) {
			try {
				new this(this.parser(string));
				return true;
			} catch {
				return false;
			}
		};
		ipaddr.IPv4.isValidCIDR = function(string) {
			try {
				this.parseCIDR(string);
				return true;
			} catch {
				return false;
			}
		};
		ipaddr.IPv4.isValidFourPartDecimal = function(string) {
			if (ipaddr.IPv4.isValid(string) && string.match(/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){3}$/)) return true;
			else return false;
		};
		ipaddr.IPv4.isValidCIDRFourPartDecimal = function(string) {
			const match = string.match(/^(.+)\/(\d+)$/);
			if (!ipaddr.IPv4.isValidCIDR(string) || !match) return false;
			return ipaddr.IPv4.isValidFourPartDecimal(match[1]);
		};
		ipaddr.IPv4.networkAddressFromCIDR = function(string) {
			let cidr, i, ipInterfaceOctets, octets, subnetMaskOctets;
			try {
				cidr = this.parseCIDR(string);
				ipInterfaceOctets = cidr[0].toByteArray();
				subnetMaskOctets = this.subnetMaskFromPrefixLength(cidr[1]).toByteArray();
				octets = [];
				i = 0;
				while (i < 4) {
					octets.push(parseInt(ipInterfaceOctets[i], 10) & parseInt(subnetMaskOctets[i], 10));
					i++;
				}
				return new this(octets);
			} catch (e) {
				throw new Error("ipaddr: the address does not have IPv4 CIDR format", { cause: e });
			}
		};
		ipaddr.IPv4.parse = function(string) {
			const parts = this.parser(string);
			if (parts === null) throw new Error("ipaddr: string is not formatted like an IPv4 Address");
			return new this(parts);
		};
		ipaddr.IPv4.parseCIDR = function(string) {
			let match;
			if (match = string.match(/^(.+)\/(\d+)$/)) {
				const maskLength = parseInt(match[2]);
				if (maskLength >= 0 && maskLength <= 32) {
					const parsed = [this.parse(match[1]), maskLength];
					Object.defineProperty(parsed, "toString", { value: function() {
						return this.join("/");
					} });
					return parsed;
				}
			}
			throw new Error("ipaddr: string is not formatted like an IPv4 CIDR range");
		};
		ipaddr.IPv4.parser = function(string) {
			let match, part, value;
			if (match = string.match(ipv4Regexes.fourOctet)) return (function() {
				const ref = match.slice(1, 6);
				const results = [];
				for (let i = 0; i < ref.length; i++) {
					part = ref[i];
					results.push(parseIntAuto(part));
				}
				return results;
			})();
			else if (match = string.match(ipv4Regexes.longValue)) {
				value = parseIntAuto(match[1]);
				if (value > 0xffffffff || value < 0) throw new Error("ipaddr: address outside defined range");
				return (function() {
					const results = [];
					let shift = 0;
					for (; shift <= 24; shift += 8) results.push(value >> shift & 255);
					return results;
				})().reverse();
			} else if (match = string.match(ipv4Regexes.twoOctet)) return (function() {
				const ref = match.slice(1, 4);
				const results = [];
				value = parseIntAuto(ref[1]);
				if (value > 0xffffff || value < 0) throw new Error("ipaddr: address outside defined range");
				results.push(parseIntAuto(ref[0]));
				results.push(value >> 16 & 255);
				results.push(value >> 8 & 255);
				results.push(value & 255);
				return results;
			})();
			else if (match = string.match(ipv4Regexes.threeOctet)) return (function() {
				const ref = match.slice(1, 5);
				const results = [];
				value = parseIntAuto(ref[2]);
				if (value > 65535 || value < 0) throw new Error("ipaddr: address outside defined range");
				results.push(parseIntAuto(ref[0]));
				results.push(parseIntAuto(ref[1]));
				results.push(value >> 8 & 255);
				results.push(value & 255);
				return results;
			})();
			else return null;
		};
		ipaddr.IPv4.subnetMaskFromPrefixLength = function(prefix) {
			prefix = parseInt(prefix);
			if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) throw new Error("ipaddr: invalid IPv4 prefix length");
			const octets = [
				0,
				0,
				0,
				0
			];
			let j = 0;
			const filledOctetCount = Math.floor(prefix / 8);
			while (j < filledOctetCount) {
				octets[j] = 255;
				j++;
			}
			if (filledOctetCount < 4) octets[filledOctetCount] = Math.pow(2, prefix % 8) - 1 << 8 - prefix % 8;
			return new this(octets);
		};
		ipaddr.IPv6 = (function() {
			function IPv6(parts, zoneId) {
				let i, part;
				if (parts.length === 16) {
					this.parts = [];
					for (i = 0; i <= 14; i += 2) this.parts.push(parts[i] << 8 | parts[i + 1]);
				} else if (parts.length === 8) this.parts = parts;
				else throw new Error("ipaddr: ipv6 part count should be 8 or 16");
				for (i = 0; i < this.parts.length; i++) {
					part = this.parts[i];
					if (!(0 <= part && part <= 65535)) throw new Error("ipaddr: ipv6 part should fit in 16 bits");
				}
				if (zoneId) this.zoneId = zoneId;
			}
			IPv6.prototype.SpecialRanges = {
				unspecified: [new IPv6([
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 128],
				linkLocal: [new IPv6([
					65152,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 10],
				multicast: [new IPv6([
					65280,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 8],
				loopback: [new IPv6([
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					1
				]), 128],
				uniqueLocal: [new IPv6([
					64512,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 7],
				ipv4Mapped: [new IPv6([
					0,
					0,
					0,
					0,
					0,
					65535,
					0,
					0
				]), 96],
				deprecatedSiteLocal: [new IPv6([
					65216,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 10],
				discard: [new IPv6([
					256,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 64],
				rfc6145: [new IPv6([
					0,
					0,
					0,
					0,
					65535,
					0,
					0,
					0
				]), 96],
				rfc6052: [[new IPv6([
					100,
					65435,
					0,
					0,
					0,
					0,
					0,
					0
				]), 96], [new IPv6([
					100,
					65435,
					1,
					0,
					0,
					0,
					0,
					0
				]), 48]],
				"6to4": [new IPv6([
					8194,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 16],
				teredo: [new IPv6([
					8193,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 32],
				benchmarking: [new IPv6([
					8193,
					2,
					0,
					0,
					0,
					0,
					0,
					0
				]), 48],
				amt: [new IPv6([
					8193,
					3,
					0,
					0,
					0,
					0,
					0,
					0
				]), 32],
				as112v6: [[new IPv6([
					8193,
					4,
					274,
					0,
					0,
					0,
					0,
					0
				]), 48], [new IPv6([
					9760,
					79,
					32768,
					0,
					0,
					0,
					0,
					0
				]), 48]],
				deprecatedOrchid: [new IPv6([
					8193,
					16,
					0,
					0,
					0,
					0,
					0,
					0
				]), 28],
				orchid2: [new IPv6([
					8193,
					32,
					0,
					0,
					0,
					0,
					0,
					0
				]), 28],
				droneRemoteIdProtocolEntityTags: [new IPv6([
					8193,
					48,
					0,
					0,
					0,
					0,
					0,
					0
				]), 28],
				segmentRouting: [new IPv6([
					24320,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				]), 16],
				reserved: [
					[new IPv6([
						8193,
						0,
						0,
						0,
						0,
						0,
						0,
						0
					]), 23],
					[new IPv6([
						8193,
						3512,
						0,
						0,
						0,
						0,
						0,
						0
					]), 32],
					[new IPv6([
						16383,
						0,
						0,
						0,
						0,
						0,
						0,
						0
					]), 20]
				]
			};
			IPv6.prototype.isIPv4MappedAddress = function() {
				return this.range() === "ipv4Mapped";
			};
			IPv6.prototype.kind = function() {
				return "ipv6";
			};
			IPv6.prototype.match = function(other, cidrRange) {
				let ref;
				if (cidrRange === void 0) {
					ref = other;
					other = ref[0];
					cidrRange = ref[1];
				}
				if (other.kind() !== "ipv6") throw new Error("ipaddr: cannot match ipv6 address with non-ipv6 one");
				return matchCIDR(this.parts, other.parts, 16, cidrRange);
			};
			IPv6.prototype.prefixLengthFromSubnetMask = function() {
				let cidr = 0;
				let stop = false;
				const zerotable = {
					0: 16,
					32768: 15,
					49152: 14,
					57344: 13,
					61440: 12,
					63488: 11,
					64512: 10,
					65024: 9,
					65280: 8,
					65408: 7,
					65472: 6,
					65504: 5,
					65520: 4,
					65528: 3,
					65532: 2,
					65534: 1,
					65535: 0
				};
				let part, zeros;
				for (let i = 7; i >= 0; i -= 1) {
					part = this.parts[i];
					if (part in zerotable) {
						zeros = zerotable[part];
						if (stop && zeros !== 0) return null;
						if (zeros !== 16) stop = true;
						cidr += zeros;
					} else return null;
				}
				return 128 - cidr;
			};
			IPv6.prototype.range = function() {
				return ipaddr.subnetMatch(this, this.SpecialRanges);
			};
			IPv6.prototype.toByteArray = function() {
				let part;
				const bytes = [];
				const ref = this.parts;
				for (let i = 0; i < ref.length; i++) {
					part = ref[i];
					bytes.push(part >> 8);
					bytes.push(part & 255);
				}
				return bytes;
			};
			IPv6.prototype.toFixedLengthString = function() {
				const addr = (function() {
					const results = [];
					for (let i = 0; i < this.parts.length; i++) results.push(padPart(this.parts[i].toString(16), 4));
					return results;
				}).call(this).join(":");
				let suffix = "";
				if (this.zoneId) suffix = `%${this.zoneId}`;
				return addr + suffix;
			};
			IPv6.prototype.toIPv4Address = function() {
				if (!this.isIPv4MappedAddress()) throw new Error("ipaddr: trying to convert a generic ipv6 address to ipv4");
				const ref = this.parts.slice(-2);
				const high = ref[0];
				const low = ref[1];
				return new ipaddr.IPv4([
					high >> 8,
					high & 255,
					low >> 8,
					low & 255
				]);
			};
			IPv6.prototype.toNormalizedString = function() {
				const addr = (function() {
					const results = [];
					for (let i = 0; i < this.parts.length; i++) results.push(this.parts[i].toString(16));
					return results;
				}).call(this).join(":");
				let suffix = "";
				if (this.zoneId) suffix = `%${this.zoneId}`;
				return addr + suffix;
			};
			IPv6.prototype.toRFC5952String = function() {
				const regex = /((^|:)(0(:|$)){2,})/g;
				let suffix = "";
				if (this.zoneId) suffix = `%${this.zoneId}`;
				const normalized = this.toNormalizedString();
				const string = normalized.slice(0, normalized.length - suffix.length);
				let bestMatchIndex = 0;
				let bestMatchLength = -1;
				let bestMatchGroups = -1;
				let match;
				while (match = regex.exec(string)) {
					const groups = (match[0].match(/0/g) || []).length;
					if (groups > bestMatchGroups) {
						bestMatchGroups = groups;
						bestMatchIndex = match.index;
						bestMatchLength = match[0].length;
					}
				}
				if (bestMatchLength < 0) return string + suffix;
				return `${string.substring(0, bestMatchIndex)}::${string.substring(bestMatchIndex + bestMatchLength)}${suffix}`;
			};
			IPv6.prototype.toString = function() {
				return this.toRFC5952String();
			};
			return IPv6;
		})();
		ipaddr.IPv6.broadcastAddressFromCIDR = function(string) {
			try {
				const cidr = this.parseCIDR(string);
				const ipInterfaceOctets = cidr[0].toByteArray();
				const subnetMaskOctets = this.subnetMaskFromPrefixLength(cidr[1]).toByteArray();
				const octets = [];
				let i = 0;
				while (i < 16) {
					octets.push(parseInt(ipInterfaceOctets[i], 10) | parseInt(subnetMaskOctets[i], 10) ^ 255);
					i++;
				}
				return new this(octets);
			} catch (e) {
				throw new Error("ipaddr: the address does not have IPv6 CIDR format", { cause: e });
			}
		};
		ipaddr.IPv6.isIPv6 = function(string) {
			return this.parser(string) !== null;
		};
		ipaddr.IPv6.isValid = function(string) {
			if (typeof string === "string" && string.indexOf(":") === -1) return false;
			try {
				const addr = this.parser(string);
				new this(addr.parts, addr.zoneId);
				return true;
			} catch {
				return false;
			}
		};
		ipaddr.IPv6.isValidCIDR = function(string) {
			if (typeof string === "string" && string.indexOf(":") === -1) return false;
			try {
				this.parseCIDR(string);
				return true;
			} catch {
				return false;
			}
		};
		ipaddr.IPv6.networkAddressFromCIDR = function(string) {
			let cidr, i, ipInterfaceOctets, octets, subnetMaskOctets;
			try {
				cidr = this.parseCIDR(string);
				ipInterfaceOctets = cidr[0].toByteArray();
				subnetMaskOctets = this.subnetMaskFromPrefixLength(cidr[1]).toByteArray();
				octets = [];
				i = 0;
				while (i < 16) {
					octets.push(parseInt(ipInterfaceOctets[i], 10) & parseInt(subnetMaskOctets[i], 10));
					i++;
				}
				return new this(octets);
			} catch (e) {
				throw new Error("ipaddr: the address does not have IPv6 CIDR format", { cause: e });
			}
		};
		ipaddr.IPv6.parse = function(string) {
			const addr = this.parser(string);
			if (addr === null) throw new Error("ipaddr: string is not formatted like an IPv6 Address");
			return new this(addr.parts, addr.zoneId);
		};
		ipaddr.IPv6.parseCIDR = function(string) {
			let maskLength, match, parsed;
			if (match = string.match(/^(.+)\/(\d+)$/)) {
				maskLength = parseInt(match[2]);
				if (maskLength >= 0 && maskLength <= 128) {
					parsed = [this.parse(match[1]), maskLength];
					Object.defineProperty(parsed, "toString", { value: function() {
						return this.join("/");
					} });
					return parsed;
				}
			}
			throw new Error("ipaddr: string is not formatted like an IPv6 CIDR range");
		};
		ipaddr.IPv6.parser = function(string) {
			let addr, i, match, octet, octets, zoneId;
			if (match = string.match(ipv6Regexes.deprecatedTransitional)) return this.parser(`::ffff:${match[1]}`);
			if (ipv6Regexes.native.test(string)) return expandIPv6(string, 8);
			if (match = string.match(ipv6Regexes.transitional)) {
				zoneId = match[6] || "";
				addr = match[1];
				if (!match[1].endsWith("::")) addr = addr.slice(0, -1);
				addr = expandIPv6(addr + zoneId, 6);
				if (addr && addr.parts) {
					octets = [
						parseInt(match[2]),
						parseInt(match[3]),
						parseInt(match[4]),
						parseInt(match[5])
					];
					for (i = 0; i < octets.length; i++) {
						octet = octets[i];
						if (!(0 <= octet && octet <= 255)) return null;
					}
					addr.parts.push(octets[0] << 8 | octets[1]);
					addr.parts.push(octets[2] << 8 | octets[3]);
					return {
						parts: addr.parts,
						zoneId: addr.zoneId
					};
				}
			}
			return null;
		};
		ipaddr.IPv6.subnetMaskFromPrefixLength = function(prefix) {
			prefix = parseInt(prefix);
			if (Number.isNaN(prefix) || prefix < 0 || prefix > 128) throw new Error("ipaddr: invalid IPv6 prefix length");
			const octets = [
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0
			];
			let j = 0;
			const filledOctetCount = Math.floor(prefix / 8);
			while (j < filledOctetCount) {
				octets[j] = 255;
				j++;
			}
			if (filledOctetCount < 16) octets[filledOctetCount] = Math.pow(2, prefix % 8) - 1 << 8 - prefix % 8;
			return new this(octets);
		};
		ipaddr.fromByteArray = function(bytes) {
			const length = bytes.length;
			if (length === 4) return new ipaddr.IPv4(bytes);
			else if (length === 16) return new ipaddr.IPv6(bytes);
			else throw new Error("ipaddr: the binary input is neither an IPv6 nor IPv4 address");
		};
		ipaddr.isValid = function(string) {
			return ipaddr.IPv6.isValid(string) || ipaddr.IPv4.isValid(string);
		};
		ipaddr.isValidCIDR = function(string) {
			return ipaddr.IPv6.isValidCIDR(string) || ipaddr.IPv4.isValidCIDR(string);
		};
		ipaddr.parse = function(string) {
			if (ipaddr.IPv6.isValid(string)) return ipaddr.IPv6.parse(string);
			else if (ipaddr.IPv4.isValid(string)) return ipaddr.IPv4.parse(string);
			else throw new Error("ipaddr: the address has neither IPv6 nor IPv4 format");
		};
		ipaddr.parseCIDR = function(string) {
			try {
				return ipaddr.IPv6.parseCIDR(string);
			} catch {
				try {
					return ipaddr.IPv4.parseCIDR(string);
				} catch (e) {
					throw new Error("ipaddr: the address has neither IPv6 nor IPv4 CIDR format", { cause: e });
				}
			}
		};
		ipaddr.process = function(string) {
			const addr = this.parse(string);
			if (addr.kind() === "ipv6" && addr.isIPv4MappedAddress()) return addr.toIPv4Address();
			else return addr;
		};
		ipaddr.subnetMatch = function(address, rangeList, defaultName) {
			let i, rangeName, rangeSubnets, subnet;
			if (defaultName === void 0 || defaultName === null) defaultName = "unicast";
			for (rangeName in rangeList) if (Object.prototype.hasOwnProperty.call(rangeList, rangeName)) {
				rangeSubnets = rangeList[rangeName];
				if (rangeSubnets[0] && !(rangeSubnets[0] instanceof Array)) rangeSubnets = [rangeSubnets];
				for (i = 0; i < rangeSubnets.length; i++) {
					subnet = rangeSubnets[i];
					if (address.kind() === subnet[0].kind() && address.match.apply(address, subnet)) return rangeName;
				}
			}
			return defaultName;
		};
		if (typeof module !== "undefined" && module.exports) module.exports = ipaddr;
		else root.ipaddr = ipaddr;
	})(this$1);
}));

// node_modules/secure-json-parse/index.js
var require_secure_json_parse = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const hasBuffer = typeof Buffer !== "undefined";
	const suspectProtoRx = /"(?:_|\\u005[Ff])(?:_|\\u005[Ff])(?:p|\\u0070)(?:r|\\u0072)(?:o|\\u006[Ff])(?:t|\\u0074)(?:o|\\u006[Ff])(?:_|\\u005[Ff])(?:_|\\u005[Ff])"\s*:/;
	const suspectConstructorRx = /"(?:c|\\u0063)(?:o|\\u006[Ff])(?:n|\\u006[Ee])(?:s|\\u0073)(?:t|\\u0074)(?:r|\\u0072)(?:u|\\u0075)(?:c|\\u0063)(?:t|\\u0074)(?:o|\\u006[Ff])(?:r|\\u0072)"\s*:/;
	function _parse(text, reviver, options) {
		if (options == null) {
			if (reviver !== null && typeof reviver === "object") {
				options = reviver;
				reviver = void 0;
			}
		}
		if (hasBuffer && Buffer.isBuffer(text)) text = text.toString();
		if (text && text.charCodeAt(0) === 65279) text = text.slice(1);
		const obj = JSON.parse(text, reviver);
		if (obj === null || typeof obj !== "object") return obj;
		const protoAction = options && options.protoAction || "error";
		const constructorAction = options && options.constructorAction || "error";
		if (protoAction === "ignore" && constructorAction === "ignore") return obj;
		if (protoAction !== "ignore" && constructorAction !== "ignore") {
			if (suspectProtoRx.test(text) === false && suspectConstructorRx.test(text) === false) return obj;
		} else if (protoAction !== "ignore" && constructorAction === "ignore") {
			if (suspectProtoRx.test(text) === false) return obj;
		} else if (suspectConstructorRx.test(text) === false) return obj;
		return filter(obj, {
			protoAction,
			constructorAction,
			safe: options && options.safe
		});
	}
	function filter(obj, { protoAction = "error", constructorAction = "error", safe } = {}) {
		let next = [obj];
		while (next.length) {
			const nodes = next;
			next = [];
			for (const node of nodes) {
				if (protoAction !== "ignore" && Object.prototype.hasOwnProperty.call(node, "__proto__")) {
					if (safe === true) return null;
					else if (protoAction === "error") throw new SyntaxError("Object contains forbidden prototype property");
					delete node.__proto__;
				}
				if (constructorAction !== "ignore" && Object.prototype.hasOwnProperty.call(node, "constructor") && node.constructor !== null && typeof node.constructor === "object" && Object.prototype.hasOwnProperty.call(node.constructor, "prototype")) {
					if (safe === true) return null;
					else if (constructorAction === "error") throw new SyntaxError("Object contains forbidden prototype property");
					delete node.constructor;
				}
				for (const key in node) {
					const value = node[key];
					if (value && typeof value === "object") next.push(value);
				}
			}
		}
		return obj;
	}
	function parse(text, reviver, options) {
		const { stackTraceLimit } = Error;
		Error.stackTraceLimit = 0;
		try {
			return _parse(text, reviver, options);
		} finally {
			Error.stackTraceLimit = stackTraceLimit;
		}
	}
	function safeParse(text, reviver) {
		const { stackTraceLimit } = Error;
		Error.stackTraceLimit = 0;
		let result;
		try {
			result = _parse(text, reviver, { safe: true });
		} catch {
			result = void 0;
		} finally {
			Error.stackTraceLimit = stackTraceLimit;
		}
		return result;
	}
	module.exports = parse;
	module.exports.default = parse;
	module.exports.parse = parse;
	module.exports.safeParse = safeParse;
	module.exports.scan = filter;
}));

// node_modules/@fastify/deepmerge/index.js
var require_deepmerge = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const JSON_PROTO = Object.getPrototypeOf({});
	function defaultIsMergeableObjectFactory() {
		return function defaultIsMergeableObject(value) {
			return typeof value === "object" && value !== null && !(value instanceof RegExp) && !(value instanceof Date);
		};
	}
	function deepmergeConstructor(options) {
		function isNotPrototypeKey(value) {
			return value !== "constructor" && value !== "prototype" && value !== "__proto__";
		}
		function cloneArray(value) {
			let i = 0;
			const il = value.length;
			const result = new Array(il);
			for (; i < il; ++i) result[i] = clone(value[i]);
			return result;
		}
		function cloneObject(target) {
			const result = {};
			if (cloneProtoObject && Object.getPrototypeOf(target) !== JSON_PROTO) return cloneProtoObject(target);
			const targetKeys = getKeys(target);
			let i, il, key;
			for (i = 0, il = targetKeys.length; i < il; ++i) isNotPrototypeKey(key = targetKeys[i]) && (result[key] = clone(target[key]));
			return result;
		}
		function concatArrays(target, source) {
			const tl = target.length;
			const sl = source.length;
			let i = 0;
			const result = new Array(tl + sl);
			for (; i < tl; ++i) result[i] = clone(target[i]);
			for (i = 0; i < sl; ++i) result[i + tl] = clone(source[i]);
			return result;
		}
		const propertyIsEnumerable = Object.prototype.propertyIsEnumerable;
		function getSymbolsAndKeys(value) {
			const result = Object.keys(value);
			const keys = Object.getOwnPropertySymbols(value);
			for (let i = 0, il = keys.length; i < il; ++i) propertyIsEnumerable.call(value, keys[i]) && result.push(keys[i]);
			return result;
		}
		const getKeys = options?.symbols ? getSymbolsAndKeys : Object.keys;
		const cloneProtoObject = typeof options?.cloneProtoObject === "function" ? options.cloneProtoObject : void 0;
		const isMergeableObject = typeof options?.isMergeableObject === "function" ? options.isMergeableObject : defaultIsMergeableObjectFactory();
		const onlyDefinedProperties = options?.onlyDefinedProperties === true;
		function isPrimitive(value) {
			return typeof value !== "object" || value === null;
		}
		const mergeArray = options && typeof options.mergeArray === "function" ? options.mergeArray({
			clone,
			deepmerge: _deepmerge,
			getKeys,
			isMergeableObject
		}) : concatArrays;
		function clone(entry) {
			return isMergeableObject(entry) ? Array.isArray(entry) ? cloneArray(entry) : cloneObject(entry) : entry;
		}
		function mergeObject(target, source) {
			const result = {};
			const targetKeys = getKeys(target);
			const sourceKeys = getKeys(source);
			let i, il, key;
			for (i = 0, il = targetKeys.length; i < il; ++i) isNotPrototypeKey(key = targetKeys[i]) && sourceKeys.indexOf(key) === -1 && (result[key] = clone(target[key]));
			for (i = 0, il = sourceKeys.length; i < il; ++i) {
				if (!isNotPrototypeKey(key = sourceKeys[i])) continue;
				if (key in target) {
					if (targetKeys.indexOf(key) !== -1) {
						if (cloneProtoObject && isMergeableObject(source[key]) && Object.getPrototypeOf(source[key]) !== JSON_PROTO) result[key] = cloneProtoObject(source[key]);
						else result[key] = _deepmerge(target[key], source[key]);
					}
				} else {
					if (onlyDefinedProperties && typeof source[key] === "undefined") continue;
					result[key] = clone(source[key]);
				}
			}
			return result;
		}
		function _deepmerge(target, source) {
			if (onlyDefinedProperties && typeof source === "undefined") return clone(target);
			const sourceIsArray = Array.isArray(source);
			const targetIsArray = Array.isArray(target);
			if (isPrimitive(source)) return source;
			else if (!isMergeableObject(target)) return clone(source);
			else if (sourceIsArray && targetIsArray) return mergeArray(target, source);
			else if (sourceIsArray !== targetIsArray) return clone(source);
			else return mergeObject(target, source);
		}
		function _deepmergeAll() {
			switch (arguments.length) {
				case 0: return {};
				case 1: return clone(arguments[0]);
				case 2: return _deepmerge(arguments[0], arguments[1]);
			}
			let result;
			for (let i = 0, il = arguments.length; i < il; ++i) result = _deepmerge(result, arguments[i]);
			return result;
		}
		return options?.all ? _deepmergeAll : _deepmerge;
	}
	module.exports = deepmergeConstructor;
	module.exports.default = deepmergeConstructor;
	module.exports.deepmerge = deepmergeConstructor;
	Object.defineProperty(module.exports, "isMergeableObject", { get: defaultIsMergeableObjectFactory });
}));

// node_modules/cookie/dist/index.js
var dist_exports = /* @__PURE__ */ __exportAll({
	parseCookie: () => parseCookie,
	parseSetCookie: () => parseSetCookie,
	stringifyCookie: () => stringifyCookie,
	stringifySetCookie: () => stringifySetCookie
});
function parseCookie(str, options) {
	const obj = new NullObject();
	const len = str.length;
	if (len < 2) return obj;
	const dec = options?.decode ?? defaultDecode;
	let index = 0;
	do {
		const eqIdx = eqIndex(str, index, len);
		if (eqIdx === len) break;
		const endIdx = endIndex(str, index, len);
		if (eqIdx > endIdx) {
			index = str.lastIndexOf(";", eqIdx - 1) + 1;
			continue;
		}
		const key = valueSlice(str, index, eqIdx);
		if (obj[key] === void 0) obj[key] = dec(valueSlice(str, eqIdx + 1, endIdx));
		index = endIdx + 1;
	} while (index < len);
	return obj;
}
function stringifyCookie(cookie, options) {
	const enc = options?.encode ?? defaultEncode;
	const keys = Object.keys(cookie);
	let str = "";
	for (let i = 0; i < keys.length; i++) {
		const name = keys[i];
		const val = cookie[name];
		if (val === void 0) continue;
		if (!cookieNameRegExp.test(name)) throw new TypeError(`cookie name is invalid: ${name}`);
		const value = enc(val);
		if (enc !== defaultEncode && !cookieValueRegExp.test(value)) throw new TypeError(`cookie value is invalid: ${val}`);
		if (str) str += "; ";
		str += name + "=" + value;
	}
	return str;
}
function stringifySetCookie(cookie, options) {
	const enc = options?.encode ?? defaultEncode;
	if (!cookieNameRegExp.test(cookie.name)) throw new TypeError(`cookie name is invalid: ${cookie.name}`);
	const value = cookie.value == null ? "" : enc(cookie.value);
	if (enc !== defaultEncode && !cookieValueRegExp.test(value)) throw new TypeError(`cookie value is invalid: ${cookie.value}`);
	let str = cookie.name + "=" + value;
	if (cookie.maxAge !== void 0) {
		if (!Number.isSafeInteger(cookie.maxAge)) throw new TypeError(`cookie maxAge is invalid: ${cookie.maxAge}`);
		str += "; Max-Age=" + cookie.maxAge;
	}
	if (cookie.domain) {
		if (!domainValueRegExp.test(cookie.domain)) throw new TypeError(`cookie domain is invalid: ${cookie.domain}`);
		str += "; Domain=" + cookie.domain;
	}
	if (cookie.path) {
		if (!pathValueRegExp.test(cookie.path)) throw new TypeError(`cookie path is invalid: ${cookie.path}`);
		str += "; Path=" + cookie.path;
	}
	if (cookie.expires) {
		const year = cookie.expires.getUTCFullYear();
		if (!(year >= 1601 && year <= 9999)) throw new TypeError(`cookie expires is invalid: ${cookie.expires}`);
		str += "; Expires=" + cookie.expires.toUTCString();
	}
	if (cookie.httpOnly) str += "; HttpOnly";
	if (cookie.secure) str += "; Secure";
	if (cookie.partitioned) str += "; Partitioned";
	if (cookie.priority) switch (typeof cookie.priority === "string" ? cookie.priority.toLowerCase() : void 0) {
		case "low":
			str += "; Priority=Low";
			break;
		case "medium":
			str += "; Priority=Medium";
			break;
		case "high":
			str += "; Priority=High";
			break;
		default: throw new TypeError(`cookie priority is invalid: ${cookie.priority}`);
	}
	if (cookie.sameSite) switch (typeof cookie.sameSite === "string" ? cookie.sameSite.toLowerCase() : cookie.sameSite) {
		case true:
		case "strict":
			str += "; SameSite=Strict";
			break;
		case "lax":
			str += "; SameSite=Lax";
			break;
		case "none":
			str += "; SameSite=None";
			break;
		default: throw new TypeError(`cookie sameSite is invalid: ${cookie.sameSite}`);
	}
	return str;
}
function parseSetCookie(str, options) {
	const dec = options?.decode ?? defaultDecode;
	const len = str.length;
	const endIdx = endIndex(str, 0, len);
	let eqIdx = eqIndex(str, 0, len);
	const setCookie = eqIdx < endIdx ? {
		name: valueSlice(str, 0, eqIdx),
		value: dec(valueSlice(str, eqIdx + 1, endIdx))
	} : {
		name: "",
		value: dec(valueSlice(str, 0, endIdx))
	};
	let index = endIdx + 1;
	while (index < len) {
		const endIdx = endIndex(str, index, len);
		if (eqIdx < index) eqIdx = eqIndex(str, index, len);
		const attr = eqIdx < endIdx ? valueSlice(str, index, eqIdx) : valueSlice(str, index, endIdx);
		const val = eqIdx < endIdx ? valueSlice(str, eqIdx + 1, endIdx) : void 0;
		switch (attr.toLowerCase()) {
			case "httponly":
				setCookie.httpOnly = true;
				break;
			case "secure":
				setCookie.secure = true;
				break;
			case "partitioned":
				setCookie.partitioned = true;
				break;
			case "domain":
				setCookie.domain = val;
				break;
			case "path":
				setCookie.path = val;
				break;
			case "max-age":
				if (val && maxAgeRegExp.test(val)) setCookie.maxAge = Number(val);
				break;
			case "expires":
				if (!val) break;
				const date = new Date(val);
				if (Number.isFinite(date.valueOf())) setCookie.expires = date;
				break;
			case "priority":
				if (!val) break;
				const priority = val.toLowerCase();
				if (priority === "low" || priority === "medium" || priority === "high") setCookie.priority = priority;
				break;
			case "samesite":
				if (!val) break;
				const sameSite = val.toLowerCase();
				if (sameSite === "lax" || sameSite === "strict" || sameSite === "none") setCookie.sameSite = sameSite;
		}
		index = endIdx + 1;
	}
	return setCookie;
}
function endIndex(str, min, len) {
	const index = str.indexOf(";", min);
	return index === -1 ? len : index;
}
function eqIndex(str, min, len) {
	const index = str.indexOf("=", min);
	return index === -1 ? len : index;
}
function valueSlice(str, min, max) {
	if (min === max) return "";
	let start = min;
	let end = max;
	do {
		const code = str.charCodeAt(start);
		if (code !== 32 && code !== 9) break;
	} while (++start < end);
	while (end > start) {
		const code = str.charCodeAt(end - 1);
		if (code !== 32 && code !== 9) break;
		end--;
	}
	return str.slice(start, end);
}
function defaultDecode(str) {
	if (str.indexOf("%") === -1) return str;
	try {
		return decodeURIComponent(str);
	} catch (e) {
		return str;
	}
}
function defaultEncode(str) {
	return cookieOctetInvalidRegExp.test(str) ? encodeURIComponent(str) : str;
}
var cookieNameRegExp, cookieValueRegExp, cookieOctetInvalidRegExp, domainValueRegExp, pathValueRegExp, maxAgeRegExp, NullObject;
var init_dist = __esmMin((() => {
	cookieNameRegExp = /^[\u0021-\u003A\u003C\u003E-\u007E]+$/;
	cookieValueRegExp = /^[\u0021-\u003A\u003C-\u007E]*$/;
	cookieOctetInvalidRegExp = /[\u0000-\u0020\u007F-\uFFFF",;\\%]/;
	domainValueRegExp = /^([.]?[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;
	pathValueRegExp = /^[\u0020-\u003A\u003D-\u007E]*$/;
	maxAgeRegExp = /^-?\d+$/;
	NullObject = /* @__PURE__ */ (() => {
		const C = function() {};
		C.prototype = Object.create(null);
		return C;
	})();
}));

// node_modules/light-my-request/lib/cookies.js
var require_cookies = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { stringifySetCookie } = (init_dist(), __requireESM(dist_exports));
	function cookiePathMatches(cookiePath, requestPath) {
		const path = cookiePath || "/";
		if (requestPath === path) return true;
		if (!requestPath.startsWith(path)) return false;
		return path.endsWith("/") || requestPath.charAt(path.length) === "/";
	}
	function listCookies(cookies) {
		if (Array.isArray(cookies)) return cookies;
		return Object.keys(cookies).map((name) => {
			const item = cookies[name];
			if (item !== null && typeof item === "object") return {
				name: item.name || name,
				value: item.value,
				path: item.path
			};
			return {
				name,
				value: item
			};
		});
	}
	function encodeCookies(cookies, requestPath) {
		return listCookies(cookies).filter((item) => cookiePathMatches(item.path, requestPath)).map((item) => stringifySetCookie({
			name: item.name,
			value: item.value
		}));
	}
	module.exports = {
		cookiePathMatches,
		encodeCookies,
		listCookies
	};
}));

// node_modules/light-my-request/lib/parse-url.js
var require_parse_url = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { URL } = (/* @__PURE__ */ __require())("node:url");
	const BASE_URL = "http://localhost";
	module.exports = function parseURL(url, query) {
		if ((typeof url === "string" || Object.prototype.toString.call(url) === "[object String]") && url.startsWith("//")) url = BASE_URL + url;
		const result = typeof url === "object" ? Object.assign(new URL(BASE_URL), url) : new URL(url, BASE_URL);
		if (typeof query === "string") {
			query = new URLSearchParams(query);
			for (const key of query.keys()) {
				result.searchParams.delete(key);
				for (const value of query.getAll(key)) result.searchParams.append(key, value);
			}
		} else {
			const merged = Object.assign({}, url.query, query);
			for (const key in merged) {
				const value = merged[key];
				if (Array.isArray(value)) {
					result.searchParams.delete(key);
					for (const param of value) result.searchParams.append(key, param);
				} else result.searchParams.set(key, value);
			}
		}
		return result;
	};
}));

// node_modules/light-my-request/lib/form-data.js
var require_form_data = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { randomUUID } = (/* @__PURE__ */ __require())("node:crypto");
	const { Readable } = (/* @__PURE__ */ __require())("node:stream");
	let textEncoder;
	function isFormDataLike(payload) {
		return payload && typeof payload === "object" && typeof payload.append === "function" && typeof payload.delete === "function" && typeof payload.get === "function" && typeof payload.getAll === "function" && typeof payload.has === "function" && typeof payload.set === "function" && payload[Symbol.toStringTag] === "FormData";
	}
	function formDataToStream(formdata) {
		textEncoder = textEncoder ?? new TextEncoder();
		const boundary = `----formdata-${randomUUID()}`;
		const prefix = `--${boundary}\r\nContent-Disposition: form-data`;
		const escape = (str) => str.replace(/\n/g, "%0A").replace(/\r/g, "%0D").replace(/"/g, "%22");
		const normalizeLinefeeds = (value) => value.replace(/\r?\n|\r/g, "\r\n");
		const linebreak = new Uint8Array([13, 10]);
		async function* asyncIterator() {
			for (const [name, value] of formdata) if (typeof value === "string") {
				yield textEncoder.encode(`${prefix}; name="${escape(normalizeLinefeeds(name))}"\r\n\r\n`);
				yield textEncoder.encode(`${normalizeLinefeeds(value)}\r\n`);
			} else {
				let header = `${prefix}; name="${escape(normalizeLinefeeds(name))}"`;
				value.name && (header += `; filename="${escape(value.name)}"`);
				header += `\r\nContent-Type: ${value.type || "application/octet-stream"}\r\n\r\n`;
				yield textEncoder.encode(header);
				if (value.stream) yield* value.stream();
				else yield value;
				yield linebreak;
			}
			yield textEncoder.encode(`--${boundary}--`);
		}
		return {
			stream: Readable.from(asyncIterator()),
			contentType: `multipart/form-data; boundary=${boundary}`
		};
	}
	module.exports.isFormDataLike = isFormDataLike;
	module.exports.formDataToStream = formDataToStream;
}));

// node_modules/light-my-request/lib/request.js
var require_request = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const { Readable, addAbortSignal } = (/* @__PURE__ */ __require())("node:stream");
	const util = (/* @__PURE__ */ __require())("node:util");
	const assert = (/* @__PURE__ */ __require())("node:assert");
	const { createDeprecation } = require_process_warning();
	const { encodeCookies } = require_cookies();
	const parseURL = require_parse_url();
	const { isFormDataLike, formDataToStream } = require_form_data();
	const { EventEmitter } = (/* @__PURE__ */ __require())("node:events");
	const FST_LIGHTMYREQUEST_DEP01 = createDeprecation({
		name: "FastifyDeprecationLightMyRequest",
		code: "FST_LIGHTMYREQUEST_DEP01",
		message: "You are accessing \"request.connection\", use \"request.socket\" instead."
	});
	function hostHeaderFromURL(parsedURL) {
		return parsedURL.port ? parsedURL.host : parsedURL.hostname + (parsedURL.protocol === "https:" ? ":443" : ":80");
	}
	const SINGLE_VALUE_HEADERS = /* @__PURE__ */ new Set([
		"age",
		"authorization",
		"content-length",
		"content-type",
		"etag",
		"expires",
		"from",
		"host",
		"if-modified-since",
		"if-unmodified-since",
		"last-modified",
		"location",
		"max-forwards",
		"proxy-authorization",
		"referer",
		"retry-after",
		"server",
		"user-agent"
	]);
	function joinHeaderValues(field, values) {
		if (field === "set-cookie") return values.slice();
		if (SINGLE_VALUE_HEADERS.has(field)) return values[0];
		return values.join(field === "cookie" ? "; " : ", ");
	}
	var MockSocket = class extends EventEmitter {
		constructor(remoteAddress) {
			super();
			this.remoteAddress = remoteAddress;
		}
	};
	function CustomRequest(options) {
		return new _CustomLMRRequest(this);
		function _CustomLMRRequest(obj) {
			Request.call(obj, {
				...options,
				Request: void 0
			});
			Object.assign(this, obj);
			for (const fn of Object.keys(Request.prototype)) this.constructor.prototype[fn] = Request.prototype[fn];
			util.inherits(this.constructor, options.Request);
			return this;
		}
	}
	function Request(options) {
		Readable.call(this, { autoDestroy: false });
		const parsedURL = parseURL(options.url || options.path, options.query);
		this.url = parsedURL.pathname + parsedURL.search;
		this.aborted = false;
		this.httpVersionMajor = 1;
		this.httpVersionMinor = 1;
		this.httpVersion = "1.1";
		this.method = options.method ? options.method.toUpperCase() : "GET";
		this.headers = {};
		this.rawHeaders = [];
		this.isLightMyRequest = true;
		const headers = options.headers || {};
		const multiValueHeaders = /* @__PURE__ */ new Map();
		for (const field in headers) {
			const fieldLowerCase = field.toLowerCase();
			const value = headers[field];
			if ((fieldLowerCase === "user-agent" || fieldLowerCase === "content-type") && value === void 0) {
				this.headers[fieldLowerCase] = void 0;
				continue;
			}
			if (Array.isArray(value)) {
				const rawValues = [];
				for (const item of value) {
					assert(item !== void 0, "invalid value \"undefined\" for header " + field);
					rawValues.push("" + item);
				}
				multiValueHeaders.set(fieldLowerCase, rawValues);
				this.headers[fieldLowerCase] = joinHeaderValues(fieldLowerCase, rawValues);
				continue;
			}
			assert(value !== void 0, "invalid value \"undefined\" for header " + field);
			this.headers[fieldLowerCase] = "" + value;
		}
		if ("user-agent" in this.headers === false) this.headers["user-agent"] = "lightMyRequest";
		this.headers.host = this.headers.host || options.authority || hostHeaderFromURL(parsedURL);
		if (options.cookies) {
			const cookieValues = encodeCookies(options.cookies, parsedURL.pathname);
			if (this.headers.cookie) cookieValues.unshift(this.headers.cookie);
			this.headers.cookie = cookieValues.join("; ");
			multiValueHeaders.delete("cookie");
		}
		this.socket = new MockSocket(options.remoteAddress || "127.0.0.1");
		let payload = options.payload || options.body || null;
		let payloadResume = payload && typeof payload.resume === "function";
		if (isFormDataLike(payload)) {
			const stream = formDataToStream(payload);
			payload = stream.stream;
			payloadResume = true;
			this.headers["content-type"] = stream.contentType;
			this.headers["transfer-encoding"] = "chunked";
		}
		if (payload && typeof payload !== "string" && !payloadResume && !Buffer.isBuffer(payload)) {
			payload = JSON.stringify(payload);
			if ("content-type" in this.headers === false) this.headers["content-type"] = "application/json";
		}
		if (payload && !payloadResume && !Object.hasOwn(this.headers, "content-length")) this.headers["content-length"] = (Buffer.isBuffer(payload) ? payload.length : Buffer.byteLength(payload)).toString();
		for (const header of Object.keys(this.headers)) {
			const rawValues = multiValueHeaders.get(header);
			if (rawValues !== void 0) for (const value of rawValues) this.rawHeaders.push(header, value);
			else this.rawHeaders.push(header, this.headers[header]);
		}
		this._lightMyRequest = {
			payload,
			isDone: false,
			simulate: options.simulate || {},
			payloadAsStream: options.payloadAsStream,
			signal: options.signal
		};
		const signal = options.signal;
		/* c8 ignore next 3 */
		if (signal) addAbortSignal(signal, this);
		{
			const payload = this._lightMyRequest.payload;
			if (payload?._readableState) {
				this._read = readStream;
				payload.on("error", (err) => {
					this.destroy(err);
				});
				payload.on("end", () => {
					this.push(null);
				});
			} else this._read = readEverythingElse;
		}
		return this;
	}
	function readStream() {
		const payload = this._lightMyRequest.payload;
		let more = true;
		let pushed = false;
		let chunk;
		while (more && (chunk = payload.read())) {
			pushed = true;
			more = this.push(chunk);
		}
		if (more && !pushed) this._lightMyRequest.payload.once("readable", this._read.bind(this));
	}
	function readEverythingElse() {
		setImmediate(() => {
			if (this._lightMyRequest.isDone) {
				if (this._lightMyRequest.simulate.end !== false) this.push(null);
				return;
			}
			this._lightMyRequest.isDone = true;
			if (this._lightMyRequest.payload) {
				if (this._lightMyRequest.simulate.split) {
					this.push(this._lightMyRequest.payload.slice(0, 1));
					this.push(this._lightMyRequest.payload.slice(1));
				} else this.push(this._lightMyRequest.payload);
			}
			if (this._lightMyRequest.simulate.error) this.emit("error", /* @__PURE__ */ new Error("Simulated"));
			if (this._lightMyRequest.simulate.close) this.emit("close");
			if (this._lightMyRequest.simulate.end !== false) this.push(null);
		});
	}
	util.inherits(Request, Readable);
	util.inherits(CustomRequest, Request);
	Object.defineProperty(Request.prototype, "connection", {
		get() {
			FST_LIGHTMYREQUEST_DEP01();
			return this.socket;
		},
		configurable: true
	});
	Request.prototype.destroy = function(error) {
		if (this.destroyed || this._lightMyRequest.isDone) return;
		this.destroyed = true;
		if (error) {
			this._error = true;
			process.nextTick(() => this.emit("error", error));
		}
		process.nextTick(() => this.emit("close"));
	};
	module.exports = Request;
	module.exports.Request = Request;
	module.exports.CustomRequest = CustomRequest;
}));

// node_modules/set-cookie-parser/dist/set-cookie.cjs
var require_set_cookie = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var defaultParseOptions = {
		decodeValues: true,
		map: false,
		silent: false,
		split: "auto"
	};
	function isForbiddenKey(key) {
		return typeof key !== "string" || key in {};
	}
	function createNullObj() {
		return Object.create(null);
	}
	function isNonEmptyString(str) {
		return typeof str === "string" && !!str.trim();
	}
	function parseString(setCookieValue, options) {
		var parts = setCookieValue.split(";");
		var nameValuePairStr = parts.shift();
		if (!isNonEmptyString(nameValuePairStr)) return null;
		var parsed = parseNameValuePair(nameValuePairStr);
		var name = parsed.name;
		var value = parsed.value;
		if (!name && !value) return null;
		options = options ? Object.assign({}, defaultParseOptions, options) : defaultParseOptions;
		if (isForbiddenKey(name)) {
			if (!options.silent) console.warn("set-cookie-parser: dropping cookie due to name:", name);
			return null;
		}
		try {
			value = options.decodeValues ? decodeURIComponent(value) : value;
		} catch (e) {
			if (!options.silent) console.error("set-cookie-parser: failed to decode cookie value. Set options.decodeValues=false to disable decoding.", e);
		}
		var cookie = createNullObj();
		cookie.name = name;
		cookie.value = value;
		parts.forEach(function(part) {
			var eqIdx = part.indexOf("=");
			var key = (eqIdx === -1 ? part : part.substring(0, eqIdx)).trim().toLowerCase();
			if (isForbiddenKey(key) || key === "name" || key === "value") {
				if (!options.silent) console.warn("set-cookie-parser: ignoring attribute:", part);
				return;
			}
			var value = eqIdx === -1 ? "" : part.substring(eqIdx + 1).trim();
			if (key === "expires") {
				var expires = parseCookieDate(value, options);
				if (Number.isNaN(expires.getTime())) {
					if (!options.silent) console.error("set-cookie-parser: failed to parse expires time:", value);
				} else cookie.expires = expires;
			} else if (key === "max-age") {
				if (/^-?\d+$/.test(value)) cookie.maxAge = parseInt(value, 10);
				else if (!options.silent) console.error("set-cookie-parser: failed to parse max-age:", value);
			} else if (key === "secure") cookie.secure = true;
			else if (key === "httponly") cookie.httpOnly = true;
			else if (key === "samesite") cookie.sameSite = value;
			else if (key === "partitioned") cookie.partitioned = true;
			else if (key) cookie[key] = value;
		});
		return cookie;
	}
	var MONTHS = [
		"jan",
		"feb",
		"mar",
		"apr",
		"may",
		"jun",
		"jul",
		"aug",
		"sep",
		"oct",
		"nov",
		"dec"
	];
	function parseCookieDate(str, options) {
		if (/^[+-]?\d+$/.test(str)) return /* @__PURE__ */ new Date(NaN);
		var tokens = str.split(/[\t\x20-\x2F\x3B-\x40\x5B-\x60\x7B-\x7E]+/);
		var time, day, month, year, match;
		var zone = [];
		for (var i = 0; i < tokens.length; i++) {
			var token = tokens[i];
			if (!token) continue;
			if (!time && (match = /^(\d{1,2}):(\d{1,2}):(\d{1,2})(?:\D|$)/.exec(token))) time = match;
			else if (day === void 0 && (match = /^(\d{1,2})(?:\D|$)/.exec(token))) day = parseInt(match[1], 10);
			else if (month === void 0 && MONTHS.indexOf(token.slice(0, 3).toLowerCase()) !== -1) month = MONTHS.indexOf(token.slice(0, 3).toLowerCase());
			else if (year === void 0 && (match = /^(\d{2,4})(?:\D|$)/.exec(token))) year = parseInt(match[1], 10);
			else if (isZoneToken(token)) zone.push(token);
		}
		if (year >= 70 && year <= 99) year += 1900;
		else if (year >= 0 && year <= 69) year += 2e3;
		if (time && day >= 1 && day <= 31 && month !== void 0 && year >= 1601) {
			var hours = parseInt(time[1], 10);
			var minutes = parseInt(time[2], 10);
			var seconds = parseInt(time[3], 10);
			if (hours <= 23 && minutes <= 59 && seconds <= 59) {
				var date = new Date(Date.UTC(year, month, day, hours, minutes, seconds));
				if (date.getUTCDate() === day) {
					if (zone.length && !options.silent) console.warn("set-cookie-parser: ignoring time zone in expires, cookie dates are always UTC (rfc6265 5.1.1):", str);
					return date;
				}
				return /* @__PURE__ */ new Date(NaN);
			}
		}
		return new Date(str);
	}
	var WEEKDAYS = [
		"sun",
		"mon",
		"tue",
		"wed",
		"thu",
		"fri",
		"sat"
	];
	function isZoneToken(token) {
		if (/^(est5edt|cst6cdt|mst7mdt|pst8pdt)$/i.test(token)) return true;
		if (/^[a-z]+$/i.test(token)) {
			var lower = token.toLowerCase();
			return !/^(gmt|utc|ut|z)$/.test(lower) && WEEKDAYS.indexOf(lower.slice(0, 3)) === -1;
		}
		return /^\d{1,2}(:?\d{2})?$/.test(token) && /[1-9]/.test(token);
	}
	function parseNameValuePair(nameValuePairStr) {
		var name = "";
		var value = "";
		var nameValueArr = nameValuePairStr.split("=");
		if (nameValueArr.length > 1) {
			name = nameValueArr.shift();
			value = nameValueArr.join("=");
		} else value = nameValuePairStr;
		return {
			name: trimWsp(name),
			value: trimWsp(value)
		};
	}
	function trimWsp(str) {
		var start = 0;
		var end = str.length;
		while (start < end && isWsp(str.charCodeAt(start))) start += 1;
		while (end > start && isWsp(str.charCodeAt(end - 1))) end -= 1;
		return str.substring(start, end);
	}
	function isWsp(code) {
		return code === 32 || code === 9;
	}
	function parseSetCookie(input, options) {
		options = options ? Object.assign({}, defaultParseOptions, options) : defaultParseOptions;
		if (!input) {
			if (!options.map) return [];
			else return createNullObj();
		}
		if (input.headers) {
			if (typeof input.headers.getSetCookie === "function") input = input.headers.getSetCookie();
			else if (input.headers["set-cookie"]) input = input.headers["set-cookie"];
			else {
				var sch = input.headers[Object.keys(input.headers).find(function(key) {
					return key.toLowerCase() === "set-cookie";
				})];
				if (!sch && input.headers.cookie && !options.silent) console.warn("Warning: set-cookie-parser appears to have been called on a request object. It is designed to parse Set-Cookie headers from responses, not Cookie headers from requests.");
				input = sch;
			}
		}
		var split = options.split;
		var isArray = Array.isArray(input);
		if (split === "auto") split = !isArray;
		if (!isArray) input = [input];
		input = input.filter(isNonEmptyString);
		if (split) input = input.map(splitCookiesString).flat();
		if (!options.map) return input.map(function(str) {
			return parseString(str, options);
		}).filter(Boolean);
		else {
			var cookies = createNullObj();
			return input.reduce(function(cookies, str) {
				var cookie = parseString(str, options);
				if (cookie) cookies[cookie.name] = cookie;
				return cookies;
			}, cookies);
		}
	}
	function splitCookiesString(cookiesString) {
		if (Array.isArray(cookiesString)) return cookiesString;
		if (typeof cookiesString !== "string") return [];
		var cookiesStrings = [];
		var pos = 0;
		var start;
		var ch;
		var lastComma;
		var nextStart;
		var cookiesSeparatorFound;
		function skipWhitespace() {
			while (pos < cookiesString.length && /\s/.test(cookiesString.charAt(pos))) pos += 1;
			return pos < cookiesString.length;
		}
		function notSpecialChar() {
			ch = cookiesString.charAt(pos);
			return ch !== "=" && ch !== ";" && ch !== ",";
		}
		while (pos < cookiesString.length) {
			start = pos;
			cookiesSeparatorFound = false;
			while (skipWhitespace()) {
				ch = cookiesString.charAt(pos);
				if (ch === ",") {
					lastComma = pos;
					pos += 1;
					skipWhitespace();
					nextStart = pos;
					while (pos < cookiesString.length && notSpecialChar()) pos += 1;
					if (pos < cookiesString.length && cookiesString.charAt(pos) === "=") {
						cookiesSeparatorFound = true;
						pos = nextStart;
						cookiesStrings.push(cookiesString.substring(start, lastComma));
						start = pos;
					} else pos = lastComma + 1;
				} else pos += 1;
			}
			if (!cookiesSeparatorFound || pos >= cookiesString.length) cookiesStrings.push(cookiesString.substring(start, cookiesString.length));
		}
		return cookiesStrings;
	}
	parseSetCookie.parseSetCookie = parseSetCookie;
	parseSetCookie.parse = parseSetCookie;
	parseSetCookie.parseString = parseString;
	parseSetCookie.splitCookiesString = splitCookiesString;
	module.exports = parseSetCookie;
}));

// node_modules/light-my-request/lib/response.js
var require_response = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const http = (/* @__PURE__ */ __require())("node:http");
	const { Writable, Readable, addAbortSignal } = (/* @__PURE__ */ __require())("node:stream");
	const util = (/* @__PURE__ */ __require())("node:util");
	const setCookie = require_set_cookie();
	function Response(req, onEnd, reject) {
		http.ServerResponse.call(this, req);
		this.isLightMyRequest = true;
		if (req._lightMyRequest?.payloadAsStream) {
			const read = this.emit.bind(this, "drain");
			this._lightMyRequest = {
				headers: null,
				trailers: {},
				stream: new Readable({ read })
			};
			const signal = req._lightMyRequest.signal;
			if (signal) addAbortSignal(signal, this._lightMyRequest.stream);
		} else this._lightMyRequest = {
			headers: null,
			trailers: {},
			payloadChunks: []
		};
		this.setHeader("foo", "bar");
		this.removeHeader("foo");
		this.assignSocket(getNullSocket());
		this._promiseCallback = typeof reject === "function";
		let called = false;
		const onEndSuccess = (payload) => {
			if (called) return;
			called = true;
			if (this._promiseCallback) return process.nextTick(() => onEnd(payload));
			process.nextTick(() => onEnd(null, payload));
		};
		this._lightMyRequest.onEndSuccess = onEndSuccess;
		let finished = false;
		const onEndFailure = (err) => {
			if (called) {
				if (this._lightMyRequest.stream && !finished) {
					if (!err) {
						err = /* @__PURE__ */ new Error("response destroyed before completion");
						err.code = "LIGHT_ECONNRESET";
					}
					this._lightMyRequest.stream.destroy(err);
					this._lightMyRequest.stream.on("error", () => {});
				}
				return;
			}
			called = true;
			if (!err) {
				err = /* @__PURE__ */ new Error("response destroyed before completion");
				err.code = "LIGHT_ECONNRESET";
			}
			if (this._promiseCallback) return process.nextTick(() => reject(err));
			process.nextTick(() => onEnd(err, null));
		};
		if (this._lightMyRequest.stream) this.once("finish", () => {
			finished = true;
			this._lightMyRequest.stream.push(null);
		});
		else this.once("finish", () => {
			const res = generatePayload(this);
			res.raw.req = req;
			onEndSuccess(res);
		});
		this.connection.once("error", onEndFailure);
		this.once("error", onEndFailure);
		this.once("close", onEndFailure);
	}
	util.inherits(Response, http.ServerResponse);
	Response.prototype.setTimeout = function(msecs, callback) {
		this.timeoutHandle = setTimeout(() => {
			this.emit("timeout");
		}, msecs);
		this.on("timeout", callback);
		return this;
	};
	Response.prototype.writeHead = function() {
		const result = http.ServerResponse.prototype.writeHead.apply(this, arguments);
		copyHeaders(this);
		if (this._lightMyRequest.stream) this._lightMyRequest.onEndSuccess(generatePayload(this));
		return result;
	};
	Response.prototype.write = function(data, encoding, callback) {
		if (this.timeoutHandle) clearTimeout(this.timeoutHandle);
		if (canSkipSocket(this, data)) {
			if (typeof encoding === "function") {
				callback = encoding;
				encoding = null;
			}
			if (!this._header) this._implicitHeader();
			if (typeof callback === "function") process.nextTick(callback);
		} else http.ServerResponse.prototype.write.call(this, data, encoding, callback);
		if (!this._hasBody) return true;
		if (this._lightMyRequest.stream) return this._lightMyRequest.stream.push(data instanceof Uint8Array ? data : Buffer.from(data, encoding));
		else {
			this._lightMyRequest.payloadChunks.push(Buffer.from(data, encoding));
			return true;
		}
	};
	Response.prototype.end = function(data, encoding, callback) {
		if (typeof data === "function") {
			callback = data;
			data = null;
		} else if (typeof encoding === "function") {
			callback = encoding;
			encoding = null;
		}
		if (data) this.write(data, encoding);
		http.ServerResponse.prototype.end.call(this, callback);
		this.emit("finish");
		this.destroy();
	};
	Response.prototype.destroy = function(error) {
		if (this.destroyed) return;
		this.destroyed = true;
		if (error) process.nextTick(() => this.emit("error", error));
		process.nextTick(() => this.emit("close"));
	};
	Response.prototype.addTrailers = function(trailers) {
		for (const key in trailers) this._lightMyRequest.trailers[key.toLowerCase().trim()] = trailers[key].toString().trim();
	};
	function generatePayload(response) {
		/* c8 ignore next 3  */
		if (response._lightMyRequest.headers === null) copyHeaders(response);
		serializeHeaders(response);
		const res = {
			raw: { res: response },
			headers: response._lightMyRequest.headers,
			statusCode: response.statusCode,
			statusMessage: response.statusMessage,
			trailers: {},
			get cookies() {
				return setCookie.parse(this);
			}
		};
		res.trailers = response._lightMyRequest.trailers;
		if (response._lightMyRequest.payloadChunks) {
			const rawBuffer = Buffer.concat(response._lightMyRequest.payloadChunks);
			res.rawPayload = rawBuffer;
			res.payload = rawBuffer.toString();
			res.body = res.payload;
			res.json = function parseJsonPayload() {
				return JSON.parse(res.payload);
			};
		} else res.json = function() {
			throw new Error("Response payload is not available with payloadAsStream: true");
		};
		res.stream = function streamPayload() {
			if (response._lightMyRequest.stream) return response._lightMyRequest.stream;
			return Readable.from(response._lightMyRequest.payloadChunks);
		};
		return res;
	}
	function canSkipSocket(response, data) {
		return !response.writableEnded && !response.destroyed && !response.strictContentLength && (typeof data === "string" || data instanceof Uint8Array);
	}
	function getNullSocket() {
		return new Writable({ write(_chunk, _encoding, callback) {
			callback();
		} });
	}
	function serializeHeaders(response) {
		const headers = response._lightMyRequest.headers;
		for (const headerName of Object.keys(headers)) {
			const headerValue = headers[headerName];
			if (Array.isArray(headerValue)) headers[headerName] = headerValue.map((value) => "" + value);
			else headers[headerName] = "" + headerValue;
		}
	}
	function copyHeaders(response) {
		response._lightMyRequest.headers = Object.assign({}, response.getHeaders());
		[
			"Date",
			"Connection",
			"Transfer-Encoding"
		].forEach((name) => {
			const regex = new RegExp("\\r\\n" + name + ": ([^\\r]*)\\r\\n");
			const field = response._header?.match(regex);
			if (field) response._lightMyRequest.headers[name.toLowerCase()] = field[1];
		});
	}
	module.exports = Response;
}));

// node_modules/light-my-request/lib/config-validator.js
/* c8 ignore start */
var require_config_validator = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	module.exports = validate10;
	module.exports.default = validate10;
	const schema11 = {
		"type": "object",
		"properties": {
			"url": { "oneOf": [{ "type": "string" }, {
				"type": "object",
				"properties": {
					"protocol": { "type": "string" },
					"hostname": { "type": "string" },
					"pathname": { "type": "string" }
				},
				"additionalProperties": true,
				"required": ["pathname"]
			}] },
			"path": { "oneOf": [{ "type": "string" }, {
				"type": "object",
				"properties": {
					"protocol": { "type": "string" },
					"hostname": { "type": "string" },
					"pathname": { "type": "string" }
				},
				"additionalProperties": true,
				"required": ["pathname"]
			}] },
			"cookies": { "anyOf": [{
				"type": "object",
				"additionalProperties": true
			}, {
				"type": "array",
				"items": {
					"type": "object",
					"properties": {
						"name": { "type": "string" },
						"value": { "type": "string" }
					},
					"required": ["name", "value"],
					"additionalProperties": true
				}
			}] },
			"headers": {
				"type": "object",
				"additionalProperties": true
			},
			"query": { "anyOf": [{
				"type": "object",
				"additionalProperties": true
			}, { "type": "string" }] },
			"simulate": {
				"type": "object",
				"properties": {
					"end": { "type": "boolean" },
					"split": { "type": "boolean" },
					"error": { "type": "boolean" },
					"close": { "type": "boolean" }
				}
			},
			"authority": { "type": "string" },
			"remoteAddress": { "type": "string" },
			"method": {
				"type": "string",
				"enum": [
					"ACL",
					"BIND",
					"CHECKOUT",
					"CONNECT",
					"COPY",
					"DELETE",
					"GET",
					"HEAD",
					"LINK",
					"LOCK",
					"M-SEARCH",
					"MERGE",
					"MKACTIVITY",
					"MKCALENDAR",
					"MKCOL",
					"MOVE",
					"NOTIFY",
					"OPTIONS",
					"PATCH",
					"POST",
					"PROPFIND",
					"PROPPATCH",
					"PURGE",
					"PUT",
					"QUERY",
					"REBIND",
					"REPORT",
					"SEARCH",
					"SOURCE",
					"SUBSCRIBE",
					"TRACE",
					"UNBIND",
					"UNLINK",
					"UNLOCK",
					"UNSUBSCRIBE",
					"acl",
					"bind",
					"checkout",
					"connect",
					"copy",
					"delete",
					"get",
					"head",
					"link",
					"lock",
					"m-search",
					"merge",
					"mkactivity",
					"mkcalendar",
					"mkcol",
					"move",
					"notify",
					"options",
					"patch",
					"post",
					"propfind",
					"proppatch",
					"purge",
					"put",
					"query",
					"rebind",
					"report",
					"search",
					"source",
					"subscribe",
					"trace",
					"unbind",
					"unlink",
					"unlock",
					"unsubscribe"
				]
			},
			"validate": { "type": "boolean" }
		},
		"additionalProperties": true,
		"oneOf": [{ "required": ["url"] }, { "required": ["path"] }]
	};
	function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
		let vErrors = null;
		let errors = 0;
		const _errs1 = errors;
		let valid0 = false;
		let passing0 = null;
		const _errs2 = errors;
		if (data && typeof data == "object" && !Array.isArray(data)) {
			let missing0;
			if (data.url === void 0 && (missing0 = "url")) {
				const err0 = {
					instancePath,
					schemaPath: "#/oneOf/0/required",
					keyword: "required",
					params: { missingProperty: missing0 },
					message: "must have required property '" + missing0 + "'"
				};
				if (vErrors === null) vErrors = [err0];
				else vErrors.push(err0);
				errors++;
			}
		}
		var _valid0 = _errs2 === errors;
		if (_valid0) {
			valid0 = true;
			passing0 = 0;
		}
		const _errs3 = errors;
		if (data && typeof data == "object" && !Array.isArray(data)) {
			let missing1;
			if (data.path === void 0 && (missing1 = "path")) {
				const err1 = {
					instancePath,
					schemaPath: "#/oneOf/1/required",
					keyword: "required",
					params: { missingProperty: missing1 },
					message: "must have required property '" + missing1 + "'"
				};
				if (vErrors === null) vErrors = [err1];
				else vErrors.push(err1);
				errors++;
			}
		}
		var _valid0 = _errs3 === errors;
		if (_valid0 && valid0) {
			valid0 = false;
			passing0 = [passing0, 1];
		} else if (_valid0) {
			valid0 = true;
			passing0 = 1;
		}
		if (!valid0) {
			const err2 = {
				instancePath,
				schemaPath: "#/oneOf",
				keyword: "oneOf",
				params: { passingSchemas: passing0 },
				message: "must match exactly one schema in oneOf"
			};
			if (vErrors === null) vErrors = [err2];
			else vErrors.push(err2);
			errors++;
			validate10.errors = vErrors;
			return false;
		} else {
			errors = _errs1;
			if (vErrors !== null) {
				if (_errs1) vErrors.length = _errs1;
				else vErrors = null;
			}
		}
		if (errors === 0) {
			if (data && typeof data == "object" && !Array.isArray(data)) {
				if (data.url !== void 0) {
					let data0 = data.url;
					const _errs5 = errors;
					const _errs6 = errors;
					let valid2 = false;
					let passing1 = null;
					const _errs7 = errors;
					if (typeof data0 !== "string") {
						let dataType0 = typeof data0;
						let coerced0 = void 0;
						if (!(coerced0 !== void 0)) {
							if (dataType0 == "number" || dataType0 == "boolean") coerced0 = "" + data0;
							else if (data0 === null) coerced0 = "";
							else {
								const err3 = {
									instancePath: instancePath + "/url",
									schemaPath: "#/properties/url/oneOf/0/type",
									keyword: "type",
									params: { type: "string" },
									message: "must be string"
								};
								if (vErrors === null) vErrors = [err3];
								else vErrors.push(err3);
								errors++;
							}
						}
						if (coerced0 !== void 0) {
							data0 = coerced0;
							if (data !== void 0) data["url"] = coerced0;
						}
					}
					var _valid1 = _errs7 === errors;
					if (_valid1) {
						valid2 = true;
						passing1 = 0;
					}
					const _errs9 = errors;
					if (errors === _errs9) {
						if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
							let missing2;
							if (data0.pathname === void 0 && (missing2 = "pathname")) {
								const err4 = {
									instancePath: instancePath + "/url",
									schemaPath: "#/properties/url/oneOf/1/required",
									keyword: "required",
									params: { missingProperty: missing2 },
									message: "must have required property '" + missing2 + "'"
								};
								if (vErrors === null) vErrors = [err4];
								else vErrors.push(err4);
								errors++;
							} else {
								if (data0.protocol !== void 0) {
									let data1 = data0.protocol;
									const _errs12 = errors;
									if (typeof data1 !== "string") {
										let dataType1 = typeof data1;
										let coerced1 = void 0;
										if (!(coerced1 !== void 0)) {
											if (dataType1 == "number" || dataType1 == "boolean") coerced1 = "" + data1;
											else if (data1 === null) coerced1 = "";
											else {
												const err5 = {
													instancePath: instancePath + "/url/protocol",
													schemaPath: "#/properties/url/oneOf/1/properties/protocol/type",
													keyword: "type",
													params: { type: "string" },
													message: "must be string"
												};
												if (vErrors === null) vErrors = [err5];
												else vErrors.push(err5);
												errors++;
											}
										}
										if (coerced1 !== void 0) {
											data1 = coerced1;
											if (data0 !== void 0) data0["protocol"] = coerced1;
										}
									}
									var valid3 = _errs12 === errors;
								} else var valid3 = true;
								if (valid3) {
									if (data0.hostname !== void 0) {
										let data2 = data0.hostname;
										const _errs14 = errors;
										if (typeof data2 !== "string") {
											let dataType2 = typeof data2;
											let coerced2 = void 0;
											if (!(coerced2 !== void 0)) {
												if (dataType2 == "number" || dataType2 == "boolean") coerced2 = "" + data2;
												else if (data2 === null) coerced2 = "";
												else {
													const err6 = {
														instancePath: instancePath + "/url/hostname",
														schemaPath: "#/properties/url/oneOf/1/properties/hostname/type",
														keyword: "type",
														params: { type: "string" },
														message: "must be string"
													};
													if (vErrors === null) vErrors = [err6];
													else vErrors.push(err6);
													errors++;
												}
											}
											if (coerced2 !== void 0) {
												data2 = coerced2;
												if (data0 !== void 0) data0["hostname"] = coerced2;
											}
										}
										var valid3 = _errs14 === errors;
									} else var valid3 = true;
									if (valid3) {
										if (data0.pathname !== void 0) {
											let data3 = data0.pathname;
											const _errs16 = errors;
											if (typeof data3 !== "string") {
												let dataType3 = typeof data3;
												let coerced3 = void 0;
												if (!(coerced3 !== void 0)) {
													if (dataType3 == "number" || dataType3 == "boolean") coerced3 = "" + data3;
													else if (data3 === null) coerced3 = "";
													else {
														const err7 = {
															instancePath: instancePath + "/url/pathname",
															schemaPath: "#/properties/url/oneOf/1/properties/pathname/type",
															keyword: "type",
															params: { type: "string" },
															message: "must be string"
														};
														if (vErrors === null) vErrors = [err7];
														else vErrors.push(err7);
														errors++;
													}
												}
												if (coerced3 !== void 0) {
													data3 = coerced3;
													if (data0 !== void 0) data0["pathname"] = coerced3;
												}
											}
											var valid3 = _errs16 === errors;
										} else var valid3 = true;
									}
								}
							}
						} else {
							const err8 = {
								instancePath: instancePath + "/url",
								schemaPath: "#/properties/url/oneOf/1/type",
								keyword: "type",
								params: { type: "object" },
								message: "must be object"
							};
							if (vErrors === null) vErrors = [err8];
							else vErrors.push(err8);
							errors++;
						}
					}
					var _valid1 = _errs9 === errors;
					if (_valid1 && valid2) {
						valid2 = false;
						passing1 = [passing1, 1];
					} else if (_valid1) {
						valid2 = true;
						passing1 = 1;
					}
					if (!valid2) {
						const err9 = {
							instancePath: instancePath + "/url",
							schemaPath: "#/properties/url/oneOf",
							keyword: "oneOf",
							params: { passingSchemas: passing1 },
							message: "must match exactly one schema in oneOf"
						};
						if (vErrors === null) vErrors = [err9];
						else vErrors.push(err9);
						errors++;
						validate10.errors = vErrors;
						return false;
					} else {
						errors = _errs6;
						if (vErrors !== null) {
							if (_errs6) vErrors.length = _errs6;
							else vErrors = null;
						}
					}
					var valid1 = _errs5 === errors;
				} else var valid1 = true;
				if (valid1) {
					if (data.path !== void 0) {
						let data4 = data.path;
						const _errs18 = errors;
						const _errs19 = errors;
						let valid4 = false;
						let passing2 = null;
						const _errs20 = errors;
						if (typeof data4 !== "string") {
							let dataType4 = typeof data4;
							let coerced4 = void 0;
							if (!(coerced4 !== void 0)) {
								if (dataType4 == "number" || dataType4 == "boolean") coerced4 = "" + data4;
								else if (data4 === null) coerced4 = "";
								else {
									const err10 = {
										instancePath: instancePath + "/path",
										schemaPath: "#/properties/path/oneOf/0/type",
										keyword: "type",
										params: { type: "string" },
										message: "must be string"
									};
									if (vErrors === null) vErrors = [err10];
									else vErrors.push(err10);
									errors++;
								}
							}
							if (coerced4 !== void 0) {
								data4 = coerced4;
								if (data !== void 0) data["path"] = coerced4;
							}
						}
						var _valid2 = _errs20 === errors;
						if (_valid2) {
							valid4 = true;
							passing2 = 0;
						}
						const _errs22 = errors;
						if (errors === _errs22) {
							if (data4 && typeof data4 == "object" && !Array.isArray(data4)) {
								let missing3;
								if (data4.pathname === void 0 && (missing3 = "pathname")) {
									const err11 = {
										instancePath: instancePath + "/path",
										schemaPath: "#/properties/path/oneOf/1/required",
										keyword: "required",
										params: { missingProperty: missing3 },
										message: "must have required property '" + missing3 + "'"
									};
									if (vErrors === null) vErrors = [err11];
									else vErrors.push(err11);
									errors++;
								} else {
									if (data4.protocol !== void 0) {
										let data5 = data4.protocol;
										const _errs25 = errors;
										if (typeof data5 !== "string") {
											let dataType5 = typeof data5;
											let coerced5 = void 0;
											if (!(coerced5 !== void 0)) {
												if (dataType5 == "number" || dataType5 == "boolean") coerced5 = "" + data5;
												else if (data5 === null) coerced5 = "";
												else {
													const err12 = {
														instancePath: instancePath + "/path/protocol",
														schemaPath: "#/properties/path/oneOf/1/properties/protocol/type",
														keyword: "type",
														params: { type: "string" },
														message: "must be string"
													};
													if (vErrors === null) vErrors = [err12];
													else vErrors.push(err12);
													errors++;
												}
											}
											if (coerced5 !== void 0) {
												data5 = coerced5;
												if (data4 !== void 0) data4["protocol"] = coerced5;
											}
										}
										var valid5 = _errs25 === errors;
									} else var valid5 = true;
									if (valid5) {
										if (data4.hostname !== void 0) {
											let data6 = data4.hostname;
											const _errs27 = errors;
											if (typeof data6 !== "string") {
												let dataType6 = typeof data6;
												let coerced6 = void 0;
												if (!(coerced6 !== void 0)) {
													if (dataType6 == "number" || dataType6 == "boolean") coerced6 = "" + data6;
													else if (data6 === null) coerced6 = "";
													else {
														const err13 = {
															instancePath: instancePath + "/path/hostname",
															schemaPath: "#/properties/path/oneOf/1/properties/hostname/type",
															keyword: "type",
															params: { type: "string" },
															message: "must be string"
														};
														if (vErrors === null) vErrors = [err13];
														else vErrors.push(err13);
														errors++;
													}
												}
												if (coerced6 !== void 0) {
													data6 = coerced6;
													if (data4 !== void 0) data4["hostname"] = coerced6;
												}
											}
											var valid5 = _errs27 === errors;
										} else var valid5 = true;
										if (valid5) {
											if (data4.pathname !== void 0) {
												let data7 = data4.pathname;
												const _errs29 = errors;
												if (typeof data7 !== "string") {
													let dataType7 = typeof data7;
													let coerced7 = void 0;
													if (!(coerced7 !== void 0)) {
														if (dataType7 == "number" || dataType7 == "boolean") coerced7 = "" + data7;
														else if (data7 === null) coerced7 = "";
														else {
															const err14 = {
																instancePath: instancePath + "/path/pathname",
																schemaPath: "#/properties/path/oneOf/1/properties/pathname/type",
																keyword: "type",
																params: { type: "string" },
																message: "must be string"
															};
															if (vErrors === null) vErrors = [err14];
															else vErrors.push(err14);
															errors++;
														}
													}
													if (coerced7 !== void 0) {
														data7 = coerced7;
														if (data4 !== void 0) data4["pathname"] = coerced7;
													}
												}
												var valid5 = _errs29 === errors;
											} else var valid5 = true;
										}
									}
								}
							} else {
								const err15 = {
									instancePath: instancePath + "/path",
									schemaPath: "#/properties/path/oneOf/1/type",
									keyword: "type",
									params: { type: "object" },
									message: "must be object"
								};
								if (vErrors === null) vErrors = [err15];
								else vErrors.push(err15);
								errors++;
							}
						}
						var _valid2 = _errs22 === errors;
						if (_valid2 && valid4) {
							valid4 = false;
							passing2 = [passing2, 1];
						} else if (_valid2) {
							valid4 = true;
							passing2 = 1;
						}
						if (!valid4) {
							const err16 = {
								instancePath: instancePath + "/path",
								schemaPath: "#/properties/path/oneOf",
								keyword: "oneOf",
								params: { passingSchemas: passing2 },
								message: "must match exactly one schema in oneOf"
							};
							if (vErrors === null) vErrors = [err16];
							else vErrors.push(err16);
							errors++;
							validate10.errors = vErrors;
							return false;
						} else {
							errors = _errs19;
							if (vErrors !== null) {
								if (_errs19) vErrors.length = _errs19;
								else vErrors = null;
							}
						}
						var valid1 = _errs18 === errors;
					} else var valid1 = true;
					if (valid1) {
						if (data.cookies !== void 0) {
							let data8 = data.cookies;
							const _errs31 = errors;
							const _errs32 = errors;
							let valid6 = false;
							const _errs33 = errors;
							if (errors === _errs33) {
								if (!(data8 && typeof data8 == "object" && !Array.isArray(data8))) {
									const err17 = {
										instancePath: instancePath + "/cookies",
										schemaPath: "#/properties/cookies/anyOf/0/type",
										keyword: "type",
										params: { type: "object" },
										message: "must be object"
									};
									if (vErrors === null) vErrors = [err17];
									else vErrors.push(err17);
									errors++;
								}
							}
							var _valid3 = _errs33 === errors;
							valid6 = valid6 || _valid3;
							if (!valid6) {
								const _errs36 = errors;
								if (errors === _errs36) {
									if (Array.isArray(data8)) {
										const len0 = data8.length;
										for (let i0 = 0; i0 < len0; i0++) {
											let data9 = data8[i0];
											const _errs38 = errors;
											if (errors === _errs38) {
												if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
													let missing4;
													if (data9.name === void 0 && (missing4 = "name") || data9.value === void 0 && (missing4 = "value")) {
														const err18 = {
															instancePath: instancePath + "/cookies/" + i0,
															schemaPath: "#/properties/cookies/anyOf/1/items/required",
															keyword: "required",
															params: { missingProperty: missing4 },
															message: "must have required property '" + missing4 + "'"
														};
														if (vErrors === null) vErrors = [err18];
														else vErrors.push(err18);
														errors++;
													} else {
														if (data9.name !== void 0) {
															let data10 = data9.name;
															const _errs41 = errors;
															if (typeof data10 !== "string") {
																let dataType8 = typeof data10;
																let coerced8 = void 0;
																if (!(coerced8 !== void 0)) {
																	if (dataType8 == "number" || dataType8 == "boolean") coerced8 = "" + data10;
																	else if (data10 === null) coerced8 = "";
																	else {
																		const err19 = {
																			instancePath: instancePath + "/cookies/" + i0 + "/name",
																			schemaPath: "#/properties/cookies/anyOf/1/items/properties/name/type",
																			keyword: "type",
																			params: { type: "string" },
																			message: "must be string"
																		};
																		if (vErrors === null) vErrors = [err19];
																		else vErrors.push(err19);
																		errors++;
																	}
																}
																if (coerced8 !== void 0) {
																	data10 = coerced8;
																	if (data9 !== void 0) data9["name"] = coerced8;
																}
															}
															var valid8 = _errs41 === errors;
														} else var valid8 = true;
														if (valid8) {
															if (data9.value !== void 0) {
																let data11 = data9.value;
																const _errs43 = errors;
																if (typeof data11 !== "string") {
																	let dataType9 = typeof data11;
																	let coerced9 = void 0;
																	if (!(coerced9 !== void 0)) {
																		if (dataType9 == "number" || dataType9 == "boolean") coerced9 = "" + data11;
																		else if (data11 === null) coerced9 = "";
																		else {
																			const err20 = {
																				instancePath: instancePath + "/cookies/" + i0 + "/value",
																				schemaPath: "#/properties/cookies/anyOf/1/items/properties/value/type",
																				keyword: "type",
																				params: { type: "string" },
																				message: "must be string"
																			};
																			if (vErrors === null) vErrors = [err20];
																			else vErrors.push(err20);
																			errors++;
																		}
																	}
																	if (coerced9 !== void 0) {
																		data11 = coerced9;
																		if (data9 !== void 0) data9["value"] = coerced9;
																	}
																}
																var valid8 = _errs43 === errors;
															} else var valid8 = true;
														}
													}
												} else {
													const err21 = {
														instancePath: instancePath + "/cookies/" + i0,
														schemaPath: "#/properties/cookies/anyOf/1/items/type",
														keyword: "type",
														params: { type: "object" },
														message: "must be object"
													};
													if (vErrors === null) vErrors = [err21];
													else vErrors.push(err21);
													errors++;
												}
											}
											if (!(_errs38 === errors)) break;
										}
									} else {
										const err22 = {
											instancePath: instancePath + "/cookies",
											schemaPath: "#/properties/cookies/anyOf/1/type",
											keyword: "type",
											params: { type: "array" },
											message: "must be array"
										};
										if (vErrors === null) vErrors = [err22];
										else vErrors.push(err22);
										errors++;
									}
								}
								var _valid3 = _errs36 === errors;
								valid6 = valid6 || _valid3;
							}
							if (!valid6) {
								const err23 = {
									instancePath: instancePath + "/cookies",
									schemaPath: "#/properties/cookies/anyOf",
									keyword: "anyOf",
									params: {},
									message: "must match a schema in anyOf"
								};
								if (vErrors === null) vErrors = [err23];
								else vErrors.push(err23);
								errors++;
								validate10.errors = vErrors;
								return false;
							} else {
								errors = _errs32;
								if (vErrors !== null) {
									if (_errs32) vErrors.length = _errs32;
									else vErrors = null;
								}
							}
							var valid1 = _errs31 === errors;
						} else var valid1 = true;
						if (valid1) {
							if (data.headers !== void 0) {
								let data12 = data.headers;
								const _errs45 = errors;
								if (errors === _errs45) {
									if (!(data12 && typeof data12 == "object" && !Array.isArray(data12))) {
										validate10.errors = [{
											instancePath: instancePath + "/headers",
											schemaPath: "#/properties/headers/type",
											keyword: "type",
											params: { type: "object" },
											message: "must be object"
										}];
										return false;
									}
								}
								var valid1 = _errs45 === errors;
							} else var valid1 = true;
							if (valid1) {
								if (data.query !== void 0) {
									let data13 = data.query;
									const _errs48 = errors;
									const _errs49 = errors;
									let valid9 = false;
									const _errs50 = errors;
									if (errors === _errs50) {
										if (!(data13 && typeof data13 == "object" && !Array.isArray(data13))) {
											const err24 = {
												instancePath: instancePath + "/query",
												schemaPath: "#/properties/query/anyOf/0/type",
												keyword: "type",
												params: { type: "object" },
												message: "must be object"
											};
											if (vErrors === null) vErrors = [err24];
											else vErrors.push(err24);
											errors++;
										}
									}
									var _valid4 = _errs50 === errors;
									valid9 = valid9 || _valid4;
									if (!valid9) {
										const _errs53 = errors;
										if (typeof data13 !== "string") {
											let dataType10 = typeof data13;
											let coerced10 = void 0;
											if (!(coerced10 !== void 0)) {
												if (dataType10 == "number" || dataType10 == "boolean") coerced10 = "" + data13;
												else if (data13 === null) coerced10 = "";
												else {
													const err25 = {
														instancePath: instancePath + "/query",
														schemaPath: "#/properties/query/anyOf/1/type",
														keyword: "type",
														params: { type: "string" },
														message: "must be string"
													};
													if (vErrors === null) vErrors = [err25];
													else vErrors.push(err25);
													errors++;
												}
											}
											if (coerced10 !== void 0) {
												data13 = coerced10;
												if (data !== void 0) data["query"] = coerced10;
											}
										}
										var _valid4 = _errs53 === errors;
										valid9 = valid9 || _valid4;
									}
									if (!valid9) {
										const err26 = {
											instancePath: instancePath + "/query",
											schemaPath: "#/properties/query/anyOf",
											keyword: "anyOf",
											params: {},
											message: "must match a schema in anyOf"
										};
										if (vErrors === null) vErrors = [err26];
										else vErrors.push(err26);
										errors++;
										validate10.errors = vErrors;
										return false;
									} else {
										errors = _errs49;
										if (vErrors !== null) {
											if (_errs49) vErrors.length = _errs49;
											else vErrors = null;
										}
									}
									var valid1 = _errs48 === errors;
								} else var valid1 = true;
								if (valid1) {
									if (data.simulate !== void 0) {
										let data14 = data.simulate;
										const _errs55 = errors;
										if (errors === _errs55) {
											if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
												if (data14.end !== void 0) {
													let data15 = data14.end;
													const _errs57 = errors;
													if (typeof data15 !== "boolean") {
														let coerced11 = void 0;
														if (!(coerced11 !== void 0)) {
															if (data15 === "false" || data15 === 0 || data15 === null) coerced11 = false;
															else if (data15 === "true" || data15 === 1) coerced11 = true;
															else {
																validate10.errors = [{
																	instancePath: instancePath + "/simulate/end",
																	schemaPath: "#/properties/simulate/properties/end/type",
																	keyword: "type",
																	params: { type: "boolean" },
																	message: "must be boolean"
																}];
																return false;
															}
														}
														if (coerced11 !== void 0) {
															data15 = coerced11;
															if (data14 !== void 0) data14["end"] = coerced11;
														}
													}
													var valid10 = _errs57 === errors;
												} else var valid10 = true;
												if (valid10) {
													if (data14.split !== void 0) {
														let data16 = data14.split;
														const _errs59 = errors;
														if (typeof data16 !== "boolean") {
															let coerced12 = void 0;
															if (!(coerced12 !== void 0)) {
																if (data16 === "false" || data16 === 0 || data16 === null) coerced12 = false;
																else if (data16 === "true" || data16 === 1) coerced12 = true;
																else {
																	validate10.errors = [{
																		instancePath: instancePath + "/simulate/split",
																		schemaPath: "#/properties/simulate/properties/split/type",
																		keyword: "type",
																		params: { type: "boolean" },
																		message: "must be boolean"
																	}];
																	return false;
																}
															}
															if (coerced12 !== void 0) {
																data16 = coerced12;
																if (data14 !== void 0) data14["split"] = coerced12;
															}
														}
														var valid10 = _errs59 === errors;
													} else var valid10 = true;
													if (valid10) {
														if (data14.error !== void 0) {
															let data17 = data14.error;
															const _errs61 = errors;
															if (typeof data17 !== "boolean") {
																let coerced13 = void 0;
																if (!(coerced13 !== void 0)) {
																	if (data17 === "false" || data17 === 0 || data17 === null) coerced13 = false;
																	else if (data17 === "true" || data17 === 1) coerced13 = true;
																	else {
																		validate10.errors = [{
																			instancePath: instancePath + "/simulate/error",
																			schemaPath: "#/properties/simulate/properties/error/type",
																			keyword: "type",
																			params: { type: "boolean" },
																			message: "must be boolean"
																		}];
																		return false;
																	}
																}
																if (coerced13 !== void 0) {
																	data17 = coerced13;
																	if (data14 !== void 0) data14["error"] = coerced13;
																}
															}
															var valid10 = _errs61 === errors;
														} else var valid10 = true;
														if (valid10) {
															if (data14.close !== void 0) {
																let data18 = data14.close;
																const _errs63 = errors;
																if (typeof data18 !== "boolean") {
																	let coerced14 = void 0;
																	if (!(coerced14 !== void 0)) {
																		if (data18 === "false" || data18 === 0 || data18 === null) coerced14 = false;
																		else if (data18 === "true" || data18 === 1) coerced14 = true;
																		else {
																			validate10.errors = [{
																				instancePath: instancePath + "/simulate/close",
																				schemaPath: "#/properties/simulate/properties/close/type",
																				keyword: "type",
																				params: { type: "boolean" },
																				message: "must be boolean"
																			}];
																			return false;
																		}
																	}
																	if (coerced14 !== void 0) {
																		data18 = coerced14;
																		if (data14 !== void 0) data14["close"] = coerced14;
																	}
																}
																var valid10 = _errs63 === errors;
															} else var valid10 = true;
														}
													}
												}
											} else {
												validate10.errors = [{
													instancePath: instancePath + "/simulate",
													schemaPath: "#/properties/simulate/type",
													keyword: "type",
													params: { type: "object" },
													message: "must be object"
												}];
												return false;
											}
										}
										var valid1 = _errs55 === errors;
									} else var valid1 = true;
									if (valid1) {
										if (data.authority !== void 0) {
											let data19 = data.authority;
											const _errs65 = errors;
											if (typeof data19 !== "string") {
												let dataType15 = typeof data19;
												let coerced15 = void 0;
												if (!(coerced15 !== void 0)) {
													if (dataType15 == "number" || dataType15 == "boolean") coerced15 = "" + data19;
													else if (data19 === null) coerced15 = "";
													else {
														validate10.errors = [{
															instancePath: instancePath + "/authority",
															schemaPath: "#/properties/authority/type",
															keyword: "type",
															params: { type: "string" },
															message: "must be string"
														}];
														return false;
													}
												}
												if (coerced15 !== void 0) {
													data19 = coerced15;
													if (data !== void 0) data["authority"] = coerced15;
												}
											}
											var valid1 = _errs65 === errors;
										} else var valid1 = true;
										if (valid1) {
											if (data.remoteAddress !== void 0) {
												let data20 = data.remoteAddress;
												const _errs67 = errors;
												if (typeof data20 !== "string") {
													let dataType16 = typeof data20;
													let coerced16 = void 0;
													if (!(coerced16 !== void 0)) {
														if (dataType16 == "number" || dataType16 == "boolean") coerced16 = "" + data20;
														else if (data20 === null) coerced16 = "";
														else {
															validate10.errors = [{
																instancePath: instancePath + "/remoteAddress",
																schemaPath: "#/properties/remoteAddress/type",
																keyword: "type",
																params: { type: "string" },
																message: "must be string"
															}];
															return false;
														}
													}
													if (coerced16 !== void 0) {
														data20 = coerced16;
														if (data !== void 0) data["remoteAddress"] = coerced16;
													}
												}
												var valid1 = _errs67 === errors;
											} else var valid1 = true;
											if (valid1) {
												if (data.method !== void 0) {
													let data21 = data.method;
													const _errs69 = errors;
													if (typeof data21 !== "string") {
														let dataType17 = typeof data21;
														let coerced17 = void 0;
														if (!(coerced17 !== void 0)) {
															if (dataType17 == "number" || dataType17 == "boolean") coerced17 = "" + data21;
															else if (data21 === null) coerced17 = "";
															else {
																validate10.errors = [{
																	instancePath: instancePath + "/method",
																	schemaPath: "#/properties/method/type",
																	keyword: "type",
																	params: { type: "string" },
																	message: "must be string"
																}];
																return false;
															}
														}
														if (coerced17 !== void 0) {
															data21 = coerced17;
															if (data !== void 0) data["method"] = coerced17;
														}
													}
													if (!(data21 === "ACL" || data21 === "BIND" || data21 === "CHECKOUT" || data21 === "CONNECT" || data21 === "COPY" || data21 === "DELETE" || data21 === "GET" || data21 === "HEAD" || data21 === "LINK" || data21 === "LOCK" || data21 === "M-SEARCH" || data21 === "MERGE" || data21 === "MKACTIVITY" || data21 === "MKCALENDAR" || data21 === "MKCOL" || data21 === "MOVE" || data21 === "NOTIFY" || data21 === "OPTIONS" || data21 === "PATCH" || data21 === "POST" || data21 === "PROPFIND" || data21 === "PROPPATCH" || data21 === "PURGE" || data21 === "PUT" || data21 === "QUERY" || data21 === "REBIND" || data21 === "REPORT" || data21 === "SEARCH" || data21 === "SOURCE" || data21 === "SUBSCRIBE" || data21 === "TRACE" || data21 === "UNBIND" || data21 === "UNLINK" || data21 === "UNLOCK" || data21 === "UNSUBSCRIBE" || data21 === "acl" || data21 === "bind" || data21 === "checkout" || data21 === "connect" || data21 === "copy" || data21 === "delete" || data21 === "get" || data21 === "head" || data21 === "link" || data21 === "lock" || data21 === "m-search" || data21 === "merge" || data21 === "mkactivity" || data21 === "mkcalendar" || data21 === "mkcol" || data21 === "move" || data21 === "notify" || data21 === "options" || data21 === "patch" || data21 === "post" || data21 === "propfind" || data21 === "proppatch" || data21 === "purge" || data21 === "put" || data21 === "query" || data21 === "rebind" || data21 === "report" || data21 === "search" || data21 === "source" || data21 === "subscribe" || data21 === "trace" || data21 === "unbind" || data21 === "unlink" || data21 === "unlock" || data21 === "unsubscribe")) {
														validate10.errors = [{
															instancePath: instancePath + "/method",
															schemaPath: "#/properties/method/enum",
															keyword: "enum",
															params: { allowedValues: schema11.properties.method.enum },
															message: "must be equal to one of the allowed values"
														}];
														return false;
													}
													var valid1 = _errs69 === errors;
												} else var valid1 = true;
												if (valid1) {
													if (data.validate !== void 0) {
														let data22 = data.validate;
														const _errs71 = errors;
														if (typeof data22 !== "boolean") {
															let coerced18 = void 0;
															if (!(coerced18 !== void 0)) {
																if (data22 === "false" || data22 === 0 || data22 === null) coerced18 = false;
																else if (data22 === "true" || data22 === 1) coerced18 = true;
																else {
																	validate10.errors = [{
																		instancePath: instancePath + "/validate",
																		schemaPath: "#/properties/validate/type",
																		keyword: "type",
																		params: { type: "boolean" },
																		message: "must be boolean"
																	}];
																	return false;
																}
															}
															if (coerced18 !== void 0) {
																data22 = coerced18;
																if (data !== void 0) data["validate"] = coerced18;
															}
														}
														var valid1 = _errs71 === errors;
													} else var valid1 = true;
												}
											}
										}
									}
								}
							}
						}
					}
				}
			} else {
				validate10.errors = [{
					instancePath,
					schemaPath: "#/type",
					keyword: "type",
					params: { type: "object" },
					message: "must be object"
				}];
				return false;
			}
		}
		validate10.errors = vErrors;
		return errors === 0;
	}
}));

// node_modules/light-my-request/index.js
var require_light_my_request = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	const assert = (/* @__PURE__ */ __require())("node:assert");
	const deepMerge = require_deepmerge()();
	const Request = require_request();
	const Response = require_response();
	const errorMessage = "The dispatch function has already been invoked";
	const optsValidator = require_config_validator();
	function inject(dispatchFunc, options, callback) {
		if (callback === void 0) return new Chain(dispatchFunc, options);
		else return doInject(dispatchFunc, options, callback);
	}
	function supportStream1(req, next) {
		const payload = req._lightMyRequest.payload;
		if (!payload || payload._readableState || typeof payload.resume !== "function") return next();
		const chunks = [];
		payload.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
		payload.on("end", () => {
			const payload = Buffer.concat(chunks);
			req.headers["content-length"] = req.headers["content-length"] || "" + payload.length;
			delete req.headers["transfer-encoding"];
			req._lightMyRequest.payload = payload;
			return next();
		});
		payload.resume();
	}
	function makeRequest(dispatchFunc, server, req, res) {
		req.once("error", function(err) {
			if (this.destroyed) res.destroy(err);
		});
		req.once("close", function() {
			if (this.destroyed && !this._error) res.destroy();
		});
		return supportStream1(req, () => dispatchFunc.call(server, req, res));
	}
	function doInject(dispatchFunc, options, callback) {
		options = toOptionsObject(options);
		if (options.validate !== false) {
			assert(typeof dispatchFunc === "function", "dispatchFunc should be a function");
			if (!optsValidator(options)) throw new Error(optsValidator.errors.map((e) => e.message));
		}
		const server = options.server || {};
		const RequestConstructor = options.Request ? Request.CustomRequest : Request;
		if (dispatchFunc.request && dispatchFunc.request.app === dispatchFunc) {
			Object.setPrototypeOf(Object.getPrototypeOf(dispatchFunc.request), RequestConstructor.prototype);
			Object.setPrototypeOf(Object.getPrototypeOf(dispatchFunc.response), Response.prototype);
		}
		if (typeof callback === "function") {
			const req = new RequestConstructor(options);
			return makeRequest(dispatchFunc, server, req, new Response(req, callback));
		} else return new Promise((resolve, reject) => {
			const req = new RequestConstructor(options);
			const res = new Response(req, resolve, reject);
			makeRequest(dispatchFunc, server, req, res);
		});
	}
	function Chain(dispatch, option) {
		if (typeof option === "string") this.option = { url: option };
		else this.option = Object.assign({}, option);
		this.dispatch = dispatch;
		this._hasInvoked = false;
		this._promise = null;
		if (this.option.autoStart !== false) process.nextTick(() => {
			if (!this._hasInvoked) this.end();
		});
	}
	[
		"delete",
		"get",
		"head",
		"options",
		"patch",
		"post",
		"put",
		"trace"
	].forEach((method) => {
		Chain.prototype[method] = function(url) {
			if (this._hasInvoked === true || this._promise) throw new Error(errorMessage);
			this.option.url = url;
			this.option.method = method.toUpperCase();
			return this;
		};
	});
	[
		"body",
		"cookies",
		"headers",
		"payload",
		"query"
	].forEach((method) => {
		Chain.prototype[method] = function(value) {
			if (this._hasInvoked === true || this._promise) throw new Error(errorMessage);
			this.option[method] = value;
			return this;
		};
	});
	Chain.prototype.end = function(callback) {
		if (this._hasInvoked === true || this._promise) throw new Error(errorMessage);
		this._hasInvoked = true;
		if (typeof callback === "function") doInject(this.dispatch, this.option, callback);
		else {
			this._promise = doInject(this.dispatch, this.option);
			return this._promise;
		}
	};
	Object.getOwnPropertyNames(Promise.prototype).forEach((method) => {
		if (method === "constructor") return;
		Chain.prototype[method] = function(...args) {
			if (!this._promise) {
				if (this._hasInvoked === true) throw new Error(errorMessage);
				this._hasInvoked = true;
				this._promise = doInject(this.dispatch, this.option);
			}
			return this._promise[method](...args);
		};
	});
	function isInjection(obj) {
		return obj instanceof Request || obj instanceof Response || obj?.constructor?.name === "_CustomLMRRequest";
	}
	function toOptionsObject(options = {}) {
		return typeof options === "string" ? { url: options } : options;
	}
	function bindInject(dispatchFunc, defaults) {
		defaults = toOptionsObject(defaults);
		return function boundInject(options, callback) {
			return inject(dispatchFunc, deepMerge(defaults, toOptionsObject(options)), callback);
		};
	}
	module.exports = inject;
	module.exports.default = inject;
	module.exports.inject = inject;
	module.exports.isInjection = isInjection;
	module.exports.bindInject = bindInject;
}));

export { require_toad_cache as a, require_error as c, require_config_validator$1 as i, require_secure_json_parse as n, require_process_warning as o, require_ipaddr as r, require_avvio as s, require_light_my_request as t };