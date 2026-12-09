/* GROW$X site runtime: renders the site's page templates with Preact (MIT).
   Supports {{path}} bindings, <sc-if>, <sc-for>, <dc-import>, and React-style events. */
(function () {
  'use strict';
  var P = window.preact, h = P.h, Fragment = P.Fragment;
  var REG = {};          // component name -> class
  var TPL = {};          // component name -> compiled template

  var BIND = /\{\{\s*([^}]*?)\s*\}\}/g;
  var ONE = /^\{\{\s*([^}]*?)\s*\}\}$/;

  function lookup(scope, path) {
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  function str(v) { return v == null || v === false ? '' : String(v); }

  // A value spec: literal string, a single binding (raw value), or a mixed string.
  function spec(raw) {
    if (raw == null) return function () { return raw; };
    var m = ONE.exec(raw);
    if (m) { var p = m[1]; return function (s) { return lookup(s, p); }; }
    if (raw.indexOf('{{') === -1) return function () { return raw; };
    var parts = [], last = 0, k;
    BIND.lastIndex = 0;
    while ((k = BIND.exec(raw))) { parts.push(raw.slice(last, k.index)); parts.push({ p: k[1] }); last = k.index + k[0].length; }
    parts.push(raw.slice(last));
    return function (s) { var out = ''; for (var i = 0; i < parts.length; i++) out += typeof parts[i] === 'string' ? parts[i] : str(lookup(s, parts[i].p)); return out; };
  }

  var EVT = { onclick: 'onClick', onchange: 'onChange', onkeydown: 'onKeyDown', oninput: 'onInput', onfocus: 'onFocus', onblur: 'onBlur', onsubmit: 'onSubmit', onkeyup: 'onKeyUp' };
  function textLike(tag, attrs) {
    if (tag === 'textarea') return true;
    if (tag !== 'input') return false;
    var t = (attrs.type || 'text').toLowerCase();
    return t !== 'checkbox' && t !== 'radio' && t !== 'file';
  }

  function compileChildren(nodes) {
    var out = [];
    for (var i = 0; i < nodes.length; i++) { var c = compile(nodes[i]); if (c) out.push(c); }
    return function (s) { var r = []; for (var j = 0; j < out.length; j++) r.push(out[j](s)); return r; };
  }

  function compile(node) {
    if (node.nodeType === 3) {
      var t = node.nodeValue;
      if (t.indexOf('{{') === -1) return function () { return t; };
      var f = spec(t);
      return function (s) { return str(f(s)); };
    }
    if (node.nodeType !== 1) return null;
    var tag = node.localName;
    var kids = compileChildren(node.childNodes);
    if (tag === 'sc-if') {
      var cond = spec(node.getAttribute('value'));
      return function (s) { return cond(s) ? h(Fragment, null, kids(s)) : null; };
    }
    if (tag === 'sc-for') {
      var list = spec(node.getAttribute('list')), as = node.getAttribute('as') || 'item';
      return function (s) {
        var arr = list(s) || [];
        return h(Fragment, null, Array.prototype.map.call(arr, function (it, idx) {
          var sc = Object.create(s); sc[as] = it; sc[as + 'Index'] = idx;
          return h(Fragment, { key: idx }, kids(sc));
        }));
      };
    }
    var attrs = {}, specs = [];
    for (var a = 0; a < node.attributes.length; a++) {
      var at = node.attributes[a], name = at.name;
      if (name.indexOf('hint-') === 0) continue;
      attrs[name] = at.value;
    }
    if (tag === 'dc-import') {
      var cname = attrs.name; delete attrs.name;
      Object.keys(attrs).forEach(function (n) { specs.push([n, spec(attrs[n])]); });
      return function (s) {
        var C = REG[cname]; if (!C) return null;
        var props = {}; for (var i = 0; i < specs.length; i++) props[specs[i][0]] = specs[i][1](s);
        return h(C, props);
      };
    }
    var isText = textLike(tag, attrs);
    Object.keys(attrs).forEach(function (n) {
      var key = n;
      if (EVT[n]) key = EVT[n];
      if (key === 'onChange' && isText) key = 'onInput';
      if (n === 'tabindex') key = 'tabIndex';
      if (n === 'readonly') key = 'readOnly';
      specs.push([key, spec(attrs[n])]);
    });
    return function (s) {
      var props = {};
      for (var i = 0; i < specs.length; i++) {
        var k = specs[i][0], v = specs[i][1](s);
        if ((k === 'checked' || k === 'disabled' || k === 'selected') && typeof v === 'string') v = v === 'true' || v === k;
        if (k === 'value' && v == null) v = '';
        props[k] = v;
      }
      return h(tag, props, kids(s));
    };
  }

  function DCLogic(props) { P.Component.call(this, props); }
  DCLogic.prototype = Object.create(P.Component.prototype);
  DCLogic.prototype.constructor = DCLogic;
  DCLogic.prototype.render = function () {
    var vals = this.renderVals ? this.renderVals() : {};
    var tpl = TPL[this.constructor.__dcName];
    return h(Fragment, null, tpl ? tpl(vals || {}) : null);
  };
  window.DCLogic = DCLogic;

  window.GXSite = {
    define: function (name, html, factory) {
      var t = document.createElement('template');
      t.innerHTML = html;
      TPL[name] = compileChildren(t.content.childNodes);
      var C = factory();
      C.__dcName = name;
      REG[name] = C;
    },
    mount: function (name, el) { P.render(h(REG[name], {}), el); }
  };
})();
