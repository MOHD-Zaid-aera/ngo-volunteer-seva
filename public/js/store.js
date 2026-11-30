// store.js — minimal client state + simple pub/sub view router.
window.App = window.App || {};

App.store = {
  view: "public-home",
  selectedTaskId: null,
  selectedVolunteerId: null,
  _subs: [],
  set(patch) {
    Object.assign(this, patch);
    this._subs.forEach((fn) => fn(this));
  },
  subscribe(fn) {
    this._subs.push(fn);
    return () => (this._subs = this._subs.filter((f) => f !== fn));
  },
  navigate(view) {
    this.set({ view });
  },
  selectTask(id) {
    this.set({ selectedTaskId: id, view: "allocation" });
  },
};
