/*
 * BUNKER — i18n. t(key, vars), card text, language switch saved to localStorage.
 */
(function (root) {
  "use strict";
  const S = root.BUNKER_STRINGS;
  const E = root.BUNKER_ENGINE;
  const KEY = "bunker-lang";

  let lang = (function () {
    try { const v = localStorage.getItem(KEY); if (v === "en" || v === "uz") return v; } catch (e) { /* */ }
    const nav = (navigator.language || "en").toLowerCase();
    return nav.startsWith("uz") ? "uz" : "en";
  })();

  // {n} is the value itself; {n|year|years} is the first word when n is 1 and the second for every other number
  function fill(str, vars) {
    if (!vars) return str;
    return String(str).replace(/\{(\w+)(?:\|([^{}|]*)\|([^{}|]*))?\}/g, (m, k, one, many) => (vars[k] === undefined || vars[k] === null ? m : one === undefined ? vars[k] : Number(vars[k]) === 1 ? one : many));
  }
  function t(key, vars) {
    const v = (S[lang] && S[lang][key] !== undefined) ? S[lang][key] : S.en[key];
    if (v === undefined) return key;
    if (Array.isArray(v)) return v;
    return fill(v, vars);
  }
  function setLang(l) {
    if (l !== "en" && l !== "uz") return;
    lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) { /* */ }
    document.documentElement.lang = l;
  }

  // Text for a card id in the current language.
  function card(cat, id, extra) {
    if (id == null) return "";
    const d = E.cardDef(cat, id);
    if (!d) return id;
    let txt = typeof d[lang] === "string" ? d[lang] : typeof d.en === "string" ? d.en : "";
    if (cat === "feature" && id === "beds") txt = fill(txt, { n: extra && extra.capacity != null ? extra.capacity : "?" });
    return txt;
  }
  function action(id) {
    const d = E.cardDef("action", id);
    if (!d) return { name: id, text: "" };
    return d[lang] || d.en;
  }
  /** An event's words with the people in them. */
  function event(id, vars) {
    const d = E.cardDef("event", id), w = d ? d[lang] || d.en : { title: id, text: "", rule: "" };
    return { title: w.title, text: fill(w.text, vars), rule: fill(w.rule, vars) };
  }
  function catastrophe(id) {
    const d = E.cardDef("catastrophe", id);
    return d ? (d[lang] || d.en) : { title: id, text: "" };
  }
  function bio(b) {
    if (!b) return "";
    return t("bioFormat", { sex: t(b.sex === "f" ? "female" : "male"), age: t("age", { n: b.age }) });
  }
  function value(cat, c, extra) {
    if (!c) return "";
    if (cat === "biology") return bio(c);
    return card(cat, c.id, extra);
  }
  function names(list) {
    if (!list.length) return "";
    if (list.length === 1) return list[0];
    return list.slice(0, -1).join(", ") + " " + t("and") + " " + list[list.length - 1];
  }

  root.BUNKER_I18N = { t, setLang, get lang() { return lang; }, card, action, event, catastrophe, bio, value, names, fill };
})(window);
