import { n as __toESM, t as __commonJSMin } from "./rolldown-runtime.js";
import { n as require_react } from "./react-dom.js";
// node_modules/@hookstate/core/dist/index.es.js
var import_react = __toESM(require_react());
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
			let [value, setValue] = import_react.useState(initializer);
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
			useIsomorphicLayoutEffect(() => {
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
			let [value, setValue] = import_react.useState(initializer);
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
			useIsomorphicLayoutEffect(() => {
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
		let [value, setValue] = import_react.useState(initializer);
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
		useIsomorphicLayoutEffect(() => {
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
	if (!useEffectOrigin && import_react.useEffect) {
		useEffectOrigin = import_react.useEffect;
		import_react.default["useEffect"] = useEffectIntercept;
	}
	if (!useLayoutEffectOrigin && import_react.useLayoutEffect) {
		useLayoutEffectOrigin = import_react.useLayoutEffect;
		import_react.default["useLayoutEffect"] = useLayoutEffectIntercept;
	}
	if (!useInsertionEffectOrigin && import_react.useInsertionEffect) {
		useInsertionEffectOrigin = import_react.useInsertionEffect;
		import_react.default["useInsertionEffect"] = useInsertionEffectIntercept;
	}
	if (!useImperativeHandleOrigin && import_react.useImperativeHandle) {
		useImperativeHandleOrigin = import_react.useImperativeHandle;
		import_react.default["useImperativeHandle"] = useImperativeHandleIntercept;
	}
	if (!useMemoOrigin && import_react.useMemo) {
		useMemoOrigin = import_react.useMemo;
		import_react.default["useMemo"] = useMemoIntercept;
	}
	if (!useCallbackOrigin && import_react.useCallback) {
		useCallbackOrigin = import_react.useCallback;
		import_react.default["useCallback"] = useCallbackIntercept;
	}
	if (!memoOrigin && import_react.memo) {
		memoOrigin = import_react.memo;
		import_react.default["memo"] = memoIntercept;
	}
}
interceptReactHooks();
var useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffectOrigin : useEffectOrigin;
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
export { hookstate as n, useHookstate as r, require_jsx_runtime as t };
