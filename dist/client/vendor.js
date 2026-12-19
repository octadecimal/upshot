import { n as __toESM, t as __commonJSMin } from "./rolldown-runtime.js";
import { n as require_react_dom, r as require_react } from "./react-dom.js";
// node_modules/@hookstate/core/dist/index.es.js
var import_react$1 = __toESM(require_react()), import_react = __toESM(require_react(), 1);
var hasOwnProperty = Object.prototype.hasOwnProperty;
function is(x, y) {
	if (x === y) return x !== 0 || y !== 0 || 1 / x === 1 / y;
	else return x !== x && y !== y;
}
function shallowEqual(objA, objB) {
	if (is(objA, objB)) return true;
	if (typeof objA !== "object" || objA === null || typeof objB !== "object" || objB === null) return false;
	const keysA = Object.keys(objA);
	const keysB = Object.keys(objB);
	if (keysA.length !== keysB.length) return false;
	for (let i = 0; i < keysA.length; i++) if (!hasOwnProperty.call(objB, keysA[i]) || !is(objA[keysA[i]], objB[keysA[i]])) return false;
	return true;
}
var none = Symbol("none");
var __state = Symbol("__state");
function hookstate(initial, extension) {
	const store = createStore(initial);
	store.activate(extension);
	return store.toMethods().self();
}
function useHookstate(source, extension) {
	const parentMethods = Object(source) === source ? source[self] : void 0;
	if (parentMethods) {
		if (parentMethods.isMounted) {
			const initializer = () => {
				let store = parentMethods.store;
				let onSetUsedCallback = () => setValue({
					store,
					state,
					source: value.source,
					parentMethods
				});
				let state = new StateMethodsImpl(store, parentMethods.path, store.get(parentMethods.path), store.edition, onSetUsedCallback);
				return {
					store,
					state,
					source,
					parentMethods
				};
			};
			let [value, setValue] = import_react$1.useState(initializer);
			if (value.store !== parentMethods.store || !("source" in value)) {
				value.state.onUnmount();
				value.parentMethods.unsubscribe(value.state);
				Object.assign(value, initializer());
			}
			Object.defineProperty(value, "store", { enumerable: false });
			Object.defineProperty(value, "state", { enumerable: false });
			Object.defineProperty(value, "source", { enumerable: false });
			Object.defineProperty(value, "parentMethods", { enumerable: false });
			value.state.reconstruct(parentMethods.path, value.store.get(parentMethods.path), value.store.edition, value.source !== source);
			value.source = source;
			const scopedState = value.state;
			parentMethods.subscribe(scopedState);
			useIsomorphicLayoutEffect$1(() => {
				scopedState.onMount();
				parentMethods.subscribe(scopedState);
				return () => {
					scopedState.onUnmount();
					parentMethods.unsubscribe(scopedState);
				};
			}, [scopedState, parentMethods]);
			let state = value.state.self();
			value["[hookstate(scoped)]"] = state;
			return state;
		} else {
			let initializer = () => {
				let store = parentMethods.store;
				let onSetUsedCallback = () => value.state.isMounted && setValue({
					store,
					state,
					source: value.source
				});
				let state = new StateMethodsImpl(store, RootPath, store.get(RootPath), store.edition, onSetUsedCallback);
				return {
					store,
					state,
					source
				};
			};
			let [value, setValue] = import_react$1.useState(initializer);
			if (value.store !== parentMethods.store || !("source" in value)) {
				value.state.onUnmount();
				value.store.unsubscribe(value.state);
				Object.assign(value, initializer());
			}
			Object.defineProperty(value, "store", { enumerable: false });
			Object.defineProperty(value, "state", { enumerable: false });
			Object.defineProperty(value, "source", { enumerable: false });
			value.state.reconstruct(RootPath, value.store.get(RootPath), value.store.edition, value.source !== source);
			value.source = source;
			const globalStore = value.store;
			const globalState = value.state;
			globalStore.subscribe(globalState);
			useIsomorphicLayoutEffect$1(() => {
				globalState.onMount();
				globalStore.subscribe(globalState);
				return () => {
					globalState.onUnmount();
					globalStore.unsubscribe(globalState);
				};
			}, [globalState]);
			let state = value.state.self();
			for (let ind = 0; ind < parentMethods.path.length; ind += 1) state = state.nested(parentMethods.path[ind]);
			value["[hookstate(global)]"] = state;
			return state;
		}
	} else {
		let initializer = () => {
			let store = createStore(source);
			let onSetUsedCallback = () => value.state.isMounted && setValue({
				store,
				state
			});
			let state = new StateMethodsImpl(store, RootPath, store.get(RootPath), store.edition, onSetUsedCallback);
			return {
				store,
				state
			};
		};
		let [value, setValue] = import_react$1.useState(initializer);
		if ("source" in value) {
			value.state.onUnmount();
			value.store.unsubscribe(value.state);
			value.store.deactivate();
			value = initializer();
		}
		Object.defineProperty(value, "store", { enumerable: false });
		Object.defineProperty(value, "state", { enumerable: false });
		value.state.reconstruct(RootPath, value.store.get(RootPath), value.store.edition, false);
		value.store.subscribe(value.state);
		value.store.activate(extension);
		useIsomorphicLayoutEffect$1(() => {
			value.state.onMount();
			value.store.subscribe(value.state);
			value.store.activate(extension);
			return () => {
				value.state.onUnmount();
				value.store.unsubscribe(value.state);
				value.store.deactivate();
			};
		}, []);
		let state = value.state.self();
		value["[hookstate(local)]"] = state;
		return state;
	}
}
var self = Symbol("self");
var StateInvalidUsageError = class extends Error {
	constructor(path, id, details) {
		super(`Error: HOOKSTATE-${id} [path: /${path.join("/")}${details ? `, details: ${details}` : ""}]. See https://hookstate.js.org/docs/exceptions#hookstate-${id}`);
	}
};
var SelfMethodsID = Symbol("ProxyMarker");
var RootPath = [];
function assertNoNestedStateValues(path, value) {
	assertNoStateValuesIn(path, value, configuration.isDevelopmentMode ? new Set() : void 0);
}
function assertNoStateValuesIn(path, value, visited) {
	var _value$constructor;
	const isArray = Array.isArray(value);
	if (!isArray && (Object(value) !== value || ((_value$constructor = value.constructor) === null || _value$constructor === void 0 ? void 0 : _value$constructor.name) !== "Object")) return;
	if (visited) {
		if (visited.has(value)) return;
		visited.add(value);
	}
	const check = (key, child) => {
		if (Object(child) !== child) return;
		if (child[SelfMethodsID] || child[self]) throw new StateInvalidUsageError(path.concat(key), 102);
		if (visited) assertNoStateValuesIn(path.concat(key), child, visited);
	};
	if (isArray) for (let i = 0; i < value.length; i++) check(i, value[i]);
	else for (const key of Object.keys(value)) check(key, value[key]);
}
var Store = class {
	constructor(_value) {
		this._value = _value;
		this.edition = 1;
		this._subscribers = new Set();
		if (Object(_value) === _value && configuration.promiseDetector(_value)) this.setPromised(_value);
		else if (_value === none) this.setPromised(void 0);
		let onSetUsedStoreStateMethods = () => {
			this._stateMethods.reconstruct(RootPath, this.get(RootPath), this.edition, false);
		};
		onSetUsedStoreStateMethods[IsUnmounted] = true;
		this._stateMethods = new StateMethodsImpl(this, RootPath, this.get(RootPath), this.edition, onSetUsedStoreStateMethods);
		this.subscribe(this._stateMethods);
	}
	setPromised(promise) {
		this._value = none;
		this._promiseError = void 0;
		this._promiseResolver = void 0;
		if (!promise) {
			this._promise = new Promise((resolve) => {
				this._promiseResolver = resolve;
			});
			return;
		}
		promise = promise.then((r) => {
			if (this._promise === promise) {
				this._promise = void 0;
				this._promiseError = void 0;
				this._promiseResolver;
				this.update(this._stateMethods.self(), this.set(RootPath, r));
			}
		}).catch((err) => {
			if (this._promise === promise) {
				this._promise = void 0;
				this._promiseResolver = void 0;
				this._promiseError = err;
				this.edition += 1;
				let ad = { path: RootPath };
				this.update(this._stateMethods.self(), ad);
			}
		});
		this._promise = promise;
	}
	activate(extensionFactory) {
		if (this.edition < 0) this.edition = -this.edition;
		if (this._extension === void 0) {
			var _this$_extension, _this$_extension$onCr, _this$_extension2, _this$_extension2$onI;
			this._extension = extensionFactory === null || extensionFactory === void 0 ? void 0 : extensionFactory();
			this._extensionMethods = (_this$_extension = this._extension) === null || _this$_extension === void 0 || (_this$_extension$onCr = _this$_extension.onCreate) === null || _this$_extension$onCr === void 0 ? void 0 : _this$_extension$onCr.call(_this$_extension, this._stateMethods.self(), {});
			(_this$_extension2 = this._extension) === null || _this$_extension2 === void 0 || (_this$_extension2$onI = _this$_extension2.onInit) === null || _this$_extension2$onI === void 0 || _this$_extension2$onI.call(_this$_extension2, this._stateMethods.self(), this._extensionMethods || {});
		}
	}
	deactivate() {
		if (this._extension) {
			var _this$_extension$onDe, _this$_extension3;
			(_this$_extension$onDe = (_this$_extension3 = this._extension).onDestroy) === null || _this$_extension$onDe === void 0 || _this$_extension$onDe.call(_this$_extension3, this._stateMethods.self());
			delete this._extension;
			delete this._extensionMethods;
		}
		if (this.edition > 0) this.edition = -this.edition;
	}
	get extension() {
		return this._extensionMethods;
	}
	get promise() {
		return this._promise;
	}
	get promiseError() {
		return this._promiseError;
	}
	get(path) {
		let result = this._value;
		if (result === none) return result;
		path.forEach((p) => {
			result = result[p];
		});
		return result;
	}
	set(path, value) {
		if (path.length === 0) {
			if (value === none) this.setPromised(void 0);
			else if (Object(value) === value && configuration.promiseDetector(value)) {
				this.setPromised(value);
				value = none;
			} else if (this._promise && !this._promiseResolver) throw new StateInvalidUsageError(path, 104);
			else this._promiseError = void 0;
			let prevValue = this._value;
			this._value = value;
			this.afterSet();
			if (prevValue === none && this._value !== none && this._promiseResolver) {
				this._promise = void 0;
				this._promiseError = void 0;
				let resolver = this._promiseResolver;
				this._promiseResolver;
				resolver(this._value);
			}
			return { path };
		}
		if (Object(value) === value && configuration.promiseDetector(value)) throw new StateInvalidUsageError(path, 105);
		let target = this._value;
		for (let i = 0; i < path.length - 1; i += 1) target = target[path[i]];
		const p = path[path.length - 1];
		if (p in target) {
			if (value !== none) {
				target[p] = value;
				this.afterSet();
				return { path };
			} else {
				if (Array.isArray(target) && typeof p === "number") target.splice(p, 1);
				else delete target[p];
				this.afterSet();
				return {
					path: path.slice(0, -1),
					actions: { [p]: "D" }
				};
			}
		}
		if (value !== none) {
			target[p] = value;
			this.afterSet();
			return {
				path: path.slice(0, -1),
				actions: { [p]: "I" }
			};
		}
		return { path };
	}
	preset(state, value) {
		var _this$_extension4, _this$_extension4$onP;
		(_this$_extension4 = this._extension) === null || _this$_extension4 === void 0 || (_this$_extension4$onP = _this$_extension4.onPreset) === null || _this$_extension4$onP === void 0 || _this$_extension4$onP.call(_this$_extension4, state, value, this._stateMethods.self());
	}
	premerge(state, value) {
		var _this$_extension5, _this$_extension5$onP;
		(_this$_extension5 = this._extension) === null || _this$_extension5 === void 0 || (_this$_extension5$onP = _this$_extension5.onPremerge) === null || _this$_extension5$onP === void 0 || _this$_extension5$onP.call(_this$_extension5, state, value, this._stateMethods.self());
	}
	update(state, ad) {
		var _this$_extension6, _this$_extension6$onS;
		(_this$_extension6 = this._extension) === null || _this$_extension6 === void 0 || (_this$_extension6$onS = _this$_extension6.onSet) === null || _this$_extension6$onS === void 0 || _this$_extension6$onS.call(_this$_extension6, state, ad, this._stateMethods.self());
		const actions = new Set();
		if (ad.actions && Object.values(ad.actions).findIndex((i) => i !== "U") === -1) Object.keys(ad.actions).forEach((key) => {
			this._subscribers.forEach((s) => s.onSet({ path: ad.path.concat(key) }, actions));
		});
		else this._subscribers.forEach((s) => s.onSet(ad, actions));
		actions.forEach((a) => a());
	}
	afterSet() {
		if (this.edition > 0) this.edition += 1;
		if (this.edition < 0) this.edition -= 1;
	}
	toMethods() {
		return this._stateMethods;
	}
	subscribe(l) {
		this._subscribers.add(l);
	}
	unsubscribe(l) {
		this._subscribers.delete(l);
	}
	toJSON() {
		throw new StateInvalidUsageError(RootPath, 108);
	}
};
var UnusedValue = Symbol("UnusedValue");
var IsUnmounted = Symbol("IsUnmounted");
var StateMethodsImpl = class StateMethodsImpl {
	get [__state]() {
		return [this.get(), this.self()];
	}
	constructor(store, path, valueSource, valueEdition, onSetUsed) {
		this.store = store;
		this.path = path;
		this.valueSource = valueSource;
		this.valueEdition = valueEdition;
		this.onSetUsed = onSetUsed;
		this.valueUsed = UnusedValue;
	}
	reconstruct(path, valueSource, valueEdition, reset) {
		this.path = path;
		this.valueSource = valueSource;
		this.valueEdition = valueEdition;
		this.valueUsed = UnusedValue;
		if (reset) {
			delete this.selfUsed;
			delete this.childrenCreated;
			delete this.childrenUsedPrevious;
			delete this.valueProxyMade;
		} else {
			this.valueUsedNoProxyPrevious = this.valueUsedNoProxy;
			this.childrenUsedPrevious = this.childrenUsed;
		}
		delete this.valueUsedNoProxy;
		delete this.childrenUsed;
	}
	reconnect() {
		this.get({
			__internalAllowPromised: true,
			noproxy: this.valueUsedNoProxyPrevious
		});
		this.childrenUsed = {
			...this.childrenUsedPrevious,
			...this.childrenUsed
		};
	}
	getUntracked(__internalAllowPromised) {
		if (this.valueEdition !== this.store.edition) {
			this.valueSource = this.store.get(this.path);
			this.valueEdition = this.store.edition;
			if (this.valueUsed !== UnusedValue) {
				this.valueUsed = UnusedValue;
				this.get({ __internalAllowPromised: true });
			}
		}
		if (__internalAllowPromised) return this.valueSource;
		if (this.store.promiseError) throw this.store.promiseError;
		if (this.store.promise) throw new StateInvalidUsageError(this.path, 103);
		return this.valueSource;
	}
	get(options) {
		const valueSource = this.getUntracked(options === null || options === void 0 ? void 0 : options.__internalAllowPromised);
		if (options === null || options === void 0 ? void 0 : options.stealth) return valueSource;
		if (this.valueUsed === UnusedValue) {
			var _constructor;
			const made = this.valueProxyMade;
			if (made && made.source === valueSource && made.edition === this.valueEdition) this.valueUsed = made.proxy;
			else if (Array.isArray(valueSource)) {
				this.valueUsed = this.valueArrayImpl(valueSource);
				this.valueProxyMade = {
					proxy: this.valueUsed,
					source: valueSource,
					edition: this.valueEdition
				};
			} else if (Object(valueSource) === valueSource && ((_constructor = valueSource.constructor) === null || _constructor === void 0 ? void 0 : _constructor.name) === "Object") {
				this.valueUsed = this.valueObjectImpl(valueSource);
				this.valueProxyMade = {
					proxy: this.valueUsed,
					source: valueSource,
					edition: this.valueEdition
				};
			} else this.valueUsed = valueSource;
		}
		if (this.valueUsed === valueSource && Object(valueSource) === valueSource && !(options === null || options === void 0 ? void 0 : options.__internalNested)) this.valueUsedNoProxy = true;
		if (options === null || options === void 0 ? void 0 : options.noproxy) {
			this.valueUsedNoProxy = true;
			return valueSource;
		}
		return this.valueUsed;
	}
	get value() {
		return this.get();
	}
	setUntrackedV4(newValue, nestedChecked) {
		if (typeof newValue === "function") newValue = newValue(this.getUntracked());
		this.store.preset(this.self(), newValue);
		if (Object(newValue) === newValue && newValue[SelfMethodsID]) throw new StateInvalidUsageError(this.path, 102);
		if (!nestedChecked) assertNoNestedStateValues(this.path, newValue);
		if (newValue !== Object(newValue) && newValue === this.getUntracked(true)) return null;
		return this.store.set(this.path, newValue);
	}
	set(newValue) {
		let ad = this.setUntrackedV4(newValue);
		if (ad) this.store.update(this.self(), ad);
	}
	mergeUntracked(sourceValue) {
		let r = this.mergeUntrackedV4(sourceValue);
		if (r) return [r.path];
		return [];
	}
	mergeUntrackedV4(sourceValue) {
		const currentValue = this.getUntracked();
		if (typeof sourceValue === "function") sourceValue = sourceValue(currentValue);
		this.store.premerge(this.self(), sourceValue);
		assertNoNestedStateValues(this.path, sourceValue);
		if (Array.isArray(currentValue)) {
			if (Array.isArray(sourceValue)) {
				let ad = {
					path: this.path,
					actions: {}
				};
				sourceValue.forEach((e, i) => {
					ad.actions[currentValue.push(e) - 1] = "I";
				});
				if (Object.keys(ad.actions).length > 0) {
					this.setUntrackedV4(currentValue, true);
					return ad;
				}
				return null;
			} else {
				let ad = {
					path: this.path,
					actions: {}
				};
				const deletedIndexes = [];
				Object.keys(sourceValue).map((i) => Number(i)).sort((a, b) => a - b).forEach((i) => {
					const index = Number(i);
					const newPropValue = sourceValue[index];
					if (newPropValue === none) {
						ad.actions[index] = "D";
						deletedIndexes.push(index);
					} else {
						if (index in currentValue) ad.actions[index] = "U";
						else ad.actions[index] = "I";
						currentValue[index] = newPropValue;
					}
				});
				deletedIndexes.reverse().forEach((p) => {
					currentValue.splice(p, 1);
				});
				if (Object.keys(ad.actions).length > 0) {
					this.setUntrackedV4(currentValue, true);
					return ad;
				}
				return null;
			}
		} else if (Object(currentValue) === currentValue) {
			let ad = {
				path: this.path,
				actions: {}
			};
			Object.keys(sourceValue).forEach((key) => {
				const newPropValue = sourceValue[key];
				if (newPropValue === none) {
					ad.actions[key] = "D";
					delete currentValue[key];
				} else {
					if (key in currentValue) ad.actions[key] = "U";
					else ad.actions[key] = "I";
					currentValue[key] = newPropValue;
				}
			});
			if (Object.keys(ad.actions).length > 0) {
				this.setUntrackedV4(currentValue, true);
				return ad;
			}
			return null;
		} else if (typeof currentValue === "string") return this.setUntrackedV4(currentValue + String(sourceValue));
		else return this.setUntrackedV4(sourceValue);
	}
	merge(sourceValue) {
		let r = this.mergeUntrackedV4(sourceValue);
		if (r) this.store.update(this.self(), r);
	}
	nested(key) {
		return this.child(key).self();
	}
	rerender(paths) {
		for (let path of paths) this.store.update(this.self(), { path });
	}
	activate(extensionFactory) {
		this.store.activate(extensionFactory);
	}
	deactivate() {
		this.store.deactivate();
	}
	subscribe(l) {
		if (this.subscribers === void 0) this.subscribers = new Set();
		this.subscribers.add(l);
	}
	unsubscribe(l) {
		if (this.subscribers) this.subscribers.delete(l);
	}
	get isMounted() {
		return !this.onSetUsed[IsUnmounted];
	}
	onMount() {
		delete this.onSetUsed[IsUnmounted];
	}
	onUnmount() {
		this.onSetUsed[IsUnmounted] = true;
	}
	onSet(ad, actions) {
		const update = () => {
			let isAffected = false;
			if (this.valueUsedNoProxy && this.valueUsed !== UnusedValue) {
				actions.add(this.onSetUsed);
				delete this.selfUsed;
				isAffected = true;
			}
			const nextChildKey = ad.path[this.path.length];
			if (nextChildKey === void 0) {
				if (this.valueUsed !== UnusedValue) {
					actions.add(this.onSetUsed);
					delete this.selfUsed;
					delete this.childrenUsed;
					if (ad.actions && this.childrenCreated) {
						if (Array.isArray(this.valueSource) && Object.values(ad.actions).includes("D")) {
							let firstDeletedIndex = Object.keys(ad.actions).map((i) => Number(i)).sort((a, b) => a - b).find((i) => {
								var _ad$actions;
								return ((_ad$actions = ad.actions) === null || _ad$actions === void 0 ? void 0 : _ad$actions[i]) === "D";
							});
							for (let childKey in this.childrenCreated) if (Number(childKey) >= firstDeletedIndex || childKey in ad.actions) delete this.childrenCreated[childKey];
						} else for (let childKey in ad.actions) delete this.childrenCreated[childKey];
					} else delete this.childrenCreated;
					return true;
				}
			} else {
				var _this$childrenUsed;
				const nextChild = (_this$childrenUsed = this.childrenUsed) === null || _this$childrenUsed === void 0 ? void 0 : _this$childrenUsed[nextChildKey];
				if (nextChild && nextChild.onSet(ad, actions)) {
					delete this.selfUsed;
					return true;
				}
			}
			return isAffected;
		};
		const updated = update();
		if (!updated && this.subscribers !== void 0) this.subscribers.forEach((s) => {
			if (s.onSet(ad, actions)) delete this.selfUsed;
		});
		return updated;
	}
	get keys() {
		const value = this.get();
		if (Array.isArray(value)) return Object.keys(value).map((i) => Number(i)).filter((i) => Number.isInteger(i));
		if (Object(value) === value) return Object.keys(value);
	}
	child(key) {
		this.childrenUsed = this.childrenUsed || {};
		const cachedChild = this.childrenUsed.hasOwnProperty(key) && this.childrenUsed[key];
		if (cachedChild) return cachedChild;
		const valueSource = this.valueSource[key];
		if (typeof valueSource === "function") throw new StateInvalidUsageError(this.path, 110);
		this.childrenCreated = this.childrenCreated || {};
		const child = this.childrenCreated[key];
		let r;
		if (child) {
			child.reconstruct(this.path.concat(key), valueSource, this.valueEdition, false);
			r = child;
		} else {
			r = new StateMethodsImpl(this.store, this.path.concat(key), valueSource, this.valueEdition, this.onSetUsed);
			this.childrenCreated[key] = r;
		}
		if (this.valueUsedNoProxy) r.valueUsedNoProxy = true;
		this.childrenUsed[key] = r;
		return r;
	}
	valueArrayImpl(currentValue) {
		return proxyWrap(this.path, currentValue, () => currentValue, (target, key) => {
			if (key === "length") return target.length;
			if (key in Array.prototype) return Array.prototype[key];
			if (key === SelfMethodsID) return this;
			if (typeof key === "symbol") return target[key];
			const index = Number(key);
			if (!Number.isInteger(index)) return;
			return this.child(index).get();
		}, (target, key, value) => {
			if (typeof key === "symbol") {
				target[key] = value;
				return true;
			}
			throw new StateInvalidUsageError(this.path, 202);
		}, true);
	}
	valueObjectImpl(currentValue) {
		return proxyWrap(this.path, currentValue, () => currentValue, (target, key) => {
			if (key in Object.prototype) return Object.prototype[key];
			if (key === SelfMethodsID) return this;
			if (typeof key === "symbol") return target[key];
			return this.child(key).get();
		}, (target, key, value) => {
			if (typeof key === "symbol") {
				target[key] = value;
				return true;
			}
			throw new StateInvalidUsageError(this.path, 202);
		}, true);
	}
	self() {
		if (this.selfUsed) return this.selfUsed;
		const getter = (_, key) => {
			if (key === self) return this;
			if (typeof key === "symbol") return;
			if (key === "toJSON") throw new StateInvalidUsageError(this.path, 109);
			let nestedGetter = (prop) => {
				const currentValue = this.get({
					__internalAllowPromised: prop === "$$typeof" || prop === "constructor",
					__internalNested: !(prop in Object.prototype)
				});
				if (prop in Object.prototype) return Object.prototype[prop];
				if (Object(currentValue) !== currentValue && currentValue !== none) return;
				if (Array.isArray(currentValue)) {
					if (prop === "length") return currentValue.length;
					if (prop in Array.prototype) return Array.prototype[prop];
					const index = Number(prop);
					if (!Number.isInteger(index)) return;
					return this.nested(index);
				}
				return this.nested(prop.toString());
			};
			switch (key) {
				case "path": return this.path;
				case "keys": return this.keys;
				case "value": return this.value;
				case "ornull": return this.ornull;
				case "promised": return this.promised;
				case "promise": return this.promise;
				case "error": return this.error;
				case "get": return (opts) => this.get(opts);
				case "set": return (p) => this.set(p);
				case "merge": return (p) => this.merge(p);
				case "nested": return (p) => {
					if (typeof p === "symbol") throw new StateInvalidUsageError(this.path, 112);
					return nestedGetter(p);
				};
				default:
					let ext = this.store.extension;
					if (ext && key in ext) return ext[key](this.self());
					return nestedGetter(key);
			}
		};
		this.selfUsed = proxyWrap(this.path, this.valueSource, (opts) => {
			return this.get({
				__internalAllowPromised: true,
				stealth: opts === null || opts === void 0 ? void 0 : opts.stealth
			});
		}, getter, (_, key, value) => {
			throw new StateInvalidUsageError(this.path, 201);
		}, false);
		return this.selfUsed;
	}
	get promised() {
		this.get({ __internalAllowPromised: true });
		return !!this.store.promise;
	}
	get promise() {
		var _this$store$promise;
		this.get({ __internalAllowPromised: true });
		return (_this$store$promise = this.store.promise) === null || _this$store$promise === void 0 ? void 0 : _this$store$promise.then((_) => this.self());
	}
	get error() {
		this.get({ __internalAllowPromised: !!this.store.promiseError });
		return this.store.promiseError;
	}
	get ornull() {
		const value = this.get();
		if (value === null || value === void 0) return value;
		return this.self();
	}
};
function proxyWrap(path, targetBootstrap, targetGetter, propertyGetter, propertySetter, isValueProxy) {
	const onInvalidUsage = (op) => {
		throw new StateInvalidUsageError(path, op);
	};
	if (Object(targetBootstrap) !== targetBootstrap) targetBootstrap = {};
	return new Proxy(targetBootstrap, {
		getPrototypeOf: (_target) => {
			const targetReal = targetGetter();
			if (targetReal === void 0 || targetReal === null) return null;
			if (targetReal === none) return Object.getPrototypeOf(new Promise(() => {}));
			return Object.getPrototypeOf(targetReal);
		},
		setPrototypeOf: (_target, v) => {
			return onInvalidUsage(isValueProxy ? 203 : 204);
		},
		isExtensible: (_target) => {
			return true;
		},
		preventExtensions: (_target) => {
			return onInvalidUsage(isValueProxy ? 205 : 206);
		},
		getOwnPropertyDescriptor: (_target, p) => {
			const targetReal = targetGetter();
			if (Object(targetReal) === targetReal) {
				const origin = Object.getOwnPropertyDescriptor(targetReal, p);
				if (Array.isArray(targetReal) && p in Array.prototype) return origin;
				return origin && {
					configurable: true,
					enumerable: origin.enumerable,
					get: () => propertyGetter(targetReal, p),
					set: void 0
				};
			}
			if (isValueProxy || targetReal === none) return;
			if (p === "value") return {
				configurable: true,
				enumerable: true,
				get: () => targetGetter({ stealth: true }),
				set: void 0
			};
			if (p === "path") return {
				configurable: true,
				enumerable: true,
				get: () => path,
				set: void 0
			};
		},
		has: (_target, p) => {
			if (typeof p === "symbol") return false;
			const targetReal = targetGetter();
			if (Object(targetReal) === targetReal) return p in targetReal;
			if (isValueProxy || targetReal === none) return false;
			return p === "value" || p === "path";
		},
		get: propertyGetter,
		set: propertySetter,
		deleteProperty: (_target, p) => {
			return onInvalidUsage(isValueProxy ? 209 : 210);
		},
		defineProperty: (_target, p, attributes) => {
			return onInvalidUsage(isValueProxy ? 207 : 208);
		},
		ownKeys: (_target) => {
			const targetReal = targetGetter();
			if (Array.isArray(targetReal)) {
				if (_target.length === void 0) Object.defineProperty(targetBootstrap, "length", {
					value: 0,
					writable: true,
					enumerable: false,
					configurable: false
				});
			}
			if (Object(targetReal) === targetReal) return Object.getOwnPropertyNames(targetReal);
			if (isValueProxy || targetReal === none) return [];
			return ["value", "path"];
		},
		apply: (_target, thisArg, argArray) => {
			return onInvalidUsage(isValueProxy ? 213 : 214);
		},
		construct: (_target, argArray, newTarget) => {
			return onInvalidUsage(isValueProxy ? 211 : 212);
		}
	});
}
function createStore(initial) {
	let initialValue = initial;
	if (typeof initial === "function") initialValue = initial();
	if (Object(initialValue) === initialValue && initialValue[SelfMethodsID]) throw new StateInvalidUsageError(RootPath, 101);
	return new Store(initialValue);
}
var configuration = {
	interceptDependencyListsMode: "always",
	isDevelopmentMode: typeof process === "object" && true,
	promiseDetector: (p) => Promise.resolve(p) === p,
	hiddenInterceptDependencyListsModeDebug: false
};
function reconnectDependencies(deps, fromIntercept) {
	for (const i of deps || []) if (i === Object(i)) {
		let state = i[self];
		if (state) {
			if (fromIntercept && configuration.hiddenInterceptDependencyListsModeDebug) throw new StateInvalidUsageError(state.path, 100);
			state.reconnect();
		}
	}
	return deps;
}
var useEffectOrigin;
function useEffectIntercept(effect, deps) {
	reconnectDependencies(deps, true);
	return useEffectOrigin(effect, deps);
}
var useLayoutEffectOrigin;
function useLayoutEffectIntercept(effect, deps) {
	reconnectDependencies(deps, true);
	return useLayoutEffectOrigin(effect, deps);
}
var useInsertionEffectOrigin;
function useInsertionEffectIntercept(effect, deps) {
	reconnectDependencies(deps, true);
	return useInsertionEffectOrigin(effect, deps);
}
var useImperativeHandleOrigin;
function useImperativeHandleIntercept(ref, init, deps) {
	reconnectDependencies(deps, true);
	return useImperativeHandleOrigin(ref, init, deps);
}
var useMemoOrigin;
function useMemoIntercept(factory, deps) {
	reconnectDependencies(deps, true);
	return useMemoOrigin(factory, deps);
}
var useCallbackOrigin;
function useCallbackIntercept(callback, deps) {
	reconnectDependencies(deps, true);
	return useCallbackOrigin(callback, deps);
}
var memoOrigin;
function memoIntercept(Component, propsAreEqual) {
	return memoOrigin(Component, (prevProps, nextProps) => {
		reconnectDependencies(Object.keys(nextProps).map((i) => nextProps[i]), true);
		return (propsAreEqual || shallowEqual)(prevProps, nextProps);
	});
}
function interceptReactHooks() {
	if (!useEffectOrigin && import_react$1.useEffect) {
		useEffectOrigin = import_react$1.useEffect;
		import_react$1.default["useEffect"] = useEffectIntercept;
	}
	if (!useLayoutEffectOrigin && import_react$1.useLayoutEffect) {
		useLayoutEffectOrigin = import_react$1.useLayoutEffect;
		import_react$1.default["useLayoutEffect"] = useLayoutEffectIntercept;
	}
	if (!useInsertionEffectOrigin && import_react$1.useInsertionEffect) {
		useInsertionEffectOrigin = import_react$1.useInsertionEffect;
		import_react$1.default["useInsertionEffect"] = useInsertionEffectIntercept;
	}
	if (!useImperativeHandleOrigin && import_react$1.useImperativeHandle) {
		useImperativeHandleOrigin = import_react$1.useImperativeHandle;
		import_react$1.default["useImperativeHandle"] = useImperativeHandleIntercept;
	}
	if (!useMemoOrigin && import_react$1.useMemo) {
		useMemoOrigin = import_react$1.useMemo;
		import_react$1.default["useMemo"] = useMemoIntercept;
	}
	if (!useCallbackOrigin && import_react$1.useCallback) {
		useCallbackOrigin = import_react$1.useCallback;
		import_react$1.default["useCallback"] = useCallbackIntercept;
	}
	if (!memoOrigin && import_react$1.memo) {
		memoOrigin = import_react$1.memo;
		import_react$1.default["memo"] = memoIntercept;
	}
}
interceptReactHooks();
var useIsomorphicLayoutEffect$1 = typeof window !== "undefined" ? useLayoutEffectOrigin : useEffectOrigin;
// node_modules/@radix-ui/utils/dist/can-use-dom.mjs
var canUseDOM = !!(typeof window !== "undefined" && window.document && window.document.createElement);
// node_modules/@radix-ui/utils/dist/dom.mjs
var __defProp$17 = Object.defineProperty;
var __name$17 = (target, value) => __defProp$17(target, "name", {
	value,
	configurable: true
});
function composeEventHandlers(originalEventHandler, ourEventHandler, { checkForDefaultPrevented = true } = {}) {
	return __name$17(function handleEvent(event) {
		originalEventHandler?.(event);
		if (checkForDefaultPrevented === false || !event || !event.defaultPrevented) return ourEventHandler?.(event);
	}, "handleEvent");
}
__name$17(composeEventHandlers, "composeEventHandlers");
function getOwnerWindow(element) {
	if (!canUseDOM) throw new Error("Cannot access window outside of the DOM");
	return element?.ownerDocument?.defaultView ?? window;
}
__name$17(getOwnerWindow, "getOwnerWindow");
function getOwnerDocument(element) {
	if (!canUseDOM) throw new Error("Cannot access document outside of the DOM");
	return element?.ownerDocument ?? document;
}
__name$17(getOwnerDocument, "getOwnerDocument");
function getActiveElement(node, activeDescendant = false) {
	const { activeElement } = getOwnerDocument(node);
	if (!activeElement?.nodeName) return null;
	if (isFrame(activeElement) && activeElement.contentDocument) return getActiveElement(activeElement.contentDocument.body, activeDescendant);
	if (activeDescendant) {
		const id = activeElement.getAttribute("aria-activedescendant");
		if (id) {
			const element = getOwnerDocument(activeElement).getElementById(id);
			if (element) return element;
		}
	}
	return activeElement;
}
__name$17(getActiveElement, "getActiveElement");
function isFrame(element) {
	return element.tagName === "IFRAME";
}
__name$17(isFrame, "isFrame");
// node_modules/@radix-ui/react-compose-refs/dist/index.mjs
var __defProp$16 = Object.defineProperty;
var __name$16 = (target, value) => __defProp$16(target, "name", {
	value,
	configurable: true
});
function setRef$1(ref, value) {
	if (typeof ref === "function") return ref(value);
	else if (ref !== null && ref !== void 0) ref.current = value;
}
__name$16(setRef$1, "setRef");
function composeRefs(...refs) {
	return (node) => {
		let hasCleanup = false;
		const cleanups = refs.map((ref) => {
			const cleanup = setRef$1(ref, node);
			if (!hasCleanup && typeof cleanup == "function") hasCleanup = true;
			return cleanup;
		});
		if (hasCleanup) return () => {
			for (let i = 0; i < cleanups.length; i++) {
				const cleanup = cleanups[i];
				if (typeof cleanup == "function") cleanup();
				else setRef$1(refs[i], null);
			}
		};
	};
}
__name$16(composeRefs, "composeRefs");
function useComposedRefs(...refs) {
	return import_react.useCallback(composeRefs(...refs), refs);
}
__name$16(useComposedRefs, "useComposedRefs");
// node_modules/react/cjs/react-jsx-runtime.production.js
var require_react_jsx_runtime_production = __commonJSMin(((exports) => {
	var REACT_ELEMENT_TYPE = Symbol.for("react.transitional.element");
	function jsxProd(type, config, maybeKey) {
		var key = null;
		void 0 !== maybeKey && (key = "" + maybeKey);
		void 0 !== config.key && (key = "" + config.key);
		if ("key" in config) {
			maybeKey = {};
			for (var propName in config) "key" !== propName && (maybeKey[propName] = config[propName]);
		} else maybeKey = config;
		config = maybeKey.ref;
		return {
			$$typeof: REACT_ELEMENT_TYPE,
			type,
			key,
			ref: void 0 !== config ? config : null,
			props: maybeKey
		};
	}
	exports.Fragment = Symbol.for("react.fragment");
	exports.jsx = jsxProd;
	exports.jsxs = jsxProd;
}));
// node_modules/react/jsx-runtime.js
var require_jsx_runtime = __commonJSMin(((exports, module) => {
	module.exports = require_react_jsx_runtime_production();
}));
// node_modules/@radix-ui/react-context/dist/index.mjs
var import_jsx_runtime = require_jsx_runtime();
var __defProp$15 = Object.defineProperty;
var __name$15 = (target, value) => __defProp$15(target, "name", {
	value,
	configurable: true
});
function createContext2(rootComponentName, defaultContext) {
	const Context = import_react.createContext(defaultContext);
	Context.displayName = rootComponentName + "Context";
	const Provider = __name$15((props) => {
		const { children, ...context } = props;
		const value = import_react.useMemo(() => context, Object.values(context));
		return import_jsx_runtime.jsx(Context.Provider, {
			value,
			children
		});
	}, "Provider");
	Provider.displayName = rootComponentName + "Provider";
	function useContext2(consumerName, options = {}) {
		const { optional = false } = options;
		const context = import_react.useContext(Context);
		if (context) return context;
		if (defaultContext !== void 0) return defaultContext;
		if (optional) return void 0;
		throw new Error(`\`${consumerName}\` must be used within \`${rootComponentName}\``);
	}
	__name$15(useContext2, "useContext");
	return [Provider, useContext2];
}
__name$15(createContext2, "createContext");
function createContextScope(scopeName, createContextScopeDeps = []) {
	let defaultContexts = [];
	function createContext3(rootComponentName, defaultContext) {
		const BaseContext = import_react.createContext(defaultContext);
		BaseContext.displayName = rootComponentName + "Context";
		const index = defaultContexts.length;
		defaultContexts = [...defaultContexts, defaultContext];
		const Provider = __name$15((props) => {
			const { scope, children, ...context } = props;
			const Context = scope?.[scopeName]?.[index] || BaseContext;
			const value = import_react.useMemo(() => context, Object.values(context));
			return import_jsx_runtime.jsx(Context.Provider, {
				value,
				children
			});
		}, "Provider");
		Provider.displayName = rootComponentName + "Provider";
		function useContext2(consumerName, scope, options = {}) {
			const { optional = false } = options;
			const Context = scope?.[scopeName]?.[index] || BaseContext;
			const context = import_react.useContext(Context);
			if (context) return context;
			if (defaultContext !== void 0) return defaultContext;
			if (optional) return void 0;
			throw new Error(`\`${consumerName}\` must be used within \`${rootComponentName}\``);
		}
		__name$15(useContext2, "useContext");
		return [Provider, useContext2];
	}
	__name$15(createContext3, "createContext");
	const createScope = __name$15(() => {
		const scopeContexts = defaultContexts.map((defaultContext) => {
			return import_react.createContext(defaultContext);
		});
		return __name$15(function useScope(scope) {
			const contexts = scope?.[scopeName] || scopeContexts;
			return import_react.useMemo(() => ({ [`__scope${scopeName}`]: {
				...scope,
				[scopeName]: contexts
			} }), [scope, contexts]);
		}, "useScope");
	}, "createScope");
	createScope.scopeName = scopeName;
	return [createContext3, composeContextScopes(createScope, ...createContextScopeDeps)];
}
__name$15(createContextScope, "createContextScope");
function composeContextScopes(...scopes) {
	const baseScope = scopes[0];
	if (scopes.length === 1) return baseScope;
	const createScope = __name$15(() => {
		const scopeHooks = scopes.map((createScope2) => ({
			useScope: createScope2(),
			scopeName: createScope2.scopeName
		}));
		return __name$15(function useComposedScopes(overrideScopes) {
			const nextScopes = scopeHooks.reduce((nextScopes2, { useScope, scopeName }) => {
				const currentScope = useScope(overrideScopes)[`__scope${scopeName}`];
				return {
					...nextScopes2,
					...currentScope
				};
			}, {});
			return import_react.useMemo(() => ({ [`__scope${baseScope.scopeName}`]: nextScopes }), [nextScopes]);
		}, "useComposedScopes");
	}, "createScope");
	createScope.scopeName = baseScope.scopeName;
	return createScope;
}
__name$15(composeContextScopes, "composeContextScopes");
// node_modules/@radix-ui/react-use-layout-effect/dist/index.mjs
var useLayoutEffect2 = globalThis?.document ? import_react.useLayoutEffect : () => {};
// node_modules/@radix-ui/react-id/dist/index.mjs
var __defProp$14 = Object.defineProperty;
var __name$14 = (target, value) => __defProp$14(target, "name", {
	value,
	configurable: true
});
var useReactId = import_react[" useId ".trim().toString()];
var count$1 = 0;
function useIdModern(deterministicId) {
	const id = useReactId();
	return deterministicId || `radix-${id}`;
}
__name$14(useIdModern, "useIdModern");
function useIdLegacy(deterministicId) {
	const [id, setId] = import_react.useState(void 0);
	useLayoutEffect2(() => {
		if (!deterministicId) setId((reactId) => reactId ?? String(count$1++));
	}, [deterministicId]);
	return deterministicId || (id ? `radix-${id}` : "");
}
__name$14(useIdLegacy, "useIdLegacy");
var useId = typeof useReactId === "function" ? useIdModern : useIdLegacy;
// node_modules/@radix-ui/react-use-effect-event/dist/index.mjs
var __defProp$13 = Object.defineProperty;
var __name$13 = (target, value) => __defProp$13(target, "name", {
	value,
	configurable: true
});
var useReactEffectEvent = import_react[" useEffectEvent ".trim().toString()];
var useReactInsertionEffect$1 = import_react[" useInsertionEffect ".trim().toString()];
function useEffectEvent(callback) {
	if (typeof useReactEffectEvent === "function") return useReactEffectEvent(callback);
	const ref = import_react.useRef(() => {
		throw new Error("Cannot call an event handler while rendering.");
	});
	if (typeof useReactInsertionEffect$1 === "function") useReactInsertionEffect$1(() => {
		ref.current = callback;
	});
	else useLayoutEffect2(() => {
		ref.current = callback;
	});
	return import_react.useMemo(() => ((...args) => ref.current?.(...args)), []);
}
__name$13(useEffectEvent, "useEffectEvent");
// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var __defProp$12 = Object.defineProperty;
var __name$12 = (target, value) => __defProp$12(target, "name", {
	value,
	configurable: true
});
var useInsertionEffect = import_react[" useInsertionEffect ".trim().toString()] || useLayoutEffect2;
function useControllableState({ prop, defaultProp, onChange = __name$12(() => {}, "onChange"), caller }) {
	const [uncontrolledProp, setUncontrolledProp, onChangeRef] = useUncontrolledState({
		defaultProp,
		onChange
	});
	const isControlled = prop !== void 0;
	return [isControlled ? prop : uncontrolledProp, import_react.useCallback((nextValue) => {
		if (isControlled) {
			const value2 = isFunction$1(nextValue) ? nextValue(prop) : nextValue;
			if (value2 !== prop) onChangeRef.current?.(value2);
		} else setUncontrolledProp(nextValue);
	}, [
		isControlled,
		prop,
		setUncontrolledProp,
		onChangeRef
	])];
}
__name$12(useControllableState, "useControllableState");
function useUncontrolledState({ defaultProp, onChange }) {
	const [value, setValue] = import_react.useState(defaultProp);
	const prevValueRef = import_react.useRef(value);
	const onChangeRef = import_react.useRef(onChange);
	useInsertionEffect(() => {
		onChangeRef.current = onChange;
	}, [onChange]);
	import_react.useEffect(() => {
		if (prevValueRef.current !== value) {
			onChangeRef.current?.(value);
			prevValueRef.current = value;
		}
	}, [value, prevValueRef]);
	return [
		value,
		setValue,
		onChangeRef
	];
}
__name$12(useUncontrolledState, "useUncontrolledState");
function isFunction$1(value) {
	return typeof value === "function";
}
__name$12(isFunction$1, "isFunction");
var SYNC_STATE = Symbol("RADIX:SYNC_STATE");
function useControllableStateReducer(reducer, userArgs, initialArg, init) {
	const { prop: controlledState, defaultProp, onChange: onChangeProp, caller } = userArgs;
	const isControlled = controlledState !== void 0;
	const onChange = useEffectEvent(onChangeProp);
	const args = [{
		...initialArg,
		state: defaultProp
	}];
	if (init) args.push(init);
	const [internalState, dispatch] = import_react.useReducer((state2, action) => {
		if (action.type === SYNC_STATE) return {
			...state2,
			state: action.state
		};
		const next = reducer(state2, action);
		if (isControlled && !Object.is(next.state, state2.state)) onChange(next.state);
		return next;
	}, ...args);
	const uncontrolledState = internalState.state;
	const prevValueRef = import_react.useRef(uncontrolledState);
	import_react.useEffect(() => {
		if (prevValueRef.current !== uncontrolledState) {
			prevValueRef.current = uncontrolledState;
			if (!isControlled) onChange(uncontrolledState);
		}
	}, [
		uncontrolledState,
		prevValueRef,
		isControlled
	]);
	const state = import_react.useMemo(() => {
		if (controlledState !== void 0) return {
			...internalState,
			state: controlledState
		};
		return internalState;
	}, [internalState, controlledState]);
	import_react.useEffect(() => {
		if (isControlled && !Object.is(controlledState, internalState.state)) dispatch({
			type: SYNC_STATE,
			state: controlledState
		});
	}, [
		controlledState,
		internalState.state,
		isControlled
	]);
	return [state, dispatch];
}
__name$12(useControllableStateReducer, "useControllableStateReducer");
// node_modules/@radix-ui/utils/dist/type-checking.mjs
var import_react_dom = __toESM(require_react_dom(), 1);
var __defProp$11 = Object.defineProperty;
var __name$11 = (target, value) => __defProp$11(target, "name", {
	value,
	configurable: true
});
function isFunction(value) {
	return !(!value || "[object Function]" !== {}.toString.call(value));
}
__name$11(isFunction, "isFunction");
function isPromiseLike(value) {
	return typeof value === "object" && value !== null && "then" in value;
}
__name$11(isPromiseLike, "isPromiseLike");
// node_modules/@radix-ui/utils/dist/react.mjs
var __defProp$10 = Object.defineProperty;
var __name$10 = (target, value) => __defProp$10(target, "name", {
	value,
	configurable: true
});
var use$1 = import_react[" use ".trim().toString()];
var REACT_LAZY_TYPE = Symbol.for("react.lazy");
function isLazyComponent(element) {
	return element != null && typeof element === "object" && "$$typeof" in element && element.$$typeof === REACT_LAZY_TYPE && "_payload" in element && isPromiseLike(element._payload);
}
__name$10(isLazyComponent, "isLazyComponent");
function useUnwrappedLazy(value) {
	let unwrapped = value;
	while (isLazyComponent(unwrapped) && typeof use$1 === "function") unwrapped = use$1(unwrapped._payload);
	return unwrapped;
}
__name$10(useUnwrappedLazy, "useUnwrappedLazy");
// node_modules/@radix-ui/react-slot/dist/index.mjs
var __defProp$9 = Object.defineProperty;
var __name$9 = (target, value) => __defProp$9(target, "name", {
	value,
	configurable: true
});
var use = import_react[" use ".trim().toString()];
function createSlot(ownerName) {
	const Slot2 = import_react.forwardRef((props, forwardedRef) => {
		let { children, ...slotProps } = props;
		let slottableElement = null;
		let hasSlottable = false;
		const newChildren = [];
		children = useUnwrappedLazy(children);
		import_react.Children.forEach(children, (maybeSlottable) => {
			if (isSlottable(maybeSlottable)) {
				hasSlottable = true;
				const slottable = maybeSlottable;
				let child = "child" in slottable.props ? slottable.props.child : slottable.props.children;
				while (isLazyComponent(child) && typeof use === "function") child = use(child._payload);
				slottableElement = getSlottableElementFromSlottable(slottable, child);
				newChildren.push(slottableElement?.props?.children);
			} else newChildren.push(maybeSlottable);
		});
		if (slottableElement) slottableElement = import_react.cloneElement(slottableElement, void 0, newChildren);
		else if (!hasSlottable && import_react.Children.count(children) === 1 && import_react.isValidElement(children)) slottableElement = children;
		const slottableElementRef = slottableElement ? getElementRef$1(slottableElement) : void 0;
		const composedRef = useComposedRefs(forwardedRef, slottableElementRef);
		if (!slottableElement) {
			if (children || children === 0) throw new Error(hasSlottable ? createSlottableError(ownerName) : createSlotError(ownerName));
			return children;
		}
		const mergedProps = mergeProps(slotProps, slottableElement.props ?? {});
		if (slottableElement.type !== import_react.Fragment) mergedProps.ref = forwardedRef ? composedRef : slottableElementRef;
		return import_react.cloneElement(slottableElement, mergedProps);
	});
	Slot2.displayName = `${ownerName}.Slot`;
	return Slot2;
}
__name$9(createSlot, "createSlot");
var SLOTTABLE_IDENTIFIER = Symbol.for("radix.slottable");
function createSlottable(ownerName) {
	const Slottable2 = __name$9((props) => "child" in props ? props.children(props.child) : props.children, "Slottable");
	Slottable2.displayName = `${ownerName}.Slottable`;
	Slottable2.__radixId = SLOTTABLE_IDENTIFIER;
	return Slottable2;
}
__name$9(createSlottable, "createSlottable");
var getSlottableElementFromSlottable = __name$9((slottable, child) => {
	if ("child" in slottable.props) {
		if (!import_react.isValidElement(child)) return null;
		return import_react.cloneElement(child, void 0, slottable.props.children(child.props.children));
	}
	return import_react.isValidElement(child) ? child : null;
}, "getSlottableElementFromSlottable");
function mergeProps(slotProps, childProps) {
	const overrideProps = { ...childProps };
	for (const propName in childProps) {
		const slotPropValue = slotProps[propName];
		const childPropValue = childProps[propName];
		if (/^on[A-Z]/.test(propName)) {
			if (slotPropValue && childPropValue) overrideProps[propName] = (...args) => {
				const result = childPropValue(...args);
				slotPropValue(...args);
				return result;
			};
			else if (slotPropValue) overrideProps[propName] = slotPropValue;
		} else if (propName === "style") overrideProps[propName] = {
			...slotPropValue,
			...childPropValue
		};
		else if (propName === "className") overrideProps[propName] = [slotPropValue, childPropValue].filter(Boolean).join(" ");
		else if (propName === "aria-describedby") overrideProps[propName] = concatAriaDescribedby$1(childPropValue, slotPropValue);
	}
	return {
		...slotProps,
		...overrideProps
	};
}
__name$9(mergeProps, "mergeProps");
function getElementRef$1(element) {
	let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get;
	let mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
	if (mayWarn) return element.ref;
	getter = Object.getOwnPropertyDescriptor(element, "ref")?.get;
	mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
	if (mayWarn) return element.props.ref;
	return element.props.ref || element.ref;
}
__name$9(getElementRef$1, "getElementRef");
function isSlottable(child) {
	return import_react.isValidElement(child) && typeof child.type === "function" && "__radixId" in child.type && child.type.__radixId === SLOTTABLE_IDENTIFIER;
}
__name$9(isSlottable, "isSlottable");
function concatAriaDescribedby$1(...values) {
	const ids = new Set();
	for (const value of values) {
		if (typeof value !== "string") continue;
		for (const id of String(value).trim().split(/\s+/)) if (id) ids.add(id);
	}
	return ids.size > 0 ? Array.from(ids).join(" ") : void 0;
}
__name$9(concatAriaDescribedby$1, "concatAriaDescribedby");
var createSlotError = __name$9((ownerName) => {
	return `${ownerName} failed to slot onto its children. Expected a single React element child or \`Slottable\`.`;
}, "createSlotError");
var createSlottableError = __name$9((ownerName) => {
	return `${ownerName} failed to slot onto its \`Slottable\`. Expected \`Slottable\` to receive a single React element child.`;
}, "createSlottableError");
// node_modules/@radix-ui/react-primitive/dist/index.mjs
var __defProp$8 = Object.defineProperty;
var __name$8 = (target, value) => __defProp$8(target, "name", {
	value,
	configurable: true
});
var Primitive = [
	"a",
	"button",
	"div",
	"form",
	"h2",
	"h3",
	"img",
	"input",
	"label",
	"li",
	"nav",
	"ol",
	"p",
	"select",
	"span",
	"svg",
	"ul"
].reduce((primitive, node) => {
	const Slot = createSlot(`Primitive.${node}`);
	const Node = import_react.forwardRef((props, forwardedRef) => {
		const { asChild, ...primitiveProps } = props;
		const Comp = asChild ? Slot : node;
		if (typeof window !== "undefined") window[Symbol.for("radix-ui")] = true;
		return import_jsx_runtime.jsx(Comp, {
			...primitiveProps,
			ref: forwardedRef
		});
	});
	Node.displayName = `Primitive.${node}`;
	return {
		...primitive,
		[node]: Node
	};
}, {});
function dispatchDiscreteCustomEvent(target, event) {
	if (target) import_react_dom.flushSync(() => target.dispatchEvent(event));
}
__name$8(dispatchDiscreteCustomEvent, "dispatchDiscreteCustomEvent");
// node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var __defProp$7 = Object.defineProperty;
var __name$7 = (target, value) => __defProp$7(target, "name", {
	value,
	configurable: true
});
var useReactInsertionEffect = import_react[" useInsertionEffect ".trim().toString()];
function useCallbackRef$1(callback) {
	const callbackRef = import_react.useRef(callback);
	if (typeof useReactInsertionEffect === "function") useReactInsertionEffect(() => {
		callbackRef.current = callback;
	});
	else useLayoutEffect2(() => {
		callbackRef.current = callback;
	});
	return import_react.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name$7(useCallbackRef$1, "useCallbackRef");
// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var __defProp$6 = Object.defineProperty;
var __name$6 = (target, value) => __defProp$6(target, "name", {
	value,
	configurable: true
});
var CONTEXT_UPDATE = "dismissableLayer.update";
var POINTER_DOWN_OUTSIDE = "dismissableLayer.pointerDownOutside";
var FOCUS_OUTSIDE = "dismissableLayer.focusOutside";
var originalBodyPointerEvents;
var DismissableLayerContext = import_react.createContext({
	layers: new Set(),
	layersWithOutsidePointerEventsDisabled: new Set(),
	branches: new Set(),
	dismissableSurfaces: new Set(),
	parentLayerRefs: new WeakMap()
});
var ParentLayerContext = import_react.createContext(null);
var DismissableLayer = import_react.forwardRef(__name$6(function DismissableLayer2(props, forwardedRef) {
	const { disableOutsidePointerEvents = false, deferPointerDownOutside = false, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, onDismiss, ...layerProps } = props;
	const context = import_react.useContext(DismissableLayerContext);
	const parentLayerRef = import_react.useContext(ParentLayerContext);
	const [node, setNode] = import_react.useState(null);
	const nodeRef = import_react.useRef(null);
	const ownerDocument = node?.ownerDocument ?? globalThis?.document;
	const [, force] = import_react.useState({});
	const composedRefs = useComposedRefs(forwardedRef, setNode, nodeRef);
	const layers = Array.from(context.layers);
	const highestLayerWithOutsidePointerEventsDisabledIndex = Math.max(-1, ...Array.from(context.layersWithOutsidePointerEventsDisabled, (layer) => layers.indexOf(layer)));
	const index = node ? layers.indexOf(node) : -1;
	const isBodyPointerEventsDisabled = context.layersWithOutsidePointerEventsDisabled.size > 0 || disableOutsidePointerEvents;
	const isPointerEventsEnabled = index >= highestLayerWithOutsidePointerEventsDisabledIndex;
	const isDeferredPointerDownOutsideRef = import_react.useRef(false);
	const pointerDownOutside = usePointerDownOutside((event) => {
		onPointerDownOutside?.(event);
		onInteractOutside?.(event);
		if (!event.defaultPrevented) onDismiss?.();
	}, {
		ownerDocument,
		deferPointerDownOutside,
		isDeferredPointerDownOutsideRef,
		dismissableSurfaces: context.dismissableSurfaces,
		shouldHandlePointerDownOutside: import_react.useCallback((target) => {
			if (!(target instanceof Node)) return false;
			const isPointerDownOnBranch = [...context.branches].some((branch) => branch.contains(target));
			return isPointerEventsEnabled && !isPointerDownOnBranch;
		}, [context.branches, isPointerEventsEnabled])
	});
	const isMountingRef = import_react.useRef(true);
	import_react.useEffect(() => {
		isMountingRef.current = true;
		const timerId = window.setTimeout(() => {
			isMountingRef.current = false;
		}, 0);
		return () => window.clearTimeout(timerId);
	}, []);
	const focusOutside = useFocusOutside((event) => {
		if (deferPointerDownOutside && isDeferredPointerDownOutsideRef.current) return;
		const target = event.target;
		if ([...context.branches].some((branch) => branch.contains(target))) return;
		if (isMountingRef.current && isInsideAncestorLayer(context.parentLayerRefs, parentLayerRef, target)) return;
		onFocusOutside?.(event);
		onInteractOutside?.(event);
		if (!event.defaultPrevented) onDismiss?.();
	}, ownerDocument);
	const isHighestLayer = node ? index === layers.length - 1 : false;
	const handleKeyDown = useCallbackRef$1((event) => {
		if (event.key !== "Escape") return;
		if (event.isComposing || event.keyCode === 229) return;
		onEscapeKeyDown?.(event);
		if (!event.defaultPrevented && onDismiss) {
			event.preventDefault();
			onDismiss();
		}
	});
	import_react.useEffect(() => {
		if (!isHighestLayer) return;
		ownerDocument.addEventListener("keydown", handleKeyDown, { capture: true });
		return () => ownerDocument.removeEventListener("keydown", handleKeyDown, { capture: true });
	}, [
		ownerDocument,
		isHighestLayer,
		handleKeyDown
	]);
	import_react.useEffect(() => {
		if (!node) return;
		if (disableOutsidePointerEvents) {
			if (context.layersWithOutsidePointerEventsDisabled.size === 0) {
				originalBodyPointerEvents = ownerDocument.body.style.pointerEvents;
				ownerDocument.body.style.pointerEvents = "none";
			}
			context.layersWithOutsidePointerEventsDisabled.add(node);
		}
		addLayer(context, node, parentLayerRef);
		dispatchUpdate();
		return () => {
			if (disableOutsidePointerEvents) {
				context.layersWithOutsidePointerEventsDisabled.delete(node);
				if (context.layersWithOutsidePointerEventsDisabled.size === 0) ownerDocument.body.style.pointerEvents = originalBodyPointerEvents;
			}
		};
	}, [
		node,
		ownerDocument,
		disableOutsidePointerEvents,
		context,
		parentLayerRef
	]);
	import_react.useEffect(() => {
		return () => {
			if (!node) return;
			context.layers.delete(node);
			context.layersWithOutsidePointerEventsDisabled.delete(node);
			context.parentLayerRefs.delete(node);
			dispatchUpdate();
		};
	}, [node, context]);
	import_react.useEffect(() => {
		const handleUpdate = __name$6(() => force({}), "handleUpdate");
		document.addEventListener(CONTEXT_UPDATE, handleUpdate);
		return () => document.removeEventListener(CONTEXT_UPDATE, handleUpdate);
	}, []);
	return import_jsx_runtime.jsx(ParentLayerContext.Provider, {
		value: nodeRef,
		children: import_jsx_runtime.jsx(Primitive.div, {
			...layerProps,
			ref: composedRefs,
			style: {
				pointerEvents: isBodyPointerEventsDisabled ? isPointerEventsEnabled ? "auto" : "none" : void 0,
				...props.style
			},
			onFocusCapture: composeEventHandlers(props.onFocusCapture, focusOutside.onFocusCapture),
			onBlurCapture: composeEventHandlers(props.onBlurCapture, focusOutside.onBlurCapture),
			onPointerDownCapture: composeEventHandlers(props.onPointerDownCapture, pointerDownOutside.onPointerDownCapture)
		})
	});
}, "DismissableLayer"));
function addLayer(context, layer, parentLayerRef) {
	if (parentLayerRef) context.parentLayerRefs.set(layer, parentLayerRef);
	if (context.layers.has(layer)) return;
	const layers = [...context.layers];
	const firstNestedLayerIndex = layers.findIndex((otherLayer) => isNestedLayer(context.parentLayerRefs, otherLayer, layer));
	if (firstNestedLayerIndex === -1) {
		context.layers.add(layer);
		return;
	}
	layers.splice(firstNestedLayerIndex, 0, layer);
	context.layers.clear();
	for (const orderedLayer of layers) context.layers.add(orderedLayer);
}
__name$6(addLayer, "addLayer");
function isInsideAncestorLayer(parentLayerRefs, parentLayerRef, target) {
	let ancestorLayer = parentLayerRef?.current;
	while (ancestorLayer) {
		if (ancestorLayer.contains(target)) return true;
		ancestorLayer = parentLayerRefs.get(ancestorLayer)?.current;
	}
	return false;
}
__name$6(isInsideAncestorLayer, "isInsideAncestorLayer");
function isNestedLayer(parentLayerRefs, layer, ancestorLayer) {
	let parentLayer = parentLayerRefs.get(layer)?.current;
	while (parentLayer) {
		if (parentLayer === ancestorLayer) return true;
		parentLayer = parentLayerRefs.get(parentLayer)?.current;
	}
	return false;
}
__name$6(isNestedLayer, "isNestedLayer");
var NOOP_CLICK_LISTENER_FOR_IOS_SAFARI_TAPS = __name$6(() => {}, "NOOP_CLICK_LISTENER_FOR_IOS_SAFARI_TAPS");
function useDismissableLayerSurface() {
	const context = import_react.useContext(DismissableLayerContext);
	const [node, setNode] = import_react.useState(null);
	import_react.useEffect(() => {
		if (!node) return;
		context.dismissableSurfaces.add(node);
		node.addEventListener("click", NOOP_CLICK_LISTENER_FOR_IOS_SAFARI_TAPS);
		return () => {
			context.dismissableSurfaces.delete(node);
			node.removeEventListener("click", NOOP_CLICK_LISTENER_FOR_IOS_SAFARI_TAPS);
		};
	}, [node, context.dismissableSurfaces]);
	return setNode;
}
__name$6(useDismissableLayerSurface, "useDismissableLayerSurface");
var IS_TRUE = __name$6(() => true, "IS_TRUE");
function usePointerDownOutside(onPointerDownOutside, args) {
	const { ownerDocument = globalThis?.document, deferPointerDownOutside = false, isDeferredPointerDownOutsideRef, dismissableSurfaces, shouldHandlePointerDownOutside = IS_TRUE } = args;
	const handlePointerDownOutside = useCallbackRef$1(onPointerDownOutside);
	const isPointerInsideReactTreeRef = import_react.useRef(false);
	const isPointerDownOutsideRef = import_react.useRef(false);
	const interceptedOutsideInteractionEventsRef = import_react.useRef(new Map());
	const handleClickRef = import_react.useRef((_event) => {});
	import_react.useEffect(() => {
		let isListening = true;
		const timers = new Set();
		function resetOutsideInteraction() {
			isPointerDownOutsideRef.current = false;
			isDeferredPointerDownOutsideRef.current = false;
			interceptedOutsideInteractionEventsRef.current.clear();
		}
		__name$6(resetOutsideInteraction, "resetOutsideInteraction");
		function isOutsideInteractionIntercepted() {
			return Array.from(interceptedOutsideInteractionEventsRef.current.values()).some(Boolean);
		}
		__name$6(isOutsideInteractionIntercepted, "isOutsideInteractionIntercepted");
		function handleInteractionCapture(event) {
			if (!isPointerDownOutsideRef.current) return;
			const target = event.target;
			if (!(target instanceof Node && [...dismissableSurfaces].some((surface) => surface.contains(target)))) interceptedOutsideInteractionEventsRef.current.set(event.type, true);
			if (event.type === "click") {
				const timerId2 = window.setTimeout(() => {
					timers.delete(timerId2);
					if (isPointerDownOutsideRef.current) handleClickRef.current(event);
				}, 0);
				timers.add(timerId2);
			}
		}
		__name$6(handleInteractionCapture, "handleInteractionCapture");
		function handleInteractionBubble(event) {
			if (isPointerDownOutsideRef.current) interceptedOutsideInteractionEventsRef.current.set(event.type, false);
		}
		__name$6(handleInteractionBubble, "handleInteractionBubble");
		const handlePointerDown = __name$6((event) => {
			if (event.target && !isPointerInsideReactTreeRef.current) {
				let handleAndDispatchPointerDownOutsideEvent2 = function() {
					ownerDocument.removeEventListener("click", handleClickRef.current);
					const wasOutsideInteractionIntercepted = isOutsideInteractionIntercepted();
					resetOutsideInteraction();
					if (!wasOutsideInteractionIntercepted) handleAndDispatchCustomEvent(POINTER_DOWN_OUTSIDE, handlePointerDownOutside, eventDetail, { discrete: true });
				};
				__name$6(handleAndDispatchPointerDownOutsideEvent2, "handleAndDispatchPointerDownOutsideEvent");
				if (!shouldHandlePointerDownOutside(event.target)) {
					ownerDocument.removeEventListener("click", handleClickRef.current);
					resetOutsideInteraction();
					isPointerInsideReactTreeRef.current = false;
					return;
				}
				const eventDetail = { originalEvent: event };
				isPointerDownOutsideRef.current = true;
				isDeferredPointerDownOutsideRef.current = deferPointerDownOutside && event.button === 0;
				interceptedOutsideInteractionEventsRef.current.clear();
				if (!deferPointerDownOutside || event.button !== 0) handleAndDispatchPointerDownOutsideEvent2();
				else {
					ownerDocument.removeEventListener("click", handleClickRef.current);
					handleClickRef.current = (event2) => {
						if (event2.isTrusted) {
							handleAndDispatchPointerDownOutsideEvent2();
							return;
						}
						queueMicrotask(() => {
							if (isListening && isPointerDownOutsideRef.current) handleAndDispatchPointerDownOutsideEvent2();
						});
					};
					ownerDocument.addEventListener("click", handleClickRef.current, { once: true });
				}
			} else {
				ownerDocument.removeEventListener("click", handleClickRef.current);
				resetOutsideInteraction();
			}
			isPointerInsideReactTreeRef.current = false;
		}, "handlePointerDown");
		const outsideInteractionEvents = [
			"pointerup",
			"mousedown",
			"mouseup",
			"touchstart",
			"touchend",
			"click"
		];
		for (const eventName of outsideInteractionEvents) {
			ownerDocument.addEventListener(eventName, handleInteractionCapture, true);
			ownerDocument.addEventListener(eventName, handleInteractionBubble);
		}
		const timerId = window.setTimeout(() => {
			timers.delete(timerId);
			ownerDocument.addEventListener("pointerdown", handlePointerDown);
		}, 0);
		timers.add(timerId);
		return () => {
			isListening = false;
			resetOutsideInteraction();
			for (const timerId2 of timers) window.clearTimeout(timerId2);
			ownerDocument.removeEventListener("pointerdown", handlePointerDown);
			ownerDocument.removeEventListener("click", handleClickRef.current);
			for (const eventName of outsideInteractionEvents) {
				ownerDocument.removeEventListener(eventName, handleInteractionCapture, true);
				ownerDocument.removeEventListener(eventName, handleInteractionBubble);
			}
		};
	}, [
		ownerDocument,
		handlePointerDownOutside,
		deferPointerDownOutside,
		isDeferredPointerDownOutsideRef,
		dismissableSurfaces,
		shouldHandlePointerDownOutside
	]);
	return { onPointerDownCapture: __name$6(() => isPointerInsideReactTreeRef.current = true, "onPointerDownCapture") };
}
__name$6(usePointerDownOutside, "usePointerDownOutside");
function useFocusOutside(onFocusOutside, ownerDocument = globalThis?.document) {
	const handleFocusOutside = useCallbackRef$1(onFocusOutside);
	const isFocusInsideReactTreeRef = import_react.useRef(false);
	const lastFocusedBeforeWindowBlurRef = import_react.useRef(null);
	import_react.useEffect(() => {
		const ownerWindow = ownerDocument.defaultView;
		let clearLastFocusedTimer;
		const handleFocus = __name$6((event) => {
			if (event.target && !isFocusInsideReactTreeRef.current && event.target !== lastFocusedBeforeWindowBlurRef.current) handleAndDispatchCustomEvent(FOCUS_OUTSIDE, handleFocusOutside, { originalEvent: event }, { discrete: false });
		}, "handleFocus");
		ownerDocument.addEventListener("focusin", handleFocus);
		if (!ownerWindow) return () => {
			ownerDocument.removeEventListener("focusin", handleFocus);
			lastFocusedBeforeWindowBlurRef.current = null;
		};
		const handleWindowBlur = __name$6(() => {
			if (clearLastFocusedTimer !== void 0) {
				ownerWindow.clearTimeout(clearLastFocusedTimer);
				clearLastFocusedTimer = void 0;
			}
			lastFocusedBeforeWindowBlurRef.current = ownerDocument.activeElement;
		}, "handleWindowBlur");
		const handleWindowFocus = __name$6(() => {
			if (clearLastFocusedTimer !== void 0) ownerWindow.clearTimeout(clearLastFocusedTimer);
			clearLastFocusedTimer = ownerWindow.setTimeout(() => {
				lastFocusedBeforeWindowBlurRef.current = null;
				clearLastFocusedTimer = void 0;
			}, 0);
		}, "handleWindowFocus");
		ownerWindow.addEventListener("blur", handleWindowBlur);
		ownerWindow.addEventListener("focus", handleWindowFocus);
		return () => {
			ownerDocument.removeEventListener("focusin", handleFocus);
			ownerWindow.removeEventListener("blur", handleWindowBlur);
			ownerWindow.removeEventListener("focus", handleWindowFocus);
			if (clearLastFocusedTimer !== void 0) ownerWindow.clearTimeout(clearLastFocusedTimer);
			lastFocusedBeforeWindowBlurRef.current = null;
		};
	}, [ownerDocument, handleFocusOutside]);
	return {
		onFocusCapture: __name$6(() => isFocusInsideReactTreeRef.current = true, "onFocusCapture"),
		onBlurCapture: __name$6(() => isFocusInsideReactTreeRef.current = false, "onBlurCapture")
	};
}
__name$6(useFocusOutside, "useFocusOutside");
function dispatchUpdate() {
	const event = new CustomEvent(CONTEXT_UPDATE);
	document.dispatchEvent(event);
}
__name$6(dispatchUpdate, "dispatchUpdate");
function handleAndDispatchCustomEvent(name, handler, detail, { discrete }) {
	const target = detail.originalEvent.target;
	const event = new CustomEvent(name, {
		bubbles: false,
		cancelable: true,
		detail
	});
	if (handler) target.addEventListener(name, handler, { once: true });
	if (discrete) dispatchDiscreteCustomEvent(target, event);
	else target.dispatchEvent(event);
}
__name$6(handleAndDispatchCustomEvent, "handleAndDispatchCustomEvent");
// node_modules/@radix-ui/react-focus-scope/dist/index.mjs
var __defProp$5 = Object.defineProperty;
var __name$5 = (target, value) => __defProp$5(target, "name", {
	value,
	configurable: true
});
var AUTOFOCUS_ON_MOUNT = "focusScope.autoFocusOnMount";
var AUTOFOCUS_ON_UNMOUNT = "focusScope.autoFocusOnUnmount";
var EVENT_OPTIONS = {
	bubbles: false,
	cancelable: true
};
var ParentFocusScopeContext = import_react.createContext(null);
ParentFocusScopeContext.displayName = "ParentFocusScopeContext";
var FocusScope = import_react.forwardRef(__name$5(function FocusScope2(props, forwardedRef) {
	const { loop = false, trapped = false, branches, onMountAutoFocus: onMountAutoFocusProp, onUnmountAutoFocus: onUnmountAutoFocusProp, ...scopeProps } = props;
	const [container, setContainer] = import_react.useState(null);
	const onMountAutoFocus = useCallbackRef$1(onMountAutoFocusProp);
	const onUnmountAutoFocus = useCallbackRef$1(onUnmountAutoFocusProp);
	const lastFocusedElementRef = import_react.useRef(null);
	const composedRefs = useComposedRefs(forwardedRef, setContainer);
	const branchesRef = import_react.useRef(branches);
	import_react.useEffect(() => {
		branchesRef.current = branches;
	});
	const isTargetInScope = import_react.useCallback((target) => {
		if (!target) return false;
		if (container?.contains(target)) return true;
		const branches2 = branchesRef.current;
		if (!branches2) return false;
		return branches2.some((branch) => branch.contains(target));
	}, [container]);
	const focusScope = import_react.useRef({
		paused: false,
		pause() {
			this.paused = true;
		},
		resume() {
			this.paused = false;
		}
	}).current;
	const parentMountState = import_react.useContext(ParentFocusScopeContext);
	const mountState = import_react.useRef({
		isMounted: false,
		pendingNestedMounts: new Set()
	}).current;
	import_react.useEffect(() => {
		if (!trapped) return;
		let isRestoringFocus = false;
		function restoreFocus() {
			if (isRestoringFocus) return;
			isRestoringFocus = true;
			try {
				focus(lastFocusedElementRef.current, { select: true });
			} finally {
				isRestoringFocus = false;
			}
		}
		__name$5(restoreFocus, "restoreFocus");
		function handleFocusIn(event) {
			if (focusScope.paused || !container) return;
			const target = event.target;
			if (isTargetInScope(target)) lastFocusedElementRef.current = target;
			else restoreFocus();
		}
		__name$5(handleFocusIn, "handleFocusIn");
		function handleFocusOut(event) {
			if (focusScope.paused || !container) return;
			const relatedTarget = event.relatedTarget;
			if (relatedTarget === null) return;
			if (!isTargetInScope(relatedTarget)) restoreFocus();
		}
		__name$5(handleFocusOut, "handleFocusOut");
		function handleMutations(mutations) {
			if (document.activeElement !== document.body) return;
			if (isTargetInScope(lastFocusedElementRef.current)) return;
			for (const mutation of mutations) if (mutation.removedNodes.length > 0) {
				focus(container);
				return;
			}
		}
		__name$5(handleMutations, "handleMutations");
		document.addEventListener("focusin", handleFocusIn);
		document.addEventListener("focusout", handleFocusOut);
		const mutationObserver = new MutationObserver(handleMutations);
		if (container) mutationObserver.observe(container, {
			childList: true,
			subtree: true
		});
		return () => {
			document.removeEventListener("focusin", handleFocusIn);
			document.removeEventListener("focusout", handleFocusOut);
			mutationObserver.disconnect();
		};
	}, [
		trapped,
		container,
		focusScope.paused,
		isTargetInScope
	]);
	import_react.useEffect(() => {
		let unmount;
		function mount(parentMount) {
			const focusedElementBeforeMount = parentMount ? parentMount.focusedElementBeforeMount : document.activeElement;
			if (container) unmount = mountFocusScope(container, focusedElementBeforeMount, Boolean(parentMount));
			mountState.isMounted = true;
			for (const mountNestedScope of mountState.pendingNestedMounts) mountNestedScope({ focusedElementBeforeMount });
			mountState.pendingNestedMounts.clear();
		}
		__name$5(mount, "mount");
		function mountFocusScope(container2, focusedElementBeforeMount, isMountingWithParent) {
			focusScopesStack.add(focusScope);
			const focusedElement = document.activeElement;
			const hasFocusedCandidate = container2.contains(focusedElementBeforeMount);
			const previouslyFocusedElement = container2.contains(focusedElement) ? focusedElementBeforeMount : focusedElement;
			if (!hasFocusedCandidate) {
				const mountEvent = new CustomEvent(AUTOFOCUS_ON_MOUNT, EVENT_OPTIONS);
				container2.addEventListener(AUTOFOCUS_ON_MOUNT, onMountAutoFocus);
				container2.dispatchEvent(mountEvent);
				if (!mountEvent.defaultPrevented) {
					focusFirst(removeLinks(getTabbableCandidates(container2)), { select: true });
					if (document.activeElement === focusedElement && !container2.contains(focusedElement)) focus(container2);
				}
			}
			const ownerDocument = container2.ownerDocument;
			let stopWaitingForFocus;
			if (isMountingWithParent && !isTargetInScope(ownerDocument.activeElement)) {
				focusScopesStack.remove(focusScope);
				focusScope.pause();
				const activate = __name$5(() => {
					stopWaitingForFocus?.();
					focusScope.resume();
					focusScopesStack.add(focusScope);
				}, "activate");
				const handleFocusOut = __name$5((event) => {
					if (isTargetInScope(event.relatedTarget)) activate();
				}, "handleFocusOut");
				const handleFocusIn = __name$5((event) => {
					if (isTargetInScope(event.target)) activate();
				}, "handleFocusIn");
				ownerDocument.addEventListener("focusout", handleFocusOut, { capture: true });
				ownerDocument.addEventListener("focusin", handleFocusIn, { capture: true });
				stopWaitingForFocus = __name$5(() => {
					ownerDocument.removeEventListener("focusout", handleFocusOut, { capture: true });
					ownerDocument.removeEventListener("focusin", handleFocusIn, { capture: true });
					stopWaitingForFocus = void 0;
				}, "stopWaitingForFocus");
			}
			return () => {
				stopWaitingForFocus?.();
				container2.removeEventListener(AUTOFOCUS_ON_MOUNT, onMountAutoFocus);
				const UnmountEvent = CustomEvent;
				setTimeout(() => {
					const unmountEvent = new UnmountEvent(AUTOFOCUS_ON_UNMOUNT, EVENT_OPTIONS);
					container2.addEventListener(AUTOFOCUS_ON_UNMOUNT, onUnmountAutoFocus);
					container2.dispatchEvent(unmountEvent);
					if (!unmountEvent.defaultPrevented) focus(previouslyFocusedElement ?? ownerDocument.body, { select: true });
					container2.removeEventListener(AUTOFOCUS_ON_UNMOUNT, onUnmountAutoFocus);
					focusScopesStack.remove(focusScope);
				}, 0);
			};
		}
		__name$5(mountFocusScope, "mountFocusScope");
		if (parentMountState && !parentMountState.isMounted) parentMountState.pendingNestedMounts.add(mount);
		else mount();
		return () => {
			parentMountState?.pendingNestedMounts.delete(mount);
			mountState.isMounted = false;
			unmount?.();
		};
	}, [
		container,
		onMountAutoFocus,
		onUnmountAutoFocus,
		focusScope,
		mountState,
		parentMountState,
		isTargetInScope
	]);
	const handleKeyDown = import_react.useCallback((event) => {
		if (!loop && !trapped) return;
		if (focusScope.paused) return;
		if (event.nativeEvent.isComposing || event.keyCode === 229) return;
		const isTabKey = event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey;
		const focusedElement = document.activeElement;
		if (isTabKey && focusedElement) {
			const container2 = event.currentTarget;
			const [first, last] = getTabbableEdges(container2);
			if (!(first && last)) {
				if (focusedElement === container2) event.preventDefault();
			} else if (!event.shiftKey && focusedElement === last) {
				event.preventDefault();
				if (loop) focus(first, { select: true });
			} else if (event.shiftKey && focusedElement === first) {
				event.preventDefault();
				if (loop) focus(last, { select: true });
			}
		}
	}, [
		loop,
		trapped,
		focusScope.paused
	]);
	return import_jsx_runtime.jsx(ParentFocusScopeContext.Provider, {
		value: mountState,
		children: import_jsx_runtime.jsx(Primitive.div, {
			tabIndex: -1,
			...scopeProps,
			ref: composedRefs,
			onKeyDown: handleKeyDown
		})
	});
}, "FocusScope"));
var FocusScopeBranchContext = import_react.createContext(null);
function FocusScopeBranchProvider({ registry, children }) {
	if (!registry) return children;
	return import_jsx_runtime.jsx(FocusScopeBranchContext.Provider, {
		value: registry,
		children
	});
}
__name$5(FocusScopeBranchProvider, "FocusScopeBranchProvider");
function useFocusScopeBranchRegistry() {
	const [nodes, setNodes] = import_react.useState([]);
	return {
		nodes,
		registry: import_react.useMemo(() => ({
			add: __name$5((node) => setNodes((prev) => prev.includes(node) ? prev : [...prev, node]), "add"),
			remove: __name$5((node) => setNodes((prev) => prev.filter((current) => current !== node)), "remove")
		}), [])
	};
}
__name$5(useFocusScopeBranchRegistry, "useFocusScopeBranchRegistry");
function useFocusScopeBranch(node) {
	const registry = import_react.useContext(FocusScopeBranchContext);
	import_react.useEffect(() => {
		if (!node || !registry) return;
		registry.add(node);
		return () => registry.remove(node);
	}, [node, registry]);
}
__name$5(useFocusScopeBranch, "useFocusScopeBranch");
function focusFirst(candidates, { select = false } = {}) {
	const previouslyFocusedElement = document.activeElement;
	for (const candidate of candidates) {
		focus(candidate, { select });
		if (document.activeElement !== previouslyFocusedElement) return;
	}
}
__name$5(focusFirst, "focusFirst");
function getTabbableEdges(container) {
	const candidates = getTabbableCandidates(container);
	return [findVisible(candidates, container), findVisible(candidates.reverse(), container)];
}
__name$5(getTabbableEdges, "getTabbableEdges");
function getTabbableCandidates(container) {
	const nodes = [];
	const walker = container.ownerDocument.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, { acceptNode: __name$5((node) => {
		const isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
		if (node.disabled || node.hidden || isHiddenInput) return NodeFilter.FILTER_SKIP;
		return node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
	}, "acceptNode") });
	while (walker.nextNode()) nodes.push(walker.currentNode);
	return nodes;
}
__name$5(getTabbableCandidates, "getTabbableCandidates");
function findVisible(elements, container) {
	const canUseCheckVisibility = typeof container.checkVisibility === "function" && container.checkVisibility({ checkVisibilityCSS: true });
	for (const element of elements) if (!(canUseCheckVisibility ? !element.checkVisibility({ checkVisibilityCSS: true }) : isHidden(element, { upTo: container }))) return element;
}
__name$5(findVisible, "findVisible");
function isHidden(node, { upTo }) {
	if (getComputedStyle(node).visibility === "hidden") return true;
	while (node) {
		if (upTo !== void 0 && node === upTo) return false;
		if (getComputedStyle(node).display === "none") return true;
		node = node.parentElement;
	}
	return false;
}
__name$5(isHidden, "isHidden");
function isSelectableInput(element) {
	return element.tagName === "INPUT" && typeof element.select === "function";
}
__name$5(isSelectableInput, "isSelectableInput");
function focus(element, { select = false } = {}) {
	if (element && element.focus) {
		const previouslyFocusedElement = (element.ownerDocument ?? document).activeElement;
		element.focus({ preventScroll: true });
		if (element !== previouslyFocusedElement && isSelectableInput(element) && select) element.select();
	}
}
__name$5(focus, "focus");
var focusScopesStack = createFocusScopesStack();
function createFocusScopesStack() {
	let stack = [];
	return {
		add(focusScope) {
			const activeFocusScope = stack[0];
			if (focusScope !== activeFocusScope) activeFocusScope?.pause();
			stack = arrayRemove(stack, focusScope);
			stack.unshift(focusScope);
		},
		remove(focusScope) {
			stack = arrayRemove(stack, focusScope);
			stack[0]?.resume();
		}
	};
}
__name$5(createFocusScopesStack, "createFocusScopesStack");
function arrayRemove(array, item) {
	const updatedArray = [...array];
	const index = updatedArray.indexOf(item);
	if (index !== -1) updatedArray.splice(index, 1);
	return updatedArray;
}
__name$5(arrayRemove, "arrayRemove");
function removeLinks(items) {
	return items.filter((item) => item.tagName !== "A");
}
__name$5(removeLinks, "removeLinks");
// node_modules/@radix-ui/react-portal/dist/index.mjs
var __defProp$4 = Object.defineProperty;
var __name$4 = (target, value) => __defProp$4(target, "name", {
	value,
	configurable: true
});
var PortalContext = import_react.createContext(null);
var Portal = import_react.forwardRef(__name$4(function Portal2(props, forwardedRef) {
	const { container: containerProp, ...portalProps } = props;
	const contextContainer = import_react.useContext(PortalContext);
	const registry = import_react.useContext(PortalRegistryContext);
	const unregisterRef = import_react.useRef(null);
	const composedRefs = useComposedRefs(forwardedRef, import_react.useCallback((element) => {
		unregisterRef.current?.();
		unregisterRef.current = element && registry ? registry.register(element) : null;
	}, [registry]));
	if (!useIsHydrated()) return null;
	const container = containerProp || contextContainer || globalThis?.document?.body || null;
	return container ? import_react_dom.createPortal(import_jsx_runtime.jsx(Primitive.div, {
		...portalProps,
		ref: composedRefs
	}), container) : null;
}, "Portal"));
var PortalRegistryContext = import_react.createContext(null);
function PortalRegistryProvider({ registry, children }) {
	return import_jsx_runtime.jsx(PortalRegistryContext.Provider, {
		value: registry,
		children
	});
}
__name$4(PortalRegistryProvider, "PortalRegistryProvider");
function usePortalRegistry() {
	const parentRegistry = import_react.useContext(PortalRegistryContext);
	const [registry] = import_react.useState(() => {
		const elements = new Set();
		const subscriptions = new Set();
		return {
			elements,
			register(element) {
				elements.add(element);
				for (const subscription of subscriptions) notifySubscription(subscription, element);
				const unregisterFromParent = parentRegistry?.register(element);
				return () => {
					elements.delete(element);
					for (const { cleanups } of subscriptions) {
						cleanups.get(element)?.();
						cleanups.delete(element);
					}
					unregisterFromParent?.();
				};
			},
			subscribe(listener) {
				const subscription = {
					listener,
					cleanups: new Map()
				};
				subscriptions.add(subscription);
				for (const element of elements) notifySubscription(subscription, element);
				return () => {
					subscriptions.delete(subscription);
				};
			}
		};
	});
	return registry;
}
__name$4(usePortalRegistry, "usePortalRegistry");
function notifySubscription(subscription, element) {
	const cleanup = subscription.listener(element);
	if (cleanup) subscription.cleanups.set(element, cleanup);
}
__name$4(notifySubscription, "notifySubscription");
var useSyncExternalStore = import_react[" useSyncExternalStore ".trim().toString()];
function subscribe() {
	return () => {};
}
__name$4(subscribe, "subscribe");
function useIsHydratedModern() {
	return useSyncExternalStore(subscribe, () => true, () => false);
}
__name$4(useIsHydratedModern, "useIsHydratedModern");
function useIsHydratedLegacy() {
	const [isHydrated, setIsHydrated] = import_react.useState(false);
	useLayoutEffect2(() => setIsHydrated(true), []);
	return isHydrated;
}
__name$4(useIsHydratedLegacy, "useIsHydratedLegacy");
var useIsHydrated = typeof useSyncExternalStore === "function" ? useIsHydratedModern : useIsHydratedLegacy;
// node_modules/@radix-ui/react-presence/dist/index.mjs
var __defProp$3 = Object.defineProperty;
var __name$3 = (target, value) => __defProp$3(target, "name", {
	value,
	configurable: true
});
function useStateMachine(initialState, machine) {
	const [state, setState] = import_react.useState(initialState);
	const stateRef = import_react.useRef(state);
	return [state, import_react.useCallback((event) => {
		const nextState = machine[stateRef.current][event];
		if (nextState !== void 0) {
			stateRef.current = nextState;
			setState(nextState);
		}
	}, [machine])];
}
__name$3(useStateMachine, "useStateMachine");
var Presence = __name$3((props) => {
	const { present, children } = props;
	const presence = usePresence(present);
	const child = typeof children === "function" ? children({ present: presence.isPresent }) : import_react.Children.only(children);
	const ref = useStableComposedRefs(presence.ref, getElementRef(child));
	return typeof children === "function" || presence.isPresent ? import_react.cloneElement(child, { ref }) : null;
}, "Presence");
var PRESENCE_MACHINE = {
	mounted: {
		UNMOUNT: "unmounted",
		ANIMATION_OUT: "unmountSuspended"
	},
	unmountSuspended: {
		MOUNT: "mounted",
		ANIMATION_END: "unmounted"
	},
	unmounted: { MOUNT: "mounted" }
};
function usePresence(present) {
	const [node, setNode] = import_react.useState();
	const stylesRef = import_react.useRef(null);
	const prevPresentRef = import_react.useRef(present);
	const prevAnimationNameRef = import_react.useRef("none");
	const mountAnimationNameRef = import_react.useRef(void 0);
	const [state, send] = useStateMachine(present ? "mounted" : "unmounted", PRESENCE_MACHINE);
	import_react.useEffect(() => {
		if (state === "mounted") {
			prevAnimationNameRef.current = mountAnimationNameRef.current ?? getAnimationName(stylesRef.current);
			mountAnimationNameRef.current = void 0;
		} else prevAnimationNameRef.current = "none";
	}, [state]);
	useLayoutEffect2(() => {
		const styles = stylesRef.current;
		const wasPresent = prevPresentRef.current;
		if (wasPresent !== present) {
			const prevAnimationName = prevAnimationNameRef.current;
			const currentAnimationName = getAnimationName(styles);
			if (present) {
				mountAnimationNameRef.current = currentAnimationName;
				send("MOUNT");
			} else if (currentAnimationName === "none" || styles?.display === "none") send("UNMOUNT");
			else if (wasPresent && prevAnimationName !== currentAnimationName) send("ANIMATION_OUT");
			else send("UNMOUNT");
			prevPresentRef.current = present;
		}
	}, [present, send]);
	useLayoutEffect2(() => {
		if (node) {
			let timeoutId;
			const ownerWindow = node.ownerDocument.defaultView ?? window;
			const handleAnimationEnd = __name$3((event) => {
				const isCurrentAnimation = getAnimationName(stylesRef.current).includes(CSS.escape(event.animationName));
				if (event.target === node && isCurrentAnimation) {
					send("ANIMATION_END");
					if (!prevPresentRef.current) {
						const currentFillMode = node.style.animationFillMode;
						node.style.animationFillMode = "forwards";
						timeoutId = ownerWindow.setTimeout(() => {
							if (node.style.animationFillMode === "forwards") node.style.animationFillMode = currentFillMode;
						});
					}
				}
			}, "handleAnimationEnd");
			const handleAnimationStart = __name$3((event) => {
				if (event.target === node) prevAnimationNameRef.current = getAnimationName(stylesRef.current);
			}, "handleAnimationStart");
			node.addEventListener("animationstart", handleAnimationStart);
			node.addEventListener("animationcancel", handleAnimationEnd);
			node.addEventListener("animationend", handleAnimationEnd);
			return () => {
				ownerWindow.clearTimeout(timeoutId);
				node.removeEventListener("animationstart", handleAnimationStart);
				node.removeEventListener("animationcancel", handleAnimationEnd);
				node.removeEventListener("animationend", handleAnimationEnd);
			};
		} else send("ANIMATION_END");
	}, [node, send]);
	return {
		isPresent: ["mounted", "unmountSuspended"].includes(state),
		ref: import_react.useCallback((node2) => {
			if (node2) {
				const styles = getComputedStyle(node2);
				stylesRef.current = styles;
				mountAnimationNameRef.current = getAnimationName(styles);
			} else stylesRef.current = null;
			setNode(node2);
		}, [])
	};
}
__name$3(usePresence, "usePresence");
function setRef(ref, value) {
	if (typeof ref === "function") return ref(value);
	else if (ref !== null && ref !== void 0) ref.current = value;
}
__name$3(setRef, "setRef");
function useStableComposedRefs(...refs) {
	const refsRef = import_react.useRef(refs);
	refsRef.current = refs;
	const attachedRefsRef = import_react.useRef([]);
	return import_react.useCallback((node) => {
		if (node === null) {
			const attachedRefs = attachedRefsRef.current;
			attachedRefsRef.current = [];
			for (const ref of attachedRefs) setRef(ref, null);
			return;
		}
		const currentRefs = refsRef.current;
		attachedRefsRef.current = currentRefs;
		let hasCleanup = false;
		const cleanups = currentRefs.map((ref) => {
			const cleanup = setRef(ref, node);
			if (!hasCleanup && typeof cleanup === "function") hasCleanup = true;
			return cleanup;
		});
		if (hasCleanup) return () => {
			attachedRefsRef.current = [];
			for (let i = 0; i < cleanups.length; i++) {
				const cleanup = cleanups[i];
				if (typeof cleanup === "function") cleanup();
				else setRef(currentRefs[i], null);
			}
		};
	}, []);
}
__name$3(useStableComposedRefs, "useStableComposedRefs");
function getAnimationName(styles) {
	return styles?.animationName || "none";
}
__name$3(getAnimationName, "getAnimationName");
function getElementRef(element) {
	let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get;
	let mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
	if (mayWarn) return element.ref;
	getter = Object.getOwnPropertyDescriptor(element, "ref")?.get;
	mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
	if (mayWarn) return element.props.ref;
	return element.props.ref || element.ref;
}
__name$3(getElementRef, "getElementRef");
// node_modules/@radix-ui/react-focus-guards/dist/index.mjs
var __defProp$2 = Object.defineProperty;
var __name$2 = (target, value) => __defProp$2(target, "name", {
	value,
	configurable: true
});
var count = 0;
var guards = null;
function FocusGuards(props) {
	useFocusGuards();
	return props.children;
}
__name$2(FocusGuards, "FocusGuards");
function useFocusGuards() {
	import_react.useEffect(() => {
		if (!guards) guards = {
			start: createFocusGuard(),
			end: createFocusGuard()
		};
		const { start, end } = guards;
		if (document.body.firstElementChild !== start) document.body.insertAdjacentElement("afterbegin", start);
		if (document.body.lastElementChild !== end) document.body.insertAdjacentElement("beforeend", end);
		count++;
		return () => {
			if (count === 1) {
				guards?.start.remove();
				guards?.end.remove();
				guards = null;
			}
			count = Math.max(0, count - 1);
		};
	}, []);
}
__name$2(useFocusGuards, "useFocusGuards");
function createFocusGuard() {
	const element = document.createElement("span");
	element.setAttribute("data-radix-focus-guard", "");
	element.tabIndex = 0;
	element.style.outline = "none";
	element.style.opacity = "0";
	element.style.position = "fixed";
	element.style.pointerEvents = "none";
	return element;
}
__name$2(createFocusGuard, "createFocusGuard");
// node_modules/tslib/tslib.es6.mjs
var __assign = function() {
	__assign = Object.assign || function __assign(t) {
		for (var s, i = 1, n = arguments.length; i < n; i++) {
			s = arguments[i];
			for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p)) t[p] = s[p];
		}
		return t;
	};
	return __assign.apply(this, arguments);
};
function __rest(s, e) {
	var t = {};
	for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0) t[p] = s[p];
	if (s != null && typeof Object.getOwnPropertySymbols === "function") {
		for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i])) t[p[i]] = s[p[i]];
	}
	return t;
}
function __spreadArray(to, from, pack) {
	if (pack || arguments.length === 2) {
		for (var i = 0, l = from.length, ar; i < l; i++) if (ar || !(i in from)) {
			if (!ar) ar = Array.prototype.slice.call(from, 0, i);
			ar[i] = from[i];
		}
	}
	return to.concat(ar || Array.prototype.slice.call(from));
}
// node_modules/react-remove-scroll-bar/dist/es2015/constants.js
var zeroRightClassName = "right-scroll-bar-position";
var fullWidthClassName = "width-before-scroll-bar";
var noScrollbarsClassName = "with-scroll-bars-hidden";
var removedBarSizeVariable = "--removed-body-scroll-bar-size";
// node_modules/use-callback-ref/dist/es2015/assignRef.js
function assignRef(ref, value) {
	if (typeof ref === "function") ref(value);
	else if (ref) ref.current = value;
	return ref;
}
// node_modules/use-callback-ref/dist/es2015/useRef.js
function useCallbackRef(initialValue, callback) {
	var ref = import_react$1.useState(function() {
		return {
			value: initialValue,
			callback,
			facade: {
				get current() {
					return ref.value;
				},
				set current(value) {
					var last = ref.value;
					if (last !== value) {
						ref.value = value;
						ref.callback(value, last);
					}
				}
			}
		};
	})[0];
	ref.callback = callback;
	return ref.facade;
}
// node_modules/use-callback-ref/dist/es2015/useMergeRef.js
var useIsomorphicLayoutEffect = typeof window !== "undefined" ? import_react$1.useLayoutEffect : import_react$1.useEffect;
var currentValues = new WeakMap();
function useMergeRefs(refs, defaultValue) {
	var callbackRef = useCallbackRef(defaultValue || null, function(newValue) {
		return refs.forEach(function(ref) {
			return assignRef(ref, newValue);
		});
	});
	useIsomorphicLayoutEffect(function() {
		var oldValue = currentValues.get(callbackRef);
		if (oldValue) {
			var prevRefs_1 = new Set(oldValue);
			var nextRefs_1 = new Set(refs);
			var current_1 = callbackRef.current;
			prevRefs_1.forEach(function(ref) {
				if (!nextRefs_1.has(ref)) assignRef(ref, null);
			});
			nextRefs_1.forEach(function(ref) {
				if (!prevRefs_1.has(ref)) assignRef(ref, current_1);
			});
		}
		currentValues.set(callbackRef, refs);
	}, [refs]);
	return callbackRef;
}
// node_modules/use-sidecar/dist/es2015/medium.js
function ItoI(a) {
	return a;
}
function innerCreateMedium(defaults, middleware) {
	if (middleware === void 0) middleware = ItoI;
	var buffer = [];
	var assigned = false;
	return {
		read: function() {
			if (assigned) throw new Error("Sidecar: could not `read` from an `assigned` medium. `read` could be used only with `useMedium`.");
			if (buffer.length) return buffer[buffer.length - 1];
			return defaults;
		},
		useMedium: function(data) {
			var item = middleware(data, assigned);
			buffer.push(item);
			return function() {
				buffer = buffer.filter(function(x) {
					return x !== item;
				});
			};
		},
		assignSyncMedium: function(cb) {
			assigned = true;
			while (buffer.length) {
				var cbs = buffer;
				buffer = [];
				cbs.forEach(cb);
			}
			buffer = {
				push: function(x) {
					return cb(x);
				},
				filter: function() {
					return buffer;
				}
			};
		},
		assignMedium: function(cb) {
			assigned = true;
			var pendingQueue = [];
			if (buffer.length) {
				var cbs = buffer;
				buffer = [];
				cbs.forEach(cb);
				pendingQueue = buffer;
			}
			var executeQueue = function() {
				var cbs = pendingQueue;
				pendingQueue = [];
				cbs.forEach(cb);
			};
			var cycle = function() {
				return Promise.resolve().then(executeQueue);
			};
			cycle();
			buffer = {
				push: function(x) {
					pendingQueue.push(x);
					cycle();
				},
				filter: function(filter) {
					pendingQueue = pendingQueue.filter(filter);
					return buffer;
				}
			};
		}
	};
}
function createSidecarMedium(options) {
	if (options === void 0) options = {};
	var medium = innerCreateMedium(null);
	medium.options = __assign({
		async: true,
		ssr: false
	}, options);
	return medium;
}
// node_modules/use-sidecar/dist/es2015/exports.js
var SideCar = function(_a) {
	var sideCar = _a.sideCar, rest = __rest(_a, ["sideCar"]);
	if (!sideCar) throw new Error("Sidecar: please provide `sideCar` property to import the right car");
	var Target = sideCar.read();
	if (!Target) throw new Error("Sidecar medium not found");
	return import_react$1.createElement(Target, __assign({}, rest));
};
SideCar.isSideCarExport = true;
function exportSidecar(medium, exported) {
	medium.useMedium(exported);
	return SideCar;
}
// node_modules/react-remove-scroll/dist/es2015/medium.js
var effectCar = createSidecarMedium();
// node_modules/react-remove-scroll/dist/es2015/UI.js
var nothing = function() {};
var RemoveScroll = import_react$1.forwardRef(function(props, parentRef) {
	var ref = import_react$1.useRef(null);
	var _a = import_react$1.useState({
		onScrollCapture: nothing,
		onWheelCapture: nothing,
		onTouchMoveCapture: nothing
	}), callbacks = _a[0], setCallbacks = _a[1];
	var forwardProps = props.forwardProps, children = props.children, className = props.className, removeScrollBar = props.removeScrollBar, enabled = props.enabled, shards = props.shards, sideCar = props.sideCar, noRelative = props.noRelative, noIsolation = props.noIsolation, inert = props.inert, allowPinchZoom = props.allowPinchZoom, _b = props.as, Container = _b === void 0 ? "div" : _b, gapMode = props.gapMode, rest = __rest(props, [
		"forwardProps",
		"children",
		"className",
		"removeScrollBar",
		"enabled",
		"shards",
		"sideCar",
		"noRelative",
		"noIsolation",
		"inert",
		"allowPinchZoom",
		"as",
		"gapMode"
	]);
	var SideCar = sideCar;
	var containerRef = useMergeRefs([ref, parentRef]);
	var containerProps = __assign(__assign({}, rest), callbacks);
	return import_react$1.createElement(import_react$1.Fragment, null, enabled && import_react$1.createElement(SideCar, {
		sideCar: effectCar,
		removeScrollBar,
		shards,
		noRelative,
		noIsolation,
		inert,
		setCallbacks,
		allowPinchZoom: !!allowPinchZoom,
		lockRef: ref,
		gapMode
	}), forwardProps ? import_react$1.cloneElement(import_react$1.Children.only(children), __assign(__assign({}, containerProps), { ref: containerRef })) : import_react$1.createElement(Container, __assign({}, containerProps, {
		className,
		ref: containerRef
	}), children));
});
RemoveScroll.defaultProps = {
	enabled: true,
	removeScrollBar: true,
	inert: false
};
RemoveScroll.classNames = {
	fullWidth: fullWidthClassName,
	zeroRight: zeroRightClassName
};
var getNonce = function() {
	if (typeof __webpack_nonce__ !== "undefined") return __webpack_nonce__;
};
// node_modules/react-style-singleton/dist/es2015/singleton.js
function makeStyleTag() {
	if (!document) return null;
	var tag = document.createElement("style");
	tag.type = "text/css";
	var nonce = getNonce();
	if (nonce) tag.setAttribute("nonce", nonce);
	return tag;
}
function injectStyles(tag, css) {
	if (tag.styleSheet) tag.styleSheet.cssText = css;
	else tag.appendChild(document.createTextNode(css));
}
function insertStyleTag(tag) {
	(document.head || document.getElementsByTagName("head")[0]).appendChild(tag);
}
var stylesheetSingleton = function() {
	var counter = 0;
	var stylesheet = null;
	return {
		add: function(style) {
			if (counter == 0) {
				if (stylesheet = makeStyleTag()) {
					injectStyles(stylesheet, style);
					insertStyleTag(stylesheet);
				}
			}
			counter++;
		},
		remove: function() {
			counter--;
			if (!counter && stylesheet) {
				stylesheet.parentNode && stylesheet.parentNode.removeChild(stylesheet);
				stylesheet = null;
			}
		}
	};
};
// node_modules/react-style-singleton/dist/es2015/hook.js
var styleHookSingleton = function() {
	var sheet = stylesheetSingleton();
	return function(styles, isDynamic) {
		import_react$1.useEffect(function() {
			sheet.add(styles);
			return function() {
				sheet.remove();
			};
		}, [styles && isDynamic]);
	};
};
// node_modules/react-style-singleton/dist/es2015/component.js
var styleSingleton = function() {
	var useStyle = styleHookSingleton();
	var Sheet = function(_a) {
		useStyle(_a.styles, _a.dynamic);
		return null;
	};
	return Sheet;
};
// node_modules/react-remove-scroll-bar/dist/es2015/utils.js
var zeroGap = {
	left: 0,
	top: 0,
	right: 0,
	gap: 0
};
var parse = function(x) {
	return parseInt(x || "", 10) || 0;
};
var getOffset = function(gapMode) {
	var cs = window.getComputedStyle(document.body);
	var left = cs[gapMode === "padding" ? "paddingLeft" : "marginLeft"];
	var top = cs[gapMode === "padding" ? "paddingTop" : "marginTop"];
	var right = cs[gapMode === "padding" ? "paddingRight" : "marginRight"];
	return [
		parse(left),
		parse(top),
		parse(right)
	];
};
var getGapWidth = function(gapMode) {
	if (gapMode === void 0) gapMode = "margin";
	if (typeof window === "undefined") return zeroGap;
	var offsets = getOffset(gapMode);
	var documentWidth = document.documentElement.clientWidth;
	var windowWidth = window.innerWidth;
	return {
		left: offsets[0],
		top: offsets[1],
		right: offsets[2],
		gap: Math.max(0, windowWidth - documentWidth + offsets[2] - offsets[0])
	};
};
// node_modules/react-remove-scroll-bar/dist/es2015/component.js
var Style = styleSingleton();
var lockAttribute = "data-scroll-locked";
var getStyles = function(_a, allowRelative, gapMode, important) {
	var left = _a.left, top = _a.top, right = _a.right, gap = _a.gap;
	if (gapMode === void 0) gapMode = "margin";
	return "\n  .".concat(noScrollbarsClassName, " {\n   overflow: hidden ").concat(important, ";\n   padding-right: ").concat(gap, "px ").concat(important, ";\n  }\n  body[").concat(lockAttribute, "] {\n    overflow: hidden ").concat(important, ";\n    overscroll-behavior: contain;\n    ").concat([
		allowRelative && "position: relative ".concat(important, ";"),
		gapMode === "margin" && "\n    padding-left: ".concat(left, "px;\n    padding-top: ").concat(top, "px;\n    padding-right: ").concat(right, "px;\n    margin-left:0;\n    margin-top:0;\n    margin-right: ").concat(gap, "px ").concat(important, ";\n    "),
		gapMode === "padding" && "padding-right: ".concat(gap, "px ").concat(important, ";")
	].filter(Boolean).join(""), "\n  }\n  \n  .").concat(zeroRightClassName, " {\n    right: ").concat(gap, "px ").concat(important, ";\n  }\n  \n  .").concat(fullWidthClassName, " {\n    margin-right: ").concat(gap, "px ").concat(important, ";\n  }\n  \n  .").concat(zeroRightClassName, " .").concat(zeroRightClassName, " {\n    right: 0 ").concat(important, ";\n  }\n  \n  .").concat(fullWidthClassName, " .").concat(fullWidthClassName, " {\n    margin-right: 0 ").concat(important, ";\n  }\n  \n  body[").concat(lockAttribute, "] {\n    ").concat(removedBarSizeVariable, ": ").concat(gap, "px;\n  }\n");
};
var getCurrentUseCounter = function() {
	var counter = parseInt(document.body.getAttribute("data-scroll-locked") || "0", 10);
	return isFinite(counter) ? counter : 0;
};
var useLockAttribute = function() {
	import_react$1.useEffect(function() {
		document.body.setAttribute(lockAttribute, (getCurrentUseCounter() + 1).toString());
		return function() {
			var newCounter = getCurrentUseCounter() - 1;
			if (newCounter <= 0) document.body.removeAttribute(lockAttribute);
			else document.body.setAttribute(lockAttribute, newCounter.toString());
		};
	}, []);
};
var RemoveScrollBar = function(_a) {
	var noRelative = _a.noRelative, noImportant = _a.noImportant, _b = _a.gapMode, gapMode = _b === void 0 ? "margin" : _b;
	useLockAttribute();
	var gap = import_react$1.useMemo(function() {
		return getGapWidth(gapMode);
	}, [gapMode]);
	return import_react$1.createElement(Style, { styles: getStyles(gap, !noRelative, gapMode, !noImportant ? "!important" : "") });
};
// node_modules/react-remove-scroll/dist/es2015/aggresiveCapture.js
var passiveSupported = false;
if (typeof window !== "undefined") try {
	var options = Object.defineProperty({}, "passive", { get: function() {
		passiveSupported = true;
		return true;
	} });
	window.addEventListener("test", options, options);
	window.removeEventListener("test", options, options);
} catch (err) {
	passiveSupported = false;
}
var nonPassive = passiveSupported ? { passive: false } : false;
// node_modules/react-remove-scroll/dist/es2015/handleScroll.js
var alwaysContainsScroll = function(node) {
	return node.tagName === "TEXTAREA";
};
var elementCanBeScrolled = function(node, overflow) {
	if (!(node instanceof Element)) return false;
	var styles = window.getComputedStyle(node);
	return styles[overflow] !== "hidden" && !(styles.overflowY === styles.overflowX && !alwaysContainsScroll(node) && styles[overflow] === "visible");
};
var elementCouldBeVScrolled = function(node) {
	return elementCanBeScrolled(node, "overflowY");
};
var elementCouldBeHScrolled = function(node) {
	return elementCanBeScrolled(node, "overflowX");
};
var locationCouldBeScrolled = function(axis, node) {
	var ownerDocument = node.ownerDocument;
	var current = node;
	do {
		if (typeof ShadowRoot !== "undefined" && current instanceof ShadowRoot) current = current.host;
		if (elementCouldBeScrolled(axis, current)) {
			var _a = getScrollVariables(axis, current);
			if (_a[1] > _a[2]) return true;
		}
		current = current.parentNode;
	} while (current && current !== ownerDocument.body);
	return false;
};
var getVScrollVariables = function(_a) {
	return [
		_a.scrollTop,
		_a.scrollHeight,
		_a.clientHeight
	];
};
var getHScrollVariables = function(_a) {
	return [
		_a.scrollLeft,
		_a.scrollWidth,
		_a.clientWidth
	];
};
var elementCouldBeScrolled = function(axis, node) {
	return axis === "v" ? elementCouldBeVScrolled(node) : elementCouldBeHScrolled(node);
};
var getScrollVariables = function(axis, node) {
	return axis === "v" ? getVScrollVariables(node) : getHScrollVariables(node);
};
var getDirectionFactor = function(axis, direction) {
	return axis === "h" && direction === "rtl" ? -1 : 1;
};
var handleScroll = function(axis, endTarget, event, sourceDelta, noOverscroll) {
	var directionFactor = getDirectionFactor(axis, window.getComputedStyle(endTarget).direction);
	var delta = directionFactor * sourceDelta;
	var target = event.target;
	var targetInLock = endTarget.contains(target);
	var shouldCancelScroll = false;
	var isDeltaPositive = delta > 0;
	var availableScroll = 0;
	var availableScrollTop = 0;
	do {
		if (!target) break;
		var _a = getScrollVariables(axis, target), position = _a[0];
		var elementScroll = _a[1] - _a[2] - directionFactor * position;
		if (position || elementScroll) {
			if (elementCouldBeScrolled(axis, target)) {
				availableScroll += elementScroll;
				availableScrollTop += position;
			}
		}
		var parent_1 = target.parentNode;
		target = parent_1 && parent_1.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? parent_1.host : parent_1;
	} while (!targetInLock && target !== document.body || targetInLock && (endTarget.contains(target) || endTarget === target));
	if (isDeltaPositive && (noOverscroll && Math.abs(availableScroll) < 1 || !noOverscroll && delta > availableScroll)) shouldCancelScroll = true;
	else if (!isDeltaPositive && (noOverscroll && Math.abs(availableScrollTop) < 1 || !noOverscroll && -delta > availableScrollTop)) shouldCancelScroll = true;
	return shouldCancelScroll;
};
// node_modules/react-remove-scroll/dist/es2015/SideEffect.js
var getTouchXY = function(event) {
	return "changedTouches" in event ? [event.changedTouches[0].clientX, event.changedTouches[0].clientY] : [0, 0];
};
var getDeltaXY = function(event) {
	return [event.deltaX, event.deltaY];
};
var extractRef = function(ref) {
	return ref && "current" in ref ? ref.current : ref;
};
var deltaCompare = function(x, y) {
	return x[0] === y[0] && x[1] === y[1];
};
var generateStyle = function(id) {
	return "\n  .block-interactivity-".concat(id, " {pointer-events: none;}\n  .allow-interactivity-").concat(id, " {pointer-events: all;}\n");
};
var idCounter = 0;
var lockStack = [];
function RemoveScrollSideCar(props) {
	var shouldPreventQueue = import_react$1.useRef([]);
	var touchStartRef = import_react$1.useRef([0, 0]);
	var activeAxis = import_react$1.useRef();
	var id = import_react$1.useState(idCounter++)[0];
	var Style = import_react$1.useState(styleSingleton)[0];
	var lastProps = import_react$1.useRef(props);
	import_react$1.useEffect(function() {
		lastProps.current = props;
	}, [props]);
	import_react$1.useEffect(function() {
		if (props.inert) {
			document.body.classList.add("block-interactivity-".concat(id));
			var allow_1 = __spreadArray([props.lockRef.current], (props.shards || []).map(extractRef), true).filter(Boolean);
			allow_1.forEach(function(el) {
				return el.classList.add("allow-interactivity-".concat(id));
			});
			return function() {
				document.body.classList.remove("block-interactivity-".concat(id));
				allow_1.forEach(function(el) {
					return el.classList.remove("allow-interactivity-".concat(id));
				});
			};
		}
	}, [
		props.inert,
		props.lockRef.current,
		props.shards
	]);
	var shouldCancelEvent = import_react$1.useCallback(function(event, parent) {
		if ("touches" in event && event.touches.length === 2 || event.type === "wheel" && event.ctrlKey) return !lastProps.current.allowPinchZoom;
		var touch = getTouchXY(event);
		var touchStart = touchStartRef.current;
		var deltaX = "deltaX" in event ? event.deltaX : touchStart[0] - touch[0];
		var deltaY = "deltaY" in event ? event.deltaY : touchStart[1] - touch[1];
		var currentAxis;
		var target = event.target;
		var moveDirection = Math.abs(deltaX) > Math.abs(deltaY) ? "h" : "v";
		if ("touches" in event && moveDirection === "h" && target.type === "range") return false;
		var selection = window.getSelection();
		var anchorNode = selection && selection.anchorNode;
		if (anchorNode ? anchorNode === target || anchorNode.contains(target) : false) return false;
		var canBeScrolledInMainDirection = locationCouldBeScrolled(moveDirection, target);
		if (!canBeScrolledInMainDirection) return true;
		if (canBeScrolledInMainDirection) currentAxis = moveDirection;
		else {
			currentAxis = moveDirection === "v" ? "h" : "v";
			canBeScrolledInMainDirection = locationCouldBeScrolled(moveDirection, target);
		}
		if (!canBeScrolledInMainDirection) return false;
		if (!activeAxis.current && "changedTouches" in event && (deltaX || deltaY)) activeAxis.current = currentAxis;
		if (!currentAxis) return true;
		var cancelingAxis = activeAxis.current || currentAxis;
		return handleScroll(cancelingAxis, parent, event, cancelingAxis === "h" ? deltaX : deltaY, true);
	}, []);
	var shouldPrevent = import_react$1.useCallback(function(_event) {
		var event = _event;
		if (!lockStack.length || lockStack[lockStack.length - 1] !== Style) return;
		var delta = "deltaY" in event ? getDeltaXY(event) : getTouchXY(event);
		var sourceEvent = shouldPreventQueue.current.filter(function(e) {
			return e.name === event.type && (e.target === event.target || event.target === e.shadowParent) && deltaCompare(e.delta, delta);
		})[0];
		if (sourceEvent && sourceEvent.should) {
			if (event.cancelable) event.preventDefault();
			return;
		}
		if (!sourceEvent) {
			var shardNodes = (lastProps.current.shards || []).map(extractRef).filter(Boolean).filter(function(node) {
				return node.contains(event.target);
			});
			if (shardNodes.length > 0 ? shouldCancelEvent(event, shardNodes[0]) : !lastProps.current.noIsolation) {
				if (event.cancelable) event.preventDefault();
			}
		}
	}, []);
	var shouldCancel = import_react$1.useCallback(function(name, delta, target, should) {
		var event = {
			name,
			delta,
			target,
			should,
			shadowParent: getOutermostShadowParent(target)
		};
		shouldPreventQueue.current.push(event);
		setTimeout(function() {
			shouldPreventQueue.current = shouldPreventQueue.current.filter(function(e) {
				return e !== event;
			});
		}, 1);
	}, []);
	var scrollTouchStart = import_react$1.useCallback(function(event) {
		touchStartRef.current = getTouchXY(event);
		activeAxis.current = void 0;
	}, []);
	var scrollWheel = import_react$1.useCallback(function(event) {
		shouldCancel(event.type, getDeltaXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
	}, []);
	var scrollTouchMove = import_react$1.useCallback(function(event) {
		shouldCancel(event.type, getTouchXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
	}, []);
	import_react$1.useEffect(function() {
		lockStack.push(Style);
		props.setCallbacks({
			onScrollCapture: scrollWheel,
			onWheelCapture: scrollWheel,
			onTouchMoveCapture: scrollTouchMove
		});
		document.addEventListener("wheel", shouldPrevent, nonPassive);
		document.addEventListener("touchmove", shouldPrevent, nonPassive);
		document.addEventListener("touchstart", scrollTouchStart, nonPassive);
		return function() {
			lockStack = lockStack.filter(function(inst) {
				return inst !== Style;
			});
			document.removeEventListener("wheel", shouldPrevent, nonPassive);
			document.removeEventListener("touchmove", shouldPrevent, nonPassive);
			document.removeEventListener("touchstart", scrollTouchStart, nonPassive);
		};
	}, []);
	var removeScrollBar = props.removeScrollBar, inert = props.inert;
	return import_react$1.createElement(import_react$1.Fragment, null, inert ? import_react$1.createElement(Style, { styles: generateStyle(id) }) : null, removeScrollBar ? import_react$1.createElement(RemoveScrollBar, {
		noRelative: props.noRelative,
		gapMode: props.gapMode
	}) : null);
}
function getOutermostShadowParent(node) {
	var shadowParent = null;
	while (node !== null) {
		if (node instanceof ShadowRoot) {
			shadowParent = node.host;
			node = node.host;
		}
		node = node.parentNode;
	}
	return shadowParent;
}
// node_modules/react-remove-scroll/dist/es2015/sidecar.js
var sidecar_default = exportSidecar(effectCar, RemoveScrollSideCar);
// node_modules/react-remove-scroll/dist/es2015/Combination.js
var ReactRemoveScroll = import_react$1.forwardRef(function(props, ref) {
	return import_react$1.createElement(RemoveScroll, __assign({}, props, {
		ref,
		sideCar: sidecar_default
	}));
});
ReactRemoveScroll.classNames = RemoveScroll.classNames;
// node_modules/@radix-ui/utils/dist/aria-hidden.mjs
var __defProp$1 = Object.defineProperty;
var __name$1 = (target, value) => __defProp$1(target, "name", {
	value,
	configurable: true
});
var counterMap = new WeakMap();
var uncontrolledNodes = new WeakMap();
var lockCount = 0;
var markerMap = new Map();
var SKIPPED_ELEMENTS = new Set([
	"link",
	"meta",
	"noscript",
	"script",
	"style",
	"template"
]);
var EXCLUDED_SELECTOR = "[aria-live], [data-radix-aria-hidden-exclude]";
var EXCLUDED_ELEMENT_MOUNT_EVENT = "radix-aria-hidden-exclude-mount";
var EXCLUDED_ELEMENT_UNMOUNT_EVENT = "radix-aria-hidden-exclude-unmount";
function notifyExcludedElementMounted(element) {
	dispatchEvent(element, new Event(EXCLUDED_ELEMENT_MOUNT_EVENT, {
		bubbles: true,
		composed: true
	}));
}
__name$1(notifyExcludedElementMounted, "notifyExcludedElementMounted");
function notifyExcludedElementUnmounting(element) {
	dispatchEvent(element, new Event(EXCLUDED_ELEMENT_UNMOUNT_EVENT, {
		bubbles: true,
		composed: true
	}));
}
__name$1(notifyExcludedElementUnmounting, "notifyExcludedElementUnmounting");
var nativeDom;
function getNativeDomMembers() {
	const getNativeGetter = __name$1((prototype, name) => Object.getOwnPropertyDescriptor(prototype, name).get, "getNativeGetter");
	return {
		nodeType: getNativeGetter(Node.prototype, "nodeType"),
		parentNode: getNativeGetter(Node.prototype, "parentNode"),
		parentElement: getNativeGetter(Node.prototype, "parentElement"),
		isConnected: getNativeGetter(Node.prototype, "isConnected"),
		contains: Node.prototype.contains,
		localName: getNativeGetter(Element.prototype, "localName"),
		firstElementChild: getNativeGetter(Element.prototype, "firstElementChild"),
		nextElementSibling: getNativeGetter(Element.prototype, "nextElementSibling"),
		getAttribute: Element.prototype.getAttribute,
		setAttribute: Element.prototype.setAttribute,
		removeAttribute: Element.prototype.removeAttribute,
		querySelectorAll: Element.prototype.querySelectorAll,
		getElementsByTagName: Element.prototype.getElementsByTagName,
		addEventListener: EventTarget.prototype.addEventListener,
		removeEventListener: EventTarget.prototype.removeEventListener,
		dispatchEvent: EventTarget.prototype.dispatchEvent
	};
}
__name$1(getNativeDomMembers, "getNativeDomMembers");
function getNativeDom() {
	nativeDom ??= getNativeDomMembers();
	return nativeDom;
}
__name$1(getNativeDom, "getNativeDom");
function isElement(node) {
	return getNativeDom().nodeType.call(node) === Node.ELEMENT_NODE;
}
__name$1(isElement, "isElement");
function getParentNode(node) {
	return getNativeDom().parentNode.call(node);
}
__name$1(getParentNode, "getParentNode");
function getParentElement(node) {
	return getNativeDom().parentElement.call(node);
}
__name$1(getParentElement, "getParentElement");
function isConnected(node) {
	return getNativeDom().isConnected.call(node);
}
__name$1(isConnected, "isConnected");
function contains(node, other) {
	return getNativeDom().contains.call(node, other);
}
__name$1(contains, "contains");
function getLocalName(element) {
	return getNativeDom().localName.call(element);
}
__name$1(getLocalName, "getLocalName");
function getFirstElementChild(parent) {
	return isElement(parent) ? getNativeDom().firstElementChild.call(parent) : parent.firstElementChild;
}
__name$1(getFirstElementChild, "getFirstElementChild");
function getNextElementSibling(element) {
	return getNativeDom().nextElementSibling.call(element);
}
__name$1(getNextElementSibling, "getNextElementSibling");
function getAttribute(element, name) {
	return getNativeDom().getAttribute.call(element, name);
}
__name$1(getAttribute, "getAttribute");
function setAttribute(element, name, value) {
	getNativeDom().setAttribute.call(element, name, value);
}
__name$1(setAttribute, "setAttribute");
function removeAttribute(element, name) {
	getNativeDom().removeAttribute.call(element, name);
}
__name$1(removeAttribute, "removeAttribute");
function querySelectorAll(parent, selectors) {
	return isElement(parent) ? getNativeDom().querySelectorAll.call(parent, selectors) : parent.querySelectorAll(selectors);
}
__name$1(querySelectorAll, "querySelectorAll");
function getRenderingSlots(root) {
	const renderingSlots = [];
	const addIfRendering = __name$1((slot) => {
		if ("assignedNodes" in slot && typeof slot.assignedNodes === "function" && slot.assignedNodes().length > 0) renderingSlots.push(slot);
	}, "addIfRendering");
	if (isElement(root) && getLocalName(root) === "slot") addIfRendering(root);
	for (let child = getFirstElementChild(root); child !== null; child = getNextElementSibling(child)) {
		if (getLocalName(child) === "slot") addIfRendering(child);
		for (const slot of getNativeDom().getElementsByTagName.call(child, "slot")) addIfRendering(slot);
	}
	return renderingSlots;
}
__name$1(getRenderingSlots, "getRenderingSlots");
function addEventListener(target, type, listener) {
	getNativeDom().addEventListener.call(target, type, listener);
}
__name$1(addEventListener, "addEventListener");
function removeEventListener(target, type, listener) {
	getNativeDom().removeEventListener.call(target, type, listener);
}
__name$1(removeEventListener, "removeEventListener");
function dispatchEvent(target, event) {
	getNativeDom().dispatchEvent.call(target, event);
}
__name$1(dispatchEvent, "dispatchEvent");
function getContainingShadowRoot(node) {
	const parent = getParentNode(node);
	if (!parent) return null;
	if (getNativeDom().nodeType.call(parent) === Node.DOCUMENT_FRAGMENT_NODE) return parent.host ? parent : null;
	return getContainingShadowRoot(parent);
}
__name$1(getContainingShadowRoot, "getContainingShadowRoot");
function unwrapHost(node) {
	return getContainingShadowRoot(node)?.host ?? null;
}
__name$1(unwrapHost, "unwrapHost");
function getEventTarget(event) {
	return event.composedPath()[0] ?? event.target;
}
__name$1(getEventTarget, "getEventTarget");
function getComposedParentElement(node) {
	const parent = getParentNode(node);
	if (parent && getNativeDom().nodeType.call(parent) === Node.DOCUMENT_FRAGMENT_NODE) return parent.host ?? null;
	return getParentElement(node);
}
__name$1(getComposedParentElement, "getComposedParentElement");
function getCorrectedTarget(parent, target) {
	if (contains(parent, target)) return target;
	const host = unwrapHost(target);
	return host && contains(parent, host) ? host : null;
}
__name$1(getCorrectedTarget, "getCorrectedTarget");
function correctTargets(parent, targets) {
	const correctedTargets = new Map();
	for (const target of targets) {
		const correctedTarget = getCorrectedTarget(parent, target);
		if (correctedTarget) correctedTargets.set(target, correctedTarget);
	}
	return correctedTargets;
}
__name$1(correctTargets, "correctTargets");
function applyAttributeToOthers(originalTargets, parentNode, markerName, controlAttribute) {
	const targets = correctTargets(parentNode, originalTargets);
	const markerCounter = markerMap.get(markerName) ?? new WeakMap();
	markerMap.set(markerName, markerCounter);
	const hiddenNodes = new Set();
	const visibleAncestors = new WeakSet();
	const keptTargets = new Map(targets);
	for (const target of querySelectorAll(parentNode, EXCLUDED_SELECTOR)) keptTargets.set(target, target);
	const shadowRoots = new Set();
	for (const [target, correctedTarget] of targets) {
		if (correctedTarget === target) continue;
		visibleAncestors.add(correctedTarget);
		const shadowRoot = getContainingShadowRoot(target);
		if (shadowRoot && !isInsideKeptElement(correctedTarget)) {
			shadowRoots.add(shadowRoot);
			keepExcludedElementsInShadowRoot(shadowRoot);
		}
	}
	let elementsToKeep = new Set();
	let elementsToStop = new Set();
	let isReleased = false;
	hideOutsideKeptTargets(parentNode, keptTargets.values());
	for (const shadowRoot of shadowRoots) hideInsideShadowRoot(shadowRoot);
	lockCount++;
	addEventListener(parentNode, EXCLUDED_ELEMENT_MOUNT_EVENT, handleExcludedElementMount);
	addEventListener(parentNode, EXCLUDED_ELEMENT_UNMOUNT_EVENT, handleExcludedElementUnmount);
	return Object.assign(__name$1(() => {
		isReleased = true;
		removeEventListener(parentNode, EXCLUDED_ELEMENT_MOUNT_EVENT, handleExcludedElementMount);
		removeEventListener(parentNode, EXCLUDED_ELEMENT_UNMOUNT_EVENT, handleExcludedElementUnmount);
		for (const node of hiddenNodes) unhideNode(node);
		lockCount--;
		if (!lockCount) {
			counterMap = new WeakMap();
			uncontrolledNodes = new WeakMap();
			markerMap.clear();
		}
	}, "undo"), { keep(element) {
		if (!isReleased) keepAddedElement(element);
		return () => releaseRemovedElement(element);
	} });
	function hideOutsideKeptTargets(root, targetsToKeep) {
		elementsToKeep = new Set();
		elementsToStop = new Set(keptTargets.keys());
		for (const target of targetsToKeep) keep(target);
		deep(root);
		elementsToKeep.clear();
		elementsToStop.clear();
	}
	function keepExcludedElementsInShadowRoot(shadowRoot) {
		visibleAncestors.add(shadowRoot.host);
		for (const element of querySelectorAll(shadowRoot, EXCLUDED_SELECTOR)) if (!keptTargets.has(element)) keptTargets.set(element, shadowRoot.host);
	}
	function hideInsideShadowRoot(shadowRoot) {
		const targetsInShadowRoot = getRenderingSlots(shadowRoot);
		for (const target of keptTargets.keys()) if (contains(shadowRoot, target)) targetsInShadowRoot.push(target);
		hideOutsideKeptTargets(shadowRoot, targetsInShadowRoot);
	}
	function containsRenderingSlot(shadowRoot, node) {
		return shadowRoot !== null && contains(shadowRoot, node) && getRenderingSlots(node).length > 0;
	}
	function isInsideKeptElement(node) {
		for (const target of keptTargets.keys()) if (contains(target, node)) return true;
		return false;
	}
	function hideNode(node) {
		const attr = getAttribute(node, controlAttribute);
		const alreadyHidden = controlAttribute === "inert" ? attr !== null : attr !== null && attr !== "false";
		const counterValue = (counterMap.get(node) || 0) + 1;
		const markerValue = (markerCounter.get(node) || 0) + 1;
		counterMap.set(node, counterValue);
		markerCounter.set(node, markerValue);
		hiddenNodes.add(node);
		if (counterValue === 1 && alreadyHidden) uncontrolledNodes.set(node, true);
		if (markerValue === 1) setAttribute(node, markerName, "true");
		if (!alreadyHidden) setAttribute(node, controlAttribute, "true");
	}
	function unhideNode(node) {
		const counterValue = counterMap.get(node) - 1;
		const markerValue = markerCounter.get(node) - 1;
		counterMap.set(node, counterValue);
		markerCounter.set(node, markerValue);
		hiddenNodes.delete(node);
		if (!counterValue) {
			if (!uncontrolledNodes.has(node)) removeAttribute(node, controlAttribute);
			uncontrolledNodes.delete(node);
		}
		if (!markerValue) removeAttribute(node, markerName);
	}
	function containsKeptTarget(node) {
		for (const [target, correctedTarget] of keptTargets) if (contains(node, target) || correctedTarget !== target && contains(node, correctedTarget)) return true;
		return false;
	}
	function handleExcludedElementMount(event) {
		keepAddedElement(getEventTarget(event));
	}
	function handleExcludedElementUnmount(event) {
		releaseRemovedElement(getEventTarget(event));
	}
	function keepAddedElement(element) {
		if (keptTargets.has(element)) return;
		const correctedTarget = getCorrectedTarget(parentNode, element);
		if (!correctedTarget) return;
		let hiddenAncestor = null;
		let isInsideVisibleAncestor = false;
		let node = element;
		while (node) {
			if (hiddenNodes.has(node)) {
				hiddenAncestor = node;
				break;
			}
			if (visibleAncestors.has(node)) isInsideVisibleAncestor = true;
			node = getParentElementInside(node);
		}
		if (!hiddenAncestor && !isInsideVisibleAncestor) return;
		keptTargets.set(element, correctedTarget);
		if (correctedTarget !== element) visibleAncestors.add(correctedTarget);
		if (!hiddenAncestor) return;
		unhideNode(hiddenAncestor);
		if (contains(hiddenAncestor, element)) {
			const isInsideShadowRoot = getContainingShadowRoot(hiddenAncestor) !== null;
			hideOutsideKeptTargets(hiddenAncestor, [element, ...isInsideShadowRoot ? getRenderingSlots(hiddenAncestor) : []]);
			return;
		}
		const shadowRoot = getContainingShadowRoot(element);
		if (shadowRoot) keepExcludedElementsInShadowRoot(shadowRoot);
		hideOutsideKeptTargets(hiddenAncestor, [correctedTarget]);
		if (shadowRoot) hideInsideShadowRoot(shadowRoot);
	}
	function releaseRemovedElement(element) {
		const correctedTarget = keptTargets.get(element);
		if (!correctedTarget) return;
		const ancestors = [];
		let ancestor = getParentElementInside(element);
		while (ancestor) {
			ancestors.push(ancestor);
			ancestor = getParentElementInside(ancestor);
		}
		const shadowRoot = correctedTarget === element ? null : getContainingShadowRoot(element);
		queueMicrotask(() => {
			if (isReleased || isConnected(element)) return;
			keptTargets.delete(element);
			for (const [target, correctedTarget2] of keptTargets) if (correctedTarget2 !== target && !isConnected(target)) keptTargets.delete(target);
			let nodeToHide = null;
			for (const ancestor2 of ancestors) {
				if (!isConnected(ancestor2)) continue;
				if (containsKeptTarget(ancestor2) || isInsideKeptElement(ancestor2)) break;
				if (visibleAncestors.has(ancestor2) && !containsRenderingSlot(shadowRoot, ancestor2)) nodeToHide = ancestor2;
			}
			if (!nodeToHide) return;
			const isShadowRootHidden = shadowRoot !== null && contains(nodeToHide, correctedTarget);
			for (const node of hiddenNodes) if (contains(nodeToHide, node) || isShadowRootHidden && contains(shadowRoot, node)) unhideNode(node);
			hideNode(nodeToHide);
		});
	}
	function getParentElementInside(node) {
		return getParentNode(node) === parentNode ? null : getComposedParentElement(node);
	}
	function keep(el) {
		if (!el || elementsToKeep.has(el)) return;
		elementsToKeep.add(el);
		keep(getParentNode(el));
	}
	function deep(parent) {
		if (!parent || elementsToStop.has(parent)) return;
		visibleAncestors.add(parent);
		for (let node = getFirstElementChild(parent); node !== null; node = getNextElementSibling(node)) {
			if (SKIPPED_ELEMENTS.has(getLocalName(node))) continue;
			if (elementsToKeep.has(node)) deep(node);
			else try {
				hideNode(node);
			} catch (e) {}
		}
	}
}
__name$1(applyAttributeToOthers, "applyAttributeToOthers");
function hideOthers(originalTargets, parentNode, markerName = "data-aria-hidden") {
	return applyAttributeToOthers(originalTargets, parentNode, markerName, "aria-hidden");
}
__name$1(hideOthers, "hideOthers");
function inertOthers(originalTargets, parentNode, markerName = "data-inert-ed") {
	return applyAttributeToOthers(originalTargets, parentNode, markerName, "inert");
}
__name$1(inertOthers, "inertOthers");
function supportsInert() {
	return typeof HTMLElement !== "undefined" && HTMLElement.prototype.hasOwnProperty("inert");
}
__name$1(supportsInert, "supportsInert");
function suppressOthers(originalTargets, parentNode, markerName = "data-suppressed") {
	return (supportsInert() ? inertOthers : hideOthers)(originalTargets, parentNode, markerName);
}
__name$1(suppressOthers, "suppressOthers");
// node_modules/@radix-ui/react-dialog/dist/index.mjs
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", {
	value,
	configurable: true
});
var DIALOG_NAME = "Dialog";
var [createDialogContext, createDialogScope] = createContextScope(DIALOG_NAME);
var [DialogProvider, useDialogContext] = createDialogContext(DIALOG_NAME);
var Dialog = __name((props) => {
	const { __scopeDialog, children, open: openProp, defaultOpen, onOpenChange, modal = true } = props;
	const triggerRef = import_react.useRef(null);
	const contentRef = import_react.useRef(null);
	const { nodes: branchNodes, registry: branchRegistry } = useFocusScopeBranchRegistry();
	const [open, setOpen] = useControllableState({
		prop: openProp,
		defaultProp: defaultOpen ?? false,
		onChange: onOpenChange,
		caller: DIALOG_NAME
	});
	const defaultTitleId = useId();
	const defaultContentId = useId();
	const [titleId, setTitleId] = import_react.useState(defaultTitleId);
	const [contentId, setContentId] = import_react.useState(defaultContentId);
	const [descriptionIds, setDescriptionIds] = import_react.useState(() => new Set());
	const [titleCount, setTitleCount] = import_react.useState(0);
	return import_jsx_runtime.jsx(DialogProvider, {
		scope: __scopeDialog,
		triggerRef,
		contentRef,
		contentId: contentId || defaultContentId,
		setContentId,
		titleId: titleId || defaultTitleId,
		setTitleId,
		descriptionIds,
		setDescriptionIds,
		titlePresent: titleCount > 0,
		descriptionPresent: descriptionIds.size > 0,
		setTitleCount,
		open,
		onOpenChange: setOpen,
		onOpenToggle: import_react.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
		modal,
		branchNodes,
		branchRegistry,
		children
	});
}, "Dialog");
var TRIGGER_NAME = "DialogTrigger";
var DialogTrigger = import_react.forwardRef(__name(function DialogTrigger2(props, forwardedRef) {
	const { __scopeDialog, ...triggerProps } = props;
	const context = useDialogContext(TRIGGER_NAME, __scopeDialog);
	const composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef);
	return import_jsx_runtime.jsx(Primitive.button, {
		type: "button",
		"aria-haspopup": "dialog",
		"aria-expanded": context.open,
		"aria-controls": context.open ? context.contentId : void 0,
		"data-state": getState(context.open),
		...triggerProps,
		ref: composedTriggerRef,
		onClick: composeEventHandlers(props.onClick, context.onOpenToggle)
	});
}, "DialogTrigger"));
var PORTAL_NAME = "DialogPortal";
var [PortalProvider, usePortalContext] = createDialogContext(PORTAL_NAME, { forceMount: void 0 });
var DialogPortal = __name((props) => {
	const { __scopeDialog, forceMount, children, container } = props;
	const context = useDialogContext(PORTAL_NAME, __scopeDialog);
	return import_jsx_runtime.jsx(PortalProvider, {
		scope: __scopeDialog,
		forceMount,
		children: import_react.Children.map(children, (child) => import_jsx_runtime.jsx(Presence, {
			present: forceMount || context.open,
			children: import_jsx_runtime.jsx(Portal, {
				asChild: true,
				container,
				children: child
			})
		}))
	});
}, "DialogPortal");
var OVERLAY_NAME = "DialogOverlay";
var DialogOverlay = import_react.forwardRef(__name(function DialogOverlay2(props, forwardedRef) {
	const portalContext = usePortalContext(OVERLAY_NAME, props.__scopeDialog);
	const { forceMount = portalContext.forceMount, ...overlayProps } = props;
	const context = useDialogContext(OVERLAY_NAME, props.__scopeDialog);
	return context.modal ? import_jsx_runtime.jsx(Presence, {
		present: forceMount || context.open,
		children: import_jsx_runtime.jsx(DialogOverlayImpl, {
			...overlayProps,
			ref: forwardedRef
		})
	}) : null;
}, "DialogOverlay"));
var Slot = createSlot("DialogOverlay.RemoveScroll");
var DialogOverlayImpl = import_react.forwardRef(__name(function DialogOverlayImpl2(props, forwardedRef) {
	const { __scopeDialog, ...overlayProps } = props;
	const context = useDialogContext(OVERLAY_NAME, __scopeDialog);
	const composedRefs = useComposedRefs(forwardedRef, useDismissableLayerSurface());
	return import_jsx_runtime.jsx(ReactRemoveScroll, {
		as: Slot,
		allowPinchZoom: true,
		shards: import_react.useMemo(() => [context.contentRef, ...context.branchNodes.map((node) => ({ current: node }))], [context.contentRef, context.branchNodes]),
		children: import_jsx_runtime.jsx(Primitive.div, {
			"data-state": getState(context.open),
			...overlayProps,
			ref: composedRefs,
			style: {
				pointerEvents: "auto",
				...overlayProps.style
			}
		})
	});
}, "DialogOverlayImpl"));
var CONTENT_NAME = "DialogContent";
var DialogContent = import_react.forwardRef(__name(function DialogContent2(props, forwardedRef) {
	const portalContext = usePortalContext(CONTENT_NAME, props.__scopeDialog);
	const { forceMount = portalContext.forceMount, ...contentProps } = props;
	const context = useDialogContext(CONTENT_NAME, props.__scopeDialog);
	return import_jsx_runtime.jsx(Presence, {
		present: forceMount || context.open,
		children: context.modal ? import_jsx_runtime.jsx(DialogContentModal, {
			...contentProps,
			ref: forwardedRef
		}) : import_jsx_runtime.jsx(DialogContentNonModal, {
			...contentProps,
			ref: forwardedRef
		})
	});
}, "DialogContent"));
var DialogContentModal = import_react.forwardRef(__name(function DialogContentModal2(props, forwardedRef) {
	const context = useDialogContext(CONTENT_NAME, props.__scopeDialog);
	const contentRef = import_react.useRef(null);
	const composedRefs = useComposedRefs(forwardedRef, context.contentRef, contentRef);
	const portalRegistry = usePortalRegistry();
	import_react.useEffect(() => {
		const content = contentRef.current;
		if (content) {
			const ownerDocument = content.ownerDocument;
			const portalledElements = [...portalRegistry.elements].filter((element) => element.ownerDocument === ownerDocument);
			const hiddenOthers = hideOthers(new Set([content, ...portalledElements]), ownerDocument.body);
			const unsubscribe = portalRegistry.subscribe((element) => {
				if (element.ownerDocument === ownerDocument) return hiddenOthers.keep(element);
			});
			return () => {
				unsubscribe();
				hiddenOthers();
			};
		}
	}, [portalRegistry]);
	return import_jsx_runtime.jsx(PortalRegistryProvider, {
		registry: portalRegistry,
		children: import_jsx_runtime.jsx(DialogContentImpl, {
			...props,
			ref: composedRefs,
			trapFocus: context.open,
			disableOutsidePointerEvents: context.open,
			onCloseAutoFocus: composeEventHandlers(props.onCloseAutoFocus, (event) => {
				event.preventDefault();
				context.triggerRef.current?.focus();
			}),
			onPointerDownOutside: composeEventHandlers(props.onPointerDownOutside, (event) => {
				const originalEvent = event.detail.originalEvent;
				const ctrlLeftClick = originalEvent.button === 0 && originalEvent.ctrlKey === true;
				if (originalEvent.button === 2 || ctrlLeftClick) event.preventDefault();
			}),
			onFocusOutside: composeEventHandlers(props.onFocusOutside, (event) => event.preventDefault())
		})
	});
}, "DialogContentModal"));
var DialogContentNonModal = import_react.forwardRef(__name(function DialogContentNonModal2(props, forwardedRef) {
	const context = useDialogContext(CONTENT_NAME, props.__scopeDialog);
	const hasInteractedOutsideRef = import_react.useRef(false);
	const hasPointerDownOutsideRef = import_react.useRef(false);
	return import_jsx_runtime.jsx(DialogContentImpl, {
		...props,
		ref: forwardedRef,
		trapFocus: false,
		disableOutsidePointerEvents: false,
		onCloseAutoFocus: (event) => {
			props.onCloseAutoFocus?.(event);
			if (!event.defaultPrevented) {
				if (!hasInteractedOutsideRef.current) context.triggerRef.current?.focus();
				event.preventDefault();
			}
			hasInteractedOutsideRef.current = false;
			hasPointerDownOutsideRef.current = false;
		},
		onInteractOutside: (event) => {
			props.onInteractOutside?.(event);
			if (!event.defaultPrevented) {
				hasInteractedOutsideRef.current = true;
				if (event.detail.originalEvent.type === "pointerdown") hasPointerDownOutsideRef.current = true;
			}
			const target = event.target;
			if (context.triggerRef.current?.contains(target)) event.preventDefault();
			if (event.detail.originalEvent.type === "focusin" && hasPointerDownOutsideRef.current) event.preventDefault();
		}
	});
}, "DialogContentNonModal"));
var DialogContentImpl = import_react.forwardRef(__name(function DialogContentImpl2(props, forwardedRef) {
	const { __scopeDialog, trapFocus, onOpenAutoFocus, onCloseAutoFocus, "aria-describedby": ariaDescribedby, children, id: idProp, ...contentProps } = props;
	const context = useDialogContext(CONTENT_NAME, __scopeDialog);
	useFocusGuards();
	const { setContentId } = context;
	useLayoutEffect2(() => {
		setContentId(toValidId(idProp) || void 0);
		return () => setContentId(void 0);
	}, [idProp, setContentId]);
	return import_jsx_runtime.jsx(FocusScopeBranchProvider, {
		registry: context.branchRegistry,
		children: import_jsx_runtime.jsx(FocusScope, {
			asChild: true,
			loop: true,
			trapped: trapFocus,
			branches: context.branchNodes,
			onMountAutoFocus: onOpenAutoFocus,
			onUnmountAutoFocus: onCloseAutoFocus,
			children: import_jsx_runtime.jsx(DismissableLayer, {
				role: "dialog",
				id: context.contentId,
				"aria-labelledby": context.titlePresent ? context.titleId : void 0,
				"aria-describedby": context.descriptionPresent ? concatAriaDescribedby(ariaDescribedby, ...context.descriptionIds) : ariaDescribedby,
				"data-state": getState(context.open),
				...contentProps,
				ref: forwardedRef,
				deferPointerDownOutside: true,
				onDismiss: () => context.onOpenChange(false),
				children
			})
		})
	});
}, "DialogContentImpl"));
var DialogTitle = import_react.forwardRef(__name(function DialogTitle2(props, forwardedRef) {
	const { __scopeDialog, id: idProp, ...titleProps } = props;
	const context = useDialogContext("DialogTitle", __scopeDialog);
	const { setTitleCount, setTitleId } = context;
	useLayoutEffect2(() => {
		setTitleCount((count) => count + 1);
		return () => setTitleCount((count) => count - 1);
	}, [setTitleCount]);
	useLayoutEffect2(() => {
		setTitleId(toValidId(idProp) || void 0);
		return () => setTitleId(void 0);
	}, [idProp, setTitleId]);
	return import_jsx_runtime.jsx(Primitive.h2, {
		id: context.titleId,
		...titleProps,
		ref: forwardedRef
	});
}, "DialogTitle"));
var DialogDescription = import_react.forwardRef(__name(function DialogDescription2(props, forwardedRef) {
	const { __scopeDialog, id: idProp, ...descriptionProps } = props;
	const { setDescriptionIds } = useDialogContext("DialogDescription", __scopeDialog);
	const generatedId = useId();
	const id = toValidId(idProp) || generatedId;
	useLayoutEffect2(() => {
		setDescriptionIds((descriptionIds) => {
			if (descriptionIds.has(id)) return descriptionIds;
			const newDescriptionIds = new Set(descriptionIds);
			newDescriptionIds.add(id);
			return newDescriptionIds;
		});
		return () => {
			setDescriptionIds((descriptionIds) => {
				const newDescriptionIds = new Set(descriptionIds);
				newDescriptionIds.delete(id);
				return newDescriptionIds.size === descriptionIds.size ? descriptionIds : newDescriptionIds;
			});
		};
	}, [setDescriptionIds, id]);
	return import_jsx_runtime.jsx(Primitive.p, {
		id,
		...descriptionProps,
		ref: forwardedRef
	});
}, "DialogDescription"));
var CLOSE_NAME = "DialogClose";
var DialogClose = import_react.forwardRef(__name(function DialogClose2(props, forwardedRef) {
	const { __scopeDialog, ...closeProps } = props;
	const context = useDialogContext(CLOSE_NAME, __scopeDialog);
	return import_jsx_runtime.jsx(Primitive.button, {
		type: "button",
		...closeProps,
		ref: forwardedRef,
		onClick: composeEventHandlers(props.onClick, () => context.onOpenChange(false))
	});
}, "DialogClose"));
function concatAriaDescribedby(...values) {
	const ids = new Set();
	for (const value of values) {
		if (typeof value !== "string") continue;
		for (const id of value.trim().split(/\s+/)) if (id) ids.add(id);
	}
	return ids.size > 0 ? Array.from(ids).join(" ") : void 0;
}
__name(concatAriaDescribedby, "concatAriaDescribedby");
function getState(open) {
	return open ? "open" : "closed";
}
__name(getState, "getState");
function toValidId(value) {
	if (typeof value === "number") return String(value);
	return value;
}
__name(toValidId, "toValidId");
export { DialogOverlay as a, DialogTrigger as c, useHookstate as d, DialogDescription as i, require_jsx_runtime as l, DialogClose as n, DialogPortal as o, DialogContent as r, DialogTitle as s, Dialog as t, hookstate as u };
