// node_modules/marked/lib/marked.esm.js
function ne() {
	return {
		async: !1,
		breaks: !1,
		extensions: null,
		gfm: !0,
		hooks: null,
		pedantic: !1,
		renderer: null,
		silent: !1,
		tokenizer: null,
		walkTokens: null
	};
}
var E = ne();
function Se(a) {
	E = a;
}
var J = { exec: () => null };
function V(a) {
	let e = [];
	return (t) => {
		let n = Math.max(0, Math.min(3, t - 1)), r = e[n];
		return r || (r = a(n), e[n] = r), r;
	};
}
function g(a, e = "") {
	let t = typeof a == "string" ? a : a.source, n = {
		replace: (r, s) => {
			let i = typeof s == "string" ? s : s.source;
			return i = i.replace(O.caret, "$1"), t = t.replace(r, i), n;
		},
		getRegex: () => new RegExp(t, e)
	};
	return n;
}
var _e = ((a = "") => {
	try {
		return !!new RegExp("(?<=1)(?<!1)" + a);
	} catch {
		return !1;
	}
})();
var Ve = "^ *([^\\n ].*)\\n {0,3}((?:\\| *)?:?-+:? *(?:\\| *:?-+:? *)*(?:\\| *)?)";
var O = {
	codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
	listInterruptsParagraph: /^ {0,3}(?:[*+-]|0{0,8}1[.)])[ \t]+[^ \t\n]/,
	indentCodeCompensation: /^( {1,3})(?:`{3}|~{3})/,
	beginningSpace: /^[ \t]{1,3}/,
	endingHash: /#$/,
	startingSpaceChar: /^ /,
	endingSpaceChar: / $/,
	endingSpaceTabChar: /[ \t]$/,
	nonSpaceChar: /[^ ]/,
	newLineCharGlobal: /\n/g,
	tabCharGlobal: /\t/g,
	leadingSpaceTab: /^[ \t]+/,
	leadingSpaceTabGlobal: /^[ \t]+/gm,
	multipleSpaceGlobal: /\s+/g,
	multipleSpaceTabGlobal: /[ \t\r\n]+/g,
	blankLine: /^[ \t]*$/,
	doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
	textIndentedContinuation: /^(?:\n(?: {4}| {0,3}\t)[ \t]*[^ \t\n][^\n]*)+/,
	blockquoteStart: /^ {0,3}>/,
	blockquoteSetextReplace: /\n {0,3}((?:=+|-+)[ \t]*)(?=\n|$)/g,
	blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
	blockquoteMarkerWhitespace: /^( {0,3}>)(\t[ \t]*)/gm,
	blockquoteFenceOpen: /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/,
	blockquoteFenceClose: /^ {0,3}(`{3,}|~{3,})[ \t]*$/,
	blockquoteListItemStart: /^ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)/,
	nestedBlockMarker: /^ {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?: |$)|> ?)/,
	listSetextUnderline: /^ {0,3}(?:=+|-+)[ \t]*$/,
	setextContinuationIndent: /\n[ \t]+/g,
	listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
	listIsTask: /^\[[ xX]\][ \t]+\S/,
	listReplaceTask: /^\[[ xX]\][ \t]+/,
	listTaskCheckbox: /\[[ xX]\]/,
	anyLine: /\n.*\n/,
	hrefBrackets: /^<(.*)>$/,
	tableHeader: new RegExp(Ve + "(?:\\n|$)"),
	tableDelimiter: /[:|]/,
	tableContent: /[^ \t\r\n]/,
	tableAlignChars: /^\||\| *$/g,
	tableRowBlankLine: /\n[ \t]*$/,
	tableAlignRight: /^ *-+: *$/,
	tableAlignCenter: /^ *:-+: *$/,
	tableAlignLeft: /^ *:-+ *$/,
	startATag: /^<a /i,
	endATag: /^<\/a>/i,
	startPreScriptTag: /^<(pre|code|kbd|script)(\s|>)/i,
	endPreScriptTag: /^<\/(pre|code|kbd|script)(\s|>)/i,
	startAngleBracket: /^</,
	endAngleBracket: />$/,
	pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/,
	unicodeAlphaNumeric: /[\p{L}\p{N}]/u,
	numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/,
	numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,
	escapeTest: /[&<>"']/,
	escapeReplace: /[&<>"']/g,
	escapeTestNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/,
	escapeReplaceNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,
	caret: /(^|[^\[])\^/g,
	percentDecode: /%25/g,
	findPipe: /\|/g,
	splitPipe: / \|/,
	slashPipe: /\\\|/g,
	carriageReturn: /\r\n|\r/g,
	spaceLine: /^ +$/gm,
	notSpaceStart: /^\S*/,
	endingNewline: /\n$/,
	listItemRegex: (a) => new RegExp(`^( {0,3}${a})((?:[	 ][^\\n]*)?(?:\\n|$))`),
	nextBulletRegex: V((a) => new RegExp(`^ {0,${a}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`)),
	hrRegex: V((a) => new RegExp(`^ {0,${a}}((?:-[ 	]*){3,}|(?:_[ 	]*){3,}|(?:\\*[ 	]*){3,})(?:\\n+|$)`)),
	fencesBeginRegex: V((a) => new RegExp(`^ {0,${a}}(?:\`{3,}(?=[^\`\\n]*(?:\\n|$))|~~~)`)),
	headingBeginRegex: V((a) => new RegExp(`^ {0,${a}}#{1,6}(?:[ \\t\\n]|$)`)),
	pedanticHeadingBeginRegex: V((a) => new RegExp(`^ {0,${a}}#`)),
	htmlBeginRegex: V((a) => new RegExp(`^ {0,${a}}(?:</?(?:${$e})(?:[ \\t]+|\\n|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, "i")),
	blockquoteBeginRegex: V((a) => new RegExp(`^ {0,${a}}>`)),
	nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
	listTextInterrupt: /^(?:[><]|#{1,6}(?:[ \t]|$)|```|~~~|(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)|(?:=+|-+)[ \t]*$|(?:[-*_][ \t]*){3,}$)|\|/
};
var Tt = /^(?:[ \t]*(?:\n|$))+/;
var wt = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
var Pt = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?=`)\1`*|(?=~)\1~*)[ \t]*(?=\n|$)|$)/;
var ce = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
var yt = /^ {0,3}(#{1,6})(?=[ \t\n]|$)(.*)(?:\n+|$)/;
var he = / {0,3}#{1,6}(?:[ \t\n]|$)/;
var Ce = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
var $e = "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";
var de = g(" {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag", $e).getRegex();
var Je = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?![ \t]*\n|listInterrupt|fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
var Ye = (a, e = O.listInterruptsParagraph) => g(Je).replace("listInterrupt", e).replace(/bull/g, Ce).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, a).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/\|table/g, "").replace(/html/g, de).getRegex();
var Qe = Ye(he);
var Ue = g(Je).replace("listInterrupt", O.listInterruptsParagraph).replace(/bull/g, Ce).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, he).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/).replace(/html/g, de).getRegex();
var Le = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
var St = /^[^\n]+/;
var Ae = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
var _t = g(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<(?:\\.|[^\n<>\\])*>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label", Ae).replace("title", /(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))/).getRegex();
var It = g(/^(bull)([ \t][^\n]*?)?(?:\n|$)/).replace(/bull/g, Ce).getRegex();
var Ee = /<!--(?:-?>|[\s\S]*?(?:-->|$))/;
var Ct = g("^ {0,3}(?:<(script|pre|style|textarea)(?:[\\s>]|$)[\\s\\S]*?(?:</(?:script|pre|style|textarea)>[^\\n]*\\n*|$)|comment[^\\n]*(\\n+|$)|<(?=\\?)[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)|</?(tag)(?:[ \\t]+|\\n|/?>|$)[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*?[ \\t]*/?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|</[a-z][a-z0-9-]*[ \\t]*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$))", "i").replace("comment", Ee).replace("tag", $e).replace("attribute", /[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?/).getRegex();
var ze = (a, e = he) => g(Le).replace("hr", ce).replace("heading", e).replace("|lheading", "").replace("|table", "").replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", a).replace("html", de).getRegex();
var $t = ze(O.listInterruptsParagraph);
var Me = / {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|\n|$)/;
var Lt = ze(Me);
var Ke = / {0,3}> ?(?:(?!blank)(paragraph)|[^\n]*)(?:\n|$)/;
var et = (a) => g(/^(first)(?:next)*/).replace("first", g(Ke).replace("blank", /[ \t]*(?:\n|$)| {4}/).getRegex()).replace("next", g(Ke).replace("blank", /[ \t]*(?:\n|$)/).getRegex()).replace(/paragraph/g, a).getRegex();
var Be = {
	blockquote: et(Lt),
	code: wt,
	def: _t,
	fences: Pt,
	heading: yt,
	hr: ce,
	html: Ct,
	lheading: Qe,
	lheadingAfterDef: g(Qe).replace("(?: {4}| {0,3}\\t)|", "").getRegex(),
	list: It,
	newline: Tt,
	paragraph: $t,
	table: J,
	text: St
};
var Et = g(Ve + "(?:\\n((?:(?! *\\n|hr|heading|blockquote|code|fences|list|html).*(?:\\n|$))*)\\n*|$)").replace("hr", ce).replace("heading", he).replace("blockquote", " {0,3}>").replace("code", "(?: {4}| {0,3}	)[^\\n]").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", Me).replace("html", de).getRegex();
var zt = {
	...Be,
	lheading: Ue,
	lheadingAfterDef: g(Ue).replace("(?: {4}| {0,3}\\t)|", "").getRegex(),
	table: Et,
	paragraph: g(Le).replace("hr", ce).replace("heading", he).replace("|lheading", "").replace("table", O.tableHeader).replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", O.listInterruptsParagraph).replace("html", de).getRegex()
};
var tt = / {0,3}#{1,6}(?:\s|$)/;
var Mt = Ye(tt, /bull /);
var Bt = {
	...Be,
	blockquote: et(ze(Me, tt)),
	html: g(`^ *(?:comment(?: *\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1>(?: *\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?>(?: *\\n{2,}|\\s*$))`).replace("comment", Ee).replace(/tag/g, "(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(),
	def: /^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/,
	heading: /^(#{1,6})(.*)(?:\n+|$)/,
	fences: J,
	lheading: /^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/,
	paragraph: g(Le).replace("hr", ce).replace("heading", ` *#{1,6} *[^
]`).replace("|table", "").replace("blockquote", " {0,3}>").replace("|fences", "").replace("|list", "").replace("|html", "").replace("lheading", Mt).getRegex()
};
var Dt = /^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/;
var qt = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/;
var nt = /^( {2,}|\\)\n(?!\s*$)[ \t]*/;
var Ht = /^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/;
var W = /[\p{P}\p{S}]/u;
var re = /[\s\p{P}\p{S}]/u;
var se = /[^\s\p{P}\p{S}]/u;
var jt = g(/^((?![*_])punctSpace)/, "u").replace(/punctSpace/g, re).getRegex();
var Nt = /[\p{Pi}\p{Ps}"']/u;
var rt = /(?!~)[\p{P}\p{S}]/u;
var Zt = /(?!~)[\s\p{P}\p{S}]/u;
var vt = /(?:[^\s\p{P}\p{S}]|~)/u;
var Wt = g(/link|precode-code|html/, "g").replace("link", /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/).replace("precode-", _e ? "(?<!`)()" : "(^^|[^`])").replace("code", /(?<b>`+)[^`]+\k<b>(?!`)/).replace("html", /<(?! )(?:[^<>]*?>|(?=[^<>]*<))/).getRegex();
var st = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
var Ft = g(st, "u").replace(/punct/g, W).getRegex();
var Gt = g(st, "u").replace(/punct/g, rt).getRegex();
var Ut = g(/^(?:\*+(?:((?!\*)(?!openQuote)punct)|([^\s*]))?)|^_+(?:((?!_)(?!openQuote)punct)|([^\s_]))?/, "u").replace(/openQuote/g, Nt).replace(/punct/g, W).getRegex();
var it = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)";
var Kt = g(it, "gu").replace(/notPunctSpace/g, se).replace(/punctSpace/g, re).replace(/punct/g, W).getRegex();
var Xt = g(it, "gu").replace(/\(\?=\[\\s\]\|\$\)/g, "(?=~*(?:[\\s]|$))").replace(/\(\?=punctSpace\|\$\)/g, "(?=~*(?:punctSpace|$))").replace(/\(\?=notPunctSpace\)/g, `(?=~*${se.source})`).replace(/\(\?=punct\)/g, "(?=~*punct)").replace(/notPunctSpace/g, vt).replace(/punctSpace/g, Zt).replace(/punct/g, rt).getRegex();
var Jt = g("^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)[\\s](\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|(?:(?!\\*)punct|notPunctSpace)(\\*+)(?!\\*)(?=notPunctSpace)", "gu").replace(/notPunctSpace/g, se).replace(/punctSpace/g, re).replace(/punct/g, W).getRegex();
var Yt = g("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)", "gu").replace(/notPunctSpace/g, se).replace(/punctSpace/g, re).replace(/punct/g, W).getRegex();
var tn = g("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)[\\s](_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)|(?:(?!_)punct|notPunctSpace)(_+)(?!_)(?=notPunctSpace)", "gu").replace(/notPunctSpace/g, se).replace(/punctSpace/g, re).replace(/punct/g, W).getRegex();
var nn = g(/^~~?(?:((?!~)punct)|[^\s~])/, "u").replace(/punct/g, W).getRegex();
var sn = g("^[^~]+(?=[^~])|(?!~)punct(~~?)(?=[\\s]|$)|notPunctSpace(~~?)(?!~)(?=punctSpace|$)|(?!~)punctSpace(~~?)(?=notPunctSpace)|[\\s](~~?)(?!~)(?=punct)|(?!~)punct(~~?)(?!~)(?=punct)|notPunctSpace(~~?)(?=notPunctSpace)", "gu").replace(/notPunctSpace/g, se).replace(/punctSpace/g, re).replace(/punct/g, W).getRegex();
var on = /\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/g;
var an = g(/(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|`+|\\(punct)/, "gu").replace(/punct/g, W).getRegex();
var ln = g(/^<(scheme:[^ \x00-\x1f<>]*|email)>/).replace("scheme", /[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email", /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex();
var un = g(Ee).replace("(?:-->|$)", "-->").getRegex();
var pn = g("^comment|^</[a-zA-Z][a-zA-Z0-9-]*\\s*>|^<[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment", un).replace("attribute", /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex();
var ot = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
var ke = g(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\])|[^\[\]\\`])*?/).replace("brackets", ot).getRegex();
var xe = /\\[^ \t\n\x00-\x1f]|\\(?=[ \t\n])|[^ \t\n\x00-\x1f\\()]/;
var cn = g(/\((?:char)*\)/).replace("char", xe).getRegex();
var hn = g(/\((?:char|p1)*\)/).replace("char", xe).replace("p1", cn).getRegex();
var dn = g(/\((?:char|p2)*\)/).replace("char", xe).replace("p2", hn).getRegex();
var gn = g(/(?!<)(?:char|p3)+/).replace("char", xe).replace("p3", dn).getRegex();
var fn = g(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/).replace("label", ke).replace("href", g(/<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))/).replace("bareHref", gn).getRegex()).replace("title", /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)/).getRegex();
var kn = g(/^!?\[(label)\]\[(ref)\]/).replace("label", ke).replace("ref", Ae).getRegex();
var xn = g(/^!?\[(ref)\](?:\[\])?/).replace("ref", Ae).getRegex();
var Xe = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/;
var mn = g(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/).replace("brackets", ot).getRegex();
var bn = g("reflink|nolink(?!\\()", "g").replace("reflink", g(/^!?\[(label)\]\[(ref)\]/).replace("label", mn).replace("ref", Xe).getRegex()).replace("nolink", g(/^!?\[(ref)\](?:\[\])?/).replace("ref", Xe).getRegex()).getRegex();
var De = /[hH][tT][tT][pP][sS]?|[fF][tT][pP]/;
var at = /[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/;
var lt = g(/[A-Za-z0-9._+-]+@domain/).replace("domain", at).getRegex();
var Rn = g(/(?:mailto:email|xmpp:email(?:\/[A-Za-z0-9@.]+)?)/).replace(/email/g, lt).getRegex();
var qe = {
	_backpedal: J,
	anyPunctuation: on,
	anyPunctuationOutsideCode: an,
	autolink: ln,
	blockSkip: Wt,
	br: nt,
	code: qt,
	del: J,
	delLDelim: J,
	delRDelim: J,
	emStrongLDelim: Ft,
	emStrongRDelimAst: Kt,
	emStrongRDelimUnd: Yt,
	escape: Dt,
	link: fn,
	nolink: xn,
	punctuation: jt,
	reflink: kn,
	reflinkSearch: bn,
	tag: pn,
	text: Ht,
	url: J
};
var On = {
	...qe,
	emStrongLDelim: Ut,
	emStrongRDelimAst: Jt,
	emStrongRDelimUnd: tn,
	link: g(/^!?\[(label)\]\((.*?)\)/).replace("label", ke).getRegex(),
	reflink: g(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label", ke).getRegex()
};
function ut(a) {
	return g(/^(?:emailHead[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|emailAhead[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocolStart(?:protocol):\/\/|wwwStart|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)emailTail)))/).replace("emailHead", a ? /[A-Za-z0-9.+-]+(?=@)|/ : "").replace("emailAhead", a ? /(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|/ : "").replace("emailTail", a ? /|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)/ : "").replace("protocolStart", _e ? "(?<![a-zA-Z])" : "").replace("protocol", De).replace(/emailProtocol/g, /(?:mailto|xmpp):/).replace("wwwStart", _e ? "(?<![^\\s*_~(])www\\." : "www\\.").getRegex();
}
function pt(a) {
	return g(a).replace("\\b_", "\\b_| {2,}\\n").replace(/\{2,\}/g, "*").getRegex();
}
var pe = {
	...qe,
	emStrongRDelimAst: Xt,
	emStrongLDelim: Gt,
	delLDelim: nn,
	delRDelim: sn,
	url: g(/^emailProtocol|^((?:protocol):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/).replace("emailProtocol", Rn).replace("protocol", De).replace("email", g(lt).replace("@", "(@)").getRegex()).getRegex(),
	_backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,
	del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/,
	text: ut(!0)
};
var ct = {
	...pe,
	br: g(nt).replace("{2,}", "*").getRegex(),
	text: pt(pe.text)
};
var Ie = {
	bare: g(/(^|[^A-Za-z0-9._+-])[A-Za-z0-9._+-]+(?=@domain)/, "g").replace("domain", at).getRegex(),
	urlStart: g(/^(?:(?:protocol):\/\/|www\.[a-zA-Z0-9-]|(?:mailto|xmpp):)/).replace("protocol", De).getRegex(),
	text: ut(!1)
};
var Tn = {
	...Ie,
	text: pt(Ie.text)
};
function ht(a) {
	if (a.url === pe.url) {
		if (a.text === pe.text) return Ie;
		if (a.text === ct.text) return Tn;
	}
}
var ge = {
	normal: Be,
	gfm: zt,
	pedantic: Bt
};
var ie = {
	normal: qe,
	gfm: pe,
	breaks: ct,
	pedantic: On
};
var wn = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
};
var dt = (a) => wn[a];
function S(a, e) {
	if (e) {
		if (O.escapeTest.test(a)) return a.replace(O.escapeReplace, dt);
	} else if (O.escapeTestNoEncode.test(a)) return a.replace(O.escapeReplaceNoEncode, dt);
	return a;
}
function ft(a) {
	return O.numericCharacterReference.test(a) ? a.replace(O.numericCharacterReferenceOrAmpersand, (e, t, n) => {
		if (t === void 0 && n === void 0) return "&amp;";
		let r = t === void 0 ? Number.parseInt(n, 16) : Number.parseInt(t, 10);
		return r === 0 || r > 1114111 || r >= 55296 && r <= 57343 ? "�" : r === 38 ? "&amp;" : String.fromCodePoint(r);
	}) : a;
}
function He(a) {
	try {
		a = encodeURI(a).replace(O.percentDecode, "%");
	} catch {
		return null;
	}
	return a;
}
function me(a, e) {
	let n = a.replace(O.findPipe, (r, s, i) => {
		let o = !1, l = s;
		for (; --l >= 0 && i[l] === "\\";) o = !o;
		return o ? "|" : " |";
	}).split(O.splitPipe);
	if (O.tableContent.test(n[0]) || n.shift(), n.length > 0 && !O.tableContent.test(n[n.length - 1]) && n.pop(), e) if (n.length > e) n.splice(e);
	else for (; n.length < e;) n.push("");
	for (let r = 0; r < n.length; r++) {
		let s = n[r], i = s.search(O.tableContent);
		if (i === -1) {
			n[r] = "";
			continue;
		}
		let o = s.length;
		for (; !O.tableContent.test(s[o - 1]);) o--;
		n[r] = s.slice(i, o).replace(O.slashPipe, "|");
	}
	return n;
}
function H(a, e, t) {
	let n = a.length;
	if (n === 0) return "";
	let r = 0;
	for (; r < n;) {
		let s = a.charAt(n - r - 1);
		if (s === e && !t) r++;
		else if (s !== e && t) r++;
		else break;
	}
	return a.slice(0, n - r);
}
function be(a) {
	let e = a.length;
	for (; e > 0;) {
		let t = a.charCodeAt(e - 1);
		if (t !== 32 && t !== 9 && t !== 10) break;
		e--;
	}
	return a.slice(0, e);
}
function je(a) {
	let e = a.split(`
`), t = e.length - 1;
	for (; t >= 0 && O.blankLine.test(e[t]);) t--;
	return e.length - t <= 2 ? a : e.slice(0, t + 1).join(`
`);
}
function ae(a, e = !1) {
	let t = e ? O.multipleSpaceGlobal : O.multipleSpaceTabGlobal;
	return a.trim().replace(t, " ").toLowerCase().toUpperCase().toLowerCase();
}
function Ne(a, e) {
	if (a.indexOf(e[0]) === -1 && a.indexOf(e[1]) === -1) return -1;
	let t = 0;
	for (let n = 0; n < a.length; n++) if (a[n] === "\\") n++;
	else if (a[n] === e[0]) t++;
	else if (a[n] === e[1] && (t--, t < 0)) return n;
	return t > 0 ? -2 : -1;
}
var oe = /* @__PURE__ */ new WeakMap();
function Ze(a) {
	let e = {
		"*": -1,
		_: -1
	}, t = -1, n = a.length;
	for (let r = 0; r < n; r++) {
		let s = a[r];
		if (s !== "*" && s !== "_" && s !== "~") continue;
		let i = r === 0 ? `
` : a[r - 1], o = r + 1;
		for (; o < n && a[o] === s;) o++;
		i !== " " && i !== "	" && i !== `
` && i !== "\r" && i !== "\f" && (s === "~" ? t = r : e[s] = r), r = o - 1;
	}
	return {
		maskedSrc: a,
		lastPossibleEmStrongCloserIndex: e,
		lastPossibleDelCloserIndex: t
	};
}
function kt(a, e) {
	let t = Ze(e), n = oe.get(a);
	n ? n.push(t) : oe.set(a, [t]);
}
function xt(a) {
	let e = oe.get(a);
	e && (e.pop(), e.length === 0 && oe.delete(a));
}
function Re(a, e, t) {
	let n = oe.get(a)?.at(-1);
	return n && n.maskedSrc === e ? n.lastPossibleEmStrongCloserIndex[t] : Ze(e).lastPossibleEmStrongCloserIndex[t];
}
function Oe(a, e) {
	let t = oe.get(a)?.at(-1);
	return t && t.maskedSrc === e ? t.lastPossibleDelCloserIndex : Ze(e).lastPossibleDelCloserIndex;
}
function Y(a, e = 0) {
	let t = e, n = "";
	for (let r of a) if (r === "	") {
		let s = 4 - t % 4;
		n += " ".repeat(s), t += s;
	} else n += r, t++;
	return n;
}
function mt(a) {
	let e, t = !1;
	return a.map((n) => {
		if (t) return n;
		let { depth: r, expanded: s, keptIndent: i, content: o } = Pn(n, e?.depth ?? 1 / 0);
		if (e?.depth !== r && (e = void 0), e) {
			let c = O.blockquoteFenceClose.exec(o)?.[1];
			return !c || c[0] !== e.marker[0] || c.length < e.marker.length ? i : (e = void 0, s);
		}
		if (t = O.blockquoteListItemStart.test(o), t) return n;
		let l = O.blockquoteFenceOpen.exec(o)?.[1];
		return l && (e = {
			marker: l,
			depth: r
		}), s;
	}).join(`
`);
}
function Pn(a, e) {
	let t = 0, n = 0, r = 0, s = 0, i = "";
	for (; r < e;) {
		let p = t, u = n;
		for (; a[p] === " " || a[p] === "	";) u += gt(a[p], u), p++;
		if (a[p] !== ">" || u - s > 3) break;
		i += " ".repeat(u - n) + ">", r++, t = p + 1, n = u + 1, s = a[t] === " " || a[t] === "	" ? n + 1 : n;
	}
	if (r === 0) return {
		depth: r,
		expanded: a,
		keptIndent: a,
		content: a
	};
	let o = "", l = "";
	for (; (a[t] === " " || a[t] === "	") && n < s + 4;) {
		let p = gt(a[t], n);
		o += " ".repeat(p), l += n < s && p > 1 ? " ".repeat(p) : a[t], n += p, t++;
	}
	let c = a.slice(t);
	return {
		depth: r,
		expanded: i + o + c,
		keptIndent: i + l + c,
		content: " ".repeat(Math.max(0, n - s)) + c
	};
}
function gt(a, e) {
	return a === "	" ? 4 - e % 4 : 1;
}
function yn(a, e) {
	let t = "";
	for (let n = 0; n < a.length; n++) {
		if (a[n] === "`") {
			let r = e.inline.code.exec(a.slice(n));
			if (r) {
				t += r[0], n += r[0].length - 1;
				continue;
			}
		}
		if (a[n] === "\\" && (a[n + 1] === "[" || a[n + 1] === "]")) {
			t += a[n + 1], n++;
			continue;
		}
		t += a[n];
	}
	return t;
}
function bt(a, e, t, n, r) {
	let s = e.href, i = e.title || null, o = yn(a[1], r), l = a[0].charAt(0) === "!", c = n.state.inLink, p = n.state.linkEmitted, u = n.state.inRawBlock;
	n.state.inLink = !0, n.state.linkEmitted = !1;
	let x = n.inlineTokens(a[1]), b = n.state.linkEmitted;
	if (n.state.linkEmitted = p, n.state.inLink = c, !l) {
		if (b) {
			n.state.inRawBlock = u;
			return;
		}
		n.state.linkEmitted = !0;
	}
	return {
		type: l ? "image" : "link",
		raw: t,
		href: s,
		title: i,
		text: o,
		tokens: x
	};
}
function Sn(a, e, t, n) {
	let r = t.other.indentCodeCompensation.exec(a);
	if (r === null) return e;
	let s = r[1].length;
	return e.split(`
`).map((i) => {
		let o = t.other.beginningSpace.exec(i);
		if (o === null) return i;
		let [l] = o, c = l.indexOf("	");
		if (c !== -1 && c < s) {
			if (n) return " ".repeat(4 - s) + i.slice(c + 1);
			if (a[s] === "~") return i;
		}
		return i.slice(Math.min(l.length, s));
	}).join(`
`);
}
function _n(a, e, t) {
	if (a === "?") return a;
	if (a) {
		let r = t.other.blockquoteFenceClose.exec(e);
		return r && r[1][0] === a[0] && r[1].length >= a.length ? "" : a;
	}
	let n = 0;
	for (; n < 3 && e[n] === " ";) n++;
	return e[n] === "<" || t.other.blockquoteStart.test(e) || t.other.blockquoteListItemStart.test(e) ? "?" : e[n] !== "`" && e[n] !== "~" ? "" : t.other.blockquoteFenceOpen.exec(e)?.[1] ?? "";
}
function Rt(a, e, t) {
	let n = a, r;
	for (; !e.test(n) && (r = t.other.nestedBlockMarker.exec(n));) n = n.slice(r[0].length);
	return n;
}
function Ot(a, e, t, n) {
	if (!e.includes("<")) return !1;
	for (let r = 0; r < e.length; r++) {
		if (e[r] === "\\") {
			r++;
			continue;
		}
		if (e[r] === "`") {
			let o = n.inline.code.exec(e.slice(r));
			if (o) {
				r += o[0].length - 1;
				continue;
			}
		}
		if (e[r] !== "<") continue;
		let s = a.slice(t + r), i = n.inline.tag.exec(s) || n.inline.autolink.exec(s);
		if (i) {
			if (i[0].length > e.length - r) return !0;
			r += i[0].length - 1;
		}
	}
	return !1;
}
var L = class {
	options;
	rules;
	lexer;
	constructor(e) {
		this.options = e || E;
	}
	space(e) {
		let t = this.rules.block.newline.exec(e);
		if (t && t[0].length > 0) return {
			type: "space",
			raw: t[0]
		};
	}
	code(e) {
		if (!this.options.pedantic && this.lexer?.state.lastToken?.type === "def") return;
		let t = this.rules.block.code.exec(e);
		if (t) {
			let n = this.options.pedantic ? t[0] : je(t[0]);
			return {
				type: "code",
				raw: n,
				codeBlockStyle: "indented",
				text: n.replace(this.rules.other.codeRemoveIndent, "")
			};
		}
	}
	fences(e) {
		let t = this.rules.block.fences.exec(e);
		if (t) {
			let n = t[0], r = Sn(n, t[3] || "", this.rules, this.lexer.state.top && !this.lexer.state.inBlockquote);
			t[3] !== void 0 && (r === "" || r.endsWith(`
`)) && (r += `
`);
			let s = t[2];
			if (s) {
				let i = 0, o = s.length;
				for (; i < o && (s[i] === " " || s[i] === "	");) i++;
				for (; o > i && (s[o - 1] === " " || s[o - 1] === "	");) o--;
				s = s.slice(i, o).replace(this.rules.inline.anyPunctuation, "$1");
			}
			return {
				type: "code",
				raw: n,
				lang: s,
				text: r
			};
		}
	}
	heading(e) {
		let t = this.rules.block.heading.exec(e);
		if (t) {
			let n = t[2].trim();
			if (this.rules.other.endingHash.test(n)) {
				let r = H(n, "#");
				(this.options.pedantic || !r || this.rules.other.endingSpaceTabChar.test(r)) && (n = r.trim());
			}
			return {
				type: "heading",
				raw: H(t[0], `
`),
				depth: t[1].length,
				text: n,
				tokens: this.lexer.inline(n)
			};
		}
	}
	hr(e) {
		let t = this.rules.block.hr.exec(e);
		if (t) return {
			type: "hr",
			raw: H(t[0], `
`)
		};
	}
	blockquote(e) {
		let t = this.rules.block.blockquote.exec(e);
		if (t) {
			let n = H(t[0], `
`).split(`
`), r = "", s = "", i = [];
			for (; n.length > 0;) {
				let o = !1, l = [], c = 0;
				for (; c < n.length; c++) if (this.rules.other.blockquoteStart.test(n[c])) l.push(n[c]), o = !0;
				else if (!o) l.push(n[c]);
				else break;
				n = n.slice(c);
				let p = l.join(`
`), x = (this.lexer.state.top && !this.lexer.state.inBlockquote && p.includes("	") ? mt(l) : p).replace(this.rules.other.blockquoteMarkerWhitespace, (m, w, T) => T.startsWith(" ") ? w + " " + T.slice(1) : w + Y(T, w.length)).replace(this.rules.other.blockquoteSetextReplace, `
    $1`).replace(this.rules.other.blockquoteSetextReplace2, "");
				r = r ? `${r}
${p}` : p, s = s ? `${s}
${x}` : x;
				let b = this.lexer.state.top, f = this.lexer.state.inBlockquote, k = this.lexer.state.lastToken;
				if (this.lexer.state.top = !0, this.lexer.state.inBlockquote = !0, this.lexer.blockTokens(x, i, !0), this.lexer.state.top = b, this.lexer.state.inBlockquote = f, n.length === 0) break;
				let h = i.length - 1;
				for (; !this.options.pedantic && h >= 0 && i[h].type === "space";) h--;
				let R = i[h], d = i.slice(h + 1).map((m) => m.raw).join("");
				if (R?.type === "code" || R?.type === "heading" || R?.type === "hr" || R?.type === "html" || R?.type === "table") break;
				if (R?.type === "blockquote") {
					let m = R, w = n.join(`
`), T = m.raw + d + `
` + w.replace(this.rules.other.blockquoteSetextReplace2, "");
					this.lexer.state.inBlockquote = !0, this.lexer.state.lastToken = i[h - 1];
					let z = this.blockquote(T);
					this.lexer.state.inBlockquote = f, this.lexer.state.lastToken = k, i.splice(h, i.length - h, z);
					let M = T.slice(z.raw.length), A = M.startsWith(`
`) ? M.slice(1) : M, $ = A ? A.split(`
`).length : 0, q = $ ? n.slice(0, -$) : n;
					if (q.length > 0 && (r = `${r}
${q.join(`
`)}`), s = s.substring(0, s.length - d.length - m.text.length) + z.text, n = n.slice(q.length), n.length > 0 && this.rules.other.blockquoteStart.test(n[0])) continue;
					break;
				} else if (R?.type === "list") {
					let m = R, w = ($) => ($.includes("	") ? $.replace(this.rules.other.blockquoteMarkerWhitespace, (le, G, C) => C.startsWith(" ") ? G + " " + C.slice(1) : G + Y(C, G.length)) : $).replace(this.rules.other.blockquoteSetextReplace2, ""), T = m.raw + d + `
` + w(n.join(`
`));
					this.lexer.state.inBlockquote = !0, this.lexer.state.lastToken = i[h - 1];
					let z = this.list(T);
					this.lexer.state.top = b, this.lexer.state.inBlockquote = f, this.lexer.state.lastToken = k, i.splice(h, i.length - h, z);
					let M = m.raw.length + d.length, A = z.raw.length > M ? T.slice(M + 1, z.raw.length).split(`
`).length : 0;
					if (A > 0) {
						let $ = n.slice(0, A).join(`
`);
						r = `${r}
${$}`, s = `${s}
${w($)}`;
					}
					if (n = n.slice(A), n.length > 0 && !this.rules.other.blockquoteStart.test(n[0])) break;
					continue;
				}
			}
			return {
				type: "blockquote",
				raw: r,
				tokens: i,
				text: s
			};
		}
	}
	list(e) {
		let t = this.rules.block.list.exec(e);
		if (t) {
			if (!this.options.pedantic && this.lexer.state.lastToken?.type === "text" && !this.rules.other.listInterruptsParagraph.test(e)) return;
			let n = e, r = () => n.length - e.length, s = t[1].trim(), i = s.length > 1, o = {
				type: "list",
				raw: "",
				ordered: i,
				start: i ? +s.slice(0, -1) : "",
				loose: !1,
				items: []
			};
			s = i ? `\\d{1,9}\\${s.slice(-1)}` : `\\${s}`, this.options.pedantic && (s = i ? s : "[*+-]");
			let l = this.rules.other.listItemRegex(s), c = !1;
			for (; e;) {
				let b = !1, f = "";
				if (!(t = l.exec(e)) || this.rules.block.hr.test(e)) break;
				let k = r();
				e = e.substring(t[0].length);
				let h = t[2].split(`
`, 1)[0], R = t[1].length, d = this.options.pedantic ? Y(h, R) : h.replace(this.rules.other.leadingSpaceTab, (M) => Y(M, R)), m = e.split(`
`, 1)[0], w = this.rules.other.blankLine.test(d), T = 0;
				if (this.options.pedantic ? (T = 2, f = d.replace(this.rules.other.leadingSpaceTab, "")) : w ? T = R + 1 : (T = d.search(this.rules.other.nonSpaceChar), T = T > 4 ? 1 : T, f = d.slice(T), d = f, T += R), w && this.rules.other.blankLine.test(m)) {
					do
						e = e.substring(m.length + 1), m = e.split(`
`, 1)[0];
					while (e && this.rules.other.blankLine.test(m));
					b = !0;
				}
				if (!b) {
					let M = this.rules.other.nextBulletRegex(T), A = this.rules.other.hrRegex(T), $ = this.rules.other.fencesBeginRegex(T), q = this.options.pedantic ? this.rules.other.pedanticHeadingBeginRegex(T) : this.rules.other.headingBeginRegex(T), le = this.rules.other.htmlBeginRegex(T), G = this.rules.other.blockquoteBeginRegex(T), C = !1, D = this.options.pedantic ? -2 : -1, Q = 0, U = 0, K = "", Te = 0;
					for (; e;) {
						let Fe = e.split(`
`, 1)[0], N;
						if (m = Fe, this.options.pedantic ? (m = m.replace(this.rules.other.listReplaceNesting, "  "), N = m) : N = m.replace(this.rules.other.leadingSpaceTab, (Z) => Y(Z)), $.test(m) || q.test(m) || le.test(m) || G.test(m) || M.test(m) || A.test(m)) break;
						if (N.search(this.rules.other.nonSpaceChar) >= T || this.rules.other.blankLine.test(m)) f += `
` + N.slice(T), C = !1;
						else {
							if (w) break;
							if (!this.options.pedantic && !C && K !== "?") {
								for (let y of f.slice(Te).split(`
`)) K = _n(K, y, this.rules);
								if (Te = f.length + 1, K && K !== "?") break;
							}
							if (D > -2 && U <= f.length) {
								for (let y of f.slice(U).split(`
`)) {
									let te = y.search(this.rules.other.nonSpaceChar);
									if (D >= 0 && te >= 0 && (te >= D + 4 || !this.rules.other.listTextInterrupt.test(y.slice(te)))) continue;
									D = -1;
									let v = y.includes("	") ? y : Rt(y, A, this.rules), ue = v.search(this.rules.other.nonSpaceChar);
									if (ue < 0 || ue > 3) continue;
									let ye = v.slice(ue);
									if (!this.rules.other.listTextInterrupt.test(ye)) D = y.length - ye.length, Q = v === y ? D + 4 : 0;
									else if ("`~<".includes(ye[0])) {
										D = -2;
										break;
									}
								}
								U = f.length + 1;
							}
							let Z = d;
							if (!this.options.pedantic && !f.includes(`
`) && !d.includes("	") && (Z = Rt(d, A, this.rules), this.rules.other.blankLine.test(Z))) break;
							let we = !C && Z.replace(this.rules.other.tabCharGlobal, "    ").search(this.rules.other.nonSpaceChar) >= 4;
							if (!C) {
								if (we && D < 0 || $.test(Z) || q.test(Z) || le.test(Z) || A.test(Z)) break;
								if (!this.options.pedantic) {
									let y = d.replace(this.rules.other.nestedContainerMarkers, "");
									if (this.rules.block.fences.test(y) || this.rules.block.heading.test(y) || this.rules.block.hr.test(y)) break;
								}
							}
							let Ge = !this.options.pedantic && this.rules.other.listSetextUnderline.test(m) && (we || C || !m.includes("	") && this.rules.block.lheading.test(`${d}
${m}`)) ? " ".repeat(we ? Q : D >= 0 && !Q ? 0 : 4) + m.trimStart() : m, Pe = !this.options.pedantic && !C && N.startsWith("    ") ? this.rules.block.list.exec(d) : null;
							if (Pe?.[2]) {
								let y = Pe[1].length, te = Pe[2].replace(this.rules.other.leadingSpaceTab, (ue) => Y(ue, y)), v = te.search(this.rules.other.nonSpaceChar);
								v > 0 && v <= 4 && !this.rules.other.nestedBlockMarker.test(te.slice(v)) && N.search(this.rules.other.nonSpaceChar) >= y + v && this.rules.other.listInterruptsParagraph.test(N.slice(y + v)) && (Ge = `    ${N}`);
							}
							f += `
` + Ge, U = f.length + 1, Te = U, C = !0;
						}
						w = this.rules.other.blankLine.test(m), e = e.substring(Fe.length + 1), d = N.slice(T);
					}
				}
				let z = n.slice(k, r());
				o.loose || (c ? o.loose = !0 : this.rules.other.doubleBlankLine.test(z) && (c = !0)), o.items.push({
					type: "list_item",
					raw: z,
					task: !!this.options.gfm && this.rules.other.listIsTask.test(f),
					loose: !1,
					text: f,
					tokens: []
				});
			}
			let p = o.items.at(-1);
			if (p) p.raw = be(p.raw), p.text = be(p.text);
			else return;
			o.raw = be(n.slice(0, r()));
			let u = [], x = this.lexer.state.top;
			for (let b of o.items) if (this.lexer.state.top = !1, u.push(this.lexer.inlineQueue.length), b.tokens = this.lexer.blockTokens(b.text, []), !o.loose) {
				let f = b.tokens.filter((h) => h.type === "space");
				o.loose = f.length > 0 && f.some((h) => this.rules.other.anyLine.test(h.raw));
			}
			this.lexer.state.top = x;
			for (let b = 0; b < o.items.length; b++) {
				let f = o.items[b], k = f.tokens[0];
				if (f.task && (k?.type === "text" || k?.type === "paragraph")) {
					f.text = f.text.replace(this.rules.other.listReplaceTask, ""), k.raw = k.raw.replace(this.rules.other.listReplaceTask, ""), k.text = k.text.replace(this.rules.other.listReplaceTask, "");
					let h = this.lexer.inlineQueue;
					for (let d = u[b]; d < h.length; d++) if (h[d].tokens === k.tokens) {
						h[d].src = h[d].src.replace(this.rules.other.listReplaceTask, "");
						break;
					}
					let R = this.rules.other.listTaskCheckbox.exec(f.raw);
					if (R) {
						let d = {
							type: "checkbox",
							raw: R[0] + " ",
							checked: R[0] !== "[ ]"
						};
						f.checked = d.checked, o.loose ? k.tokens ? (k.raw = d.raw + k.raw, k.text = d.raw + k.text, k.tokens.unshift(d)) : f.tokens.unshift({
							type: "paragraph",
							raw: d.raw,
							text: d.raw,
							tokens: [d]
						}) : f.tokens.unshift(d);
					}
				} else f.task && (f.task = !1);
			}
			if (o.loose) for (let b of o.items) {
				b.loose = !0;
				for (let f of b.tokens) f.type === "text" && (f.type = "paragraph");
			}
			return o;
		}
	}
	html(e) {
		let t = this.rules.block.html.exec(e);
		if (t) {
			let n = this.lexer.state.lastToken?.type;
			if (!this.options.pedantic && (n === "paragraph" || n === "text") && !this.rules.other.htmlBeginRegex(4).test(e)) return;
			let r = je(t[0]);
			return {
				type: "html",
				block: !0,
				raw: r,
				pre: t[1] === "pre" || t[1] === "script" || t[1] === "style",
				text: r
			};
		}
	}
	def(e) {
		let t = this.rules.block.def.exec(e);
		if (t) {
			if (!this.rules.other.startAngleBracket.test(t[2]) && Ne(t[2], "()") !== -1) return;
			let n = ae(t[1], this.options.pedantic), r = t[2] ? t[2].replace(this.rules.other.hrefBrackets, "$1").replace(this.rules.inline.anyPunctuation, "$1") : "", s = t[3] ? t[3].substring(1, t[3].length - 1).replace(this.rules.inline.anyPunctuation, "$1") : t[3];
			return {
				type: "def",
				tag: n,
				raw: H(t[0], `
`),
				href: r,
				title: s
			};
		}
	}
	table(e) {
		let t, n;
		if (this.options.gfm && !this.options.pedantic) {
			let o = this.rules.other.tableHeader.exec(e);
			if (!o || !this.rules.other.tableDelimiter.test(o[2]) || (t = me(o[1]), n = o[2].replace(this.rules.other.tableAlignChars, "").split("|"), t.length !== n.length)) return;
		}
		let r = this.rules.block.table.exec(e);
		if (!r || !this.rules.other.tableDelimiter.test(r[2])) return;
		t ??= me(r[1]), n ??= r[2].replace(this.rules.other.tableAlignChars, "").split("|");
		let s = this.rules.other.tableContent.test(r[3] ?? "") ? r[3].replace(this.rules.other.tableRowBlankLine, "").split(`
`) : [], i = {
			type: "table",
			raw: H(r[0], `
`),
			header: [],
			align: [],
			rows: []
		};
		if (t.length === n.length) {
			for (let o of n) this.rules.other.tableAlignRight.test(o) ? i.align.push("right") : this.rules.other.tableAlignCenter.test(o) ? i.align.push("center") : this.rules.other.tableAlignLeft.test(o) ? i.align.push("left") : i.align.push(null);
			for (let o = 0; o < t.length; o++) i.header.push({
				text: t[o],
				tokens: this.lexer.inline(t[o]),
				header: !0,
				align: i.align[o]
			});
			for (let o of s) i.rows.push(me(o, i.header.length).map((l, c) => ({
				text: l,
				tokens: this.lexer.inline(l),
				header: !1,
				align: i.align[c]
			})));
			return i;
		}
	}
	lheading(e) {
		let n = (!this.options.pedantic && this.lexer?.state.lastToken?.type === "def" ? this.rules.block.lheadingAfterDef : this.rules.block.lheading).exec(e);
		if (n) {
			let r = n[1].trim();
			return !this.options.pedantic && r.includes(`
`) && (r = r.replace(this.rules.other.setextContinuationIndent, `
`)), {
				type: "heading",
				raw: H(n[0], `
`),
				depth: n[2].charAt(0) === "=" ? 1 : 2,
				text: r,
				tokens: this.lexer.inline(r)
			};
		}
	}
	paragraph(e) {
		let t = this.rules.block.paragraph.exec(e);
		if (t) {
			let n = t[1].charAt(t[1].length - 1) === `
` ? t[1].slice(0, -1) : t[1], r = n.indexOf(`
`) === -1 && n.charCodeAt(0) > 32 ? n : n.replace(this.rules.other.leadingSpaceTabGlobal, "");
			return {
				type: "paragraph",
				raw: t[0],
				text: r,
				tokens: this.lexer.inline(r)
			};
		}
	}
	text(e) {
		let t = this.rules.block.text.exec(e);
		if (t) {
			let n = t[0], r = t[0], s = this.rules.other.textIndentedContinuation.exec(e.slice(n.length));
			return s && (n += s[0], r += s[0].replace(this.rules.other.codeRemoveIndent, "")), {
				type: "text",
				raw: n,
				text: r,
				tokens: this.lexer.inline(r)
			};
		}
	}
	escape(e) {
		if (e.charCodeAt(0) !== 92) return;
		let t = this.rules.inline.escape.exec(e);
		if (t) return {
			type: "escape",
			raw: t[0],
			text: t[1]
		};
	}
	tag(e) {
		if (e.charCodeAt(0) !== 60) return;
		let t = this.rules.inline.tag.exec(e);
		if (t) return !this.lexer.state.inLink && this.rules.other.startATag.test(t[0]) ? this.lexer.state.inLink = !0 : this.lexer.state.inLink && this.rules.other.endATag.test(t[0]) && (this.lexer.state.inLink = !1), !this.lexer.state.inRawBlock && this.rules.other.startPreScriptTag.test(t[0]) ? this.lexer.state.inRawBlock = !0 : this.lexer.state.inRawBlock && this.rules.other.endPreScriptTag.test(t[0]) && (this.lexer.state.inRawBlock = !1), {
			type: "html",
			raw: t[0],
			inLink: this.lexer.state.inLink,
			inRawBlock: this.lexer.state.inRawBlock,
			block: !1,
			text: t[0]
		};
	}
	link(e) {
		if (this.lexer.state.linkParenPossible === !1) return;
		let t = e.charCodeAt(0);
		if (t !== 91 && t !== 33) return;
		let n = this.rules.inline.link.exec(e);
		if (n) {
			let r = n[0].charAt(0) === "!" ? 2 : 1;
			if (!this.options.pedantic && Ot(e, n[1], r, this.rules)) return;
			let s = n[2].trim();
			if (!this.options.pedantic && this.rules.other.startAngleBracket.test(s)) {
				if (!this.rules.other.endAngleBracket.test(s)) return;
				let c = H(s.slice(0, -1), "\\");
				if ((s.length - c.length) % 2 === 0) return;
			} else {
				let c = Ne(n[2], "()");
				if (c === -2) return;
				if (c > -1) {
					let u = (n[0].charAt(0) === "!" ? 5 : 4) + n[1].length + c;
					n[2] = n[2].substring(0, c), n[0] = n[0].substring(0, u).trim(), n[3] = "";
				}
			}
			let i = H(n[0].slice(0, -1), "\\");
			if ((n[0].length - i.length) % 2 === 0) return;
			let o = n[2], l = "";
			if (this.options.pedantic) {
				let c = this.rules.other.pedanticHrefTitle.exec(o);
				c && (o = c[1], l = c[3]);
			} else l = n[3] ? n[3].slice(1, -1) : "";
			return this.options.pedantic && (o = o.trim()), this.rules.other.startAngleBracket.test(o) && (this.options.pedantic && !this.rules.other.endAngleBracket.test(s) ? o = o.slice(1) : o = o.slice(1, -1)), bt(n, {
				href: o && o.replace(this.rules.inline.anyPunctuation, "$1"),
				title: l && l.replace(this.rules.inline.anyPunctuation, "$1")
			}, n[0], this.lexer, this.rules);
		}
	}
	reflink(e, t) {
		let n = e.charCodeAt(0);
		if (n !== 91 && n !== 33) return;
		let r;
		if ((r = this.rules.inline.reflink.exec(e)) || (r = this.rules.inline.nolink.exec(e))) {
			let s = r[0].charAt(0) === "!" ? 2 : 1;
			if (!this.options.pedantic && Ot(e, r[1], s, this.rules)) return;
			let i = t[ae(r[2] || r[1], this.options.pedantic)];
			if (!i) {
				let o = r[0].charAt(0);
				return {
					type: "text",
					raw: o,
					text: o
				};
			}
			return bt(r, i, r[0], this.lexer, this.rules);
		}
	}
	emStrong(e, t, n = "") {
		let r = this.rules.inline.emStrongLDelim.exec(e);
		if (!r || !r[1] && !r[2] && !r[3] && !r[4]) return;
		let s = r[0][0], i = n === s, o = t.length - e.length, l = o;
		for (; !this.options.pedantic && l > 0 && t[l - 1] === s;) l--;
		let c = [...t.slice(Math.max(0, l - 2), l)].at(-1) ?? "", p = c === "*" || c === "_" || this.rules.inline.punctuation.test(c);
		l < o && (n = c);
		let u = l < o ? p : n === "*" || n === "_" || this.rules.inline.punctuation.test(n);
		if (r[4] && this.rules.other.unicodeAlphaNumeric.test(n)) return;
		let x = r[1] || r[3] || "";
		if (!x || !n || u) {
			let b = [...r[0]].length - 1, f, k, h = b, R = 0, d = 0, m = 0, w = 0, T = s === "*" ? "_" : "*", z = o - l + b, M = !this.options.pedantic && !!c.trim() && (!!x || s === "*" && !p);
			if (s !== "*" && s !== "_") return;
			let A = s === "*" ? this.rules.inline.emStrongRDelimAst : this.rules.inline.emStrongRDelimUnd, $ = Re(this, t, s), q = t.length - e.length + b;
			if ($ < q) return;
			t = t.slice(-1 * e.length + b);
			let le = $ - q;
			for (A.lastIndex = 0; (r = A.exec(t)) !== null && !(r.index > le);) {
				if (f = r[1] || r[2] || r[3] || r[4] || r[5] || r[6], !f) continue;
				k = [...f].length;
				let G = k > h - b, C = k <= d && !!((m + k) % 3 || !(m % 3 || k % 3));
				if (C) {
					for (; w < r.index && t[w] !== T;) w++;
					C = w >= r.index;
				}
				if (r[3] || r[4]) {
					h += k;
					continue;
				} else if ((r[5] || r[6] || M && G) && z % 3 && !((z + k) % 3)) {
					if (i && (r[5] || r[6])) break;
					C ? (R -= k, d -= k) : (R += k, !this.options.pedantic && (r[5] || r[6]) && (d += k, m = k));
					continue;
				}
				if (C && h <= k) break;
				if (h -= k, G && (d = 0), h > 0) continue;
				k = Math.min(k, k + h + R);
				let D = [...r[0]][0].length, Q = e.slice(0, b + r.index + D + k);
				if (Math.min(b, k) % 2) {
					let K = Q.slice(1, -1);
					return {
						type: "em",
						raw: Q,
						text: K,
						tokens: this.lexer.inlineTokens(K)
					};
				}
				let U = Q.slice(2, -2);
				return {
					type: "strong",
					raw: Q,
					text: U,
					tokens: this.lexer.inlineTokens(U)
				};
			}
		}
	}
	codespan(e) {
		if (e.charCodeAt(0) !== 96) return;
		let t = this.rules.inline.code.exec(e);
		if (t) {
			let n = t[2].replace(this.rules.other.newLineCharGlobal, " "), r = this.rules.other.nonSpaceChar.test(n), s = this.rules.other.startingSpaceChar.test(n) && this.rules.other.endingSpaceChar.test(n);
			return r && s && (n = n.substring(1, n.length - 1)), {
				type: "codespan",
				raw: t[0],
				text: n
			};
		}
	}
	br(e) {
		let t = e.charCodeAt(0);
		if (t !== 32 && t !== 92 && t !== 10) return;
		let n = this.rules.inline.br.exec(e);
		if (n) return {
			type: "br",
			raw: n[0]
		};
	}
	del(e, t, n = "") {
		if (e.charCodeAt(0) !== 126) return;
		let r = this.rules.inline.delLDelim.exec(e);
		if (!r) return;
		if (!(r[1] || "") || !n || this.rules.inline.punctuation.test(n)) {
			let i = [...r[0]].length - 1, o, l, c = i, p = this.rules.inline.delRDelim, u = Oe(this, t), x = t.length - e.length + i;
			if (u < x) return;
			t = t.slice(-1 * e.length + i);
			let b = u - x;
			for (p.lastIndex = 0; (r = p.exec(t)) !== null && !(r.index > b);) {
				if (o = r[1] || r[2] || r[3] || r[4] || r[5] || r[6], !o || (l = [...o].length, l !== i)) continue;
				if (r[3] || r[4]) {
					c += l;
					continue;
				}
				if (c -= l, c > 0) continue;
				l = Math.min(l, l + c);
				let f = [...r[0]][0].length, k = e.slice(0, i + r.index + f + l), h = k.slice(i, -i);
				return {
					type: "del",
					raw: k,
					text: h,
					tokens: this.lexer.inlineTokens(h)
				};
			}
		}
	}
	autolink(e) {
		if (e.charCodeAt(0) !== 60) return;
		let t = this.rules.inline.autolink.exec(e);
		if (t) {
			let n, r;
			return t[2] === "@" ? (n = t[1], r = "mailto:" + n) : (n = t[1], r = n), {
				type: "link",
				raw: t[0],
				text: n,
				href: r,
				autolink: !0,
				tokens: [{
					type: "text",
					raw: n,
					text: n
				}]
			};
		}
	}
	url(e) {
		let t;
		if (t = this.rules.inline.url.exec(e)) {
			let n, r;
			if (t[2] === "@") n = t[0], r = "mailto:" + n;
			else {
				let s;
				do
					s = t[0], t[0] = this.rules.inline._backpedal.exec(t[0])?.[0] ?? "";
				while (s !== t[0]);
				n = t[0], t[1] === "www." ? r = "http://" + t[0] : r = t[0];
			}
			return {
				type: "link",
				raw: t[0],
				text: n,
				href: r,
				autolink: !0,
				tokens: [{
					type: "text",
					raw: n,
					text: n
				}]
			};
		}
	}
	inlineText(e) {
		return ve(e, this.rules.inline.text, this.lexer.state.inRawBlock);
	}
};
function ve(a, e, t) {
	let n = e.exec(a);
	if (n) return {
		type: "text",
		raw: n[0],
		text: t ? n[0] : ft(n[0]),
		escaped: t
	};
}
var _ = class a {
	tokens;
	options;
	state;
	inlineQueue;
	tokenizer;
	constructor(e) {
		this.tokens = [], this.tokens.links = Object.create(null), this.options = e || E, this.options.tokenizer = this.options.tokenizer || new L(), this.tokenizer = this.options.tokenizer, this.tokenizer.options = this.options, this.tokenizer.lexer = this, this.inlineQueue = [], this.state = {
			inLink: !1,
			inRawBlock: !1,
			linkEmitted: !1,
			linkParenPossible: !0,
			top: !0,
			inBlockquote: !1
		};
		let t = {
			other: O,
			block: ge.normal,
			inline: ie.normal
		};
		this.options.pedantic ? (t.block = ge.pedantic, t.inline = ie.pedantic) : this.options.gfm && (t.block = ge.gfm, this.options.breaks ? t.inline = ie.breaks : t.inline = ie.gfm), this.tokenizer.rules = t;
	}
	static get rules() {
		return {
			block: ge,
			inline: ie
		};
	}
	static lex(e, t) {
		return new a(t).lex(e);
	}
	static lexInline(e, t) {
		let n = new a(t);
		return e.includes("\r") && (e = e.replace(O.carriageReturn, `
`)), n.inlineTokens(e);
	}
	lex(e) {
		e = e.replace(O.carriageReturn, `
`), this.blockTokens(e, this.tokens);
		for (let t = 0; t < this.inlineQueue.length; t++) {
			let n = this.inlineQueue[t];
			this.state.inRawBlock = !1, this.inlineTokens(n.src, n.tokens);
		}
		return this.inlineQueue = [], this.tokens;
	}
	blockTokens(e, t = [], n = !1) {
		this.tokenizer.lexer = this;
		let r = this.state.lastToken;
		this.options.pedantic && (e = e.replace(O.tabCharGlobal, "    ").replace(O.spaceLine, ""));
		let s = 1 / 0, i, o = this.options.gfm && !this.options.pedantic && this.tokenizer.paragraph === L.prototype.paragraph;
		for (; e;) {
			if (e.length < s) s = e.length;
			else {
				this.#r(e.charCodeAt(0));
				break;
			}
			this.state.lastToken = t.at(-1);
			let l;
			if (this.options.extensions?.block?.some((p) => (l = p.call({ lexer: this }, e, t)) ? (e = e.substring(l.raw.length), t.push(l), !0) : !1)) continue;
			if (l = this.tokenizer.space(e)) {
				e = e.substring(l.raw.length);
				let p = t.at(-1);
				l.raw.length === 1 && p !== void 0 ? p.raw += `
` : t.push(l);
				continue;
			}
			if (l = this.tokenizer.code(e)) {
				e = e.substring(l.raw.length);
				let p = t.at(-1);
				p?.type === "paragraph" || p?.type === "text" ? (p.raw += (p.raw.endsWith(`
`) ? "" : `
`) + l.raw, p.text += `
` + l.text, this.inlineQueue.at(-1).src = p.text) : t.push(l);
				continue;
			}
			if (l = this.tokenizer.fences(e)) {
				e = e.substring(l.raw.length), t.push(l);
				continue;
			}
			if (l = this.tokenizer.heading(e)) {
				e = e.substring(l.raw.length), t.push(l);
				continue;
			}
			if (l = this.tokenizer.hr(e)) {
				e = e.substring(l.raw.length), t.push(l);
				continue;
			}
			if (l = this.tokenizer.blockquote(e)) {
				e = e.substring(l.raw.length), t.push(l);
				continue;
			}
			if (l = this.tokenizer.list(e)) {
				e = e.substring(l.raw.length), t.push(l);
				continue;
			}
			if (l = this.tokenizer.html(e)) {
				e = e.substring(l.raw.length), t.push(l);
				continue;
			}
			if (l = this.tokenizer.def(e)) {
				e = e.substring(l.raw.length);
				let p = t.at(-1);
				p?.type === "paragraph" || p?.type === "text" ? (p.raw += (p.raw.endsWith(`
`) ? "" : `
`) + l.raw, p.text += `
` + l.raw, this.inlineQueue.at(-1).src = p.text) : (this.tokens.links[l.tag] || (this.tokens.links[l.tag] = {
					href: l.href,
					title: l.title
				}), t.push(l));
				continue;
			}
			if (l = this.tokenizer.table(e)) {
				e = e.substring(l.raw.length), t.push(l);
				continue;
			}
			if (l = this.tokenizer.lheading(e)) {
				e = e.substring(l.raw.length), t.push(l);
				continue;
			}
			let c = e;
			if (this.options.extensions?.startBlock) {
				let p = 1 / 0, u = e.slice(1), x;
				this.options.extensions.startBlock.forEach((b) => {
					x = b.call({ lexer: this }, u), typeof x == "number" && x >= 0 && (p = Math.min(p, x));
				}), p < 1 / 0 && p >= 0 && (c = e.substring(0, p + 1));
			}
			if (this.state.top && (l = this.tokenizer.paragraph(c))) {
				let p = t.at(-1);
				(n || p === i && o) && p?.type === "paragraph" ? (p.raw += (p.raw.endsWith(`
`) ? "" : `
`) + l.raw, p.text += `
` + l.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = p.text, i = p) : (t.push(l), i = l), n = c.length !== e.length, e = e.substring(l.raw.length);
				continue;
			}
			if (l = this.tokenizer.text(e)) {
				e = e.substring(l.raw.length);
				let p = t.at(-1);
				p?.type === "text" ? (p.raw += (p.raw.endsWith(`
`) ? "" : `
`) + l.raw, p.text += `
` + l.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = p.text) : t.push(l);
				continue;
			}
			if (e) {
				this.#r(e.charCodeAt(0));
				break;
			}
		}
		return this.state.top = !0, this.state.lastToken = r, t;
	}
	inline(e, t = []) {
		return this.inlineQueue.push({
			src: e,
			tokens: t
		}), t;
	}
	#e(e) {
		if (!e.includes("[")) return !1;
		let t = this.tokenizer.rules.inline.link;
		for (let n of e.matchAll(this.tokenizer.rules.inline.blockSkip)) if (t.test(n[0]) && e.charAt(n.index - 1) !== "!") return !0;
		for (let n of e.matchAll(this.tokenizer.rules.inline.reflinkSearch)) {
			let r = n[0], s = r.lastIndexOf("[");
			if (!(r.charAt(0) === "!" || !Object.hasOwn(this.tokens.links, ae(r.slice(s + 1, -1), this.options.pedantic))) && !(s > 1 && this.#e(r.slice(1, s - 1)))) return !0;
		}
		return !1;
	}
	inlineTokens(e, t = []) {
		this.tokenizer.lexer = this;
		let n = this.state.linkParenPossible;
		this.state.linkParenPossible = e.includes(")");
		try {
			return this.#t(e, t);
		} finally {
			this.state.linkParenPossible = n;
		}
	}
	#t(e, t) {
		let n = e.includes("*") || e.includes("_") || e.includes("~"), r = n || this.options.hooks?.emStrongMask || this.tokenizer.emStrong !== L.prototype.emStrong || this.tokenizer.del !== L.prototype.del ? this.#i(e) : e;
		if (!n) return this.#n(e, r, t);
		kt(this.tokenizer, r);
		try {
			return this.#n(e, r, t);
		} finally {
			xt(this.tokenizer);
		}
	}
	#n(e, t, n) {
		let r = this.tokenizer.url === L.prototype.url && this.tokenizer.inlineText === L.prototype.inlineText && ht(this.tokenizer.rules.inline), s = e.length, i = r && e.includes("@") ? e.matchAll(r.bare) : void 0, o = i?.next().value, l = !1, c = "", p = 1 / 0;
		for (; e;) {
			if (e.length < p) p = e.length;
			else {
				this.#r(e.charCodeAt(0));
				break;
			}
			l || (c = ""), l = !1;
			let u;
			if (this.options.extensions?.inline?.some((h) => (u = h.call({ lexer: this }, e, n)) ? (e = e.substring(u.raw.length), n.push(u), !0) : !1)) continue;
			if (u = this.tokenizer.escape(e)) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			if (u = this.tokenizer.tag(e)) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			if (u = this.tokenizer.link(e)) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			if (u = this.tokenizer.reflink(e, this.tokens.links)) {
				e = e.substring(u.raw.length);
				let h = n.at(-1);
				u.type === "text" && h?.type === "text" ? (h.raw += u.raw, h.text += u.text) : n.push(u);
				continue;
			}
			let x = e[0];
			if (x === "*" || x === "_") {
				let h = t.length - e.length;
				if (Re(this.tokenizer, t, x) <= h) {
					let d = 1;
					for (; d < e.length && e.charCodeAt(d) === x.charCodeAt(0);) d++;
					let m = e.substring(0, d), w = n.at(-1);
					w?.type === "text" && !!w.escaped === this.state.inRawBlock ? (w.raw += m, w.text += m) : n.push({
						type: "text",
						raw: m,
						text: m,
						escaped: this.state.inRawBlock
					}), e = e.substring(d), c = x, l = !0;
					continue;
				}
			} else if (x === "~") {
				let h = t.length - e.length;
				if (Oe(this.tokenizer, t) <= h) {
					let d = 1;
					for (; d < e.length && e.charCodeAt(d) === 126;) d++;
					let m = e.substring(0, d), w = n.at(-1);
					w?.type === "text" && !!w.escaped === this.state.inRawBlock ? (w.raw += m, w.text += m) : n.push({
						type: "text",
						raw: m,
						text: m,
						escaped: this.state.inRawBlock
					}), e = e.substring(d), c = x, l = !0;
					continue;
				}
			}
			if (u = this.tokenizer.emStrong(e, t, c)) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			if (u = this.tokenizer.codespan(e)) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			if (u = this.tokenizer.br(e)) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			if (u = this.tokenizer.del(e, t, c)) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			if (u = this.tokenizer.autolink(e)) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			let b = 1 / 0, f = 1 / 0;
			if (i && !this.state.inLink) {
				let h = s - e.length;
				for (; o && o.index + o[0].length <= h;) o = i.next().value;
				o && (b = o.index + o[1].length - h, f = o.index + o[0].length - h);
			}
			if (!this.state.inLink && (!r || b <= 0 || r.urlStart.test(e)) && (u = this.tokenizer.url(e))) {
				e = e.substring(u.raw.length), n.push(u);
				continue;
			}
			let k = e;
			if (this.options.extensions?.startInline) {
				let h = 1 / 0, R = e.slice(1), d;
				this.options.extensions.startInline.forEach((m) => {
					d = m.call({ lexer: this }, R), typeof d == "number" && d >= 0 && (h = Math.min(h, d));
				}), h < 1 / 0 && h >= 0 && (k = e.substring(0, h + 1));
			}
			if (b > 0 && f < k.length && (k = k.slice(0, b)), u = r ? ve(k, r.text, this.state.inRawBlock) : this.tokenizer.inlineText(k), u) {
				if (e = e.substring(u.raw.length), u.raw.slice(-1) !== "_") {
					let R = u.raw, d = R.charCodeAt(R.length - 1);
					c = d >= 56320 && d <= 57343 && R.length >= 2 && R.charCodeAt(R.length - 2) >= 55296 && R.charCodeAt(R.length - 2) <= 56319 ? R.slice(-2) : R.slice(-1);
				}
				l = !0;
				let h = n.at(-1);
				h?.type === "text" ? (h.raw += u.raw, h.text += u.text) : n.push(u);
				continue;
			}
			if (e) {
				this.#r(e.charCodeAt(0));
				break;
			}
		}
		return n;
	}
	#s(e, t) {
		let { blockSkip: n, tag: r, autolink: s } = this.tokenizer.rules.inline, i = "", o = 0, l, c = t.lastIndexOf(">"), p;
		for (n.lastIndex = 0; l = n.exec(e);) {
			let u = l.index + (l[2] ? l[2].length : 0), x = l.index + l[0].length;
			if (e.charAt(u) === "<") {
				if (l[0] === "<" && (p ??= [
					t.lastIndexOf("-->"),
					t.lastIndexOf("?>"),
					t.lastIndexOf("]]>")
				]), u > c || p && l[0] === "<" && (t.startsWith("<!--", u) && p[0] < u || t.startsWith("<?", u) && p[1] < u || t.startsWith("<![CDATA[", u) && p[2] < u)) {
					n.lastIndex = u + 1;
					continue;
				}
				let b = t.slice(u), f = r.exec(b) || s.exec(b);
				if (!f) {
					n.lastIndex = u + 1;
					continue;
				}
				x = u + f[0].length, n.lastIndex = x;
			}
			i += e.slice(o, u) + "[" + "a".repeat(x - u - 2) + "]", o = x;
		}
		return i + e.slice(o);
	}
	#i(e) {
		let t = e;
		if (this.tokens.links && e.includes("[")) {
			let n = this.tokenizer.rules.inline.reflinkSearch, r = (s) => {
				let i = s.lastIndexOf("[");
				if (!Object.hasOwn(this.tokens.links, ae(s.slice(i + 1, -1), this.options.pedantic))) return s;
				if (i > 1 && s.charAt(0) !== "!") {
					let o = s.slice(1, i - 1);
					if (this.#e(o)) return "[" + o.replace(n, r) + "][" + "a".repeat(s.length - i - 2) + "]";
				}
				return "[" + "a".repeat(s.length - 2) + "]";
			};
			t = t.replace(n, r);
		}
		return t = t.replace(this.tokenizer.rules.inline.anyPunctuationOutsideCode, (n, r, s) => s ? "+".repeat(n.length) : r ? r + n.slice(r.length, -r.length).replaceAll("`", "+") + r : n), t = this.#s(t, e), t = this.options.hooks?.emStrongMask?.call({ lexer: this }, t) ?? t, t;
	}
	#r(e) {
		let t = "Infinite loop on byte: " + e;
		if (this.options.silent) console.error(t);
		else throw new Error(t);
	}
};
function We(a, e = !1) {
	let t;
	for (let n = 0; n < a.length; n++) {
		let r = a[n], s = r;
		if (r.type === "codespan" || r.type === "escape" || e && r.type === "text") {
			let i = S(r.text, !0);
			i !== r.text && (s = {
				...r,
				text: i
			});
		} else if (r.type === "link" && r.autolink) {
			let i = S(r.text, !0), o = r.tokens, l = o && (o.length === 1 && o[0].type === "text" && o[0].text === r.text ? i !== r.text ? [{
				...o[0],
				text: i
			}] : o : We(o, !0));
			(i !== r.text || l !== o) && (s = l !== o ? {
				...r,
				text: i,
				tokens: l
			} : {
				...r,
				text: i
			});
		} else if ("tokens" in r && r.tokens) {
			let i = We(r.tokens, e);
			i !== r.tokens && (s = {
				...r,
				tokens: i
			});
		}
		s !== r ? (t || (t = a.slice(0, n)), t.push(s)) : t && t.push(r);
	}
	return t || a;
}
var j = class {
	options;
	parser;
	constructor(e) {
		this.options = e || E;
	}
	space(e) {
		return "";
	}
	code({ text: e, lang: t, escaped: n }) {
		let r = (t || "").trim().match(O.notSpaceStart)?.[0], s = e ? e.replace(O.endingNewline, "") + `
` : "";
		return r ? "<pre><code class=\"language-" + S(r) + "\">" + (n ? s : S(s, !0)) + `</code></pre>
` : "<pre><code>" + (n ? s : S(s, !0)) + `</code></pre>
`;
	}
	blockquote({ tokens: e }) {
		return `<blockquote>
${this.parser.parse(e)}</blockquote>
`;
	}
	html({ text: e }) {
		return e;
	}
	def(e) {
		return "";
	}
	heading({ tokens: e, depth: t }) {
		return `<h${t}>${this.parser.parseInline(e)}</h${t}>
`;
	}
	hr(e) {
		return `<hr>
`;
	}
	list(e) {
		let t = e.ordered, n = e.start, r = "";
		for (let o = 0; o < e.items.length; o++) {
			let l = e.items[o];
			r += this.listitem(l);
		}
		let s = t ? "ol" : "ul", i = t && n !== 1 ? " start=\"" + n + "\"" : "";
		return "<" + s + i + `>
` + r + "</" + s + `>
`;
	}
	listitem(e) {
		return `<li>${this.parser.parse(e.tokens)}</li>
`;
	}
	checkbox({ checked: e }) {
		return "<input " + (e ? "checked=\"\" " : "") + "disabled=\"\" type=\"checkbox\"> ";
	}
	paragraph({ tokens: e }) {
		return `<p>${this.parser.parseInline(e)}</p>
`;
	}
	table(e) {
		let t = "", n = "";
		for (let s = 0; s < e.header.length; s++) n += this.tablecell(e.header[s]);
		t += this.tablerow({ text: n });
		let r = "";
		for (let s = 0; s < e.rows.length; s++) {
			let i = e.rows[s];
			n = "";
			for (let o = 0; o < i.length; o++) n += this.tablecell(i[o]);
			r += this.tablerow({ text: n });
		}
		return r && (r = `<tbody>${r}</tbody>`), `<table>
<thead>
` + t + `</thead>
` + r + `</table>
`;
	}
	tablerow({ text: e }) {
		return `<tr>
${e}</tr>
`;
	}
	tablecell(e) {
		let t = this.parser.parseInline(e.tokens), n = e.header ? "th" : "td";
		return (e.align ? `<${n} align="${e.align}">` : `<${n}>`) + t + `</${n}>
`;
	}
	strong({ tokens: e }) {
		return `<strong>${this.parser.parseInline(e)}</strong>`;
	}
	em({ tokens: e }) {
		return `<em>${this.parser.parseInline(e)}</em>`;
	}
	codespan({ text: e }) {
		return `<code>${S(e, !0)}</code>`;
	}
	br(e) {
		return "<br>";
	}
	del({ tokens: e }) {
		return `<del>${this.parser.parseInline(e)}</del>`;
	}
	link({ href: e, title: t, text: n, tokens: r, autolink: s }) {
		let i = s ? S(n, !0) : this.parser.parseInline(r), o = He(e);
		if (o === null) return i;
		e = S(o, s);
		let l = "<a href=\"" + e + "\"";
		return t && (l += " title=\"" + S(t) + "\""), l += ">" + i + "</a>", l;
	}
	image({ href: e, title: t, text: n, tokens: r }) {
		r && (n = this.parser.parseInline(We(r), this.parser.textRenderer));
		let s = He(e);
		if (s === null) return S(n);
		e = s;
		let i = `<img src="${S(e)}" alt="${S(n)}"`;
		return t && (i += ` title="${S(t)}"`), i += ">", i;
	}
	text(e) {
		return "tokens" in e && e.tokens ? this.parser.parseInline(e.tokens) : "escaped" in e && e.escaped ? e.text : S(e.text);
	}
};
var F = class {
	parser;
	strong({ text: e, tokens: t }) {
		return t ? this.parser.parseInline(t, this) : e;
	}
	em({ text: e, tokens: t }) {
		return t ? this.parser.parseInline(t, this) : e;
	}
	codespan({ text: e }) {
		return e;
	}
	del({ text: e, tokens: t }) {
		return t ? this.parser.parseInline(t, this) : e;
	}
	html({ text: e }) {
		return e;
	}
	text({ text: e }) {
		return e;
	}
	link({ text: e, tokens: t }) {
		return t ? this.parser.parseInline(t, this) : e;
	}
	image({ text: e, tokens: t }) {
		return t ? this.parser.parseInline(t, this) : e;
	}
	br() {
		return `
`;
	}
	checkbox({ raw: e }) {
		return e;
	}
};
var I = class a {
	options;
	renderer;
	textRenderer;
	constructor(e) {
		this.options = e || E, this.options.renderer = this.options.renderer || new j(), this.renderer = this.options.renderer, this.renderer.options = this.options, this.renderer.parser = this, this.textRenderer = new F(), this.textRenderer.parser = this;
	}
	static parse(e, t) {
		return new a(t).parse(e);
	}
	static parseInline(e, t) {
		return new a(t).parseInline(e);
	}
	parse(e) {
		this.renderer.parser = this;
		let t = "";
		for (let n = 0; n < e.length; n++) {
			let r = e[n], s = this.options.extensions?.renderers;
			if (s && Object.hasOwn(s, r.type) && s[r.type]) {
				let o = r, l = s[o.type].call({ parser: this }, o);
				if (l !== !1 || ![
					"space",
					"hr",
					"heading",
					"code",
					"table",
					"blockquote",
					"list",
					"checkbox",
					"html",
					"def",
					"paragraph",
					"text"
				].includes(o.type)) {
					t += l === !1 ? "" : l ?? "";
					continue;
				}
			}
			let i = r;
			switch (i.type) {
				case "space":
					t += this.renderer.space(i);
					break;
				case "hr":
					t += this.renderer.hr(i);
					break;
				case "heading":
					t += this.renderer.heading(i);
					break;
				case "code":
					t += this.renderer.code(i);
					break;
				case "table":
					t += this.renderer.table(i);
					break;
				case "blockquote":
					t += this.renderer.blockquote(i);
					break;
				case "list":
					t += this.renderer.list(i);
					break;
				case "checkbox":
					t += this.renderer.checkbox(i);
					break;
				case "html":
					t += this.renderer.html(i);
					break;
				case "def":
					t += this.renderer.def(i);
					break;
				case "paragraph":
					t += this.renderer.paragraph(i);
					break;
				case "text":
					t += this.renderer.text(i);
					break;
				default: {
					let o = "Token with \"" + i.type + "\" type was not found.";
					if (this.options.silent) return console.error(o), "";
					throw new Error(o);
				}
			}
		}
		return t;
	}
	parseInline(e, t = this.renderer) {
		t.parser = this;
		let n = "";
		for (let r = 0; r < e.length; r++) {
			let s = e[r], i = this.options.extensions?.renderers;
			if (i && Object.hasOwn(i, s.type) && i[s.type]) {
				let l = i[s.type].call({ parser: this }, s);
				if (l !== !1 || ![
					"escape",
					"html",
					"link",
					"image",
					"checkbox",
					"strong",
					"em",
					"codespan",
					"br",
					"del",
					"text"
				].includes(s.type)) {
					n += l === !1 ? "" : l ?? "";
					continue;
				}
			}
			let o = s;
			switch (o.type) {
				case "escape":
					n += t.text(o);
					break;
				case "html":
					n += t.html(o);
					break;
				case "link":
					n += t.link(o);
					break;
				case "image":
					n += t.image(o);
					break;
				case "checkbox":
					n += t.checkbox(o);
					break;
				case "strong":
					n += t.strong(o);
					break;
				case "em":
					n += t.em(o);
					break;
				case "codespan":
					n += t.codespan(o);
					break;
				case "br":
					n += t.br(o);
					break;
				case "del":
					n += t.del(o);
					break;
				case "text":
					n += t.text(o);
					break;
				default: {
					let l = "Token with \"" + o.type + "\" type was not found.";
					if (this.options.silent) return console.error(l), "";
					throw new Error(l);
				}
			}
		}
		return n;
	}
};
var B = class {
	options;
	block;
	constructor(e) {
		this.options = e || E;
	}
	static passThroughHooks = /* @__PURE__ */ new Set([
		"preprocess",
		"postprocess",
		"processAllTokens",
		"emStrongMask"
	]);
	static passThroughHooksRespectAsync = /* @__PURE__ */ new Set([
		"preprocess",
		"postprocess",
		"processAllTokens"
	]);
	preprocess(e) {
		return e;
	}
	postprocess(e) {
		return e;
	}
	processAllTokens(e) {
		return e;
	}
	emStrongMask(e) {
		return e;
	}
	provideLexer(e = this.block) {
		return e ? _.lex : _.lexInline;
	}
	provideParser(e = this.block) {
		return e ? I.parse : I.parseInline;
	}
};
var In = /* @__PURE__ */ new Set(["options", "parser"]);
var Cn = /* @__PURE__ */ new Set([
	"options",
	"rules",
	"lexer"
]);
var $n = /* @__PURE__ */ new Set(["options", "block"]);
function X(a, e) {
	if (Array.isArray(e)) for (let t = 0; t < e.length; t++) a.push(e[t]);
	else a.push(e);
}
var fe = class {
	#e = 0;
	defaults = ne();
	options = this.setOptions;
	parse = this.#t(!0);
	parseInline = this.#t(!1);
	Parser = I;
	Renderer = j;
	TextRenderer = F;
	Lexer = _;
	Tokenizer = L;
	Hooks = B;
	constructor(...e) {
		this.use(...e);
	}
	walkTokens(e, t) {
		return this.walkTokensWithExtensions(e, t, this.defaults.extensions);
	}
	walkTokensWithExtensions(e, t, n) {
		let r = [];
		for (let s of e) switch (X(r, t.call(this, s)), s.type) {
			case "table": {
				let i = s;
				for (let o of i.header) X(r, this.walkTokensWithExtensions(o.tokens, t, n));
				for (let o of i.rows) for (let l of o) X(r, this.walkTokensWithExtensions(l.tokens, t, n));
				break;
			}
			case "list": {
				let i = s;
				X(r, this.walkTokensWithExtensions(i.items, t, n));
				break;
			}
			default: {
				let i = s, o = n?.childTokens && Object.hasOwn(n.childTokens, i.type) ? n.childTokens[i.type] : void 0;
				o ? o.forEach((l) => {
					if (i[l]) {
						let c = i[l].flat(1 / 0);
						X(r, this.walkTokensWithExtensions(c, t, n));
					}
				}) : i.tokens && X(r, this.walkTokensWithExtensions(i.tokens, t, n));
			}
		}
		return r;
	}
	use(...e) {
		let t = this.defaults.extensions || {
			renderers: Object.create(null),
			childTokens: Object.create(null)
		};
		return e.forEach((n) => {
			let r = { ...n };
			if (r.async = this.defaults.async || r.async || !1, n.extensions && (n.extensions.forEach((s) => {
				if (!s.name) throw new Error("extension name required");
				if ("renderer" in s && s.renderer) {
					let i = s.renderer, o = t.renderers[s.name];
					o ? t.renderers[s.name] = function(...l) {
						let c = i.apply(this, l);
						return c === !1 && (c = o.apply(this, l)), c;
					} : t.renderers[s.name] = i;
				}
				if ("tokenizer" in s && s.tokenizer) {
					if (!s.level || s.level !== "block" && s.level !== "inline") throw new Error("extension level must be 'block' or 'inline'");
					let i = t[s.level];
					i ? i.unshift(s.tokenizer) : t[s.level] = [s.tokenizer], s.start && (s.level === "block" ? t.startBlock ? t.startBlock.push(s.start) : t.startBlock = [s.start] : s.level === "inline" && (t.startInline ? t.startInline.push(s.start) : t.startInline = [s.start]));
				}
				"childTokens" in s && s.childTokens && (t.childTokens[s.name] = s.childTokens);
			}), r.extensions = t), n.renderer) {
				let s = this.defaults.renderer || new j(this.defaults);
				for (let i in n.renderer) {
					if (!(i in s) || i in Object.prototype) throw new Error(`renderer '${i}' does not exist`);
					if (In.has(i)) continue;
					let o = i, l = n.renderer[o];
					if (l === void 0) continue;
					let c = s[o];
					s[o] = (...p) => {
						let u = l.apply(s, p);
						return u === !1 && (u = c.apply(s, p)), u === !1 ? "" : u ?? "";
					};
				}
				r.renderer = s;
			}
			if (n.tokenizer) {
				let s = this.defaults.tokenizer || new L(this.defaults);
				for (let i in n.tokenizer) {
					if (!(i in s) || i in Object.prototype) throw new Error(`tokenizer '${i}' does not exist`);
					if (Cn.has(i)) continue;
					let o = i, l = n.tokenizer[o];
					if (l === void 0) continue;
					let c = s[o];
					s[o] = (...p) => {
						let u = l.apply(s, p);
						return u === !1 && (u = c.apply(s, p)), u;
					};
				}
				r.tokenizer = s;
			}
			if (n.hooks) {
				let s = this.defaults.hooks || new B();
				for (let i in n.hooks) {
					if (!(i in s) || i in Object.prototype) throw new Error(`hook '${i}' does not exist`);
					if ($n.has(i)) continue;
					let o = i, l = n.hooks[o];
					if (l === void 0) continue;
					let c = s[o];
					if (B.passThroughHooks.has(i)) {
						let p = B.passThroughHooksRespectAsync.has(i);
						s[o] = function(u) {
							let x = (this && typeof this == "object" ? "options" in this && this.options ? this : "lexer" in this ? this.lexer?.options?.hooks : void 0 : void 0) ?? s;
							if (p && x.options.async) return (async () => {
								let f = await l.call(x, u);
								return c.call(x, f);
							})();
							let b = l.call(x, u);
							return c.call(x, b);
						};
					} else s[o] = function(...p) {
						let u = this && typeof this == "object" && this.options ? this : s;
						if (u.options.async) return (async () => {
							let b = await l.apply(u, p);
							return b === !1 && (b = await c.apply(u, p)), b;
						})();
						let x = l.apply(u, p);
						return x === !1 && (x = c.apply(u, p)), x;
					};
				}
				r.hooks = s;
			}
			if (n.walkTokens) {
				let s = this.defaults.walkTokens, i = n.walkTokens;
				r.walkTokens = function(o) {
					let l = [];
					return X(l, i.call(this, o)), s && X(l, s.call(this, o)), l;
				};
			}
			this.defaults = {
				...this.defaults,
				...r
			};
		}), this;
	}
	setOptions(e) {
		return this.defaults = {
			...this.defaults,
			...e
		}, this;
	}
	lexer(e, t) {
		return _.lex(e, t ?? this.defaults);
	}
	parser(e, t) {
		return I.parse(e, t ?? this.defaults);
	}
	#t(e) {
		return (n, r) => {
			let s = { ...r }, i = {
				...this.defaults,
				...s
			}, o = this.#n(!!i.silent, !!i.async);
			if (this.defaults.async === !0 && s.async === !1) return o(/* @__PURE__ */ new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));
			if (typeof n > "u" || n === null) return o(/* @__PURE__ */ new Error("marked(): input parameter is undefined or null"));
			if (typeof n != "string") return o(/* @__PURE__ */ new Error("marked(): input parameter is of type " + Object.prototype.toString.call(n) + ", string expected"));
			if (i.hooks && ((i.async || this.#e || i.hooks !== this.defaults.hooks) && Object.getPrototypeOf(i.hooks) === B.prototype && (i.hooks = Object.assign(Object.create(B.prototype), i.hooks)), i.hooks.options = i, i.hooks.block = e), i.async) return (async () => {
				let c = i.hooks ? await i.hooks.preprocess(n) : n, u = await (i.hooks ? await i.hooks.provideLexer(e) : e ? _.lex : _.lexInline)(c, i), x = i.hooks ? await i.hooks.processAllTokens(u) : u;
				i.walkTokens && await Promise.all(this.walkTokensWithExtensions(x, i.walkTokens, i.extensions));
				let f = await (i.hooks ? await i.hooks.provideParser(e) : e ? I.parse : I.parseInline)(x, i);
				return i.hooks ? await i.hooks.postprocess(f) : f;
			})().catch(o);
			let l = i.hooks;
			try {
				l && (this.#e++, n = l.preprocess(n));
				let p = (i.hooks ? i.hooks.provideLexer(e) : e ? _.lex : _.lexInline)(n, i);
				i.hooks && (p = i.hooks.processAllTokens(p)), i.walkTokens && this.walkTokensWithExtensions(p, i.walkTokens, i.extensions);
				let x = (i.hooks ? i.hooks.provideParser(e) : e ? I.parse : I.parseInline)(p, i);
				return i.hooks && (x = i.hooks.postprocess(x)), x;
			} catch (c) {
				return o(c);
			} finally {
				l && this.#e--;
			}
		};
	}
	#n(e, t) {
		return (n) => {
			let r = n instanceof Error ? n : new Error(String(n)), s = r.message + `
Please report this to https://github.com/markedjs/marked.`;
			if (e) {
				let i = "<p>An error occurred:</p><pre>" + S(s, !0) + "</pre>";
				return t ? Promise.resolve(i) : i;
			}
			try {
				r.message = s;
			} catch {}
			if (t) return Promise.reject(r);
			throw r;
		};
	}
};
var ee = new fe();
function P(a, e) {
	return ee.parse(a, e);
}
function Ln(a, e) {
	return ee.parseInline(a, e);
}
P.options = P.setOptions = function(a) {
	return ee.setOptions(a), P.defaults = ee.defaults, Se(P.defaults), P;
};
P.getDefaults = ne;
P.defaults = E;
function An(...a) {
	return ee.use(...a), P.defaults = ee.defaults, Se(P.defaults), P;
}
P.use = An;
P.walkTokens = function(a, e) {
	return ee.walkTokens(a, e);
};
P.parseInline = Ln;
P.Parser = I;
P.parser = I.parse;
P.Renderer = j;
P.TextRenderer = F;
P.Lexer = _;
P.lexer = _.lex;
P.Tokenizer = L;
P.Hooks = B;
P.parse = P;
var Tr = P.options;
var wr = P.setOptions;
var Pr = P.walkTokens;
var yr = P.parseInline;
var _r = I.parse;
var Ir = _.lex;

// node_modules/@hpke/common/esm/src/errors.js
var HpkeError = class extends Error {
	constructor(e) {
		let message;
		if (e instanceof Error) message = e.message;
		else if (typeof e === "string") message = e;
		else message = "";
		super(message);
		this.name = this.constructor.name;
	}
};
var InvalidParamError = class extends HpkeError {};
var SerializeError = class extends HpkeError {};
var DeserializeError = class extends HpkeError {};
var EncapError = class extends HpkeError {};
var DecapError = class extends HpkeError {};
var ExportError = class extends HpkeError {};
var SealError = class extends HpkeError {};
var OpenError = class extends HpkeError {};
var MessageLimitReachedError = class extends HpkeError {};
var DeriveKeyPairError = class extends HpkeError {};
var NotSupportedError = class extends HpkeError {};

// node_modules/@hpke/common/esm/_dnt.shims.js
const dntGlobals = {};
const dntGlobalThis = createMergeProxy(globalThis, dntGlobals);
function createMergeProxy(baseObj, extObj) {
	return new Proxy(baseObj, {
		get(_target, prop, _receiver) {
			if (prop in extObj) return extObj[prop];
			else return baseObj[prop];
		},
		set(_target, prop, value) {
			if (prop in extObj) delete extObj[prop];
			baseObj[prop] = value;
			return true;
		},
		deleteProperty(_target, prop) {
			let success = false;
			if (prop in extObj) {
				delete extObj[prop];
				success = true;
			}
			if (prop in baseObj) {
				delete baseObj[prop];
				success = true;
			}
			return success;
		},
		ownKeys(_target) {
			const baseKeys = Reflect.ownKeys(baseObj);
			const extKeys = Reflect.ownKeys(extObj);
			const extKeysSet = new Set(extKeys);
			return [...baseKeys.filter((k) => !extKeysSet.has(k)), ...extKeys];
		},
		defineProperty(_target, prop, desc) {
			if (prop in extObj) delete extObj[prop];
			Reflect.defineProperty(baseObj, prop, desc);
			return true;
		},
		getOwnPropertyDescriptor(_target, prop) {
			if (prop in extObj) return Reflect.getOwnPropertyDescriptor(extObj, prop);
			else return Reflect.getOwnPropertyDescriptor(baseObj, prop);
		},
		has(_target, prop) {
			return prop in extObj || prop in baseObj;
		}
	});
}

// node_modules/@hpke/common/esm/src/algorithm.js
async function loadSubtleCrypto() {
	if (dntGlobalThis !== void 0 && globalThis.crypto !== void 0) return globalThis.crypto.subtle;
	try {
		const { webcrypto } = await import("node:crypto");
		return webcrypto.subtle;
	} catch (e) {
		throw new NotSupportedError(e);
	}
}
var NativeAlgorithm = class {
	constructor() {
		Object.defineProperty(this, "_api", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
	}
	async _setup() {
		if (this._api !== void 0) return;
		this._api = await loadSubtleCrypto();
	}
};

// node_modules/@hpke/common/esm/src/consts.js
const INPUT_LENGTH_LIMIT = 8192;
const INFO_LENGTH_LIMIT = 268435456;
const EMPTY = /* @__PURE__ */ new Uint8Array(0);

// node_modules/@hpke/common/esm/src/interfaces/kemInterface.js
const SUITE_ID_HEADER_KEM = /* @__PURE__ */ new Uint8Array([
	75,
	69,
	77,
	0,
	0
]);

// node_modules/@hpke/common/esm/src/utils/misc.js
const isCryptoKeyPair = (x) => typeof x === "object" && x !== null && typeof x.privateKey === "object" && typeof x.publicKey === "object";
function i2Osp(n, w) {
	if (w <= 0) throw new Error("i2Osp: too small size");
	if (n >= 256 ** w) throw new Error("i2Osp: too large integer");
	const ret = new Uint8Array(w);
	for (let i = 0; i < w && n; i++) {
		ret[w - (i + 1)] = n % 256;
		n = Math.floor(n / 256);
	}
	return ret;
}
function concat(...parts) {
	let len = 0;
	for (const p of parts) len += p.length;
	const ret = new Uint8Array(len);
	let offset = 0;
	for (const p of parts) {
		ret.set(p, offset);
		offset += p.length;
	}
	return ret;
}
function base64UrlToBytes(v) {
	const base64 = v.replace(/-/g, "+").replace(/_/g, "/");
	const byteString = atob(base64);
	const ret = new Uint8Array(byteString.length);
	for (let i = 0; i < byteString.length; i++) ret[i] = byteString.charCodeAt(i);
	return ret;
}
function xor(a, b) {
	if (a.byteLength !== b.byteLength) throw new Error("xor: different length inputs");
	const buf = new Uint8Array(a.byteLength);
	for (let i = 0; i < a.byteLength; i++) buf[i] = a[i] ^ b[i];
	return buf;
}

// node_modules/@hpke/common/esm/src/kdfs/hkdf.js
const HPKE_VERSION = /* @__PURE__ */ new Uint8Array([
	72,
	80,
	75,
	69,
	45,
	118,
	49
]);
function toUint8Array$1(input) {
	return new Uint8Array(toArrayBuffer(input));
}
function toArrayBuffer(input) {
	if (input instanceof ArrayBuffer) return input;
	if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength).slice().buffer;
	return new Uint8Array(input).slice().buffer;
}
var HkdfNative = class extends NativeAlgorithm {
	constructor(fallbackExtract) {
		super();
		Object.defineProperty(this, "id", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 1
		});
		Object.defineProperty(this, "hashSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 0
		});
		Object.defineProperty(this, "_suiteId", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: EMPTY
		});
		Object.defineProperty(this, "algHash", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: {
				name: "HMAC",
				hash: "SHA-256",
				length: 256
			}
		});
		Object.defineProperty(this, "_fallbackExtract", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		this._fallbackExtract = fallbackExtract;
	}
	init(suiteId) {
		this._suiteId = suiteId;
	}
	buildLabeledIkm(label, ikm) {
		this._checkInit();
		return concat(HPKE_VERSION, this._suiteId, label, ikm);
	}
	buildLabeledInfo(label, info, len) {
		this._checkInit();
		return concat(new Uint8Array([len >> 8, len]), HPKE_VERSION, this._suiteId, label, info);
	}
	async extract(salt, ikm) {
		await this._setup();
		const saltBuf = salt.byteLength === 0 ? new ArrayBuffer(this.hashSize) : toArrayBuffer(salt);
		const ikmBuf = toArrayBuffer(ikm);
		if (saltBuf.byteLength !== this.hashSize && this._fallbackExtract !== void 0) return this._fallbackExtract(new Uint8Array(saltBuf), new Uint8Array(ikmBuf)).buffer;
		const key = await this._api.importKey("raw", saltBuf, {
			name: this.algHash.name,
			hash: this.algHash.hash
		}, false, ["sign"]);
		return await this._api.sign("HMAC", key, ikmBuf);
	}
	async expand(prk, info, len) {
		await this._setup();
		if (len > 255 * this.hashSize) throw new Error("Entropy limit reached");
		const prkBuf = toArrayBuffer(prk);
		const key = await this._api.importKey("raw", prkBuf, this.algHash, false, ["sign"]);
		const okm = new Uint8Array(len);
		let prev = EMPTY;
		const mid = toUint8Array$1(info);
		for (let counter = 1, offset = 0; offset < okm.length; counter++) {
			const input = new Uint8Array(prev.length + mid.length + 1);
			input.set(prev);
			input.set(mid, prev.length);
			input[input.length - 1] = counter;
			prev = new Uint8Array(await this._api.sign("HMAC", key, input));
			const block = prev.subarray(0, Math.min(prev.length, okm.length - offset));
			okm.set(block, offset);
			offset += block.length;
		}
		return okm.buffer;
	}
	async extractAndExpand(salt, ikm, info, len) {
		await this._setup();
		const ikmBuf = toArrayBuffer(ikm);
		const baseKey = await this._api.importKey("raw", ikmBuf, "HKDF", false, ["deriveBits"]);
		return await this._api.deriveBits({
			name: "HKDF",
			hash: this.algHash.hash,
			salt: toArrayBuffer(salt),
			info: toArrayBuffer(info)
		}, baseKey, len * 8);
	}
	async labeledExtract(salt, label, ikm) {
		return await this.extract(salt, this.buildLabeledIkm(label, ikm));
	}
	async labeledExpand(prk, label, info, len) {
		return await this.expand(prk, this.buildLabeledInfo(label, info, len), len);
	}
	_checkInit() {
		if (this._suiteId === EMPTY) throw new Error("Not initialized. Call init()");
	}
};
var HkdfSha256Native = class extends HkdfNative {
	constructor() {
		super(...arguments);
		Object.defineProperty(this, "id", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 1
		});
		Object.defineProperty(this, "hashSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 32
		});
		Object.defineProperty(this, "algHash", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: {
				name: "HMAC",
				hash: "SHA-256",
				length: 256
			}
		});
	}
};

// node_modules/@hpke/common/esm/src/kems/dhkem.js
const LABEL_EAE_PRK = /* @__PURE__ */ new Uint8Array([
	101,
	97,
	101,
	95,
	112,
	114,
	107
]);
const LABEL_SHARED_SECRET = /* @__PURE__ */ new Uint8Array([
	115,
	104,
	97,
	114,
	101,
	100,
	95,
	115,
	101,
	99,
	114,
	101,
	116
]);
var Dhkem = class {
	constructor(id, prim, kdf) {
		Object.defineProperty(this, "id", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "secretSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 0
		});
		Object.defineProperty(this, "encSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 0
		});
		Object.defineProperty(this, "publicKeySize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 0
		});
		Object.defineProperty(this, "privateKeySize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 0
		});
		Object.defineProperty(this, "_prim", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_kdf", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		this.id = id;
		this._prim = prim;
		this._kdf = kdf;
		const suiteId = new Uint8Array(SUITE_ID_HEADER_KEM);
		suiteId.set(i2Osp(this.id, 2), 3);
		this._kdf.init(suiteId);
	}
	async serializePublicKey(key) {
		return await this._prim.serializePublicKey(key);
	}
	async deserializePublicKey(key) {
		return await this._prim.deserializePublicKey(toArrayBuffer(key));
	}
	async serializePrivateKey(key) {
		return await this._prim.serializePrivateKey(key);
	}
	async deserializePrivateKey(key) {
		return await this._prim.deserializePrivateKey(toArrayBuffer(key));
	}
	async importKey(format, key, isPublic = true) {
		return await this._prim.importKey(format, key, isPublic);
	}
	async generateKeyPair() {
		return await this._prim.generateKeyPair();
	}
	async deriveKeyPair(ikm) {
		const rawIkm = toArrayBuffer(ikm);
		if (rawIkm.byteLength > 8192) throw new InvalidParamError("Too long ikm");
		return await this._prim.deriveKeyPair(rawIkm);
	}
	async encap(params) {
		let ke;
		if (params.ekm === void 0) ke = await this.generateKeyPair();
		else if (isCryptoKeyPair(params.ekm)) ke = params.ekm;
		else ke = await this.deriveKeyPair(params.ekm);
		const enc = await this._prim.serializePublicKey(ke.publicKey);
		const pkrm = await this._prim.serializePublicKey(params.recipientPublicKey);
		let dh = EMPTY;
		let dh1 = EMPTY;
		let dh2 = EMPTY;
		try {
			dh1 = new Uint8Array(await this._prim.dh(ke.privateKey, params.recipientPublicKey));
			dh = dh1;
			let pksm = EMPTY;
			if (params.senderKey !== void 0) {
				const sks = isCryptoKeyPair(params.senderKey) ? params.senderKey.privateKey : params.senderKey;
				dh2 = new Uint8Array(await this._prim.dh(sks, params.recipientPublicKey));
				dh = concat(dh1, dh2);
				dh1.fill(0);
				dh2.fill(0);
				const pks = isCryptoKeyPair(params.senderKey) ? params.senderKey.publicKey : await this._prim.derivePublicKey(params.senderKey);
				pksm = new Uint8Array(await this._prim.serializePublicKey(pks));
			}
			const kemContext = concat(new Uint8Array(enc), new Uint8Array(pkrm), pksm);
			return {
				enc,
				sharedSecret: await this._generateSharedSecret(dh, kemContext)
			};
		} catch (e) {
			throw new EncapError(e);
		} finally {
			dh.fill(0);
			dh1.fill(0);
			dh2.fill(0);
		}
	}
	async decap(params) {
		const enc = toArrayBuffer(params.enc);
		const pke = await this._prim.deserializePublicKey(enc);
		const skr = isCryptoKeyPair(params.recipientKey) ? params.recipientKey.privateKey : params.recipientKey;
		const pkr = isCryptoKeyPair(params.recipientKey) ? params.recipientKey.publicKey : await this._prim.derivePublicKey(params.recipientKey);
		const pkrm = await this._prim.serializePublicKey(pkr);
		let dh = EMPTY;
		let dh1 = EMPTY;
		let dh2 = EMPTY;
		try {
			dh1 = new Uint8Array(await this._prim.dh(skr, pke));
			dh = dh1;
			let pksm = EMPTY;
			if (params.senderPublicKey !== void 0) {
				dh2 = new Uint8Array(await this._prim.dh(skr, params.senderPublicKey));
				dh = concat(dh1, dh2);
				dh1.fill(0);
				dh2.fill(0);
				pksm = new Uint8Array(await this._prim.serializePublicKey(params.senderPublicKey));
			}
			const kemContext = concat(new Uint8Array(enc), new Uint8Array(pkrm), pksm);
			return await this._generateSharedSecret(dh, kemContext);
		} catch (e) {
			throw new DecapError(e);
		} finally {
			dh.fill(0);
			dh1.fill(0);
			dh2.fill(0);
		}
	}
	async _generateSharedSecret(dh, kemContext) {
		const labeledIkm = this._kdf.buildLabeledIkm(LABEL_EAE_PRK, dh);
		try {
			const labeledInfo = this._kdf.buildLabeledInfo(LABEL_SHARED_SECRET, kemContext, this.secretSize);
			return await this._kdf.extractAndExpand(EMPTY, labeledIkm, labeledInfo, this.secretSize);
		} finally {
			labeledIkm.fill(0);
		}
	}
};

// node_modules/@hpke/common/esm/src/interfaces/dhkemPrimitives.js
const KEM_USAGES = ["deriveBits"];
const LABEL_DKP_PRK = /* @__PURE__ */ new Uint8Array([
	100,
	107,
	112,
	95,
	112,
	114,
	107
]);

// node_modules/@hpke/common/esm/src/kems/dhkemPrimitives/ecDhkemPrimitives.js
const LABEL_CANDIDATE = /* @__PURE__ */ new Uint8Array([
	99,
	97,
	110,
	100,
	105,
	100,
	97,
	116,
	101
]);
const EC_P_256 = {
	namedCurve: "P-256",
	size: 32,
	bitmask: 255,
	pkcs8AlgId: /* @__PURE__ */ new Uint8Array([
		48,
		65,
		2,
		1,
		0,
		48,
		19,
		6,
		7,
		42,
		134,
		72,
		206,
		61,
		2,
		1,
		6,
		8,
		42,
		134,
		72,
		206,
		61,
		3,
		1,
		7,
		4,
		39,
		48,
		37,
		2,
		1,
		1,
		4,
		32
	]),
	n: 115792089210356248762697446949407573529996955224135760342422259061068512044369n
};
function bigIntToBytes(v, len) {
	const out = new Uint8Array(len);
	let n = v;
	for (let i = len - 1; i >= 0; i--) {
		out[i] = Number(n & 255n);
		n >>= 8n;
	}
	if (n !== 0n) throw new Error("Invalid coordinate length");
	return out;
}
function lessThan(a, b) {
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
	return false;
}
function isZero(a) {
	let acc = 0;
	for (let i = 0; i < a.length; i++) acc |= a[i];
	return acc === 0;
}
var EcDhkemPrimitives = class extends NativeAlgorithm {
	constructor(curve, hkdf) {
		super();
		Object.defineProperty(this, "_hkdf", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_curve", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_alg", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_nPk", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_nSk", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		this._hkdf = hkdf;
		this._curve = curve;
		this._alg = {
			name: "ECDH",
			namedCurve: curve.namedCurve
		};
		this._nPk = 1 + curve.size * 2;
		this._nSk = curve.size;
	}
	async serializePublicKey(key) {
		await this._setup();
		try {
			return await this._api.exportKey("raw", key);
		} catch (e) {
			throw new SerializeError(e);
		}
	}
	async deserializePublicKey(key) {
		await this._setup();
		try {
			return await this._importRawKey(toArrayBuffer(key), true);
		} catch (e) {
			throw new DeserializeError(e);
		}
	}
	async serializePrivateKey(key) {
		await this._setup();
		try {
			const jwk = await this._api.exportKey("jwk", key);
			if (!("d" in jwk)) throw new Error("Not private key");
			return base64UrlToBytes(jwk["d"]).buffer;
		} catch (e) {
			throw new SerializeError(e);
		}
	}
	async deserializePrivateKey(key) {
		await this._setup();
		try {
			return await this._importRawKey(toArrayBuffer(key), false);
		} catch (e) {
			throw new DeserializeError(e);
		}
	}
	async importKey(format, key, isPublic) {
		await this._setup();
		try {
			if (format === "raw") return await this._importRawKey(key, isPublic);
			if (key instanceof ArrayBuffer) throw new Error("Invalid jwk key format");
			return await this._importJWK(key, isPublic);
		} catch (e) {
			throw new DeserializeError(e);
		}
	}
	async generateKeyPair() {
		await this._setup();
		try {
			return await this._api.generateKey(this._alg, true, KEM_USAGES);
		} catch (e) {
			throw new NotSupportedError(e);
		}
	}
	async deriveKeyPair(ikm) {
		await this._setup();
		try {
			const rawIkm = toArrayBuffer(ikm);
			const dkpPrk = await this._hkdf.labeledExtract(EMPTY, LABEL_DKP_PRK, new Uint8Array(rawIkm));
			const order = bigIntToBytes(this._curve.n, this._nSk);
			let sk;
			for (let counter = 0; sk === void 0; counter++) {
				if (counter > 255) throw new Error("Faild to derive a key pair");
				const bytes = new Uint8Array(await this._hkdf.labeledExpand(dkpPrk, LABEL_CANDIDATE, i2Osp(counter, 1), this._nSk));
				bytes[0] = bytes[0] & this._curve.bitmask;
				if (!isZero(bytes) && lessThan(bytes, order)) sk = await this._deserializePkcs8Key(bytes);
				bytes.fill(0);
			}
			return {
				privateKey: sk,
				publicKey: await this.derivePublicKey(sk)
			};
		} catch (e) {
			throw new DeriveKeyPairError(e);
		}
	}
	async derivePublicKey(key) {
		await this._setup();
		const api = this._api;
		try {
			let jwk;
			try {
				jwk = await api.exportKey("jwk", key);
			} catch {
				jwk = await api.exportKey("jwk", await api.importKey("pkcs8", await api.exportKey("pkcs8", key), this._alg, true, KEM_USAGES));
			}
			delete jwk["d"];
			delete jwk["key_ops"];
			return await api.importKey("jwk", jwk, this._alg, true, []);
		} catch (e) {
			throw new DeserializeError(e);
		}
	}
	async dh(sk, pk) {
		try {
			await this._setup();
			return await this._api.deriveBits({
				name: "ECDH",
				public: pk
			}, sk, this._nSk * 8);
		} catch (e) {
			throw new SerializeError(e);
		}
	}
	async _importRawKey(key, isPublic) {
		if (isPublic && key.byteLength !== this._nPk) throw new Error("Invalid public key for the ciphersuite");
		if (!isPublic && key.byteLength !== this._nSk) throw new Error("Invalid private key for the ciphersuite");
		if (isPublic) return await this._api.importKey("raw", key, this._alg, true, []);
		return await this._deserializePkcs8Key(new Uint8Array(key));
	}
	async _importJWK(key, isPublic) {
		if (typeof key.crv === "undefined" || key.crv !== this._alg.namedCurve) throw new Error(`Invalid crv: ${key.crv}`);
		if (isPublic) {
			if (typeof key.d !== "undefined") throw new Error("Invalid key: `d` should not be set");
			return await this._api.importKey("jwk", key, this._alg, true, []);
		}
		if (typeof key.d === "undefined") throw new Error("Invalid key: `d` not found");
		return await this._api.importKey("jwk", key, this._alg, true, KEM_USAGES);
	}
	async _deserializePkcs8Key(k) {
		const algId = this._curve.pkcs8AlgId;
		const pkcs8Key = new Uint8Array(algId.length + k.length);
		pkcs8Key.set(algId, 0);
		pkcs8Key.set(k, algId.length);
		try {
			return await this._api.importKey("pkcs8", pkcs8Key, this._alg, true, KEM_USAGES);
		} finally {
			pkcs8Key.fill(0);
		}
	}
};

// node_modules/@hpke/common/esm/src/interfaces/aeadEncryptionContext.js
const AEAD_USAGES = ["encrypt", "decrypt"];

// node_modules/@hpke/core/esm/src/aeads/aesGcm.js
var AesGcmContext = class extends NativeAlgorithm {
	constructor(key) {
		super();
		Object.defineProperty(this, "_rawKey", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_key", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		this._rawKey = toArrayBuffer(key);
	}
	async seal(iv, data, aad) {
		await this._setupKey();
		const alg = {
			name: "AES-GCM",
			iv: toArrayBuffer(iv),
			additionalData: toArrayBuffer(aad)
		};
		return await this._api.encrypt(alg, this._key, toArrayBuffer(data));
	}
	async open(iv, data, aad) {
		await this._setupKey();
		const alg = {
			name: "AES-GCM",
			iv: toArrayBuffer(iv),
			additionalData: toArrayBuffer(aad)
		};
		return await this._api.decrypt(alg, this._key, toArrayBuffer(data));
	}
	async _setupKey() {
		if (this._key !== void 0) return;
		await this._setup();
		const key = await this._importKey(this._rawKey);
		new Uint8Array(this._rawKey).fill(0);
		this._key = key;
	}
	async _importKey(key) {
		return await this._api.importKey("raw", key, { name: "AES-GCM" }, true, AEAD_USAGES);
	}
};
var Aes128Gcm = class {
	constructor() {
		Object.defineProperty(this, "id", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 1
		});
		Object.defineProperty(this, "keySize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 16
		});
		Object.defineProperty(this, "nonceSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 12
		});
		Object.defineProperty(this, "tagSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 16
		});
	}
	createEncryptionContext(key) {
		return new AesGcmContext(key);
	}
};
var Aes256Gcm = class extends Aes128Gcm {
	constructor() {
		super(...arguments);
		Object.defineProperty(this, "id", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 2
		});
		Object.defineProperty(this, "keySize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 32
		});
		Object.defineProperty(this, "nonceSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 12
		});
		Object.defineProperty(this, "tagSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 16
		});
	}
};

// node_modules/@hpke/core/esm/src/exporterContext.js
const LABEL_SEC = new Uint8Array([
	115,
	101,
	99
]);
var ExporterContextImpl = class {
	constructor(kdf, exporterSecret) {
		Object.defineProperty(this, "exporterSecret", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_kdf", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		this._kdf = kdf;
		this.exporterSecret = exporterSecret;
	}
	seal(_data, _aad) {
		return Promise.reject(new NotSupportedError("Not supported"));
	}
	open(_data, _aad) {
		return Promise.reject(new NotSupportedError("Not supported"));
	}
	async export(exporterContext, len) {
		const rawExporterContext = toArrayBuffer(exporterContext);
		if (rawExporterContext.byteLength > 8192) throw new InvalidParamError("Too long exporter context");
		try {
			return await this._kdf.labeledExpand(this.exporterSecret, LABEL_SEC, new Uint8Array(rawExporterContext), len);
		} catch (e) {
			throw new ExportError(e);
		}
	}
};
var RecipientExporterContextImpl = class extends ExporterContextImpl {};
var SenderExporterContextImpl = class extends ExporterContextImpl {
	constructor(kdf, exporterSecret, enc) {
		super(kdf, exporterSecret);
		Object.defineProperty(this, "enc", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		this.enc = enc;
	}
};

// node_modules/@hpke/core/esm/src/encryptionContext.js
var EncryptionContextImpl = class extends ExporterContextImpl {
	constructor(kdf, params) {
		super(kdf, params.exporterSecret);
		Object.defineProperty(this, "_ctx", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		this._ctx = {
			key: params.aead.createEncryptionContext(params.key),
			baseNonce: params.baseNonce,
			seq: params.seq
		};
	}
	computeNonce(k) {
		const seqBytes = i2Osp(k.seq, k.baseNonce.byteLength);
		return xor(k.baseNonce, seqBytes).buffer;
	}
	incrementSeq(k) {
		if (k.seq > Number.MAX_SAFE_INTEGER) throw new MessageLimitReachedError("Message limit reached");
		k.seq += 1;
	}
};

// node_modules/@hpke/core/esm/src/mutex.js
var __classPrivateFieldGet$2 = void 0 && (void 0).__classPrivateFieldGet || function(receiver, state, kind, f) {
	if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
	if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
	return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var __classPrivateFieldSet$2 = void 0 && (void 0).__classPrivateFieldSet || function(receiver, state, value, kind, f) {
	if (kind === "m") throw new TypeError("Private method is not writable");
	if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
	if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
	return kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value), value;
};
var _Mutex_locked;
var Mutex = class {
	constructor() {
		_Mutex_locked.set(this, Promise.resolve());
	}
	async lock() {
		let releaseLock;
		const nextLock = new Promise((resolve) => {
			releaseLock = resolve;
		});
		const previousLock = __classPrivateFieldGet$2(this, _Mutex_locked, "f");
		__classPrivateFieldSet$2(this, _Mutex_locked, nextLock, "f");
		await previousLock;
		return releaseLock;
	}
};
_Mutex_locked = /* @__PURE__ */ new WeakMap();

// node_modules/@hpke/core/esm/src/recipientContext.js
var __classPrivateFieldGet$1 = void 0 && (void 0).__classPrivateFieldGet || function(receiver, state, kind, f) {
	if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
	if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
	return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var __classPrivateFieldSet$1 = void 0 && (void 0).__classPrivateFieldSet || function(receiver, state, value, kind, f) {
	if (kind === "m") throw new TypeError("Private method is not writable");
	if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
	if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
	return kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value), value;
};
var _RecipientContextImpl_mutex;
var RecipientContextImpl = class extends EncryptionContextImpl {
	constructor() {
		super(...arguments);
		_RecipientContextImpl_mutex.set(this, void 0);
	}
	async open(data, aad = EMPTY.buffer) {
		__classPrivateFieldSet$1(this, _RecipientContextImpl_mutex, __classPrivateFieldGet$1(this, _RecipientContextImpl_mutex, "f") ?? new Mutex(), "f");
		const release = await __classPrivateFieldGet$1(this, _RecipientContextImpl_mutex, "f").lock();
		let pt;
		try {
			pt = await this._ctx.key.open(this.computeNonce(this._ctx), toArrayBuffer(data), toArrayBuffer(aad));
		} catch (e) {
			throw new OpenError(e);
		} finally {
			release();
		}
		this.incrementSeq(this._ctx);
		return pt;
	}
};
_RecipientContextImpl_mutex = /* @__PURE__ */ new WeakMap();

// node_modules/@hpke/core/esm/src/senderContext.js
var __classPrivateFieldGet = void 0 && (void 0).__classPrivateFieldGet || function(receiver, state, kind, f) {
	if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
	if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
	return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var __classPrivateFieldSet = void 0 && (void 0).__classPrivateFieldSet || function(receiver, state, value, kind, f) {
	if (kind === "m") throw new TypeError("Private method is not writable");
	if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
	if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
	return kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value), value;
};
var _SenderContextImpl_mutex;
var SenderContextImpl = class extends EncryptionContextImpl {
	constructor(kdf, params, enc) {
		super(kdf, params);
		Object.defineProperty(this, "enc", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		_SenderContextImpl_mutex.set(this, void 0);
		this.enc = enc;
	}
	async seal(data, aad = EMPTY.buffer) {
		__classPrivateFieldSet(this, _SenderContextImpl_mutex, __classPrivateFieldGet(this, _SenderContextImpl_mutex, "f") ?? new Mutex(), "f");
		const release = await __classPrivateFieldGet(this, _SenderContextImpl_mutex, "f").lock();
		let ct;
		try {
			ct = await this._ctx.key.seal(this.computeNonce(this._ctx), toArrayBuffer(data), toArrayBuffer(aad));
		} catch (e) {
			throw new SealError(e);
		} finally {
			release();
		}
		this.incrementSeq(this._ctx);
		return ct;
	}
};
_SenderContextImpl_mutex = /* @__PURE__ */ new WeakMap();

// node_modules/@hpke/core/esm/src/utils.js
function checkAuthSupport(kem) {
	if ("auth" in kem && kem.auth === false) throw new NotSupportedError("Auth and AuthPSK modes are not supported by this KEM");
}

// node_modules/@hpke/core/esm/src/cipherSuiteNative.js
const LABEL_BASE_NONCE = new Uint8Array([
	98,
	97,
	115,
	101,
	95,
	110,
	111,
	110,
	99,
	101
]);
const LABEL_EXP = new Uint8Array([
	101,
	120,
	112
]);
const LABEL_INFO_HASH = new Uint8Array([
	105,
	110,
	102,
	111,
	95,
	104,
	97,
	115,
	104
]);
const LABEL_KEY = new Uint8Array([
	107,
	101,
	121
]);
const LABEL_PSK_ID_HASH = new Uint8Array([
	112,
	115,
	107,
	95,
	105,
	100,
	95,
	104,
	97,
	115,
	104
]);
const LABEL_SECRET = new Uint8Array([
	115,
	101,
	99,
	114,
	101,
	116
]);
const SUITE_ID_HEADER_HPKE = new Uint8Array([
	72,
	80,
	75,
	69,
	0,
	0,
	0,
	0,
	0,
	0
]);
var CipherSuiteNative = class extends NativeAlgorithm {
	constructor(params) {
		super();
		Object.defineProperty(this, "_kem", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_kdf", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_aead", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		Object.defineProperty(this, "_suiteId", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: void 0
		});
		if (typeof params.kem === "number") throw new InvalidParamError("KemId cannot be used");
		this._kem = params.kem;
		if (typeof params.kdf === "number") throw new InvalidParamError("KdfId cannot be used");
		this._kdf = params.kdf;
		if (typeof params.aead === "number") throw new InvalidParamError("AeadId cannot be used");
		this._aead = params.aead;
		this._suiteId = new Uint8Array(SUITE_ID_HEADER_HPKE);
		this._suiteId.set(i2Osp(this._kem.id, 2), 4);
		this._suiteId.set(i2Osp(this._kdf.id, 2), 6);
		this._suiteId.set(i2Osp(this._aead.id, 2), 8);
		this._kdf.init(this._suiteId);
	}
	get kem() {
		return this._kem;
	}
	get kdf() {
		return this._kdf;
	}
	get aead() {
		return this._aead;
	}
	async createSenderContext(params) {
		if (params.senderKey !== void 0) checkAuthSupport(this._kem);
		this._validateInputLength(params);
		await this._setup();
		const dh = await this._kem.encap(params);
		const mode = (params.psk !== void 0 ? 1 : 0) | (params.senderKey !== void 0 ? 2 : 0);
		return await this._keyScheduleS(mode, dh.sharedSecret, dh.enc, params);
	}
	async createRecipientContext(params) {
		if (params.senderPublicKey !== void 0) checkAuthSupport(this._kem);
		this._validateInputLength(params);
		await this._setup();
		const sharedSecret = await this._kem.decap(params);
		const mode = (params.psk !== void 0 ? 1 : 0) | (params.senderPublicKey !== void 0 ? 2 : 0);
		return await this._keyScheduleR(mode, sharedSecret, params);
	}
	async seal(params, pt, aad = EMPTY.buffer) {
		const ctx = await this.createSenderContext(params);
		return {
			ct: await ctx.seal(pt, aad),
			enc: ctx.enc
		};
	}
	async open(params, ct, aad = EMPTY.buffer) {
		return await (await this.createRecipientContext(params)).open(ct, aad);
	}
	async _keySchedule(mode, sharedSecret, params) {
		const pskId = params.psk === void 0 ? EMPTY : toUint8Array$1(params.psk.id);
		const pskIdHash = await this._kdf.labeledExtract(EMPTY, LABEL_PSK_ID_HASH, pskId);
		const info = params.info === void 0 ? EMPTY : toUint8Array$1(params.info);
		const infoHash = await this._kdf.labeledExtract(EMPTY, LABEL_INFO_HASH, info);
		const keyScheduleContext = concat(new Uint8Array([mode]), new Uint8Array(pskIdHash), new Uint8Array(infoHash));
		const psk = params.psk === void 0 ? EMPTY : toUint8Array$1(params.psk.key);
		const ikm = this._kdf.buildLabeledIkm(LABEL_SECRET, psk);
		const exporterSecretInfo = this._kdf.buildLabeledInfo(LABEL_EXP, keyScheduleContext, this._kdf.hashSize);
		const exporterSecret = await this._kdf.extractAndExpand(sharedSecret, ikm, exporterSecretInfo, this._kdf.hashSize);
		if (this._aead.id === 65535) return {
			aead: this._aead,
			exporterSecret
		};
		const keyInfo = this._kdf.buildLabeledInfo(LABEL_KEY, keyScheduleContext, this._aead.keySize);
		const key = await this._kdf.extractAndExpand(sharedSecret, ikm, keyInfo, this._aead.keySize);
		const baseNonceInfo = this._kdf.buildLabeledInfo(LABEL_BASE_NONCE, keyScheduleContext, this._aead.nonceSize);
		const baseNonce = await this._kdf.extractAndExpand(sharedSecret, ikm, baseNonceInfo, this._aead.nonceSize);
		return {
			aead: this._aead,
			exporterSecret,
			key,
			baseNonce: new Uint8Array(baseNonce),
			seq: 0
		};
	}
	async _keyScheduleS(mode, sharedSecret, enc, params) {
		const res = await this._keySchedule(mode, sharedSecret, params);
		if (res.key === void 0) return new SenderExporterContextImpl(this._kdf, res.exporterSecret, enc);
		return new SenderContextImpl(this._kdf, res, enc);
	}
	async _keyScheduleR(mode, sharedSecret, params) {
		const res = await this._keySchedule(mode, sharedSecret, params);
		if (res.key === void 0) return new RecipientExporterContextImpl(this._kdf, res.exporterSecret);
		return new RecipientContextImpl(this._kdf, res);
	}
	_validateInputLength(params) {
		if (params.info !== void 0 && params.info.byteLength > 268435456) throw new InvalidParamError("Too long info");
		if (params.psk !== void 0) {
			if (params.psk.key.byteLength < 32) throw new InvalidParamError(`PSK must have at least ${32} bytes`);
			if (params.psk.key.byteLength > 8192) throw new InvalidParamError("Too long psk.key");
			if (params.psk.id.byteLength > 8192) throw new InvalidParamError("Too long psk.id");
		}
	}
};

// node_modules/@hpke/core/esm/src/kems/dhkemNative.js
var DhkemP256HkdfSha256Native = class extends Dhkem {
	constructor() {
		const kdf = new HkdfSha256Native();
		const prim = new EcDhkemPrimitives(EC_P_256, kdf);
		super(16, prim, kdf);
		Object.defineProperty(this, "id", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 16
		});
		Object.defineProperty(this, "secretSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 32
		});
		Object.defineProperty(this, "encSize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 65
		});
		Object.defineProperty(this, "publicKeySize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 65
		});
		Object.defineProperty(this, "privateKeySize", {
			enumerable: true,
			configurable: true,
			writable: true,
			value: 32
		});
	}
};

// node_modules/@hpke/core/esm/src/native.js
var CipherSuite = class extends CipherSuiteNative {};
var DhkemP256HkdfSha256 = class extends DhkemP256HkdfSha256Native {};
var HkdfSha256 = class extends HkdfSha256Native {};

// node_modules/uint8array-extras/index.js
const objectToString = Object.prototype.toString;
const uint8ArrayStringified = "[object Uint8Array]";
const arrayBufferStringified = "[object ArrayBuffer]";
function isType(value, typeConstructor, typeStringified) {
	if (!value) return false;
	if (value.constructor === typeConstructor) return true;
	return objectToString.call(value) === typeStringified;
}
function isUint8Array(value) {
	return isType(value, Uint8Array, uint8ArrayStringified);
}
function isArrayBuffer(value) {
	return isType(value, ArrayBuffer, arrayBufferStringified);
}
function isUint8ArrayOrArrayBuffer(value) {
	return isUint8Array(value) || isArrayBuffer(value);
}
function toUint8ArrayIfArrayBuffer(value) {
	return isArrayBuffer(value) ? new Uint8Array(value) : value;
}
function assertUint8ArrayOrArrayBuffer(value) {
	if (!isUint8ArrayOrArrayBuffer(value)) throw new TypeError(`Expected \`Uint8Array\` or \`ArrayBuffer\`, got \`${typeof value}\``);
}
function toUint8Array(value) {
	if (value instanceof ArrayBuffer) return new Uint8Array(value);
	if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
	throw new TypeError(`Unsupported value, got \`${typeof value}\`.`);
}
function concatUint8Arrays(arrays, totalLength) {
	if (arrays.length === 0) return /* @__PURE__ */ new Uint8Array(0);
	totalLength ??= arrays.reduce((accumulator, currentValue) => accumulator + currentValue.byteLength, 0);
	const returnValue = new Uint8Array(totalLength);
	let offset = 0;
	for (let array of arrays) {
		assertUint8ArrayOrArrayBuffer(array);
		array = toUint8ArrayIfArrayBuffer(array);
		returnValue.set(array, offset);
		offset += array.length;
	}
	return returnValue;
}
const cachedDecoders = { utf8: new globalThis.TextDecoder("utf8") };
function assertString(value) {
	if (typeof value !== "string") throw new TypeError(`Expected \`string\`, got \`${typeof value}\``);
}
const cachedEncoder = new globalThis.TextEncoder();
function stringToUint8Array(string) {
	assertString(string);
	return cachedEncoder.encode(string);
}
function base64ToBase64Url(base64) {
	return base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
function base64UrlToBase64(base64url) {
	const base64 = base64url.replaceAll("-", "+").replaceAll("_", "/");
	const padding = (4 - base64.length % 4) % 4;
	return base64 + "=".repeat(padding);
}
const MAX_BLOCK_SIZE = 65535;
function uint8ArrayToBase64(array, { urlSafe = false } = {}) {
	assertUint8ArrayOrArrayBuffer(array);
	array = toUint8ArrayIfArrayBuffer(array);
	let base64 = "";
	for (let index = 0; index < array.length; index += MAX_BLOCK_SIZE) {
		const chunk = array.subarray(index, index + MAX_BLOCK_SIZE);
		base64 += globalThis.btoa(String.fromCodePoint.apply(void 0, chunk));
	}
	return urlSafe ? base64ToBase64Url(base64) : base64;
}
function base64ToUint8Array(base64String) {
	assertString(base64String);
	return Uint8Array.from(globalThis.atob(base64UrlToBase64(base64String)), (x) => x.codePointAt(0));
}
const byteToHexLookupTable = Array.from({ length: 256 }, (_, index) => index.toString(16).padStart(2, "0"));

// node_modules/@block65/webcrypto-web-push/dist/lib/utils.js
function encodeRecordSize(size) {
	const bytes = /* @__PURE__ */ new Uint8Array(4);
	new DataView(bytes.buffer).setUint32(0, size);
	return bytes;
}
function invariant(condition, message) {
	if (!condition) throw new Error(message);
}

// node_modules/@block65/webcrypto-web-push/dist/lib/client-keys.js
async function deriveClientKeys(sub) {
	const bytes = base64ToUint8Array(sub.keys.p256dh);
	const authSecretBytes = base64ToUint8Array(sub.keys.auth);
	invariant(bytes.byteLength === 65 && bytes[0] === 4, "Subscription p256dh is not an uncompressed P-256 point");
	invariant(authSecretBytes.byteLength === 16, "Subscription auth secret is not 16 bytes");
	return {
		publicKeyBytes: bytes,
		publicKey: await crypto.subtle.importKey("raw", bytes, {
			name: "ECDH",
			namedCurve: "P-256"
		}, false, []),
		authSecretBytes
	};
}

// node_modules/@block65/webcrypto-web-push/dist/lib/hkdf.js
function createHMAC(data) {
	const keyPromise = crypto.subtle.importKey("raw", data, {
		name: "HMAC",
		hash: "SHA-256"
	}, false, ["sign"]);
	return { hash: async (input) => {
		const k = await keyPromise;
		return crypto.subtle.sign("HMAC", k, input);
	} };
}
async function hkdf(salt, ikm) {
	const prkhPromise = createHMAC(salt).hash(ikm).then((prk) => createHMAC(prk));
	return { extract: async (info, len) => {
		const prkh = await prkhPromise;
		const blocks = await Array.from({ length: Math.ceil(len / 32) }, (_, i) => i).reduce(async (acc, i) => {
			const previous = await acc;
			const hash = await prkh.hash(new Uint8Array([
				...previous.at(-1) ?? [],
				...info,
				i + 1
			]));
			return [...previous, new Uint8Array(hash)];
		}, Promise.resolve([]));
		return concatUint8Arrays(blocks).slice(0, len);
	} };
}

// node_modules/@block65/webcrypto-web-push/dist/lib/info.js
function createKeyInfo(clientPublic, serverPublic) {
	return new Uint8Array([
		...stringToUint8Array("WebPush: info\0"),
		...clientPublic,
		...serverPublic
	]);
}
function createInfo(type) {
	return stringToUint8Array(`Content-Encoding: ${type}\0`);
}

// node_modules/@block65/webcrypto-web-push/dist/lib/local-keys.js
async function generateLocalKeys() {
	const keyPair = await crypto.subtle.generateKey({
		name: "ECDH",
		namedCurve: "P-256"
	}, false, ["deriveBits"]);
	return {
		privateKey: keyPair.privateKey,
		publicKeyBytes: new Uint8Array(await crypto.subtle.exportKey("raw", keyPair.publicKey))
	};
}

// node_modules/@block65/webcrypto-web-push/dist/lib/salt.js
async function getSalt() {
	return crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16));
}

// node_modules/@block65/webcrypto-web-push/dist/lib/encrypt.js
const recordSize = 4096;
const maxPlaintextSize = 3993;
async function encryptNotification(subscription, plaintext, options = {}) {
	invariant(plaintext.byteLength <= maxPlaintextSize, `Payload is ${plaintext.byteLength} bytes, the maximum is ${maxPlaintextSize}`);
	const clientKeys = await deriveClientKeys(subscription);
	const salt = await getSalt();
	const localKeys = await generateLocalKeys();
	const sharedSecret = await crypto.subtle.deriveBits({
		name: "ECDH",
		public: clientKeys.publicKey
	}, localKeys.privateKey, 256);
	const keyInfo = createKeyInfo(clientKeys.publicKeyBytes, localKeys.publicKeyBytes);
	const cekInfo = createInfo("aes128gcm");
	const nonceInfo = createInfo("nonce");
	const ikm = await (await hkdf(clientKeys.authSecretBytes, sharedSecret)).extract(keyInfo, 32);
	const messageHkdf = await hkdf(salt, ikm);
	const cekBytes = await messageHkdf.extract(cekInfo, 16);
	const nonceBytes = await messageHkdf.extract(nonceInfo, 12);
	const cekCryptoKey = await crypto.subtle.importKey("raw", cekBytes, {
		name: "AES-GCM",
		length: 128
	}, false, ["encrypt"]);
	const padTo = options.pad ?? true ? maxPlaintextSize : plaintext.byteLength;
	const padded = new Uint8Array(padTo + 1);
	padded.set(plaintext);
	padded[plaintext.byteLength] = 2;
	const encrypted = await crypto.subtle.encrypt({
		name: "AES-GCM",
		iv: nonceBytes
	}, cekCryptoKey, padded);
	return new Uint8Array([
		...salt,
		...encodeRecordSize(recordSize),
		localKeys.publicKeyBytes.byteLength,
		...localKeys.publicKeyBytes,
		...new Uint8Array(encrypted)
	]);
}

// node_modules/@block65/webcrypto-web-push/dist/lib/base64.js
function encodeBase64Url(value) {
	return uint8ArrayToBase64(toUint8Array(value), { urlSafe: true });
}
function objectToBase64Url(obj) {
	return encodeBase64Url(stringToUint8Array(JSON.stringify(obj)));
}

// node_modules/@block65/webcrypto-web-push/dist/lib/jwt.js
async function sign(payload, key) {
	const dataStr = `${objectToBase64Url({
		typ: "JWT",
		alg: "ES256"
	})}.${objectToBase64Url({
		iat: Math.floor(Date.now() / 1e3),
		...payload
	})}`;
	const signature = await crypto.subtle.sign({
		name: "ECDSA",
		hash: "SHA-256"
	}, key, stringToUint8Array(dataStr));
	return `${dataStr}.${encodeBase64Url(signature)}`;
}

// node_modules/@block65/webcrypto-web-push/dist/lib/vapid.js
async function vapidHeaders(subscription, vapid) {
	invariant(vapid.subject, "Vapid subject is empty");
	invariant(vapid.privateKey, "Vapid private key is empty");
	invariant(vapid.publicKey, "Vapid public key is empty");
	const endpoint = new URL(subscription.endpoint);
	invariant(endpoint.protocol === "https:", `Subscription endpoint is not https: ${endpoint.protocol}`);
	const vapidPublicKeyBytes = base64ToUint8Array(vapid.publicKey);
	const publicKey = await crypto.subtle.importKey("jwk", {
		kty: "EC",
		crv: "P-256",
		x: encodeBase64Url(vapidPublicKeyBytes.slice(1, 33)),
		y: encodeBase64Url(vapidPublicKeyBytes.slice(33, 65)),
		d: vapid.privateKey
	}, {
		name: "ECDSA",
		namedCurve: "P-256"
	}, false, ["sign"]);
	return { headers: { authorization: `vapid t=${await sign({
		aud: endpoint.origin,
		exp: Math.floor(Date.now() / 1e3) + 43200,
		sub: vapid.subject
	}, publicKey)}, k=${vapid.publicKey}` } };
}

// node_modules/@block65/webcrypto-web-push/dist/lib/payload.js
async function buildPushPayload(message, subscription, vapid) {
	const { headers } = await vapidHeaders(subscription, vapid);
	const body = await encryptNotification(subscription, stringToUint8Array(typeof message.data === "string" || typeof message.data === "number" ? message.data.toString() : JSON.stringify(message.data)));
	return {
		headers: {
			...headers,
			ttl: (message.options?.ttl || 60).toString(),
			...message.options?.urgency && { urgency: message.options.urgency },
			...message.options?.topic && { topic: message.options.topic },
			"content-encoding": "aes128gcm",
			"content-length": body.byteLength.toString(),
			"content-type": "application/octet-stream"
		},
		method: "post",
		body
	};
}

export { Aes256Gcm as a, HkdfSha256 as i, CipherSuite as n, Ir as o, DhkemP256HkdfSha256 as r, _ as s, buildPushPayload as t };