/* מנוע קטן שמציג את עיצובי הדוגמה כדף רגיל, בלי צורך בחשבון. */
(function () {
  'use strict';
  function get(ctx, path) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
    return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, ctx);
  }
  function interp(str, ctx) {
    var whole = str.match(/^\s*\{\{([^}]+)\}\}\s*$/);
    if (whole) return get(ctx, whole[1]);
    return str.replace(/\{\{([^}]+)\}\}/g, function (_, p) { var v = get(ctx, p); return v == null ? '' : v; });
  }
  function build(node, ctx, out) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(interp(node.nodeValue, ctx))); return; }
    if (node.nodeType !== 1) return;
    var tag = node.localName;
    if (tag === 'sc-for') {
      var list = interp(node.getAttribute('list') || '', ctx) || [];
      var as = node.getAttribute('as') || 'item';
      list.forEach(function (item, i) {
        var c = Object.create(ctx); c[as] = item; c.$index = i;
        node.childNodes.forEach(function (ch) { build(ch, c, out); });
      });
      return;
    }
    if (tag === 'sc-if') {
      if (interp(node.getAttribute('value') || '', ctx)) node.childNodes.forEach(function (ch) { build(ch, ctx, out); });
      return;
    }
    var el = document.createElementNS(node.namespaceURI, node.tagName.indexOf(':') > -1 ? node.tagName : (node.namespaceURI === 'http://www.w3.org/1999/xhtml' ? tag : node.tagName));
    el._h = {};
    Array.prototype.forEach.call(node.attributes, function (a) {
      var name = a.name;
      if (name.indexOf('hint-') === 0) return;
      if (/^on[a-z]+$/i.test(name)) {
        var fn = interp(a.value, ctx);
        if (typeof fn === 'function') el._h[name.slice(2).toLowerCase()] = fn;
        return;
      }
      var v = interp(a.value, ctx);
      if (v === false || v == null) return;
      el.setAttribute(name, v === true ? '' : String(v));
    });
    node.childNodes.forEach(function (ch) { build(ch, ctx, el); });
    out.appendChild(el);
  }
  function bind(el) {
    Object.keys(el._h || {}).forEach(function (ev) {
      if (el['_b' + ev]) return;
      el['_b' + ev] = true;
      el.addEventListener(ev, function (e) { var f = el._h[ev]; if (f) f(e); });
    });
  }
  function morph(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.parentNode.replaceChild(b, a); bindAll(b); return; }
    if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    Array.prototype.slice.call(a.attributes).forEach(function (at) { if (!b.hasAttribute(at.name)) a.removeAttribute(at.name); });
    Array.prototype.forEach.call(b.attributes, function (at) { if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); });
    if (a.tagName === 'INPUT' && a.type !== 'checkbox' && b.hasAttribute('value') && a.value !== b.getAttribute('value')) a.value = b.getAttribute('value');
    a._h = b._h; bind(a);
    var ac = Array.prototype.slice.call(a.childNodes), bc = Array.prototype.slice.call(b.childNodes);
    for (var i = 0; i < bc.length; i++) {
      if (i < ac.length) morph(ac[i], bc[i]); else { a.appendChild(bc[i]); bindAll(bc[i]); }
    }
    for (var j = bc.length; j < ac.length; j++) a.removeChild(ac[j]);
  }
  function bindAll(n) { if (n.nodeType !== 1) return; bind(n); Array.prototype.forEach.call(n.children || [], bindAll); }

  window.DCLogic = function DCLogic(props) { this.props = props || {}; this.state = null; };
  window.DCLogic.prototype.setState = function (p) {
    this.state = Object.assign({}, this.state || {}, typeof p === 'function' ? p(this.state) : p);
    this._render();
  };
  window.DCLogic.prototype.forceUpdate = function () { this._render(); };

  window.mountDC = function (Component, props) {
    var tpl = document.getElementById('dc-template');
    var root = document.getElementById('dc-root');
    var comp = new Component(props);
    comp._render = function () {
      var vals = comp.renderVals();
      var frag = document.createElement('div');
      tpl.content.childNodes.forEach(function (ch) { build(ch, vals, frag); });
      if (!root.firstChild) { while (frag.firstChild) { var n = frag.firstChild; root.appendChild(n); bindAll(n); } }
      else {
        var nb = Array.prototype.slice.call(frag.childNodes), na = Array.prototype.slice.call(root.childNodes);
        for (var i = 0; i < nb.length; i++) { if (i < na.length) morph(na[i], nb[i]); else { root.appendChild(nb[i]); bindAll(nb[i]); } }
        if (comp.componentDidUpdate) comp.componentDidUpdate();
      }
    };
    comp._render();
    if (comp.componentDidMount) comp.componentDidMount();
  };
})();
